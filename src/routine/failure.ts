import { join, relative } from "node:path";
import { gitOutput } from "../shared/git.js";
import { writeRecordJson } from "../shared/record-names.js";
import { redactSensitiveText } from "../shared/text.js";
import type { RoutineRunHistoryEntry } from "./definition.js";

/**
 * Durable diagnostics only when no job run exists to explain a failed routine.
 * The record is `<routine-id>/<UTC>-<乱数>.json` (PJR-NKM7); its `run_id` is the file name.
 */
export function recordRoutineFailure(
  repoRoot: string,
  failuresPath: string,
  entry: RoutineRunHistoryEntry,
): string | undefined {
  if (entry.result !== "failure" || entry.job_run_ids.length > 0) return undefined;
  const file = writeRecordJson(
    join(failuresPath, entry.routine_id),
    entry.completed_at,
    (runId: string) => ({
      ...entry,
      run_id: runId,
      ...(entry.reason ? { reason: redactSensitiveText(entry.reason) } : {}),
    }),
  );
  const target = relative(repoRoot, file);
  gitOutput(repoRoot, ["add", "--", target]);
  gitOutput(repoRoot, [
    "commit",
    "--only",
    "-m",
    `chore(routine): record failure ${entry.routine_id}`,
    "--",
    target,
  ]);
  return file;
}
