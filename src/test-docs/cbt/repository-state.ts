import { realpathSync } from "node:fs";
import path from "node:path";
import { comparableRealPath } from "../../shared/comparable-path.js";
import { gitOutput, gitResult, worktreeStatusPaths } from "../../shared/git.js";
import { CbtInputError } from "./errors.js";

// 収集一覧と実行の記録に残す、テストしたコードの版。
export interface RepositoryState {
  // 実体のパス（symlink を解いたもの）。
  root: string;
  commit: string;
  // commit していない変更のあるファイル（`dirty` の理由）。
  uncommitted: string[];
}

// 文書を、今の内容のまま含む commit（文書のあるリポジトリの HEAD）。文書はコードと別のリポジトリに
// あってよい。commit していない変更がある文書と、Git で管理していない文書は null。
export function committedVersionOf(file: string): string | null {
  try {
    // Git の根は長い名前で返るため、文書の場所も同じ形に直してから根からの位置を数える。
    const real = comparableRealPath(file);
    const top = gitOutput(path.dirname(real), ["rev-parse", "--show-toplevel"]).trim();
    const root = comparableRealPath(top);
    const relative = path.relative(root, real).split(path.sep).join("/");
    if (worktreeStatusPaths(root, [relative]).length > 0) return null;
    if (gitResult(root, ["cat-file", "-e", `HEAD:${relative}`]).status !== 0) return null;
    return gitOutput(root, ["rev-parse", "--verify", "HEAD^{commit}"]).trim();
  } catch {
    return null;
  }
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
