import { formatGitResultFailure, gitOutput, gitResult } from "../shared/git.js";

/**
 * Write a commit object for the integration without touching any branch or working tree, and return
 * its hash. `git commit-tree` ignores `commit.gpgSign`, so the setting is applied here (PJR-SQKP).
 * It throws before anything moves when the commit cannot be signed.
 */
export function createIntegrationCommit(
  repoRoot: string,
  params: { tree: string; parents: readonly string[]; message: string },
): string {
  const setting = gitResult(repoRoot, ["config", "--type=bool", "--get", "commit.gpgSign"]);
  const sign = String(setting.stdout ?? "").trim() === "true";
  const args = [
    "commit-tree",
    ...(sign ? ["-S"] : []),
    params.tree,
    ...params.parents.flatMap((parent) => ["-p", parent]),
    "-m",
    params.message,
  ];
  if (!sign) return gitOutput(repoRoot, args).trim();
  const signed = gitResult(repoRoot, args);
  if (signed.status !== 0) {
    throw new Error(
      "could not sign the integration commit (commit.gpgSign is enabled); the integration target " +
        "is unchanged; make signing work without a prompt and resume: " +
        formatGitResultFailure(args, signed),
    );
  }
  return String(signed.stdout).trim();
}
