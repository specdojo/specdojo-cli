import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  captureReviewSubjects,
  changedReviewSubjectReason,
  changedReviewSubjects,
  recordChangedDuringReview,
  withWorktreeReviewSubjects,
} from "../../../src/exec/review-subject.js";
import { gitOutput } from "../../../src/shared/git.js";

const PROJECT = "prj-0001";
const DOC = "docs/a.md";
const OTHER = "docs/b.md";
const PRODUCT_DOC = "app1:docs/c.md";

let parent: string;
let root: string;
let worktree: string;

function write(path: string, content: string): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content, "utf8");
}

function writeConfig(directory: string): void {
  write(
    join(directory, ".specdojo", "specdojo.config.json"),
    JSON.stringify({
      version: 1,
      projects: { [PROJECT]: { repos: [{ name: "app1", path: "../app1" }] } },
    }),
  );
}

// <parent>/main と <parent>/app1 が統合先、<parent>/wt/T/ の project と app1 が task worktree。
beforeEach(() => {
  parent = mkdtempSync(join(tmpdir(), "specdojo-review-subject-"));
  root = join(parent, "main");
  worktree = join(parent, "wt", "T", "project");
  const gitdir = join(root, ".git", "worktrees", "project");
  write(join(gitdir, "HEAD"), "ref: refs/heads/exec/T\n");
  write(join(worktree, ".git"), `gitdir: ${gitdir}\n`);
  for (const directory of [root, worktree]) {
    writeConfig(directory);
    write(join(directory, DOC), "# A\n");
    write(join(directory, OTHER), "# B\n");
  }
  for (const directory of [join(parent, "app1"), join(parent, "wt", "T", "app1")]) {
    write(join(directory, "docs/c.md"), "# C\n");
  }
});

afterEach(() => {
  rmSync(parent, { recursive: true, force: true });
});

function context(directory: string): { projectId: string; executionPath: string } {
  return { projectId: PROJECT, executionPath: join(directory, "execution") };
}

function start(): ReturnType<typeof withWorktreeReviewSubjects> {
  return withWorktreeReviewSubjects(
    captureReviewSubjects([DOC, OTHER, PRODUCT_DOC], root, context(root)),
    worktree,
    context(worktree),
  );
}

function changes(subjects: ReturnType<typeof start>): ReturnType<typeof changedReviewSubjects> {
  return changedReviewSubjects(
    subjects,
    {
      integration: { rootDir: root, executionPath: join(root, "execution") },
      worktree: { rootDir: worktree, executionPath: join(worktree, "execution") },
    },
    PROJECT,
  );
}

describe("changedReviewSubjects", () => {
  it("finds no change when the review writes only its result and records", () => {
    const subjects = start();
    write(join(worktree, "execution/runs/schedule/T/run/result.md"), "# Review\n");

    expect(changes(subjects)).toEqual([]);
  });

  it("does not count a line ending change, like the content_hash of a grade", () => {
    const subjects = start();
    write(join(root, DOC), "# A\r\n");

    expect(changes(subjects)).toEqual([]);
  });

  it("names every changed subject and the checkout that changed", () => {
    const subjects = start();
    write(join(root, OTHER), "# B changed\n");
    write(join(worktree, DOC), "# A changed\n");

    expect(changes(subjects)).toEqual([
      { path: DOC, checkout: "worktree" },
      { path: OTHER, checkout: "integration" },
    ]);
  });

  it("compares a product repository in its main checkout and in its task worktree", () => {
    const subjects = start();
    write(join(parent, "app1", "docs/c.md"), "# C changed\n");
    write(join(parent, "wt", "T", "app1", "docs/c.md"), "# C edited\n");

    expect(changes(subjects)).toEqual([
      { path: PRODUCT_DOC, checkout: "integration" },
      { path: PRODUCT_DOC, checkout: "worktree" },
    ]);
  });

  it("treats a subject deleted during the review as changed, but not one missing from the start", () => {
    const subjects = [
      ...start(),
      ...captureReviewSubjects(["docs/missing.md"], root, context(root)),
    ];
    rmSync(join(root, DOC));

    expect(changes(subjects)).toEqual([{ path: DOC, checkout: "integration" }]);
  });

  it("compares the tracked and new files of a directory without ignored files and records", () => {
    const repo = join(parent, "single");
    write(join(repo, "docs/a.md"), "# A\n");
    write(join(repo, ".gitignore"), "dist\n");
    gitOutput(repo, ["init"]);
    const executionPath = join(repo, "docs/execution");
    const subjects = captureReviewSubjects(["docs"], repo, { projectId: undefined, executionPath });
    const compare = (): ReturnType<typeof changedReviewSubjects> =>
      changedReviewSubjects(subjects, { integration: { rootDir: repo, executionPath } }, undefined);

    expect(subjects[0]?.integration).toMatch(/^[0-9a-f]{64}$/);
    write(join(repo, "docs/dist/out.js"), "built\n");
    write(join(executionPath, "result.md"), "# Review\n");
    expect(compare()).toEqual([]);

    write(join(repo, "docs/new.md"), "# New\n");
    expect(compare()).toEqual([{ path: "docs", checkout: "integration" }]);
  });
});

describe("withWorktreeReviewSubjects on resume", () => {
  it("keeps the recorded start when the worktree still holds the previous content", () => {
    const recorded = start();
    write(join(root, DOC), "# A changed\n");

    const resumed = withWorktreeReviewSubjects(
      captureReviewSubjects([DOC], root, context(root)),
      worktree,
      context(worktree),
      recorded,
    );

    expect(changes(resumed)).toEqual([{ path: DOC, checkout: "integration" }]);
  });

  it("starts again from the new content when the worktree has taken it in", () => {
    const recorded = start();
    for (const directory of [root, worktree]) write(join(directory, DOC), "# A changed\n");

    const resumed = withWorktreeReviewSubjects(
      captureReviewSubjects([DOC], root, context(root)),
      worktree,
      context(worktree),
      recorded,
    );

    expect(changes(resumed)).toEqual([]);
  });
});

describe("recordChangedDuringReview", () => {
  it("replaces the verdict and keeps the reason with the next action in the result", () => {
    const resultPath = join(parent, "result.md");
    const reason = changedReviewSubjectReason(
      [{ path: DOC, checkout: "integration" }],
      "run the review again from the start",
    );
    writeFileSync(
      resultPath,
      "# Review\n\n- verdict: complete\n\n## 4. approach に応じた確認\n\nOK\n",
      "utf8",
    );

    recordChangedDuringReview(resultPath, reason);

    const actual = readFileSync(resultPath, "utf8");
    expect(actual).toContain(reason);
    expect(actual).toMatch(/^- verdict: changed-during-review$/m);
    expect(actual).not.toMatch(/^- verdict: complete$/m);
    expect(reason).toContain(
      "docs/a.md (integration checkout); need=run the review again from the start",
    );
  });
});
