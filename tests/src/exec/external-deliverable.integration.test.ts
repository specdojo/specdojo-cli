import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { dump } from "js-yaml";
import { recordExecutorEvidence, snapshotWorktreeChanges } from "../../../src/exec/evidence.js";
import { generateSinglePlan, targetDocIdsForScheduledTask } from "../../../src/exec/plans.js";
import { scaffoldResult } from "../../../src/exec/results.js";
import { recordRef } from "../../../src/exec/run-records.js";
import { commitProductWorktrees } from "../../../src/exec/repo-integration.js";
import { resolveProductRepos } from "../../../src/exec/task-repos.js";
import { gitOutput } from "../../../src/exec/worktree.js";
import {
  checkpointAndEnsureWorktree,
  resolveCommitScope,
  taskTargetsAtHead,
  type WorktreeOpsContext,
} from "../../../src/exec/worktree-ops.js";
import { readSpecdojoNamespace } from "../../../src/docs/frontmatter-namespace.js";
import type { ReadyTaskView } from "../../../src/exec/types.js";

// PJR-WAXV: a catalog deliverable in a declared repository (`core`) is targeted, recorded and
// committed in that repository, while the plan and result stay in the project repository.

const PROJECT_ID = "prj-x";
const TASK_ID = "T-X-overview-010";
const TARGET = "core:docs/ja/product/overview.md";
const ENV_KEYS = ["SPECDOJO_PROJECT", "SPECDOJO_SCHEDULE_PATH", "SPECDOJO_EXECUTION_PATH"];
const originalEnv = Object.fromEntries(ENV_KEYS.map((key) => [key, process.env[key]]));
const originalCwd = process.cwd();

function git(cwd: string, ...args: string[]): string {
  return gitOutput(cwd, args).trim();
}

function writeFile(path: string, content: string): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content, "utf8");
}

function initRepository(path: string): void {
  mkdirSync(path, { recursive: true });
  git(path, "init");
  git(path, "add", "-A");
  git(path, "commit", "-m", "initial");
}

const overview = `---
specdojo:
  id: overview
  type: product
  status: draft
  rulebook: none
---

# Overview

Product overview.
`;

let parent: string;
let project: string;
let core: string;

beforeEach(() => {
  parent = realpathSync(mkdtempSync(join(tmpdir(), "specdojo-external-deliverable-")));
  project = join(parent, "project");
  core = join(parent, "core");
  writeFile(join(core, "docs/ja/product/overview.md"), overview);
  initRepository(core);
  writeFile(
    join(project, ".specdojo/specdojo.config.json"),
    JSON.stringify({
      version: 1,
      current_project: PROJECT_ID,
      projects: {
        [PROJECT_ID]: {
          catalog_path: "catalog",
          schedule_path: "schedule",
          execution_path: "execution",
          repos: [{ name: "core", path: "../core" }],
        },
      },
    }),
  );
  writeFile(
    join(project, "catalog/dct-docs.yaml"),
    dump({
      id: `${PROJECT_ID}:dct-docs`,
      type: "project",
      status: "draft",
      rulebook: "none",
      base_path: "core:docs/ja/product",
      groups: [
        {
          title: "Product",
          deliverables: [
            {
              local_id: "overview",
              name: "Overview",
              kind: "work",
              path: "overview.md",
              done_criteria: [{ text: "Overview is current", roles: ["ARC"], viewpoint: "vp-x" }],
            },
          ],
        },
      ],
    }),
  );
  writeFile(join(project, "schedule/.gitkeep"), "");
  writeFile(join(project, "README.md"), "# project\n");
  initRepository(project);
  process.chdir(project);
  process.env.SPECDOJO_SCHEDULE_PATH = join(project, "schedule");
  process.env.SPECDOJO_EXECUTION_PATH = join(project, "execution");
  delete process.env.SPECDOJO_PROJECT;
});

