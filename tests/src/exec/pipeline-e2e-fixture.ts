import { Command } from "commander";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, expect, vi } from "vitest";
import { registerExecCommands } from "../../../src/exec/exec.js";
import { readEventFilesFromDirectory } from "../../../src/exec/events.js";
import { isRunLogPath, recordPathForRead } from "../../../src/exec/run-records.js";
import { gitEnvironment } from "../../../src/exec/worktree.js";
import * as spawnSelfModule from "../../../src/shared/spawn-self.js";

// executor / reporter パイプラインの E2E 検証の共通の fixture。
// テストは pipeline-e2e*.integration.test.ts のファイルに分けている（PJR-MR0N）。
// plan 生成、agent 起動、evidence 収集、reporter 出力の検証、result 描画までを CLI 経路で通し、
// 従来の単一 agent フローとの後方互換、ローカル LLM 構成、クラウド executor 構成、失敗経路を確認する。

export const originalCwd = process.cwd();
export const ENV_KEYS = ["SPECDOJO_PROJECT", "SPECDOJO_SCHEDULE_PATH", "SPECDOJO_EXECUTION_PATH"];
export const originalEnv = Object.fromEntries(ENV_KEYS.map((key) => [key, process.env[key]]));

// executor が stdout へ出すが evidence 本文には載らないマーカー。ログ本文が reporter へ
// 渡らないこと（ログは参照のみ）を確認するために使う。
export const RAW_LOG_MARKER = "raw-executor-log-marker";

export type AgentBehavior = {
  role: "executor" | "reporter" | "legacy";
  kind?:
    | "ok"
    | "fail"
    | "invalid"
    | "rate_limit"
    | "resume_ok"
    | "path_mismatch"
    | "incomplete"
    | "hang";
  task?: string;
  lockWorktree?: boolean;
  /** `{local_id}` becomes the local ID of the task, for one agent that runs several tasks. */
  artifactPath?: string;
  /** Keeps the agent running for `ms`, writing its start and end to `timelinePath`. */
  hold?: { timelinePath: string; ms: number };
};

export type AgentInvocation = {
  nickname: string;
  model: string;
  effort: string;
  mode: string;
  role: string;
  prompt: string;
};

