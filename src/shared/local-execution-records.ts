// These files stay readable in the worktree but never enter task commits. Reports are
// published separately by `routine publish`; the other directories remain local (PJR-EKTN).
export const LOCAL_EXECUTION_DIRECTORIES = [
  "watch",
  "runs/job",
  "routines/failures",
  "reports",
] as const;

export function isLocalExecutionRecord(path: string, executionRel: string): boolean {
  const normalized = path.replaceAll("\\", "/");
  return LOCAL_EXECUTION_DIRECTORIES.some((directory) =>
    normalized.startsWith(`${executionRel}/${directory}/`),
  );
}
