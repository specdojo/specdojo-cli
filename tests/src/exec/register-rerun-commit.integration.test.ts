import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  registerProductMessage,
  resolveRerunCommitPlan,
} from "../../../src/exec/register-product-message.js";
import { gitEnvironment } from "../../../src/shared/git-environment.js";
import type { SpecDojoRepoConfig } from "../../../src/shared/specdojo-config.js";

// PJR-AHZK: 流し直しの commit を実際のリポジトリで作り、`git rebase -i --autosquash` で
// 同じ項目の最初の commit に畳めることを、integration_strategy の形ごとに確かめる。

const PROJECT = "prj-0001";
const ITEM = { id: "PJR-Z7GX", title: "Add feature", type: "todo" };
const TRAILER = `Refs: ${PROJECT}:${ITEM.id}`;
const FIRST_BODY = "Why the feature is needed.";
const RERUN_BODY = "Fix the review finding.";

const dirs: string[] = [];
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function git(cwd: string, ...args: string[]): string {
  // Non-interactive `rebase -i`: accept the generated todo list and messages as they are.
  const env = { ...gitEnvironment(), GIT_SEQUENCE_EDITOR: ":", GIT_EDITOR: ":" };
  return execFileSync("git", args, { cwd, encoding: "utf8", env }).trim();
}

function initRepo(): string {
  const dir = mkdtempSync(join(tmpdir(), "specdojo-rerun-commit-"));
  dirs.push(dir);
  git(dir, "init", "-b", "develop");
  writeFileSync(join(dir, "README.md"), "# app\n", "utf8");
  git(dir, "add", "README.md");
  git(dir, "commit", "-m", "chore: initial");
  return dir;
}

const repoConfig = (rerun?: SpecDojoRepoConfig["rerun_commit"]): SpecDojoRepoConfig => ({
  name: "app",
  path: "../app",
  commit_subject_template: "{type}: {title}",
  commit_body: true,
  ...(rerun ? { rerun_commit: rerun } : {}),
});

function commitWithMessage(dir: string, message: string): void {
  const file = join(dir, ".git", "SPECDOJO_TEST_MSG");
  writeFileSync(file, message, "utf8");
  git(dir, "commit", "-q", "-F", file);
}

/** Run one integration of the item, using the given strategy, and return the commit message. */
function integrateRun(
  dir: string,
  run: number,
  strategy: "merge" | "ff",
  config: SpecDojoRepoConfig,
  body: string,
): string {
  const branch = `exec/${PROJECT}-${ITEM.id}`;
  git(dir, "switch", "-q", "-c", branch, "develop");
  writeFileSync(join(dir, "feature.txt"), `run ${run}\n`, "utf8");
  git(dir, "add", "feature.txt");
  const message = messageFor(dir, config, body);
  commitWithMessage(dir, message);
  git(dir, "switch", "-q", "develop");
  git(
    dir,
    "merge",
    "-q",
    strategy === "ff" ? "--ff-only" : "--no-ff",
    "-m",
    `Merge ${branch}`,
    branch,
  );
  git(dir, "branch", "-q", "-D", branch);
  return message;
}

function messageFor(dir: string, config: SpecDojoRepoConfig, body: string): string {
  const plan = resolveRerunCommitPlan({
    repoPath: dir,
    projectId: PROJECT,
    itemId: ITEM.id,
    repoConfig: config,
  });
  return registerProductMessage({
    projectId: PROJECT,
    item: ITEM,
    repoConfig: config,
    product: {
      name: "app",
      repoRoot: dir,
      path: dir,
      branch: `exec/${PROJECT}-${ITEM.id}`,
      integrationBranch: "develop",
      created: true,
    },
    kind: "commit",
    priorCommitCount: plan.shape === "first" ? 0 : plan.priorCommitCount,
    fixupOf: plan.shape === "fixup" ? plan.fixupOf : undefined,
    body,
  });
}

/** Fold the item's commits on a PR branch cut from develop, as the user does before a PR. */
function autosquashOntoBase(dir: string, base: string): string[] {
  git(dir, "switch", "-q", "-c", "pr", "develop");
  git(dir, "rebase", "-q", "-i", "--autosquash", base);
  return git(dir, "log", "--format=%s", `${base}..HEAD`).split("\n").filter(Boolean);
}

