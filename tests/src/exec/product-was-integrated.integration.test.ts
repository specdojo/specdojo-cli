import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { reserveProductBranch } from "../../../src/exec/product-branch-records.js";
import { productWasIntegrated } from "../../../src/exec/repo-integration.js";
import type { ProductWorktree } from "../../../src/exec/worktree.js";
import { gitOutput } from "../../../src/shared/git.js";

// PJR-4C46: 統合済みとみなすのは、exec branch で作った commit が統合先に入ったときだけ。
describe("productWasIntegrated", () => {
  const BRANCH = "exec/prj-PJR-AAAA";
  let base: string;
  let repo: string;
  let worktree: string;

  const git = (cwd: string, ...args: string[]): string => gitOutput(cwd, args).trim();
  const commit = (cwd: string, message: string): void => {
    git(cwd, "commit", "-q", "--allow-empty", "-m", message);
  };
  const product = (integrationStrategy: "merge" | "ff" = "merge"): ProductWorktree => ({
    name: "app",
    repoRoot: repo,
    path: worktree,
    branch: BRANCH,
    created: true,
    integrationBranch: "main",
    integrationStrategy,
  });
  const startExecBranch = (): void => {
    reserveProductBranch(repo, "prj:PJR-AAAA", BRANCH, "main");
    git(repo, "worktree", "add", "-q", "-b", BRANCH, worktree, "main");
  };
  // 統合先を取り込んだ別の branch へ統合先を fast-forward し、それまでの先端を first-parent から外す。
  const fastForwardTargetToFeature = (): void => {
    const before = git(repo, "rev-parse", "main");
    git(repo, "checkout", "-q", "feature/other");
    commit(repo, "feature work");
    git(repo, "merge", "-q", "--no-ff", "-m", "take in main", "main");
    git(repo, "checkout", "-q", "main");
    git(repo, "merge", "-q", "--ff-only", "feature/other");
    expect(git(repo, "rev-list", "--first-parent", "main").split("\n")).not.toContain(before);
  };

  beforeEach(() => {
    base = mkdtempSync(join(tmpdir(), "specdojo-was-integrated-"));
    repo = join(base, "app");
    worktree = join(base, "worktree");
    git(base, "init", "-q", "-b", "main", repo);
    commit(repo, "base");
    git(repo, "branch", "feature/other");
    commit(repo, "target work");
  });

  afterEach(() => {
    rmSync(base, { recursive: true, force: true });
  });

  it.each(["merge", "ff"] as const)(
    "does not count the start of the exec branch (%s) after the target is fast-forwarded",
    (strategy) => {
      startExecBranch();
      fastForwardTargetToFeature();

      expect(productWasIntegrated(product(strategy))).toBe(false);
    },
  );

  it("does not count the start when the exec branch has commits outside the target", () => {
    startExecBranch();
    commit(worktree, "task work");
    fastForwardTargetToFeature();

    expect(productWasIntegrated(product())).toBe(false);
  });

  it("does not count a target tip the exec branch was fast-forwarded to", () => {
    startExecBranch();
    commit(repo, "later target work");
    git(worktree, "merge", "-q", "--ff-only", "main");
    git(worktree, "reset", "-q", "--hard", "HEAD");
    fastForwardTargetToFeature();

    expect(productWasIntegrated(product())).toBe(false);
  });

  it("does not count the start in a repository without reflogs", () => {
    git(repo, "config", "core.logAllRefUpdates", "false");
    startExecBranch();
    fastForwardTargetToFeature();

    expect(productWasIntegrated(product())).toBe(false);
  });

  it.each([true, false])("counts a merged commit of the exec branch (reflog: %s)", (reflog) => {
    if (!reflog) git(repo, "config", "core.logAllRefUpdates", "false");
    startExecBranch();
    commit(worktree, "task work");
    expect(productWasIntegrated(product())).toBe(false);

    git(repo, "merge", "-q", "--no-ff", "-m", "merge task", BRANCH);

    expect(productWasIntegrated(product())).toBe(true);
  });

  it("still counts it after the exec branch and the target were fast-forwarded", () => {
    startExecBranch();
    commit(worktree, "task work");
    git(repo, "merge", "-q", "--no-ff", "-m", "merge task", BRANCH);
    git(worktree, "merge", "-q", "--ff-only", "main");
    expect(productWasIntegrated(product())).toBe(true);

    fastForwardTargetToFeature();

    expect(productWasIntegrated(product())).toBe(true);
  });

  it("counts a commit the target was fast-forwarded to", () => {
    startExecBranch();
    commit(worktree, "task work");
    git(repo, "merge", "-q", "--ff-only", BRANCH);

    expect(productWasIntegrated(product("ff"))).toBe(true);
  });
});
