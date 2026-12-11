import { spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { Command } from "commander";
import { afterEach, describe, expect, it, vi } from "vitest";
import { registerRegisterCommands } from "../../../src/register/register.js";
import { gitEnvironment } from "../../../src/shared/git.js";
import { mergeRegisterBranch } from "../../../src/shared/register-merge.js";
import {
  inRegisterBranchSync,
  resolveSyncBranchTarget,
} from "../../../src/shared/register-branch.js";

const PROJECT = "sample";
const DEVELOP = "project/sample/develop";
const REGISTER_BRANCH = "project/sample/sync/register";
const EVENTS_BRANCH = "project/sample/sync/exec-events";
const REGISTER = "docs/sample/controls/project-register";
const EVENTS = "docs/sample/execution/exec/events";
const tsxLoader = createRequire(import.meta.url).resolve("tsx");
const eventsModule = new URL("../../../src/exec/events.ts", import.meta.url).href;
const registerBranchModule = new URL("../../../src/shared/register-branch.ts", import.meta.url)
  .href;

function git(cwd: string, ...args: string[]): string {
  const result = spawnSync("git", args, { cwd, encoding: "utf8", env: gitEnvironment() });
  if (result.status !== 0) throw new Error(`${args.join(" ")}: ${result.stdout}\n${result.stderr}`);
  return result.stdout.trimEnd();
}

function write(path: string, value: string): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, value);
}

async function register(...args: string[]): Promise<void> {
  const program = new Command().exitOverride();
  registerRegisterCommands(program);
  await program.parseAsync(["register", ...args], { from: "user" });
}

// A fresh slot is live until it goes stale, so it stands in for another process's holder.
function holdSlot(pool: string): void {
  write(
    join(pool, "slot-1", "owner.json"),
    JSON.stringify({ actor: "holder", pid: 2_147_483_646, token: "t" }),
  );
}

