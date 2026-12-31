import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { recentCommitSubjects } from "../../../src/exec/product-commit-language.js";
import {
  registerProductCommitMessage,
  resolveRerunCommitPlan,
} from "../../../src/exec/register-product-message.js";
import { ownRepositoryCheck } from "../../../src/shared/commit-refs.js";
import { gitOutput } from "../../../src/shared/git.js";

// PJR-PAA8: プロジェクトの記帳から自分のリポジトリの値を知り、プロダクトの履歴の 3 つの形の `Refs:`
// を同じ項目として数え、別のリポジトリの値が付いた commit を数えないことを、実際の履歴で確かめる。

const PROJECT = "prj-0001";
const ITEM = { id: "PJR-AAAA", title: "Add feature", type: "todo" };
const OWN = `Refs: a1b2c3/${PROJECT}:${ITEM.id}`;
const FOREIGN = `Refs: zzzzzz/${PROJECT}:${ITEM.id}`;
const RECORD = `docs(register ${ITEM.id}): start\n\nRegister-Event: start\n${OWN}`;

const dirs: string[] = [];
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function commit(repo: string, message: string): void {
  gitOutput(repo, ["commit", "-q", "--allow-empty", "-m", message]);
}

/** A repository whose commits have the messages, oldest first. */
function initRepo(...messages: string[]): string {
  const dir = mkdtempSync(join(tmpdir(), "specdojo-commit-refs-"));
  dirs.push(dir);
  gitOutput(dir, ["init", "-q", "-b", "develop"]);
  for (const message of messages) commit(dir, message);
  return dir;
}

function plan(repoPath: string, projectRoot: string | undefined, rerun?: "fixup") {
  return resolveRerunCommitPlan({
    repoPath,
    projectId: PROJECT,
    itemId: ITEM.id,
    isOwnRepository: ownRepositoryCheck(projectRoot),
    ...(rerun ? { repoConfig: { rerun_commit: rerun } } : {}),
  });
}

describe("ownRepositoryCheck", () => {
  it("takes the value from the bookkeeping on any branch", () => {
    const project = initRepo("chore: init");
    gitOutput(project, ["switch", "-q", "-c", "records"]);
    commit(project, RECORD);
    gitOutput(project, ["switch", "-q", "develop"]);

    const isOwn = ownRepositoryCheck(project);
    expect([isOwn("a1b2c3"), isOwn("zzzzzz")]).toEqual([true, false]);
  });

  it("accepts no value without bookkeeping that has one", () => {
    // 人が書いた commit は別のリポジトリの項目も指せるため、自分の値の根拠にしない。
    const project = initRepo(
      `docs: x\n\n${FOREIGN}`,
      `docs(register ${ITEM.id}): start\n\nRegister-Event: start\nRefs: ${PROJECT}:${ITEM.id}`,
    );

    expect(ownRepositoryCheck(project)("zzzzzz")).toBe(false);
    expect(ownRepositoryCheck(initRepo())("a1b2c3")).toBe(false);
    expect(ownRepositoryCheck(undefined)("a1b2c3")).toBe(false);
  });
});

describe("product commits of an item with the three forms of Refs", () => {
  it("counts every form, but not a commit of another repository", () => {
    const project = initRepo(RECORD);
    const product = initRepo(
      `feat: elsewhere\n\n${FOREIGN}`,
      `feat: first\n\nRefs: ${ITEM.id}`,
      `feat: second\n\nRefs: ${PROJECT}:${ITEM.id}`,
      `feat: third\n\n${OWN}`,
    );

    expect(plan(product, project)).toEqual({ shape: "numbered", priorCommitCount: 3 });
    expect(plan(product, project, "fixup")).toMatchObject({ fixupOf: "feat: first" });
    // 自分の値が分からなければ、値の付いた commit は数えない。
    expect(plan(product, initRepo())).toEqual({ shape: "numbered", priorCommitCount: 2 });
    expect(plan(initRepo(`feat: x\n\n${FOREIGN}`), project)).toEqual({ shape: "first" });
  });

  it("numbers a rerun after a commit with a value and still writes the current form", () => {
    const project = initRepo(RECORD);
    const path = initRepo(`feat: Add feature\n\n${OWN}`);
    const { message } = registerProductCommitMessage({
      projectId: PROJECT,
      projectRoot: project,
      item: ITEM,
      product: { name: "app", repoRoot: path, path, branch: "exec/x", created: true },
    });

    expect(message).toBe(`feat: Add feature (run 2)\n\nRefs: ${PROJECT}:${ITEM.id}`);
  });

  it("leaves only the item's own commits out of the language samples", () => {
    const project = initRepo(RECORD);
    const product = initRepo(
      "feat: base",
      `feat: elsewhere\n\n${FOREIGN}`,
      `feat: first\n\nRefs: ${ITEM.id}`,
      `feat: third\n\n${OWN}`,
    );

    expect(recentCommitSubjects(product, PROJECT, ITEM.id, ownRepositoryCheck(project))).toEqual([
      "feat: elsewhere",
      "feat: base",
    ]);
  });
});
