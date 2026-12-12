// PJR-6W0G: routine の同期を使い始める前に統合ブランチへ commit した routine の記録で、
// branch-merge と branch-guard --range が止まらないことを、手元の bare リポジトリで確かめる。
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { Command } from "commander";
import { afterEach, describe, expect, it, vi } from "vitest";
import { registerRegisterCommands } from "../../../src/register/register.js";
import { gitEnvironment } from "../../../src/shared/git.js";

const PROJECT = "sample";
const DEVELOP = "project/sample/develop";
const ROUTINE = "project/sample/sync/routine-reports";
const REGISTER = "docs/sample/controls/project-register";
const REPORT = "docs/sample/execution/reports/watch-scan/watch-scan-20261211T150000Z.md";
const LATER = "docs/sample/execution/reports/watch-scan/watch-scan-20261211T160000Z.md";

function git(cwd: string, ...args: string[]): string {
  const result = spawnSync("git", args, { cwd, encoding: "utf8", env: gitEnvironment() });
  if (result.status !== 0) throw new Error(`${args.join(" ")}: ${result.stdout}\n${result.stderr}`);
  return result.stdout.trimEnd();
}

function write(path: string, value: string): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, value, "utf8");
}

describe("routine records committed before the routine sync migration (PJR-6W0G)", () => {
  const originalCwd = process.cwd();
  let parent: string;
  let repo: string;
  let peer: string;
  let stderr: string[];
  let stdout: string[];

  function fixture(): void {
    parent = mkdtempSync(join(tmpdir(), "specdojo-routine-migration-"));
    repo = join(parent, "repo");
    peer = join(parent, "peer");
    const remote = join(parent, "remote.git");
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
    write(join(repo, `${REGISTER}/pjr-0001-base.md`), "base\n");
    write(join(repo, "product.txt"), "base\n");
    git(repo, "add", ".");
    git(repo, "commit", "-m", "test: initial repository");
    git(repo, "remote", "add", "origin", remote);
    git(repo, "push", "origin", DEVELOP);
    for (const kind of ["register", "exec-events", "routine-reports"]) {
      git(repo, "push", "origin", `${DEVELOP}:refs/heads/project/sample/sync/${kind}`);
    }
    git(repo, "fetch", "origin");
    git(parent, "clone", "--branch", ROUTINE, remote, peer);
    process.chdir(repo);
    stdout = [];
    stderr = [];
    vi.spyOn(process.stdout, "write").mockImplementation((chunk) => {
      stdout.push(String(chunk));
      return true;
    });
    vi.spyOn(process.stderr, "write").mockImplementation((chunk) => {
      stderr.push(String(chunk));
      return true;
    });
  }

  /** A record the routine publishes to the routine branch. */
  function routineCommit(path: string, value: string): void {
    write(join(peer, path), value);
    git(peer, "add", "--", path);
    git(peer, "commit", "-m", `chore(routine): ${path}`);
    git(peer, "push", "origin", `HEAD:refs/heads/${ROUTINE}`);
  }

  function developCommit(path: string, value: string): string {
    write(join(repo, path), value);
    git(repo, "add", "--", path);
    git(repo, "commit", "-m", `chore: ${path}`);
    return git(repo, "rev-parse", "HEAD");
  }

  async function register(...args: string[]): Promise<void> {
    const program = new Command().exitOverride();
    registerRegisterCommands(program);
    await program.parseAsync(["register", ...args, "--project", PROJECT], { from: "user" });
  }

  afterEach(() => {
    process.chdir(originalCwd);
    if (parent) rmSync(parent, { recursive: true, force: true });
    process.exitCode = undefined;
    vi.restoreAllMocks();
  });

  it("merges with the routine version, passes the guard, and still reports later direct edits", async () => {
    fixture();
    const base = git(repo, "rev-parse", "HEAD");
    developCommit(REPORT, "hand version before the routine branch\n");
    // The routine branch receives its first record; a record is still committed by hand after it.
    routineCommit(REPORT, "routine version\n");
    routineCommit(LATER, "routine later\n");
    const lateHand = developCommit(LATER, "hand version after the first routine record\n");
    git(repo, "fetch", "origin");

    // Before any intake, the hand commits are outside the guard's routine scope.
    await register("branch-guard", "--range", `${base}..HEAD`);
    expect(process.exitCode, stderr.join("")).toBeUndefined();

    await register("branch-merge");

    expect(process.exitCode, stderr.join("")).toBeUndefined();
    const output = stdout.join("");
    expect(output).toContain(`Merged register branch. [${ROUTINE}]`);
    expect(output).toContain(`Resolved conflicts with the ${ROUTINE} version`);
    expect(output).toContain(REPORT);
    expect(output).toContain(LATER);
    expect(git(repo, "log", "-1", "--format=%P").split(" ")).toHaveLength(2);
    expect(git(repo, "show", `HEAD:${REPORT}`)).toBe("routine version");
    expect(git(repo, "show", `HEAD:${LATER}`)).toBe("routine later");
    expect(git(repo, "status", "--porcelain")).toBe("");
    expect(existsSync(join(repo, ".git/MERGE_HEAD"))).toBe(false);

    await register("branch-guard", "--range", `${base}..HEAD`);
    expect(process.exitCode, stderr.join("")).toBeUndefined();
    expect(stdout.join("")).toContain("No direct register file changes found.");

    // After the intake, a direct edit of a routine record is a violation again; the hand commits
    // from before the intake are not.
    const direct = developCommit(REPORT, "direct edit after the intake\n");
    await register("branch-guard", "--range", `${base}..HEAD`);
    expect(process.exitCode).toBe(1);
    const report = stderr.join("");
    expect(report).toContain(`${direct.slice(0, 12)}: ${REPORT}`);
    expect(report).not.toContain(lateHand.slice(0, 12));
  });

  it("still stops on a register conflict", async () => {
    fixture();
    developCommit(`${REGISTER}/pjr-0001-base.md`, "edited on develop\n");
    const head = git(repo, "rev-parse", "HEAD");
    const registerPeer = join(parent, "register-peer");
    git(
      parent,
      "clone",
      "--branch",
      "project/sample/sync/register",
      join(parent, "remote.git"),
      registerPeer,
    );
    write(join(registerPeer, `${REGISTER}/pjr-0001-base.md`), "edited on register\n");
    git(registerPeer, "commit", "-am", "docs(register): edit");
    git(registerPeer, "push", "origin", "HEAD:refs/heads/project/sample/sync/register");

    await register("branch-merge");

    expect(process.exitCode).toBe(1);
    expect(stderr.join("")).toContain("failed and was aborted");
    expect(git(repo, "rev-parse", "HEAD")).toBe(head);
    expect(git(repo, "status", "--porcelain")).toBe("");
  });
  it("preserves already integrated lease, watch and job records without blocking intake or range guards", async () => {
    fixture();
    const base = git(repo, "rev-parse", "HEAD");
    for (const path of [
      "routines/leases/rtn-old/old.json",
      "watch/events/old.json",
      "runs/job/job-old/old/job-run.json",
    ]) {
      developCommit(`docs/sample/execution/${path}`, "legacy record\n");
    }
    routineCommit(REPORT, "daily report\n");
    await register("branch-merge");
    expect(process.exitCode, stderr.join("")).toBeUndefined();
    await register("branch-guard", "--range", `${base}..HEAD`);
    expect(process.exitCode, stderr.join("")).toBeUndefined();
    expect(git(repo, "show", "HEAD:docs/sample/execution/routines/leases/rtn-old/old.json")).toBe(
      "legacy record",
    );
  });
});
