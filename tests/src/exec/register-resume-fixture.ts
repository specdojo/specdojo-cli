import { Command } from "commander";
import { execFileSync } from "node:child_process";
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, vi } from "vitest";
import { registerExecCommands } from "../../../src/exec/exec.js";
import { gitEnvironment } from "../../../src/exec/worktree.js";

// PJR-6VFN / PJR-PG6W: `exec run --register --worktree --resume` の E2E 検証の共通の fixture。
// テストは register-resume*.integration.test.ts の 3 ファイルに分けている（PJR-MR0N）。
// executor が成功した直後に reporter だけが失敗した run と、保護機構で executor が block された
// run を、worktree と未コミット成果を保持したまま再開できること、再開できない条件では破壊的
// 操作を行わずに拒否することを、実際の CLI 経路（register start/review/wait の実プロセス起動を
// 含む）で確認する。
//
// 一時リポジトリの構成方法（node_modules のシンボリックリンクと process.argv[1] の差し替え）は
// register-pipeline-e2e-fixture.ts と同じ理由による。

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

export function git(cwd: string, ...args: string[]): string {
  return execFileSync("git", args, { cwd, encoding: "utf8", env: gitEnvironment() }).trim();
}

export const PROJECT_BASE = "docs/ja/projects/test";
export const REGISTER_REL = `${PROJECT_BASE}/controls/project-register`;
export const SCHEDULE_REL = `${PROJECT_BASE}/schedule`;
export const EXECUTION_REL = `${PROJECT_BASE}/execution`;
export const TICKET_REL = `${REGISTER_REL}/pjr-cd34-resume-test.md`;
// register 由来のタスクは、既知の成果物ディレクトリ外（リポジトリ直下など）の新規ファイルを
// agent の一時ファイルとして commit しない（PJR-FFPK）。成果物は docs/ 配下へ置く。
export const ARTIFACT_NAME = "docs/pipeline-artifact.md";
export const REPORTER_FAILURE_MARKER = "fail-reporter";
export const PROTECTED_WRITE_MARKER = "write-protected-config";
// PJR-GENJ: wait の後に統合先で直す修正。親検証はこのファイルの有無で成否が決まる。
export const FIX_NAME = "docs/integration-fix.md";
export const OVERLAP_NAME = "docs/resume-overlap.md";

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

