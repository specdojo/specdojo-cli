import {
  gitOutput,
  gitResultAsync,
  literalPathspecs,
  restoreIndexAfterPathspecCommit,
  summarizeGitHookFailure,
  unstageCommitTargets,
  worktreeStatusPaths,
} from "../shared/git.js";

/** The caller holds the project lifecycle lock from applying the grade through this commit. */
export async function commitGradePaths(
  root: string,
  paths: string[],
  runId: string,
): Promise<void> {
  const dirty = new Set(worktreeStatusPaths(root));
  const targets = [...new Set(paths)].filter((path) => dirty.has(path));
  if (!targets.length) return;
  const literals = literalPathspecs(targets);
  gitOutput(root, ["add", "-A", "--", ...literals]);
  const result = await gitResultAsync(root, [
    "commit",
    "-m",
    `chore(grade): record ${runId}`,
    "--",
    ...literals,
  ]);
  if (result.status !== 0) {
    unstageCommitTargets(root, targets);
    throw new Error(
      `grade commit failed: ${summarizeGitHookFailure(`${result.stdout}\n${result.stderr}`)}`,
    );
  }
  restoreIndexAfterPathspecCommit(root, literals);
  process.stdout.write(
    `grade commit: ${gitOutput(root, ["rev-parse", "--short", "HEAD"]).trim()}\n`,
  );
}
