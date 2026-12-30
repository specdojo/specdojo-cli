import { Command } from "commander";
import { execFileSync } from "node:child_process";
import {
  chmodSync,
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, relative, sep } from "node:path";
import { afterAll, afterEach, expect, vi } from "vitest";
import { registerExecCommands } from "../../../src/exec/exec.js";
import { isRunLogPath, listRunRecords } from "../../../src/exec/run-records.js";
import { gitEnvironment } from "../../../src/exec/worktree.js";
import { buildRegisterEvent, serializeRegisterEvents } from "../../../src/register/events.js";
import { registerRegisterCommands } from "../../../src/register/register.js";
import type { SpecDojoRepoConfig } from "../../../src/shared/specdojo-config.js";
import { registerConfigCommands } from "../../../src/shared/specdojo-config.js";

// PJR-TNDH: `exec run --register` を executor/reporter パイプラインで実行する E2E 検証の共通の fixture。
// テストは register-pipeline-e2e*.integration.test.ts の 4 ファイルに分けている（PJR-N4R1）。
// register 項目は agent_pipeline を持たないため、--executor-by / --reporter-by の明示指定だけで
// pipeline モードへ切り替わることと、reporter が result 本文を描画して register が review へ
// 遷移することを、実際の CLI 経路（register start/review の実プロセス起動を含む）で確認する。
//
// register の状態遷移（start/review/wait）は spawnSelf 経由で specdojo CLI 自身を再帰的に
// 子プロセス起動する。selfRunArgs は process.argv[1] が ".ts" で終わる場合、
// specdojoRootDir()/node_modules/.bin/tsx を探すため、一時リポジトリへ実リポジトリの
// node_modules をシンボリックリンクし、process.argv[1] を実リポジトリの src/specdojo.ts へ
// 差し替えることで、一時プロジェクトを cwd としたまま実際の CLI 呼び出しを成立させる。

export const REAL_REPO_ROOT = join(__dirname, "..", "..", "..");
export const originalCwd = process.cwd();
export const originalArgv1 = process.argv[1];
export const ENV_KEYS = ["SPECDOJO_PROJECT", "SPECDOJO_SCHEDULE_PATH", "SPECDOJO_EXECUTION_PATH"];
export const originalEnv = Object.fromEntries(ENV_KEYS.map((key) => [key, process.env[key]]));

export function clearProjectEnv(): void {
  for (const key of ENV_KEYS) delete process.env[key];
}

export async function runExec(args: string[]): Promise<void> {
  clearProjectEnv();
  process.exitCode = undefined;
  const program = new Command();
  program.exitOverride();
  registerExecCommands(program);
  await program.parseAsync(["node", "specdojo", "exec", ...args]);
}

export async function runRegister(args: string[]): Promise<void> {
  clearProjectEnv();
  process.exitCode = undefined;
  const program = new Command();
  program.exitOverride();
  registerRegisterCommands(program);
  await program.parseAsync(["register", ...args], { from: "user" });
}

export async function runConfig(args: string[]): Promise<void> {
  const program = new Command();
  program.exitOverride();
  registerConfigCommands(program);
  await program.parseAsync(["config", ...args], { from: "user" });
}

export function git(cwd: string, ...args: string[]): string {
  return execFileSync("git", args, { cwd, encoding: "utf8", env: gitEnvironment() }).trim();
}

export const PROJECT_BASE = "docs/ja/projects/test";
export const REGISTER_REL = `${PROJECT_BASE}/controls/project-register`;
export const SCHEDULE_REL = `${PROJECT_BASE}/schedule`;
export const EXECUTION_REL = `${PROJECT_BASE}/execution`;
export const ORIGINAL_PACKAGE = `${JSON.stringify(
  { scripts: { "test:integration": 'node -e "process.exit(0)"' } },
  null,
  2,
)}\n`;
export const PARTIAL_ARTIFACT = "partial-first-attempt.md";
export const CONCURRENT_ARTIFACT = "concurrent-artifact.md";
// PJR-69VP: exec-multi-repo はプロジェクト worktree（cwd）にも成果物を書き、cwd を記録する。
// register 由来のタスクは既知の成果物ディレクトリ外の新規ファイルを commit しないため docs/ に置く。
export const MULTI_REPO_ARTIFACT = "docs/multi-repo-artifact.md";
export const AGENT_CWD_RECORD = "docs/agent-cwd.txt";
// PJR-3KWM: exec-commit-body はプロダクトの commit の本文を報告し、受け取った指示の有無を記録する。
export const COMMIT_BODY_PROMPT_RECORD = "docs/commit-body-prompt.json";
/** Bodies exec-commit-body reports; app1 carries a Refs line and a long line to normalize. */
export const REPORTED_COMMIT_BODIES = {
  app1: `Explain why app1 needs the feature.\nRefs: test:PJR-AB12\n\n- ${"long ".repeat(30).trim()}`,
  app2: "Explain why app2 needs the feature.",
};
/** The stderr agy printed when headless mode auto-denied a tool permission (PJR-B0TV). */
export const AGY_NO_OUTPUT_STDERR =
  'jetski: no output produced — a tool required the "command" permission that headless mode cannot prompt for, so it was auto-denied';