// テスト用の agent 実装。provider の command_template から nickname / model / effort を
// 受け取り、behavior ファイルの指定に従って executor / reporter / 従来 agent として振る舞う。
export const FAKE_AGENT_SCRIPT = `
import { execFileSync } from "node:child_process";
import { appendFileSync, readdirSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

function arg(name) {
  const index = process.argv.indexOf("--" + name);
  return index >= 0 ? (process.argv[index + 1] ?? "") : "";
}

const logPath = arg("log");
const behaviorPath = arg("behavior");
const nickname = arg("nickname");
const model = arg("model");
const effort = arg("effort");
const mode = arg("mode");
const prompt = readFileSync(0, "utf8");
const behaviors = JSON.parse(readFileSync(behaviorPath, "utf8"));
const behavior = behaviors[nickname] ?? { role: "legacy", kind: "ok" };
appendFileSync(
  logPath,
  JSON.stringify({ nickname, model, effort, mode, role: behavior.role, prompt }) + "\\n",
  "utf8",
);

if (behavior.artifactPath) {
  const localId = prompt.match(/# Edit Plan: T-TEST-(\\w+)-/)?.[1] ?? "doc";
  behavior.artifactPath = behavior.artifactPath.replace("{local_id}", localId);
}
if (behavior.kind === "hang") {
  setInterval(() => {}, 1000);
  await new Promise(() => {});
}
if (behavior.hold) {
  appendFileSync(behavior.hold.timelinePath, "start\\n", "utf8");
  await new Promise((resolve) => setTimeout(resolve, behavior.hold.ms));
  appendFileSync(behavior.hold.timelinePath, "end\\n", "utf8");
}

if (behavior.role === "executor") {
  mkdirSync("docs/test", { recursive: true });
  if (behavior.kind === "rate_limit") {
    writeFileSync(behavior.artifactPath ?? "docs/test/doc.md", "# partial executor work\\n", "utf8");
    process.stderr.write("rate limit reached while editing the first target\\n");
    process.exit(1);
  }
  if (behavior.kind === "fail") {
    process.stderr.write("blocked: validation command failed; need=fix the failing test\\n");
    process.exit(1);
  }
  if (behavior.lockWorktree) {
    execFileSync("git", ["worktree", "lock", "--reason", "integration-test", "."]);
  }
  const resumed = behavior.kind === "resume_ok";
  if (resumed) {
    mkdirSync("docs/test", { recursive: true });
    const priorWork = behavior.artifactPath ? readFileSync(behavior.artifactPath, "utf8") : "";
    writeFileSync(
      behavior.artifactPath ?? "docs/test/doc.md",
      priorWork + "# completed after resume\\n",
      "utf8",
    );
  } else {
    const artifactPath = behavior.artifactPath ?? "docs/test/doc.md";
    mkdirSync(dirname(artifactPath), { recursive: true });
    writeFileSync(artifactPath, "# " + nickname + " / " + model + "\\n", "utf8");
    if (behavior.kind === "path_mismatch") {
      writeFileSync("pipeline-secondary.md", "# secondary artifact\\n", "utf8");
      writeFileSync("pipeline-tertiary.md", "# tertiary artifact\\n", "utf8");
    }
  }
  const target = prompt.match(/\\n\\s*targets:\\s*\\n\\s*-\\s*([^\\n]+)/)?.[1]?.trim();
  process.stdout.write("${RAW_LOG_MARKER} api_key: sk-proj-abcdefgh12345678\\n");
  process.stdout.write(
    "<specdojo_executor_evidence>" +
      JSON.stringify({
        ...(behavior.kind === "incomplete"
          ? { completion_status: "incomplete", handoff: ["finish the remaining plan instructions"] }
          : {}),
        final_message: (behavior.artifactPath ?? "docs/test/doc.md") + " を更新し、検証を実行した。",
        validations: [{ command: "npm test", status: "passed", summary: "全テストが成功した。" }],
        ...(resumed && target
          ? {
              target_coverage: [
                {
                  target,
                  status: "changed",
                  path: behavior.artifactPath ?? "docs/test/doc.md",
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

if (behavior.role === "reporter") {
  if (behavior.kind === "fail") {
    process.stderr.write("reporter process failed\\n");
    process.exit(1);
  }
  if (behavior.kind === "invalid") {
    process.stdout.write(JSON.stringify({ schema_version: 1, mode: "edit" }));
    process.exit(0);
  }
  const evidenceTag = "<specdojo_executor_evidence>";
  const evidenceStart = prompt.lastIndexOf(evidenceTag) + evidenceTag.length;
  const evidenceEnd = prompt.indexOf("</specdojo_executor_evidence>", evidenceStart);
  const evidence = JSON.parse(prompt.slice(evidenceStart, evidenceEnd).trim());
  const changedFiles =
    behavior.kind === "path_mismatch"
      ? [
          ...evidence.changes
            .slice(1)
            .reverse()
            .map(({ path }) => ({ path, summary: path + " の説明。" })),
          { path: "invented-by-reporter.md", summary: "evidence にない説明。" },
        ]
      : evidence.changes.map(({ path }) => ({ path, summary: "文書を更新した。" }));
  process.stdout.write(
    JSON.stringify({
      schema_version: 1,
      mode: "edit",
      summary: ["成果物を更新し、検証を完了した。"],
      changed_files: changedFiles,
      handoff: [],
      approach: "plan と executor evidence だけを根拠に結果を構成した。",
    }),
  );
  process.exit(0);
}

writeFileSync("legacy-artifact.md", "# legacy\\n", "utf8");
const resultPath = join(
  process.env.SPECDOJO_EXECUTION_PATH ?? "",
  "runs", "schedule", behavior.task,
  readdirSync(join(process.env.SPECDOJO_EXECUTION_PATH ?? "", "runs", "schedule", behavior.task)).sort().at(-1),
  "result.md",
);
const current = readFileSync(resultPath, "utf8");
writeFileSync(
  resultPath,
  current.replace(/_TODO_: [^\\n]*/g, "従来フローの agent が自身で記入した。"),
  "utf8",
);
process.exit(0);
`;

