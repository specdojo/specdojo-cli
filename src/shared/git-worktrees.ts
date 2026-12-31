import { resolve } from "node:path";
import { gitOutput } from "./git.js";

/** 登録済みの作業ツリー。先頭が主の作業ツリーになる（Git の決まり）。 */
export function listWorktrees(rootDir: string): Array<{ path: string; branch?: string }> {
  return gitOutput(rootDir, ["worktree", "list", "--porcelain", "-z"])
    .split("\0\0")
    .map((record) => record.split("\0"))
    .flatMap((lines) => {
      const path = lines.find((line) => line.startsWith("worktree "))?.slice("worktree ".length);
      const branch = lines.find((line) => line.startsWith("branch refs/heads/"));
      return path
        ? [{ path: resolve(path), branch: branch?.slice("branch refs/heads/".length) }]
        : [];
    });
}
