// 記録が読めず報告を作らずに停止した edit の Job が、どの状態で残るか（PJR-733J）。
// Job の定義は週報の Job（job-weekly-report）と同じ形にし、agent だけを fixture に置き換える。
import { spawnSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import { gitEnvironment } from "../../../src/exec/worktree.js";
import type { JobRunRecord } from "../../../src/job/job.js";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const TSX = join(ROOT, "node_modules", ".bin", "tsx");
const CLI = join(ROOT, "src", "specdojo.ts");
const RECORD = "execution/exec/events/T-1/event.json";
const REPORT = "reporting/progress-reports/pr-2026-12-18-01.md";
const tempDirs: string[] = [];

type StopBehavior = "exit-1" | "unfilled" | "filled" | "incomplete" | "complete";

// 記録を実際に読み、壊れていれば報告を作らずに behavior.txt の終わり方で止まる。
const AGENT = `
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
readFileSync(0, "utf8");
const behavior = readFileSync("tools/behavior.txt", "utf8").trim();
const pipeline = process.argv[2] === "pipeline";
const say = (completion_status, final_message) =>
  console.log("<specdojo_executor_evidence>" +
    JSON.stringify({ completion_status, final_message, handoff: [], validations: [] }) +
    "</specdojo_executor_evidence>");
const fill = (text) => {
  const root = "execution/runs/job/job-weekly-report";
  const result = root + "/" + readdirSync(root).sort().at(-1) + "/result.md";
  writeFileSync(result, readFileSync(result, "utf8").replace(/_TODO_: [^\\n]*/g, text));
};
try {
  JSON.parse(readFileSync(${JSON.stringify(RECORD)}, "utf8"));
} catch {
  const reason = "unreadable record";
  if (behavior === "exit-1") {
    console.error("blocked: " + reason);
    process.exit(1);
  }
  if (behavior === "filled") fill(reason);
  if (behavior === "incomplete" || behavior === "complete") say(behavior, reason);
  process.exit(0);
}
mkdirSync("reporting/progress-reports", { recursive: true });
writeFileSync(${JSON.stringify(REPORT)}, "# report\\n");
if (pipeline) say("complete", "report created");
else fill("report created");
`;

const REPORTER = `
import { readFileSync } from "node:fs";
const prompt = readFileSync(0, "utf8");
const tag = "<specdojo_executor_evidence>";
const start = prompt.lastIndexOf(tag) + tag.length;
const evidence = JSON.parse(
  prompt.slice(start, prompt.indexOf("</specdojo_executor_evidence>", start)).trim(),
);
console.log(JSON.stringify({
  schema_version: 1,
  mode: "edit",
  summary: ["done"],
  changed_files: evidence.changes.map(({ path }) => ({ path, summary: "updated" })),
  handoff: [],
  approach: "evidence",
}));
`;

function write(path: string, content: string): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content, "utf8");
}

function git(cwd: string, ...args: string[]): void {
  const result = spawnSync("git", ["-C", cwd, ...args], {
    encoding: "utf8",
    env: gitEnvironment(),
  });
  if (result.status !== 0) throw new Error(String(result.stderr));
}

function member(nickname: string, role: "executor" | "reporter" | undefined, command: string) {
  return [
    `  - nickname: ${nickname}`,
    `    display_name: ${nickname}`,
    "    email: null",
    "    roles: []",
    "    type: agent",
    "    provider: custom",
    role ? `    stage_role: ${role}` : "    mode: edit",
    `    command: ${command}`,
    "    capabilities: []",
    "    proficiency: normal",
    "    priority: 1",
  ];
}

