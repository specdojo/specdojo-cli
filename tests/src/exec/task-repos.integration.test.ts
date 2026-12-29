import {
  resolveProductBranches,
  parseProductBranchOverrides,
} from "../../../src/exec/product-branches.js";
import {
  recordedProductBranch,
  reserveProductBranch,
} from "../../../src/exec/product-branch-records.js";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, dirname, join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  captureAgentProtectedConfigAcrossRepos,
  changedAgentProtectedConfigAcrossRepos,
  qualifiedRepoPaths,
} from "../../../src/exec/agent-protected-config.js";
import {
  captureAgentGitStateAcrossRepos,
  changedAgentGitStateAcrossRepos,
  qualifiedGitStateFields,
} from "../../../src/exec/agent-git-state.js";
import { recordExecutorEvidence, snapshotWorktreeChanges } from "../../../src/exec/evidence.js";
import {
  listOrphanedProductExecBranches,
  ensureProductWorktrees,
  preflightProductBranches,
  productBranchForTask,
  productIntegrationTarget,
  productRepoEnvironment,
  pruneOrphanedProductExecBranches,
  resolveProductRepos,
  withProductWorktrees,
  type ProductRepo,
} from "../../../src/exec/task-repos.js";
import { registerResumeConflictPaths } from "../../../src/exec/run/register-resume.js";
import { gitOutput, gitResult, type ExecWorktree } from "../../../src/exec/worktree.js";
import {
  commitProductWorktrees,
  integrateTaskRepositories,
  mergeProductIntoTarget,
  productMergeBlockers,
  projectMergeBlockers,
  syncTaskWorktreesWithIntegrationTargets,
  type RepoIntegrationRecorder,
} from "../../../src/exec/repo-integration.js";
import {
  productIntegrationTrace,
  recordResultTrace,
  refsTrailer,
  withCommitTrailers,
} from "../../../src/exec/repo-trace.js";
import {
  checkpointAndEnsureWorktree,
  commitWorktreeChanges,
  currentBranch,
  discardStaleExecWorktree,
  mergeWorktreeIntoCurrent,
  removeWorktree,
  type WorktreeOpsContext,
} from "../../../src/exec/worktree-ops.js";
import { crashDuringIntegration } from "../../helpers/crashed-integration.js";

const ENV_KEYS = ["SPECDOJO_PROJECT", "SPECDOJO_SCHEDULE_PATH", "SPECDOJO_EXECUTION_PATH", "PATH"];
const originalEnv = Object.fromEntries(ENV_KEYS.map((key) => [key, process.env[key]]));

const TASK_ID = "T-T-doc-010";
const WORKTREE_TASK_ID = `prj-0001:${TASK_ID}`;
const TASK_DIR_NAME = "prj-0001-T-T-doc-010";
// PJR-7VTQ: 設定が無いときのプロダクトの作業ブランチ（`feature/{topic}`、topic は task ID の小文字）。
const DEFAULT_PRODUCT_BRANCH = "feature/t-t-doc-010";

function git(cwd: string, ...args: string[]): string {
  return gitOutput(cwd, args).trim();
}

function writeFile(path: string, content: string): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content, "utf8");
}

type Fixture = {
  parent: string;
  repo: string;
  worktreeBase: string;
  schedulePath: string;
  executionPath: string;
  context: WorktreeOpsContext;
  products: ProductRepo[];
};

const fixtures: Fixture[] = [];

function initRepository(path: string): void {
  mkdirSync(path, { recursive: true });
  writeFileSync(join(path, "README.md"), `# ${path}\n`, "utf8");
  git(path, "init");
  git(path, "add", "README.md");
  git(path, "commit", "-m", "initial");
}

// <parent>/app1-specdojo is the project repository; app1 and app2 are product repositories
// beside it. app2 declares integration_branch "release", which is ahead of its current branch.
function setup(options: { withProducts?: boolean } = {}): Fixture {
  const parent = mkdtempSync(join(tmpdir(), "specdojo-task-repos-"));
  const repo = join(parent, "app1-specdojo");
  const worktreeBase = join(parent, "worktrees");
  const schedulePath = join(repo, "schedule");
  const executionPath = join(repo, "execution");
  initRepository(repo);
  mkdirSync(schedulePath, { recursive: true });
  for (const dir of ["events", "plans", "results"]) {
    mkdirSync(join(executionPath, "exec", dir), { recursive: true });
  }

  const products: ProductRepo[] = [];
  if (options.withProducts !== false) {
    const app1 = join(parent, "app1");
    const app2 = join(parent, "app2");
    initRepository(app1);
    initRepository(app2);
    git(app2, "branch", "release");
    git(app2, "checkout", "release");
    writeFile(join(app2, "RELEASE.md"), "release only\n");
    git(app2, "add", "RELEASE.md");
    git(app2, "commit", "-m", "release commit");
    git(app2, "checkout", "-");
    products.push(
      { name: "app1", repoRoot: app1, install: true, build: true },
      { name: "app2", repoRoot: app2, integrationBranch: "release", install: true, build: true },
    );
  }

  process.env.SPECDOJO_SCHEDULE_PATH = schedulePath;
  process.env.SPECDOJO_EXECUTION_PATH = executionPath;
  delete process.env.SPECDOJO_PROJECT;

  const fixture: Fixture = {
    parent,
    repo,
    worktreeBase,
    schedulePath,
    executionPath,
    context: { repoRoot: repo, schedulePath, executionPath },
    products,
  };
  fixtures.push(fixture);
  return fixture;
}

function checkpointPaths(fixture: Fixture): string[] {
  const planPath = join(fixture.executionPath, "exec", "plans", `${TASK_ID}-plan.md`);
  const resultPath = join(fixture.executionPath, "exec", "results", `${TASK_ID}-result.md`);
  const claimPath = join(
    fixture.executionPath,
    "exec",
    "events",
    `20260613T000000Z_agent_${TASK_ID}_claim.json`,
  );
  if (!existsSync(planPath)) writeFile(planPath, `# Plan ${TASK_ID}\n`);
  if (!existsSync(resultPath)) writeFile(resultPath, `# Result ${TASK_ID}\n`);
  if (!existsSync(claimPath)) {
    writeFile(
      claimPath,
      JSON.stringify({ v: 1, ts: "2026-06-13T00:00:00Z", type: "claim", task_id: TASK_ID }) + "\n",
    );
  }
  return [planPath, resultPath, claimPath];
}

async function prepare(fixture: Fixture): Promise<ExecWorktree> {
  return await checkpointAndEnsureWorktree({
    context: fixture.context,
    worktreeTaskId: WORKTREE_TASK_ID,
    base: fixture.worktreeBase,
    checkpointPaths: checkpointPaths(fixture),
    commitMessage: `exec(${TASK_ID}): prepare execution`,
    products: fixture.products,
  });
}

function branchExists(repoRoot: string, branch: string): boolean {
  return (
    gitResult(repoRoot, ["show-ref", "--verify", "--quiet", `refs/heads/${branch}`]).status === 0
  );
}

function removeRegisteredWorktrees(repoRoot: string): void {
  if (!existsSync(repoRoot)) return;
  for (const line of git(repoRoot, "worktree", "list", "--porcelain").split("\n")) {
    if (!line.startsWith("worktree ")) continue;
    const path = line.slice("worktree ".length);
    if (path === repoRoot) continue;
    try {
      git(repoRoot, "worktree", "remove", "--force", path);
    } catch {
      // best effort cleanup
    }
  }
}

function commitIntegrationFixture(worktree: ExecWorktree): void {
  for (const product of worktree.repos ?? []) {
    writeFile(join(product.path, `${product.name}.txt`), `${product.name} change\n`);
    git(product.path, "add", `${product.name}.txt`);
    git(product.path, "commit", "-m", `change ${product.name}`);
  }
  writeFile(join(worktree.path, "project.txt"), "project change\n");
  git(worktree.path, "add", "project.txt");
  git(worktree.path, "commit", "-m", "change project");
}

function rejectMergeCommit(repoRoot: string): () => void {
  const hook = join(repoRoot, ".git", "hooks", "pre-merge-commit");
  writeFile(hook, "#!/bin/sh\necho intentional merge failure >&2\nexit 1\n");
  chmodSync(hook, 0o755);
  return () => rmSync(hook, { force: true });
}

function integrateFixture(
  fixture: Fixture,
  worktree: ExecWorktree,
  record: RepoIntegrationRecorder = () => undefined,
): Promise<void> {
  // checkpointAndEnsureWorktree leaves the runner-owned plan / result / claim copies visible in
  // the integration-target checkout. The production register path releases exactly these paths
  // before merging, so the preflight fixture must apply the same exclusion instead of treating
  // its own bookkeeping as an overlapping user change.
  const releasePaths = checkpointPaths(fixture);
  return integrateTaskRepositories({
    worktree,
    mergeMessage: `exec(${TASK_ID}): integrate repositories`,
    checkProject: () =>
      projectMergeBlockers({
        context: fixture.context,
        worktree,
        taskId: TASK_ID,
        releasePaths,
      }),
    beforeProjectMerge: () => undefined,
    mergeProject: async () =>
      await mergeWorktreeIntoCurrent({
        context: fixture.context,
        worktree,
        taskId: TASK_ID,
        message: `exec(${TASK_ID}): integrate repositories`,
        releaseRootPaths: releasePaths,
      }),
    record,
  });
}

function lastRecordedStatus(
  records: ReadonlyArray<readonly [repo: string, status: string | undefined]>,
  repo: string,
): string | undefined {
  for (let index = records.length - 1; index >= 0; index -= 1) {
    if (records[index]?.[0] === repo) return records[index]?.[1];
  }
  return undefined;
}

