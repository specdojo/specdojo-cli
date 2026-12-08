import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Command } from "commander";
import { afterEach, describe, expect, it, vi } from "vitest";
import { registerExecCommands } from "../../../src/exec/exec.js";
import { gitOutput } from "../../../src/exec/worktree.js";

const ENV_KEYS = ["SPECDOJO_PROJECT", "SPECDOJO_SCHEDULE_PATH", "SPECDOJO_EXECUTION_PATH"];
const EVENTS = "execution/exec/events";
const TRACKED = `${EVENTS}/20261103T134327Z_opus-executor_T-001_claim_0123abcd.json`;
const UNTRACKED = `${EVENTS}/20261103T134400Z_indie_PJR-AB12_note_1a2b.json`;
const originalCwd = process.cwd();
const roots: string[] = [];

afterEach(() => {
  process.chdir(originalCwd);
  vi.restoreAllMocks();
  process.exitCode = undefined;
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

function git(cwd: string, ...args: string[]): string {
  return gitOutput(cwd, args).trim();
}

function event(ts: string, type: string, taskId: string, by: string): string {
  return `${JSON.stringify({ v: 1, ts, type, task_id: taskId, by, msg: type }, null, 2)}\n`;
}

function setupRepository(): string {
  const repo = mkdtempSync(join(tmpdir(), "specdojo-move-events-repo-"));
  roots.push(repo);
  mkdirSync(join(repo, ".specdojo"), { recursive: true });
  mkdirSync(join(repo, "schedule"), { recursive: true });
  mkdirSync(join(repo, EVENTS), { recursive: true });
  writeFileSync(
    join(repo, ".specdojo", "specdojo.config.json"),
    JSON.stringify({
      version: 1,
      current_project: "test",
      projects: { test: { schedule_path: "schedule", execution_path: "execution" } },
    }),
    "utf8",
  );
  writeFileSync(
    join(repo, TRACKED),
    event("2026-11-03T13:43:27Z", "claim", "T-001", "opus-executor"),
  );
  git(repo, "init");
  git(repo, "add", ".");
  git(repo, "commit", "-m", "initial");
  writeFileSync(join(repo, UNTRACKED), event("2026-11-03T13:44:00Z", "note", "PJR-AB12", "indie"));
  return repo;
}

async function moveEvents(repo: string, ...args: string[]): Promise<string> {
  for (const key of ENV_KEYS) delete process.env[key];
  process.chdir(repo);
  process.exitCode = undefined;
  let output = "";
  vi.spyOn(process.stdout, "write").mockImplementation((chunk) => {
    output += String(chunk);
    return true;
  });
  vi.spyOn(process.stderr, "write").mockImplementation((chunk) => {
    output += String(chunk);
    return true;
  });
  const program = new Command();
  program.exitOverride();
  registerExecCommands(program);
  await program.parseAsync([
    "node",
    "specdojo",
    "exec",
    "move-events",
    "--project",
    "test",
    ...args,
  ]);
  vi.restoreAllMocks();
  return output;
}

describe("exec move-events", () => {
  it("shows the moves with --dry-run and leaves the working tree and index unchanged", async () => {
    const repo = setupRepository();
    const head = git(repo, "rev-parse", "HEAD");

    const output = await moveEvents(repo, "--dry-run");

    expect(process.exitCode).toBeUndefined();
    expect(output).toContain(`move: ${TRACKED} -> ${EVENTS}/T-001/20261103T134327Z-0123abcd.json`);
    expect(output).toContain(`move: ${UNTRACKED} -> ${EVENTS}/PJR-AB12/20261103T134400Z-1a2b.json`);
    expect(git(repo, "status", "--porcelain", "--untracked-files=all")).toBe(`?? ${UNTRACKED}`);
    expect(git(repo, "rev-parse", "HEAD")).toBe(head);
  });

  it("moves the events, stages the renames and does not commit", async () => {
    const repo = setupRepository();
    const head = git(repo, "rev-parse", "HEAD");

    const output = await moveEvents(repo);

    expect(process.exitCode).toBeUndefined();
    expect(output).toContain("exec events: 2 moved and staged, 0 skipped");
    expect(git(repo, "rev-parse", "HEAD")).toBe(head);
    expect(git(repo, "diff", "--cached", "--name-status", "-M").split("\n").sort()).toEqual([
      `A\t${EVENTS}/PJR-AB12/20261103T134400Z-1a2b.json`,
      `R100\t${TRACKED}\t${EVENTS}/T-001/20261103T134327Z-0123abcd.json`,
    ]);
    expect(git(repo, "status", "--porcelain", "--untracked-files=all", "--", EVENTS)).not.toMatch(
      /^\?\?|^ [MD]/m,
    );
  });

  it("reports nothing to move once the events are in task directories", async () => {
    const repo = setupRepository();
    await moveEvents(repo);

    const output = await moveEvents(repo);

    expect(output).toContain(
      "exec events: 0 moved and staged, 0 skipped, 2 already in task directories",
    );
  });
});
