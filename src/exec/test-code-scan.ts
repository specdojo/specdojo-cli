import { createHash } from "node:crypto";
import { lstatSync, readFileSync } from "node:fs";
import path from "node:path";

// 親の検証は、agent が書いたテストを sandbox の外で実行する。実行の前に、run が加えた・変えた
// テスト側のコードを読み、外部への通信、ホームの下と認証情報の読み取り、外へ送れるコマンドの
// 起動を探す。行ごとの形の照合で、書き方を変えれば避けられる。守りの本体ではなく、実行の前に
// 人の目へ回すための検査である。

/** Runner validation ID recorded when the scan stops a run or a human approval lets it pass. */
export const TEST_CODE_SCAN_VALIDATION_ID = "test-code-scan";

export type TestCodeFindingKind = "network" | "home-or-credentials" | "exfiltration-command";

export type TestCodeFinding = {
  /** Repository-relative path of the scanned file. */
  file: string;
  /** 1-based line number. */
  line: number;
  kind: TestCodeFindingKind;
  /** Stable rule name, for counting false positives by rule. */
  rule: string;
  reason: string;
  /** The matched line, trimmed and bounded. */
  text: string;
};

const CODE_EXTENSIONS = [".ts", ".mts", ".cts", ".tsx", ".js", ".mjs", ".cjs", ".jsx"];
const TEST_DIRECTORIES = new Set(["tests", "test", "__tests__", "__mocks__", "e2e"]);
const TEST_FILE_NAME = /\.(?:test|spec)\.[cm]?[jt]sx?$/;
// テストの runner が読み込み時に実行する設定。
const TEST_RUNNER_CONFIG = /^(?:vitest|jest|playwright)\.(?:[\w-]+\.)*[cm]?[jt]s$/;
const MAX_FINDING_TEXT_LENGTH = 200;

/**
 * Whether a repository-relative path is test-side code: a test file, a file under a test
 * directory (helpers, setup and fixtures the tests load), or a test runner configuration.
 */
