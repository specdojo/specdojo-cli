import { chmodSync, lstatSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import {
  describeGitProcessFailure,
  formatGitCommandFailure,
  gitOutput,
  gitResult,
  GitCommandError,
  unstageCommitTargets,
  worktreeStatusPaths,
} from "./git.js";
import { stripTerminalControlSequences } from "./text.js";

/** A bookkeeping commit failed, and every file the command had written is back as it was. */
export class CommitRolledBackError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = "CommitRolledBackError";
  }
}

export type FileState = { content: Buffer; mode: number } | undefined;

export function readFileState(path: string): FileState {
  const stat = lstatSync(path, { throwIfNoEntry: false });
  return stat ? { content: readFileSync(path), mode: stat.mode & 0o777 } : undefined;
}

function resolveCommit(repoRoot: string, revision: string): string | undefined {
  const result = gitResult(repoRoot, ["rev-parse", "--verify", "--quiet", `${revision}^{commit}`]);
  return result.status === 0 ? String(result.stdout).trim() : undefined;
}

/**
 * Remembers the files one command is about to write, so that a failed commit can put exactly those
 * files back (PJR-HPF7). The caller captures only paths without uncommitted changes, and holds the
 * lock that serializes writers of the worktree. Other files, staged changes and commits stay.
 */
export class CommitRollback {
  private readonly files = new Map<string, FileState>();
  private headBefore: string | undefined;
  private committed = false;

  constructor(readonly repoRoot: string) {}

  get paths(): string[] {
    return [...this.files.keys()];
  }

  /** Call with repo-relative paths before writing them. */
  capture(paths: readonly string[]): void {
    for (const path of paths) {
      if (!this.files.has(path)) this.files.set(path, readFileState(resolve(this.repoRoot, path)));
    }
  }

  beforeCommit(): void {
    this.headBefore = resolveCommit(this.repoRoot, "HEAD");
  }

  /** From here on the rollback also takes back the command's own commit (and its amends). */
  afterCommit(): void {
    this.committed = true;
  }

  restoreFiles(): void {
    for (const [path, state] of this.files) {
      const target = resolve(this.repoRoot, path);
      if (!state) {
        rmSync(target, { force: true });
        continue;
      }
      if (readFileState(target)?.content.equals(state.content)) continue;
      mkdirSync(dirname(target), { recursive: true });
      writeFileSync(target, state.content);
      chmodSync(target, state.mode);
    }
  }

  /** Throws, without touching the files, when the commit is no longer the branch's latest one. */
  rollBack(): void {
    if (this.committed) this.takeBackCommit();
    this.restoreFiles();
    unstageCommitTargets(this.repoRoot, this.paths);
    const remaining = worktreeStatusPaths(this.repoRoot, this.paths);
    if (remaining.length > 0) throw new Error(`still changed: ${remaining.join(", ")}`);
  }

  private takeBackCommit(): void {
    const head = resolveCommit(this.repoRoot, "HEAD");
    if (!head || !this.headBefore || resolveCommit(this.repoRoot, "HEAD^") !== this.headBefore) {
      throw new Error("the branch moved on after the commit, so the commit was kept");
    }
    // The old value makes Git refuse the update if another process commits in between.
    gitOutput(this.repoRoot, [
      "update-ref",
      "-m",
      "specdojo: roll back a failed bookkeeping commit",
      "HEAD",
      this.headBefore,
      head,
    ]);
  }
}

/**
 * Like gitOutput, but keeps stdout in the failure too: commitlint and markdownlint report their
 * reasons there.
 */
export function gitOutputWithHookFailure(repoRoot: string, args: string[]): string {
  const result = gitResult(repoRoot, args);
  const stdout = typeof result.stdout === "string" ? result.stdout : "";
  if (result.status === 0 && !result.error) return stdout;
  const output = `${stdout}\n${typeof result.stderr === "string" ? result.stderr : ""}`;
  throw new GitCommandError(
    formatGitCommandFailure(args, output, describeGitProcessFailure(result), result.status),
    args,
    output,
  );
}

const MAX_HOOK_FINDINGS = 20;
// `path/file.md:12:5 error MD034/... Bare URL used`, `[error] file.md: SyntaxError`, `✖ subject ...`.
const HOOK_FINDING = /[^\s:]+\.\w+:\d+|\berror\b|^[✖✗✘]/iu;

/** The findings of a hook (file, line and rule), or the end of its output when none is marked. */
export function hookFindings(output: string): string[] {
  const lines = stripTerminalControlSequences(output)
    .split(/\r?\n/)
    .map((line) => line.replace(/^[\s│┃|]+/u, "").trimEnd())
    .filter(Boolean);
  const findings = [...new Set(lines.filter((line) => HOOK_FINDING.test(line)))];
  if (findings.length === 0) return lines.slice(-MAX_HOOK_FINDINGS);
  if (findings.length <= MAX_HOOK_FINDINGS) return findings;
  return [
    ...findings.slice(0, MAX_HOOK_FINDINGS),
    `... and ${findings.length - MAX_HOOK_FINDINGS} more`,
  ];
}

/** Rolls the command back and returns the error that tells the user the reason and the state. */
export function rollBackFailedCommit(
  rollback: CommitRollback,
  subject: string,
  error: unknown,
): Error {
  const cause = error instanceof Error ? error.message : String(error);
  const findings = error instanceof GitCommandError ? hookFindings(error.stderr) : [];
  const reason = [
    `${subject}: ${cause}`,
    ...(findings.length > 0 ? ["Output of git and its hooks:"] : []),
    ...findings.map((line) => `  ${line}`),
  ].join("\n");
  const files = rollback.paths.map((path) => `  ${path}`).join("\n");
  try {
    rollback.rollBack();
  } catch (rollbackError) {
    const detail = rollbackError instanceof Error ? rollbackError.message : String(rollbackError);
    return new Error(
      `${reason}\nThe register changes could not be rolled back (${detail}). ` +
        `Check these files in ${rollback.repoRoot}:\n${files}\n` +
        `Fix and commit them, or discard them (git restore --staged --worktree -- <file>; ` +
        `delete a file that is new), before running the command again.`,
      { cause: error },
    );
  }
  return new CommitRolledBackError(
    `${reason}\nThe register changes were rolled back; nothing was committed. ` +
      `Files put back in ${rollback.repoRoot}:\n${files}\n` +
      `Fix the cause above and run the command again.`,
    { cause: error },
  );
}
