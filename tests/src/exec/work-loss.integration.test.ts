import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, dirname, join } from "node:path";
import { Command } from "commander";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { registerExecCommands } from "../../../src/exec/exec.js";
import { mergeProductIntoTarget } from "../../../src/exec/repo-integration.js";
import { taskRecordPaths } from "../../../src/exec/run-records.js";
import {
  ensureProductWorktrees,
  findProductWorktrees,
  productIntegrationTarget,
  type ProductRepo,
} from "../../../src/exec/task-repos.js";
import { buildComparisonRecord } from "../../../src/exec/trial.js";
import { writeComparison } from "../../../src/exec/trial-core.js";
import { comparisonPath } from "../../../src/exec/trial-layout.js";
import { ensureExecWorktree, gitOutput, gitResult } from "../../../src/exec/worktree.js";
import {
  checkpointAndEnsureWorktree,
  commitWorktreeChanges,
  discardStaleExecWorktree,
  mergeWorktreeIntoCurrent,
  removeWorktree,
} from "../../../src/exec/worktree-ops.js";

// PJR-CEG0: 実行中の作業が別のブランチへ入る、黙って消える、という監査（PJR-EWG0）の指摘の再現。

const TASK_ID = "T-T-doc-010";
const WORKTREE_TASK_ID = `prj-0001:${TASK_ID}`;
const ENV_KEYS = ["SPECDOJO_PROJECT", "SPECDOJO_SCHEDULE_PATH", "SPECDOJO_EXECUTION_PATH", "PATH"];
const originalEnv = Object.fromEntries(ENV_KEYS.map((key) => [key, process.env[key]]));
const originalCwd = process.cwd();

let parent = "";
let output: string[] = [];

function git(cwd: string, ...args: string[]): string {
  return gitOutput(cwd, args).trim();
}

function writeFile(path: string, content: string): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content, "utf8");
}

function initRepository(name: string): string {
  const path = join(parent, name);
  writeFile(join(path, "README.md"), `# ${name}\n`);
  git(path, "init");
  git(path, "checkout", "-b", "trunk");
  git(path, "add", "README.md");
  git(path, "commit", "-m", "initial");
  return path;
}

function backupBranches(repo: string): string[] {
  return git(repo, "for-each-ref", "--format=%(refname:short)", "refs/heads/exec-backup/")
    .split("\n")
    .filter(Boolean);
}

function hasPath(repo: string, revision: string, path: string): boolean {
  return gitResult(repo, ["cat-file", "-e", `${revision}:${path}`]).status === 0;
}

beforeEach(() => {
  parent = mkdtempSync(join(tmpdir(), "specdojo-work-loss-"));
  output = [];
  const capture = (chunk: string | Uint8Array): boolean => {
    output.push(typeof chunk === "string" ? chunk : Buffer.from(chunk).toString("utf8"));
    return true;
  };
  vi.spyOn(process.stdout, "write").mockImplementation(capture);
  vi.spyOn(process.stderr, "write").mockImplementation(capture);
});

