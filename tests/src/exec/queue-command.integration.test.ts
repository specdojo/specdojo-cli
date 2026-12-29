import { Command } from "commander";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { registerExecQueueCommands } from "../../../src/exec/queue-command.js";
import { loadQueueRecord } from "../../../src/exec/queue.js";

/** 並んで動くはずの列の子プロセスが、もう 1 列の開始を待つ上限。混んだ機械の遅れより十分に長くする。 */
const MEET_LIMIT_MS = 90_000;

// Real child processes stand in for exec run, without agents, commits or network access.
it(
  "runs lane argv through real children, respects slots, and appends/removes pending work",
  { timeout: 180_000 },
  async () => {
    const root = mkdtempSync(join(tmpdir(), "specdojo-queue-command-"));
    const cwd = process.cwd();
    const argv1 = process.argv[1];
    const exitCode = process.exitCode;
    const projectEnv = process.env.SPECDOJO_PROJECT;
    const scheduleEnv = process.env.SPECDOJO_SCHEDULE_PATH;
    const executionEnv = process.env.SPECDOJO_EXECUTION_PATH;
    try {
      mkdirSync(join(root, ".specdojo"));
      mkdirSync(join(root, "docs/test/schedule"), { recursive: true });
      writeFileSync(
        join(root, ".specdojo/specdojo.config.json"),
        JSON.stringify({
          version: 1,
          current_project: "test",
          projects: {
            test: {
              base_path: "docs/test",
              schedule_path: "schedule",
              execution_path: "execution",
            },
          },
        }),
      );
      writeFileSync(join(root, ".specdojo/exec-defaults.yaml"), "run:\n  max_concurrent_runs: 2\n");
      const childScript = join(root, "child.mjs");
      const log = join(root, "children.jsonl");
      const editsDone = join(root, "edits-done");
      writeFileSync(log, "", "utf8");
      writeFileSync(
        childScript,
        `import { appendFileSync, existsSync, readFileSync } from "node:fs";
const args = process.argv.slice(2);
const record = (event) =>
  appendFileSync(${JSON.stringify(log)}, JSON.stringify({ event, args }) + "\\n", "utf8");
record("start");
const pair = ["PJR-AAAA", "PJR-CCCC"];
const id = pair.find((item) => args.includes(item));
if (id) {
  const other = pair.find((item) => item !== id);
  const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const met = () =>
    readFileSync(${JSON.stringify(log)}, "utf8")
      .split("\\n")
      .filter(Boolean)
      .some((line) => {
        const row = JSON.parse(line);
        return row.event === "start" && row.args.includes(other);
      });
  const deadline = Date.now() + ${MEET_LIMIT_MS};
  while ((!met() || !existsSync(${JSON.stringify(editsDone)})) && Date.now() < deadline) {
    await pause(20);
  }
  if (!met()) record("alone");
}
record("end");
`,
      );
      process.chdir(root);
      process.argv[1] = childScript;
      delete process.env.SPECDOJO_PROJECT;
      delete process.env.SPECDOJO_SCHEDULE_PATH;
      delete process.env.SPECDOJO_EXECUTION_PATH;
      vi.spyOn(process.stdout, "write").mockImplementation(() => true);
      vi.spyOn(process.stderr, "write").mockImplementation(() => true);
      const command = async (...args: string[]) => {
        const program = new Command();
        program.exitOverride();
        const exec = program.command("exec");
        registerExecQueueCommands(exec);
        await program.parseAsync(["exec", "queue", ...args], { from: "user" });
      };
      await command(
        "add",
        "20261228-test",
        "--parallel",
        "3",
        "--on-lane-failure",
        "continue",
        "--lane",
        "a",
        "--executor-by",
        "editor",
        "--reporter-by",
        "reporter",
        "--fallback-executor-by",
        "backup",
        "--integration-branch",
        "cli=topic",
        "--step",
        "exec run --register PJR-AAAA",
        "--step",
        "exec run --register PJR-BBBB --executor-by override",
        "--lane",
        "b",
        "--step",
        "exec run --register PJR-CCCC",
      );
      const path = join(root, "docs/test/execution/queues/20261228-test.json");
      const running = command("run", "20261228-test");
      // Wait for durable claims, without depending on child startup timing.
      const claimDeadline = Date.now() + MEET_LIMIT_MS;
      while (
        !loadQueueRecord(path).steps.some((step) => step.status === "running") &&
        Date.now() < claimDeadline
      )
        await new Promise((resolve) => setTimeout(resolve, 5));
      try {
        await command(
          "append",
          "20261228-test",
          "--lane",
          "a",
          "--step",
          "exec run --register PJR-DDDD",
        );
        await command("remove", "20261228-test", "2");
      } finally {
        writeFileSync(editsDone, "done\n", "utf8");
      }
      await running;
      const rows = readFileSync(log, "utf8")
        .trim()
        .split("\n")
        .filter(Boolean)
        .map((line) => JSON.parse(line) as { event: string; args: string[] });
      expect(
        rows.filter((row) => row.event === "alone"),
        `the other lane did not start within ${MEET_LIMIT_MS / 1000}s, so the lanes did not run ` +
          `side by side\nevents: ${rows.map((row) => row.event).join(", ")}`,
      ).toEqual([]);
      expect(process.exitCode ?? 0).toBe(0);
      expect(loadQueueRecord(path).steps.map((step) => step.status)).toEqual([
        "succeeded",
        "removed",
        "succeeded",
        "succeeded",
      ]);
      const starts = rows.filter((row) => row.event === "start");
      expect(starts).toHaveLength(3);
      expect(starts.some((row) => row.args.includes("--join"))).toBe(true);
      for (const row of starts)
        expect(row.args).toEqual(expect.arrayContaining(["--worktree", "--if-busy", "wait"]));
      const appended = starts.find((row) => row.args.includes("PJR-DDDD"))!;
      expect(appended.args).toEqual(
        expect.arrayContaining([
          "--executor-by",
          "editor",
          "--reporter-by",
          "reporter",
          "--fallback-executor-by",
          "backup",
          "--integration-branch",
          "cli=topic",
        ]),
      );
      let active = 0;
      let peak = 0;
      for (const row of rows) {
        if (row.event === "start") active += 1;
        else if (row.event === "end") active -= 1;
        peak = Math.max(peak, active);
      }
      expect(peak).toBe(2);
    } finally {
      process.chdir(cwd);
      process.argv[1] = argv1;
      process.exitCode = exitCode;
      for (const [key, value] of [
        ["SPECDOJO_PROJECT", projectEnv],
        ["SPECDOJO_SCHEDULE_PATH", scheduleEnv],
        ["SPECDOJO_EXECUTION_PATH", executionEnv],
      ]) {
        if (value === undefined) delete process.env[key!];
        else process.env[key!] = value;
      }
      vi.restoreAllMocks();
      rmSync(root, { recursive: true, force: true });
    }
  },
);

describe("queue help", () => {
  it("documents lane defaults, live edits and failure policy", () => {
    const program = new Command();
    registerExecQueueCommands(program);
    const queue = program.commands[0];
    const add = queue.commands.find((command) => command.name() === "add")!;
    expect(add.helpInformation()).toContain("--on-lane-failure");
    expect(add.helpInformation()).toContain("--fallback-reporter-by");
    expect(add.helpInformation()).toContain("--integration-branch");
    expect(queue.commands.map((command) => command.name())).toEqual(
      expect.arrayContaining(["append", "remove"]),
    );
  });
});