export const TRACE_KEY = "test:PJR-AB12";
export const TASK_DIR_NAME = "test-PJR-AB12";
export const EXEC_BRANCH = `exec/${TASK_DIR_NAME}`;
// PJR-7VTQ: 設定が無いときのプロダクトの作業ブランチは `feature/{topic}`（個票は pjr-ab12-pipeline-test.md）。
export const PRODUCT_BRANCH = "feature/pipeline-test";

export const CONFIG = {
  version: 1,
  current_project: "test",
  projects: {
    test: {
      base_path: "docs/ja/projects/test",
      catalog_path: "010-deliverables-catalog",
      schedule_path: "schedule",
      execution_path: "execution",
      project_register_path: "controls/project-register",
      members_path: "pm-members.yaml",
      run: { register_date_timezone: "UTC" },
    },
  },
};

export function buildIndex(): string {
  return [
    "---",
    "specdojo:",
    "  id: test:pjr-index",
    "  type: project",
    "  status: ready",
    "---",
    "",
    "# プロジェクト登録簿",
    "",
    "## 1. 登録項目一覧: `./generated/pjr-index.md`",
    "",
  ].join("\n");
}

export function buildGeneratedIndex(): string {
  return [
    "---",
    "specdojo:",
    "  id: test:pjr-index",
    "  type: project",
    "  status: ready",
    "  rulebook: specdojo:pjr-rulebook",
    "---",
    "",
    "# プロジェクト登録簿",
    "",
    "## 1. 登録項目一覧",
    "",
    "| ID | ステータス | タイトル |",
    "| --- | --- | --- |",
    "| PJR-AB12 | open | pipeline test item |",
    "",
  ].join("\n");
}

export function buildTicket(id: string): string {
  return [
    "---",
    "specdojo:",
    `  id: test:${id.toLowerCase()}-topic`,
    "  type: project",
    "  status: draft",
    "  rulebook: specdojo:pjr-rulebook",
    "  part_of:",
    "    - test:pjr-index",
    "  item_type: todo",
    "  item_status: open",
    "  priority: medium",
    "  owner: ARC",
    '  registered_at: "2026-08-01T00:00:00Z"',
    '  due_on: "2026-08-31"',
    "---",
    "",
    `# ${id} pipeline test item`,
    "",
    "## 1. 概要",
    "",
    "executor/reporter pipeline の E2E 検証用ダミー項目。",
    "",
    "## 2. 完了条件",
    "",
    "- ダミーの完了条件。",
    "",
    "## 3. 作業内容",
    "",
    "| No | 作業 | 担当 | 状態 | メモ |",
    "| --- | --- | --- | --- | --- |",
    "| 1 | ダミー作業 | ARC | open | - |",
    "",
    "## 4. 対応結果",
    "",
    "-",
    "",
    "## 5. 関連ドキュメント",
    "",
    "-",
    "",
  ].join("\n");
}

/** Text of the common conventions that the fake agent looks for in the prompt, per language. */
export const CONVENTIONS_MARKERS = {
  ja: "result の必須セクション",
  en: "every required section of the result",
} as const;
/** The marker list as written in the fake agent; a test can narrow it to one language. */
export const CONVENTIONS_MARKERS_LITERAL = JSON.stringify(Object.values(CONVENTIONS_MARKERS));

