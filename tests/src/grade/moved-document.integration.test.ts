import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { dump, load } from "js-yaml";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createGradeWorktreeRuntime } from "../../../src/exec/grade-worktree.js";
import { applyGradeSubmission } from "../../../src/grade/apply.js";
import type { GradeDoneCriterion } from "../../../src/grade/core.js";
import {
  gradePipelineStatePath,
  recordGradePipelineStage,
} from "../../../src/grade/pipeline-state.js";
import { runGrade, type GradeRunOptions } from "../../../src/grade/run.js";
import { loadViewpoints } from "../../../src/grade/targets.js";
import type { GradeAgentRuntime } from "../../../src/shared/agent-plan.js";
import { gitOutput } from "../../../src/shared/git.js";
import { GRADE_RUN_MARKERS, writeGradeRunFixture } from "../../helpers/grade-run-fixture.js";

// PJR-93C8: 完了条件の詳細はパスから名前を決めるため、文書を移すと同じ ID のファイルが 2 件になり、
// 表示ページの組み立てが止まっていた。
const entry = resolve("src/specdojo.ts");
const tsxLoader = resolve("node_modules/tsx/dist/loader.mjs");
const EXECUTION = "docs/ja/projects/test/execution";
const CRITERIA = `${EXECUTION}/grade/criteria`;
const RESULTS = `${EXECUTION}/grade/results`;
const OLD = "docs/ja/product/guide.md";
const DONE_CRITERIA_MARKERS =
  "[DONE_CRITERIA]\nDC-001: satisfied: 手順がある。\n[END DONE_CRITERIA]\n";
const definitions: GradeDoneCriterion[] = [
  { id: "DC-001", text: "手順がある", roles: ["QE"], viewpoint: "vp-content" },
];

const originalCwd = process.cwd();
let workspace: string;
let root: string;
const git = (...args: string[]) => gitOutput(root, args).trim();

const runtime: GradeAgentRuntime = {
  executePlan: async () => ({
    actor: "grader",
    command: "test",
    execution: {
      result: "success",
      exitCode: 0,
      stdout: GRADE_RUN_MARKERS + DONE_CRITERIA_MARKERS,
      stderr: "",
    },
  }),
  resolveActor: () => "grader",
  worktree: createGradeWorktreeRuntime({
    installDependencies: () => undefined,
    generateArtifacts: () => undefined,
  }),
};

function write(path: string, content: string): void {
  const absolute = resolve(root, path);
  mkdirSync(dirname(absolute), { recursive: true });
  writeFileSync(absolute, content, "utf8");
}

const markdown = (id?: string) =>
  `---\n${dump({ specdojo: { ...(id ? { id } : {}), type: "project", status: "draft", rulebook: "none" } })}---\n\n# Guide\n\nContent to grade.\n`;

function writeCatalog(basePath: string): void {
  write(
    "catalog/dct-guide.yaml",
    dump({
      id: "test:dct-guide",
      type: "project",
      status: "draft",
      rulebook: "none",
      base_path: basePath,
      groups: [
        {
          title: "Guide",
          deliverables: [
            {
              local_id: "guide",
              name: "Guide",
              kind: "work",
              path: "guide.md",
              rulebook: "none",
              done_criteria: definitions.map(({ text, roles, viewpoint }) => ({
                text,
                roles,
                viewpoint,
              })),
            },
          ],
        },
      ],
    }),
  );
}

function move(from: string, to: string): void {
  mkdirSync(dirname(resolve(root, to)), { recursive: true });
  renameSync(resolve(root, from), resolve(root, to));
}

function buildYamlPages(): { status: number | null; output: string } {
  const result = spawnSync(
    process.execPath,
    ["--import", tsxLoader, entry, "build", "--only", "yaml-pages"],
    { cwd: root, encoding: "utf8" },
  );
  return { status: result.status, output: `${result.stdout}${result.stderr}` };
}

const criteriaFiles = () =>
  readdirSync(join(root, CRITERIA)).filter((name) => name.endsWith(".yaml"));
const detail = (name: string) =>
  load(readFileSync(join(root, CRITERIA, name), "utf8")) as Record<string, unknown>;

