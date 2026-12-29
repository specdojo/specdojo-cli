import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Command } from "commander";
import { afterEach, describe, expect, it, vi } from "vitest";
import { registerExecCommands } from "../../../src/exec/exec.js";
import { readEventFilesFromDirectory } from "../../../src/exec/events.js";

const originalCwd = process.cwd();
const ENV_KEYS = ["SPECDOJO_PROJECT", "SPECDOJO_SCHEDULE_PATH", "SPECDOJO_EXECUTION_PATH"];
const originalEnv = Object.fromEntries(ENV_KEYS.map((key) => [key, process.env[key]]));
const EVENTS_REL = join("execution", "exec", "events");
const TASK_A = "T-TEST-alpha-010";
const TASK_B = "T-TEST-beta-020";

function clearProjectEnv(): void {
  for (const key of ENV_KEYS) delete process.env[key];
}

async function runExec(args: string[]): Promise<void> {
  clearProjectEnv();
  process.exitCode = undefined;
  const program = new Command();
  program.exitOverride();
  registerExecCommands(program);
  await program.parseAsync(["node", "specdojo", "exec", ...args]);
}

function setupRepository(): string {
  const repo = mkdtempSync(join(tmpdir(), "specdojo-reopen-"));
  mkdirSync(join(repo, ".specdojo"), { recursive: true });
  mkdirSync(join(repo, "schedule"), { recursive: true });
  mkdirSync(join(repo, EVENTS_REL), { recursive: true });

  writeFileSync(
    join(repo, ".specdojo", "specdojo.config.json"),
    JSON.stringify(
      {
        version: 1,
        current_project: "test",
        projects: {
          test: {
            schedule_path: "schedule",
            execution_path: "execution",
            members_path: "members.yaml",
          },
        },
      },
      null,
      2,
    ) + "\n",
    "utf8",
  );
  writeFileSync(
    join(repo, "members.yaml"),
    [
      "id: test:pm-members",
      "type: project",
      "status: draft",
      "title: Members",
      "rulebook: specdojo:pm-members-rulebook",
      "version: 1",
      "project_id: test",
      "members:",
      "  - nickname: indie",
      "    display_name: Indie",
      "    email: null",
      "    type: human",
      "    roles: [PO]",
      "",
    ].join("\n"),
    "utf8",
  );
  writeFileSync(
    join(repo, ".specdojo", "agent-members.yaml"),
    [
      "version: 1",
      "members:",
      "  - nickname: edit-agent",
      "    display_name: Edit Agent",
      "    email: null",
      "    type: agent",
      "    roles: []",
      "    provider: custom",
      "    capabilities: []",
      "    proficiency: normal",
      "    priority: 1",
      "",
    ].join("\n"),
    "utf8",
  );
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
      "  - local_id: alpha",
      '    phase_suffix: "010"',
      "    name: Task alpha",
      "    duration_days: 1",
      "    depends_on: []",
      "  - local_id: beta",
      '    phase_suffix: "020"',
      "    name: Task beta",
      "    duration_days: 1",
      "    depends_on: [T-TEST-alpha-010]",
      "",
    ].join("\n"),
    "utf8",
  );
  writeEvent(repo, "claim", TASK_A, "edit-agent", 1);
  writeEvent(repo, "complete", TASK_A, "edit-agent", 2);
  return repo;
}

function writeEvent(repo: string, type: string, taskId: string, by: string, second: number): void {
  const ts = `2026-07-20T00:00:${String(second).padStart(2, "0")}Z`;
  const stamp = ts.replace(/[-:]/g, "");
  writeFileSync(
    join(repo, EVENTS_REL, `${stamp}_${by}_${taskId}_${type}.json`),
    JSON.stringify({ v: 1, ts, type, task_id: taskId, by, msg: `${type} task` }, null, 2) + "\n",
    "utf8",
  );
}

function captureStdout(): string[] {
  const stdout: string[] = [];
  vi.spyOn(process.stdout, "write").mockImplementation((chunk: string | Uint8Array) => {
    stdout.push(typeof chunk === "string" ? chunk : Buffer.from(chunk).toString("utf8"));
    return true;
  });
  vi.spyOn(process.stderr, "write").mockImplementation(() => true);
  return stdout;
}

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

