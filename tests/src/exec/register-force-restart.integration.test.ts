import {
  chmodSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { prepareRegisterForceRestart } from "../../../src/exec/run/register-restart.js";
import { isRunLogPath } from "../../../src/shared/run-records.js";
import {
  EXECUTION_REL,
  execWorktreePath,
  git,
  rejectMergeCommit,
  runExec,
  useRegisterPipelineE2eHooks,
  withRepo,
} from "./register-pipeline-e2e-fixture.js";

useRegisterPipelineE2eHooks();

describe("register force restart run records", () => {
  it(
    "removes incomplete wait records before restarting and passes records-only validation",
    { timeout: 120_000 },
    async () => {
      await withRepo(async ({ root, worktreeBase }) => {
        const output: string[] = [];
        vi.spyOn(process.stdout, "write").mockImplementation((chunk) => {
          output.push(String(chunk));
          return true;
        });
        vi.spyOn(process.stderr, "write").mockImplementation((chunk) => {
          output.push(String(chunk));
          return true;
        });
        const allowMerge = rejectMergeCommit(root);
        const args = [
          "run",
          "--project",
          "test",
          "--register",
          "PJR-AB12",
          "--executor-by",
          "exec-1",
          "--reporter-by",
          "report-1",
          "--worktree",
          "--worktree-base",
          worktreeBase,
        ];
        await runExec(args);
        expect(process.exitCode, output.join("")).toBe(1);
        const worktree = execWorktreePath(root)!;
        expect(worktree).toBeTruthy();
        const itemRef = join(EXECUTION_REL, "runs/register/PJR-AB12");
        const oldRun = readdirSync(join(root, itemRef))[0];
        const oldRef = join(itemRef, oldRun);
        const state = JSON.parse(
          readFileSync(join(worktree, oldRef, "pipeline-state.json"), "utf8"),
        );
        expect(state.stages.reporter.status).toBe("succeeded");
        expect(state.stages.integrate.status).toBe("failed");
        // Emulate a wait commit written by versions predating PJR-14CE, which omitted evidence.
        expect(existsSync(join(root, oldRef, "evidence.json"))).toBe(true);
        rmSync(join(root, oldRef, "evidence.json"));
        git(root, "add", "-u", oldRef);
        git(root, "commit", "-m", "emulate legacy incomplete wait records");
        expect(existsSync(join(worktree, oldRef, "evidence.json"))).toBe(true);
        expect(existsSync(join(worktree, oldRef, "executor.log"))).toBe(true);
        const waitHead = git(root, "rev-parse", "HEAD");
        expect(git(root, "ls-tree", "-r", "--name-only", "HEAD", "--", oldRef)).toContain(
          "plan.md",
        );

        // Complete historical runs of this item must survive the restart.
        const historyRef = join(itemRef, "20000101T000000Z-00000000");
        mkdirSync(join(root, historyRef), { recursive: true });
        for (const name of ["plan.md", "result.md", "evidence.json"])
          writeFileSync(join(root, historyRef, name), "{}\n");
        git(root, "add", historyRef);
        git(root, "commit", "-m", "retain a complete historical run");
        const beforeDryRun = git(root, "rev-parse", "HEAD");
        await runExec([...args, "--force-restart", "--dry-run"]);
        expect(process.exitCode ?? 0).toBe(0);
        expect(git(root, "rev-parse", "HEAD")).toBe(beforeDryRun);
        expect(existsSync(join(worktree, oldRef, "evidence.json"))).toBe(true);

        allowMerge();
        output.length = 0;
        await runExec([...args, "--force-restart"]);
        expect(process.exitCode ?? 0, output.join("")).toBe(0);
        expect(output.join("")).toContain("--force-restart will discard worktree run records");
        expect(output.join("")).toContain(join(oldRef, "evidence.json").replaceAll("\\", "/"));
        // The logs are not lost: they are the only files left of the discarded run.
        expect(output.join("")).not.toContain(join(oldRef, "executor.log").replaceAll("\\", "/"));
        const kept = readdirSync(join(root, oldRef));
        expect(kept).toContain("executor.log");
        expect(kept.filter((name) => !isRunLogPath(join(oldRef, name)))).toEqual([]);
        expect(git(root, "ls-files", "--", oldRef)).toBe("");
        expect(execWorktreePath(root)).toBeNull();
        expect(readFileSync(join(root, historyRef, "evidence.json"), "utf8")).toBe("{}\n");
        expect(git(root, "log", "--format=%s")).toContain(
          "exec(register PJR-AB12): discard incomplete run records",
        );
        expect(git(root, "show", `${waitHead}:${oldRef}/plan.md`)).toContain("Edit Plan");
        await runExec(["validate", "--project", "test", "--records-only"]);
        expect(process.exitCode ?? 0, output.join("")).toBe(0);
      });
    },
  );

  it.each(["local edits", "commit hook failure"])(
    "preserves records when cleanup is blocked by %s",
    async (failure) => {
      await withRepo(async ({ root }) => {
        vi.spyOn(process.stderr, "write").mockImplementation(() => true);
        const runRef = join(EXECUTION_REL, "runs/register/PJR-AB12/20000101T000000Z-00000000");
        mkdirSync(join(root, runRef), { recursive: true });
        for (const name of ["plan.md", "result.md", "pipeline-state.json"])
          writeFileSync(join(root, runRef, name), "{}\n");
        git(root, "add", runRef);
        git(root, "commit", "-m", "incomplete wait records");
        const before = git(root, "rev-parse", "HEAD");
        if (failure === "local edits") {
          writeFileSync(join(root, runRef, "result.md"), "user edits\n");
        } else {
          const hook = join(root, ".git/hooks/pre-commit");
          writeFileSync(
            hook,
            "#!/bin/sh\necho 'intentional restart cleanup failure' >&2\nexit 1\n",
          );
          chmodSync(hook, 0o755);
        }
        await expect(
          prepareRegisterForceRestart({
            repoRoot: root,
            executionPath: join(root, EXECUTION_REL),
            taskId: "PJR-AB12",
          }),
        ).rejects.toThrow(
          failure === "local edits" ? "local changes" : "intentional restart cleanup failure",
        );
        expect(git(root, "rev-parse", "HEAD")).toBe(before);
        expect(readFileSync(join(root, runRef, "plan.md"), "utf8")).toBe("{}\n");
        expect(readFileSync(join(root, runRef, "result.md"), "utf8")).toBe(
          failure === "local edits" ? "user edits\n" : "{}\n",
        );
        expect(git(root, "diff", "--cached", "--name-only")).toBe("");
      });
    },
  );
});
