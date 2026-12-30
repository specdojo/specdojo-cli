import { randomUUID } from "node:crypto";
import { copyFileSync, existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { newlyStagedRunLogs } from "../shared/git.js";
import { compactUtc } from "../shared/run-records.js";
import { execOutputLocale, execTranslator } from "./messages/index.js";
import { formatGitResultFailure, gitOutput, gitResult } from "./worktree.js";

// PJR-CEG0: 失敗で残した worktree と exec ブランチを次の実行が捨てる前に、作業を別名のブランチへ
// 退避する。未 commit の変更（未追跡のファイルを含み、ignore 済みのものと run のログは含まない）
// は、退避のブランチの先頭の commit に入れる。worktree の index と hook には触れない。

export const BACKUP_BRANCH_PREFIX = "exec-backup/";

function backupBranchName(branch: string): string {
  const stamp = compactUtc(new Date().toISOString());
  return `${BACKUP_BRANCH_PREFIX}${branch.replace(/^exec\//, "")}/${stamp}-${randomUUID().slice(0, 8)}`;
}

/** Tree of the whole worktree, written through a copy of its index so the index stays as it is. */
function worktreeTree(worktreePath: string): string {
  const directory = mkdtempSync(join(tmpdir(), "specdojo-backup-"));
  const indexFile = join(directory, "index");
  const run = (args: string[]): string => {
    const result = gitResult(worktreePath, args, undefined, { GIT_INDEX_FILE: indexFile });
    if (result.status !== 0 || result.error) throw new Error(formatGitResultFailure(args, result));
    return typeof result.stdout === "string" ? result.stdout.trim() : "";
  };
  try {
    const index = resolve(
      worktreePath,
      gitOutput(worktreePath, ["rev-parse", "--git-path", "index"]).trim(),
    );
    if (existsSync(index)) copyFileSync(index, indexFile);
    else run(["read-tree", "HEAD"]);
    run(["add", "--all"]);
    // Run logs are copied to the integration target instead (run-logs.ts).
    const logs = newlyStagedRunLogs(worktreePath, { GIT_INDEX_FILE: indexFile });
    if (logs.length > 0) run(["update-index", "--force-remove", "--", ...logs]);
    return run(["write-tree"]);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

/**
 * Save the work of an exec branch that is about to be deleted: its commits that are not in
 * `target` and the uncommitted changes of its worktree. Returns the backup branch, or null when
 * there is nothing to save. Throws when the work cannot be saved, so the caller must run this
 * before it discards anything.
 */
export function saveExecBranchWork(params: {
  repoRoot: string;
  branch: string;
  target: string;
  worktreePath?: string;
  /**
   * The commits of the branch are already in `target` as one linear integration commit, which
   * ancestry cannot show. Only the uncommitted changes are left to save.
   */
  integrated?: boolean;
}): string | null {
  const { repoRoot, branch, target, worktreePath } = params;
  const tip = gitOutput(repoRoot, [
    "rev-parse",
    "--verify",
    `refs/heads/${branch}^{commit}`,
  ]).trim();
  let commit = tip;
  if (worktreePath && existsSync(worktreePath)) {
    const tree = worktreeTree(worktreePath);
    if (tree !== gitOutput(repoRoot, ["rev-parse", `${commit}^{tree}`]).trim()) {
      commit = gitOutput(repoRoot, [
        "commit-tree",
        tree,
        "-p",
        commit,
        "-m",
        `exec: uncommitted changes of ${branch}`,
      ]).trim();
    }
  }
  if (params.integrated && commit === tip) return null;
  if (gitResult(repoRoot, ["merge-base", "--is-ancestor", commit, target]).status === 0)
    return null;
  const backup = backupBranchName(branch);
  gitOutput(repoRoot, ["branch", "--no-track", backup, commit]);
  process.stdout.write(
    `${execTranslator(execOutputLocale())("worktree.backupSaved", { branch, backup, target, repo: repoRoot })}\n`,
  );
  return backup;
}