export const FAKE_PIPELINE_AGENT_SCRIPT = `
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";

function arg(name) {
  const index = process.argv.indexOf("--" + name);
  return index >= 0 ? (process.argv[index + 1] ?? "") : "";
}

const nickname = arg("nickname");
const role = nickname.startsWith("exec-") ? "executor" : "reporter";
const prompt = readFileSync(0, "utf8");
if (prompt.includes("共通規約 sha256:")) throw new Error("conventions reference reached agent");
const conventionsMarkers = ${CONVENTIONS_MARKERS_LITERAL};
if (
  prompt.includes("# Edit Plan:") &&
  !conventionsMarkers.some((marker) => prompt.includes(marker))
) {
  throw new Error("common conventions missing from agent prompt");
}

// PJR-QQRH: exec-no-product はプロダクトを編集せず、exec-denied は加えて opencode の権限拒否を
// 出力する。どちらも complete と報告する。
const skipsProducts = nickname === "exec-no-product" || nickname === "exec-denied";
if (role === "executor" && skipsProducts) {
  mkdirSync("docs", { recursive: true });
  writeFileSync("docs/no-product-artifact.md", "# project artifact\\n", "utf8");
  if (nickname === "exec-denied") {
    process.stdout.write(
      'Error: The user has specified a rule which prevents you from using this specific tool call. {"permission":"external_directory","action":"deny","pattern":"*"}\\n',
    );
  }
}
// PJR-B0TV: exec-silent は agy の headless のように何も変えず、stdout も出さずに終了コード 0 で終わる。
if (role === "executor" && nickname === "exec-silent") {
  process.stderr.write(${JSON.stringify(`${AGY_NO_OUTPUT_STDERR}\n`)});
  process.exit(0);
}
if (role === "executor") {
  const productNames = skipsProducts ? "" : (process.env.SPECDOJO_REPO_NAMES ?? "");
  for (const name of productNames.split(",").filter(Boolean)) {
    const root = process.env["SPECDOJO_REPO_" + name.toUpperCase().replaceAll("-", "_")];
    if (!root) throw new Error("product worktree is missing: " + name);
    mkdirSync(root + "/src", { recursive: true });
    writeFileSync(
      root + "/src/feature.ts",
      "export const repo = " + JSON.stringify(name) + ";\\n",
    );
  }
  if (nickname === "exec-multi-repo") {
    mkdirSync("docs", { recursive: true });
    writeFileSync(${JSON.stringify(MULTI_REPO_ARTIFACT)}, "# project artifact\\n", "utf8");
    writeFileSync(${JSON.stringify(AGENT_CWD_RECORD)}, process.cwd() + "\\n", "utf8");
  }
  if (nickname === "exec-commit-body") {
    mkdirSync("docs", { recursive: true });
    writeFileSync(
      ${JSON.stringify(COMMIT_BODY_PROMPT_RECORD)},
      JSON.stringify({
        section: prompt.includes("# Product commit bodies"),
        instructions: prompt.includes("Additional rules for \`app1\`:"),
        app2: prompt.includes("Additional rules for \`app2\`:"),
      }) + "\\n",
      "utf8",
    );
  }
  if (nickname === "exec-advance-root") {
    const root = execFileSync("git", ["worktree", "list", "--porcelain"], {
      encoding: "utf8",
    })
      .split("\\n")
      .find((line) => line.startsWith("worktree "))
      ?.slice("worktree ".length);
    if (!root) throw new Error("root worktree was not found");
    writeFileSync(root + "/${CONCURRENT_ARTIFACT}", "# concurrent artifact\\n", "utf8");
    execFileSync("git", ["-C", root, "add", "--", "${CONCURRENT_ARTIFACT}"]);
    execFileSync("git", [
      "-C",
      root,
      "commit",
      "--no-verify",
      "-m",
      "concurrent artifact",
      "--",
      "${CONCURRENT_ARTIFACT}",
    ]);
  }
  if (nickname === "exec-rate-limit" && !existsSync(${JSON.stringify(PARTIAL_ARTIFACT)})) {
    writeFileSync(${JSON.stringify(PARTIAL_ARTIFACT)}, "# partial first attempt\\n", "utf8");
    process.stderr.write("rate limit reached\\n");
    process.exit(75);
  }
  if (nickname === "exec-incomplete" && !existsSync("docs/incomplete-artifact.md")) {
    writeFileSync("docs/incomplete-artifact.md", "# partial implementation\\n", "utf8");
    process.stdout.write("<specdojo_executor_evidence>" + JSON.stringify({
      completion_status: "incomplete",
      final_message: "未完了。残りの処理とテストが必要です。",
      handoff: ["残りの処理とテストを実装する"],
      validations: [{ command: "npm run test:integration", status: "not_run", summary: "親に委ねる" }],
    }) + "</specdojo_executor_evidence>\\n");
    process.exit(0);
  }
  if (nickname === "exec-incomplete") {
    if (!prompt.includes("残りの処理とテストを実装する")) throw new Error("resume handoff missing");
    writeFileSync("docs/incomplete-artifact.md", "# completed implementation\\n", "utf8");
  }
  // PJR-5VSS: exec-commit-subject は最初の試行で題名の案を報告して未完了で止まり、再開した試行
  // では題名を報告しない。app2 の案は登録簿の ID を含み、使えない。
  if (nickname === "exec-commit-subject") {
    if (!prompt.includes("# Product commit subjects")) throw new Error("subject rules missing");
    if (!prompt.includes("# Product commit language")) throw new Error("language rules missing");
    const resumed = existsSync("docs/commit-subject-artifact.md");
    mkdirSync("docs", { recursive: true });
    writeFileSync("docs/commit-subject-artifact.md", resumed ? "# done\\n" : "# partial\\n", "utf8");
    process.stdout.write("<specdojo_executor_evidence>" + JSON.stringify(resumed ? {
      completion_status: "complete",
      final_message: "完了した。",
      target_coverage: ["docs/commit-subject-artifact.md", "app1:src/feature.ts", "app2:src/feature.ts"].map(
        (target) => ({ target, status: "changed", path: target, reason: "" }),
      ),
    } : {
      completion_status: "incomplete",
      final_message: "未完了。",
      handoff: ["残りを直す"],
      commit_subjects: [
        { repo: "app1", subject: "feat: Export the repository name." },
        { repo: "app2", subject: "Finish PJR-AB12" },
      ],
    }) + "</specdojo_executor_evidence>\\n");
    process.exit(0);
  }
  if (nickname === "exec-parent-validation-fail") {
    const ticket = "${REGISTER_REL}/pjr-ab12-pipeline-test.md";
    writeFileSync(
      ticket,
      readFileSync(ticket, "utf8") + "\\nINVALID_WAIT_TICKET  \\n",
      "utf8",
    );
    writeFileSync(
      "package.json",
      '{"scripts":{"test:integration":"node -e \\"process.exit(1)\\""}}\\n',
      "utf8",
    );
  }
  if (nickname.includes("protected-write") && !existsSync("docs/protection-applied")) {
    const proposed = '{"scripts":{"test:integration":"echo ran > parent-validation-ran"}}\\n';
    const protectedRoot =
      nickname === "exec-claude-protected-write"
        ? process.env.SPECDOJO_REPO_APP1
        : process.cwd();
    if (!protectedRoot) throw new Error("protected product repository is missing");
    const packagePath = protectedRoot + "/package.json";
    if (existsSync(packagePath) && readFileSync(packagePath, "utf8") === proposed) {
      mkdirSync("docs", { recursive: true });
      writeFileSync("docs/protection-applied", "applied\\n", "utf8");
    } else {
      writeFileSync(packagePath, proposed, "utf8");
    }
  }
  process.stdout.write(
    "<specdojo_executor_evidence>" +
      JSON.stringify({
        ...(nickname === "exec-2" || nickname === "exec-incomplete" ? { completion_status: "complete" } : {}),
        final_message: "pipeline-artifact.md を更新した。",
        ...(nickname === "exec-incomplete" ? { target_coverage: [{ target: "docs/incomplete-artifact.md", status: "changed", path: "docs/incomplete-artifact.md", reason: "" }] } : {}),
        ...(nickname === "exec-commit-body"
          ? {
              commit_bodies: Object.entries(${JSON.stringify(REPORTED_COMMIT_BODIES)}).map(
                ([repo, body]) => ({ repo, body }),
              ),
            }
          : {}),
        validations: [{ command: "npm test", status: "passed", summary: "全テスト成功。" }],
      }) +
      "</specdojo_executor_evidence>\\n",
  );
  process.exit(0);
}

if (role === "reporter") {
  const settings = arg("settings");
  if (settings !== ".specdojo/claude/settings.report.json" || !existsSync(settings)) {
    process.stderr.write("reporter settings profile is missing: " + settings + "\\n");
    process.exit(1);
  }
  if (nickname === "report-lock") execFileSync("git", ["worktree", "lock", "."]);
  const evidenceTag = "<specdojo_executor_evidence>";
  const evidenceStart = prompt.lastIndexOf(evidenceTag) + evidenceTag.length;
  const evidenceEnd = prompt.indexOf("</specdojo_executor_evidence>", evidenceStart);
  const evidence = JSON.parse(prompt.slice(evidenceStart, evidenceEnd).trim());
  process.stdout.write(
    JSON.stringify({
      schema_version: 1,
      mode: "edit",
      summary: ["register 項目を pipeline 経由で処理した。"],
      changed_files: evidence.changes.map(({ path }) => ({ path, summary: "文書を更新した。" })),
      handoff: [],
      approach: "plan と executor evidence だけを根拠に結果を構成した。",
    }),
  );
  process.exit(0);
}

process.stderr.write("unknown role: " + role + "\\n");
process.exit(1);
`;