afterEach(() => {
  vi.restoreAllMocks();
  process.chdir(originalCwd);
  process.exitCode = undefined;
  for (const [key, value] of Object.entries(originalEnv)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  rmSync(parent, { recursive: true, force: true });
});

describe("product integration target of a run (No 1)", () => {
  async function prepareProduct(overrides: Partial<ProductRepo> = {}) {
    const repoRoot = initRepository("app1");
    const product: ProductRepo = {
      name: "app1",
      repoRoot,
      install: false,
      build: false,
      ...overrides,
    };
    const [worktree] = await ensureProductWorktrees({
      products: [product],
      worktreeBase: join(parent, "worktrees"),
      taskId: WORKTREE_TASK_ID,
    });
    writeFile(join(worktree!.path, "feature.txt"), "feature\n");
    git(worktree!.path, "add", "feature.txt");
    git(worktree!.path, "commit", "-m", "feature");
    return { repoRoot, product, worktree: worktree! };
  }

  function editRecord(repoRoot: string, edit: (record: Record<string, unknown>) => void): void {
    const directory = join(repoRoot, ".git", "specdojo", "product-branches");
    const path = join(directory, readdirSync(directory)[0]!);
    const record = JSON.parse(readFileSync(path, "utf8")) as Record<string, unknown>;
    edit(record);
    writeFileSync(path, JSON.stringify(record), "utf8");
  }

  it("merges into the branch of the run start after the main checkout moved", async () => {
    const { repoRoot, product, worktree } = await prepareProduct();
    git(repoRoot, "checkout", "-b", "user-work");

    // During the run (same worktree object) and on a resume (looked up again).
    const [resumed] = findProductWorktrees([product], WORKTREE_TASK_ID);
    expect(productIntegrationTarget(worktree)).toBe("trunk");
    expect(productIntegrationTarget(resumed!)).toBe("trunk");
    await mergeProductIntoTarget({ product: resumed!, message: "merge feature" });

    expect(hasPath(repoRoot, "trunk", "feature.txt")).toBe(true);
    expect(hasPath(repoRoot, "user-work", "feature.txt")).toBe(false);
  });

  it("keeps the recorded target when repos[].integration_branch changes before a resume", async () => {
    const { repoRoot, product } = await prepareProduct({ integrationBranch: "trunk" });
    git(repoRoot, "branch", "release");

    const [resumed] = findProductWorktrees(
      [{ ...product, integrationBranch: "release" }],
      WORKTREE_TASK_ID,
    );

    expect(productIntegrationTarget(resumed!)).toBe("trunk");
  });

  it("uses the current branch for a run recorded without a target by an older version", async () => {
    const { repoRoot, product } = await prepareProduct();
    editRecord(repoRoot, (record) => delete record.integrationBranch);
    git(repoRoot, "checkout", "-b", "user-work");

    const [resumed] = findProductWorktrees([product], WORKTREE_TASK_ID);

    expect(productIntegrationTarget(resumed!)).toBe("user-work");
  });

  it("does not adopt a branch checked out after a start on a detached HEAD", async () => {
    const repoRoot = initRepository("app1");
    git(repoRoot, "checkout", "--detach");
    const product: ProductRepo = { name: "app1", repoRoot, install: false, build: false };
    await ensureProductWorktrees({
      products: [product],
      worktreeBase: join(parent, "worktrees"),
      taskId: WORKTREE_TASK_ID,
    });
    git(repoRoot, "checkout", "-b", "user-work");

    const [resumed] = findProductWorktrees([product], WORKTREE_TASK_ID);
    expect(productIntegrationTarget(resumed!)).toBe("HEAD");
    const [configured] = findProductWorktrees(
      [{ ...product, integrationBranch: "trunk" }],
      WORKTREE_TASK_ID,
    );
    expect(productIntegrationTarget(configured!)).toBe("trunk");
  });
});

function setupProject() {
  const repo = initRepository("project");
  const schedulePath = join(repo, "schedule");
  const executionPath = join(repo, "execution");
  mkdirSync(schedulePath, { recursive: true });
  mkdirSync(join(executionPath, "exec", "events"), { recursive: true });
  process.env.SPECDOJO_SCHEDULE_PATH = schedulePath;
  process.env.SPECDOJO_EXECUTION_PATH = executionPath;
  delete process.env.SPECDOJO_PROJECT;
  return { repo, context: { repoRoot: repo, schedulePath, executionPath } };
}

function record(type: "plan" | "result", human: boolean): string {
  return [
    "---",
    "specdojo:",
    `  id: ${type}-doc`,
    `  type: exec-${type}`,
    `  task_id: ${TASK_ID}`,
    "  mode: edit",
    `  status: ${type === "plan" ? "doing" : "in_progress"}`,
    "  project_id: prj-0001",
    ...(human && type === "result" ? ["  execution: human"] : []),
    "  targets:",
    "    - prj-0001:doc-a",
    "---",
    "",
    `# ${type}`,
    "",
  ].join("\n");
}

async function prepareTask(
  project: ReturnType<typeof setupProject>,
  options: { human?: boolean; products?: ProductRepo[] } = {},
) {
  const { repo, context } = project;
  writeFile(
    join(repo, ".specdojo", "doc-index.json"),
    `${JSON.stringify({ version: 1, entries: { "prj-0001:doc-a": "docs/a.md" } })}\n`,
  );
  git(repo, "add", ".specdojo/doc-index.json");
  git(repo, "commit", "-m", "add doc index");
  const paths = taskRecordPaths(context.executionPath, TASK_ID);
  writeFile(paths.plan, record("plan", !!options.human));
  writeFile(paths.result, record("result", !!options.human));
  const worktree = await checkpointAndEnsureWorktree({
    context,
    worktreeTaskId: WORKTREE_TASK_ID,
    base: join(parent, "worktrees"),
    checkpointPaths: [paths.plan, paths.result],
    commitMessage: "prepare",
    products: options.products,
  });
  return { worktree, releaseRootPaths: [paths.plan, paths.result] };
}

describe("removing the worktree of a human task (No 2)", () => {
  it("keeps the worktree and lists edited files outside the targets", async () => {
    const project = setupProject();
    const { repo, context } = project;
    const { worktree, releaseRootPaths } = await prepareTask(project, { human: true });
    writeFile(join(worktree.path, "docs", "a.md"), "# target\n");
    writeFile(join(worktree.path, "src", "unrelated.ts"), "// human work\n");
    writeFile(join(worktree.path, ".specdojo", "doc-index.json"), "{}\n");
    const planRel = taskRecordPaths("execution", TASK_ID).plan;
    writeFile(join(worktree.path, planRel), `${record("plan", true)}\nhuman note\n`);
    commitWorktreeChanges({ context, worktree, taskId: TASK_ID });
    await mergeWorktreeIntoCurrent({ context, worktree, taskId: TASK_ID, releaseRootPaths });

    const remove = (force = false) =>
      removeWorktree({ context, worktree, taskId: TASK_ID, force, deleteBranch: true });

    expect(() => remove()).toThrow(/src\/unrelated\.ts/);
    expect(() => remove()).toThrow(planRel);
    // Files that the tool rebuilds are not reported.
    expect(() => remove()).not.toThrow(/doc-index/);
    expect(readFileSync(join(worktree.path, "src", "unrelated.ts"), "utf8")).toBe(
      "// human work\n",
    );

    git(worktree.path, "checkout", "--", planRel);
    rmSync(join(worktree.path, "src"), { recursive: true });
    remove();
    expect(existsSync(worktree.path)).toBe(false);
    expect(readFileSync(join(repo, "docs", "a.md"), "utf8")).toBe("# target\n");
  });
});

describe("re-running over a kept worktree (No 3)", () => {
  it("saves uncommitted changes and unmerged commits of every repository first", async () => {
    const project = setupProject();
    const app1 = initRepository("app1");
    const products: ProductRepo[] = [
      { name: "app1", repoRoot: app1, install: false, build: false },
    ];
    const { worktree } = await prepareTask(project, { products });
    const productPath = worktree.repos![0]!.path;
    writeFile(join(worktree.path, "docs", "a.md"), "# half done\n");
    rmSync(join(worktree.path, "README.md"));
    writeFile(join(productPath, "committed.txt"), "committed\n");
    git(productPath, "add", "committed.txt");
    git(productPath, "commit", "-m", "product commit");
    writeFile(join(productPath, "uncommitted.txt"), "uncommitted\n");

    discardStaleExecWorktree({
      context: project.context,
      worktreeTaskId: WORKTREE_TASK_ID,
      products,
    });

    expect(existsSync(worktree.path)).toBe(false);
    expect(existsSync(productPath)).toBe(false);
    const [projectBackup, ...restProject] = backupBranches(project.repo);
    const [productBackup, ...restProduct] = backupBranches(app1);
    expect([restProject, restProduct]).toEqual([[], []]);
    expect(git(project.repo, "show", `${projectBackup}:docs/a.md`)).toBe("# half done");
    expect(hasPath(project.repo, projectBackup!, "README.md")).toBe(false);
    expect(hasPath(app1, productBackup!, "committed.txt")).toBe(true);
    expect(hasPath(app1, productBackup!, "uncommitted.txt")).toBe(true);
    const printed = output.join("");
    expect(printed).toContain(projectBackup);
    expect(printed).toContain(productBackup);
  });

  it("saves nothing when the kept worktree holds no work", async () => {
    const project = setupProject();
    const worktree = await ensureExecWorktree({
      repoRoot: project.repo,
      worktreeBase: join(parent, "worktrees"),
      taskId: WORKTREE_TASK_ID,
      installDependencies: () => undefined,
      generateArtifacts: () => undefined,
    });

    discardStaleExecWorktree({ context: project.context, worktreeTaskId: WORKTREE_TASK_ID });

    expect(existsSync(worktree.path)).toBe(false);
    expect(backupBranches(project.repo)).toEqual([]);
  });

  it("saves the commits of a branch whose worktree is already gone", () => {
    const project = setupProject();
    const branch = "exec/prj-0001-T-T-doc-010";
    git(project.repo, "checkout", "-b", branch);
    writeFile(join(project.repo, "late.txt"), "late\n");
    git(project.repo, "add", "late.txt");
    git(project.repo, "commit", "-m", "late");
    const tip = git(project.repo, "rev-parse", "HEAD");
    git(project.repo, "checkout", "trunk");

    discardStaleExecWorktree({ context: project.context, worktreeTaskId: WORKTREE_TASK_ID });

    const [backup] = backupBranches(project.repo);
    expect(git(project.repo, "rev-parse", backup!)).toBe(tip);
  });

  it("discards nothing when the work cannot be saved", async () => {
    const project = setupProject();
    const { worktree } = await prepareTask(project);
    writeFile(join(worktree.path, "docs", "a.md"), "# half done\n");
    // A branch named like the backup namespace makes every backup ref uncreatable.
    git(project.repo, "branch", "exec-backup");

    expect(() =>
      discardStaleExecWorktree({ context: project.context, worktreeTaskId: WORKTREE_TASK_ID }),
    ).toThrow();

    expect(readFileSync(join(worktree.path, "docs", "a.md"), "utf8")).toBe("# half done\n");
  });

  it("discards without saving when the caller asks for it (--force-restart)", async () => {
    const project = setupProject();
    const { worktree } = await prepareTask(project);
    writeFile(join(worktree.path, "docs", "a.md"), "# half done\n");

    discardStaleExecWorktree({
      context: project.context,
      worktreeTaskId: WORKTREE_TASK_ID,
      keepBackup: false,
    });

    expect(existsSync(worktree.path)).toBe(false);
    expect(backupBranches(project.repo)).toEqual([]);
  });
});

function writeProjectConfig(repo: string, extra: Record<string, unknown> = {}, locale = "ja") {
  writeFile(
    join(repo, ".specdojo", "specdojo.config.json"),
    `${JSON.stringify({
      version: 1,
      current_project: "test",
      output_locale: locale,
      projects: { test: { schedule_path: "schedule", execution_path: "execution", ...extra } },
    })}\n`,
  );
}

async function runExec(args: string[]): Promise<void> {
  delete process.env.SPECDOJO_SCHEDULE_PATH;
  delete process.env.SPECDOJO_EXECUTION_PATH;
  process.exitCode = undefined;
  const program = new Command();
  program.exitOverride();
  registerExecCommands(program);
  await program.parseAsync(["node", "specdojo", "exec", ...args]);
}

describe("exec trial adopt during a merge of the user (No 16)", () => {
  it("stops before touching the merge in progress", async () => {
    const { repo, context } = setupProject();
    writeProjectConfig(repo);
    git(repo, "add", ".specdojo");
    git(repo, "commit", "-m", "config");
    const comparisonId = "20261224T000000Z-0123abcd";
    const comparison = buildComparisonRecord({
      comparisonId,
      projectId: "test",
      taskId: TASK_ID,
      createdAt: "2026-12-24T00:00:00.000Z",
      baseCommit: git(repo, "rev-parse", "HEAD"),
      planPath: "plan.md",
      planContent: "plan",
      prompt: "plan",
      agents: ["agent-a", "agent-b"],
      worktreeBase: join(parent, "worktrees"),
    });
    const trial = comparison.trials[0]!;
    trial.status = "succeeded";
    git(repo, "worktree", "add", "-b", trial.branch, trial.worktree);
    writeFile(join(trial.worktree, "trial.txt"), "trial\n");
    writeComparison(comparisonPath(context.executionPath, TASK_ID, comparisonId), comparison);

    // The user resolved a merge by hand and has not committed it yet.
    git(repo, "checkout", "-b", "user-topic");
    writeFile(join(repo, "topic.txt"), "topic\n");
    git(repo, "add", "topic.txt");
    git(repo, "commit", "-m", "topic");
    git(repo, "checkout", "trunk");
    git(repo, "merge", "--no-ff", "--no-commit", "user-topic");
    writeFile(join(repo, "topic.txt"), "resolved by hand\n");
    const mergeHead = git(repo, "rev-parse", "MERGE_HEAD");
    process.chdir(repo);

    await runExec([
      "trial",
      "adopt",
      "--project",
      "test",
      "--comparison",
      comparisonId,
      "--trial",
      trial.trial_id,
    ]);

    expect(process.exitCode).toBe(1);
    expect(gitResult(repo, ["rev-parse", "--verify", "MERGE_HEAD"]).stdout).toBe(`${mergeHead}\n`);
    expect(readFileSync(join(repo, "topic.txt"), "utf8")).toBe("resolved by hand\n");
    // Nothing was committed on the trial branch either, so adopting again later still works.
    expect(git(trial.worktree, "status", "--porcelain")).toContain("trial.txt");
  });
});

describe.skipIf(process.platform === "win32")(
  "git older than the product integration (No 8)",
  () => {
    function useGitVersion(version: string): void {
      const realGit = (process.env.PATH ?? "")
        .split(delimiter)
        .map((directory) => join(directory, "git"))
        .find(existsSync);
      const bin = join(parent, "bin");
      writeFile(
        join(bin, "git"),
        `#!/bin/sh\nfor arg in "$@"; do\n  [ "$arg" = "--version" ] && echo "git version ${version}" && exit 0\ndone\nexec '${realGit}' "$@"\n`,
      );
      chmodSync(join(bin, "git"), 0o755);
      process.env.PATH = `${bin}${delimiter}${process.env.PATH ?? ""}`;
    }

    it.each([
      ["ja", /git 2\.38 以上が要ります.*2\.34\.1/],
      ["en", /needs git 2\.38 or later.*2\.34\.1/],
    ])("stops exec run and exec resume before they start (%s)", async (locale, message) => {
      const { repo } = setupProject();
      initRepository("app1");
      writeProjectConfig(repo, { repos: [{ name: "app1", path: "../app1" }] }, locale);
      process.chdir(repo);
      useGitVersion("2.34.1");

      for (const args of [
        ["run", "--project", "test", "--register", "PJR-AB12", "--worktree"],
        ["resume", "--project", "test"],
      ]) {
        output = [];
        await runExec(args);
        expect(process.exitCode).toBe(1);
        expect(output.join("")).toMatch(message);
      }
    });

    it("does not stop a project without repos", async () => {
      const { repo } = setupProject();
      writeProjectConfig(repo);
      process.chdir(repo);
      useGitVersion("2.34.1");

      await runExec(["run", "--project", "test", "--register", "PJR-AB12", "--worktree"]);

      expect(output.join("")).not.toContain("2.38");
    });
  },
);
