import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { homedir } from "node:os";
import { isAbsolute, join, resolve } from "node:path";
import { comparableRealPath } from "./comparable-path.js";
import { gitEnvironment } from "./git-environment.js";
import { assertGitNotRefused } from "./git-pointer.js";

/** Machine-local state, shared by linked worktrees, never part of the repository tree. */
export function localStateDirectory(repoRoot: string): string {
  // Without Git the key would name another directory, and records would be split between the two.
  assertGitNotRefused(repoRoot);
  const common = spawnSync("git", ["rev-parse", "--git-common-dir"], {
    cwd: repoRoot,
    encoding: "utf8",
    env: gitEnvironment(),
  });
  const identity =
    common.status === 0 ? resolve(repoRoot, common.stdout.trim()) : resolve(repoRoot);
  // 主の作業ツリーは手元の綴り、linked worktree は Git の返す長い名前で届くため、同じ形に直す。
  const canonical = comparableRealPath(identity);
  const key = createHash("sha256").update(canonical).digest("hex");
  const configured = process.env.XDG_STATE_HOME;
  const base =
    configured && isAbsolute(configured) ? configured : join(homedir(), ".local", "state");
  return join(base, "specdojo", key);
}