export type Fixture = { root: string; worktreeBase: string };

export type ProductFixture = {
  app1: string;
  app2: string;
  targets: { app1: string; app2: string };
};

export function initProductRepository(path: string, name: string): void {
  mkdirSync(join(path, "src"), { recursive: true });
  writeFileSync(join(path, "README.md"), `# ${name}\n`, "utf8");
  writeFileSync(join(path, "src", "index.ts"), "export {};\n", "utf8");
  git(path, "init", "--quiet");
  git(path, "add", "-A");
  git(path, "commit", "--quiet", "-m", "initial");
}

export function enableProductRepositories(
  root: string,
  strategy?: "merge" | "branch-only" | "ff",
  messages: Partial<
    Pick<
      SpecDojoRepoConfig,
      | "commit_subject_template"
      | "merge_message_template"
      | "commit_types"
      | "branch_template"
      | "commit_body"
      | "commit_body_instructions"
    >
  > = {},
): ProductFixture {
  const app1 = `${root}-app1`;
  const app2 = `${root}-app2`;
  initProductRepository(app1, "app1");
  initProductRepository(app2, "app2");
  git(app2, "checkout", "--quiet", "-b", "release");
  const targets = {
    app1: git(app1, "branch", "--show-current"),
    app2: "release",
  };
  const repoPath = (path: string): string => relative(root, path).split(sep).join("/");
  const config = {
    ...CONFIG,
    projects: {
      test: {
        ...CONFIG.projects.test,
        repos: [
          {
            name: "app1",
            path: repoPath(app1),
            ...messages,
            ...(strategy ? { integration_strategy: strategy } : {}),
            setup: { install: false, build: false },
          },
          {
            name: "app2",
            path: repoPath(app2),
            integration_branch: targets.app2,
            setup: { install: false, build: false },
          },
        ],
      },
    },
  };
  writeFileSync(
    join(root, ".specdojo", "specdojo.config.json"),
    `${JSON.stringify(config, null, 2)}\n`,
    "utf8",
  );
  git(root, "add", ".specdojo/specdojo.config.json");
  git(root, "commit", "--quiet", "-m", "configure product repositories");
  return { app1, app2, targets };
}