export function isTestSideCode(file: string): boolean {
  const normalized = file.replaceAll("\\", "/").replace(/^\.\//, "");
  if (!CODE_EXTENSIONS.some((extension) => normalized.endsWith(extension))) return false;
  const segments = normalized.split("/");
  if (segments.includes("node_modules")) return false;
  const name = segments[segments.length - 1];
  if (TEST_FILE_NAME.test(name)) return true;
  if (segments.slice(0, -1).some((segment) => TEST_DIRECTORIES.has(segment))) return true;
  return TEST_RUNNER_CONFIG.test(name);
}

type LineRule = {
  kind: TestCodeFindingKind;
  rule: string;
  reason: string;
  pattern: RegExp;
  /** Lines that match this are not reported (for example, a literal loopback address). */
  unless?: RegExp;
};

// 待ち受けを自分で立てて確かめるテストは、宛先を同じ行に文字列で書く。
const LOOPBACK = /\b127\.0\.0\.1\b|\blocalhost\b|\[::1\]/;

const NETWORK_CLIENT_MODULES =
  "undici|axios|node-fetch|got|ws|superagent|request|needle|nodemailer|ssh2|ftp|basic-ftp|socket\\.io-client";
const NODE_NETWORK_MODULES = "(?:node:)?(?:https?|http2|net|tls|dgram|dns)(?:\\/promises)?";
const NODE_NETWORK_CLIENT_NAMES =
  "request|get|connect|createConnection|Socket|createSocket|lookup|resolve\\w*";
const EXFILTRATION_COMMANDS =
  "curl|wget|nc|ncat|netcat|socat|ssh|scp|sftp|rsync|ftp|telnet|sendmail|gh|aws|gcloud|az";
const PROCESS_LAUNCHERS =
  "spawn|spawnSync|exec|execSync|execFile|execFileSync|execa|execaSync|execaCommand|fork";
// 名前の区切りの単位で照合する（`SPECDOJO_GIT_LOCK_TOKENS` のような別の語は拾わない）。
const SECRET_ENV_NAME =
  "(?:[A-Z0-9]+_)*(?:TOKEN|SECRET|PASSWORD|PASSWD|API_KEY|APIKEY|ACCESS_KEY|PRIVATE_KEY|CREDENTIALS?)(?:_[A-Z0-9]+)*";
const HOME_ENV_NAME = "HOME|USERPROFILE|HOMEPATH|XDG_CONFIG_HOME|APPDATA";
const CREDENTIAL_FILE = [
  "\\.ssh\\/",
  "\\bid_(?:rsa|ed25519|ecdsa|dsa)\\b",
  "\\.aws\\/",
  "\\.netrc\\b",
  "\\.git-credentials\\b",
  "\\.npmrc\\b",
  "\\.pypirc\\b",
  "\\.config\\/gh\\b",
  "\\.claude\\.json\\b",
  "\\.docker\\/config\\.json",
  "\\.kube\\/config",
  "\\.gnupg\\b",
  "\\/etc\\/(?:passwd|shadow)\\b",
  "[\"'`](?:[^\"'`]*\\/)?\\.env(?:\\.[\\w.-]+)?[\"'`]",
  "[\"'`/]secrets\\/",
].join("|");
// 認証情報のファイルの名前は、守りを確かめるテストがデータとして多く書く。読み取りの呼び出しと
// 同じ行にあるときだけ拾う。
const READ_CALL =
  "\\b(?:readFile|readFileSync|createReadStream|readdir|readdirSync|opendir|opendirSync|open|openSync|copyFile|copyFileSync|cp|cpSync|readlink|readlinkSync)\\s*\\(|\\b(?:cat|less|head|tail|base64|xxd|tar|zip|cp|scp)\\s";

// 値の代入（`process.env.HOME = dir`）と削除（`delete process.env.HOME`）は読み取りではない。
// `==` と `===` は読み取りとして残す。
function envRead(names: string): RegExp {
  return new RegExp(
    `(?<!delete\\s)\\bprocess\\.env(?:\\.(?:${names})\\b|\\[\\s*["'\`](?:${names})["'\`]\\s*\\])(?!\\s*=(?!=))`,
  );
}

const LINE_RULES: readonly LineRule[] = [
  {
    kind: "network",
    rule: "network-client-module",
    reason: "loads a module that sends requests to other hosts",
    pattern: new RegExp(
      `(?:\\bfrom\\s*|\\brequire\\(\\s*|\\bimport\\(\\s*|\\bimport\\s*)["'](?:${NETWORK_CLIENT_MODULES})(?:\\/[^"']*)?["']`,
    ),
  },
  {
    kind: "network",
    rule: "network-call",
    reason: "opens a network connection (write the loopback address on the same line if it is one)",
    pattern: new RegExp(
      [
        "(?<![.\\w$])fetch\\(",
        "\\b(?:globalThis|window|self|global)\\.fetch\\(",
        "\\bhttps?\\.(?:request|get)\\s*\\(",
        "\\bhttp2\\.connect\\s*\\(",
        "\\b(?:net|tls)\\.(?:connect|createConnection)\\s*\\(",
        "\\bnew\\s+(?:net\\.)?Socket\\s*\\(",
        "\\bdgram\\.createSocket\\s*\\(",
        "\\bnew\\s+(?:WebSocket|XMLHttpRequest|EventSource)\\b",
        "\\bdns(?:Promises)?\\.(?:resolve\\w*|lookup|reverse)\\s*\\(",
      ].join("|"),
    ),
    unless: LOOPBACK,
  },
  {
    kind: "home-or-credentials",
    rule: "home-directory",
    reason: "resolves the home directory of the user who runs the tests",
    pattern: new RegExp(
      ["\\bhomedir\\s*\\(", "\\buserInfo\\s*\\(", envRead(HOME_ENV_NAME).source].join("|"),
    ),
  },
  {
    kind: "home-or-credentials",
    rule: "credential-file",
    reason: "reads a file that holds credentials",
    pattern: new RegExp(`(?:${READ_CALL}).*(?:${CREDENTIAL_FILE})`),
  },
  {
    kind: "home-or-credentials",
    rule: "secret-environment",
    reason: "reads a credential from the environment of the runner",
    pattern: new RegExp(
      [envRead(SECRET_ENV_NAME).source, "\\bJSON\\.stringify\\(\\s*process\\.env\\s*[,)]"].join(
        "|",
      ),
    ),
  },
  {
    kind: "exfiltration-command",
    rule: "exfiltration-command",
    reason: "starts a command that can send data to another host",
    // コマンドの名前も、許可の設定などのデータとして多く書かれる。起動の呼び出しの先頭の
    // 文字列にあるときだけ拾う。
    pattern: new RegExp(
      [
        `\\b(?:${PROCESS_LAUNCHERS})\\s*\\(\\s*["'\`](?:[^"'\`]*[\\s|;&(/])?(?:${EXFILTRATION_COMMANDS})(?:\\.exe)?(?:["'\`]|\\s)`,
        "\\/dev\\/(?:tcp|udp)\\/",
        "\\b(?:Invoke-WebRequest|Invoke-RestMethod)\\b",
        "\\bnpm\\s+publish\\b",
        "[\"'`]push[\"'`].*(?:https?:\\/\\/|ssh:\\/\\/|git@)",
      ].join("|"),
    ),
    unless: LOOPBACK,
  },
];

// 複数行に分けた import も拾えるよう、文全体で照合する。
const NAMED_NETWORK_IMPORT = new RegExp(
  `\\bimport\\s*\\{[^}]*\\b(?:${NODE_NETWORK_CLIENT_NAMES})\\b[^}]*\\}\\s*from\\s*["']${NODE_NETWORK_MODULES}["']`,
  "g",
);

/**
 * Lines of the source with whole-line comments blanked. A comment that follows code on the same
 * line is kept: telling it from a string or a regular expression needs a parser, and a wrong guess
 * would hide code from the scan.
 */
function codeLines(text: string): string[] {
  let inBlockComment = false;
  return text.split(/\r?\n/).map((line) => {
    let rest = line;
    if (inBlockComment) {
      const end = rest.indexOf("*/");
      if (end < 0) return "";
      rest = rest.slice(end + 2);
      inBlockComment = false;
    }
    const trimmed = rest.trimStart();
    if (trimmed.startsWith("//")) return "";
    if (trimmed.startsWith("/*")) {
      const end = trimmed.indexOf("*/", 2);
      if (end < 0) {
        inBlockComment = true;
        return "";
      }
      return trimmed.slice(end + 2);
    }
    return rest;
  });
}

function findingText(line: string): string {
  const trimmed = line.trim();
  return trimmed.length > MAX_FINDING_TEXT_LENGTH
    ? `${trimmed.slice(0, MAX_FINDING_TEXT_LENGTH - 1)}…`
    : trimmed;
}

/** Findings in one file. `file` is only used to label the findings. */
export function scanTestCodeText(file: string, text: string): TestCodeFinding[] {
  const lines = codeLines(text);
  const findings: TestCodeFinding[] = [];
  lines.forEach((line, index) => {
    if (line.trim() === "") return;
    for (const rule of LINE_RULES) {
      if (!rule.pattern.test(line) || rule.unless?.test(line)) continue;
      findings.push({
        file,
        line: index + 1,
        kind: rule.kind,
        rule: rule.rule,
        reason: rule.reason,
        text: findingText(line),
      });
    }
  });
  const code = lines.join("\n");
  for (const match of code.matchAll(NAMED_NETWORK_IMPORT)) {
    const line = code.slice(0, match.index).split("\n").length;
    findings.push({
      file,
      line,
      kind: "network",
      rule: "network-client-import",
      reason: "imports a function that opens a network connection",
      text: findingText(match[0].replace(/\s+/g, " ")),
    });
  }
  return findings.sort((a, b) => a.line - b.line || a.rule.localeCompare(b.rule));
}

export type ScannedTestFile = {
  /** Repository-relative path. */
  file: string;
  /** SHA-256 of the scanned content. An approval names this value. */
  sha256: string;
  findings: TestCodeFinding[];
};

/**
 * Scan the changed test-side code of one repository. Deleted paths are skipped. A changed path
 * that is not a regular file (a link to code elsewhere) is reported without being read.
 */
export function scanChangedTestCode(
  root: string,
  changedPaths: readonly string[],
): ScannedTestFile[] {
  const files = [
    ...new Set(
      changedPaths
        .flatMap((changed) => changed.split(" -> "))
        .map((changed) => changed.replaceAll("\\", "/").replace(/^\.\//, ""))
        .filter(isTestSideCode),
    ),
  ].sort();
  const scanned: ScannedTestFile[] = [];
  for (const file of files) {
    // 変更一覧のパスは agent の報告ではなく Git の出力だが、リポジトリの外は読まない。
    if (file.startsWith("/") || file.split("/").includes("..")) continue;
    const absolute = path.join(root, file);
    const stat = lstatSync(absolute, { throwIfNoEntry: false });
    if (!stat) continue;
    if (!stat.isFile()) {
      scanned.push({
        file,
        sha256: "",
        findings: [
          {
            file,
            line: 1,
            kind: "home-or-credentials",
            rule: "not-a-regular-file",
            reason: "test code is a link or a special file, so its content cannot be checked",
            text: "",
          },
        ],
      });
      continue;
    }
    const content = readFileSync(absolute);
    scanned.push({
      file,
      sha256: createHash("sha256").update(content).digest("hex"),
      findings: scanTestCodeText(file, content.toString("utf8")),
    });
  }
  return scanned;
}
