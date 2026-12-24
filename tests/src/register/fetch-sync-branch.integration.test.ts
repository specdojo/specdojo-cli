import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { gitOutput } from "../../../src/shared/git.js";
import type * as GitNetwork from "../../../src/shared/git-network.js";
import type * as RegisterBranch from "../../../src/shared/register-branch.js";
import { fetchSyncBranch } from "../../../src/shared/register-merge.js";

const afterFetch = vi.hoisted(() => ({ run: undefined as undefined | (() => void) }));
vi.mock("../../../src/shared/git-network.js", async (importOriginal) => {
  const actual = await importOriginal<typeof GitNetwork>();
  return {
    ...actual,
    syncRemoteGitOutput: (...args: Parameters<typeof actual.syncRemoteGitOutput>) => {
      const output = actual.syncRemoteGitOutput(...args);
      if (args[1][0] === "fetch") afterFetch.run?.();
      return output;
    },
  };
});
vi.mock("../../../src/shared/register-branch.js", async (importOriginal) => ({
  ...(await importOriginal<typeof RegisterBranch>()),
  withSyncRepositoryLockSync: (_target: unknown, operation: () => unknown) => operation(),
}));

// PJR-JQYA: エディタの自動の fetch はロックを取らずに FETCH_HEAD を書き換える。
describe("fetchSyncBranch next to another fetch", () => {
  let parent: string;
  let repo: string;

  beforeEach(() => {
    parent = mkdtempSync(join(tmpdir(), "specdojo-fetch-sync-"));
    repo = join(parent, "repo");
    mkdirSync(repo);
    gitOutput(parent, ["init", "-q", "--bare", "remote.git"]);
    gitOutput(repo, ["init", "-q", "-b", "main"]);
    gitOutput(repo, ["remote", "add", "origin", join(parent, "remote.git")]);
    gitOutput(repo, ["commit", "-q", "--allow-empty", "-m", "main"]);
    gitOutput(repo, ["checkout", "-q", "-b", "sync/register"]);
    gitOutput(repo, ["commit", "-q", "--allow-empty", "-m", "register"]);
    gitOutput(repo, ["push", "-q", "origin", "main", "sync/register"]);
  });

  afterEach(() => {
    afterFetch.run = undefined;
    rmSync(parent, { recursive: true, force: true });
  });

  it("returns the head of the sync branch even when FETCH_HEAD is overwritten", () => {
    const main = gitOutput(repo, ["rev-parse", "main"]).trim();
    const register = gitOutput(repo, ["rev-parse", "sync/register"]).trim();
    const refs = gitOutput(repo, ["for-each-ref"]);
    afterFetch.run = () =>
      writeFileSync(join(repo, ".git", "FETCH_HEAD"), `${main}\t\tbranch 'main' of origin\n`);

    const head = fetchSyncBranch({
      repoRoot: repo,
      remote: "origin",
      branch: "sync/register",
      fetchTimeoutSeconds: 60,
    } as RegisterBranch.RegisterBranchTarget);

    expect(head).toBe(register);
    expect(gitOutput(repo, ["for-each-ref"])).toBe(refs);
  });
});
