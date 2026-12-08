import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gitOutput } from "../shared/git.js";

// Call only after rejecting dirty paths that overlap the incoming merge. A merge requires a
// clean index, but unrelated staged work belongs to its original author. Save the index delta
// (including binary data and partial staging), clear only those entries, then put it back without
// touching working files. No stash is used: grade may still be writing unrelated working files.
export function suspendStagedChanges(repoRoot: string): () => void {
  const paths = gitOutput(repoRoot, ["diff", "--cached", "--no-renames", "--name-only", "-z"])
    .split("\0")
    .filter(Boolean);
  if (!paths.length) return () => undefined;
  const directory = mkdtempSync(join(tmpdir(), "specdojo-merge-index-"));
  const patch = join(directory, "staged.patch");
  try {
    writeFileSync(
      patch,
      gitOutput(repoRoot, [
        "diff",
        "--cached",
        "--binary",
        "--full-index",
        "--no-renames",
        "--no-color",
        "--src-prefix=a/",
        "--dst-prefix=b/",
        "--no-ext-diff",
        "--no-textconv",
      ]),
    );
    gitOutput(repoRoot, ["reset", "--quiet", "--", ...paths.map((path) => `:(literal)${path}`)]);
  } catch (error) {
    rmSync(directory, { recursive: true, force: true });
    throw error;
  }
  return () => {
    try {
      gitOutput(repoRoot, ["apply", "--cached", "--whitespace=nowarn", patch]);
    } catch (error) {
      // Keep the patch as a recovery source if an external Git writer ignored the lifecycle lock.
      throw new Error(`Could not restore staged changes; saved patch: ${patch}`, { cause: error });
    }
    rmSync(directory, { recursive: true, force: true });
  };
}