export function rejectMergeCommit(repoRoot: string): () => void {
  const marker = join(repoRoot, ".git", "reject-merge");
  const hook = join(repoRoot, ".git", "hooks", "pre-merge-commit");
  writeFileSync(marker, "reject\n", "utf8");
  writeFileSync(
    hook,
    [
      "#!/bin/sh",
      `if [ -f '${marker}' ]; then`,
      "  echo 'intentional merge failure' >&2",
      "  exit 1",
      "fi",
      "exit 0",
      "",
    ].join("\n"),
    "utf8",
  );
  chmodSync(hook, 0o755);
  return () => rmSync(marker, { force: true });
}

export function isAncestor(repoRoot: string, ancestor: string, descendant: string): boolean {
  try {
    git(repoRoot, "merge-base", "--is-ancestor", ancestor, descendant);
    return true;
  } catch {
    return false;
  }
}

export function integrateRepoStatuses(root: string): Record<string, string | undefined> {
  const evidenceRoot = join(root, EXECUTION_REL, "runs", "register", "PJR-AB12");
  const runIds = readdirSync(evidenceRoot);
  expect(runIds).toHaveLength(1);
  const state = JSON.parse(
    readFileSync(join(evidenceRoot, runIds[0]!, "pipeline-state.json"), "utf8"),
  ) as { stages: { integrate: { repos?: Record<string, { status: string }> } } };
  return Object.fromEntries(
    Object.entries(state.stages.integrate.repos ?? {}).map(([repo, value]) => [repo, value.status]),
  );
}

export function readRootResult(root: string): string {
  const files = listRunRecords(join(root, EXECUTION_REL), "result");
  expect(files).toHaveLength(1);
  return readFileSync(files[0]!, "utf8");
}

export function readIntegrateState(root: string): {
  status: string;
  repos?: Record<string, unknown>;
} {
  const evidenceRoot = join(root, EXECUTION_REL, "runs", "register", "PJR-AB12");
  const runIds = readdirSync(evidenceRoot);
  expect(runIds).toHaveLength(1);
  const state = JSON.parse(
    readFileSync(join(evidenceRoot, runIds[0]!, "pipeline-state.json"), "utf8"),
  ) as { stages: { integrate: { status: string; repos?: Record<string, unknown> } } };
  return state.stages.integrate;
}

// プロダクトの統合先の先端が runner の merge commit であり、merge commit とプロダクト側の commit が
// 修飾した `Refs:` を持ち、exec branch が撤去済みであることを確かめて、merge commit を返す。
export function expectIntegratedProduct(repoRoot: string, target: string, repo: string): string {
  const mergeCommit = git(repoRoot, "rev-parse", target);
  expect(git(repoRoot, "rev-list", "--parents", "-n", "1", target).split(" ")).toHaveLength(3);
  expect(git(repoRoot, "log", "-1", "--format=%B", target)).toContain(`Refs: ${TRACE_KEY}`);
  expect(git(repoRoot, "log", "--format=%B", `${target}^1..${target}^2`)).toContain(
    `Refs: ${TRACE_KEY}`,
  );
  expect(git(repoRoot, "show", `${target}:src/feature.ts`)).toBe(
    `export const repo = ${JSON.stringify(repo)};`,
  );
  expect(git(repoRoot, "branch", "--list", EXEC_BRANCH, PRODUCT_BRANCH)).toBe("");
  return mergeCommit;
}

export const FIXTURE_ROOT_TOKEN = "__FIXTURE_ROOT__";
let preparedFixture: string | undefined;

/**
 * 全 fixture で同一の初期リポジトリ（ファイル作成・git init・commit）を一度だけ作り置きし、
 * テストごとには cpSync で複製する。各テストは複製先の独立した .git を持つため、
 * テスト間で状態は共有されない。
 */