afterEach(() => {
  process.chdir(originalCwd);
  for (const [key, value] of Object.entries(originalEnv)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  for (const repo of [project, core]) {
    try {
      for (const line of git(repo, "worktree", "list", "--porcelain").split("\n")) {
        const path = line.startsWith("worktree ") ? line.slice("worktree ".length) : "";
        if (path && path !== repo) git(repo, "worktree", "remove", "--force", path);
      }
    } catch {
      // The repository may not exist when setup failed; the directory is removed below.
    }
  }
  rmSync(parent, { recursive: true, force: true });
});

describe("exec on a deliverable of a declared repository", () => {
  it("points targets, result, evidence and commit at the declared repository", async () => {
    const executionPath = join(project, "execution");
    const catalogPath = join(project, "catalog");
    const task: ReadyTaskView = {
      id: TASK_ID,
      mode: "edit",
      local_id: "overview",
      schedule_file: "",
      fifo_rank: 0,
      critical_first_rank: 0,
    };

    // Plan and result live in the project repository and name the product file as `<repo>:<path>`.
    const targets = targetDocIdsForScheduledTask(catalogPath, task, PROJECT_ID);
    expect(targets).toEqual([TARGET]);
    const planPath = await generateSinglePlan({
      executionPath,
      projectId: PROJECT_ID,
      catalogPath,
      task,
    });
    const plan = readFileSync(planPath, "utf8");
    expect(readSpecdojoNamespace(plan).targets).toEqual([TARGET]);
    expect(plan).toContain(`\`${TARGET}\``);
    const { resultPath } = await scaffoldResult({
      executionPath,
      taskId: TASK_ID,
      mode: "edit",
      projectId: PROJECT_ID,
      planRef: recordRef(executionPath, planPath),
      agent: "test-agent",
      startedAt: "2026-12-06T00:00:00Z",
      targets: targets!,
    });
    expect(readSpecdojoNamespace(readFileSync(resultPath, "utf8")).targets).toEqual([TARGET]);

    const context: WorktreeOpsContext = {
      repoRoot: project,
      schedulePath: join(project, "schedule"),
      executionPath,
    };
    const worktree = await checkpointAndEnsureWorktree({
      context,
      worktreeTaskId: `${PROJECT_ID}:${TASK_ID}`,
      base: join(parent, "worktrees"),
      checkpointPaths: [planPath, resultPath],
      commitMessage: `exec(${TASK_ID}): prepare execution`,
      products: resolveProductRepos(project, { repos: [{ name: "core", path: "../core" }] }),
    });
    const coreWorktree = worktree.repos!.find((repo) => repo.name === "core")!;
    const products = [{ name: "core", path: coreWorktree.path }];

    // The agent edits the product document in the task worktree of `core`.
    writeFile(
      join(coreWorktree.path, "docs/ja/product/overview.md"),
      overview.replace("Product overview.", "Updated product overview."),
    );

    // Evidence records the change with the same `<repo>:<path>` as the targets.
    expect([...snapshotWorktreeChanges(worktree.path, products).keys()]).toEqual([TARGET]);
    const recorded = recordExecutorEvidence({
      repoRoot: project,
      worktreePath: worktree.path,
      executionPath,
      taskId: TASK_ID,
      runId: "run-1",
      actor: "edit-agent",
      status: "succeeded",
      startedAt: "2026-12-06T00:00:00Z",
      completedAt: "2026-12-06T00:01:00Z",
      exitCode: 0,
      attempts: 1,
      stdout: "",
      stderr: "",
      productWorktrees: products,
    });
    expect(recorded.evidence.changes.map((change) => change.path)).toEqual([TARGET]);

    // The project-side commit scope resolves every target (none is left unresolved) and does not
    // take the product file; the product commit takes exactly the target in `core`.
    const { scope, unresolvedTargets } = resolveCommitScope(context, worktree, TASK_ID);
    expect(unresolvedTargets).toEqual([]);
    expect(scope?.allowedFiles.some((path) => path.includes("overview.md"))).toBe(false);
    expect(taskTargetsAtHead(context, worktree, TASK_ID)).toEqual([TARGET]);
    const outcomes = commitProductWorktrees({
      worktree,
      message: `exec(${TASK_ID}): update overview`,
      targets: taskTargetsAtHead(context, worktree, TASK_ID),
    });
    expect(outcomes.map((outcome) => [outcome.repo, outcome.targets, outcome.committed])).toEqual([
      ["core", ["docs/ja/product/overview.md"], true],
    ]);
    expect(git(coreWorktree.path, "show", "--name-only", "--pretty=format:", "HEAD")).toBe(
      "docs/ja/product/overview.md",
    );
    // The project repository and the main checkout of `core` are untouched by the edit.
    expect(git(worktree.path, "status", "--porcelain", "--", "docs")).toBe("");
    expect(git(core, "status", "--porcelain")).toBe("");
  });

  it("stops plan generation when the deliverable is missing from the catalog", async () => {
    const task: ReadyTaskView = {
      id: "T-X-missing-010",
      mode: "edit",
      local_id: "missing",
      schedule_file: "",
      fifo_rank: 0,
      critical_first_rank: 0,
    };

    await expect(
      generateSinglePlan({
        executionPath: join(project, "execution"),
        projectId: PROJECT_ID,
        catalogPath: join(project, "catalog"),
        task,
      }),
    ).rejects.toThrow(/T-X-missing-010: deliverable missing was not found in the catalog/);
  });
});
