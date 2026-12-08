// Job の状態の JSON の置き場（PJR-NKM7）: その run のディレクトリの中の `job-run.json`
// （`runs/job/<Job の定義の ID>/<UTC>-<ハッシュ>/job-run.json`）。PJR-NKM7 より前の
// `jobs/runs/<run ID>.json` も読み、そこにある run は続きもそこへ書く。
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { runItemDirectory, runRecordsDirectory, taskRecordPaths } from "../shared/run-records.js";

export const JOB_RUN_STATE_FILE = "job-run.json";

/** PJR-NKM7 より前の状態の JSON の置き場。 */
export function legacyJobRunsDirectory(executionPath: string): string {
  return join(executionPath, "jobs", "runs");
}

export function legacyJobRunStatePath(executionPath: string, runId: string): string {
  return join(legacyJobRunsDirectory(executionPath), `${runId}.json`);
}

/** 新しい置き場: その run のディレクトリの中の `job-run.json`。 */
export function jobRunStatePath(executionPath: string, runId: string): string {
  return join(taskRecordPaths(executionPath, runId, runId, "job").directory, JOB_RUN_STATE_FILE);
}

/**
 * run の状態の JSON を書く・読む場所。昔の置き場にだけある run はそこを使い、ほかは新しい置き場。
 */
export function resolveJobRunStatePath(executionPath: string, runId: string): string {
  const current = jobRunStatePath(executionPath, runId);
  if (existsSync(current)) return current;
  const legacy = legacyJobRunStatePath(executionPath, runId);
  return existsSync(legacy) ? legacy : current;
}

/** 新旧どちらかの置き場に、その run の状態の JSON がある。 */
export function hasJobRunState(executionPath: string, runId: string): boolean {
  return (
    existsSync(jobRunStatePath(executionPath, runId)) ||
    existsSync(legacyJobRunStatePath(executionPath, runId))
  );
}

function directories(path: string): string[] {
  if (!existsSync(path)) return [];
  return readdirSync(path, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();
}

/** 新旧両方の置き場の状態の JSON。昔の置き場を先に、名前の順に返す。 */
export function listJobRunStatePaths(executionPath: string, jobId?: string): string[] {
  const legacyDirectory = legacyJobRunsDirectory(executionPath);
  const legacy = existsSync(legacyDirectory)
    ? readdirSync(legacyDirectory)
        .filter((name) => name.endsWith(".json"))
        .sort()
        .map((name) => join(legacyDirectory, name))
    : [];
  const jobRoot = join(runRecordsDirectory(executionPath), "job");
  const items = jobId ? [jobId] : directories(jobRoot);
  const current = items.flatMap((item) => {
    const itemDirectory = runItemDirectory(executionPath, "job", item);
    return directories(itemDirectory)
      .map((run) => join(itemDirectory, run, JOB_RUN_STATE_FILE))
      .filter((path) => existsSync(path));
  });
  return [...legacy, ...current];
}

/**
 * 既にある run の ID。新しい置き場はディレクトリ名に定義の ID を戻して（`<job-id>-<UTC>-<ハッシュ>`）、
 * 昔の置き場はファイル名から求める。
 */
export function listJobRunIds(executionPath: string, jobId: string): string[] {
  const legacyDirectory = legacyJobRunsDirectory(executionPath);
  const legacy = existsSync(legacyDirectory)
    ? readdirSync(legacyDirectory)
        .filter((name) => name.endsWith(".json"))
        .map((name) => name.replace(/\.json$/, ""))
    : [];
  const itemDirectory = runItemDirectory(executionPath, "job", jobId);
  const current = directories(itemDirectory)
    .filter((run) => existsSync(join(itemDirectory, run, JOB_RUN_STATE_FILE)))
    .map((run) => (run.startsWith(`${jobId}-`) ? run : `${jobId}-${run}`));
  return [...legacy, ...current];
}
