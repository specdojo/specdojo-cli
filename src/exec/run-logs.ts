import {
  appendFileSync,
  copyFileSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { isSamePlace } from "../shared/comparable-path.js";
import { gitOutput, repoRelative } from "../shared/git.js";
import { isRunLogPath, runRecordsDirectory } from "../shared/run-records.js";
import { trialsRoot } from "./trial-layout.js";

// run のログと計測は commit に入れないため、worktree を消すと一緒に消える。消す前に統合先の同じ場所へ
// 写し、止まった直後の調査と確かめに使えるようにする。

function runLogs(repoRoot: string, directories: readonly string[], untracked: boolean): string[] {
  const args = ["ls-files", ...(untracked ? ["--others"] : []), "-z", "--", ...directories];
  return gitOutput(repoRoot, ["--literal-pathspecs", ...args])
    .split("\0")
    .filter(isRunLogPath);
}

/**
 * Copy one log. The integration target may hold its own part of the same log (what stopped before
 * the worktree existed), so an existing file is only extended and never loses content.
 */
function copyRunLog(source: string, target: string): void {
  if (!lstatSync(source).isFile()) return;
  const existing = lstatSync(target, { throwIfNoEntry: false });
  if (!existing) {
    mkdirSync(dirname(target), { recursive: true });
    copyFileSync(source, target);
    return;
  }
  if (!existing.isFile()) throw new Error("the destination is not a regular file");
  const kept = readFileSync(target);
  const added = readFileSync(source);
  if (kept.includes(added)) return;
  if (added.subarray(0, kept.length).equals(kept)) {
    writeFileSync(target, added);
    return;
  }
  const separator = kept.at(-1) === 0x0a ? "" : "\n";
  appendFileSync(target, Buffer.concat([Buffer.from(separator), added]));
}

/**
 * Copy the untracked run logs of a worktree that is about to be removed to the same place in the
 * integration target. Tracked logs are left to Git. A failure is only a warning: losing a log must
 * not stop an integration that has already succeeded.
 */
export function keepWorktreeRunLogs(params: {
  repoRoot: string;
  executionPath: string;
  worktreePath: string;
}): void {
  const { repoRoot, executionPath, worktreePath } = params;
  if (!existsSync(worktreePath) || isSamePlace(repoRoot, worktreePath)) return;
  const warn = (what: string, error: unknown): void => {
    process.stderr.write(
      `Warning: could not keep ${what} of the removed worktree ${worktreePath}: ` +
        `${error instanceof Error ? error.message : String(error)}\n`,
    );
  };
  try {
    const directories = [runRecordsDirectory(executionPath), trialsRoot(executionPath)].map(
      (path) => repoRelative(repoRoot, path),
    );
    const logs = runLogs(worktreePath, directories, true);
    if (logs.length === 0) return;
    const tracked = new Set(runLogs(repoRoot, directories, false));
    for (const path of logs) {
      try {
        if (tracked.has(path)) throw new Error("the integration target tracks this file in Git");
        copyRunLog(join(worktreePath, path), join(repoRoot, path));
      } catch (error) {
        warn(path, error);
      }
    }
  } catch (error) {
    warn("the run logs", error);
  }
}