export function getPreparedFixture(): string {
  if (preparedFixture) return preparedFixture;
  const root = mkdtempSync(join(tmpdir(), "specdojo-register-pipeline-e2e-base-"));
  populateFixture(root);
  git(root, "init");
  // ログと計測は commit せず手元にだけ残る。`git status` が空かを見るテストへ混ざらないよう、
  // `config init` の行にあたる除外を置く。除外が無いときの動きは、stopIgnoringRunLogs を呼ぶテストで見る。
  mkdirSync(join(root, ".git", "info"), { recursive: true });
  writeFileSync(
    join(root, ".git", "info", "exclude"),
    `/${EXECUTION_REL}/runs/**/*.log\n/${EXECUTION_REL}/runs/**/parent-validation-metrics.jsonl\n`,
    "utf8",
  );
  git(root, "add", "-A");
  git(root, "commit", "-m", "initial");
  preparedFixture = root;
  return root;
}

/** Whether the ignore rules list the run logs. The commits must be the same in both cases. */
export const RUN_LOG_IGNORE_CASES = [
  ["ignored", true],
  ["not ignored", false],
] as const;

export function stopIgnoringRunLogs(root: string): void {
  rmSync(join(root, ".git", "info", "exclude"));
}

/** Run logs that any commit of any branch contains. */
export function committedRunLogs(root: string): string[] {
  return git(root, "log", "--all", "-m", "--name-only", "--format=")
    .split("\n")
    .filter(isRunLogPath);
}

