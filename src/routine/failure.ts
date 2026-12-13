import { join } from "node:path";
import { writeRecordJson } from "../shared/record-names.js";
import { redactSensitiveText } from "../shared/text.js";
import type { RoutineRunHistoryEntry } from "./definition.js";

/**
 * Durable diagnostics only when no job run exists to explain a failed routine.
 * The record is `<routine-id>/<UTC>-<乱数>.json` (PJR-NKM7); its `run_id` is the file name.
 * Diagnostics remain local, regardless of sync or lease policy.
 */
export function recordRoutineFailure(
  _repoRoot: string,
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
  return file;
}
