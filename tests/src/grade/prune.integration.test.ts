import { existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { dump } from "js-yaml";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { validateDeprecatedDocuments } from "../../../src/catalog/build.js";
import { applyGradePrune, planGradePrune } from "../../../src/grade/prune.js";
import { gitOutput } from "../../../src/shared/git.js";
import { writeGradeRunFixture } from "../../helpers/grade-run-fixture.js";

const EXECUTION = "docs/ja/projects/test/execution";
const RESULTS = `${EXECUTION}/grade/results`;
const CRITERIA = `${EXECUTION}/grade/criteria`;
const PIPELINE = `${EXECUTION}/grade/pipeline`;

const originalCwd = process.cwd();
let workspace: string;
let root: string;
let product: string;
const git = (...args: string[]) => gitOutput(product, args).trim();

function write(path: string, content: string): void {
  const absolute = resolve(root, path);
  mkdirSync(dirname(absolute), { recursive: true });
  writeFileSync(absolute, content, "utf8");
}

const markdown = (id: string, status = "draft") =>
  `---\n${dump({ specdojo: { id, type: "project", status } })}---\n\n# Doc\n`;

function record(id: string, path: string, directory = "cli"): string {
  const file = `${RESULTS}/${directory}/${id}.yaml`;
  write(file, dump({ document: id, path }));
  return file;
}

function commit(message: string): void {
  git("add", "-A");
  git("commit", "-m", message);
}

const plan = () => planGradePrune("test");
const judgementOf = (file: string) => plan().find((entry) => entry.record === file);

beforeEach(() => {
  workspace = realpathSync(mkdtempSync(join(tmpdir(), "specdojo-grade-prune-")));
  root = join(workspace, "project");
  product = join(workspace, "product");
  writeGradeRunFixture(root);
  const configPath = join(root, ".specdojo/specdojo.config.json");
  write(
    configPath,
    JSON.stringify({
      version: 1,
      current_project: "test",
      projects: {
        test: {
          project_path: "docs/ja/projects/test",
          execution_path: EXECUTION,
          repos: [
            { name: "cli", path: "../product" },
            { name: "web", path: "../not-checked-out" },
          ],
        },
      },
    }),
  );
  mkdirSync(product);
  git("init", "-b", "main");
  write("../product/docs/ja/kept.md", markdown("kept"));
  write("../product/docs/ja/old.md", markdown("deleted"));
  write("../product/docs/ja/retired.md", markdown("retired", "deprecated"));
  write("../product/docs/ja/before.md", markdown("renamed"));
  commit("initial");
  process.chdir(root);
});

afterEach(() => {
  process.chdir(originalCwd);
  rmSync(workspace, { recursive: true, force: true });
});

describe("grade prune", () => {
  it("削除・廃止した文書の記録だけを消し、一覧の段階では消さない", () => {
    const kept = record("kept", "../product/docs/ja/kept.md");
    const deleted = record("deleted", "../product/docs/ja/old.md");
    const retired = record("retired", "../product/docs/ja/retired.md");
    const criteria = `${CRITERIA}/old-0123456789-done-criteria.yaml`;
    write(criteria, dump({ document: "deleted", path: "../product/docs/ja/old.md" }));
    const state = `${PIPELINE}/old-0123456789ab.json`;
    write(state, JSON.stringify({ document: "../product/docs/ja/old.md", document_id: "deleted" }));
    rmSync(join(product, "docs/ja/old.md"));
    commit("delete");

    const entries = plan();

    expect(entries.map((entry) => [entry.record, entry.action, entry.reason])).toEqual([
      [deleted, "remove", "missing"],
      [retired, "remove", "deprecated"],
      [criteria, "remove", "missing"],
      [state, "remove", "missing"],
    ]);
    expect(existsSync(join(root, deleted))).toBe(true);

    expect(applyGradePrune(entries)).toBe(4);

    for (const file of [deleted, retired, criteria, state]) {
      expect(existsSync(join(root, file))).toBe(false);
    }
    expect(existsSync(join(root, kept))).toBe(true);
  });

  it("別のブランチで名前を変えた文書の記録は残す", () => {
    git("switch", "-c", "feature");
    git("mv", "docs/ja/before.md", "docs/ja/after.md");
    commit("rename");
    git("switch", "main");
    const file = record("renamed", "../product/docs/ja/after.md");
    // The id still exists here under the old name, so look at a document only the branch has.
    rmSync(join(product, "docs/ja/before.md"));
    commit("delete");

    expect(judgementOf(file)).toMatchObject({ action: "keep", reason: "other-checkout" });
  });

  it("別の作業ツリーで名前を変えただけの文書の記録は残す", () => {
    const other = join(workspace, "product-task");
    git("worktree", "add", "-b", "task", other);
    write("../product-task/docs/ja/new.md", markdown("new"));
    const file = record("new", "../product/docs/ja/new.md");

    expect(judgementOf(file)).toMatchObject({ action: "keep", reason: "other-checkout" });
  });

  it("今の履歴で消した文書は、遅れたブランチに残っていても消せる", () => {
    git("branch", "behind");
    rmSync(join(product, "docs/ja/old.md"));
    commit("delete");
    const file = record("deleted", "../product/docs/ja/old.md");

    expect(judgementOf(file)).toMatchObject({ action: "remove", reason: "missing" });
  });

  it("今の作業ツリーで場所を移した文書の記録は残す", () => {
    git("mv", "docs/ja/before.md", "docs/ja/moved.md");
    commit("move");
    const file = record("renamed", "../product/docs/ja/before.md");

    expect(judgementOf(file)).toMatchObject({ action: "keep", reason: "moved" });
  });

  it("同じ場所で ID を変えた文書の古い記録は消せる", () => {
    write("../product/docs/ja/kept.md", markdown("kept-renamed"));
    commit("rename id");
    const file = record("kept", "../product/docs/ja/kept.md");

    expect(judgementOf(file)).toMatchObject({ action: "remove", reason: "missing" });
  });

  it("手元にないリポジトリと宣言のないリポジトリの記録は対象にしない", () => {
    const missing = record("gone", "../not-checked-out/docs/gone.md", "web");
    const outside = record("outside", "../elsewhere/docs/outside.md", ".");
    const undeclared = record("undeclared", "../elsewhere/docs/undeclared.md", "old-repo");

    for (const file of [missing, outside.replace("/./", "/"), undeclared]) {
      expect(judgementOf(file)).toMatchObject({
        action: "keep",
        reason: "repository-not-found",
      });
    }
  });

  it("廃止した文書を指すカタログの項目を警告する", () => {
    write(
      "catalog/dct-guide.yaml",
      dump({
        id: "test:dct-guide",
        project_id: "test",
        groups: [
          {
            title: "Guide",
            deliverables: [
              { local_id: "kept", name: "Kept", kind: "work", path: "cli:docs/ja/kept.md" },
              { local_id: "retired", name: "R", kind: "work", path: "cli:docs/ja/retired.md" },
              { local_id: "trashed", name: "T", kind: "generated", path: "docs/ja/trash/t.md" },
            ],
          },
        ],
      }),
    );

    const { warnings } = validateDeprecatedDocuments(join(root, "catalog"), root, {
      repos: [{ name: "cli", path: "../product" }],
    });

    expect(warnings).toHaveLength(2);
    expect(warnings.join("\n")).toContain("retired: ");
    expect(warnings.join("\n")).toContain("trashed: ");
  });
});
