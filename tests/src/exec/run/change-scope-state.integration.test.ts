import { execFileSync } from "node:child_process";
import {
  appendFileSync,
  mkdirSync,
  mkdtempSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Command } from "commander";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { inspectScopeOwner } from "../../../../src/exec/run/change-scope-state.js";
import { ChangeScopeGate } from "../../../../src/exec/run/change-scope.js";
import { registerSlotsCommand } from "../../../../src/exec/run/lifecycle-commands.js";
import { activateResolvedProjectPaths, resolveProjectPaths } from "../../../../src/exec/project.js";
import { gitEnvironment } from "../../../../src/shared/git-environment.js";

const TASK = "T-DOCS-one-010";
const GONE = "T-DOCS-gone-020";
const originalCwd = process.cwd();
let base: string;
let project: string;
let app: string;
let output: string[];

const git = (cwd: string, ...args: string[]) =>
  execFileSync("git", args, { cwd, env: gitEnvironment(), stdio: "pipe" }).toString().trim();

function write(root: string, path: string, content: string): void {
  mkdirSync(join(root, path, ".."), { recursive: true });
  writeFileSync(join(root, path), content);
}

function addEvent(item: string, type: string): void {
  const event = { v: 1, ts: "2027-01-01T00:00:00Z", type, task_id: item, by: "dev", msg: type };
  write(
    project,
    `execution/exec/events/${item}/20270101T000000Z-${type}.json`,
    JSON.stringify(event),
  );
}

function addWorktree(root: string, name: string, item: string): string {
  const path = join(base, "worktrees", item, name);
  git(root, "worktree", "add", "--quiet", path, "-b", `exec/test-${item}`);
  return path;
}

const inspect = (item: string) =>
  inspectScopeOwner({
    item,
    projectId: "test",
    repoRoot: project,
    schedulePath: join(project, "schedule"),
  });

beforeEach(() => {
  vi.stubEnv("SPECDOJO_SCHEDULE_PATH", undefined);
  vi.stubEnv("SPECDOJO_EXECUTION_PATH", undefined);
  base = realpathSync(mkdtempSync(join(tmpdir(), "specdojo-scope-owner-")));
  project = join(base, "project");
  app = join(base, "app");
  for (const root of [project, app]) {
    mkdirSync(root);
    git(root, "init", "--quiet", "-b", "develop");
    git(root, "config", "user.name", "test");
    git(root, "config", "user.email", "test@example.com");
    for (const file of ["a.md", "b.md", "c.md"]) write(root, file, `${file}\n`);
  }
  write(
    project,
    ".specdojo/specdojo.config.json",
    JSON.stringify({
      version: 1,
      current_project: "test",
      projects: {
        test: {
          schedule_path: "schedule",
          execution_path: "execution",
          repos: [{ name: "app", path: "../app" }],
        },
      },
    }),
  );
  write(
    project,
    "schedule/sch-track-docs.yaml",
    `kind: track\ntrack: docs\ntasks:\n  - id: ${TASK}\n    name: one\n    duration_days: 1\n    depends_on: []\n`,
  );
  for (const root of [project, app]) {
    git(root, "add", "-A");
    git(root, "commit", "--quiet", "-m", "init");
  }
  process.chdir(project);
  activateResolvedProjectPaths(resolveProjectPaths({ project: "test" }));
  output = [];
  vi.spyOn(process.stdout, "write").mockImplementation((chunk) => {
    output.push(String(chunk));
    return true;
  });
});

afterEach(() => {
  process.chdir(originalCwd);
  process.exitCode = undefined;
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  rmSync(base, { recursive: true, force: true });
});

