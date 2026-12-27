import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { productCommitSubjectRequests } from "../../../src/exec/product-commit-subject.js";
import { registerProductCommitMessage } from "../../../src/exec/register-product-message.js";
import type { ProductWorktree } from "../../../src/exec/worktree.js";
import { gitEnvironment } from "../../../src/shared/git-environment.js";
import type { SpecDojoRepoConfig } from "../../../src/shared/specdojo-config.js";

// PJR-5VSS: 同じ項目を流し直したときの題名を、実際のリポジトリの履歴に対して確かめる。

const PROJECT = "prj-0001";
const ITEM = { id: "PJR-Z7GX", title: "Add feature", type: "todo" };
const TRAILER = `Refs: ${PROJECT}:${ITEM.id}`;

const dirs: string[] = [];
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function git(cwd: string, ...args: string[]): string {
  return execFileSync("git", args, { cwd, encoding: "utf8", env: gitEnvironment() }).trim();
}

function initRepo(name = "app"): ProductWorktree {
  const dir = mkdtempSync(join(tmpdir(), "specdojo-commit-subject-"));
  dirs.push(dir);
  git(dir, "init", "-b", "develop");
  git(dir, "commit", "-q", "--allow-empty", "-m", "chore: initial");
  return {
    name,
    repoRoot: dir,
    path: dir,
    branch: "feature/topic",
    integrationBranch: "develop",
    created: true,
  };
}

/** Commit one run of the item and return its subject and the notes for the run record. */
function run(
  product: ProductWorktree,
  reportedSubject: string | undefined,
  config: Partial<SpecDojoRepoConfig> = {},
): { subject: string; notes: string[] } {
  const { message, notes } = registerProductCommitMessage({
    projectId: PROJECT,
    item: ITEM,
    repoConfig: { name: product.name, path: "../app", ...config },
    product,
    reportedSubject,
  });
  const file = join(product.path, ".git", "SPECDOJO_TEST_MSG");
  writeFileSync(file, message, "utf8");
  git(product.path, "commit", "-q", "--allow-empty", "-F", file);
  expect(message.endsWith(`\n\n${TRAILER}`)).toBe(true);
  return { subject: git(product.path, "log", "-1", "--format=%s"), notes };
}

const runs = (reports: Array<string | undefined>, config?: Partial<SpecDojoRepoConfig>) => {
  const product = initRepo();
  return reports.map((report) => run(product, report, config));
};

describe("product commit subjects over four runs", () => {
  it("uses each different subject without a run number", () => {
    const results = runs(["Add parser", "Handle blanks", "Speed up lookup", "Fix a typo"]);
    expect(results.map(({ subject }) => subject)).toEqual([
      "feat: Add parser",
      "feat: Handle blanks",
      "feat: Speed up lookup",
      "feat: Fix a typo",
    ]);
    expect(results.flatMap(({ notes }) => notes)).toEqual([]);
  });

  it("numbers a repeated subject", () => {
    expect(runs(Array(4).fill("Add parser")).map(({ subject }) => subject)).toEqual([
      "feat: Add parser",
      "feat: Add parser (run 2)",
      "feat: Add parser (run 3)",
      "feat: Add parser (run 4)",
    ]);
  });

  const itemTitles = [
    "feat: Add feature",
    "feat: Add feature (run 2)",
    "feat: Add feature (run 3)",
    "feat: Add feature (run 4)",
  ];

  it("falls back to the item title without a report, with a reason", () => {
    const results = runs([undefined, undefined, undefined, undefined]);
    expect(results.map(({ subject }) => subject)).toEqual(itemTitles);
    for (const { notes } of results) expect(notes.join()).toMatch(/reported no subject/);
  });

  it("falls back to the item title for unusable reports, with a reason", () => {
    const results = runs(["Close PJR-Z7GX", "One\nTwo", "x".repeat(95), "feat:"]);
    expect(results.map(({ subject }) => subject)).toEqual(itemTitles);
    const reasons = [/register ID/, /several lines/, /101 characters/, /empty/];
    results.forEach(({ notes }, index) => expect(notes.join()).toMatch(reasons[index]!));
  });

  it("keeps the earlier shape with commit_subject_source: item, without notes", () => {
    const results = runs(["A", "B", "C", "D"], { commit_subject_source: "item" });
    expect(results.map(({ subject }) => subject)).toEqual(itemTitles);
    expect(results.flatMap(({ notes }) => notes)).toEqual([]);
  });

  it("keeps fixup! subjects pointing at the first commit", () => {
    expect(
      runs(["Add parser", "Handle blanks", undefined, "Close PJR-Z7GX"], {
        rerun_commit: "fixup",
      }),
    ).toEqual([
      { subject: "feat: Add parser", notes: [] },
      ...Array(3).fill({ subject: "fixup! feat: Add parser", notes: [] }),
    ]);
  });
});

describe("registerProductCommitMessage", () => {
  it("applies the template and keeps the subject when commit_body is false", () => {
    const [first] = runs(["Add parser"], {
      commit_subject_template: "exec(register {id}): {title}",
      commit_body: false,
    });
    expect(first?.subject).toBe("exec(register PJR-Z7GX): Add parser");
  });

  it("skips a run number that is already used after a squash", () => {
    const product = initRepo();
    for (const subject of ["feat: Add parser", "feat: Add parser (run 3)"]) {
      git(product.path, "commit", "-q", "--allow-empty", "-m", `${subject}\n\n${TRAILER}`);
    }
    expect(run(product, "Add parser").subject).toBe("feat: Add parser (run 4)");
  });

  it("does not number a subject that only another item or an unmerged branch has", () => {
    const product = initRepo();
    git(
      product.path,
      "commit",
      "-q",
      "--allow-empty",
      "-m",
      "feat: Add parser\n\nRefs: x:PJR-AAAA",
    );
    git(product.path, "switch", "-q", "-c", "feature/old");
    git(product.path, "commit", "-q", "--allow-empty", "-m", `feat: Add parser\n\n${TRAILER}`);
    git(product.path, "switch", "-q", "develop");
    expect(run(product, "Add parser").subject).toBe("feat: Add parser");
  });

  it("allows an internal term only when a commit subject of the repository has it", () => {
    const product = initRepo();
    const commit = (message: string) =>
      git(product.path, "commit", "-q", "--allow-empty", "-m", message);
    commit("feat: add search\n\nMade with SpecDojo.");
    expect(run(product, "Speed up specdojo search").notes.join()).toMatch(/internal term/);
    commit("docs: describe SpecDojo commands");
    expect(run(product, "Speed up specdojo search")).toEqual({
      subject: "feat: Speed up specdojo search",
      notes: [],
    });
    commit("chore: mention PJR-Z7GX");
    expect(run(product, "Finish PJR-Z7GX").notes.join()).toMatch(/register ID/);
  });

  it("decides each of two repositories against its own history", () => {
    const [app1, app2] = [initRepo("app1"), initRepo("app2")];
    run(app1, "Add parser");
    expect(run(app1, "Add parser").subject).toBe("feat: Add parser (run 2)");
    expect(run(app2, "Add parser").subject).toBe("feat: Add parser");
    expect(
      productCommitSubjectRequests({
        products: [app1, app2],
        repos: [{ name: "app2", path: "../app2", commit_subject_source: "item" }],
        projectId: PROJECT,
        itemId: ITEM.id,
      }),
    ).toEqual([
      { name: "app1", previousSubjects: ["feat: Add parser (run 2)", "feat: Add parser"] },
    ]);
  });
});
