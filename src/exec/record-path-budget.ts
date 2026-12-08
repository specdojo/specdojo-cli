import { existsSync, lstatSync, readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { readSpecdojoNamespace } from "../shared/frontmatter-namespace.js";

/** 259 Windows path characters minus 99 reserved for clone/worktree placement. */
export const RUN_RECORD_PATH_BUDGET = 160;
export const RECORD_PATH_BUDGET_SINCE = "20261201T000000Z";

/** Old records retain their identity and references. Unknown dates receive no exemption. */
export function isHistoricalRecordPath(executionRelativePath: string, startedAt?: string): boolean {
  const parts = executionRelativePath.replaceAll("\\", "/").split("/");
  if (parts[0] === "runs" && parts.length >= 5) {
    const timestamp = parts[3].match(/(?:^|-)(\d{8}T\d{6})(?:\d{3})?Z(?:-|$)/)?.[1];
    if (timestamp !== undefined) return `${timestamp}Z` < RECORD_PATH_BUDGET_SINCE;
    // Deterministic old human/job run names have no date; use the result's start time.
    return (
      startedAt !== undefined &&
      /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/.test(startedAt) &&
      Date.parse(startedAt) < Date.parse("2026-12-01T00:00:00Z")
    );
  }
  if (parts[0] === "exec" && parts[1] === "events") {
    // Legacy flat names use `<UTC>_`; task-directory names use `<UTC>-` (PJR-G2CC).
    const timestamp = parts.at(-1)?.match(/^(\d{8}T\d{6}Z)[_-]/)?.[1];
    return timestamp !== undefined && timestamp < RECORD_PATH_BUDGET_SINCE;
  }
  return false;
}

/** Never open logs, evidence or events or follow symlinks. Only old result metadata is read. */
export function auditRecordPathBudget(repoRoot: string, executionPath: string) {
  const files: { path: string; historical: boolean }[] = [];
  const startedTimes = new Map<string, string | undefined>();
  function startTime(executionRelativePath: string): string | undefined {
    const parts = executionRelativePath.replaceAll("\\", "/").split("/");
    if (parts[0] !== "runs" || parts.length < 5) return undefined;
    const run = join(executionPath, ...parts.slice(0, 4));
    if (!startedTimes.has(run)) {
      const result = join(run, "result.md");
      const metadata =
        existsSync(result) && lstatSync(result).isFile()
          ? readSpecdojoNamespace(readFileSync(result, "utf8"))
          : {};
      const startedAt = metadata.started_at;
      startedTimes.set(
        run,
        typeof startedAt === "string"
          ? startedAt
          : startedAt instanceof Date && Number.isFinite(startedAt.getTime())
            ? startedAt.toISOString()
            : undefined,
      );
    }
    return startedTimes.get(run);
  }
  function walk(directory: string): void {
    if (!existsSync(directory)) return;
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      const path = join(directory, entry.name);
      if (entry.isDirectory()) walk(path);
      else {
        const repoPath = relative(repoRoot, path).replaceAll("\\", "/");
        const execPath = relative(executionPath, path);
        files.push({
          path: repoPath,
          historical:
            isHistoricalRecordPath(execPath) ||
            (repoPath.length > RUN_RECORD_PATH_BUDGET &&
              isHistoricalRecordPath(execPath, startTime(execPath))),
        });
      }
    }
  }
  walk(join(executionPath, "runs"));
  walk(join(executionPath, "exec", "events"));
  const over = files.filter((file) => file.path.length > RUN_RECORD_PATH_BUDGET);
  return {
    files: files.length,
    over: over
      .filter((file) => !file.historical)
      .map((file) => file.path)
      .sort(),
    historicalOver: over
      .filter((file) => file.historical)
      .map((file) => file.path)
      .sort(),
  };
}