function apply(path: string): Promise<string[]> {
  return applyGradeSubmission({
    submission: {
      rubric: "grade-rubric-v1",
      documents: [
        {
          path,
          viewpoints: [{ id: "vp-content", level: 4 }],
          done_criteria: [{ id: "DC-001", status: "satisfied" }],
        },
      ],
    },
    viewpoints: loadViewpoints("test"),
    target: "deliverable",
    project: "test",
    gradedBy: "grader",
    doneCriteriaByPath: new Map([[path, definitions]]),
    criteriaDirectory: CRITERIA,
    resultsDirectory: RESULTS,
  });
}

beforeEach(() => {
  workspace = realpathSync(mkdtempSync(join(tmpdir(), "specdojo-grade-moved-")));
  root = join(workspace, "project");
  writeGradeRunFixture(root);
  const configPath = join(root, ".specdojo/specdojo.config.json");
  const config = JSON.parse(readFileSync(configPath, "utf8"));
  config.projects.test.execution_path = EXECUTION;
  config.projects.test.repos = [
    { name: "cli", path: "../product-cli" },
    { name: "web", path: "../product-web" },
  ];
  writeFileSync(configPath, JSON.stringify(config));
  for (const repo of ["product-cli", "product-web"]) mkdirSync(join(workspace, repo));
  write(".gitignore", "**/generated/\n**/.locks/\n");
  process.chdir(root);
  vi.spyOn(process.stdout, "write").mockImplementation(() => true);
});

afterEach(() => {
  process.chdir(originalCwd);
  vi.restoreAllMocks();
  rmSync(workspace, { recursive: true, force: true });
});

