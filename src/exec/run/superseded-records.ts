import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { isSamePlace } from "../../shared/comparable-path.js";
import { gitOutput, gitResult, repoRelative, worktreeStatusPaths } from "../../shared/git.js";
import { planConventionsFiles } from "../../shared/plan-conventions.js";
import {
  readPipelineState,
  updatePipelineStage,
  writePipelineState,
  type PipelineStageRole,
  type PipelineState,
} from "../pipeline-state.js";
import { runItemDirectory } from "../run-records.js";

// PJR-1V39: scaffoldResult は同じ項目の未完了の result を superseded に書き換え、その result の
// パスだけを返す。親が途中で止まった run の plan と pipeline-state は統合先に未 commit で残るため、
// result だけを commit すると `exec validate` の必須の記録が欠ける。ここで記録一式をそろえる。

const STAGE_ORDER: readonly PipelineStageRole[] = ["prepare", "executor", "reporter", "integrate"];

// commit する記録。再開の前の試行の退避は必須の記録ではないため含めない。
const RECORD_NAMES = new Set(["plan.md", "result.md", "pipeline-state.json", "evidence.json"]);

function isTrackedAtHead(repoRoot: string, path: string): boolean {
  return (
    gitResult(repoRoot, ["cat-file", "-e", `HEAD:${repoRelative(repoRoot, path)}`]).status === 0
  );
}

/**
 * Close the state of a run whose parent stopped. No process will advance it again, so `running`
 * stages become `failed`; when the parent stopped between stages, the first stage that had not
 * succeeded does. `exec validate` accepts a run without evidence only in this stopped form.
 */
export function closeInterruptedPipelineState(state: PipelineState, at: string): PipelineState {
  const fail = (current: PipelineState, role: PipelineStageRole): PipelineState =>
    updatePipelineStage(current, role, { status: "failed", completed_at: at }, at);
  let closed = state;
  for (const role of STAGE_ORDER) {
    if (closed.stages[role]?.status === "running") closed = fail(closed, role);
  }
  const isStopped = Object.values(closed.stages).some(
    (stage) => stage.status === "failed" || stage.status === "blocked",
  );
  if (isStopped) return closed;
  const next = STAGE_ORDER.find((role) =>
    role === "prepare"
      ? closed.stages.prepare !== undefined && closed.stages.prepare.status !== "succeeded"
      : closed.stages[role]?.status !== "succeeded",
  );
  return next ? fail(closed, next) : closed;
}

/**
 * Before the old worktree is discarded, bring the newest pipeline state of a never-committed run
 * (and its plan when the integration target lost it) to the integration target. The parent updates
 * the state only in the worktree once the run is prepared. Runs with any committed record are left
 * alone: the wait commit already recorded them.
 */
export function keepInterruptedRunRecords(input: {
  repoRoot: string;
  executionPath: string;
  taskId: string;
  worktreePath: string;
}): void {
  const { repoRoot, executionPath, taskId, worktreePath } = input;
  if (isSamePlace(repoRoot, worktreePath)) return;
  const itemDirectory = runItemDirectory(executionPath, "register", taskId);
  if (!existsSync(itemDirectory)) return;
  const itemRef = repoRelative(repoRoot, itemDirectory);
  const tracked = gitOutput(repoRoot, ["ls-tree", "-r", "--name-only", "-z", "HEAD", "--", itemRef])
    .split("\0")
    .filter(Boolean);
  for (const entry of readdirSync(itemDirectory, { withFileTypes: true })) {
    const runRef = `${itemRef}/${entry.name}`;
    if (!entry.isDirectory() || tracked.some((path) => path.startsWith(`${runRef}/`))) continue;
    if (!existsSync(join(repoRoot, runRef, "result.md"))) continue;
    for (const name of ["pipeline-state.json", "plan.md"]) {
      const source = join(worktreePath, runRef, name);
      const target = join(repoRoot, runRef, name);
      if (!existsSync(source) || (name === "plan.md" && existsSync(target))) continue;
      mkdirSync(dirname(target), { recursive: true });
      copyFileSync(source, target);
    }
  }
}

function warnIncomplete(repoRoot: string, resultPath: string, missing: string): void {
  process.stderr.write(
    `Warning: ${missing} is missing for the superseded run ` +
      `${repoRelative(repoRoot, dirname(resultPath))}; ` +
      `its records are left out of the commit and the run continues.\n`,
  );
}

/**
 * Absolute paths to commit for the results that `scaffoldResult` superseded: each result with the
 * uncommitted plan, conventions snapshot, pipeline state and evidence of the same run. Records that
 * are already committed and unchanged are not listed, so runs recorded by a wait commit keep their
 * previous commit scope. A run that cannot be recorded with its plan is reported and left out,
 * unless its result is already committed.
 *
 * `wholeDirectory` also lists the other files of the run directory (such as earlier attempts), for
 * callers whose own commit records the whole directory (post-review). New logs are never listed.
 */
export function supersededRunRecordPaths(
  repoRoot: string,
  supersededResults: readonly string[],
  at: string = new Date().toISOString(),
  options: { wholeDirectory?: boolean } = {},
): string[] {
  const selected: string[] = [];
  for (const resultPath of supersededResults) {
    const directory = dirname(resultPath);
    const planPath = join(directory, "plan.md");
    const hasLocalPlan = existsSync(planPath);
    let conventions: string[] = [];
    let missing: string | undefined;
    if (hasLocalPlan) {
      try {
        conventions = planConventionsFiles(readFileSync(planPath, "utf8"), directory);
      } catch (error) {
        missing = `a usable conventions snapshot (${error instanceof Error ? error.message : String(error)})`;
      }
    } else if (!isTrackedAtHead(repoRoot, planPath)) {
      missing = "plan.md";
    }
    if (missing) {
      warnIncomplete(repoRoot, resultPath, missing);
      if (isTrackedAtHead(repoRoot, resultPath)) selected.push(resultPath);
      continue;
    }

    const uncommitted = worktreeStatusPaths(
      repoRoot,
      [directory, ...conventions].map((path) => repoRelative(repoRoot, path)),
    )
      .map((path) => resolve(repoRoot, path))
      // A locally deleted record must not turn into a committed deletion.
      .filter((path) => existsSync(path))
      .filter(
        (path) =>
          options.wholeDirectory ||
          dirname(path) !== resolve(directory) ||
          RECORD_NAMES.has(basename(path)),
      );
    const statePath = uncommitted.find((path) => basename(path) === "pipeline-state.json");
    let unusableState: string | undefined;
    if (statePath) {
      try {
        const state = readPipelineState(statePath);
        const closed = closeInterruptedPipelineState(state, at);
        if (closed !== state) writePipelineState(statePath, closed);
      } catch (error) {
        unusableState = statePath;
        process.stderr.write(
          `Warning: pipeline state of the superseded run is unreadable and left uncommitted: ` +
            `${error instanceof Error ? error.message : String(error)}\n`,
        );
      }
    }
    selected.push(resultPath, ...uncommitted.filter((path) => path !== unusableState));
  }
  return [...new Set(selected)];
}