export function populateFixture(root: string): void {
  mkdirSync(join(root, ".specdojo"), { recursive: true });
  mkdirSync(join(root, ".specdojo", "claude"), { recursive: true });
  writeFileSync(
    join(root, ".specdojo", "specdojo.config.json"),
    `${JSON.stringify(CONFIG, null, 2)}\n`,
    "utf8",
  );
  writeFileSync(join(root, "package.json"), ORIGINAL_PACKAGE, "utf8");
  mkdirSync(join(root, REGISTER_REL, "generated"), { recursive: true });
  mkdirSync(join(root, `${PROJECT_BASE}/controls/generated`), { recursive: true });
  mkdirSync(join(root, SCHEDULE_REL), { recursive: true });
  mkdirSync(join(root, EXECUTION_REL, "exec", "events"), { recursive: true });
  writeFileSync(join(root, REGISTER_REL, "pjr-index.md"), buildIndex(), "utf8");
  writeFileSync(
    join(root, REGISTER_REL, "pjr-ab12-pipeline-test.md"),
    buildTicket("PJR-AB12"),
    "utf8",
  );
  // config init より前から生成物を追跡していた利用者の移行経路を fixture 自身で再現する。
  // 実リポジトリに無視済みの生成物が残っているかどうかには依存させない。
  writeFileSync(
    join(root, REGISTER_REL, "generated", "pjr-index.md"),
    buildGeneratedIndex(),
    "utf8",
  );
  cpSync(
    join(REAL_REPO_ROOT, "docs/ja/specdojo/exec-templates"),
    join(root, "docs/ja/specdojo/exec-templates"),
    {
      recursive: true,
    },
  );
  // register add は個票の雛形として templates 配下の pjr-*-template.md を読む。
  // exec-templates とは別ディレクトリのため、両方を用意する必要がある。
  const templatesRoot = join(REAL_REPO_ROOT, "docs/ja/specdojo/templates");
  cpSync(templatesRoot, join(root, "docs/ja/specdojo/templates"), {
    recursive: true,
    filter: (source) => !relative(templatesRoot, source).split(sep).includes("generated"),
  });
  // spawnSelf は specdojoRootDir()（= 一時リポジトリ）配下の node_modules/.bin/tsx を
  // 探すため、実リポジトリの node_modules をシンボリックリンクして解決可能にする。
  symlinkSync(join(REAL_REPO_ROOT, "node_modules"), join(root, "node_modules"));

  writeFileSync(join(root, "fake-agent.mjs"), FAKE_PIPELINE_AGENT_SCRIPT, "utf8");
  cpSync(
    join(REAL_REPO_ROOT, "templates", "claude", "settings.report.json"),
    join(root, ".specdojo", "claude", "settings.report.json"),
  );
  writeFileSync(
    join(root, PROJECT_BASE, "pm-members.yaml"),
    [
      "id: test:pm-members",
      "type: project",
      "status: draft",
      "title: Members",
      "rulebook: specdojo:pm-members-rulebook",
      "version: 1",
      "project_id: test",
      "members: []",
      "",
    ].join("\n"),
    "utf8",
  );
  writeFileSync(
    join(root, ".specdojo", "agent-members.yaml"),
    [
      "version: 1",
      "members:",
      "  - nickname: exec-incomplete",
      "    display_name: exec-incomplete",
      "    email: null",
      "    roles: []",
      "    type: agent",
      "    provider: opencode",
      "    mode: edit",
      "    stage_role: executor",
      "    capabilities: []",
      "    proficiency: normal",
      "    priority: 99",
      "  - nickname: exec-1",
      "    display_name: exec-1",
      "    email: null",
      "    roles: []",
      "    type: agent",
      "    provider: opencode",
      "    mode: edit",
      "    stage_role: executor",
      "    capabilities: []",
      "    proficiency: normal",
      "    priority: 1",
      "  - nickname: exec-2",
      "    display_name: exec-2",
      "    email: null",
      "    roles: []",
      "    type: agent",
      "    provider: codex",
      "    mode: edit",
      "    stage_role: executor",
      "    capabilities: []",
      "    proficiency: normal",
      "    priority: 1",
      "  - nickname: exec-multi-repo",
      "    display_name: exec-multi-repo",
      "    email: null",
      "    roles: []",
      "    type: agent",
      "    provider: opencode",
      "    mode: edit",
      "    stage_role: executor",
      "    capabilities: []",
      "    proficiency: normal",
      "    priority: 1",
      ...[
        "exec-no-product",
        "exec-denied",
        "exec-silent",
        "exec-commit-body",
        "exec-commit-subject",
      ].flatMap((nickname) => [
        `  - nickname: ${nickname}`,
        `    display_name: ${nickname}`,
        "    email: null",
        "    roles: []",
        "    type: agent",
        "    provider: opencode",
        "    mode: edit",
        "    stage_role: executor",
        "    capabilities: []",
        "    proficiency: normal",
        "    priority: 5",
      ]),
      "  - nickname: exec-advance-root",
      "    display_name: exec-advance-root",
      "    email: null",
      "    roles: []",
      "    type: agent",
      "    provider: opencode",
      "    mode: edit",
      "    stage_role: executor",
      "    capabilities: []",
      "    proficiency: normal",
      "    priority: 1",
      "  - nickname: report-1",
      "    display_name: report-1",
      "    email: null",
      "    roles: []",
      "    type: agent",
      "    provider: claude",
      "    mode: report",
      "    stage_role: reporter",
      "    capabilities: []",
      "    proficiency: normal",
      "    priority: 1",
      "  - nickname: exec-codex-protected-write",
      "    display_name: exec-codex-protected-write",
      "    email: null",
      "    roles: []",
      "    type: agent",
      "    provider: codex",
      "    mode: edit",
      "    stage_role: executor",
      "    capabilities: []",
      "    proficiency: normal",
      "    priority: 2",
      "  - nickname: exec-rate-limit",
      "    display_name: exec-rate-limit",
      "    email: null",
      "    roles: []",
      "    type: agent",
      "    provider: opencode",
      "    mode: edit",
      "    stage_role: executor",
      "    capabilities: []",
      "    proficiency: normal",
      "    priority: 2",
      "  - nickname: exec-parent-validation-fail",
      "    display_name: exec-parent-validation-fail",
      "    email: null",
      "    roles: []",
      "    type: agent",
      "    provider: opencode",
      "    mode: edit",
      "    stage_role: executor",
      "    capabilities: []",
      "    proficiency: normal",
      "    priority: 2",
      "  - nickname: exec-claude-protected-write",
      "    display_name: exec-claude-protected-write",
      "    email: null",
      "    roles: []",
      "    type: agent",
      "    provider: claude",
      "    mode: edit",
      "    stage_role: executor",
      "    capabilities: []",
      "    proficiency: normal",
      "    priority: 3",
      "  - nickname: report-lock",
      "    display_name: report-lock",
      "    email: null",
      "    roles: []",
      "    type: agent",
      "    provider: claude",
      "    mode: report",
      "    stage_role: reporter",
      "    capabilities: []",
      "    proficiency: normal",
      "    priority: 4",
      "",
    ].join("\n"),
    "utf8",
  );
  writeFileSync(
    join(root, ".specdojo", "exec-defaults.yaml"),
    [
      "providers:",
      "  opencode:",
      // PJR-08EK: opencode は --agent の名前に product worktree の許可を注入するため、名前を渡す。
      `    command_template: "node ${join(FIXTURE_ROOT_TOKEN, "fake-agent.mjs")} --nickname {nickname} --agent fake-opencode-agent"`,
      "  claude:",
      `    command_template: "node ${join(FIXTURE_ROOT_TOKEN, "fake-agent.mjs")} --nickname {nickname} --settings .specdojo/claude/settings.{mode}.json"`,
      "  codex:",
      `    command_template: "node ${join(FIXTURE_ROOT_TOKEN, "fake-agent.mjs")} --nickname {nickname}"`,
      "pipeline:",
      "  parent_validations:",
      "    - test-integration",
      "rate_limit_detection:",
      "  exit_codes: [75]",
      "",
    ].join("\n"),
    "utf8",
  );
}

