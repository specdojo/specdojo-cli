import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ExecDefaultsConfig } from "../../../src/exec/agent-config.js";
import { productCommitHooks } from "../../../src/exec/commit-hook-skips.js";
import { readExecutorEvidence } from "../../../src/exec/evidence.js";
import {
  parentValidationRoots,
  runParentValidationBatch,
} from "../../../src/exec/parent-validation.js";
import {
  createPipelineState,
  pipelineStateLocation,
  updatePipelineStage,
  writePipelineState,
} from "../../../src/exec/pipeline-state.js";
import {
  commitTaskWorktrees,
  prepareIntegrationRetry,
} from "../../../src/exec/run/schedule-integrate.js";
import type { PreparedTask } from "../../../src/exec/run/schedule-prepare.js";
import { taskRecordPaths } from "../../../src/exec/run-records.js";
import type { ProductRepo } from "../../../src/exec/task-repos.js";
import { gitOutput, type ExecWorktree } from "../../../src/exec/worktree.js";
import { checkpointAndEnsureWorktree } from "../../../src/exec/worktree-ops.js";
import { buildValidator, formatErrors } from "../../helpers/schema.js";

// PJR-C7XK: プロダクトへの統合の commit でも、そのリポジトリの親の検証が同じ内容を確かめた hook だけを
// 流し直さない。lefthook の代わりに、LEFTHOOK_EXCLUDE の値を控える pre-commit hook を置いて確かめる。

const TASK_ID = "T-T-doc-010";
const RUN_ID = `${TASK_ID}-20261221T000000Z-0a1b2c3d`;
const ENV_KEYS = ["SPECDOJO_PROJECT", "SPECDOJO_SCHEDULE_PATH", "SPECDOJO_EXECUTION_PATH"];
const originalEnv = Object.fromEntries(ENV_KEYS.map((key) => [key, process.env[key]]));

// prj-0001 の設定と同じ形（cli の検証だけが hook を覆う）。
const PIPELINE: ExecDefaultsConfig["pipeline"] = {
  parent_validations: [
    { id: "typecheck", repo: "cli" },
    { id: "test-unit", repo: "cli" },
    { id: "typecheck", repo: "vscode" },
  ],
  commit_hook_skips: [
    { hook: "typecheck", covered_by: ["cli:typecheck"] },
    { hook: "test", covered_by: ["cli:test-unit"] },
  ],
};

type Fixture = {
  parent: string;
  repo: string;
  products: ProductRepo[];
  worktree: ExecWorktree;
  output: string[];
  evidencePath: string;
  commit: (options?: { resumeIntegration?: boolean }) => Promise<void>;
  validate: (failing?: readonly string[]) => Promise<void>;
};

const parents: string[] = [];

afterEach(() => {
  vi.restoreAllMocks();
  for (const parent of parents.splice(0)) rmSync(parent, { recursive: true, force: true });
  for (const [key, value] of Object.entries(originalEnv)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
});

function git(cwd: string, ...args: string[]): string {
  return gitOutput(cwd, args).trim();
}

function write(path: string, content: string): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content, "utf8");
}

function initRepository(path: string): void {
  write(join(path, "src", "code.ts"), "export const a = 1;\n");
  write(join(path, "package.json"), packageJson("node --version"));
  git(path, "init", "-b", "develop");
  git(path, "add", "-A");
  git(path, "commit", "-m", "initial");
  const hook = join(path, ".git", "hooks", "pre-commit");
  write(hook, `#!/bin/sh\necho "exclude=$LEFTHOOK_EXCLUDE" >> '${hookLog(path)}'\n`);
  chmodSync(hook, 0o755);
}

// 親の検証を流し直すときに実際に動く script。
function packageJson(typecheck: string): string {
  return `${JSON.stringify({ scripts: { typecheck, "test:unit": "node --version" } })}\n`;
}

function commitOnTarget(repoRoot: string, path: string, content: string): void {
  write(join(repoRoot, path), content);
  git(repoRoot, "add", "-A");
  git(repoRoot, "commit", "--no-verify", "-m", "other work");
}

