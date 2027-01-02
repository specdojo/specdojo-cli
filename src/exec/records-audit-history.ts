// Reads the contents that Git holds for the records audit: the files at the base commit, and every
// version that a later commit wrote. Read-only.
import { spawnSync } from "node:child_process";
import { gitEnvironment, gitOutput, GIT_OUTPUT_MAX_BUFFER } from "../shared/git.js";
import { assertGitNotRefused } from "../shared/git-pointer.js";

/** One content of a file. `commit` is the commit that wrote it, or undefined at the base. */
export type FileVersion = { path: string; content: string; commit?: string };

type BlobEntry = { path: string; oid: string; commit?: string };

const COMMIT_MARK = "\u001e";

function readBlobs(repoRoot: string, oids: ReadonlySet<string>): Map<string, string> {
  const blobs = new Map<string, string>();
  if (oids.size === 0) return blobs;
  assertGitNotRefused(repoRoot);
  const result = spawnSync("git", ["-C", repoRoot, "cat-file", "--batch"], {
    cwd: repoRoot,
    env: gitEnvironment(),
    input: `${[...oids].join("\n")}\n`,
    maxBuffer: GIT_OUTPUT_MAX_BUFFER * 4,
  });
  if (result.status !== 0 || result.error) {
    const reason = result.error?.message ?? result.stderr?.toString("utf8").trim();
    throw new Error(`git cat-file --batch failed in ${repoRoot}: ${reason}`);
  }
  const output = result.stdout;
  let offset = 0;
  for (const oid of oids) {
    const headerEnd = output.indexOf(0x0a, offset);
    const header = output.subarray(offset, headerEnd).toString("utf8");
    const size = / blob (\d+)$/.exec(header)?.[1];
    // A missing object must not pass as "nothing to compare" (for example in a shallow clone).
    if (headerEnd < 0 || size === undefined) throw new Error(`cannot read Git object ${oid}`);
    offset = headerEnd + 1;
    blobs.set(oid, output.subarray(offset, offset + Number(size)).toString("utf8"));
    offset += Number(size) + 1;
  }
  return blobs;
}

function withContents(repoRoot: string, entries: readonly BlobEntry[]): FileVersion[] {
  const blobs = readBlobs(repoRoot, new Set(entries.map((entry) => entry.oid)));
  return entries.map(({ path, oid, commit }) => ({
    path,
    content: blobs.get(oid)!,
    ...(commit ? { commit } : {}),
  }));
}

export function resolveCommit(repoRoot: string, ref: string): string {
  try {
    return gitOutput(repoRoot, ["rev-parse", "--verify", "--end-of-options", `${ref}^{commit}`])
      .trim()
      .split(/\r?\n/)
      .at(-1)!;
  } catch {
    throw new Error(`the base commit ${ref} does not exist in ${repoRoot}`);
  }
}

/** Files below `directory` (repository-relative) at `commit`. */
export function readFilesAt(
  repoRoot: string,
  commit: string,
  directory: string,
  select: (path: string) => boolean = () => true,
): FileVersion[] {
  const entries = gitOutput(repoRoot, [
    "--literal-pathspecs",
    "ls-tree",
    "-rz",
    commit,
    "--",
    directory,
  ])
    .split("\0")
    .flatMap((line): BlobEntry[] => {
      const match = /^\d+ blob ([0-9a-f]+)\t([\s\S]+)$/.exec(line);
      return match && select(match[2]!) ? [{ oid: match[1]!, path: match[2]! }] : [];
    });
  return withContents(repoRoot, entries);
}

/**
 * Every content that the commits after `base` up to HEAD wrote below `directory`, oldest first.
 * `--full-history` keeps the side branches whose change a merge dropped.
 */
export function readVersionsSince(
  repoRoot: string,
  base: string,
  directory: string,
  select: (path: string) => boolean = () => true,
): FileVersion[] {
  const output = gitOutput(repoRoot, [
    "--literal-pathspecs",
    "-c",
    "core.quotePath=false",
    "log",
    "--reverse",
    "--full-history",
    "--no-renames",
    "--raw",
    "--no-abbrev",
    `--format=${COMMIT_MARK}%H`,
    `${base}..HEAD`,
    "--",
    directory,
  ]);
  const entries: BlobEntry[] = [];
  let commit = "";
  for (const line of output.split(/\r?\n/)) {
    if (line.startsWith(COMMIT_MARK)) {
      commit = line.slice(1);
      continue;
    }
    const match = /^:\d+ (\d+) [0-9a-f]+ ([0-9a-f]+) [AMT]\t(.+)$/.exec(line);
    if (match && match[1] !== "160000" && select(match[3]!))
      entries.push({ path: match[3]!, oid: match[2]!, commit });
  }
  return withContents(repoRoot, entries);
}