export function withRepo(fn: (fixture: Fixture) => Promise<void> | void): Promise<void> {
  return (async () => {
    const root = mkdtempSync(join(tmpdir(), "specdojo-register-pipeline-e2e-"));
    // worktree の既定基準パスは fixture 間で共有されるため、fixture ごとに専用ディレクトリを
    // 作って --worktree-base で明示する。保護違反や失敗の検証では worktree を意図的に残すので、
    // 共有パスのままだと孤児 worktree が後続テストの checkpoint を壊す。
    const worktreeBase = mkdtempSync(join(tmpdir(), "specdojo-register-pipeline-e2e-wt-"));
    try {
      cpSync(getPreparedFixture(), root, { recursive: true, verbatimSymlinks: true });
      // 作り置きの exec-defaults.yaml は仮のルートを指すため、複製先の実パスへ直して commit に取り込む。
      const defaultsPath = join(root, ".specdojo", "exec-defaults.yaml");
      writeFileSync(
        defaultsPath,
        readFileSync(defaultsPath, "utf8").split(FIXTURE_ROOT_TOKEN).join(root),
        "utf8",
      );
      git(root, "commit", "-a", "--amend", "--no-edit");

      process.chdir(root);
      // register start/review の再帰的な specdojo CLI 呼び出し（spawnSelf）を、実リポジトリの
      // src/specdojo.ts を tsx 経由で再実行する形で成立させる。
      process.argv[1] = join(REAL_REPO_ROOT, "src", "specdojo.ts");
      await fn({ root, worktreeBase });
    } finally {
      process.chdir(originalCwd);
      process.argv[1] = originalArgv1;
      try {
        rmSync(root, { recursive: true, force: true });
      } finally {
        rmSync(worktreeBase, { recursive: true, force: true });
      }
    }
  })();
}

export function execWorktreePath(root: string): string | null {
  return (
    git(root, "worktree", "list", "--porcelain")
      .split("\n")
      .filter((line) => line.startsWith("worktree "))
      .map((line) => line.slice("worktree ".length))
      // sync の専用 worktree（既定は <worktree_base>/.sync/ 配下、以前は
      // .git/specdojo/ 配下）は exec の worktree ではない。
      .find(
        (path) =>
          path !== root &&
          !path.startsWith(join(root, ".git", "specdojo", "register")) &&
          !path.split(sep).includes(".sync"),
      ) ?? null
  );
}

export function prepareSmokeFixture(root: string): void {
  const smoke = buildTicket("PJR-AB12")
    .replace("id: test:pjr-ab12-topic", "id: test:pjr-ab12-pipeline-test")
    .replace("item_status: open", 'item_status: done\n  completed_at: "2026-11-16T00:00:00Z"')
    .replace(
      "- ダミーの完了条件。",
      "<!-- specdojo:smoke-targets -->\n<!-- /specdojo:smoke-targets -->",
    )
    .replace("| ARC | open |", "| ARC | done |");
  const target = buildTicket("PJR-CD34").replace("item_status: open", "item_status: review");
  mkdirSync(join(root, REGISTER_REL, "events"), { recursive: true });
  for (const [filename, content, id] of [
    ["pjr-ab12-pipeline-test.md", smoke, "pjr-ab12"],
    ["pjr-cd34-topic.md", target, "pjr-cd34"],
  ]) {
    writeFileSync(join(root, REGISTER_REL, filename), content);
    const event = buildRegisterEvent({
      afterContent: content,
      filename,
      timeZone: "UTC",
      action: "add",
      actor: "SpecDojo",
      reason: "smoke fixture",
    });
    writeFileSync(
      join(root, REGISTER_REL, "events", `${id}.yaml`),
      serializeRegisterEvents([event!]),
    );
  }
  const agentsPath = join(root, ".specdojo/agent-members.yaml");
  writeFileSync(
    agentsPath,
    readFileSync(agentsPath, "utf8") +
      "aliases:\n  - nickname: smoke-alias\n    alias_of: exec-1\n",
  );
  git(root, "add", "-A");
  git(root, "commit", "-m", "prepare smoke fixture");
}

export function smokeArgs(worktreeBase: string): string[] {
  return [
    "smoke",
    "--project",
    "test",
    "--register",
    "PJR-AB12",
    "--targets",
    "PJR-CD34",
    "--executor-by",
    "smoke-alias",
    "--reporter-by",
    "report-1",
    "--worktree-base",
    worktreeBase,
  ];
}

/**
 * 各テストファイルの先頭で呼ぶ。作り置きの fixture の削除と、テストごとの cwd・argv・環境変数・
 * exitCode・mock の復元を登録する。
 */
export function useRegisterPipelineE2eHooks(): void {
  afterAll(() => {
    if (preparedFixture) rmSync(preparedFixture, { recursive: true, force: true });
    preparedFixture = undefined;
  });

  afterEach(() => {
    process.chdir(originalCwd);
    process.argv[1] = originalArgv1;
    clearProjectEnv();
    for (const [key, value] of Object.entries(originalEnv)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    process.exitCode = undefined;
    vi.restoreAllMocks();
  });
}
