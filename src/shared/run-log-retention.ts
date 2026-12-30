// `projects.<id>.run.log_retention_days`: how long the run logs and metrics of a closed item stay on
// this machine (run-log-expiry.ts).

export const DEFAULT_LOG_RETENTION_DAYS = 7;

/** Problems of `projects.<projectId>.run.log_retention_days` (empty when valid or omitted). */
export function validateLogRetentionConfig(projectId: string, run: unknown): string[] {
  if (typeof run !== "object" || run === null) return [];
  const value = (run as { log_retention_days?: unknown }).log_retention_days;
  if (value === undefined || value === false) return [];
  if (typeof value === "number" && Number.isInteger(value) && value >= 0) return [];
  return [
    `projects.${projectId}.run.log_retention_days must be an integer of 0 or more, or false to keep the logs`,
  ];
}

/** Days to keep the logs after an item closed, or null when they are never removed. */
export function logRetentionDays(
  project: { run?: { log_retention_days?: number | false } } | null | undefined,
): number | null {
  const value = project?.run?.log_retention_days;
  if (value === false) return null;
  return value ?? DEFAULT_LOG_RETENTION_DAYS;
}
