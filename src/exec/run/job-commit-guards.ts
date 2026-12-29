import { isJobCommandTask, recordJobRunStop, type JobTaskDefinition } from "../../job/job.js";
import {
  assertGitConfigUnchangedSinceRunStart,
  GitConfigChangedError,
} from "../agent-git-state.js";
import { commitScopeViolation, readyPromotionViolation } from "../protection-handoff.js";
import { isPlanOrResultRecord, isRunRecordPath } from "../run-records.js";
import { jobOutputOutOfScope, readyPromotedPaths, type JobOutputKind } from "../worktree-ops.js";
import { repoRelativePath } from "./mode-shared.js";

// worktree で流す job の親は、子の出力を自分で commit する。その commit の前に、worktree の
// commit の前と同じ確かめ（Git の設定の比べ直し・commit の範囲・`ready` への昇格）を行う。
// 親は result を持たないため、止めた理由は job の実行の記録と標準エラーに残す。

/** A guard stopped the commit of a worktree job run; the message is the stop reason. */
export class JobCommitGuardError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "JobCommitGuardError";
  }
}

function jobOutputKind(task: JobTaskDefinition): JobOutputKind {
  if (isJobCommandTask(task)) return "command";
  return task.mode === "review" ? "review" : "edit";
}

function stop(runPath: string, reason: string, line: string): never {
  process.stderr.write(`${line}\n`);
  recordJobRunStop(runPath, reason);
  throw new JobCommitGuardError(reason);
}

/**
 * Compare the Git config with what this process read before the job started, before the parent
 * runs the Git of a commit. Git is refused from here on, so the reason goes to the run record,
 * which needs no Git. Call it before the `git status` that selects what to commit.
 */
export function assertJobGitConfigUnchanged(worktreePath: string, runPath: string): void {
  try {
    assertGitConfigUnchangedSinceRunStart([{ root: worktreePath }], "commit");
  } catch (error) {
    if (error instanceof GitConfigChangedError) recordJobRunStop(runPath, error.message);
    throw error;
  }
}

/**
 * Stop before the commit of a job run's output on changes outside the commit scope. `task` is the
 * task of the job definition the runner read before the run started.
 */
export function assertJobOutputInScope(params: {
  worktreePath: string;
  executionPath: string;
  runPath: string;
  runId: string;
  task: JobTaskDefinition;
  paths: readonly string[];
}): void {
  const outOfScope = jobOutputOutOfScope({
    worktreePath: params.worktreePath,
    executionRel: repoRelativePath(params.worktreePath, params.executionPath),
    runId: params.runId,
    kind: jobOutputKind(params.task),
    declaredPaths: params.task.paths ?? [],
    targets: params.task.targets ?? [],
    paths: params.paths,
  });
  if (outOfScope.length === 0) return;
  const reason = commitScopeViolation(outOfScope);
  stop(params.runPath, reason, reason);
}

/**
 * Stop before a commit of a job run on a promotion to `ready` among `paths`. Plans and results of
 * runs are generated as `ready` and are not deliverables, and a generated view is rebuilt from its
 * source, so neither is judged.
 */
export function assertNoJobReadyPromotion(params: {
  worktreePath: string;
  runPath: string;
  paths: readonly string[];
}): void {
  const promoted = readyPromotedPaths(
    params.worktreePath,
    params.paths.filter(
      (path) =>
        !isRunRecordPath(path) &&
        !isPlanOrResultRecord(path) &&
        !path.split("/").includes("generated"),
    ),
  );
  if (promoted.length === 0) return;
  const reason = readyPromotionViolation(promoted);
  stop(params.runPath, reason, `blocked: ${reason}`);
}