describe("rerun_commit with real repositories", () => {
  it("keeps the (run N) subject when rerun_commit is omitted", () => {
    const dir = initRepo();
    integrateRun(dir, 1, "ff", repoConfig(), FIRST_BODY);
    const second = integrateRun(dir, 2, "ff", repoConfig(), RERUN_BODY);
    expect(second.split("\n")[0]).toBe("feat: Add feature (run 2)");
  });

  it.each(["ff", "merge"] as const)(
    "folds fixup! commits into the first commit with %s integration",
    (strategy) => {
      const dir = initRepo();
      const base = git(dir, "rev-parse", "HEAD");
      const config = repoConfig("fixup");
      const first = integrateRun(dir, 1, strategy, config, FIRST_BODY);
      const second = integrateRun(dir, 2, strategy, config, RERUN_BODY);
      const third = integrateRun(dir, 3, strategy, config, RERUN_BODY);

      expect(first).toBe(`feat: Add feature\n\n${FIRST_BODY}\n\n${TRAILER}`);
      // Every rerun points at the first commit, keeps its own body, and keeps the trailer.
      for (const rerun of [second, third]) {
        expect(rerun).toBe(`fixup! feat: Add feature\n\n${RERUN_BODY}\n\n${TRAILER}`);
      }
      const developTree = git(dir, "rev-parse", "develop^{tree}");

      // Without --rebase-merges, the rebase drops the merge commits of `merge` integration and
      // folds the fixups across them; the result keeps the final tree.
      expect(autosquashOntoBase(dir, base)).toEqual(["feat: Add feature"]);
      expect(git(dir, "rev-parse", "HEAD^{tree}")).toBe(developTree);
      expect(git(dir, "log", "-1", "--format=%B")).toBe(
        `feat: Add feature\n\n${FIRST_BODY}\n\n${TRAILER}`,
      );
      // Develop itself is not rewritten.
      expect(git(dir, "log", "--no-merges", "--format=%s", "develop")).toContain(
        "fixup! feat: Add feature",
      );
    },
  );

  it("folds a fixup! commit added on a retained branch-only exec branch", () => {
    const dir = initRepo();
    const base = git(dir, "rev-parse", "HEAD");
    const config = repoConfig("fixup");
    const branch = `exec/${PROJECT}-${ITEM.id}`;
    git(dir, "switch", "-q", "-c", branch, "develop");
    writeFileSync(join(dir, "feature.txt"), "run 1\n", "utf8");
    git(dir, "add", "feature.txt");
    commitWithMessage(dir, messageFor(dir, config, FIRST_BODY));
    // A resumed run commits again on the retained branch, which is never merged into develop.
    writeFileSync(join(dir, "feature.txt"), "run 2\n", "utf8");
    git(dir, "add", "feature.txt");
    const second = messageFor(dir, config, RERUN_BODY);
    commitWithMessage(dir, second);
    expect(second.split("\n")[0]).toBe("fixup! feat: Add feature");

    git(dir, "rebase", "-q", "-i", "--autosquash", base);
    expect(git(dir, "log", "--format=%s", `${base}..HEAD`)).toBe("feat: Add feature");
    expect(git(dir, "show", "HEAD:feature.txt")).toBe("run 2");

    // A fresh run cut from develop does not see the unmerged branch: it is a first commit.
    git(dir, "switch", "-q", "develop");
    expect(
      resolveRerunCommitPlan({
        repoPath: dir,
        projectId: PROJECT,
        itemId: ITEM.id,
        repoConfig: config,
      }),
    ).toEqual({ shape: "first" });
  });

  it("falls back to the (run N) subject with a reason when the first commit is gone", () => {
    const dir = initRepo();
    const config = repoConfig("fixup");
    // Only a fixup! commit of the item remains (the original was dropped by a rebase).
    writeFileSync(join(dir, "feature.txt"), "run 2\n", "utf8");
    git(dir, "add", "feature.txt");
    commitWithMessage(dir, `fixup! feat: Add feature\n\n${TRAILER}`);

    const plan = resolveRerunCommitPlan({
      repoPath: dir,
      projectId: PROJECT,
      itemId: ITEM.id,
      repoConfig: config,
    });
    expect(plan).toMatchObject({ shape: "numbered", priorCommitCount: 1 });
    expect(plan.shape === "numbered" && plan.fallbackReason).toMatch(/no first commit/);
    expect(messageFor(dir, config, RERUN_BODY).split("\n")[0]).toBe("feat: Add feature (run 2)");
  });
});
