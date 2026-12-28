import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readJson, writeJson } from "../shared/fs.js";
import { gitEnvironment } from "../shared/git-environment.js";
import { assertGitNotRefused } from "../shared/git-pointer.js";
import type { JobDefinition } from "./definition.js";

/**
 * Carry-over recorded when a checkpoint moves to another repository. The old checkpoint revision
 * exists only in the source repository, so the unprocessed changes (`from_revision` to the
 * source tree the target started from) are rebuilt as a parentless snapshot commit in the target.
 */
export type JobCheckpointCarryOver = {
  key: string;
  source_repository: string;
  source_revision: string;
  base_revision: string;
  snapshot_revision: string;
  paths: string[];
};

/** An operator-recorded checkpoint, used like the checkpoint of a succeeded Run. */
export type JobCheckpointSeed = {
  version: 1;
  seed_id: string;
  job_id: string;
  project_id: string;
  repo?: string;
  seeded_at: string;
  reason?: string;
  checkpoint: Record<string, string>;
  carry_over?: JobCheckpointCarryOver[];
};

export function jobCheckpointSeedsDirectory(executionPath: string): string {
  return join(executionPath, "jobs", "seeds");
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isJobCheckpointSeed(value: unknown): value is JobCheckpointSeed {
  return (
    isRecord(value) &&
    value.version === 1 &&
    typeof value.seed_id === "string" &&
    typeof value.job_id === "string" &&
    typeof value.project_id === "string" &&
    typeof value.seeded_at === "string" &&
    (value.repo === undefined || typeof value.repo === "string") &&
    isRecord(value.checkpoint) &&
    Object.values(value.checkpoint).every((item) => typeof item === "string")
  );
}

/** Loads the seeds in file-name order. A broken file is skipped like a broken Run record. */
export function loadJobCheckpointSeeds(executionPath: string): JobCheckpointSeed[] {
  const directory = jobCheckpointSeedsDirectory(executionPath);
  if (!existsSync(directory)) return [];
  const seeds: JobCheckpointSeed[] = [];
  for (const name of readdirSync(directory)
    .filter((entry) => entry.endsWith(".json"))
    .sort()) {
    try {
      const raw = readJson(join(directory, name));
      if (isJobCheckpointSeed(raw)) seeds.push(raw);
    } catch {
      // Schema validation reports unreadable files; other seeds and Runs remain usable.
    }
  }
  return seeds;
}

export function writeJobCheckpointSeed(executionPath: string, seed: JobCheckpointSeed): string {
  const directory = jobCheckpointSeedsDirectory(executionPath);
  mkdirSync(directory, { recursive: true });
  const path = join(directory, `${seed.seed_id}.json`);
  writeJson(path, seed);
  return path;
}

/** Checkpoint keys that feed a Git revision input (`from_checkpoint` with `git_revision`). */
export function jobCheckpointRevisionKeys(definition: Pick<JobDefinition, "inputs">): string[] {
  return [
    ...new Set(
      Object.values(definition.inputs ?? {})
        .filter((input) => input.git_revision && input.from_checkpoint)
        .map((input) => input.from_checkpoint!),
    ),
  ].sort();
}

type GitRun = { stdout: Buffer; status: number | null; stderr: string };

function runGit(
  cwd: string,
  args: string[],
  options: { input?: Buffer | string; env?: Record<string, string> } = {},
): GitRun {
  assertGitNotRefused(cwd);
  const result = spawnSync("git", ["-C", cwd, ...args], {
    cwd,
    env: { ...gitEnvironment(), ...options.env },
    input: options.input,
    maxBuffer: 256 * 1024 * 1024,
  });
  return {
    stdout: result.stdout ?? Buffer.alloc(0),
    status: result.status,
    stderr: result.stderr?.toString("utf8") ?? result.error?.message ?? "",
  };
}

function gitText(
  cwd: string,
  args: string[],
  options: { input?: Buffer | string; env?: Record<string, string> } = {},
): string {
  const result = runGit(cwd, args, options);
  if (result.status !== 0) {
    throw new Error(`git ${args[0]} failed in ${cwd}: ${result.stderr.trim() || "unknown error"}`);
  }
  return result.stdout.toString("utf8").trim();
}

/** Resolves a revision to a commit id in `cwd`, with an error naming the repository. */
export function resolveCommit(cwd: string, revision: string, label: string): string {
  const result = runGit(cwd, ["rev-parse", "--verify", "--quiet", `${revision}^{commit}`]);
  if (result.status !== 0) {
    throw new Error(`${label} ${revision} is not a commit in ${cwd}`);
  }
  return result.stdout.toString("utf8").trim();
}

function treeEntries(cwd: string, revision: string, paths: string[]): string[] {
  return runGitOrThrow(cwd, ["ls-tree", "-r", "-z", "--full-tree", revision, "--", ...paths])
    .toString("utf8")
    .split("\0")
    .filter(Boolean);
}

function runGitOrThrow(cwd: string, args: string[]): Buffer {
  const result = runGit(cwd, args);
  if (result.status !== 0) {
    throw new Error(`git ${args[0]} failed in ${cwd}: ${result.stderr.trim() || "unknown error"}`);
  }
  return result.stdout;
}

const SNAPSHOT_IDENTITY: Record<string, string> = {
  GIT_AUTHOR_NAME: "SpecDojo",
  GIT_AUTHOR_EMAIL: "specdojo@localhost",
  GIT_COMMITTER_NAME: "SpecDojo",
  GIT_COMMITTER_EMAIL: "specdojo@localhost",
};

/**
 * Builds, in `targetRoot`, a parentless commit whose tree is the target's base tree with
 * `paths` replaced by their content at `sourceRevision` in `sourceRoot`. Diffing the snapshot
 * against the target therefore yields exactly the changes under `paths` that the old checkpoint
 * had not processed, plus later changes in the target. The commit is kept reachable from
 * `refs/specdojo/job-checkpoints/<job-id>/<key>`; no branch, index or configuration changes.
 */
export function buildCarryOverSnapshot(opts: {
  jobId: string;
  key: string;
  sourceRoot: string;
  sourceRevision: string;
  targetRoot: string;
  baseRevision: string;
  paths: string[];
}): string {
  if (opts.paths.length === 0) throw new Error("carry-over requires at least one path");
  const temporary = mkdtempSync(join(tmpdir(), "specdojo-job-seed-"));
  try {
    const env = { GIT_INDEX_FILE: join(temporary, "index") };
    gitText(opts.targetRoot, ["read-tree", opts.baseRevision], { env });
    gitText(
      opts.targetRoot,
      ["rm", "-r", "--cached", "-q", "--ignore-unmatch", "--", ...opts.paths],
      { env },
    );
    const indexInfo: string[] = [];
    for (const entry of treeEntries(opts.sourceRoot, opts.sourceRevision, opts.paths)) {
      const tab = entry.indexOf("\t");
      const [mode, type, objectId] = entry.slice(0, tab).split(" ");
      const path = entry.slice(tab + 1);
      if (type === "blob") {
        const present = runGit(opts.targetRoot, ["cat-file", "-e", objectId!]).status === 0;
        if (!present) {
          const content = runGitOrThrow(opts.sourceRoot, ["cat-file", "blob", objectId!]);
          const written = gitText(opts.targetRoot, ["hash-object", "-w", "--stdin"], {
            input: content,
          });
          if (written !== objectId)
            throw new Error(`carry-over could not copy ${path} (${objectId}) into the target`);
        }
      }
      indexInfo.push(`${mode} ${objectId}\t${path}`);
    }
    if (indexInfo.length > 0) {
      gitText(opts.targetRoot, ["update-index", "-z", "--index-info"], {
        env,
        input: `${indexInfo.join("\0")}\0`,
      });
    }
    const tree = gitText(opts.targetRoot, ["write-tree"], { env });
    const commit = gitText(
      opts.targetRoot,
      [
        "commit-tree",
        "--no-gpg-sign",
        tree,
        "-m",
        `specdojo job checkpoint carry-over: ${opts.jobId} ${opts.key}\n\n` +
          `source: ${opts.sourceRoot} ${opts.sourceRevision}\n` +
          `base: ${opts.baseRevision}\n` +
          `paths: ${opts.paths.join(", ")}\n`,
      ],
      { env: { ...SNAPSHOT_IDENTITY, ...presentIdentity() } },
    );
    gitText(opts.targetRoot, [
      "update-ref",
      `refs/specdojo/job-checkpoints/${opts.jobId}/${opts.key}`,
      commit,
    ]);
    return commit;
  } finally {
    rmSync(temporary, { recursive: true, force: true });
  }
}

// Keeps an identity the operator already provides through the environment.
function presentIdentity(): Record<string, string> {
  return Object.fromEntries(
    Object.keys(SNAPSHOT_IDENTITY)
      .map((key) => [key, process.env[key]] as const)
      .filter((entry): entry is readonly [string, string] => Boolean(entry[1])),
  );
}
