import { spawnSync } from "node:child_process";
import { existsSync, lstatSync, readdirSync, readFileSync } from "node:fs";
import { basename, dirname, join, relative, resolve, sep } from "node:path";
import { JOB_RUN_STATE_FILE } from "../job/run-state.js";
import { readSpecdojoNamespace } from "../shared/frontmatter-namespace.js";
import { gitEnvironment } from "../shared/git-environment.js";
import { refusedGitReason } from "../shared/git-pointer.js";
import {
  isLogOnlyRunDirectory,
  runRecordLocation,
  runRecordsDirectory,
} from "../shared/run-records.js";
import { isPlannedRun } from "./planned-run.js";
import { auditRecordPathBudget, RUN_RECORD_PATH_BUDGET } from "./record-path-budget.js";

export type RecordLayoutIssue = {
  path: string;
  reason:
    | "misplaced"
    | "missing"
    | "lock-not-ignored"
    | "git-check-failed"
    | "path-too-long"
    | "invalid-event"
    | "event-filename";
  message: string;
};

function isRegularFile(path: string): boolean {
  return existsSync(path) && lstatSync(path).isFile();
}

/**
 * A run that stopped in a stage and was never integrated (PJR-FWBW): its pipeline state ends in
 * `blocked` or `failed` with no stage still `running`. Unreadable or malformed state is not one.
 */
