import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  existsSync,
  lstatSync,
  readdirSync,
  readFileSync,
  readlinkSync,
  type Dirent,
} from "node:fs";
import { join, relative, sep } from "node:path";
import { LEFTHOOK_CONFIG_FILES } from "../shared/lefthook-config-files.js";
import type { OutputLocale } from "../shared/output-locale.js";
import { execTranslator } from "./messages/index.js";
import { refusedGitReason } from "../shared/git-pointer.js";
import { redactProtectedDiff } from "./protected-diff-redaction.js";
import { gitEnvironment, gitResult } from "./worktree.js";

// PJR-3S8Q で agent の書き込み対象外とした、親 runner / hook / CI の実行内容を
// 変えられる設定パス。provider 設定から注入できない固定定義として CLI 側に持つ。
export const PROTECTED_DIRECTORY_PREFIXES = [
  "node_modules/",
  ".specdojo/",
  ".agents/rules/",
  ".agents/skills/",
  ".claude/",
  ".codex/",
  ".opencode/",
  ".github/agents/",
  ".github/workflows/",
  ".gitlab/ci/",
  ".circleci/",
  ".azure-pipelines/",
  ".jenkins/",
  // PJR-94X6: agent の規則の正本と、開発環境の起動時に sandbox の外で実行されるスクリプト。
  ".github/instructions/",
  ".devcontainer/",
  // PJR-QMYP: Git の hook（husky）と、workflow が呼ぶリポジトリ内の action。
  ".husky/",
  // lefthook が `scripts:` で名指しした script を読む既定の置き場。中身を替えれば、設定を
  // 変えずに commit の hook でコードが動く。
  ".lefthook/",
  ".lefthook-local/",
  ".github/actions/",
  // Copilot CLI の repository と手元の設定（`settings.json`・`settings.local.json`）。`hooks` を
  // 書け、次の起動でコマンドが動く。
  ".github/copilot/",
  // Copilot CLI が読む hook、起動時に動かす拡張、許可（`allowed-tools`）を書ける skill。
  ".github/hooks/",
  ".github/extensions/",
  ".github/skills/",
  // Antigravity の plugin（hook と MCP サーバーを同梱できる）・custom agent・常駐のスクリプト。
  // `.agents/plugins/` には Codex の marketplace も置く。`.agents/` の全体は、リポジトリが自分の
  // 文書も置く場所のため対象にしない。
  ".agents/plugins/",
  ".agents/agents/",
  ".agents/sidecars/",
  // Antigravity が `.agents/` と同じに読む別名と、`.agents/` を別の場所へ向けられる設定。
  ".agent/",
  "_agents/",
  "_agent/",
  ".gemini/",
] as const;

export const PROTECTED_EXACT_PATHS: ReadonlySet<string> = new Set([
  "package.json",
  "AGENTS.md",
  "CLAUDE.md",
  "GEMINI.md",
  // PJR-CVE5: `lefthook-local.yml` などは、主の設定を変えずに hook のコマンドを足せる。
  ...LEFTHOOK_CONFIG_FILES,
  ".gitlab-ci.yml",
  ".gitlab-ci.yaml",
  "azure-pipelines.yml",
  "azure-pipelines.yaml",
  "Jenkinsfile",
  // PJR-94X6: agent への指示、provider と npm の設定、検査と Git が読み込む設定、hook の導入。
  ".github/copilot-instructions.md",
  "opencode.json",
  ".npmrc",
  ".remarkrc.yaml",
  ".gitattributes",
  "tools/install-lefthook.mjs",
  // 起動するコマンド（MCP・言語サーバー）と hook を書ける provider の設定。`claude -p` は
  // `.mcp.json` のサーバーを確認なしで起動する。
  ".mcp.json",
  ".github/mcp.json",
  ".github/lsp.json",
  "opencode.jsonc",
  ".agents/hooks.json",
  ".agents/mcp_config.json",
  // Antigravity が読む置き場を `.agents/` の外へ足せる一覧。
  ".agents/plugins.json",
  ".agents/agents.json",
  ".agents/skills.json",
  ".agents/rules.json",
  ".agents/workflows.json",
]);

// 保護するディレクトリとその親。Git はディレクトリを単独のパスとして出さないため、この名前の
// パスが出るのはリンクかファイルに替えたときで、リンクなら保護の対象外の場所の設定を読ませられる。
// `node_modules` は、依存を共有するために人がリンクにするため含めない。
const PROTECTED_LINK_PATHS: ReadonlySet<string> = new Set([
  ".config",
  ...PROTECTED_DIRECTORY_PREFIXES.filter((prefix) => prefix !== "node_modules/").flatMap(
    (prefix) => {
      const segments = prefix.slice(0, -1).split("/");
      return segments.map((_, index) => segments.slice(0, index + 1).join("/"));
    },
  ),
]);