describe("sync branch locks and batched register writes", () => {
  const originalCwd = process.cwd();
  const sourceRoot = resolve(originalCwd);
  let parent: string;
  let repo: string;
  let remote: string;

  function fixture(): void {
    parent = mkdtempSync(join(tmpdir(), "specdojo-sync-lock-batch-"));
    repo = join(parent, "repo");
    remote = join(parent, "remote.git");
    mkdirSync(repo);
    git(parent, "init", "--bare", remote);
    git(repo, "init", "-b", DEVELOP);
    write(
      join(repo, ".specdojo/specdojo.config.json"),
      JSON.stringify({
        version: 1,
        current_project: PROJECT,
        projects: {
          [PROJECT]: {
            base_path: "docs/sample",
            project_register_path: "controls/project-register",
            schedule_path: "schedule",
            execution_path: "execution",
            sync: { enabled: true },
          },
        },
      }),
    );
    cpSync(
      join(sourceRoot, "docs/ja/specdojo/templates"),
      join(repo, "docs/ja/specdojo/templates"),
      { recursive: true },
    );
    write(join(repo, ".gitignore"), "**/generated/\n**/exec/.locks/\nnode_modules/\n");
    git(repo, "add", ".");
    git(repo, "commit", "-m", "test: initial repository");
    git(repo, "remote", "add", "origin", remote);
    git(repo, "branch", REGISTER_BRANCH);
    git(repo, "branch", EVENTS_BRANCH);
    git(repo, "push", "origin", DEVELOP, REGISTER_BRANCH, EVENTS_BRANCH);
    process.chdir(repo);
    vi.spyOn(process.stdout, "write").mockReturnValue(true);
  }

  afterEach(() => {
    process.chdir(originalCwd);
    if (parent) rmSync(parent, { recursive: true, force: true });
    process.exitCode = undefined;
    vi.restoreAllMocks();
  });

  function branchPool(kind: "register" | "exec-events", branch: string): string {
    const commonDir = resolve(repo, git(repo, "rev-parse", "--git-common-dir"));
    const key = createHash("sha256").update(branch).digest("hex").slice(0, 16);
    return join(commonDir, "specdojo", "sync", kind, key, "lock");
  }

  function ticket(id: string): string {
    return `${REGISTER}/${id.toLowerCase()}-item-${id.slice(-4).toLowerCase()}.md`;
  }

  async function add(id: string): Promise<void> {
    const topic = `item-${id.slice(-4).toLowerCase()}`;
    await register(
      "add",
      "--project",
      PROJECT,
      "--id",
      id,
      "--type",
      "todo",
      "--title",
      topic,
      "--topic",
      topic,
      "--registered",
      "2026-11-23T00:00:00Z",
      "--commit",
    );
  }

  function syncWorktree(): string {
    let path: string | undefined;
    for (const line of git(repo, "worktree", "list", "--porcelain").split("\n")) {
      if (line.startsWith("worktree ")) path = line.slice(9);
      if (line === `branch refs/heads/${REGISTER_BRANCH}`) return path!;
    }
    throw new Error(`No worktree for ${REGISTER_BRANCH}`);
  }

  it("records to the register branch while another process is inside an exec-events branch operation", async () => {
    fixture();
    const marker = join(parent, "inside-events-operation");
    // The child holds the exec-events branch for 15 s, as an event write of a run's integration does.
    const holder = spawn(
      process.execPath,
      [
        "--import",
        tsxLoader,
        "--input-type=module",
        "--eval",
        `import { writeFileSync } from "node:fs";
import { inRegisterBranchSync, resolveSyncBranchTarget } from ${JSON.stringify(registerBranchModule)};
inRegisterBranchSync(resolveSyncBranchTarget(${JSON.stringify(PROJECT)}, "exec-events"), () => {
  writeFileSync(${JSON.stringify(marker)}, "");
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 15000);
});`,
      ],
      { cwd: repo, env: gitEnvironment(), stdio: "ignore" },
    );
    const holderExit = new Promise((resolveExit) => holder.once("exit", resolveExit));
    try {
      while (!existsSync(marker)) await new Promise((wait) => setTimeout(wait, 50));

      await add("PJR-AB12");

      // Before PJR-8AT2 every sync branch shared one lock, so this add waited for the child.
      expect(holder.exitCode).toBeNull();
      expect(process.exitCode).toBeUndefined();
      expect(git(remote, "show", `${REGISTER_BRANCH}:${ticket("PJR-AB12")}`)).toContain("PJR-AB12");
    } finally {
      holder.kill();
      await holderExit;
    }
  });

  it("records to the register branch while a run holds the root worktree's lifecycle lock", async () => {
    fixture();
    holdSlot(join(repo, "docs/sample/execution/exec/.locks/exec-lifecycle"));

    await add("PJR-AB12");

    expect(process.exitCode).toBeUndefined();
    expect(git(remote, "show", `${REGISTER_BRANCH}:${ticket("PJR-AB12")}`)).toContain("PJR-AB12");
  });

  it("still serializes writers of the same branch through its own lock", () => {
    fixture();
    holdSlot(branchPool("register", REGISTER_BRANCH));
    const target = resolveSyncBranchTarget(PROJECT, "register")!;
    const operation = vi.fn();

    expect(() => inRegisterBranchSync(target, operation, { timeoutMs: 300, pollMs: 50 })).toThrow(
      /Register branch project\/sample\/sync\/register is still busy/,
    );
    expect(operation).not.toHaveBeenCalled();
  });

  it("keeps register writes and concurrent exec-events writes intact and merges both into develop", async () => {
    fixture();
    await add("PJR-AB12");
    // Another process writes three events while this one records two register items.
    const writer = spawn(
      process.execPath,
      [
        "--import",
        tsxLoader,
        "--input-type=module",
        "--eval",
        `import { writeEventFile } from ${JSON.stringify(eventsModule)};
for (const [index, type] of ["claim", "note", "complete"].entries()) {
  writeEventFile(${JSON.stringify(join(repo, "docs/sample/schedule"))}, {
    v: 1, ts: "2026-11-23T00:0" + index + ":00Z", type, task_id: "T-001", by: "agent-1", msg: type,
  });
}`,
      ],
      { cwd: repo, env: gitEnvironment(), stdio: ["ignore", "ignore", "pipe"] },
    );
    let writerError = "";
    writer.stderr.on("data", (chunk) => (writerError += String(chunk)));
    const writerExit = new Promise<number | null>((resolveExit) =>
      writer.once("exit", (code) => resolveExit(code)),
    );

    await add("PJR-CD34");
    await add("PJR-EF56");

    expect(await writerExit, writerError).toBe(0);
    expect(process.exitCode).toBeUndefined();
    const registerFiles = git(remote, "ls-tree", "-r", "--name-only", REGISTER_BRANCH, REGISTER);
    for (const id of ["PJR-AB12", "PJR-CD34", "PJR-EF56"]) {
      expect(registerFiles).toContain(ticket(id));
    }
    const eventFiles = git(remote, "ls-tree", "-r", "--name-only", EVENTS_BRANCH, EVENTS);
    expect(eventFiles.split("\n").filter(Boolean)).toHaveLength(3);

    const outcome = mergeRegisterBranch(PROJECT);

    expect(outcome.status === "checked" && outcome.branches.map((entry) => entry.status)).toEqual([
      "merged",
      "merged",
      // PJR-XZZM: the routine branch is created by the first routine run.
      "absent",
    ]);
    expect(readFileSync(join(repo, ticket("PJR-EF56")), "utf8")).toContain("PJR-EF56");
    expect(git(repo, "ls-files", EVENTS).split("\n").filter(Boolean)).toHaveLength(3);
  });

  it("closes several items in one commit and one push", async () => {
    fixture();
    const workTable = join(parent, "work-table.md");
    write(
      workTable,
      "| No | 作業 | 担当 | 状態 | メモ |\n| --- | --- | --- | --- | --- |\n| 1 | 実装 | DEV | done | 完了 |\n",
    );
    for (const id of ["PJR-AB12", "PJR-CD34"]) {
      await add(id);
      await register(
        "update",
        "--project",
        PROJECT,
        "--id",
        id,
        "--section",
        "作業内容",
        "--section-file",
        workTable,
        "--commit",
      );
    }
    const before = git(remote, "rev-parse", REGISTER_BRANCH);

    await register(
      "close",
      "--project",
      PROJECT,
      "--id",
      "PJR-AB12",
      "--id",
      "PJR-CD34",
      "--conclusion",
      "batched",
      "--commit",
    );

    expect(process.exitCode).toBeUndefined();
    expect(git(remote, "rev-list", "--count", `${before}..${REGISTER_BRANCH}`)).toBe("1");
    expect(git(remote, "log", "-1", "--format=%s", REGISTER_BRANCH)).toBe(
      "docs(register): close PJR-AB12, PJR-CD34",
    );
    const changed = git(remote, "diff", "--name-only", before, REGISTER_BRANCH).split("\n");
    expect(changed).toEqual(
      expect.arrayContaining([
        ticket("PJR-AB12"),
        ticket("PJR-CD34"),
        `${REGISTER}/events/pjr-ab12.yaml`,
        `${REGISTER}/events/pjr-cd34.yaml`,
      ]),
    );
    for (const id of ["PJR-AB12", "PJR-CD34"]) {
      expect(git(remote, "show", `${REGISTER_BRANCH}:${ticket(id)}`)).toContain(
        "item_status: done",
      );
    }
    // The views are rebuilt once for the batch and reflect both items.
    const index = readFileSync(join(syncWorktree(), REGISTER, "generated/pjr-index.md"), "utf8");
    for (const id of ["PJR-AB12", "PJR-CD34"]) {
      expect(index.split("\n").find((line) => line.includes(id))).toContain("done");
    }
  });

  it("writes none of the items when one item of the batch fails", async () => {
    fixture();
    await add("PJR-AB12");
    await add("PJR-CD34");
    await register("reject", "--project", PROJECT, "--id", "PJR-CD34", "--commit");
    const before = git(remote, "rev-parse", REGISTER_BRANCH);
    const stderr: string[] = [];
    vi.spyOn(process.stderr, "write").mockImplementation((chunk) => {
      stderr.push(String(chunk));
      return true;
    });

    // PJR-AB12 is written first; PJR-CD34 is already rejected and fails the active-item guard.
    await register("reject", "--project", PROJECT, "--id", "PJR-AB12,PJR-CD34", "--commit");

    expect(process.exitCode).toBe(1);
    expect(stderr.join("")).toContain("Register reject wrote none of the 2 items");
    expect(git(remote, "rev-parse", REGISTER_BRANCH)).toBe(before);
    const worktree = syncWorktree();
    expect(git(worktree, "status", "--porcelain", "--untracked-files=all")).toBe("");
    expect(readFileSync(join(worktree, ticket("PJR-AB12")), "utf8")).not.toContain(
      "item_status: rejected",
    );
    expect(git(worktree, "rev-parse", "HEAD")).toBe(before);
  });
});