function hookLog(repoRoot: string): string {
  return join(repoRoot, ".git", "hook.log");
}

function hookRuns(repoRoot: string): string[] {
  const path = hookLog(repoRoot);
  return existsSync(path) ? readFileSync(path, "utf8").trim().split("\n") : [];
}

async function setup(): Promise<Fixture> {
  const parent = mkdtempSync(join(tmpdir(), "specdojo-product-commit-hooks-"));
  parents.push(parent);
  const repo = join(parent, "project");
  const schedulePath = join(repo, "schedule");
  const executionPath = join(repo, "execution");
  for (const name of ["project", "cli", "vscode"]) initRepository(join(parent, name));
  mkdirSync(schedulePath, { recursive: true });
  process.env.SPECDOJO_SCHEDULE_PATH = schedulePath;
  process.env.SPECDOJO_EXECUTION_PATH = executionPath;
  delete process.env.SPECDOJO_PROJECT;

  const output: string[] = [];
  vi.spyOn(process.stdout, "write").mockImplementation((chunk) => {
    output.push(String(chunk));
    return true;
  });
  const products: ProductRepo[] = ["cli", "vscode"].map((name) => ({
    name,
    repoRoot: join(parent, name),
    integrationBranch: "develop",
    install: false,
    build: false,
  }));
  const { plan: planPath, result: resultPath } = taskRecordPaths(executionPath, TASK_ID, RUN_ID);
  write(
    planPath,
    [
      "---",
      "specdojo:",
      `  id: prj-0001:xep-${RUN_ID}`,
      "  type: exec-plan",
      `  task_id: ${TASK_ID}`,
      "  mode: edit",
      "  project_id: prj-0001",
      "  targets:",
      "    - cli:src/code.ts",
      "---",
      "",
      `# Plan ${TASK_ID}`,
      "",
    ].join("\n"),
  );
  write(resultPath, `---\nspecdojo:\n  task_id: ${TASK_ID}\n---\n\n# Result ${TASK_ID}\n`);
  const context = { repoRoot: repo, schedulePath, executionPath };
  const worktree = await checkpointAndEnsureWorktree({
    context,
    worktreeTaskId: `prj-0001:${TASK_ID}`,
    base: join(parent, "worktrees"),
    checkpointPaths: [planPath, resultPath],
    commitMessage: `exec(${TASK_ID}): prepare execution`,
    products,
  });
  for (const name of ["project", "cli", "vscode"]) {
    rmSync(hookLog(join(parent, name)), { force: true });
  }
  for (const product of worktree.repos!) {
    write(join(product.path, "src", "code.ts"), "export const a = 2;\n");
    write(join(product.path, "src", "added.ts"), "export const b = 1;\n");
  }

  const state = pipelineStateLocation({
    repoRoot: repo,
    worktreePath: worktree.path,
    executionPath,
    taskId: TASK_ID,
    runId: RUN_ID,
  });
  const evidencePath = join(dirname(state.path), "evidence.json");
  const evidenceRef = join(dirname(state.ref), "evidence.json");
  const now = "2026-12-21T00:00:00Z";
  const pipelineState = updatePipelineStage(
    createPipelineState({ taskId: TASK_ID, runId: RUN_ID, updatedAt: now }),
    "executor",
    { status: "succeeded", attempts: 1, artifact_ref: evidenceRef },
    now,
  );
  writePipelineState(state.path, pipelineState);

  return {
    parent,
    repo,
    products,
    worktree,
    output,
    evidencePath,
    validate: async (failing = []) => {
      const { validations } = await runParentValidationBatch(
        PIPELINE?.parent_validations,
        parentValidationRoots(worktree.path, worktree.repos),
        async (definition, cwd) => ({
          exitCode: failing.includes(`${cwd.split("/").at(-1)}:${definition.id}`) ? 1 : 0,
          stdout: "",
          stderr: "",
        }),
      );
      write(
        evidencePath,
        JSON.stringify({
          schema_version: 1,
          task_id: TASK_ID,
          run_id: RUN_ID,
          stage: {
            role: "executor",
            actor: "executor",
            status: "succeeded",
            started_at: now,
            completed_at: now,
            exit_code: 0,
            attempts: 1,
          },
          changes: [],
          diff_summary: { files_changed: 0, summary: "" },
          validations,
          final_message: "done",
          log_refs: [],
        }),
      );
    },
    commit: async ({ resumeIntegration = false } = {}) => {
      const prepared = {
        worktree,
        actor: "executor",
        task: { id: TASK_ID },
      } as unknown as PreparedTask;
      const execDefaults = { pipeline: PIPELINE };
      if (resumeIntegration) {
        await prepareIntegrationRetry({
          prepared,
          context,
          execDefaults,
          pipelineState,
          pipelineStatePath: state.path,
          evidence: existsSync(evidencePath) ? readExecutorEvidence(evidencePath) : undefined,
        });
      }
      await commitTaskWorktrees({
        prepared,
        context,
        execDefaults,
        pipelineStatePath: state.path,
        worktreeResultPath: undefined,
        mergeMessage: `exec(${TASK_ID}): edit`,
      });
    },
  };
}