// PJR-94X6: 配布する `lefthook.yml` が呼ぶ hook のスクリプト。`tools/` の全体を保護すると、
// リポジトリ自身の道具を直す task まで止まるため、配布するスクリプトの名前だけを対象にする。
// provider の権限設定（`Edit(./<glob>)`）と照合できるよう、glob で持つ。
export const PROTECTED_PATH_GLOBS = ["tools/specdojo-*.mjs"] as const;

const PROTECTED_PATH_GLOB_PATTERNS = PROTECTED_PATH_GLOBS.map(
  (glob) =>
    new RegExp(
      `^${glob
        .split("*")
        .map((part) => part.replace(/[.+?^${}()|[\]\\]/g, "\\$&"))
        .join("[^/]*")}$`,
    ),
);

// PJR-QMYP: 文書の検査と整形の道具が、対象のファイルの場所から上へたどって読む設定。JavaScript の設定は
// そのまま実行され、データの設定（YAML など）も plugin として手元の JavaScript を読み込めるため、
// 形式によらず、どの階層でも保護する。`.markdownlint.yaml` のように規則の値しか書けない設定は、
// コードを実行できず変更も差分に出るため含めない。`.gitattributes` は `-diff` で確認の差分を隠せる。
const PROTECTED_NAMES_AT_ANY_DEPTH =
  /^(?:\.remarkrc(?:\.[^/]+)?|\.prettierrc(?:\.[^/]+)?|prettier\.config\.[^/]+|\.markdownlint-cli2\.[^/]+|\.markdownlint\.[cm]?js|\.gitattributes)$/;

// Claude Code は、下の階層の `.claude/skills/` も、その階層のファイルを扱った時点で読む。skill は
// hook と許可（`allowed-tools`）を書ける。末尾が `.claude` か `.claude/skills` のパスは、リンクか
// ファイルに替えたもの。
const NESTED_CLAUDE_SKILLS = /(?:^|\/)\.claude(?:\/skills(?:\/.+)?)?$/;

function isProtectedNameAtAnyDepth(normalized: string): boolean {
  const segments = normalized.split("/");
  // 入れ子の `node_modules` の package が自分用に持つ設定は、リポジトリの文書には効かない。
  if (segments.includes("node_modules")) return false;
  if (NESTED_CLAUDE_SKILLS.test(normalized)) return true;
  return PROTECTED_NAMES_AT_ANY_DEPTH.test(segments[segments.length - 1]);
}

// 配下の全体は保護しないが、直下に保護対象のファイルを持つディレクトリ。起動前後の比較では
// 直下のファイルだけを見る。
const SNAPSHOT_SHALLOW_DIRECTORIES = ["tools", ".github"] as const;

const SNAPSHOT_DIRECTORY_ROOTS = [
  "node_modules/specdojo",
  // PJR-94X6: 親の検証と hook が起動する package。`node_modules` は ignore のため統合前の
  // 再検査に出ず、起動前後の比較だけが検知できる。`.bin` は多くがリンクで、リンク先の
  // 差し替えと実体への置き換えを検知する。
  "node_modules/.bin",
  "node_modules/@specdojo",
  ".specdojo",
  ".agents/rules",
  ".agents/skills",
  ".claude",
  ".codex",
  ".opencode",
  ".github/agents",
  ".github/workflows",
  ".gitlab/ci",
  ".circleci",
  ".azure-pipelines",
  ".jenkins",
  ".github/instructions",
  ".devcontainer",
  ".husky",
  ".lefthook",
  ".lefthook-local",
  ".github/actions",
  ".github/copilot",
  ".github/hooks",
  ".github/extensions",
  ".github/skills",
  ".agents/plugins",
  ".agents/agents",
  ".agents/sidecars",
  ".agent",
  "_agents",
  "_agent",
  ".gemini",
] as const;