function isStoppedRunState(statePath: string): boolean {
  let parsed: unknown;
  try {
    parsed = JSON.parse(readFileSync(statePath, "utf8"));
  } catch {
    return false;
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return false;
  const stages: unknown = (parsed as Record<string, unknown>).stages;
  if (typeof stages !== "object" || stages === null || Array.isArray(stages)) return false;
  const statuses = Object.values(stages).map((stage: unknown) =>
    typeof stage === "object" && stage !== null && !Array.isArray(stage)
      ? (stage as Record<string, unknown>).status
      : undefined,
  );
  if (statuses.length === 0 || statuses.some((status) => typeof status !== "string")) return false;
  return (
    statuses.some((status) => status === "blocked" || status === "failed") &&
    !statuses.includes("running")
  );
}

/**
 * Required records missing from one run directory, as absolute paths. A path that is not an
 * exact runs/<origin>/<item ID>/<run ID>/ directory has no requirement. `isFile` lets callers
 * judge a state that is not the working tree, such as the files a commit will contain.
 * `acceptStoppedRuns` reads `pipeline-state.json` from the file system, so only callers whose
 * files are real (the working tree or a materialized commit tree) may enable it.
 */
export function missingRunRecords(
  executionPath: string,
  directory: string,
  options: {
    isFile?: (path: string) => boolean;
    itemHasPair?: Map<string, boolean>;
    acceptStoppedRuns?: boolean;
  } = {},
): string[] {
  const isFile = options.isFile ?? isRegularFile;
  const itemHasPair = options.itemHasPair ?? new Map<string, boolean>();
  const paths = runRecordLocation(executionPath, directory);
  if (!paths) return [];
  const exists = (path: string) => isFile(path) || existsSync(path);
  // Logs stay on this machine when the run was never integrated or its records left the tree.
  if (isLogOnlyRunDirectory(directory)) return [];
  // `exec plan` alone creates no result or evidence until a run starts (PJR-V67A).
  if (isFile(paths.plan) && isPlannedRun(paths.plan)) return [];
  // Before evidence existed, a plan/result pair was a complete run.
  if (isFile(paths.plan) && isFile(paths.result) && !exists(paths.state) && !exists(paths.evidence))
    return [];
  // Migration consolidated shared plan/result pairs into another run of the same item.
  if (
    !exists(paths.plan) &&
    !exists(paths.result) &&
    isFile(paths.state) &&
    isFile(paths.evidence) &&
    hasSiblingPair(executionPath, directory, isFile, itemHasPair)
  )
    return [];
  // A Job run older than PJR-NKM7 kept each trial in its own run directory, so its migrated
  // directory holds only the Job state that points at those trials.
  if (
    !exists(paths.plan) &&
    !exists(paths.result) &&
    !exists(paths.state) &&
    !exists(paths.evidence) &&
    referencesTrialElsewhere(executionPath, directory, isFile)
  )
    return [];
  // A run that stopped before integration has no evidence by design (PJR-FWBW).
  if (
    options.acceptStoppedRuns &&
    isFile(paths.plan) &&
    isFile(paths.result) &&
    isFile(paths.state) &&
    !exists(paths.evidence) &&
    isStoppedRunState(paths.state)
  )
    return [];
  // Human work is explicitly result-only; absent or malformed metadata gets no exemption.
  const human =
    isRegularFile(paths.result) &&
    readSpecdojoNamespace(readFileSync(paths.result, "utf8")).execution === "human";
  return (human ? [paths.result] : [paths.plan, paths.result, paths.evidence]).filter(
    (path) => !isFile(path),
  );
}

/**
 * Whether `directory` is a Job run whose `job-run.json` names a plan or result that exists in
 * another run directory of the same Job (PJR-NKM7). Malformed state is not one.
 */
function referencesTrialElsewhere(
  executionPath: string,
  directory: string,
  isFile: (path: string) => boolean,
): boolean {
  const runs = resolve(runRecordsDirectory(executionPath));
  if (relative(runs, directory).split(/[\\/]/)[0] !== "job") return false;
  const statePath = join(directory, JOB_RUN_STATE_FILE);
  if (!isRegularFile(statePath)) return false;
  let parsed: unknown;
  try {
    parsed = JSON.parse(readFileSync(statePath, "utf8"));
  } catch {
    return false;
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return false;
  const state = parsed as Record<string, unknown>;
  const attempts = Array.isArray(state.attempts) ? (state.attempts as unknown[]) : [];
  const refs = [
    state.plan_ref,
    state.result_ref,
    ...attempts.map((attempt) =>
      typeof attempt === "object" && attempt !== null && !Array.isArray(attempt)
        ? (attempt as Record<string, unknown>).result_ref
        : undefined,
    ),
  ].filter((ref): ref is string => typeof ref === "string" && ref.length > 0);
  const item = resolve(dirname(directory));
  return refs.some((ref) => {
    const target = resolve(executionPath, ref);
    const trial = dirname(target);
    return (
      dirname(trial) === item &&
      trial !== resolve(directory) &&
      runRecordLocation(executionPath, trial) !== undefined &&
      isFile(target)
    );
  });
}

function hasSiblingPair(
  executionPath: string,
  directory: string,
  isFile: (path: string) => boolean,
  itemHasPair: Map<string, boolean>,
): boolean {
  const item = dirname(directory);
  const cached = itemHasPair.get(item);
  if (cached !== undefined) return cached;
  const found = readdirSync(item, { withFileTypes: true }).some((entry) => {
    if (!entry.isDirectory() || entry.name === basename(directory)) return false;
    const paths = runRecordLocation(executionPath, join(item, entry.name));
    return paths !== undefined && isFile(paths.plan) && isFile(paths.result);
  });
  itemHasPair.set(item, found);
  return found;
}

/** Read-only layout audit. Logs, evidence and checkpoint contents are never read; pipeline state is read only to recognize stopped runs, and a lone plan only to recognize a run that has not started. */
export function validateRunRecordLayout(options: {
  executionPath: string;
  repoRoot: string;
  routinesPath?: string;
  // "tracked": every file is known to be tracked (a materialized commit tree), so every lock is an error.
  lockPolicy?: "git-check-ignore" | "tracked";
}): RecordLayoutIssue[] {
  const { executionPath, repoRoot, routinesPath } = options;
  const issues: RecordLayoutIssue[] = [];
  for (const path of auditRecordPathBudget(repoRoot, executionPath).over) {
    issues.push({
      path,
      reason: "path-too-long",
      message: `record path is ${path.length} characters; maximum is ${RUN_RECORD_PATH_BUDGET} relative to the repository root (99 reserved for Windows clone/worktree placement)`,
    });
  }
  const locks = new Set<string>();
  const report = (path: string, reason: RecordLayoutIssue["reason"], message: string) => {
    issues.push({ path: relative(repoRoot, path).replaceAll("\\", "/"), reason, message });
  };
  const entries = (directory: string) =>
    readdirSync(directory, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));

  function collectLocks(path: string): boolean {
    if (lstatSync(path).isDirectory()) {
      // Empty directory trees cannot contain runtime locks and Git cannot track them.
      const children = entries(path).map((entry) => collectLocks(join(path, entry.name)));
      if (!children.some(Boolean)) return false;
    }
    locks.add(resolve(path));
    return true;
  }

  const itemHasPair = new Map<string, boolean>();
  function checkRun(directory: string): void {
    for (const path of missingRunRecords(executionPath, directory, {
      itemHasPair,
      acceptStoppedRuns: true,
    }))
      report(path, "missing", "required run record is missing or not a regular file");
  }

  const runs = resolve(runRecordsDirectory(executionPath));
  // These have independent formats and lifecycles (PJR-VH8D / PJR-9BY9 / PJR-PZBP / PJR-32PN).
  const separateTrees = new Set([
    "grade/results",
    "grade/generated",
    "jobs/runs",
    "jobs/seeds",
    "exec/events",
    "exec/trials",
    "exec/stops",
    "exec/plans",
    "exec/results",
    "exec/evidence",
    "conventions",
    "generated",
    "routines/failures",
  ]);
  function walk(directory: string): void {
    checkRun(directory);
    for (const entry of entries(directory)) {
      const path = join(directory, entry.name);
      const rel = relative(executionPath, path).replaceAll("\\", "/");
      if (entry.name === ".locks" || entry.name.endsWith(".lock")) {
        collectLocks(path);
        continue;
      }
      if (separateTrees.has(rel)) continue;
      const inRuns = resolve(path).startsWith(`${runs}${sep}`);
      if (entry.isDirectory()) {
        // Validate empty run directories too; reject unknown origins and extra nesting.
        const depth = relative(runs, path).split(/[\\/]/).length;
        if (inRuns && depth >= 3 && !runRecordLocation(executionPath, path)) {
          report(path, "misplaced", "expected runs/<origin>/<item ID>/<run ID>/");
        }
        walk(path);
      } else if (
        inRuns
          ? !entry.isFile() || !runRecordLocation(executionPath, directory)
          : /^(?:plan\.md|result\.md|evidence(?:\.attempt-\d+)?\.json|pipeline-state(?:\.attempt-\d+)?\.json)$/.test(
              basename(path),
            ) || /(?:-(?:plan|result)\.md|\.log)$/.test(entry.name)
      ) {
        report(
          path,
          "misplaced",
          "execution record must be a regular file directly in runs/<origin>/<item ID>/<run ID>/",
        );
      }
    }
  }
  if (existsSync(executionPath)) walk(executionPath);
  const oldRoutineLocks = routinesPath && join(routinesPath, ".locks");
  if (oldRoutineLocks && existsSync(oldRoutineLocks)) collectLocks(oldRoutineLocks);

  if (locks.size && options.lockPolicy === "tracked") {
    for (const path of locks) report(path, "lock-not-ignored", "runtime lock is tracked by Git");
  } else if (locks.size) {
    const candidates = [...locks].sort();
    // Without --no-index, tracked locks are correctly rejected even if a rule now ignores them.
    const result = refusedGitReason(repoRoot)
      ? undefined
      : spawnSync("git", ["check-ignore", "-z", "--stdin"], {
          cwd: repoRoot,
          env: gitEnvironment(),
          input: `${candidates.join("\0")}\0`,
          encoding: "utf8",
          timeout: 10_000,
        });
    if (!result || result.error || (result.status !== 0 && result.status !== 1)) {
      report(
        candidates[0],
        "git-check-failed",
        "cannot verify lock exclusion with git check-ignore",
      );
    } else {
      const ignored = new Set(result.stdout.split("\0"));
      for (const path of candidates) {
        if (!ignored.has(path))
          report(path, "lock-not-ignored", "runtime lock is tracked or not ignored by Git");
      }
    }
  }
  return issues.sort((a, b) => a.path.localeCompare(b.path) || a.reason.localeCompare(b.reason));
}