describe("移した文書の採点", () => {
  const destinations = [
    { name: "同じリポジトリ", path: "docs/ja/moved/guide.md", base: "docs/ja/moved" },
    {
      name: "別のリポジトリ",
      path: "../product-cli/docs/ja/product/guide.md",
      base: "cli:docs/ja/product",
    },
  ];
  it.each(
    destinations.flatMap((destination) =>
      (["in-place", "worktree"] as const).map((execution) => ({ ...destination, execution })),
    ),
  )(
    "$name へ移した後の記録が 1 件になり、削除も同じ commit に入る（$execution）",
    async ({ path, base, execution }) => {
      const options = (runId: string, document: string): GradeRunOptions => ({
        target: "deliverable",
        project: "test",
        paths: [document],
        runId,
        execution,
        commit: true,
      });
      write(OLD, markdown("guide"));
      writeCatalog("docs/ja/product");
      git("init");
      git("add", ".");
      git("commit", "-m", "initial");
      await runGrade(options("before", OLD), runtime);
      const [oldDetail] = criteriaFiles();
      const failed = recordGradePipelineStage({
        target: "deliverable",
        project: "test",
        path: OLD,
        runId: "failed",
        stage: 1,
        stageTotal: 1,
        maxFailures: 3,
        status: "failed",
      });
      expect(failed).toMatchObject({ document: OLD, document_id: "guide" });
      const oldState = gradePipelineStatePath(OLD, "test");
      move(OLD, path);
      writeCatalog(base);
      git("add", "-A");
      git("commit", "-m", "move");

      await runGrade(options("after", path), runtime);
      expect(buildYamlPages()).toMatchObject({ status: 0 });

      const names = criteriaFiles();
      expect(names).toHaveLength(1);
      expect(names).not.toContain(oldDetail);
      expect(detail(names[0]!)).toMatchObject({ id: "guide-grade-criteria", path });
      expect(existsSync(oldState)).toBe(false);
      const isMovedToOtherRepository = base.startsWith("cli:");
      expect(existsSync(join(root, RESULTS, "guide.yaml"))).toBe(!isMovedToOtherRepository);
      const committed = git("show", "--no-renames", "--name-status", "--format=", "HEAD");
      expect(committed.split("\n").sort()).toEqual(
        [
          `A\t${CRITERIA}/${names[0]}`,
          `D\t${CRITERIA}/${oldDetail}`,
          `D\t${oldState.slice(root.length + 1).replaceAll("\\", "/")}`,
          ...(isMovedToOtherRepository
            ? [`A\t${RESULTS}/cli/guide.yaml`, `D\t${RESULTS}/guide.yaml`]
            : [`M\t${RESULTS}/guide.yaml`]),
        ].sort(),
      );
      expect(git("status", "--porcelain")).toBe("");
    },
  );

  it("document_id のない以前の状態は、内容が同じときだけ同じ文書とみなす", () => {
    write(OLD, markdown("guide"));
    const record = (path: string, status: "failed" | "complete") =>
      recordGradePipelineStage({
        target: "deliverable",
        project: "test",
        path,
        runId: "run",
        stage: 1,
        stageTotal: 1,
        maxFailures: 3,
        status,
      });
    record(OLD, "failed");
    const statePath = gradePipelineStatePath(OLD, "test");
    const legacy = JSON.parse(readFileSync(statePath, "utf8"));
    delete legacy.document_id;
    const path = "docs/ja/moved/guide.md";
    move(OLD, path);

    writeFileSync(statePath, JSON.stringify({ ...legacy, content_hash: "0".repeat(64) }));
    record(path, "complete");
    expect(existsSync(statePath)).toBe(true);

    writeFileSync(statePath, JSON.stringify(legacy));
    record(path, "complete");
    expect(existsSync(statePath)).toBe(false);
  });

  it("同じ ID の別の文書が残っていれば、記録を消さず ID も重ねない", async () => {
    const paths = ["../product-cli/docs/guide.md", "../product-web/docs/guide.md"];
    for (const path of paths) write(path, markdown("guide"));

    for (const path of [...paths, ...paths]) await apply(path);

    const details = criteriaFiles().map(detail);
    expect(details.map((item) => item.path).sort()).toEqual(paths);
    expect(new Set(details.map((item) => item.id)).size).toBe(2);
    for (const [repo, path] of [
      ["cli", paths[0]],
      ["web", paths[1]],
    ]) {
      const result = load(readFileSync(join(root, RESULTS, repo!, "guide.yaml"), "utf8"));
      const id = details.find((item) => item.path === path)!.id;
      expect(result).toMatchObject({ path, done_criteria: { detail_ref: id } });
    }
    expect(buildYamlPages()).toMatchObject({ status: 0 });
  });

  it("手元にないリポジトリの文書の記録は消さない", async () => {
    const other = "../product-web/docs/guide.md";
    const path = "../product-cli/docs/guide.md";
    write(other, markdown("guide"));
    write(path, markdown("guide"));
    await apply(other);
    renameSync(join(workspace, "product-web"), join(workspace, "not-checked-out"));

    await apply(path);

    expect(
      criteriaFiles()
        .map((name) => detail(name).path)
        .sort(),
    ).toEqual([path, other]);
    expect(existsSync(join(root, RESULTS, "web/guide.yaml"))).toBe(true);
  });

  it("前の場所に別の文書を置いて採点しても、移した文書の記録を上書きしない", async () => {
    write(OLD, markdown("guide"));
    await apply(OLD);
    const path = "docs/ja/moved/guide.md";
    move(OLD, path);
    write(OLD, markdown("replacement"));

    await apply(OLD);

    expect(
      criteriaFiles()
        .map((name) => detail(name).document)
        .sort(),
    ).toEqual(["guide", "replacement"]);

    // 移した文書を採点すると空いた名前に戻り、どちらの文書の記録も 1 件ずつになる。
    await apply(path);
    await apply(OLD);
    expect(
      criteriaFiles()
        .map((name) => [detail(name).document, detail(name).path])
        .sort(),
    ).toEqual([
      ["guide", path],
      ["replacement", OLD],
    ]);
  });

  it("文書に ID がなければエラーで止まり、記録を変えない", async () => {
    write(OLD, markdown("guide"));
    await apply(OLD);
    const before = criteriaFiles();
    const path = "docs/ja/moved/guide.md";
    move(OLD, path);
    write(path, markdown());

    await expect(apply(path)).rejects.toThrow(/specdojo\.id is required/);

    expect(criteriaFiles()).toEqual(before);
    expect(existsSync(join(root, RESULTS, "guide.yaml"))).toBe(true);
  });
});