describe("hooks of the integration commit to a product repository (PJR-C7XK)", () => {
  it("skips the hooks covered by the passed validations of the same repository only", async () => {
    const fixture = await setup();
    const [cli, vscode] = fixture.products;
    await fixture.validate();

    await fixture.commit();

    expect(hookRuns(cli!.repoRoot)).toEqual(["exclude=typecheck,test"]);
    // cli の検証は vscode と project の hook を覆わない。
    expect(hookRuns(vscode!.repoRoot)).toEqual(["exclude="]);
    expect(hookRuns(fixture.repo)).toEqual(["exclude="]);
    const log = fixture.output.join("");
    expect(log).toContain(
      "cli: commit hooks skipped (covered by passed parent validations): typecheck, test\n",
    );
    expect(log.match(/commit hooks (skipped|kept)/g)).toHaveLength(1);
    expect(git(fixture.worktree.repos![0]!.path, "status", "--porcelain")).toBe("");
  });

  it("skips the same hooks when the integration is retried without new target commits", async () => {
    const fixture = await setup();
    await fixture.validate();

    await fixture.commit({ resumeIntegration: true });

    expect(hookRuns(fixture.products[0]!.repoRoot)).toEqual(["exclude=typecheck,test"]);
    // 取り込むものが無ければ、親の検証は流し直さない（PJR-C4YW）。
    const log = fixture.output.join("");
    expect(log).toContain("[sync] cli: up-to-date");
    expect(log).toContain("[sync] project: up-to-date");
    expect(log).not.toContain("Refreshing parent validations");
  });

  it("validates again after a retry merged new commits, and skips the hooks it covers", async () => {
    const fixture = await setup();
    const cli = fixture.products[0]!;
    await fixture.validate();
    const before = readExecutorEvidence(fixture.evidencePath).validations;
    commitOnTarget(cli.repoRoot, "src/other.ts", "export const c = 1;\n");

    await fixture.commit({ resumeIntegration: true });

    const log = fixture.output.join("");
    expect(log).toContain("[sync] cli: merged");
    expect(log).toContain("Refreshing parent validations before integration resume");
    const after = readExecutorEvidence(fixture.evidencePath).validations;
    expect(after.map((validation) => validation.status)).toEqual(["passed", "passed", "passed"]);
    expect(after[0]!.content_fingerprint).not.toBe(before[0]!.content_fingerprint);
    // 取り込んだ後の内容を検証したので、その検証が覆う hook は流さない。
    expect(hookRuns(cli.repoRoot)).toEqual(["exclude=typecheck,test"]);
  });

  it("commits nothing while the validations fail on the merged content", async () => {
    const fixture = await setup();
    const cli = fixture.products[0]!;
    await fixture.validate();
    commitOnTarget(cli.repoRoot, "package.json", packageJson("node --no-such-option"));

    await expect(fixture.commit({ resumeIntegration: true })).rejects.toThrow(
      /^parent validation failed: .*typecheck/,
    );
    // 2 回目は取り込むものが無い。それでも、前に落ちた検証を流さずに通すことはない。
    fixture.output.length = 0;
    await expect(fixture.commit({ resumeIntegration: true })).rejects.toThrow(
      /^parent validation failed: .*typecheck/,
    );
    expect(fixture.output.join("")).toContain("[sync] cli: up-to-date");
    expect(hookRuns(cli.repoRoot)).toEqual([]);
    expect(git(fixture.worktree.repos![0]!.path, "status", "--porcelain")).toContain("src/code.ts");
  });

  it("refuses a retry without evidence before it merges anything", async () => {
    const fixture = await setup();
    commitOnTarget(fixture.products[0]!.repoRoot, "src/other.ts", "export const c = 1;\n");

    await expect(fixture.commit({ resumeIntegration: true })).rejects.toThrow(
      "the executor evidence of this run is missing or invalid",
    );

    expect(fixture.output.join("")).not.toContain("[sync]");
    expect(existsSync(join(fixture.worktree.repos![0]!.path, "src", "other.ts"))).toBe(false);
  });

  it("runs the hook whose validation did not pass", async () => {
    const fixture = await setup();
    await fixture.validate(["cli:test-unit"]);
    await fixture.commit();
    expect(hookRuns(fixture.products[0]!.repoRoot)).toEqual(["exclude=typecheck"]);
  });

  it("runs every hook without recorded validations", async () => {
    const fixture = await setup();
    await fixture.commit();
    expect(hookRuns(fixture.products[0]!.repoRoot)).toEqual(["exclude="]);
  });

  it("compares content, so staging keeps the skip and an edit or a mode change ends it", async () => {
    const fixture = await setup();
    const product = fixture.worktree.repos![0]!;
    await fixture.validate();
    const statePath = pipelineStateLocation({
      repoRoot: fixture.repo,
      worktreePath: fixture.worktree.path,
      executionPath: join(fixture.repo, "execution"),
      taskId: TASK_ID,
      runId: RUN_ID,
    }).path;
    const hooks = () =>
      productCommitHooks({
        pipeline: PIPELINE,
        worktreePath: fixture.worktree.path,
        pipelineStatePath: statePath,
        product,
      });
    const all = ["typecheck", "test"];

    git(product.path, "add", "-A");
    write(join(product.path, "tmp", "scratch.txt"), "not committed\n");
    expect(hooks()).toEqual({ skipped: all, kept: [] });

    const added = join(product.path, "src", "added.ts");
    chmodSync(added, 0o755);
    expect(hooks()).toEqual({ skipped: [], kept: all });
    chmodSync(added, 0o644);
    expect(hooks()).toEqual({ skipped: all, kept: [] });
    write(added, "export const b = 2;\n");
    expect(hooks()).toEqual({ skipped: [], kept: all });
  });

  it("records a fingerprint the evidence schema accepts, for product validations only", async () => {
    const fixture = await setup();
    const { validations } = await runParentValidationBatch(
      ["lint-md", { id: "typecheck", repo: "cli" }],
      parentValidationRoots(fixture.worktree.path, fixture.worktree.repos),
      async () => ({ exitCode: 0, stdout: "", stderr: "" }),
    );
    expect(validations[0]).not.toHaveProperty("content_fingerprint");
    expect(validations[1]!.content_fingerprint).toMatch(/^[a-f0-9]{64}$/);

    const validate = buildValidator("docs/specdojo/schemas/v1/exec-evidence.schema.yaml");
    const now = "2026-12-21T00:00:00Z";
    const valid = validate({
      schema_version: 1,
      task_id: TASK_ID,
      run_id: RUN_ID,
      stage: {
        role: "executor",
        actor: "executor",
        status: "succeeded",
        started_at: now,
        completed_at: now,
        exit_code: 0,
        attempts: 1,
      },
      changes: [],
      diff_summary: { files_changed: 0, summary: "no changes" },
      validations,
      final_message: "done",
      log_refs: [],
    });
    expect(valid, formatErrors(validate.errors)).toBe(true);
  });
});