describe("exec reopen", () => {
  it.each([
    { command: "claim", seed: [] },
    { command: "block", seed: ["claim"] },
    { command: "unblock", seed: ["claim", "block"] },
    { command: "complete", seed: ["claim"] },
    { command: "reopen", seed: [] },
    { command: "release", seed: ["claim"] },
    { command: "release", seed: ["claim", "block"] },
    { command: "cancel", seed: [] },
  ])(
    "nfr-sec-015: $command (seed=$seed) は既存 event を変更・削除・並べ替えない",
    async ({ command, seed }) => {
      const repo = setupRepository();
      captureStdout();
      vi.useFakeTimers({ toFake: ["Date"] });
      vi.setSystemTime(new Date("2027-01-01T00:00:00Z"));
      try {
        process.chdir(repo);
        for (const [index, type] of seed.entries())
          writeEvent(repo, type, TASK_B, "indie", index + 3);
        const directory = join(repo, EVENTS_REL);
        const before = readEventFilesFromDirectory(directory);
        const bytesBefore = before.map(({ path }) => readFileSync(path, "utf8"));
        const args = [
          command,
          "--project",
          "test",
          "--task",
          command === "reopen" ? TASK_A : TASK_B,
          "--by",
          "indie",
          "--msg",
          "append-only transition",
        ];

        await runExec(args);

        expect(process.exitCode).toBe(0);
        const after = readEventFilesFromDirectory(directory);
        expect(after).toHaveLength(before.length + 1);
        expect(after.slice(0, before.length)).toEqual(before);
        expect(before.map(({ path }) => readFileSync(path, "utf8"))).toEqual(bytesBefore);
        expect(after.at(-1)?.event).toMatchObject({ type: command, by: "indie" });

        // Repeating the now-invalid transition must leave both old and new records untouched.
        const bytesAfter = after.map(({ path }) => readFileSync(path, "utf8"));
        vi.setSystemTime(new Date("2027-01-01T00:00:01Z"));
        await runExec(args);
        expect(process.exitCode).toBe(1);
        expect(readEventFilesFromDirectory(directory)).toEqual(after);
        expect(after.map(({ path }) => readFileSync(path, "utf8"))).toEqual(bytesAfter);
      } finally {
        vi.useRealTimers();
        process.chdir(originalCwd);
        rmSync(repo, { recursive: true, force: true });
      }
    },
  );

  it("human actor が done task の reopen event を記録する", async () => {
    const repo = setupRepository();
    const stdout = captureStdout();
    try {
      process.chdir(repo);
      await runExec([
        "reopen",
        "--project",
        "test",
        "--task",
        TASK_A,
        "--by",
        "indie",
        "--msg",
        "completion criteria unmet",
      ]);

      const reopen = readEventFilesFromDirectory(join(repo, EVENTS_REL)).find(
        (item) => item.event.type === "reopen",
      );
      expect(reopen).toBeDefined();
      expect(reopen?.event).toMatchObject({
        type: "reopen",
        task_id: TASK_A,
        by: "indie",
        msg: "completion criteria unmet",
      });
      expect(stdout.join("")).toMatch(/T-TEST-alpha-010[\\/]\d{8}T\d{6}Z-[0-9a-f]{8}\.json/);
      expect(process.exitCode).toBe(0);
    } finally {
      process.chdir(originalCwd);
      rmSync(repo, { recursive: true, force: true });
    }
  });

  it("agent actor の reopen を拒否する", async () => {
    const repo = setupRepository();
    const stdout = captureStdout();
    try {
      process.chdir(repo);
      await runExec([
        "reopen",
        "--project",
        "test",
        "--task",
        TASK_A,
        "--by",
        "edit-agent",
        "--msg",
        "retry",
      ]);

      expect(stdout.join("")).toContain("reopen requires a human actor");
      expect(process.exitCode).toBe(1);
      expect(
        readEventFilesFromDirectory(join(repo, EVENTS_REL)).some(
          (item) => item.event.type === "reopen",
        ),
      ).toBe(false);
    } finally {
      process.chdir(originalCwd);
      rmSync(repo, { recursive: true, force: true });
    }
  });

  it("進行済みの後続 task がある場合は reopen を拒否する", async () => {
    const repo = setupRepository();
    const stdout = captureStdout();
    try {
      writeEvent(repo, "claim", TASK_B, "edit-agent", 3);
      writeEvent(repo, "complete", TASK_B, "edit-agent", 4);
      process.chdir(repo);
      await runExec([
        "reopen",
        "--project",
        "test",
        "--task",
        TASK_A,
        "--by",
        "indie",
        "--msg",
        "upstream completion invalid",
      ]);

      expect(stdout.join("")).toContain(
        `downstream task(s) must be reopened or released first: ${TASK_B} (done)`,
      );
      expect(process.exitCode).toBe(1);
    } finally {
      process.chdir(originalCwd);
      rmSync(repo, { recursive: true, force: true });
    }
  });
});