// 保護対象ディレクトリの配下にあるが、設定ではなく再生成可能な既知の生成物。
// 任意の gitignore 対象を除外すると、agent が .gitignore と新規設定を同時に作ることで
// ガードをすり抜けられるため、生成物として用途が確定しているパスだけを列挙する。
// `.specdojo/specdojo.local.config.json`（PJR-NC9R）は gitignore 済みでも設定であり、repos の
// 差し替え・追加で commit の許可範囲を変えるため、ここに含めず `.specdojo/` の保護対象に残す。
// `.opencode/` の 4 件は opencode が起動時に作る実行時生成物で、親 runner / hook / CI の
// 実行内容を変えない。指示ファイル（`.opencode/AGENTS.md`、`.opencode/agents/**`）は
// ここに含めず、保護対象のままにする。
// 手元の設定（`.claude/settings.local.json`、`.github/copilot/settings.local.json`）は、ignore
// 済みでも hook と許可を書ける設定で、provider が無人の実行で書くこともないため、含めない。
const GENERATED_PATHS = new Set([
  ".specdojo/doc-index.json",
  ".opencode/.gitignore",
  ".opencode/package.json",
  ".opencode/package-lock.json",
  ".opencode/bun.lock",
]);

// opencode は起動のたびに `.opencode/package.json` へ自分の plugin の依存を書き、そこから導入する。
// このファイルは `scripts`・`trustedDependencies`・ほかの依存を書けば次の起動でコードが動く設定
// でもあるため、ignore 済みでも、opencode が書く分を除いた残りを比べる。
const OPENCODE_PACKAGE_JSON = ".opencode/package.json";
const OPENCODE_OWN_PACKAGE = /^@opencode-ai\/[a-z0-9._-]+$/;
// registry の版だけ。URL・git・`file:`・`npm:` の別名は、導入元を差し替えられる。
const REGISTRY_VERSION = /^(?:latest|[\^~]?\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)$/;
const INERT_PACKAGE_KEYS = new Set(["name", "version", "private", "description", "license"]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

// 設定として働く部分の fingerprint。opencode が書く分しか無ければ undefined（ファイルが無いのと同じ）。
function opencodePackageSettings(path: string): string | undefined {
  const whole = fingerprint(path);
  if (!whole.startsWith("file:")) return whole;
  let parsed: unknown;
  try {
    parsed = JSON.parse(readFileSync(path, "utf8"));
  } catch {
    return whole;
  }
  if (!isRecord(parsed)) return whole;
  const settings: [string, unknown][] = [];
  for (const [key, value] of Object.entries(parsed)) {
    if (INERT_PACKAGE_KEYS.has(key)) continue;
    if ((key === "dependencies" || key === "devDependencies") && isRecord(value)) {
      const others = Object.entries(value).filter(
        ([name, spec]) =>
          !(
            OPENCODE_OWN_PACKAGE.test(name) &&
            typeof spec === "string" &&
            REGISTRY_VERSION.test(spec)
          ),
      );
      if (others.length > 0) settings.push([key, others.sort(([a], [b]) => (a < b ? -1 : 1))]);
      continue;
    }
    settings.push([key, value]);
  }
  if (settings.length === 0) return undefined;
  settings.sort(([a], [b]) => (a < b ? -1 : 1));
  return `settings:${createHash("sha256").update(JSON.stringify(settings)).digest("hex")}`;
}

// git の ignore 判定が行えない場合でも除外してよい生成物。内容が設定として働かず、
// 親 runner / hook / CI の実行内容や agent の権限を変えないものだけを列挙する。
const SAFE_WHEN_IGNORE_UNKNOWN = new Set([".specdojo/doc-index.json"]);

// provider が agent 実行時に作る作業ディレクトリ。配下のファイル数が多く個別に列挙できないため
// prefix で判定する。GENERATED_PATHS と同じく、ignore 済みであることを併せて条件にする。
const GENERATED_DIRECTORY_PREFIXES = [".opencode/node_modules/", ".claude/worktrees/"] as const;

function isGeneratedCandidate(path: string): boolean {
  if (GENERATED_PATHS.has(path)) return true;
  return GENERATED_DIRECTORY_PREFIXES.some((prefix) => path.startsWith(prefix));
}

function isGeneratedDirectoryRoot(path: string): boolean {
  const normalized = `${normalizeRepoPath(path).replace(/\/+$/, "")}/`;
  return GENERATED_DIRECTORY_PREFIXES.some((prefix) => prefix === normalized);
}

// 親の検証と hook が起動する道具は、`package.json` の script と lefthook の設定が名前で呼ぶ、
// リポジトリの直接の依存である。その package の中身を書き換えれば、道具の設定を変えずに agent の
// コードが sandbox の外で動く。`node_modules` は ignore 済みで統合の前の確かめに出ないため、
// 起動前後の比較に加える。依存が持つ依存（間接の依存）は、全体をたどると時間がかかるため比べない。
const DEPENDENCY_FIELDS = [
  "dependencies",
  "devDependencies",
  "optionalDependencies",
  "peerDependencies",
] as const;
// `..` や区切りを含む名前で `node_modules` の外をたどらせない。
const PACKAGE_NAME = /^(?:@[a-z0-9][a-z0-9._~-]*\/)?[a-z0-9][a-z0-9._~-]*$/i;

/** `node_modules/<name>` of each direct dependency in the root `package.json`, sorted. */
function directDependencyRoots(repoRoot: string): string[] {
  let manifest: unknown;
  try {
    manifest = JSON.parse(readFileSync(join(repoRoot, "package.json"), "utf8"));
  } catch {
    return [];
  }
  if (!isRecord(manifest)) return [];
  const names = new Set<string>();
  for (const field of DEPENDENCY_FIELDS) {
    const dependencies = manifest[field];
    if (!isRecord(dependencies)) continue;
    for (const name of Object.keys(dependencies)) {
      if (PACKAGE_NAME.test(name)) names.add(name);
    }
  }
  return [...names]
    .map((name) => `node_modules/${name}`)
    .filter(
      (root) =>
        !SNAPSHOT_DIRECTORY_ROOTS.some(
          (covered) => root === covered || root.startsWith(`${covered}/`),
        ),
    )
    .sort();
}

export type AgentProtectedConfigSnapshot = Readonly<{
  /** Protected path to the fingerprint of its content. */
  files: ReadonlyMap<string, string>;
  /**
   * `node_modules/<name>` of the direct dependencies whose content is compared. Decided before
   * the agent starts and reused after it exits, like `unsearchedDirectories`.
   */
  dependencyRoots: readonly string[];
  /**
   * Top-level directories left out of the search for nested tool configuration. Decided before the
   * agent starts and reused after it exits, so that ignore rules the agent writes have no effect.
   */
  unsearchedDirectories: ReadonlySet<string>;
}>;

// `git check-ignore` の結果。git が使えない、または想定外の終了コードなら undefined を返す。
function gitIgnoredPaths(
  repoRoot: string,
  paths: readonly string[],
): ReadonlySet<string> | undefined {
  // `.git` を向け直された置き場では git を流さず、判定不能として扱う。
  if (refusedGitReason(repoRoot)) return undefined;
  const result = spawnSync("git", ["check-ignore", "--no-index", "-z", "--stdin"], {
    cwd: repoRoot,
    env: gitEnvironment(),
    input: `${paths.join("\0")}\0`,
    encoding: "utf8",
  });
  // 0: 1件以上が ignore 対象、1: 該当なし。それ以外は git が使えないなどの異常系。
  if (result.error || (result.status !== 0 && result.status !== 1)) return undefined;
  return new Set(
    (result.stdout ?? "")
      .split("\0")
      .filter((path) => path !== "")
      .map((path) => normalizeRepoPath(path)),
  );
}

// `.specdojo/doc-index.json` のように、保護対象ディレクトリの下にある gitignore 済みの生成物を
// 除外する。agent は共通規約に従って `index build` などの再生成コマンドを実行するため、生成物まで
// 保護対象に含めると、規約どおりの検証を行っただけで違反として扱われてしまう。
//
// 判定は「追跡されていない」ではなく「ignore されている」で行う。未追跡のファイルをすべて除外すると、
// agent が新しい設定ファイル（例: `.specdojo/claude/settings.<mode>.json`）を作って保護をすり抜け
// られるため、ignore 済みの生成物だけを対象から外す。
//
// git が使えない、または想定外の終了コードで失敗した場合は除外せず、全候補を保護対象のままにする。
function ignoredGeneratedPaths(
  repoRoot: string,
  candidates: readonly string[],
): ReadonlySet<string> {
  const generatedCandidates = candidates
    .map((path) => normalizeRepoPath(path))
    .filter(isGeneratedCandidate);
  if (generatedCandidates.length === 0) return new Set();
  // 判定不能時は、内容が設定として働かない生成物（SAFE_WHEN_IGNORE_UNKNOWN）だけを除外し、
  // それ以外は保護対象に残す。`.opencode/package.json` のように次の起動で動くコードを書ける
  // ファイルを判定不能のまま除外すると、保護をすり抜けられるため。
  return (
    gitIgnoredPaths(repoRoot, generatedCandidates) ??
    new Set(generatedCandidates.filter((path) => SAFE_WHEN_IGNORE_UNKNOWN.has(path)))
  );
}

function normalizeRepoPath(path: string): string {
  return path.replaceAll("\\", "/").replace(/^\.\//, "");
}

export function isAgentProtectedConfigPath(path: string): boolean {
  const normalized = normalizeRepoPath(path);
  if (PROTECTED_EXACT_PATHS.has(normalized)) return true;
  if (PROTECTED_LINK_PATHS.has(normalized)) return true;
  if (PROTECTED_DIRECTORY_PREFIXES.some((prefix) => normalized.startsWith(prefix))) return true;
  if (/^(?:commitlint\.config\.[^/]+|\.commitlintrc(?:\.[^/]+)?)$/.test(normalized)) return true;
  if (PROTECTED_PATH_GLOB_PATTERNS.some((pattern) => pattern.test(normalized))) return true;
  return isProtectedNameAtAnyDepth(normalized);
}

// snapshot と統合直前の再検査で同じ保護境界を使う。isAgentProtectedConfigPath は
// path だけで設定候補を分類し、この関数が repository の ignore 規則と既知の生成物定義を
// 組み合わせて、実際に block すべきパスを返す。
export function agentProtectedConfigPaths(
  repoRoot: string,
  candidates: readonly string[],
): string[] {
  const protectedPaths = [
    ...new Set(
      candidates.map((path) => normalizeRepoPath(path)).filter(isAgentProtectedConfigPath),
    ),
  ];
  const ignoredGenerated = ignoredGeneratedPaths(repoRoot, protectedPaths);
  return protectedPaths
    .filter((path) => !ignoredGenerated.has(path))
    .sort((a, b) => a.localeCompare(b));
}

function fingerprint(path: string): string {
  const stat = lstatSync(path);
  if (stat.isSymbolicLink()) return `link:${readlinkSync(path)}`;
  if (!stat.isFile()) return `other:${stat.mode}:${stat.size}`;
  return `file:${createHash("sha256").update(readFileSync(path)).digest("hex")}`;
}

function addTreeFiles(repoRoot: string, rootPath: string, out: Map<string, string>): void {
  // リンク先の無いリンクも、置き換えとして記録する。
  const stat = lstatSync(rootPath, { throwIfNoEntry: false });
  if (!stat) return;
  if (!stat.isDirectory()) {
    const relPath = normalizeRepoPath(relative(repoRoot, rootPath).split(sep).join("/"));
    if (isAgentProtectedConfigPath(relPath)) out.set(relPath, fingerprint(rootPath));
    return;
  }
  for (const entry of readdirSync(rootPath, { withFileTypes: true })) {
    const entryPath = join(rootPath, entry.name);
    if (entry.isDirectory()) {
      // `.opencode/node_modules` のような実行時生成ディレクトリは数百〜数千ファイルになる。
      // ignore 済みなら走査して fingerprint を取っても結果は除外されるため、入口で辿らない。
      // ignore されていない場合や git の判定に失敗した場合は、保護対象として検出するため走査する。
      const relDir = normalizeRepoPath(relative(repoRoot, entryPath).split(sep).join("/"));
      if (
        isGeneratedDirectoryRoot(relDir) &&
        ignoredGeneratedPaths(repoRoot, [`${relDir}/`]).has(`${relDir}/`)
      )
        continue;
      addTreeFiles(repoRoot, entryPath, out);
      continue;
    }
    const relPath = normalizeRepoPath(relative(repoRoot, entryPath).split(sep).join("/"));
    if (isAgentProtectedConfigPath(relPath)) out.set(relPath, fingerprint(entryPath));
  }
}

function errorCode(error: unknown): string | undefined {
  return (error as NodeJS.ErrnoException | undefined)?.code;
}

// PJR-9ZYH: 本体の作業ツリーの `tmp/` のように、ignore 済みで大きく、ほかの作業も書き込む最上位の
// ディレクトリ。入れ子の設定の走査から外す。次のものは外さず、今までどおり走査する。
// - linked worktree（run の作業ツリー）: ほかの作業と共有せず小さいため、範囲を狭める理由が無い。
// - 最上位より下の ignore 済みディレクトリ: `docs/**/generated/` のように検査の道具が読むものがある。
// - `docs`: 利用者が ignore していても、配布する検査のコマンドが `docs/**` を読む。
// - 追跡するファイルを含むディレクトリと、git で判定できないとき。
function ignoredTopLevelDirectories(repoRoot: string): ReadonlySet<string> {
  const none: ReadonlySet<string> = new Set();
  if (!lstatSync(join(repoRoot, ".git"), { throwIfNoEntry: false })?.isDirectory()) return none;
  const directories = readdirSync(repoRoot, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .filter((name) => name !== ".git" && name !== "node_modules" && name.toLowerCase() !== "docs");
  if (directories.length === 0) return none;
  const ignoredPaths = gitIgnoredPaths(
    repoRoot,
    directories.map((name) => `${name}/`),
  );
  const ignored = directories.filter((name) => ignoredPaths?.has(`${name}/`));
  if (ignored.length === 0) return none;
  const tracked = spawnSync("git", ["--literal-pathspecs", "ls-files", "-z", "--", ...ignored], {
    cwd: repoRoot,
    env: gitEnvironment(),
    encoding: "utf8",
  });
  if (tracked.error || tracked.status !== 0) return none;
  const withTrackedFiles = new Set(tracked.stdout.split("\0").map((path) => path.split("/")[0]));
  return new Set(ignored.filter((name) => !withTrackedFiles.has(name)));
}

// どの階層でも保護する名前を探す。今の ignore の規則は agent が変えられるため、走査を省く根拠に
// しない。省くのは、起動の前に決めた最上位のディレクトリ（unsearched）だけにする。
// 作業ツリー全体をたどるため、並行の作業が途中で消したファイルとディレクトリは無いものとして扱う。
function addNestedToolConfigs(
  repoRoot: string,
  relDir: string,
  unsearched: ReadonlySet<string>,
  out: Map<string, string>,
): void {
  let entries: Dirent[];
  try {
    entries = readdirSync(join(repoRoot, relDir), { withFileTypes: true });
  } catch (error) {
    // 権限が無く読めない場所の設定は、同じ利用者で動く検査の道具も読めない。
    if (["ENOENT", "ENOTDIR", "EACCES", "EPERM"].includes(errorCode(error) ?? "")) return;
    throw error;
  }
  for (const entry of entries) {
    const relPath = relDir === "" ? entry.name : `${relDir}/${entry.name}`;
    if (entry.isDirectory()) {
      if (entry.name === ".git" || entry.name === "node_modules") continue;
      if (unsearched.has(relPath)) continue;
      // 全体を保護するディレクトリは SNAPSHOT_DIRECTORY_ROOTS が見る。
      if (PROTECTED_DIRECTORY_PREFIXES.some((prefix) => `${relPath}/`.startsWith(prefix))) continue;
      addNestedToolConfigs(repoRoot, relPath, unsearched, out);
      continue;
    }
    if (!isProtectedNameAtAnyDepth(relPath)) continue;
    try {
      out.set(relPath, fingerprint(join(repoRoot, relPath)));
    } catch (error) {
      if (errorCode(error) !== "ENOENT") throw error;
    }
  }
}

// in-place 実行では人間が先に行った未 commit 変更を妨げないよう、agent 起動直前の
// ファイル内容を保存し、終了後に内容が変わった保護対象だけを agent 由来と判定する。
export function captureAgentProtectedConfigSnapshot(
  repoRoot: string,
): AgentProtectedConfigSnapshot {
  const unsearchedDirectories = ignoredTopLevelDirectories(repoRoot);
  const dependencyRoots = directDependencyRoots(repoRoot);
  return {
    files: protectedConfigFiles(repoRoot, unsearchedDirectories, dependencyRoots),
    dependencyRoots,
    unsearchedDirectories,
  };
}

function protectedConfigFiles(
  repoRoot: string,
  unsearchedDirectories: ReadonlySet<string>,
  dependencyRoots: readonly string[],
): ReadonlyMap<string, string> {
  const snapshot = new Map<string, string>();
  for (const entry of readdirSync(repoRoot, { withFileTypes: true })) {
    if (entry.isDirectory()) continue;
    if (!isAgentProtectedConfigPath(entry.name)) continue;
    snapshot.set(entry.name, fingerprint(join(repoRoot, entry.name)));
  }
  for (const relRoot of [...SNAPSHOT_DIRECTORY_ROOTS, ...dependencyRoots]) {
    addTreeFiles(repoRoot, join(repoRoot, relRoot), snapshot);
  }
  for (const relDir of SNAPSHOT_SHALLOW_DIRECTORIES) {
    const dirPath = join(repoRoot, relDir);
    if (!existsSync(dirPath) || !lstatSync(dirPath).isDirectory()) continue;
    for (const entry of readdirSync(dirPath, { withFileTypes: true })) {
      if (entry.isDirectory()) continue;
      const relPath = `${relDir}/${entry.name}`;
      if (isAgentProtectedConfigPath(relPath)) {
        snapshot.set(relPath, fingerprint(join(dirPath, entry.name)));
      }
    }
  }
  // 親のディレクトリ（`.config`・`.agents` など）がリンクでも、道具と同じくリンク先の設定を見る。
  for (const relPath of PROTECTED_EXACT_PATHS) {
    const filePath = join(repoRoot, relPath);
    const stat = lstatSync(filePath, { throwIfNoEntry: false });
    if (stat && !stat.isDirectory()) snapshot.set(relPath, fingerprint(filePath));
  }
  addNestedToolConfigs(repoRoot, "", unsearchedDirectories, snapshot);
  const protectedPaths = new Set(agentProtectedConfigPaths(repoRoot, [...snapshot.keys()]));
  for (const path of [...snapshot.keys()]) {
    if (protectedPaths.has(path)) continue;
    const settings =
      path === OPENCODE_PACKAGE_JSON ? opencodePackageSettings(join(repoRoot, path)) : undefined;
    if (settings === undefined) snapshot.delete(path);
    else snapshot.set(path, settings);
  }
  return snapshot;
}

export function changedAgentProtectedConfigPaths(
  repoRoot: string,
  before: AgentProtectedConfigSnapshot,
): string[] {
  const after = protectedConfigFiles(
    repoRoot,
    before.unsearchedDirectories,
    before.dependencyRoots,
  );
  const allPaths = new Set([...before.files.keys(), ...after.keys()]);
  return [...allPaths]
    .filter((path) => before.files.get(path) !== after.get(path))
    .sort((a, b) => a.localeCompare(b));
}

/**
 * One repository of an agent run. `name` is undefined for the project repository (the agent's
 * cwd) and the `repos[].name` for a product worktree, whose paths are reported as `<name>:<path>`.
 */
export type AgentRepoRoot = { name?: string; root: string };

export type AgentRepoProtectedConfigSnapshot = ReadonlyArray<{
  repo: AgentRepoRoot;
  snapshot: AgentProtectedConfigSnapshot;
}>;

export type AgentRepoPathChanges = { repo: AgentRepoRoot; paths: string[] };

/** Qualify a repository-relative path with its product repository name (`<name>:<path>`). */
export function qualifyRepoPath(repo: Pick<AgentRepoRoot, "name">, path: string): string {
  return repo.name ? `${repo.name}:${path}` : path;
}

// PJR-98G4: 保護パスの一覧はプロダクトリポジトリにもそのまま適用する。プロダクト側の
// `package.json` や CI 設定も、親 runner・hook・CI の実行内容を変えうるため。
export function captureAgentProtectedConfigAcrossRepos(
  repos: readonly AgentRepoRoot[],
): AgentRepoProtectedConfigSnapshot {
  return repos.map((repo) => ({ repo, snapshot: captureAgentProtectedConfigSnapshot(repo.root) }));
}

/** Changed protected paths per repository; repositories without changes are omitted. */
export function changedAgentProtectedConfigAcrossRepos(
  before: AgentRepoProtectedConfigSnapshot,
): AgentRepoPathChanges[] {
  return before
    .map(({ repo, snapshot }) => ({
      repo,
      paths: changedAgentProtectedConfigPaths(repo.root, snapshot),
    }))
    .filter((change) => change.paths.length > 0);
}

/** Flatten per-repository changes to qualified paths for block messages. */
export function qualifiedRepoPaths(changes: readonly AgentRepoPathChanges[]): string[] {
  return changes.flatMap((change) =>
    change.paths.map((path) => qualifyRepoPath(change.repo, path)),
  );
}

// 利用者の設定の色や外部の diff で形が変わると、伏せる行を見分けられず、適用もできない。
const DIFF_ARGS = ["diff", "--no-color", "--no-ext-diff", "--no-textconv", "--unified=3"] as const;

// block した変更を人が判断できるよう、対象パスごとの差分を git から取得する。
// diff は差分ありで status 1 を返すため、0 と 1 のみ結果として採用する。
type GitTextResult = { text: string; failure?: string };

function gitFailure(result: ReturnType<typeof gitResult>): string {
  const detail = result.error?.message || (typeof result.stderr === "string" ? result.stderr : "");
  const normalized = detail.trim().replace(/\s+/g, " ");
  if (normalized) return normalized.slice(0, 500);
  return `git exited with status ${result.status ?? "unknown"}`;
}

function gitDiffText(repoRoot: string, args: readonly string[]): GitTextResult {
  const result = gitResult(repoRoot, [...args]);
  if (result.error || (result.status !== 0 && result.status !== 1)) {
    return { text: "", failure: gitFailure(result) };
  }
  return { text: typeof result.stdout === "string" ? result.stdout : "" };
}

function untrackedProtectedPaths(
  repoRoot: string,
  paths: readonly string[],
): { paths: ReadonlySet<string>; failure?: string } {
  const result = gitResult(repoRoot, [
    "status",
    "--porcelain",
    "--untracked-files=all",
    "-z",
    "--",
    ...paths,
  ]);
  if (result.error || result.status !== 0) {
    return { paths: new Set(), failure: gitFailure(result) };
  }
  const stdout = typeof result.stdout === "string" ? result.stdout : "";
  const untracked = new Set<string>();
  for (const entry of stdout.split("\0")) {
    if (!entry.startsWith("?? ")) continue;
    untracked.add(normalizeRepoPath(entry.slice(3)));
  }
  return { paths: untracked };
}

// 未追跡の新規ファイルは git diff の対象にならないため、適用者が内容を判断できるよう
// 現在の内容を追加行として組み立てる。git command 自体の失敗時にはこの処理へフォールバックしない。
function addedFileDiff(repoRoot: string, path: string, note: string): string {
  const absolutePath = join(repoRoot, path);
  if (!existsSync(absolutePath)) return "";
  let content: string;
  try {
    content = readFileSync(absolutePath, "utf8");
  } catch {
    return "";
  }
  const header = `# ${path}: ${note}\n--- /dev/null\n+++ b/${path}`;
  if (content.includes("\0")) return `${header}\n# binary content omitted`;
  const lines = content.split("\n");
  if (lines.at(-1) === "") lines.pop();
  if (lines.length === 0) return `${header}\n@@ -0,0 +0,0 @@`;
  return [header, `@@ -0,0 +1,${lines.length} @@`, ...lines.map((line) => `+${line}`)].join("\n");
}

// 対象パスごとの提案差分を1つのテキストにまとめる。差分を取得できないパスは、
// 取得できなかったことが分かる注記を残し、他パスの差分は落とさない。result は commit されるため、
// 認証情報を含みうる値は伏せ、伏せたことを差分の前の行に書く（`exec handoff apply` もこの行を見る）。
export function describeAgentProtectedConfigChanges(
  repoRoot: string,
  paths: readonly string[],
  locale?: OutputLocale,
): string {
  if (paths.length === 0) return "";
  const t = execTranslator(locale);
  const untracked = untrackedProtectedPaths(repoRoot, paths);
  const sections: string[] = [];
  const addDiff = (path: string, diff: string): void => {
    const { text, redacted } = redactProtectedDiff(path, diff.trimEnd());
    sections.push(redacted ? `# ${path}: ${t("protection.diff.redacted")}\n${text}` : text);
  };
  for (const path of paths) {
    if (untracked.failure) {
      sections.push(
        `# ${path}: ${t("protection.diff.statusFailed", { detail: untracked.failure })}`,
      );
      continue;
    }
    if (untracked.paths.has(path)) {
      const added = addedFileDiff(repoRoot, path, t("protection.diff.untracked"));
      if (added.trim() === "") {
        sections.push(`# ${path}: ${t("protection.diff.untrackedUnreadable")}`);
      } else {
        addDiff(path, added);
      }
      continue;
    }

    const againstHead = gitDiffText(repoRoot, [...DIFF_ARGS, "HEAD", "--", path]);
    if (againstHead.text.trim() !== "") {
      addDiff(path, againstHead.text);
      continue;
    }
    const workingTree = gitDiffText(repoRoot, [...DIFF_ARGS, "--", path]);
    if (workingTree.text.trim() !== "") {
      addDiff(path, workingTree.text);
      continue;
    }

    const failures = [againstHead.failure, workingTree.failure].filter(Boolean);
    sections.push(
      failures.length > 0
        ? `# ${path}: ${t("protection.diff.diffFailed", { detail: [...new Set(failures)].join(" / ") })}`
        : `# ${path}: ${t("protection.diff.empty")}`,
    );
  }
  return sections.join("\n");
}

export function agentProtectedConfigViolation(paths: readonly string[]): string {
  return (
    "agent-config-write: protected configuration changes detected; " +
    `paths=${paths.join(", ")}; ` +
    "agent must record the required change in the result handoff for human or orchestrator application"
  );
}