afterEach(() => {
  while (fixtures.length > 0) {
    const fixture = fixtures.pop()!;
    try {
      removeRegisteredWorktrees(fixture.repo);
      for (const product of fixture.products) removeRegisteredWorktrees(product.repoRoot);
    } finally {
      rmSync(fixture.parent, { recursive: true, force: true });
    }
  }
  for (const [key, value] of Object.entries(originalEnv)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
});

describe("multi-repository task worktrees", () => {
  it("rejects preparing a missing product repository with its name and resolved path", async () => {
    const fixture = setup();
    const missingRoot = join(fixture.repo, "missing-product");
    const products = resolveProductRepos(fixture.repo, {
      repos: [{ name: "missing", path: "missing-product" }],
    });

    await expect(
      ensureProductWorktrees({
        products,
        worktreeBase: fixture.worktreeBase,
        taskId: WORKTREE_TASK_ID,
      }),
    ).rejects.toThrow(
      `Product repository "missing" does not exist: ${missingRoot} (check repos[].path)`,
    );
    expect(existsSync(join(fixture.worktreeBase, TASK_DIR_NAME, "missing"))).toBe(false);
  });

  it("blocks integration with the resolved path when the product checkout disappears", async () => {
    const fixture = setup();
    const worktree = await prepare(fixture);
    const product = worktree.repos![0]!;
    const missingRoot = join(fixture.repo, "missing-product");

    expect(productMergeBlockers({ ...product, repoRoot: missingRoot })).toEqual([
      {
        repo: product.name,
        message: `Product repository does not exist: ${missingRoot} (check repos[].path)`,
      },
    ]);
  });

  it("creates <base>/<task>/project and one worktree per product repository", async () => {
    const fixture = setup();

    const worktree = await prepare(fixture);

    const taskDir = join(fixture.worktreeBase, TASK_DIR_NAME);
    expect(worktree.path).toBe(join(taskDir, "project"));
    expect(worktree.branch).toBe(`exec/${TASK_DIR_NAME}`);
    expect(worktree.repos?.map((product) => [product.name, product.path, product.branch])).toEqual([
      ["app1", join(taskDir, "app1"), DEFAULT_PRODUCT_BRANCH],
      ["app2", join(taskDir, "app2"), DEFAULT_PRODUCT_BRANCH],
    ]);
    expect(git(worktree.path, "log", "-1", "--pretty=%s")).toBe(
      `exec(${TASK_ID}): prepare execution`,
    );
    // Product branches start from the integration target without the project checkpoint.
    expect(git(join(taskDir, "app1"), "log", "-1", "--pretty=%s")).toBe("initial");
    expect(git(join(taskDir, "app2"), "log", "-1", "--pretty=%s")).toBe("release commit");
  });

  it("builds the project worktree only after the sibling product worktrees exist", async () => {
    const fixture = setup();
    // Stand-in for `specdojo build`: like the config loader, it fails while a repos[].path
    // (`../app1`, `../app2` beside the project worktree) is missing.
    writeFile(join(fixture.repo, ".specdojo", "specdojo.config.json"), "{}\n");
    writeFile(
      join(fixture.repo, "dist", "specdojo.js"),
      [
        'const { existsSync, appendFileSync } = require("node:fs");',
        'const { resolve } = require("node:path");',
        'for (const name of ["app1", "app2"]) {',
        '  if (!existsSync(resolve("..", name))) {',
        "    process.stderr.write(`repos[].path does not exist: ../${name}\\n`);",
        "    process.exit(1);",
        "  }",
        "}",
        'appendFileSync(resolve("..", "build.log"), `${process.argv[2]}\\n`);',
        "",
      ].join("\n"),
    );
    writeFile(join(fixture.repo, "package.json"), '{"type":"commonjs"}\n');
    git(fixture.repo, "add", ".specdojo", "dist", "package.json");
    git(fixture.repo, "commit", "-m", "add build stand-in");

    const worktree = await prepare(fixture);

    const taskDir = join(fixture.worktreeBase, TASK_DIR_NAME);
    expect(worktree.repos?.map((product) => product.path)).toEqual([
      join(taskDir, "app1"),
      join(taskDir, "app2"),
    ]);
    expect(readFileSync(join(taskDir, "build.log"), "utf8")).toBe("build\n");
    expect(git(worktree.path, "log", "-1", "--pretty=%s")).toBe(
      `exec(${TASK_ID}): prepare execution`,
    );
  });

  it("creates missing product worktrees before rebuilding a reused project worktree", async () => {
    const fixture = setup();
    await prepare(fixture);
    const taskDir = join(fixture.worktreeBase, TASK_DIR_NAME);
    // A previous prepare that stopped before the product worktrees were created.
    for (const product of fixture.products) removeRegisteredWorktrees(product.repoRoot);
    expect(existsSync(join(taskDir, "app1"))).toBe(false);

    const reused = await prepare(fixture);

    expect(reused.created).toBe(false);
    expect(reused.repos?.map((product) => [product.path, product.created])).toEqual([
      [join(taskDir, "app1"), true],
      [join(taskDir, "app2"), true],
    ]);
  });

  it("runs npm ci in a product worktree with a tracked package-lock.json and skips one without", async () => {
    const fixture = setup();
    const [app1] = fixture.products;
    writeFile(join(app1!.repoRoot, "package.json"), '{"name":"app1","version":"1.0.0"}\n');
    writeFile(
      join(app1!.repoRoot, "package-lock.json"),
      '{"name":"app1","version":"1.0.0","lockfileVersion":3,"packages":{}}\n',
    );
    git(app1!.repoRoot, "add", "package.json", "package-lock.json");
    git(app1!.repoRoot, "commit", "-m", "add lock");
    // Stand-in for npm on PATH: records where and how it ran, without network access.
    const bin = join(fixture.parent, "bin");
    const npmLog = join(fixture.parent, "npm.log");
    writeFile(join(bin, "npm"), `#!/bin/sh\nprintf '%s %s\\n' "$(pwd -P)" "$*" >> '${npmLog}'\n`);
    chmodSync(join(bin, "npm"), 0o755);
    process.env.PATH = `${bin}${delimiter}${process.env.PATH ?? ""}`;
    const stdout = vi.spyOn(process.stdout, "write").mockImplementation(() => true);
    let output = "";

    try {
      await prepare(fixture);
      output = stdout.mock.calls.map(([chunk]) => String(chunk)).join("");
    } finally {
      stdout.mockRestore();
    }

    const taskDir = join(fixture.worktreeBase, TASK_DIR_NAME);
    expect(readFileSync(npmLog, "utf8")).toBe(
      `${realpathSync(join(taskDir, "app1"))} ci --include=dev --prefer-offline --no-audit --no-fund\n`,
    );
    expect(output).toContain(
      `Skipping worktree dependencies: no tracked package-lock.json in ${join(taskDir, "app2")}\n`,
    );
  });

  it("reuses every worktree of the task on a second prepare", async () => {
    const fixture = setup();
    await prepare(fixture);

    const reused = await prepare(fixture);

    expect(reused.created).toBe(false);
    expect(reused.repos?.map((product) => product.created)).toEqual([false, false]);
  });

  it("passes product worktree paths to the agent as SPECDOJO_REPO_<NAME>", async () => {
    const fixture = setup();
    const worktree = await prepare(fixture);

    const env = productRepoEnvironment(worktree.path, worktree.repos);

    expect(env).toEqual({
      SPECDOJO_REPO_PROJECT: worktree.path,
      SPECDOJO_REPO_NAMES: "app1,app2",
      SPECDOJO_REPO_APP1: worktree.repos?.[0]?.path,
      SPECDOJO_REPO_APP2: worktree.repos?.[1]?.path,
    });
  });

  it("refuses to commit the project side while a product worktree has changes outside exec run integration", async () => {
    const fixture = setup();
    const worktree = await prepare(fixture);
    writeFile(join(worktree.path, "docs", "a.md"), "project change\n");
    writeFile(join(worktree.repos![1]!.path, "src", "feature.ts"), "export {};\n");

    expect(() =>
      commitWorktreeChanges({ context: fixture.context, worktree, taskId: TASK_ID }),
    ).toThrow(
      /product repository changes are not integrated: app2 \(uncommitted app2:src\/feature\.ts\)/,
    );
    expect(git(worktree.path, "log", "-1", "--pretty=%s")).toBe(
      `exec(${TASK_ID}): prepare execution`,
    );
  });

  it("removes every repository worktree, branch, and the task directory after integration", async () => {
    const fixture = setup();
    const worktree = await prepare(fixture);
    writeFile(join(worktree.path, "docs", "a.md"), "project change\n");
    commitWorktreeChanges({ context: fixture.context, worktree, taskId: TASK_ID });
    await mergeWorktreeIntoCurrent({
      context: fixture.context,
      worktree,
      taskId: TASK_ID,
      releaseRootPaths: checkpointPaths(fixture),
    });

    removeWorktree({ context: fixture.context, worktree, taskId: TASK_ID, deleteBranch: true });

    expect(existsSync(join(fixture.worktreeBase, TASK_DIR_NAME))).toBe(false);
    expect(branchExists(fixture.repo, worktree.branch)).toBe(false);
    for (const product of fixture.products) {
      expect(branchExists(product.repoRoot, worktree.branch)).toBe(false);
    }
    expect(readFileSync(join(fixture.repo, "docs", "a.md"), "utf8")).toBe("project change\n");
  });

  it("removes no worktree while any product worktree cannot be removed", async () => {
    const fixture = setup();
    const worktree = await prepare(fixture);
    writeFile(join(worktree.path, "docs", "a.md"), "project change\n");
    commitWorktreeChanges({ context: fixture.context, worktree, taskId: TASK_ID });
    await mergeWorktreeIntoCurrent({
      context: fixture.context,
      worktree,
      taskId: TASK_ID,
      releaseRootPaths: checkpointPaths(fixture),
    });
    writeFile(join(worktree.repos![0]!.path, "late.txt"), "late product change\n");

    expect(() =>
      removeWorktree({ context: fixture.context, worktree, taskId: TASK_ID, deleteBranch: true }),
    ).toThrow(/Product worktrees cannot be removed: app1 has uncommitted changes: app1:late\.txt/);
    expect(existsSync(worktree.path)).toBe(true);
    expect(worktree.repos?.every((product) => existsSync(product.path))).toBe(true);
  });

  it("discards stale worktrees and exec branches of every repository", async () => {
    const fixture = setup();
    const worktree = await prepare(fixture);
    writeFile(join(worktree.repos![0]!.path, "abandoned.txt"), "abandoned\n");

    const discarded = discardStaleExecWorktree({
      context: fixture.context,
      worktreeTaskId: WORKTREE_TASK_ID,
      products: fixture.products,
    });

    expect(discarded).toBe(
      `exec/${TASK_DIR_NAME}, app1:${DEFAULT_PRODUCT_BRANCH}, app2:${DEFAULT_PRODUCT_BRANCH}`,
    );
    expect(existsSync(join(fixture.worktreeBase, TASK_DIR_NAME))).toBe(false);
    for (const repoRoot of [fixture.repo, ...fixture.products.map((product) => product.repoRoot)]) {
      expect(branchExists(repoRoot, worktree.branch)).toBe(false);
    }
  });

  it("detects orphaned product exec branches and prunes only merged ones", () => {
    const fixture = setup();
    const [app1, app2] = fixture.products;
    git(app1!.repoRoot, "branch", "exec/prj-0001-T-merged");
    git(app2!.repoRoot, "branch", "exec/prj-0001-T-unmerged", "release");
    git(app2!.repoRoot, "checkout", "exec/prj-0001-T-unmerged");
    writeFile(join(app2!.repoRoot, "unmerged.txt"), "work\n");
    git(app2!.repoRoot, "add", "unmerged.txt");
    git(app2!.repoRoot, "commit", "-m", "unmerged work");
    git(app2!.repoRoot, "checkout", "-");
    git(app1!.repoRoot, "branch", "exec/prj-0002-T-other");

    const orphaned = listOrphanedProductExecBranches(fixture.products, "prj-0001");
    const pruned = pruneOrphanedProductExecBranches({
      products: fixture.products,
      projectId: "prj-0001",
    });

    expect(orphaned).toEqual([
      { repo: "app1", branch: "exec/prj-0001-T-merged", mergedIntoTarget: true },
      { repo: "app2", branch: "exec/prj-0001-T-unmerged", mergedIntoTarget: false },
    ]);
    expect(pruned).toEqual(orphaned);
    expect(branchExists(app1!.repoRoot, "exec/prj-0001-T-merged")).toBe(false);
    expect(branchExists(app2!.repoRoot, "exec/prj-0001-T-unmerged")).toBe(true);
    expect(branchExists(app1!.repoRoot, "exec/prj-0002-T-other")).toBe(true);
  });

  it("detects protected configuration and Git state changes per repository", async () => {
    const fixture = setup();
    const worktree = await prepare(fixture);
    const repos = [
      { root: worktree.path },
      ...worktree.repos!.map((product) => ({ name: product.name, root: product.path })),
    ];
    const protectedBefore = captureAgentProtectedConfigAcrossRepos(repos);
    const gitStateBefore = captureAgentGitStateAcrossRepos(repos);

    writeFile(join(worktree.repos![0]!.path, "package.json"), "{}\n");
    writeFile(join(worktree.repos![1]!.path, "agent.txt"), "agent commit\n");
    git(worktree.repos![1]!.path, "add", "agent.txt");
    git(worktree.repos![1]!.path, "commit", "-m", "agent commit");

    expect(qualifiedRepoPaths(changedAgentProtectedConfigAcrossRepos(protectedBefore))).toEqual([
      "app1:package.json",
    ]);
    expect(qualifiedGitStateFields(changedAgentGitStateAcrossRepos(gitStateBefore))).toEqual([
      "app2:HEAD",
    ]);
  });

  it("records product changes in executor evidence as <repo>:<path>", async () => {
    const fixture = setup();
    const worktree = await prepare(fixture);
    const products = worktree.repos!.map((product) => ({ name: product.name, path: product.path }));
    writeFile(join(worktree.path, "docs", "a.md"), "project change\n");
    writeFile(join(worktree.repos![0]!.path, "src", "index.ts"), "export {};\n");
    const before = snapshotWorktreeChanges(worktree.path, products);

    const recorded = recordExecutorEvidence({
      repoRoot: fixture.repo,
      worktreePath: worktree.path,
      executionPath: fixture.executionPath,
      taskId: TASK_ID,
      runId: "run-1",
      actor: "edit-agent",
      status: "succeeded",
      startedAt: "2026-06-13T00:00:00Z",
      completedAt: "2026-06-13T00:01:00Z",
      exitCode: 0,
      attempts: 1,
      stdout: "",
      stderr: "",
      productWorktrees: products,
    });

    expect([...before.keys()].sort()).toEqual(["app1:src/index.ts", "docs/a.md"]);
    expect(recorded.evidence.changes.map((change) => change.path).sort()).toEqual([
      "app1:src/index.ts",
      "docs/a.md",
    ]);
  });

  it("keeps every repository pending when the first product merge fails, then resumes", async () => {
    const fixture = setup();
    const worktree = await prepare(fixture);
    commitIntegrationFixture(worktree);
    const app1 = worktree.repos![0]!;
    const removeHook = rejectMergeCommit(app1.repoRoot);
    const records: Array<readonly [string, string | undefined]> = [];
    const record: RepoIntegrationRecorder = (repo, patch) => {
      records.push([repo, patch.status]);
    };

    await expect(integrateFixture(fixture, worktree, record)).rejects.toThrow(
      /integrated repositories: none; not integrated: app1, app2, project/,
    );
    expect(lastRecordedStatus(records, "app1")).toBe("failed");
    expect(lastRecordedStatus(records, "app2")).toBe("pending");
    expect(lastRecordedStatus(records, "project")).toBe("pending");
    expect(
      gitResult(app1.repoRoot, [
        "merge-base",
        "--is-ancestor",
        app1.branch,
        productIntegrationTarget(app1),
      ]).status,
    ).toBe(1);

    removeHook();
    await integrateFixture(fixture, worktree, record);
    expect(lastRecordedStatus(records, "app1")).toBe("merged");
    expect(lastRecordedStatus(records, "app2")).toBe("merged");
    expect(lastRecordedStatus(records, "project")).toBe("merged");
    for (const product of worktree.repos!) {
      expect(
        gitResult(product.repoRoot, [
          "merge-base",
          "--is-ancestor",
          product.branch,
          productIntegrationTarget(product),
        ]).status,
      ).toBe(0);
    }
    expect(
      gitResult(fixture.repo, ["merge-base", "--is-ancestor", worktree.branch, "HEAD"]).status,
    ).toBe(0);
  });

  it("does not merge an earlier product when a later repository fails preflight", async () => {
    const fixture = setup();
    const worktree = await prepare(fixture);
    commitIntegrationFixture(worktree);
    const [app1, app2] = worktree.repos!;
    git(app2!.repoRoot, "checkout", "release");
    writeFile(join(app2!.repoRoot, "app2.txt"), "conflicting target change\n");
    git(app2!.repoRoot, "add", "app2.txt");
    git(app2!.repoRoot, "commit", "-m", "conflict on integration target");

    await expect(integrateFixture(fixture, worktree)).rejects.toThrow(
      /pre-integration check failed \(no repository was integrated in this attempt\)/,
    );
    expect(
      gitResult(app1!.repoRoot, [
        "merge-base",
        "--is-ancestor",
        app1!.branch,
        productIntegrationTarget(app1!),
      ]).status,
    ).toBe(1);
    expect(
      gitResult(fixture.repo, ["merge-base", "--is-ancestor", worktree.branch, "HEAD"]).status,
    ).toBe(1);
  });

  it.each(["project", "product"])(
    "preserves unrelated staged changes in the %s while integrating repositories",
    async (target) => {
      const fixture = setup();
      const worktree = await prepare(fixture);
      commitIntegrationFixture(worktree);
      const app1 = worktree.repos![0]!;
      const checkout = target === "project" ? fixture.repo : app1.repoRoot;
      writeFile(join(checkout, "unrelated.txt"), "keep staged\n");
      git(checkout, "add", "unrelated.txt");
      const index = git(checkout, "diff", "--cached", "--binary");

      await integrateFixture(fixture, worktree);
      expect(gitResult(checkout, ["show", "HEAD:unrelated.txt"]).status).not.toBe(0);
      expect(git(checkout, "diff", "--cached", "--binary")).toBe(index);
      expect(readFileSync(join(checkout, "unrelated.txt"), "utf8")).toBe("keep staged\n");
    },
  );

  // PJR-SQKV
  it("integrates no repository while a crashed product merge left staged work", async () => {
    const fixture = setup();
    const worktree = await prepare(fixture);
    commitIntegrationFixture(worktree);
    const app1 = worktree.repos![0]!;
    const head = git(app1.repoRoot, "rev-parse", "HEAD");
    writeFile(join(app1.repoRoot, "unrelated.txt"), "keep staged\n");
    git(app1.repoRoot, "add", "unrelated.txt");
    crashDuringIntegration(app1.repoRoot, app1.branch);

    await expect(integrateFixture(fixture, worktree)).rejects.toThrow(/staged\.patch/);
    await expect(mergeProductIntoTarget({ product: app1, message: "merge" })).rejects.toThrow(
      /staged\.patch/,
    );
    expect(git(app1.repoRoot, "rev-parse", "HEAD")).toBe(head);
  });

  it("allows unrelated uncommitted files on product and project integration targets", async () => {
    const fixture = setup();
    const worktree = await prepare(fixture);
    commitIntegrationFixture(worktree);
    const app1 = worktree.repos![0]!;
    writeFile(join(app1.repoRoot, "local-notes.txt"), "unrelated product work\n");
    writeFile(join(fixture.repo, "local-notes.txt"), "unrelated project work\n");

    await integrateFixture(fixture, worktree);

    expect(readFileSync(join(app1.repoRoot, "local-notes.txt"), "utf8")).toBe(
      "unrelated product work\n",
    );
    expect(readFileSync(join(fixture.repo, "local-notes.txt"), "utf8")).toBe(
      "unrelated project work\n",
    );
    expect(
      gitResult(fixture.repo, ["merge-base", "--is-ancestor", worktree.branch, "HEAD"]).status,
    ).toBe(0);
  });

  it("records the first product as integrated when the second fails and skips it on resume", async () => {
    const fixture = setup();
    const worktree = await prepare(fixture);
    commitIntegrationFixture(worktree);
    const [app1, app2] = worktree.repos!;
    git(app2!.repoRoot, "checkout", "release");
    const removeHook = rejectMergeCommit(app2!.repoRoot);
    const records: Array<readonly [string, string | undefined]> = [];
    const record: RepoIntegrationRecorder = (repo, patch) => {
      records.push([repo, patch.status]);
    };

    await expect(integrateFixture(fixture, worktree, record)).rejects.toThrow(
      /integrated repositories: app1; not integrated: app2, project/,
    );
    expect(lastRecordedStatus(records, "app1")).toBe("merged");
    expect(lastRecordedStatus(records, "app2")).toBe("failed");
    expect(lastRecordedStatus(records, "project")).toBe("pending");
    const firstMerge = git(app1!.repoRoot, "rev-parse", productIntegrationTarget(app1!));
    expect(
      gitResult(app1!.repoRoot, [
        "merge-base",
        "--is-ancestor",
        app1!.branch,
        productIntegrationTarget(app1!),
      ]).status,
    ).toBe(0);
    expect(
      gitResult(app2!.repoRoot, ["merge-base", "--is-ancestor", app2!.branch, "release"]).status,
    ).toBe(1);

    removeHook();
    await integrateFixture(fixture, worktree, record);
    expect(lastRecordedStatus(records, "app1")).toBe("merged");
    expect(lastRecordedStatus(records, "app2")).toBe("merged");
    expect(lastRecordedStatus(records, "project")).toBe("merged");
    expect(git(app1!.repoRoot, "rev-parse", productIntegrationTarget(app1!))).toBe(firstMerge);
    expect(
      gitResult(app2!.repoRoot, ["merge-base", "--is-ancestor", app2!.branch, "release"]).status,
    ).toBe(0);
  });

  it("keeps both products integrated when the project fails and resumes at the project", async () => {
    const fixture = setup();
    const worktree = await prepare(fixture);
    commitIntegrationFixture(worktree);
    const removeHook = rejectMergeCommit(fixture.repo);
    const records: Array<readonly [string, string | undefined]> = [];
    const record: RepoIntegrationRecorder = (repo, patch) => {
      records.push([repo, patch.status]);
    };

    await expect(integrateFixture(fixture, worktree, record)).rejects.toThrow(
      /integrated repositories: app1, app2; not integrated: project/,
    );
    expect(lastRecordedStatus(records, "app1")).toBe("merged");
    expect(lastRecordedStatus(records, "app2")).toBe("merged");
    expect(lastRecordedStatus(records, "project")).toBe("failed");
    const productHeads = worktree.repos!.map((product) =>
      git(product.repoRoot, "rev-parse", productIntegrationTarget(product)),
    );
    expect(
      gitResult(fixture.repo, ["merge-base", "--is-ancestor", worktree.branch, "HEAD"]).status,
    ).toBe(1);

    removeHook();
    await integrateFixture(fixture, worktree, record);
    expect(lastRecordedStatus(records, "app1")).toBe("merged");
    expect(lastRecordedStatus(records, "app2")).toBe("merged");
    expect(lastRecordedStatus(records, "project")).toBe("merged");
    expect(
      worktree.repos!.map((product) =>
        git(product.repoRoot, "rev-parse", productIntegrationTarget(product)),
      ),
    ).toEqual(productHeads);
    expect(
      gitResult(fixture.repo, ["merge-base", "--is-ancestor", worktree.branch, "HEAD"]).status,
    ).toBe(0);
  });

  it("adds the qualified Refs trailer to product commits and records the trace after integration", async () => {
    const fixture = setup();
    const worktree = await prepare(fixture);
    const [app1, app2] = worktree.repos!;
    writeFile(join(app1!.path, "src", "feature.ts"), "export const feature = 1;\n");
    writeFile(join(worktree.path, "project.txt"), "project change\n");
    git(worktree.path, "add", "project.txt");
    git(worktree.path, "commit", "-m", "change project");
    const subject = "exec(register PJR-30SW): trace product integration";
    const productMessage = withCommitTrailers(subject, [refsTrailer("prj-0001", "PJR-30SW")]);
    const resultPath = join(fixture.parent, "result.md");
    writeFile(resultPath, "# Edit Result\n\n## 1. 実施内容\n\n- done\n");
    const releasePaths = checkpointPaths(fixture);

    const outcomes = commitProductWorktrees({ worktree, message: productMessage });
    await integrateTaskRepositories({
      worktree,
      mergeMessage: `${subject}\n\nTransition: start → review\nRefs: prj-0001:PJR-30SW`,
      productMergeMessage: productMessage,
      checkProject: () =>
        projectMergeBlockers({ context: fixture.context, worktree, taskId: TASK_ID, releasePaths }),
      beforeProjectMerge: () =>
        recordResultTrace({
          resultPath,
          traceKey: "prj-0001:PJR-30SW",
          traces: worktree.repos!.map(productIntegrationTrace),
          recordedAt: "2026-10-01T00:00:00.000Z",
        }),
      mergeProject: async () =>
        await mergeWorktreeIntoCurrent({
          context: fixture.context,
          worktree,
          taskId: TASK_ID,
          message: subject,
          releaseRootPaths: releasePaths,
        }),
    });

    expect(outcomes.map((outcome) => [outcome.repo, outcome.committed])).toEqual([
      ["app1", true],
      ["app2", false],
    ]);
    expect(git(app1!.path, "log", "-1", "--format=%B")).toBe(
      `${subject}\n\nRefs: prj-0001:PJR-30SW`,
    );
    const target = productIntegrationTarget(app1!);
    const mergeCommit = git(app1!.repoRoot, "rev-parse", target);
    const mergeBody = git(app1!.repoRoot, "log", "-1", "--format=%B", target);
    expect(git(app1!.repoRoot, "rev-list", "--parents", "-n", "1", target).split(" ")).toHaveLength(
      3,
    );
    expect(mergeBody).toBe(`${subject}\n\nRefs: prj-0001:PJR-30SW`);
    expect(mergeBody).not.toContain("Transition:");
    expect(
      git(app1!.repoRoot, "log", target, "--grep=^Refs: prj-0001:PJR-30SW$", "--format=%H"),
    ).toBe([mergeCommit, git(app1!.repoRoot, "rev-parse", app1!.branch)].join("\n"));
    expect(git(app2!.repoRoot, "log", "-1", "--format=%s", "release")).toBe("release commit");

    const result = readFileSync(resultPath, "utf8");
    expect(result).toContain("## 2. トレーサビリティ\n");
    expect(result).toMatch(
      new RegExp(
        `\\| \`app1\` +\\| \`${target}\` +\\| \`${app1!.branch}\` +\\| merged +\\| not applicable \\| \`${mergeCommit}\``,
      ),
    );
    expect(result).toMatch(
      /\| `app2` +\| `release` +\| `feature\/[^`]+` +\| unchanged +\| not applicable \| not applicable \(no changes\)/,
    );
  });

  it("commits root new files and excludes tmp/ in product repos without tracked directories", async () => {
    const fixture = setup();
    const worktree = await prepare(fixture);
    const [app1] = worktree.repos!;

    // app1 has only README.md at HEAD (0 tracked directories)
    expect(git(app1!.path, "ls-tree", "-d", "HEAD")).toBe("");

    // Create root new files and a scratch file in tmp/
    writeFile(join(app1!.path, ".gitignore"), "node_modules/\n");
    writeFile(join(app1!.path, "settings.json"), '{"env": "test"}\n');
    writeFile(join(app1!.path, "tmp", "scratch.txt"), "temporary scratch\n");

    const scopeLogPath = join(fixture.parent, "integrate.log");
    const resultPath = join(fixture.parent, "result.md");
    writeFile(
      resultPath,
      "# Edit Result\n\n## 1. 実施内容\n\n- done\n\n## 3. 申し送り\n\n- 特になし\n",
    );

    const outcomes = commitProductWorktrees({
      worktree,
      message: "exec(register PJR-GBVM): add initial config",
      scopeLogPath,
      resultPath,
    });

    // Root new files committed, tmp/ excluded
    const app1Outcome = outcomes.find((o) => o.repo === "app1")!;
    expect(app1Outcome.committed).toBe(true);
    expect(app1Outcome.targets.sort()).toEqual([".gitignore", "settings.json"]);
    expect(app1Outcome.outOfScope).toEqual([]);
    expect(app1Outcome.rootNewFiles.sort()).toEqual([".gitignore", "settings.json"]);

    // git log shows committed root files, but not tmp/
    const committedFiles = git(app1!.path, "log", "-1", "--name-only")
      .split("\n")
      .map((f) => f.trim())
      .filter(Boolean);
    expect(committedFiles).toContain(".gitignore");
    expect(committedFiles).toContain("settings.json");
    expect(committedFiles).not.toContain("tmp/scratch.txt");

    // tmp/scratch.txt remains untracked in worktree
    expect(git(app1!.path, "status", "--porcelain", "-uall")).toContain("?? tmp/scratch.txt");

    // scopeLogPath (integrate.log) lists root new files under 最上位に追加したファイル:
    const logContent = readFileSync(scopeLogPath, "utf8");
    expect(logContent).toContain(
      "最上位に追加したファイル:\n  app1:.gitignore\n  app1:settings.json\n",
    );
    expect(logContent).not.toContain("scratch.txt");

    // resultPath 申し送り contains root new files
    const resultContent = readFileSync(resultPath, "utf8");
    expect(resultContent).toContain(
      "- 最上位に追加したファイル: `app1:.gitignore`, `app1:settings.json`\n",
    );

    // productMergeBlockers does not block because tmp/ is excluded and root files were committed
    const blockers = productMergeBlockers(app1!);
    expect(blockers).toEqual([]);
  });

  it("explains new product directories in stderr, the integration error, log and handoff", async () => {
    const fixture = setup();
    const worktree = await prepare(fixture);
    const [app1, app2] = worktree.repos!;
    const originalHeads = worktree.repos!.map((product) =>
      git(product.repoRoot, "rev-parse", productIntegrationTarget(product)),
    );
    writeFile(join(app1!.path, "presentations", "deck.md"), "# Deck\n");
    writeFile(join(app1!.path, "presentations", "notes.md"), "# Notes\n");
    writeFile(join(app2!.path, "assets", "cover.svg"), "<svg/>\n");
    const scopeLogPath = join(fixture.parent, "integrate.log");
    const resultPath = join(fixture.parent, "result.md");
    writeFile(resultPath, "# Edit Result\n\n## 3. 申し送り\n\n- 特になし\n");
    const stderr = vi.spyOn(process.stderr, "write").mockImplementation(() => true);
    let stopLine: string;
    try {
      const outcomes = commitProductWorktrees({
        worktree,
        message: "add deliverables",
        scopeLogPath,
        resultPath,
      });
      expect(outcomes.map((outcome) => outcome.committed)).toEqual([false, false]);
      stopLine = stderr.mock.calls.map(([chunk]) => String(chunk)).join("");
    } finally {
      stderr.mockRestore();
    }
    expect(stopLine).toMatch(/^commit-scope: integration blocked;/);
    const log = readFileSync(scopeLogPath, "utf8");
    const handoff = readFileSync(resultPath, "utf8");
    for (const text of [stopLine, log, handoff]) {
      expect(text).toContain("app1:presentations/deck.md");
      expect(text).toContain("app2:assets/cover.svg");
      expect(text).toContain("HEAD にない新しい最上位のフォルダ（app1:presentations/）");
      expect(text).toContain("HEAD にない新しい最上位のフォルダ（app2:assets/）");
      expect(text).toContain("統合先ブランチにそのフォルダの README などを先に commit");
      expect(text).toContain("その commit を task worktree に取り込んでから統合を再開");
      expect(text).toContain("tmp/ へ移す");
    }
    await expect(integrateFixture(fixture, worktree)).rejects.toThrow(
      /HEAD にない新しい最上位のフォルダ（app1:presentations\/）.*README.*統合を再開/,
    );
    expect(
      worktree.repos!.map((product) =>
        git(product.repoRoot, "rev-parse", productIntegrationTarget(product)),
      ),
    ).toEqual(originalHeads);
    expect(readFileSync(join(app1!.path, "presentations", "deck.md"), "utf8")).toBe("# Deck\n");
    expect(readFileSync(join(app2!.path, "assets", "cover.svg"), "utf8")).toBe("<svg/>\n");
  });

  it.each([
    { target: "app1:presentations/", allowed: ["presentations/deck.md", "presentations/notes.md"] },
    { target: "app1:presentations/deck.md", allowed: ["presentations/deck.md"] },
  ])(
    "keeps product new-file permissions limited to the declared $target",
    async ({ target, allowed }) => {
      const fixture = setup();
      const worktree = await prepare(fixture);
      const [app1, app2] = worktree.repos!;
      for (const product of [app1!, app2!]) {
        writeFile(join(product.path, "presentations", "deck.md"), "# Deck\n");
        writeFile(join(product.path, "presentations", "notes.md"), "# Notes\n");
      }
      writeFile(join(app1!.path, "presentations-extra", "scratch.md"), "# Scratch\n");
      writeFile(join(app1!.path, "tmp", "scratch.md"), "# Temporary\n");
      const outcomes = commitProductWorktrees({
        worktree,
        message: "add declared deliverables",
        targets: [target, "app1:tmp/"],
      });
      expect(outcomes[0]!.targets).toEqual(allowed);
      expect(outcomes[0]!.outOfScope).toEqual([
        "presentations-extra/scratch.md",
        ...(allowed.length === 1 ? ["presentations/notes.md"] : []),
      ]);
      expect(outcomes[1]!.targets).toEqual([]);
      expect(outcomes[1]!.outOfScope).toEqual(["presentations/deck.md", "presentations/notes.md"]);
      expect(git(app1!.path, "status", "--porcelain", "-uall")).toContain("?? tmp/scratch.md");
    },
  );

  it("allows a new product directory after bringing its tracked README into the task worktree", async () => {
    const fixture = setup();
    const worktree = await prepare(fixture);
    const app1 = worktree.repos![0]!;
    writeFile(join(app1.path, "presentations", "deck.md"), "# Deck\n");
    expect(productMergeBlockers(app1)[0]!.message).toContain("新しい最上位のフォルダ");

    writeFile(join(app1.repoRoot, "presentations", "README.md"), "# Presentations\n");
    git(app1.repoRoot, "add", "presentations/README.md");
    git(app1.repoRoot, "commit", "-m", "prepare presentations directory");
    syncTaskWorktreesWithIntegrationTargets({
      worktree,
      projectTarget: git(fixture.repo, "branch", "--show-current"),
      message: "bring in prepared directory",
    });
    const outcomes = commitProductWorktrees({ worktree, message: "add presentation" });
    expect(outcomes[0]).toMatchObject({
      committed: true,
      targets: ["presentations/deck.md"],
      outOfScope: [],
    });
    expect(productMergeBlockers(app1)).toEqual([]);
    await integrateFixture(fixture, worktree);
    expect(readFileSync(join(app1.repoRoot, "presentations", "deck.md"), "utf8")).toBe("# Deck\n");
  });

  it("commits branch-only products, merges other products, records the handoff and retains the branch after cleanup", async () => {
    const fixture = setup();
    fixture.products[0]!.integrationStrategy = "branch-only";
    const worktree = await prepare(fixture);
    const [app1, app2] = worktree.repos!;
    expect(app1!.integrationStrategy).toBe("branch-only");
    const target = productIntegrationTarget(app1!);
    const originalTarget = git(app1!.repoRoot, "rev-parse", target);
    writeFile(join(app1!.path, "feature.txt"), "awaiting product-side review\n");
    writeFile(join(app2!.path, "feature.txt"), "local merge\n");
    const message = withCommitTrailers("exec(register PJR-EXH2): product changes", [
      refsTrailer("prj-0001", "PJR-EXH2"),
    ]);
    expect(
      commitProductWorktrees({ worktree, message }).map((outcome) => outcome.committed),
    ).toEqual([true, true]);
    const branchTip = git(app1!.path, "rev-parse", "HEAD");
    const states = new Map<string, string>();
    await integrateFixture(fixture, worktree, (repo, patch) => {
      if (patch.status) states.set(repo, patch.status);
    });
    expect(Object.fromEntries(states)).toEqual({
      app1: "branch-only",
      app2: "merged",
      project: "merged",
    });
    expect(git(app1!.repoRoot, "rev-parse", target)).toBe(originalTarget);
    expect(gitResult(app1!.repoRoot, ["cat-file", "-e", `${target}:feature.txt`]).status).not.toBe(
      0,
    );
    expect(git(app1!.path, "log", "-1", "--format=%B")).toContain("Refs: prj-0001:PJR-EXH2");
    expect(git(app2!.repoRoot, "show", "release:feature.txt")).toBe("local merge");

    const trace = productIntegrationTrace(app1!);
    expect(trace).toMatchObject({
      state: "branch-only",
      execBranch: app1!.branch,
      commit: null,
      pullRequest: null,
    });
    const resultPath = join(fixture.parent, "result.md");
    writeFile(resultPath, "# Edit Result\n\n## 1. 実施内容\n\n- done\n");
    recordResultTrace({ resultPath, traceKey: "prj-0001:PJR-EXH2", traces: [trace] });
    const result = readFileSync(resultPath, "utf8");
    expect(result).toContain("`prj-0001:PJR-EXH2`");
    expect(result).toContain(`\`${app1!.branch}\``);
    expect(result).toContain("not applicable (not integrated)");

    removeWorktree({ context: fixture.context, worktree, taskId: TASK_ID, deleteBranch: true });
    expect(existsSync(worktree.path)).toBe(false);
    expect(existsSync(app1!.path)).toBe(false);
    expect(branchExists(app1!.repoRoot, app1!.branch)).toBe(true);
    expect(git(app1!.repoRoot, "rev-parse", app1!.branch)).toBe(branchTip);
    expect(branchExists(app2!.repoRoot, app2!.branch)).toBe(false);
    pruneOrphanedProductExecBranches({ products: fixture.products, projectId: "prj-0001" });
    expect(branchExists(app1!.repoRoot, app1!.branch)).toBe(true);
    expect(() =>
      discardStaleExecWorktree({
        context: fixture.context,
        worktreeTaskId: WORKTREE_TASK_ID,
        products: fixture.products,
      }),
    ).toThrow(/retained exec branch.*already exists/);
    expect(git(app1!.repoRoot, "rev-parse", app1!.branch)).toBe(branchTip);
  });

  it("allows conflicting branch-only changes without modifying either branch on resume", async () => {
    const fixture = setup();
    fixture.products[0]!.integrationStrategy = "branch-only";
    const worktree = await prepare(fixture);
    const app1 = worktree.repos![0]!;
    writeFile(join(app1.path, "README.md"), "product review edit\n");
    commitProductWorktrees({ worktree, message: "product edit" });
    writeFile(join(app1.repoRoot, "README.md"), "target edit\n");
    git(app1.repoRoot, "add", "README.md");
    git(app1.repoRoot, "commit", "-m", "target changed");
    const target = git(app1.repoRoot, "rev-parse", "HEAD");
    const tip = git(app1.path, "rev-parse", "HEAD");
    const synced = syncTaskWorktreesWithIntegrationTargets({
      worktree,
      projectTarget: git(fixture.repo, "branch", "--show-current"),
      message: "sync",
    });
    expect(synced[0]).toMatchObject({
      repo: "app1",
      status: "skipped",
      detail: "product-side review (branch-only)",
    });
    expect(productMergeBlockers(app1)).toEqual([]);
    const removeHook = rejectMergeCommit(fixture.repo);
    await expect(integrateFixture(fixture, worktree)).rejects.toThrow(
      /project:.*intentional merge failure/,
    );
    expect(git(app1.path, "rev-parse", "HEAD")).toBe(tip);
    expect(git(app1.repoRoot, "rev-parse", "HEAD")).toBe(target);
    removeHook();
    await integrateFixture(fixture, worktree);
    expect(git(app1.path, "rev-parse", "HEAD")).toBe(tip);
    expect(git(app1.repoRoot, "rev-parse", "HEAD")).toBe(target);
    // Uncommitted work still prevents completion and cleanup even in branch-only mode.
    writeFile(join(app1.path, "uncommitted.txt"), "keep this work\n");
    expect(productMergeBlockers(app1)[0]?.message).toMatch(/uncommitted changes/);
    expect(() =>
      removeWorktree({ context: fixture.context, worktree, taskId: TASK_ID, deleteBranch: true }),
    ).toThrow(/uncommitted changes/);
    expect(existsSync(worktree.path)).toBe(true);
    expect(branchExists(app1.repoRoot, app1.branch)).toBe(true);
  });

  it("retains an unchanged branch-only product branch too", async () => {
    const fixture = setup();
    fixture.products[0]!.integrationStrategy = "branch-only";
    const worktree = await prepare(fixture);
    const app1 = worktree.repos![0]!;
    const statuses = new Map<string, string>();
    await integrateFixture(fixture, worktree, (repo, patch) => {
      if (patch.status) statuses.set(repo, patch.status);
    });
    expect(statuses.get("app1")).toBe("branch-only");
    removeWorktree({ context: fixture.context, worktree, taskId: TASK_ID, deleteBranch: true });
    expect(branchExists(app1.repoRoot, app1.branch)).toBe(true);
  });

  it("creates template branches, resumes by runner record after a configuration change, and prunes merged orphans", async () => {
    const fixture = setup();
    fixture.products[0]!.branchTemplate = "feature/{topic}";
    const worktree = await prepare(fixture);
    const app1 = worktree.repos![0]!;
    expect(app1.branch).toBe(`feature/${TASK_ID.toLowerCase()}`);
    expect(worktree.branch).toBe(`exec/${TASK_DIR_NAME}`);
    expect(recordedProductBranch(app1.repoRoot, WORKTREE_TASK_ID)).toBe(app1.branch);
    fixture.products[0]!.branchTemplate = "changed/{id}";
    expect(
      withProductWorktrees(worktree, fixture.products, WORKTREE_TASK_ID).repos![0]!.branch,
    ).toBe(app1.branch);
    expect(
      (
        await ensureProductWorktrees({
          products: fixture.products,
          worktreeBase: fixture.worktreeBase,
          taskId: WORKTREE_TASK_ID,
        })
      )[0]!.branch,
    ).toBe(app1.branch);
    commitIntegrationFixture(worktree);
    await integrateFixture(fixture, worktree);
    removeWorktree({ context: fixture.context, worktree, taskId: TASK_ID });
    expect(listOrphanedProductExecBranches(fixture.products, "prj-0001")).toContainEqual({
      repo: "app1",
      branch: app1.branch,
      mergedIntoTarget: true,
    });
    expect(listOrphanedProductExecBranches(fixture.products, "prj-other")).toEqual([]);
    pruneOrphanedProductExecBranches({ products: fixture.products, projectId: "prj-0001" });
    for (const product of worktree.repos!) {
      expect(branchExists(product.repoRoot, product.branch)).toBe(false);
      expect(recordedProductBranch(product.repoRoot, WORKTREE_TASK_ID)).toBeUndefined();
    }
  });

  // PJR-7VTQ: 版を上げる前に始まった run は、記録の有無によらず `exec/...` のブランチを使い続ける。
  it.each(["recorded", "unrecorded"])(
    "keeps the %s exec branch of a run started before the default changed",
    (kind) => {
      const fixture = setup();
      const product = fixture.products[0]!;
      const legacy = `exec/${TASK_DIR_NAME}`;
      if (kind === "recorded") reserveProductBranch(product.repoRoot, WORKTREE_TASK_ID, legacy);
      git(product.repoRoot, "branch", legacy);
      const params = {
        projectId: "prj-0001",
        taskId: WORKTREE_TASK_ID,
        item: { id: TASK_ID, type: "todo" as const, title: "login" },
        ticketPath: "pjr-ab12-login.md",
      };

      expect(resolveProductBranches([product], { ...params, resume: true })[0]!.branch).toBe(
        legacy,
      );
      expect(productBranchForTask(product, WORKTREE_TASK_ID)).toBe(legacy);
      // A fresh run of the same item takes the new default.
      expect(productBranchForTask(product, WORKTREE_TASK_ID, false)).toBe(DEFAULT_PRODUCT_BRANCH);
    },
  );

  it("names the default branch from the topic and never yields an empty or invalid name", () => {
    const fixture = setup();
    const product = fixture.products[0]!;
    const resolve = (id: string, title: string, ticketPath: string | null): string =>
      resolveProductBranches([product], {
        projectId: "prj-0001",
        taskId: `prj-0001:${id}`,
        item: { id, type: "unknown-type", title },
        ticketPath,
      })[0]!.branch!;

    expect(resolve("PJR-AB12", "login", "tickets/pjr-ab12-login.md")).toBe("feature/login");
    expect(resolve("PJR-AB12", "", null)).toBe("feature/pjr-ab12");
    expect(resolve("PJR-AB12", "x", "tickets/pjr-ab12-a b..c~d.lock.md")).toBe("feature/a-b.c-d");
    expect(resolve("PJR-AB12", "x", "tickets/pjr-ab12-...md")).toBe("feature/pjr-ab12");
    // schedule のタスクと Job は task ID から名前を作る。
    expect(productBranchForTask(product, "prj-0001:T:doc 010/a")).toBe("feature/t-doc-010-a");
    expect(productBranchForTask(product, "prj-0001: ")).toBe("feature/task");
  });

  it("stops before any work when the default name is a hand-made branch, and says how to fix it", () => {
    const fixture = setup();
    const product = fixture.products[0]!;
    git(product.repoRoot, "branch", "feature/login");
    const tip = git(product.repoRoot, "rev-parse", "feature/login");
    const params = {
      projectId: "prj-0001",
      taskId: "prj-0001:PJR-AB12",
      item: { id: "PJR-AB12", type: "todo" as const, title: "login" },
      ticketPath: "pjr-ab12-login.md",
    };

    expect(() => resolveProductBranches([product], params)).toThrow(
      /feature\/login already exists.*change topic.*--branch <repo>=<name>.*repos\[\]\.branch_template/,
    );
    expect(() => preflightProductBranches([product], "prj-0001:login")).toThrow(
      /feature\/login already exists/,
    );
    expect(git(product.repoRoot, "rev-parse", "feature/login")).toBe(tip);
    expect(recordedProductBranch(product.repoRoot, params.taskId)).toBeUndefined();
    expect(
      git(product.repoRoot, "worktree", "list", "--porcelain").match(/^worktree /gm),
    ).toHaveLength(1);
    // 設定で元の形へ戻すと、重ならない。
    expect(
      resolveProductBranches([{ ...product, branchTemplate: "exec/{project}-{id}" }], params)[0]!
        .branch,
    ).toBe("exec/prj-0001-PJR-AB12");
  });

  it("rejects collisions owned by another item and unmanaged branches without changing their tips", async () => {
    const fixture = setup();
    fixture.products[0]!.branchTemplate = "feature/shared-{topic}";
    fixture.products[0]!.branch = "feature/shared-topic";
    const worktree = await prepare(fixture);
    const product = worktree.repos![0]!;
    const tip = git(product.repoRoot, "rev-parse", product.branch);
    await expect(
      ensureProductWorktrees({
        products: fixture.products,
        worktreeBase: fixture.worktreeBase,
        taskId: "prj-other:PJR-OTHER",
      }),
    ).rejects.toThrow(/change topic.*--branch/);
    expect(git(product.repoRoot, "rev-parse", product.branch)).toBe(tip);
    git(product.repoRoot, "branch", "feature/unmanaged");
    fixture.products[0]!.branch = "feature/unmanaged";
    await expect(
      ensureProductWorktrees({
        products: fixture.products,
        worktreeBase: fixture.worktreeBase,
        taskId: "prj-0001:PJR-OTHER",
      }),
    ).rejects.toThrow(/another item/);
  });

  it("does not discard another item's recorded branch even when its name matches the legacy convention", async () => {
    const fixture = setup();
    const branch = `exec/${TASK_DIR_NAME}`;
    fixture.products[0]!.branch = branch;
    const products = await ensureProductWorktrees({
      products: fixture.products,
      worktreeBase: fixture.worktreeBase,
      taskId: "prj-other:PJR-OTHER",
    });
    const tip = git(products[0]!.repoRoot, "rev-parse", branch);
    discardStaleExecWorktree({
      context: fixture.context,
      worktreeTaskId: WORKTREE_TASK_ID,
      products: fixture.products,
    });
    expect(git(products[0]!.repoRoot, "rev-parse", branch)).toBe(tip);
    expect(existsSync(products[0]!.path)).toBe(true);
  });

  it("resolves --branch and all template variables, and refuses changing a resumed branch", async () => {
    const fixture = setup();
    fixture.products[0]!.branchTemplate = "{type}/{scope}/{project}-{id}-{topic}-{title}";
    const params = {
      projectId: "prj-0001",
      taskId: WORKTREE_TASK_ID,
      item: { id: TASK_ID, type: "todo" as const, title: "login", commitScope: "api" },
      ticketPath: "pjr-ab12-login.md",
    };
    const resolved = resolveProductBranches(fixture.products, params);
    expect(resolved[0]!.branch).toBe(`feat/api/prj-0001-${TASK_ID}-login-login`);
    fixture.products = resolveProductBranches(fixture.products, {
      ...params,
      overrides: ["app1=feature/explicit"],
    });
    const worktree = await prepare(fixture);
    expect(worktree.repos![0]!.branch).toBe("feature/explicit");
    expect(
      resolveProductBranches(fixture.products, {
        ...params,
        item: { ...params.item, title: "changed title" },
        resume: true,
      })[0]!.branch,
    ).toBe("feature/explicit");
    expect(() =>
      resolveProductBranches(fixture.products, {
        ...params,
        overrides: ["app1=feature/other"],
        resume: true,
      }),
    ).toThrow(/cannot change the resumed/);
    expect(() =>
      resolveProductBranches(fixture.products, { ...params, overrides: ["unknown=feature/foo"] }),
    ).toThrow(/undeclared/);
    expect(() =>
      resolveProductBranches(fixture.products, { ...params, overrides: ["app1=bad..name"] }),
    ).toThrow(/Invalid product branch/);
    for (const values of [["app1=one", "app1=two"], ["app1="], ["=foo"], ["missing-separator"]]) {
      expect(() => parseProductBranchOverrides(values)).toThrow(/--branch/);
    }
  });

  it("retains arbitrary branch-only names and prevents fresh runs from discarding them", async () => {
    const fixture = setup();
    fixture.products[0]!.branchTemplate = "feature/{topic}";
    fixture.products[0]!.integrationStrategy = "branch-only";
    const worktree = await prepare(fixture);
    commitIntegrationFixture(worktree);
    await integrateFixture(fixture, worktree);
    const app1 = worktree.repos![0]!;
    removeWorktree({ context: fixture.context, worktree, taskId: TASK_ID, deleteBranch: true });
    pruneOrphanedProductExecBranches({ products: fixture.products, projectId: "prj-0001" });
    expect(branchExists(app1.repoRoot, app1.branch)).toBe(true);
    expect(() =>
      discardStaleExecWorktree({
        context: fixture.context,
        worktreeTaskId: WORKTREE_TASK_ID,
        products: fixture.products,
      }),
    ).toThrow(/retained exec branch/);
  });

  it.each([false, true])(
    "fast-forwards checked-out and unchecked-out targets without merge commits (unchecked=%s)",
    async (unchecked) => {
      const fixture = setup();
      const product = fixture.products[0]!;
      product.integrationStrategy = "ff";
      product.branchTemplate = "feature/{topic}";
      if (unchecked) {
        git(product.repoRoot, "branch", "ff-target");
        product.integrationBranch = "ff-target";
      }
      const worktree = await prepare(fixture);
      commitIntegrationFixture(worktree);
      const app1 = worktree.repos![0]!;
      const tip = git(app1.path, "rev-parse", "HEAD");
      const removeHook = rejectMergeCommit(fixture.repo);
      await expect(integrateFixture(fixture, worktree)).rejects.toThrow(
        /integrated repositories: app1, app2; not integrated: project/,
      );
      expect(git(app1.repoRoot, "rev-parse", productIntegrationTarget(app1))).toBe(tip);
      expect(productIntegrationTrace(app1)).toMatchObject({
        state: "merged",
        commit: tip,
        pullRequest: null,
      });
      expect(git(app1.repoRoot, "rev-list", "--parents", "-n", "1", tip).split(" ")).toHaveLength(
        2,
      );
      removeHook();
      const states = new Map<string, string>();
      await integrateFixture(fixture, worktree, (repo, patch) => {
        if (patch.status) states.set(repo, patch.status);
      });
      expect(states.get("app1")).toBe("merged");
      expect(git(app1.repoRoot, "rev-parse", productIntegrationTarget(app1))).toBe(tip);
      removeWorktree({ context: fixture.context, worktree, taskId: TASK_ID, deleteBranch: true });
      expect(branchExists(app1.repoRoot, app1.branch)).toBe(false);
    },
  );

  it("rejects diverged ff before integrating any repository and never syncs a merge into ff worktrees", async () => {
    const fixture = setup();
    fixture.products[0]!.integrationStrategy = "ff";
    const worktree = await prepare(fixture);
    commitIntegrationFixture(worktree);
    const [app1, app2] = worktree.repos!;
    writeFile(join(app1!.repoRoot, "concurrent.txt"), "concurrent\n");
    git(app1!.repoRoot, "add", "concurrent.txt");
    git(app1!.repoRoot, "commit", "-m", "concurrent target update");
    const before = [
      git(app1!.path, "rev-parse", "HEAD"),
      git(app1!.repoRoot, "rev-parse", productIntegrationTarget(app1!)),
      git(app2!.repoRoot, "rev-parse", productIntegrationTarget(app2!)),
    ];
    const sync = syncTaskWorktreesWithIntegrationTargets({
      worktree,
      projectTarget: "HEAD",
      message: "resume sync",
    });
    expect(sync[0]).toMatchObject({ status: "skipped", detail: "fast-forward only (ff)" });
    await expect(integrateFixture(fixture, worktree)).rejects.toThrow(
      /cannot fast-forward.*histories have diverged/,
    );
    expect([
      git(app1!.path, "rev-parse", "HEAD"),
      git(app1!.repoRoot, "rev-parse", productIntegrationTarget(app1!)),
      git(app2!.repoRoot, "rev-parse", productIntegrationTarget(app2!)),
    ]).toEqual(before);
  });

  it("integrates into the branch given by --integration-branch instead of the configured one", async () => {
    const fixture = setup();
    const app1Root = fixture.products[0]!.repoRoot;
    const app2Root = fixture.products[1]!.repoRoot;
    const app1Current = git(app1Root, "branch", "--show-current");
    git(app1Root, "branch", "topic");
    git(app2Root, "branch", "topic-2");
    fixture.products.splice(
      0,
      fixture.products.length,
      ...resolveProductRepos(
        fixture.repo,
        {
          repos: [
            { name: "app1", path: "../app1" },
            { name: "app2", path: "../app2", integration_branch: "release" },
          ],
        },
        ["app1=topic", "app2=topic-2"],
      ),
    );
    const worktree = await prepare(fixture);
    commitIntegrationFixture(worktree);

    await integrateFixture(fixture, worktree);
    const traces = worktree.repos!.map(productIntegrationTrace);

    expect(git(app1Root, "show", "topic:app1.txt")).toBe("app1 change");
    expect(gitResult(app1Root, ["cat-file", "-e", `${app1Current}:app1.txt`]).status).not.toBe(0);
    expect(git(app2Root, "show", "topic-2:app2.txt")).toBe("app2 change");
    expect(gitResult(app2Root, ["cat-file", "-e", "release:app2.txt"]).status).not.toBe(0);
    expect(traces.map((trace) => [trace.repo, trace.integrationBranch, trace.commit])).toEqual([
      ["app1", "topic", git(app1Root, "rev-parse", "topic")],
      ["app2", "topic-2", git(app2Root, "rev-parse", "topic-2")],
    ]);
  });

  it("rejects an --integration-branch value that is not a local branch of the repository", () => {
    const fixture = setup();
    const config = { repos: [{ name: "app1", path: "../app1" }] };

    expect(() => resolveProductRepos(fixture.repo, config, ["app1=missing"])).toThrow(
      /--integration-branch for repository "app1" is not a local branch: missing/,
    );
    expect(() => resolveProductRepos(fixture.repo, config, ["app1=bad..name"])).toThrow(
      /--integration-branch for repository "app1" is not a valid branch name: bad\.\.name/,
    );
  });

  it("records the merge commit of a product that a resumed integration skips", async () => {
    const fixture = setup();
    const worktree = await prepare(fixture);
    commitIntegrationFixture(worktree);
    const [app1, app2] = worktree.repos!;
    git(app2!.repoRoot, "checkout", "release");
    const removeHook = rejectMergeCommit(app2!.repoRoot);
    await expect(integrateFixture(fixture, worktree)).rejects.toThrow(
      /not integrated: app2, project/,
    );
    const firstMerge = git(app1!.repoRoot, "rev-parse", productIntegrationTarget(app1!));
    removeHook();
    // 統合先が先へ進んでも、記録するのは exec branch を取り込んだ merge commit とする。
    git(app1!.repoRoot, "commit", "--allow-empty", "-m", "later work on the target");

    await integrateFixture(fixture, worktree);
    const traces = worktree.repos!.map(productIntegrationTrace);

    expect(traces.map((trace) => [trace.repo, trace.state, trace.commit])).toEqual([
      ["app1", "merged", firstMerge],
      ["app2", "merged", git(app2!.repoRoot, "rev-parse", "release")],
    ]);
  });

  it("keeps the single <base>/<task>/ worktree for projects without repos", async () => {
    const fixture = setup({ withProducts: false });

    const worktree = await prepare(fixture);

    expect(worktree.path).toBe(join(fixture.worktreeBase, TASK_DIR_NAME));
    expect(worktree.repos).toBeUndefined();
    expect(withProductWorktrees(worktree, [], WORKTREE_TASK_ID)).toBe(worktree);
    removeWorktree({
      context: fixture.context,
      worktree,
      taskId: TASK_ID,
      force: true,
      deleteBranch: false,
    });
    expect(existsSync(worktree.path)).toBe(false);
  });

  it("keeps the single-repository integration callback order without repos", async () => {
    const fixture = setup({ withProducts: false });
    const worktree = await prepare(fixture);
    const calls: string[] = [];

    await integrateTaskRepositories({
      worktree,
      mergeMessage: "single repository integration",
      checkProject: () => {
        calls.push("check");
        return [];
      },
      beforeProjectMerge: () => {
        calls.push("before-project");
      },
      mergeProject: () => {
        calls.push("merge-project");
      },
    });

    expect(calls).toEqual(["before-project", "merge-project"]);
  });
});