describe("remains of the run that owns a reservation", () => {
  it("is releasable without a worktree, branch and running or stopped event", () => {
    expect(inspect(TASK)).toMatchObject({ releasable: true, removed: false });
    expect(inspect(GONE)).toMatchObject({ releasable: true, removed: true });

    addEvent(TASK, "block");
    addEvent(GONE, "claim");
    const blocked = inspect(TASK);
    expect(blocked).toMatchObject({ releasable: false, removed: false });
    expect(blocked.detail).toContain("state: blocked");
    expect(blocked.changes()).toBeUndefined();
    expect(inspect(GONE)).toMatchObject({
      releasable: false,
      removed: true,
      releaseCommand: `specdojo exec slots --project test --release-scope ${GONE}`,
    });
  });

  it("is kept for a branch of either repository, even without a worktree", () => {
    git(app, "branch", `exec/test-${TASK}`);
    expect(inspect(TASK).detail).toContain("branch app");
    git(app, "branch", "-D", `exec/test-${TASK}`);

    git(project, "checkout", "--quiet", "-b", `exec/test-${TASK}`);
    write(project, "a.md", "changed\n");
    git(project, "commit", "--quiet", "-am", "work");
    git(project, "checkout", "--quiet", "develop");
    const owner = inspect(TASK);
    expect(owner.releasable).toBe(false);
    expect(owner.changes()).toEqual(["project:a.md"]);
  });

  it("lists committed, staged, unstaged, new and product changes, but no records", () => {
    const worktree = addWorktree(project, "project", TASK);
    const product = addWorktree(app, "app", TASK);
    expect(inspect(TASK)).toMatchObject({ releasable: false });
    expect(inspect(TASK).changes()).toEqual([]);

    write(worktree, "a.md", "committed\n");
    git(worktree, "commit", "--quiet", "-am", "work");
    git(worktree, "mv", "b.md", "moved.md");
    write(worktree, "new 日本.md", "new\n");
    write(worktree, "execution/runs/schedule/x/result.md", "record\n");
    appendFileSync(join(product, "c.md"), "changed\n");
    // Changes made on the integration branch meanwhile do not belong to the task.
    write(project, "c.md", "develop\n");
    git(project, "commit", "--quiet", "-am", "develop");
    expect(inspect(TASK).changes()).toEqual([
      "app:c.md",
      "project:a.md",
      "project:b.md",
      "project:moved.md",
      "project:new 日本.md",
    ]);
  });

  it("leaves out the files that come in while the target is being merged", () => {
    const worktree = addWorktree(project, "project", TASK);
    write(worktree, "a.md", "task\n");
    git(worktree, "commit", "--quiet", "-am", "work");
    write(project, "a.md", "develop\n");
    write(project, "b.md", "develop\n");
    git(project, "commit", "--quiet", "-am", "develop");
    expect(() => git(worktree, "merge", "develop")).toThrow();
    expect(inspect(TASK).changes()).toEqual(["project:a.md"]);
  });

  it("keeps the whole scope when a product repository is unavailable", () => {
    rmSync(app, { recursive: true });
    const owner = inspect(TASK);
    expect(owner.releasable).toBe(false);
    expect(owner.detail).toContain("could not be inspected");
    expect(owner.changes()).toBeUndefined();
  });
});

describe("exec slots", () => {
  const slots = async (...args: string[]): Promise<string> => {
    output = [];
    process.exitCode = undefined;
    const program = new Command();
    registerSlotsCommand(program.command("exec"));
    await program.parseAsync(["exec", "slots", "--project", "test", ...args], { from: "user" });
    return output.join("");
  };

  it("shows a reservation left behind and releases it on request", async () => {
    addEvent(GONE, "block");
    addEvent(TASK, "block");
    const gate = new ChangeScopeGate(
      join(project, "execution"),
      "parallel",
      {},
      undefined,
      inspect,
    );
    for (const [item, path] of [
      [GONE, "a.md"],
      [TASK, "b.md"],
    ]) {
      const lease = await gate.acquire(item!, { paths: [`project:${path}`], unknown: false });
      await lease.finish(false);
    }
    const shown = await slots();
    expect(shown).toContain("max concurrent runs:");
    expect(shown).toContain("change scope reservations: 2");
    expect(shown).toContain(`--release-scope ${GONE}`);

    expect(await slots("--release-scope", TASK)).toContain(`resume ${TASK}`);
    expect(process.exitCode).toBe(1);
    expect(await slots("--release-scope", GONE)).toContain(`released the reservation of ${GONE}`);
    expect(process.exitCode).toBeUndefined();
    expect(await slots()).toContain("change scope reservations: 1");
  });
});