export function git(cwd: string, ...args: string[]): string {
  return execFileSync("git", args, { cwd, encoding: "utf8", env: gitEnvironment() }).trim();
}

// run の終わりの記帳 commit（PJR-DVNV。題名は PJR-FF88）を除いた first-parent の commit。統合の
// commit や wait の位置は、記帳 commit を飛ばして確かめる。
export function firstParentWithoutBookkeeping(cwd: string): string[] {
  return git(cwd, "log", "--first-parent", "--format=%H%x09%s", "HEAD")
    .split("\n")
    .map((line) => line.split("\t"))
    .filter(([, subject]) => !/^docs\(exec\b/.test(subject!))
    .map(([sha]) => sha!);
}

export function lastIntegrationCommit(cwd: string): string {
  return firstParentWithoutBookkeeping(cwd)[0]!;
}

export function parentsOf(cwd: string, commit: string): string[] {
  return git(cwd, "rev-list", "--parents", "-1", commit).split(" ").slice(1);
}

/**
 * Files an integration changed on the target. Works for one linear commit and for a merge commit.
 */
export function integratedPaths(cwd: string, integration: string): string[] {
  return git(cwd, "diff", "--name-only", `${integration}^1`, integration).split("\n");
}

// runner が書いた実行記録（イベントと run の記録）が root に未 commit で残っていないこと。
export function uncommittedExecutionRecords(cwd: string): string[] {
  return (
    git(cwd, "status", "--porcelain", "--untracked-files=all")
      .split("\n")
      .map((line) => line.slice(3))
      .filter((path) => /(^|\/)execution\/(exec\/events|runs)\//.test(path))
      // ログと計測は commit せず手元にだけ残す。この fixture の .gitignore には、その行を置かない。
      .filter((path) => !isRunLogPath(path))
  );
}

export function clearProjectEnv(): void {
  for (const key of ENV_KEYS) delete process.env[key];
}

// 1 つの run は実 Git・worktree・tsx の子プロセスを順に起こすため、exec run の並行実行中に
// 親検証として流すと設定既定の 30 秒を超えることがある（PJR-BJ7E）。
export const PIPELINE_TEST_TIMEOUT_MS = 180_000;
export const PIPELINE_TEST_OPTIONS = { timeout: PIPELINE_TEST_TIMEOUT_MS };

// 時間切れになったテストの run は止まらずに裏で続く。その間に afterEach が fixture を消すと、
// 続きの run が消えた fake-agent.mjs を起動して落ち、次のテストの cwd や出力にも干渉する。
// 片付けの前に、起動済みの run がすべて終わるのを待つ。
export const inFlightRuns = new Set<Promise<void>>();

export async function runExec(args: string[]): Promise<void> {
  clearProjectEnv();
  process.exitCode = undefined;
  const program = new Command();
  program.exitOverride();
  registerExecCommands(program);
  const run = program.parseAsync(["node", "specdojo", "exec", ...args]).then(() => undefined);
  inFlightRuns.add(run);
  try {
    await run;
  } finally {
    inFlightRuns.delete(run);
  }
}

export async function settleInFlightRuns(): Promise<void> {
  while (inFlightRuns.size > 0) {
    await Promise.allSettled([...inFlightRuns]);
  }
}

export type PipelineFixture = {
  repo: string;
  executionPath: string;
  logPath: string;
  behaviorPath: string;
  parentValidationDir: string;
  agentFixtureDir: string;
  parentValidationLogPath: string;
  parentValidationBehaviorPath: string;
};

export function writeMembers(repo: string): void {
  const member = (
    nickname: string,
    provider: string,
    proficiency: string,
    stageRole?: string,
  ): string[] => [
    `  - nickname: ${nickname}`,
    `    display_name: ${nickname}`,
    "    email: null",
    "    roles: [DEV]",
    "    type: agent",
    `    provider: ${provider}`,
    "    mode: edit",
    ...(stageRole ? [`    stage_role: ${stageRole}`] : []),
    "    capabilities: []",
    `    proficiency: ${proficiency}`,
    "    priority: 1",
  ];

  writeFileSync(
    join(repo, "pm-members.yaml"),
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
    join(repo, ".specdojo", "agent-members.yaml"),
    [
      "version: 1",
      "members:",
      // 従来フロー専用（stage_role なし）
      ...member("legacy-edit-agent", "opencode", "normal"),
      // ローカル LLM の pipeline 構成（executor / reporter とも同一 provider）
      ...member("local-gemma-executor", "opencode", "normal", "executor"),
      ...member("local-gemma-reporter", "opencode", "normal", "reporter"),
      // クラウド executor（reporter はローカルと共通）
      ...member("cloud-expert-executor", "codex", "expert", "executor"),
      "",
    ].join("\n"),
    "utf8",
  );
}

export function writeExecDefaults(repo: string, logPath: string, behaviorPath: string): void {
  const base = `node ${join(repo, "fake-agent.mjs")} --log ${logPath} --behavior ${behaviorPath} --nickname {nickname} --mode {mode}`;
  writeFileSync(
    join(repo, ".specdojo", "exec-defaults.yaml"),
    [
      "pipeline:",
      "  parent_validations:",
      "    - test-integration",
      "rate_limit_detection:",
      "  exit_codes: []",
      "  stderr_patterns:",
      '    - "rate limit"',
      "providers:",
      "  opencode:",
      // ローカル Ollama は単一モデルを共有するため直列化する。
      "    max_concurrency: 1",
      `    command_template: "${base} --model {model}"`,
      "    command_params:",
      "      by_proficiency:",
      "        normal: { model: gemma3-12b }",
      "        expert: { model: gemma3-27b }",
      "  codex:",
      `    command_template: "${base} --model {model} --effort {effort}"`,
      "    command_params:",
      "      by_proficiency:",
      "        expert: { model: gpt-5-codex, effort: high }",
      "",
    ].join("\n"),
    "utf8",
  );
}

// 親検証に加えて typecheck を設定する fixture。PJR-W66B で typecheck を親検証へ追加したことを
// 回帰として確認する。test:integration と同じ parent-validation.mjs を使い、behavior を fail に
// すると「型エラーを含む fixture」を sim できる。
export function withTypecheckParentValidation(fixture: PipelineFixture): void {
  const logPath = fixture.logPath;
  const behaviorPath = fixture.behaviorPath;
  const base = `node ${join(fixture.repo, "fake-agent.mjs")} --log ${logPath} --behavior ${behaviorPath} --nickname {nickname} --mode {mode}`;
  writeFileSync(
    join(fixture.repo, ".specdojo", "exec-defaults.yaml"),
    [
      "pipeline:",
      "  parent_validations:",
      "      - typecheck",
      "      - test-integration",
      "rate_limit_detection:",
      "  exit_codes: []",
      "  stderr_patterns:",
      '      - "rate limit"',
      "providers:",
      "  opencode:",
      "    max_concurrency: 1",
      `    command_template: "${base} --model {model}"`,
      "    command_params:",
      "      by_proficiency:",
      "        normal: { model: gemma3-12b }",
      "",
    ].join("\n"),
    "utf8",
  );
  writeFileSync(
    join(fixture.repo, "package.json"),
    `${JSON.stringify({ scripts: { typecheck: "node parent-validation.mjs", "test:integration": "node parent-validation.mjs" } }, null, 2)}\n`,
    "utf8",
  );
}

export function writeSchedule(repo: string): void {
  const pipelinePhase = (executorProficiency: string): string[] => [
    "    - id: draft",
    "      name: Draft",
    '      task_suffix: "010"',
    "      mode: edit",
    "      agent_pipeline:",
    "        stages:",
    "          - stage_role: executor",
    `            proficiency: ${executorProficiency}`,
    "          - stage_role: reporter",
    "            proficiency: normal",
  ];

  writeFileSync(
    join(repo, "schedule", "sch-strategy-test.yaml"),
    [
      "kind: strategy",
      "track: test",
      "phase_sets:",
      "  local-pipeline:",
      ...pipelinePhase("normal"),
      "  cloud-pipeline:",
      ...pipelinePhase("expert"),
      "  legacy-single:",
      "    - id: draft",
      "      name: Draft",
      '      task_suffix: "010"',
      "      mode: edit",
      "      proficiency: normal",
      "owner_rules:",
      "  - local_ids: [doc]",
      "    owner: DEV",
      "    phase_set: local-pipeline",
      "  - local_ids: [deep]",
      "    owner: DEV",
      "    phase_set: cloud-pipeline",
      "  - local_ids: [plain]",
      "    owner: DEV",
      "    phase_set: legacy-single",
      "",
    ].join("\n"),
    "utf8",
  );

  const task = (localId: string, name: string): string[] => [
    `  - local_id: ${localId}`,
    '    phase_suffix: "010"',
    `    name: ${name}`,
    "    duration_days: 1",
    "    depends_on: []",
    "    owner: DEV",
  ];
  writeFileSync(
    join(repo, "schedule", "sch-track-test.yaml"),
    [
      "kind: track",
      "id: test:sch-track-test",
      "type: project",
      "status: draft",
      "version: 1",
      "project_id: test",
      "track: test",
      "tasks:",
      ...task("doc", "Local pipeline document"),
      ...task("deep", "Cloud pipeline document"),
      ...task("plain", "Legacy single-agent document"),
      "",
    ].join("\n"),
    "utf8",
  );
}

export function writeCatalog(repo: string): void {
  const deliverable = (localId: string, name: string): string[] => [
    `      - local_id: ${localId}`,
    `        name: ${name}`,
    "        kind: work",
    "        overview: Overview text",
    `        path: ${localId}.md`,
    "        done_criteria:",
    "          - text: Content is complete",
    "            roles: [DEV]",
    "            viewpoint: vp-dev-quality",
  ];
  writeFileSync(
    join(repo, "catalog", "dct-test.yaml"),
    [
      "id: test:dct",
      "type: project",
      "status: draft",
      "project_id: test",
      "domain: test",
      "base_path: /docs/test",
      "groups:",
      "  - deliverables:",
      ...deliverable("doc", "Local pipeline document"),
      ...deliverable("deep", "Cloud pipeline document"),
      ...deliverable("plain", "Legacy single-agent document"),
      "",
    ].join("\n"),
    "utf8",
  );
}

export function writeTemplates(repo: string): void {
  const templates = join(repo, "docs", "ja", "specdojo", "exec-templates");
  writeFileSync(
    join(templates, "xep-template.md"),
    "_FRONTMATTER_\n\n# Edit Plan: _TASK_ID_\n\n_DONE_CRITERIA_GOALS_\n",
    "utf8",
  );
  writeFileSync(
    join(templates, "xer-template.md"),
    [
      "_FRONTMATTER_",
      "",
      "# Edit Result",
      "",
      "## 1. 実施内容",
      "",
      "_TODO_: 実施した内容の要約を記入する。",
      "",
      "## 2. 変更ファイル",
      "",
      "_TODO_: 変更したファイルのパスを記入する。",
      "",
    ].join("\n"),
    "utf8",
  );
  writeFileSync(join(templates, "xep-common-conventions-template.md"), "");
  writeFileSync(
    join(templates, "xp-common-conventions-template.md"),
    "## 記法・リンク規約（共通）\n\n- リンクは `[[id|title]]` 形式。\n",
    "utf8",
  );
}

export function setupPipelineRepository(): PipelineFixture {
  const repo = mkdtempSync(join(tmpdir(), "specdojo-pipeline-e2e-"));
  const parentValidationDir = mkdtempSync(join(tmpdir(), "specdojo-parent-validation-e2e-"));
  const parentValidationLogPath = join(parentValidationDir, "runs.log");
  const parentValidationBehaviorPath = join(parentValidationDir, "behavior.txt");
  for (const dir of [
    join(repo, ".specdojo"),
    join(repo, "schedule"),
    join(repo, "catalog"),
    join(repo, "execution", "exec", "events"),
    join(repo, "docs", "ja", "specdojo", "exec-templates"),
  ]) {
    mkdirSync(dir, { recursive: true });
  }

  // fake agent の呼び出し記録と振る舞いは対象リポジトリの外に置く。リポジトリ内に置くと、
  // runner が executor の変更として evidence と result の変更一覧に含めてしまう。
  const agentFixtureDir = mkdtempSync(join(tmpdir(), "specdojo-agent-e2e-"));
  const logPath = join(agentFixtureDir, "agent-invocations.jsonl");
  const behaviorPath = join(agentFixtureDir, "agent-behavior.json");
  writeFileSync(logPath, "", "utf8");
  writeFileSync(parentValidationLogPath, "", "utf8");
  writeFileSync(parentValidationBehaviorPath, "pass\n", "utf8");
  writeFileSync(join(repo, "fake-agent.mjs"), FAKE_AGENT_SCRIPT, "utf8");
  writeFileSync(
    join(repo, "parent-validation.mjs"),
    [
      'import { appendFileSync, readdirSync, readFileSync } from "node:fs";',
      `const logPath = ${JSON.stringify(parentValidationLogPath)};`,
      `const behaviorPath = ${JSON.stringify(parentValidationBehaviorPath)};`,
      'appendFileSync(logPath, "run\\n", "utf8");',
      'const behavior = readFileSync(behaviorPath, "utf8").trim();',
      'process.stdout.write("integration validation " + behavior + "\\n");',
      'process.exit(behavior === "pass" ? 0 : 1);',
      "",
    ].join("\n"),
    "utf8",
  );
  writeFileSync(
    join(repo, "package.json"),
    `${JSON.stringify({ scripts: { "test:integration": "node parent-validation.mjs" } }, null, 2)}\n`,
    "utf8",
  );
  writeFileSync(
    join(repo, ".specdojo", "specdojo.config.json"),
    `${JSON.stringify(
      {
        version: 1,
        current_project: "test",
        projects: {
          test: {
            schedule_path: "schedule",
            execution_path: "execution",
            catalog_path: "catalog",
            members_path: "pm-members.yaml",
          },
        },
      },
      null,
      2,
    )}\n`,
    "utf8",
  );
  writeMembers(repo);
  writeExecDefaults(repo, logPath, behaviorPath);
  writeSchedule(repo);
  writeCatalog(repo);
  writeTemplates(repo);
  setBehavior(behaviorPath, {});

  // evidence は git status / diff から変更ファイルを収集するため、実リポジトリを用意し、
  // agent 実行前の状態をコミットしておく。
  git(repo, "init");
  git(repo, "add", "-A");
  git(repo, "commit", "-m", "initial");

  return {
    repo,
    executionPath: join(repo, "execution"),
    logPath,
    behaviorPath,
    parentValidationDir,
    agentFixtureDir,
    parentValidationLogPath,
    parentValidationBehaviorPath,
  };
}

export function setBehavior(behaviorPath: string, behaviors: Record<string, AgentBehavior>): void {
  writeFileSync(
    behaviorPath,
    `${JSON.stringify(
      {
        "legacy-edit-agent": { role: "legacy", kind: "ok", task: "T-TEST-plain-010" },
        "local-gemma-executor": { role: "executor", kind: "ok" },
        "cloud-expert-executor": { role: "executor", kind: "ok" },
        "local-gemma-reporter": { role: "reporter", kind: "ok" },
        ...behaviors,
      },
      null,
      2,
    )}\n`,
    "utf8",
  );
}

export function readInvocations(logPath: string): AgentInvocation[] {
  return readFileSync(logPath, "utf8")
    .split("\n")
    .filter(Boolean)
    .map((line) => JSON.parse(line) as AgentInvocation);
}

export function evidenceRunDir(fixture: PipelineFixture, taskId: string): string {
  const taskDir = join(fixture.executionPath, "runs", "schedule", taskId);
  const runs = readdirSync(taskDir).sort();
  expect(runs).toHaveLength(1);
  return join(taskDir, runs[0]);
}

export type TaskEvent = {
  type: string;
  task_id: string;
  by: string;
  msg?: string;
  meta?: Record<string, unknown>;
};

export function readTaskEvents(fixture: PipelineFixture, taskId: string): TaskEvent[] {
  const dir = join(fixture.executionPath, "exec", "events");
  return readEventFilesFromDirectory(dir)
    .map((item) => item.event as TaskEvent)
    .filter((event) => event.task_id === taskId);
}

export function readResult(fixture: PipelineFixture, taskId: string): string {
  return readFileSync(recordPathForRead(fixture.executionPath, "result", taskId), "utf8");
}

export function resultChangedFiles(result: string): Array<{ path: string; summary: string }> {
  const section = result.match(/## 2\. 変更ファイル\n\n([\s\S]*?)\n\n## 3\./u)?.[1];
  if (section === undefined) throw new Error("result changed-files section is missing");
  return [...section.matchAll(/^- `([^`]+)`: (.+)$/gmu)].map((match) => ({
    path: match[1]!,
    summary: match[2]!,
  }));
}

// 実行が失敗すると worktree はマージされずに保持されるため、その run の result は
// リポジトリ側ではなく worktree 側にだけ残る。worktree 名は実装の命名規則に依存する
// ので、base 直下の唯一のディレクトリとして解決する。
export function readWorktreeResult(
  worktreeBase: string,
  fixture: PipelineFixture,
  taskId: string,
): string {
  const entries = readdirSync(worktreeBase, { withFileTypes: true }).filter((entry) =>
    entry.isDirectory(),
  );
  if (entries.length !== 1) {
    throw new Error(`expected exactly one worktree under ${worktreeBase}, found ${entries.length}`);
  }
  const executionRelativePath = relative(fixture.repo, fixture.executionPath);
  return readFileSync(
    recordPathForRead(
      join(worktreeBase, entries[0]!.name, executionRelativePath),
      "result",
      taskId,
    ),
    "utf8",
  );
}

export function onlyWorktreePath(worktreeBase: string): string {
  const entries = readdirSync(worktreeBase, { withFileTypes: true }).filter((entry) =>
    entry.isDirectory(),
  );
  if (entries.length !== 1) {
    throw new Error(`expected exactly one worktree under ${worktreeBase}, found ${entries.length}`);
  }
  return join(worktreeBase, entries[0]!.name);
}

export function readWorktreePipelineState(
  worktreeBase: string,
  fixture: PipelineFixture,
  taskId: string,
): { stages: Record<string, { status: string; attempts: number }> } {
  const worktreePath = onlyWorktreePath(worktreeBase);
  const executionRelativePath = relative(fixture.repo, fixture.executionPath);
  const taskDir = join(worktreePath, executionRelativePath, "runs", "schedule", taskId);
  const runs = readdirSync(taskDir).sort();
  expect(runs).toHaveLength(1);
  return JSON.parse(readFileSync(join(taskDir, runs[0]!, "pipeline-state.json"), "utf8")) as {
    stages: Record<string, { status: string; attempts: number }>;
  };
}

export const specdojoRoot = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");

/**
 * 各テストファイルの先頭で呼ぶ。テストごとの cwd・環境変数・exitCode・mock の復元を登録する。
 */
export function usePipelineE2eHooks(): void {
  afterEach(() => {
    process.chdir(originalCwd);
    clearProjectEnv();
    for (const [key, value] of Object.entries(originalEnv)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    process.exitCode = undefined;
    vi.restoreAllMocks();
  });
}

/**
 * describe の afterEach から呼ぶ。起動済みの run が終わるのを待ってから、テストが作った
 * 一時ディレクトリ（worktree の基準など）と fixture を消す。
 */
export async function removePipelineFixture(
  fixture: PipelineFixture | undefined,
  extraDir?: string,
): Promise<void> {
  await settleInFlightRuns();
  process.chdir(originalCwd);
  if (extraDir) rmSync(extraDir, { recursive: true, force: true });
  if (fixture) {
    rmSync(fixture.repo, { recursive: true, force: true });
    rmSync(fixture.parentValidationDir, { recursive: true, force: true });
    rmSync(fixture.agentFixtureDir, { recursive: true, force: true });
  }
}

/** runner が起動する specdojo CLI の子プロセスを、実リポジトリの src/specdojo.ts へ向ける。 */
export function mockSelfRunArgs(): void {
  vi.spyOn(spawnSelfModule, "selfRunArgs").mockImplementation((subArgs: string[]) => [
    process.execPath,
    [
      join(specdojoRoot, "node_modules", ".bin", "tsx"),
      join(specdojoRoot, "src", "specdojo.ts"),
      ...subArgs,
    ],
  ]);
}

/**
 * resume の describe の startReporterBlock の前半。fixture と worktree の基準を作り、
 * reporter（incomplete なら executor）で止まる振る舞いを設定する。呼び出し側は戻り値を
 * describe の変数へ入れ、afterEach の removePipelineFixture で消す。
 */
export function prepareReporterBlock(incomplete: boolean): {
  fixture: PipelineFixture;
  worktreeBase: string;
} {
  const fixture = setupPipelineRepository();
  const worktreeBase = mkdtempSync(join(tmpdir(), "specdojo-pipeline-e2e-wt-"));
  vi.spyOn(process.stdout, "write").mockImplementation(() => true);
  vi.spyOn(process.stderr, "write").mockImplementation(() => true);
  mockSelfRunArgs();
  process.chdir(fixture.repo);
  // Schedule commits only the declared deliverable. Keep the prior work inside that
  // deliverable so these scenarios exercise preservation through integration as well.
  setBehavior(fixture.behaviorPath, {
    "local-gemma-executor": {
      role: "executor",
      kind: incomplete ? "incomplete" : "ok",
      artifactPath: "docs/test/doc.md",
    },
    "local-gemma-reporter": { role: "reporter", kind: incomplete ? "ok" : "fail" },
  });
  return { fixture, worktreeBase };
}

/** resume の describe の startReporterBlock の後半。worktree で run を流し、止まったことを確かめる。 */
export async function runReporterBlock(worktreeBase: string): Promise<void> {
  await runExec([
    "run",
    "--project",
    "test",
    "--task",
    "T-TEST-doc-010",
    "--worktree",
    "--worktree-base",
    worktreeBase,
  ]);
  expect(process.exitCode).toBe(1);
}