export function buildTicket(): string {
  return [
    "---",
    "specdojo:",
    "  id: test:pjr-cd34-resume-test",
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
    "# PJR-CD34 resume test item",
    "",
    "## 1. 概要",
    "",
    "reporter 再開の E2E 検証用ダミー項目。",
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

// executor は worktree 内に成果物を1件書き、保護対象マーカーがあれば agent-members.yaml も変更する。
// reporter は失敗マーカーがある間だけ失敗するため、各再開段と保護機構の block を再現できる。
export function fakeAgentScript(markerPath: string, protectedWriteMarkerPath: string): string {
  return `
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from "node:fs";

function arg(name) {
  const index = process.argv.indexOf("--" + name);
  return index >= 0 ? (process.argv[index + 1] ?? "") : "";
}

const nickname = arg("nickname");
const role = nickname.startsWith("exec-") ? "executor" : "reporter";
const prompt = readFileSync(0, "utf8");

if (role === "executor") {
  writeFileSync(${JSON.stringify(ARTIFACT_NAME)}, "# executor artifact\\n", "utf8");
  if (existsSync("docs/move-sources")) {
    mkdirSync("archive/ja/product/trash", { recursive: true });
    for (const name of readdirSync("docs/move-sources")) {
      renameSync("docs/move-sources/" + name, "archive/ja/product/trash/" + name);
    }
    writeFileSync("archive/ja/product/trash/links.json", "{}\\n");
  }
  if (existsSync(${JSON.stringify(protectedWriteMarkerPath)})) {
    const membersPath = ".specdojo/agent-members.yaml";
    const members = readFileSync(membersPath, "utf8");
    writeFileSync(membersPath, members.replace("    priority: 1", "    priority: 2"), "utf8");
  }
  const resumedWithCoverage = prompt.includes("incomplete lower bound, not an upper bound");
  process.stdout.write(
    "<specdojo_executor_evidence>" +
      JSON.stringify({
        final_message: existsSync(${JSON.stringify(FIX_NAME)})
          ? "統合先の修正を取り込んで ${ARTIFACT_NAME} を確認した。"
          : "${ARTIFACT_NAME} を追加した。",
        validations: [{ command: "npm run test:unit", status: "passed", summary: "全テスト成功。" }],
        ...(resumedWithCoverage
          ? {
              target_coverage: [
                {
                  target: ${JSON.stringify(ARTIFACT_NAME)},
                  status: "changed",
                  path: ${JSON.stringify(ARTIFACT_NAME)},
                  reason: "",
                },
              ],
            }
          : {}),
      }) +
      "</specdojo_executor_evidence>\\n",
  );
  process.exit(0);
}

if (existsSync(${JSON.stringify(markerPath)})) {
  process.stderr.write("blocked: reporter unavailable\\n");
  process.exit(1);
}

const evidenceTag = "<specdojo_executor_evidence>";
const evidenceStart = prompt.lastIndexOf(evidenceTag) + evidenceTag.length;
const evidenceEnd = prompt.indexOf("</specdojo_executor_evidence>", evidenceStart);
const evidence = JSON.parse(prompt.slice(evidenceStart, evidenceEnd).trim());
process.stdout.write(
  JSON.stringify({
    schema_version: 1,
    mode: "edit",
    summary: ["reporter 再開で result を記入した。"],
    changed_files: evidence.changes.map(({ path }) => ({
      path,
      summary: "変更内容を result に記録した。",
    })),
    handoff: [],
    approach: "plan と executor evidence だけを根拠に結果を構成した。",
  }),
);
process.exit(0);
`;
}

export type Fixture = {
  root: string;
  markerPath: string;
  protectedWriteMarkerPath: string;
  worktreeBase: string;
};

export function withRepo(fn: (fixture: Fixture) => Promise<void> | void): Promise<void> {
  return (async () => {
    const root = mkdtempSync(join(tmpdir(), "specdojo-register-resume-e2e-"));
    const markerPath = join(root, REPORTER_FAILURE_MARKER);
    const protectedWriteMarkerPath = join(root, PROTECTED_WRITE_MARKER);
    // worktree の既定基準パスは複数 fixture で共有されるため、fixture ごとに専用の基準
    // ディレクトリを作って --worktree-base で明示する。reporter 失敗の検証では worktree を
    // 意図的に残すので、共有パスを使うと孤児 worktree が後続テストの checkpoint を壊す。
    const worktreeBase = mkdtempSync(join(tmpdir(), "specdojo-register-resume-wt-"));
    try {
      mkdirSync(join(root, ".specdojo"), { recursive: true });
      writeFileSync(
        join(root, ".specdojo", "specdojo.config.json"),
        `${JSON.stringify(CONFIG, null, 2)}\n`,
        "utf8",
      );
      // 登録簿の派生ビュー（generated/）は実リポジトリと同じく非追跡の生成物として扱う。
      // 追跡すると root の再生成と exec branch の merge 経路が重なり、統合が拒否される。
      // run のログと計測の行は `config init` が足すものと同じ。
      writeFileSync(
        join(root, ".gitignore"),
        [
          "docs/**/generated/*",
          "docs/**/execution/runs/**/*.log",
          "docs/**/execution/runs/**/parent-validation-metrics.jsonl",
          "",
        ].join("\n"),
        "utf8",
      );
      mkdirSync(join(root, REGISTER_REL, "generated"), { recursive: true });
      mkdirSync(join(root, `${PROJECT_BASE}/controls/generated`), { recursive: true });
      mkdirSync(join(root, SCHEDULE_REL), { recursive: true });
      mkdirSync(join(root, EXECUTION_REL, "exec", "events"), { recursive: true });
      writeFileSync(join(root, REGISTER_REL, "pjr-index.md"), buildIndex(), "utf8");
      writeFileSync(join(root, TICKET_REL), buildTicket(), "utf8");
      cpSync(
        join(REAL_REPO_ROOT, "docs/ja/specdojo/exec-templates"),
        join(root, "docs/ja/specdojo/exec-templates"),
        { recursive: true },
      );
      // register add は個票の雛形として templates 配下の pjr-*-template.md を読む。
      cpSync(
        join(REAL_REPO_ROOT, "docs/ja/specdojo/templates"),
        join(root, "docs/ja/specdojo/templates"),
        { recursive: true },
      );
      symlinkSync(join(REAL_REPO_ROOT, "node_modules"), join(root, "node_modules"));

      writeFileSync(
        join(root, "fake-agent.mjs"),
        fakeAgentScript(markerPath, protectedWriteMarkerPath),
        "utf8",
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
          "  - nickname: report-1",
          "    display_name: report-1",
          "    email: null",
          "    roles: []",
          "    type: agent",
          "    provider: opencode",
          "    mode: review",
          "    stage_role: reporter",
          "    capabilities: []",
          "    proficiency: normal",
          "    priority: 1",
          "",
        ].join("\n"),
        "utf8",
      );
      writeFileSync(
        join(root, ".specdojo", "exec-defaults.yaml"),
        [
          "providers:",
          "  opencode:",
          `    command_template: "node ${join(root, "fake-agent.mjs")} --nickname {nickname}"`,
          "",
        ].join("\n"),
        "utf8",
      );

      git(root, "init");
      git(root, "add", "-A");
      git(root, "commit", "-m", "initial");

      process.chdir(root);
      process.argv[1] = join(REAL_REPO_ROOT, "src", "specdojo.ts");
      await fn({ root, markerPath, protectedWriteMarkerPath, worktreeBase });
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

// executor は成功し reporter は失敗する1回目の実行。worktree と未コミット成果が残る。
export async function runWithFailingReporter(
  markerPath: string,
  worktreeBase: string,
): Promise<void> {
  writeFileSync(markerPath, "fail\n", "utf8");
  await runExec([
    "run",
    "--project",
    "test",
    "--register",
    "PJR-CD34",
    "--executor-by",
    "exec-1",
    "--reporter-by",
    "report-1",
    "--worktree",
    "--worktree-base",
    worktreeBase,
  ]);
}

export async function runWithProtectedExecutor(
  protectedWriteMarkerPath: string,
  worktreeBase: string,
): Promise<void> {
  writeFileSync(protectedWriteMarkerPath, "write protected config\n", "utf8");
  await runExec([
    "run",
    "--project",
    "test",
    "--register",
    "PJR-CD34",
    "--executor-by",
    "exec-1",
    "--reporter-by",
    "report-1",
    "--worktree",
    "--worktree-base",
    worktreeBase,
  ]);
}

export function setExecutorPriority(root: string, priority: number): void {
  const membersPath = join(root, ".specdojo", "agent-members.yaml");
  const members = readFileSync(membersPath, "utf8");
  writeFileSync(
    membersPath,
    members.replace("    priority: 1", `    priority: ${priority}`),
    "utf8",
  );
}

export function worktreePathFor(root: string): string | null {
  const listing = git(root, "worktree", "list", "--porcelain");
  const line = listing
    .split("\n")
    .find((entry) => entry.startsWith("worktree ") && entry.includes("PJR-CD34"));
  return line ? line.slice("worktree ".length) : null;
}

/**
 * 各テストファイルの先頭で呼ぶ。テストごとの cwd・argv・環境変数・exitCode・mock の復元を登録する。
 */
export function useRegisterResumeHooks(): void {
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
