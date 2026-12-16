import { realpathSync } from "node:fs";
import { gitOutput, worktreeStatusPaths } from "../../shared/git.js";
import { CbtInputError } from "./errors.js";

// 収集一覧と実行の記録に残す、テストしたコードの版。
export interface RepositoryState {
  // 実体のパス（symlink を解いたもの）。
  root: string;
  commit: string;
  // commit していない変更のあるファイル（`dirty` の理由）。
  uncommitted: string[];
}

export function readRepositoryState(cwd: string): RepositoryState {
  try {
    const root = realpathSync(gitOutput(cwd, ["rev-parse", "--show-toplevel"]).trim());
    const commit = gitOutput(root, ["rev-parse", "--verify", "HEAD^{commit}"]).trim();
    return { root, commit, uncommitted: worktreeStatusPaths(root) };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new CbtInputError(`cannot read the commit of ${cwd}: ${message}`, { cause: error });
  }
}