// PJR-GENJ: reporter 段・統合段の再開前に、統合先で直した変更を exec branch と worktree へ取り込む。
describe("syncTaskWorktreesWithIntegrationTargets", () => {
  function commitOn(repoRoot: string, file: string, content: string): void {
    writeFile(join(repoRoot, file), content);
    git(repoRoot, "add", file);
    git(repoRoot, "commit", "-m", `fix ${file}`);
  }

  it("merges a fix committed on the project integration branch while keeping uncommitted executor changes", async () => {
    const fixture = setup({ withProducts: false });
    const worktree = await prepare(fixture);
    writeFile(join(worktree.path, "docs", "artifact.md"), "# executor artifact\n");
    commitOn(fixture.repo, "FIX.md", "fixed on the integration branch\n");

    const synced = syncTaskWorktreesWithIntegrationTargets({
      worktree,
      projectTarget: currentBranch(fixture.repo),
      message: "merge integration target before resume",
    });

    expect(synced.map((entry) => [entry.repo, entry.status])).toEqual([["project", "merged"]]);
    expect(readFileSync(join(worktree.path, "FIX.md"), "utf8")).toBe(
      "fixed on the integration branch\n",
    );
    expect(readFileSync(join(worktree.path, "docs", "artifact.md"), "utf8")).toBe(
      "# executor artifact\n",
    );
    expect(git(worktree.path, "log", "-1", "--format=%s")).toBe(
      "merge integration target before resume",
    );
    expect(git(worktree.path, "rev-list", "--parents", "-n", "1", "HEAD").split(" ")).toHaveLength(
      3,
    );
  });

  it("lets a commit hook that needs a file fixed on the integration branch pass after the sync", async () => {
    const fixture = setup({ withProducts: false });
    const worktree = await prepare(fixture);
    const hooksDir = join(worktree.path, "..", "stale-base-hooks");
    mkdirSync(hooksDir, { recursive: true });
    const hookPath = join(hooksDir, "pre-commit");
    writeFile(hookPath, '#!/bin/sh\ntest -f "$(git rev-parse --show-toplevel)/FIX.md"\n');
    chmodSync(hookPath, 0o755);
    const commitWithHook = (message: string) =>
      gitResult(worktree.path, ["-c", `core.hooksPath=${hooksDir}`, "commit", "-m", message]);
    writeFile(join(worktree.path, "docs", "artifact.md"), "# executor artifact\n");
    git(worktree.path, "add", "docs/artifact.md");
    expect(commitWithHook("stale base").status).not.toBe(0);
    commitOn(fixture.repo, "FIX.md", "fixed on the integration branch\n");

    syncTaskWorktreesWithIntegrationTargets({
      worktree,
      projectTarget: currentBranch(fixture.repo),
      message: "merge integration target before integration retry",
    });
    git(worktree.path, "add", "docs/artifact.md");

    expect(commitWithHook("after sync").status).toBe(0);
  });

  it("names the conflicting files when the integration branch conflicts with the exec branch", async () => {
    const fixture = setup({ withProducts: false });
    commitOn(fixture.repo, "README.md", "base\n");
    const worktree = await prepare(fixture);
    commitOn(worktree.path, "README.md", "exec side\n");
    commitOn(fixture.repo, "README.md", "integration side\n");

    expect(() =>
      syncTaskWorktreesWithIntegrationTargets({
        worktree,
        projectTarget: currentBranch(fixture.repo),
        message: "merge integration target before integration retry",
      }),
    ).toThrow(/merge conflicts with .*: README\.md/);
  });

  it("merges non-conflicting changes to the same file and restores the executor edit", async () => {
    const fixture = setup({ withProducts: false });
    const base =
      "executor line\nshared 1\nshared 2\nshared 3\nshared 4\nshared 5\nshared 6\nshared 7\nintegration line\n";
    commitOn(fixture.repo, "README.md", base);
    const worktree = await prepare(fixture);
    writeFile(join(worktree.path, "README.md"), base.replace("executor line", "executor changed"));
    git(worktree.path, "add", "README.md");
    writeFile(join(worktree.path, "docs", "untracked.md"), "untracked executor result\n");
    commitOn(fixture.repo, "README.md", base.replace("integration line", "integration changed"));

    const synced = syncTaskWorktreesWithIntegrationTargets({
      worktree,
      projectTarget: currentBranch(fixture.repo),
      message: "merge integration target before resume",
    });

    expect(synced.map((entry) => entry.status)).toEqual(["merged"]);
    expect(readFileSync(join(worktree.path, "README.md"), "utf8")).toBe(
      base
        .replace("executor line", "executor changed")
        .replace("integration line", "integration changed"),
    );
    expect(readFileSync(join(worktree.path, "docs", "untracked.md"), "utf8")).toBe(
      "untracked executor result\n",
    );
    // 復元時は merge commit の index と衝突する `stash apply --index` を使わない。
    expect(gitResult(worktree.path, ["diff", "--cached", "--quiet"]).status).toBe(0);
    expect(git(worktree.path, "stash", "list")).toBe("");
  });

  it("treats an untracked executor file as resolved when the integration branch adds identical content", async () => {
    const fixture = setup({ withProducts: false });
    const worktree = await prepare(fixture);
    writeFile(join(worktree.path, "docs", "protected.md"), "shared protected config\n");
    commitOn(fixture.repo, "docs/protected.md", "shared protected config\n");

    const synced = syncTaskWorktreesWithIntegrationTargets({
      worktree,
      projectTarget: currentBranch(fixture.repo),
      message: "merge integration target before resume",
    });

    expect(synced.map((entry) => entry.status)).toEqual(["merged"]);
    expect(readFileSync(join(worktree.path, "docs", "protected.md"), "utf8")).toBe(
      "shared protected config\n",
    );
    expect(git(worktree.path, "ls-files", "docs/protected.md")).toBe("docs/protected.md");
    expect(git(worktree.path, "status", "--porcelain")).toBe("");
    expect(git(worktree.path, "stash", "list")).toBe("");
  });

  it("rejects a tracked integration file that differs from the stashed untracked file", async () => {
    const fixture = setup({ withProducts: false });
    const worktree = await prepare(fixture);
    const before = git(worktree.path, "rev-parse", "HEAD");
    writeFile(join(worktree.path, "docs", "protected.md"), "executor proposal\n");
    commitOn(fixture.repo, "docs/protected.md", "integration decision\n");

    expect(() =>
      syncTaskWorktreesWithIntegrationTargets({
        worktree,
        projectTarget: currentBranch(fixture.repo),
        message: "merge integration target before resume",
      }),
    ).toThrow(
      /project: uncommitted executor changes conflict with .*: untracked files differ from tracked integration files: docs\/protected\.md/,
    );
    expect(git(worktree.path, "rev-parse", "HEAD")).toBe(before);
    expect(readFileSync(join(worktree.path, "docs", "protected.md"), "utf8")).toBe(
      "executor proposal\n",
    );
    expect(
      gitResult(worktree.path, ["ls-files", "--error-unmatch", "docs/protected.md"]).status,
    ).not.toBe(0);
    expect(git(worktree.path, "stash", "list")).toBe("");
    expect(
      gitResult(worktree.path, ["rev-parse", "--verify", "--quiet", "MERGE_HEAD"]).status,
    ).not.toBe(0);
  });

  // PJR-EWZG: wait の commit を結果なしでやり直した（または失敗して記帳を手で commit した）後は、
  // 統合先の個票に executor の本文が無い。再開の前の同期で個票を統合先に寄せると本文が消える。
  it("keeps the executor's ticket body and takes the waiting lifecycle when the ticket conflicts on resume", async () => {
    const fixture = setup({ withProducts: false });
    const ticketRel = "docs/controls/project-register/pjr-ab12-sample.md";
    const eventRel = "docs/controls/project-register/events/pjr-ab12.yaml";
    const ticket = (status: string, blockReason: string | null, result: string): string =>
      [
        "---",
        "specdojo:",
        "  id: test:pjr-ab12-sample",
        "  type: project",
        "  status: draft",
        "  item_type: issue",
        `  item_status: ${status}`,
        "  priority: medium",
        "  owner: DEV",
        '  registered_at: "2026-11-16T00:00:00Z"',
        "  due_on: null",
        ...(blockReason ? [`  block_reason: ${blockReason}`] : []),
        "---",
        "",
        "# PJR-AB12 sample",
        "",
        "## 1. 対応結果",
        "",
        result,
        "",
      ].join("\n");
    commitOn(fixture.repo, ticketRel, ticket("in-progress", null, "-"));
    commitOn(fixture.repo, eventRel, "events:\n  - start\n");
    const worktree = await prepare(fixture);
    writeFile(
      join(worktree.path, ticketRel),
      ticket("review", null, "- 原因: executor が書いた本文"),
    );
    writeFile(join(worktree.path, eventRel), "events:\n  - start\n  - review\n");
    git(worktree.path, "add", ticketRel, eventRel);
    git(worktree.path, "commit", "-m", "executor result");
    // 統合先には executor の本文を含まない waiting の記録だけが入る。
    commitOn(fixture.repo, eventRel, "events:\n  - start\n  - wait\n");
    commitOn(fixture.repo, ticketRel, ticket("waiting", "integration failed", "-"));

    const synced = syncTaskWorktreesWithIntegrationTargets({
      worktree,
      projectTarget: currentBranch(fixture.repo),
      message: "merge integration target before resume",
      ...registerResumeConflictPaths(
        fixture.repo,
        [join(fixture.repo, ticketRel), join(fixture.repo, eventRel)],
        ticketRel,
      ),
    });

    expect(synced.map((entry) => entry.status)).toEqual(["merged"]);
    const resumed = readFileSync(join(worktree.path, ticketRel), "utf8");
    expect(resumed).toContain("- 原因: executor が書いた本文");
    expect(resumed).toContain("item_status: waiting");
    expect(resumed).toContain("block_reason: integration failed");
    expect(readFileSync(join(worktree.path, eventRel), "utf8")).toBe(
      "events:\n  - start\n  - wait\n",
    );
    expect(git(worktree.path, "status", "--porcelain")).toBe("");
  });

  it("reports up-to-date and creates no commit when the integration branch has nothing new", async () => {
    const fixture = setup({ withProducts: false });
    const worktree = await prepare(fixture);
    const before = git(worktree.path, "rev-parse", "HEAD");

    const synced = syncTaskWorktreesWithIntegrationTargets({
      worktree,
      projectTarget: currentBranch(fixture.repo),
      message: "merge integration target before resume",
    });

    expect(synced.map((entry) => entry.status)).toEqual(["up-to-date"]);
    expect(git(worktree.path, "rev-parse", "HEAD")).toBe(before);
  });

  it("merges each product integration branch and the project for multi-repository tasks", async () => {
    const fixture = setup();
    const [app1, app2] = fixture.products;
    const base =
      "executor line\nshared 1\nshared 2\nshared 3\nshared 4\nshared 5\nshared 6\nshared 7\nintegration line\n";
    commitOn(app1!.repoRoot, "README.md", base);
    commitOn(fixture.repo, "README.md", base);
    const worktree = await prepare(fixture);
    const [app1Worktree, app2Worktree] = worktree.repos ?? [];
    writeFile(
      join(app1Worktree!.path, "README.md"),
      base.replace("executor line", "app1 executor"),
    );
    writeFile(join(worktree.path, "README.md"), base.replace("executor line", "project executor"));
    commitOn(app1!.repoRoot, "README.md", base.replace("integration line", "app1 integration"));
    commitOn(fixture.repo, "README.md", base.replace("integration line", "project integration"));

    // app2 integrates into "release", which is not checked out; the fix lands there.
    git(app2!.repoRoot, "checkout", "release");
    commitOn(app2!.repoRoot, "APP2_FIX.md", "app2 fix\n");
    git(app2!.repoRoot, "checkout", "-");

    const synced = syncTaskWorktreesWithIntegrationTargets({
      worktree,
      projectTarget: currentBranch(fixture.repo),
      message: "merge integration target before resume",
    });

    expect(synced.map((entry) => [entry.repo, entry.target, entry.status])).toEqual([
      ["app1", productIntegrationTarget(app1!), "merged"],
      ["app2", "release", "merged"],
      ["project", currentBranch(fixture.repo), "merged"],
    ]);
    expect(readFileSync(join(app1Worktree!.path, "README.md"), "utf8")).toBe(
      base
        .replace("executor line", "app1 executor")
        .replace("integration line", "app1 integration"),
    );
    expect(existsSync(join(app2Worktree!.path, "APP2_FIX.md"))).toBe(true);
    expect(readFileSync(join(worktree.path, "README.md"), "utf8")).toBe(
      base
        .replace("executor line", "project executor")
        .replace("integration line", "project integration"),
    );
  });

  // PJR-6RN3: 統合済みのプロダクトへ merge commit を作ると、統合段が再び統合してしまう。
  it("skips products recorded as integrated and creates no merge commit on their exec branch", async () => {
    const fixture = setup();
    const worktree = await prepare(fixture);
    const [app1] = fixture.products;
    const [app1Worktree] = worktree.repos ?? [];
    commitOn(app1!.repoRoot, "APP1_FIX.md", "app1 fix\n");
    const before = git(app1Worktree!.path, "rev-parse", "HEAD");

    const synced = syncTaskWorktreesWithIntegrationTargets({
      worktree,
      projectTarget: currentBranch(fixture.repo),
      message: "merge integration target before resume",
      integratedProducts: new Set(["app1"]),
    });

    expect(synced[0]).toEqual({
      repo: "app1",
      target: productIntegrationTarget(app1!),
      status: "skipped",
      detail: "already integrated",
    });
    expect(synced.map((entry) => entry.repo)).toEqual(["app1", "app2", "project"]);
    expect(git(app1Worktree!.path, "rev-parse", "HEAD")).toBe(before);
    expect(existsSync(join(app1Worktree!.path, "APP1_FIX.md"))).toBe(false);
  });

  // PJR-F8KT: プロダクトを変えない run の再開で exec branch に merge commit を作ると、統合段が
  // tree の変わらない merge commit を統合先に入れていた。
  it("fast-forwards a product exec branch without own commits and adds no empty merge to its target", async () => {
    const fixture = setup();
    const worktree = await prepare(fixture);
    const [app1] = fixture.products;
    const [app1Worktree] = worktree.repos ?? [];
    const target = productIntegrationTarget(app1Worktree!);
    writeFile(join(app1Worktree!.path, "NOTE.md"), "uncommitted executor note\n");
    commitOn(app1!.repoRoot, "APP1_FIX.md", "app1 fix\n");
    const targetTip = git(app1!.repoRoot, "rev-parse", target);

    const synced = syncTaskWorktreesWithIntegrationTargets({
      worktree,
      projectTarget: currentBranch(fixture.repo),
      message: "merge integration target before resume",
    });

    expect(synced[0]).toMatchObject({ repo: "app1", status: "merged" });
    expect(git(app1Worktree!.path, "rev-parse", "HEAD")).toBe(targetTip);
    expect(readFileSync(join(app1Worktree!.path, "NOTE.md"), "utf8")).toBe(
      "uncommitted executor note\n",
    );

    rmSync(join(app1Worktree!.path, "NOTE.md"));
    writeFile(join(worktree.path, "project.txt"), "project change\n");
    git(worktree.path, "add", "project.txt");
    git(worktree.path, "commit", "-m", "change project");
    const records: Array<readonly [string, string | undefined]> = [];
    await integrateFixture(fixture, worktree, (repo, patch) => {
      records.push([repo, patch.status]);
    });

    expect(lastRecordedStatus(records, "app1")).toBe("unchanged");
    expect(git(app1!.repoRoot, "rev-parse", target)).toBe(targetTip);
    expect(
      gitResult(app1!.repoRoot, ["merge-base", "--is-ancestor", app1Worktree!.branch, target])
        .status,
    ).toBe(0);
  });

  it("still merges a product exec branch with own commits and integrates its content", async () => {
    const fixture = setup();
    const worktree = await prepare(fixture);
    const [app1] = fixture.products;
    const [app1Worktree] = worktree.repos ?? [];
    const target = productIntegrationTarget(app1Worktree!);
    commitOn(app1Worktree!.path, "APP1_WORK.md", "app1 work\n");
    commitOn(app1!.repoRoot, "APP1_FIX.md", "app1 fix\n");

    syncTaskWorktreesWithIntegrationTargets({
      worktree,
      projectTarget: currentBranch(fixture.repo),
      message: "merge integration target before resume",
    });

    expect(git(app1Worktree!.path, "rev-list", "--parents", "-1", "HEAD").split(" ")).toHaveLength(
      3,
    );
    writeFile(join(worktree.path, "project.txt"), "project change\n");
    git(worktree.path, "add", "project.txt");
    git(worktree.path, "commit", "-m", "change project");
    const targetTree = git(app1!.repoRoot, "rev-parse", `${target}^{tree}`);
    const records: Array<readonly [string, string | undefined]> = [];
    await integrateFixture(fixture, worktree, (repo, patch) => {
      records.push([repo, patch.status]);
    });

    expect(lastRecordedStatus(records, "app1")).toBe("merged");
    expect(git(app1!.repoRoot, "rev-parse", `${target}^{tree}`)).not.toBe(targetTree);
    expect(git(app1!.repoRoot, "show", `${target}:APP1_WORK.md`)).toBe("app1 work");
  });

  it("rolls back the sync and preserves executor results when restoring them conflicts", async () => {
    const fixture = setup({ withProducts: false });
    const worktree = await prepare(fixture);
    const before = git(worktree.path, "rev-parse", "HEAD");
    writeFile(join(worktree.path, "README.md"), "executor edit\n");
    writeFile(join(worktree.path, "docs", "untracked.md"), "untracked executor result\n");
    commitOn(fixture.repo, "README.md", "integration branch edit\n");

    expect(() =>
      syncTaskWorktreesWithIntegrationTargets({
        worktree,
        projectTarget: currentBranch(fixture.repo),
        message: "merge integration target before resume",
      }),
    ).toThrow(/project: uncommitted executor changes conflict with/);
    expect(git(worktree.path, "rev-parse", "HEAD")).toBe(before);
    expect(readFileSync(join(worktree.path, "README.md"), "utf8")).toBe("executor edit\n");
    expect(readFileSync(join(worktree.path, "docs", "untracked.md"), "utf8")).toBe(
      "untracked executor result\n",
    );
    expect(git(worktree.path, "stash", "list")).toBe("");
    expect(
      gitResult(worktree.path, ["rev-parse", "--verify", "--quiet", "MERGE_HEAD"]).status,
    ).not.toBe(0);
  });

  it("aborts on a committed conflict outside the item's bookkeeping paths", async () => {
    const fixture = setup({ withProducts: false });
    const worktree = await prepare(fixture);
    commitOn(worktree.path, "README.md", "exec branch edit\n");
    const before = git(worktree.path, "rev-parse", "HEAD");
    commitOn(fixture.repo, "README.md", "integration branch edit\n");

    expect(() =>
      syncTaskWorktreesWithIntegrationTargets({
        worktree,
        projectTarget: currentBranch(fixture.repo),
        message: "merge integration target before resume",
      }),
    ).toThrow(/project: merge conflicts with .*: README\.md/);
    expect(git(worktree.path, "rev-parse", "HEAD")).toBe(before);
    expect(readFileSync(join(worktree.path, "README.md"), "utf8")).toBe("exec branch edit\n");
  });

  it("resolves conflicts on the item's bookkeeping paths with the integration branch content", async () => {
    const fixture = setup({ withProducts: false });
    const worktree = await prepare(fixture);
    commitOn(worktree.path, "ticket.md", "exec branch ticket\n");
    commitOn(fixture.repo, "ticket.md", "integration branch ticket\n");

    const synced = syncTaskWorktreesWithIntegrationTargets({
      worktree,
      projectTarget: currentBranch(fixture.repo),
      message: "merge integration target before resume",
      projectTheirsPaths: ["ticket.md"],
    });

    expect(synced.map((entry) => entry.status)).toEqual(["merged"]);
    expect(readFileSync(join(worktree.path, "ticket.md"), "utf8")).toBe(
      "integration branch ticket\n",
    );
  });

  it("keeps the exec branch content for conflicts on the task's own run records", async () => {
    const fixture = setup({ withProducts: false });
    const worktree = await prepare(fixture);
    commitOn(worktree.path, "result.md", "exec branch result\n");
    commitOn(fixture.repo, "result.md", "trailing record result\n");
    commitOn(fixture.repo, "fix.md", "integration fix\n");

    const synced = syncTaskWorktreesWithIntegrationTargets({
      worktree,
      projectTarget: currentBranch(fixture.repo),
      message: "merge integration target before resume",
      projectOursPaths: ["result.md"],
    });

    expect(synced.map((entry) => entry.status)).toEqual(["merged"]);
    expect(readFileSync(join(worktree.path, "result.md"), "utf8")).toBe("exec branch result\n");
    expect(readFileSync(join(worktree.path, "fix.md"), "utf8")).toBe("integration fix\n");
  });
});