function setup(behavior: StopBehavior): { repo: string; state: string } {
  const pipeline = behavior === "incomplete" || behavior === "complete";
  const repo = mkdtempSync(join(tmpdir(), "specdojo-job-unreadable-"));
  const state = mkdtempSync(join(tmpdir(), "specdojo-job-unreadable-state-"));
  tempDirs.push(repo, state);
  symlinkSync(join(ROOT, "node_modules"), join(repo, "node_modules"), "dir");
  const templates = "docs/ja/specdojo/exec-templates";
  cpSync(join(ROOT, templates), join(repo, templates), { recursive: true });
  write(join(repo, ".gitignore"), "node_modules\n.specdojo/doc-index.json\n");
  write(
    join(repo, ".specdojo/specdojo.config.json"),
    JSON.stringify({
      version: 1,
      current_project: "test",
      projects: {
        test: {
          schedule_path: "schedule",
          execution_path: "execution",
          jobs_path: "jobs",
          run: { exec_defaults: ".specdojo/exec-defaults.yaml" },
        },
      },
    }),
  );
  write(join(repo, ".specdojo/exec-defaults.yaml"), "pipeline:\n  parent_validations: []\n");
  write(
    join(repo, ".specdojo/agent-members.yaml"),
    [
      "version: 1",
      "members:",
      ...(pipeline
        ? [
            ...member("fixture-executor", "executor", "node tools/agent.mjs pipeline"),
            ...member("fixture-reporter", "reporter", "node tools/reporter.mjs"),
          ]
        : member("fixture-edit", undefined, "node tools/agent.mjs")),
      "",
    ].join("\n"),
  );
  write(join(repo, "tools/agent.mjs"), AGENT);
  write(join(repo, "tools/reporter.mjs"), REPORTER);
  write(join(repo, "tools/behavior.txt"), behavior);
  write(join(repo, "schedule/.gitkeep"), "");
  write(
    join(repo, "jobs/job-weekly-report.yaml"),
    [
      "id: job-weekly-report",
      "name: Weekly report",
      "description: Summarize one ISO week.",
      "inputs:",
      "  period:",
      "    type: string",
      "    required: true",
      "task:",
      "  mode: edit",
      "  owner: PM",
      ...(pipeline
        ? ["  agent:", "    executor: fixture-executor", "    reporter: fixture-reporter"]
        : []),
      '  description: "Create the {{inputs.period}} report from the records."',
      "  targets: [pr-progress-report]",
      "run:",
      '  idempotency_key: "{{job_id}}:{{inputs.period}}"',
      "",
    ].join("\n"),
  );
  write(join(repo, RECORD), '{"event": "complete", "ts": ');
  git(repo, "init", "-b", "main");
  git(repo, "add", ".");
  git(repo, "commit", "-m", "test: fixture");
  return { repo, state };
}

function runJob(fixture: { repo: string; state: string }) {
  return spawnSync(
    process.execPath,
    [
      TSX,
      CLI,
      ...["exec", "run", "--project", "test", "--job", "job-weekly-report"],
      ...["--input", "period=2026-W51", "--scheduled-at", "2026-12-18T08:00:00Z"],
    ],
    {
      cwd: fixture.repo,
      encoding: "utf8",
      env: { ...gitEnvironment(), CI: "true", XDG_STATE_HOME: fixture.state },
      timeout: 120_000,
    },
  );
}

function records(root: string, pattern: RegExp): JobRunRecord[] {
  return readdirSync(root, { recursive: true })
    .map((path) => String(path).replaceAll("\\", "/"))
    .filter((path) => pattern.test(path))
    .map((path) => JSON.parse(readFileSync(join(root, path), "utf8")) as JobRunRecord);
}

const projectRecords = (repo: string) =>
  records(join(repo, "execution"), /^runs\/job\/.*\/job-run\.json$/);
const localNoops = (state: string) => records(state, /\/noops\/[^/]+\.json$/);

afterEach(() => {
  for (const dir of tempDirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe("edit Job stopped by an unreadable record", () => {
  it.each(["exit-1", "unfilled", "incomplete"] as const)(
    "stays failed and can be retried after the record is repaired (%s)",
    (behavior) => {
      const fixture = setup(behavior);
      const stopped = runJob(fixture);
      const output = `${stopped.stdout}\n${stopped.stderr}`;
      expect(stopped.status, output).toBe(1);
      expect(existsSync(join(fixture.repo, REPORT))).toBe(false);
      const [failed] = projectRecords(fixture.repo);
      expect(failed.state, output).toBe("failed");
      // 単一 agent の標準エラー出力の理由は job run に残らない。pipeline の報告の理由は残る。
      if (behavior === "exit-1") expect(failed.attempts[0].reason).toBeUndefined();
      if (behavior === "incomplete")
        expect(failed.attempts[0].reason).toContain("unreadable record");
      expect(localNoops(fixture.state)).toEqual([]);

      write(join(fixture.repo, RECORD), '{"event":"complete"}\n');
      const retried = runJob(fixture);
      expect(retried.status, `${retried.stdout}\n${retried.stderr}`).toBe(0);
      expect(existsSync(join(fixture.repo, REPORT))).toBe(true);
      const [succeeded] = projectRecords(fixture.repo);
      expect(succeeded.state).toBe("succeeded");
      expect(succeeded.attempts).toHaveLength(2);
    },
    240_000,
  );

  it.each(["filled", "complete"] as const)(
    "becomes a no-op that blocks the retry when the agent ends normally (%s)",
    (behavior) => {
      const fixture = setup(behavior);
      const stopped = runJob(fixture);
      expect(stopped.status, `${stopped.stdout}\n${stopped.stderr}`).toBe(0);
      expect(existsSync(join(fixture.repo, REPORT))).toBe(false);
      expect(projectRecords(fixture.repo)).toEqual([]);
      expect(localNoops(fixture.state).map((record) => record.state)).toEqual(["noop"]);

      write(join(fixture.repo, RECORD), '{"event":"complete"}\n');
      const retried = runJob(fixture);
      expect(retried.status).toBe(0);
      expect(String(retried.stdout)).toContain("job run already complete:");
      expect(existsSync(join(fixture.repo, REPORT))).toBe(false);
    },
    240_000,
  );
});
