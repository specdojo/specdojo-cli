import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { integratedCommitRange } from "../../../src/exec/post-integration.js";
import { taskRecordPaths } from "../../../src/exec/run-records.js";
import { gitOutput, gitResult, type ExecWorktree } from "../../../src/exec/worktree.js";
import {
  checkpointAndEnsureWorktree,
  commitWorktreeChanges,
  discardStaleExecWorktree,
  FOLDED_COMMITS_TRAILER,
  INTEGRATED_EXEC_COMMIT_TRAILER,
  isExecBranchContainedIn,
  isExecBranchMergedIntoCurrent,
  linearIntegrationCommit,
  listOrphanedExecBranches,
  mergeWorktreeIntoCurrent,
  pruneOrphanedExecBranches,
  removeWorktree,
  type WorktreeOpsContext,
} from "../../../src/exec/worktree-ops.js";

// PJR-797D: exec branch の成果を、統合先の先端に載せた 1 件の commit として fast-forward で入れる。
// 統合先の履歴は書き換えず、exec branch は祖先にならないため、統合済みの判定・撤去・流し直し・
// 残ったブランチの掃除が trailer で今までどおり働くことを確かめる。

const ENV_KEYS = ["SPECDOJO_PROJECT", "SPECDOJO_SCHEDULE_PATH", "SPECDOJO_EXECUTION_PATH"];
const originalEnv = Object.fromEntries(ENV_KEYS.map((key) => [key, process.env[key]]));
const TASK_ID = "T-T-doc-010";

// `Refs:` は exec branch の項目を指す（PJR-SQKP: 判定が両者の一致を確かめる）。
function messageFor(worktree: ExecWorktree): string {
  const project = worktree.branch === `exec/${TASK_ID}` ? "" : "prj-0001:";
  return `exec(T): task\n\nTransition: start → review\nRefs: ${project}${TASK_ID}`;
}

type Fixture = {
  repo: string;
  worktreeBase: string;
  executionPath: string;
  context: WorktreeOpsContext;
};

const fixtures: Fixture[] = [];

function git(cwd: string, ...args: string[]): string {
  return gitOutput(cwd, args).trim();
}

function writeFile(path: string, content: string): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content, "utf8");
}

function setupRepository(): Fixture {
  const repo = mkdtempSync(join(tmpdir(), "specdojo-linear-repo-"));
  const worktreeBase = mkdtempSync(join(tmpdir(), "specdojo-linear-base-"));
  const schedulePath = join(repo, "schedule");
  const executionPath = join(repo, "execution");
  mkdirSync(schedulePath, { recursive: true });
  mkdirSync(join(executionPath, "exec", "events"), { recursive: true });
  writeFileSync(join(repo, "README.md"), "# test\n", "utf8");
  git(repo, "init");
  git(repo, "add", "README.md");
  git(repo, "commit", "-m", "initial");
  process.env.SPECDOJO_SCHEDULE_PATH = schedulePath;
  process.env.SPECDOJO_EXECUTION_PATH = executionPath;
  delete process.env.SPECDOJO_PROJECT;
  const fixture: Fixture = {
    repo,
    worktreeBase,
    executionPath,
    context: { repoRoot: repo, schedulePath, executionPath },
  };
  fixtures.push(fixture);
  return fixture;
}

function recordPaths(fixture: Fixture): string[] {
  const records = taskRecordPaths(fixture.executionPath, TASK_ID);
  return [
    records.plan,
    records.result,
    join(fixture.executionPath, "exec", "events", `20260613T000000Z_agent_${TASK_ID}_claim.json`),
  ];
}

// checkpoint（prepare execution）と成果物の 2 件を exec branch に積む。
async function prepareWork(
  fixture: Fixture,
  worktreeTaskId: string = TASK_ID,
): Promise<ExecWorktree> {
  const [planPath, resultPath, claimEventPath] = recordPaths(fixture);
  writeFile(planPath!, `# Plan ${TASK_ID}\n`);
  writeFile(resultPath!, `# Result ${TASK_ID}\n\nstatus: in_progress\n`);
  writeFile(claimEventPath!, `${JSON.stringify({ v: 1, type: "claim", task_id: TASK_ID })}\n`);
  const worktree = await checkpointAndEnsureWorktree({
    context: fixture.context,
    worktreeTaskId,
    base: fixture.worktreeBase,
    checkpointPaths: recordPaths(fixture),
    commitMessage: `exec(${TASK_ID}): prepare execution`,
  });
  writeFile(join(worktree.path, "docs", "a.md"), "from the task\n");
  commitWorktreeChanges({
    context: fixture.context,
    worktree,
    taskId: TASK_ID,
    message: "exec(T): work",
  });
  return worktree;
}

function advanceTarget(fixture: Fixture, file = "docs/other.md"): void {
  writeFile(join(fixture.repo, file), "from another item\n");
  git(fixture.repo, "add", file);
  git(fixture.repo, "commit", "-m", "another item lands on the target");
}

function integrate(fixture: Fixture, worktree: ExecWorktree): Promise<void> {
  return mergeWorktreeIntoCurrent({
    context: fixture.context,
    worktree,
    taskId: TASK_ID,
    message: messageFor(worktree),
    foldMessage: "exec(T): task",
    linear: true,
    releaseRootPaths: recordPaths(fixture),
  });
}

function isAncestor(repo: string, ancestor: string, descendant: string): boolean {
  return gitResult(repo, ["merge-base", "--is-ancestor", ancestor, descendant]).status === 0;
}

afterEach(() => {
  vi.restoreAllMocks();
  while (fixtures.length > 0) {
    const fixture = fixtures.pop()!;
    for (const line of git(fixture.repo, "worktree", "list", "--porcelain").split("\n")) {
      const path = line.startsWith("worktree ") ? line.slice("worktree ".length) : fixture.repo;
      if (path === fixture.repo) continue;
      try {
        git(fixture.repo, "worktree", "remove", "--force", path);
      } catch {
        // best effort cleanup
      }
    }
    rmSync(fixture.repo, { recursive: true, force: true });
    rmSync(fixture.worktreeBase, { recursive: true, force: true });
  }
  for (const [key, value] of Object.entries(originalEnv)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
});

describe("linear integration of an exec branch (PJR-797D)", () => {
  it("adds one commit on the advanced target without rewriting either branch", async () => {
    vi.spyOn(process.stdout, "write").mockImplementation(() => true);
    const fixture = setupRepository();
    const worktree = await prepareWork(fixture);
    advanceTarget(fixture);
    const targetBefore = git(fixture.repo, "rev-parse", "HEAD");
    const tip = git(fixture.repo, "rev-parse", worktree.branch);
    const count = Number(git(fixture.repo, "rev-list", "--count", "HEAD"));

    await integrate(fixture, worktree);

    // 統合先に入るのは 1 件で、親は統合の前の先端 1 つ（履歴の書き換えも merge commit も無い）。
    expect(Number(git(fixture.repo, "rev-list", "--count", "HEAD"))).toBe(count + 1);
    expect(git(fixture.repo, "rev-list", "--parents", "-1", "HEAD").split(" ")).toEqual([
      git(fixture.repo, "rev-parse", "HEAD"),
      targetBefore,
    ]);
    // 木は 3 方向 merge の結果で、統合先に後から入った変更と task の成果の両方を持つ。
    expect(readFileSync(join(fixture.repo, "docs", "a.md"), "utf8")).toBe("from the task\n");
    expect(readFileSync(join(fixture.repo, "docs", "other.md"), "utf8")).toBe(
      "from another item\n",
    );
    expect(git(fixture.repo, "status", "--porcelain")).toBe("");
    expect(git(fixture.repo, "log", "-1", "--format=%B").split("\n")).toEqual([
      "exec(T): task",
      "",
      "Transition: start → review",
      `${FOLDED_COMMITS_TRAILER}: exec(${TASK_ID}): prepare execution`,
      `${FOLDED_COMMITS_TRAILER}: exec(T): work`,
      `${INTEGRATED_EXEC_COMMIT_TRAILER}: ${tip}`,
      `Refs: ${TASK_ID}`,
    ]);

    // exec branch と worktree には触れない。祖先ではないが、trailer で統合済みと分かる。
    expect(git(fixture.repo, "rev-parse", worktree.branch)).toBe(tip);
    expect(git(worktree.path, "status", "--porcelain")).toBe("");
    expect(isAncestor(fixture.repo, worktree.branch, "HEAD")).toBe(false);
    expect(isExecBranchMergedIntoCurrent({ context: fixture.context, worktree })).toBe(true);
    expect(isExecBranchContainedIn(fixture.repo, worktree.branch)).toBe(true);
    expect(linearIntegrationCommit(fixture.repo, worktree.branch)).toBe(
      git(fixture.repo, "rev-parse", "HEAD"),
    );

    // 撤去を待つ間に別の項目が入っても、統合の範囲は統合の commit とその親のままになる。
    const integrated = git(fixture.repo, "rev-parse", "HEAD");
    advanceTarget(fixture, "docs/later.md");
    expect(integratedCommitRange(fixture.repo, worktree.branch)).toEqual({
      baseCommit: targetBefore,
      outputCommit: integrated,
    });

    // worktree の撤去と exec branch の削除まで終わる。
    removeWorktree({ context: fixture.context, worktree, taskId: TASK_ID, deleteBranch: true });
    expect(git(fixture.repo, "branch", "--list", worktree.branch)).toBe("");

    // 流し直しで統合の commit の上に作り直した exec branch は、統合済みとみなさない。
    git(fixture.repo, "branch", worktree.branch, integrated);
    expect(isExecBranchMergedIntoCurrent({ context: fixture.context, worktree })).toBe(false);
  });

  // PJR-PAA8: 後の版が書く `Refs: <リポジトリの値>/<project-id>:<ID>` でも 1 件の commit で統合し、
  // 統合済みと判定する。値が付いても、別の項目の commit は統合済みとみなさない。
  it("integrates and recognizes a message whose Refs has a repository value", async () => {
    vi.spyOn(process.stdout, "write").mockImplementation(() => true);
    const fixture = setupRepository();
    const worktree = await prepareWork(fixture, `prj-0001:${TASK_ID}`);
    advanceTarget(fixture);
    const refs = `Refs: a1b2c3/prj-0001:${TASK_ID}`;

    await mergeWorktreeIntoCurrent({
      context: fixture.context,
      worktree,
      taskId: TASK_ID,
      message: `exec(T): task\n\nTransition: start → review\n${refs}`,
      foldMessage: "exec(T): task",
      linear: true,
      releaseRootPaths: recordPaths(fixture),
    });

    const message = git(fixture.repo, "log", "-1", "--format=%B");
    expect(git(fixture.repo, "rev-list", "--parents", "-1", "HEAD").split(" ")).toHaveLength(2);
    expect(message.split("\n").at(-1)).toBe(refs);
    expect(linearIntegrationCommit(fixture.repo, worktree.branch)).toBe(
      git(fixture.repo, "rev-parse", "HEAD"),
    );

    git(fixture.repo, "commit", "--amend", "-m", message.replace("prj-0001:", "prj-0002:"));
    expect(linearIntegrationCommit(fixture.repo, worktree.branch)).toBeNull();
  });

  // PJR-FF88: 1 件の commit で統合した exec ブランチは祖先にならない。残った worktree を捨てるとき、
  // 統合先にもう入っている作業を退避しない。統合の後に足した変更は、今までどおり退避する。
  it.each([
    ["no backup of work the target already has", false],
    ["a backup of changes made after the integration", true],
  ])("discards the residue of a linear integration with %s", async (_, changedAfter) => {
    vi.spyOn(process.stdout, "write").mockImplementation(() => true);
    const fixture = setupRepository();
    const worktree = await prepareWork(fixture);
    advanceTarget(fixture);
    await integrate(fixture, worktree);
    if (changedAfter) writeFile(join(worktree.path, "docs", "late.md"), "late change\n");

    discardStaleExecWorktree({ context: fixture.context, worktreeTaskId: TASK_ID });

    const backups = git(
      fixture.repo,
      "branch",
      "--format=%(refname:short)",
      "--list",
      "exec-backup/*",
    )
      .split("\n")
      .filter(Boolean);
    expect(backups).toHaveLength(changedAfter ? 1 : 0);
    if (changedAfter) {
      expect(git(fixture.repo, "show", `${backups[0]}:docs/late.md`)).toBe("late change");
    }
    expect(git(fixture.repo, "branch", "--list", worktree.branch)).toBe("");
  });

  it("keeps a merge commit when the exec branch merged commits the target lacks", async () => {
    vi.spyOn(process.stdout, "write").mockImplementation(() => true);
    const fixture = setupRepository();
    const worktree = await prepareWork(fixture);
    // sync のブランチのように、統合先にまだ無い commit を exec branch が merge で取り込んでいる。
    git(fixture.repo, "branch", "side");
    const side = mkdtempSync(join(fixture.worktreeBase, "side-"));
    git(fixture.repo, "worktree", "add", side, "side");
    writeFile(join(side, "docs", "side.md"), "from the side branch\n");
    git(side, "add", "docs/side.md");
    git(side, "commit", "-m", "side branch record");
    const sideTip = git(side, "rev-parse", "HEAD");
    git(worktree.path, "merge", "--no-ff", "-m", "merge side records", "side");
    const count = Number(git(fixture.repo, "rev-list", "--count", "HEAD"));

    await integrate(fixture, worktree);

    // 畳んだ 1 件と merge commit の形で入り、取り込んだ commit との祖先関係が残る。
    expect(git(fixture.repo, "rev-list", "--parents", "-1", "HEAD").split(" ")).toHaveLength(3);
    expect(isAncestor(fixture.repo, worktree.branch, "HEAD")).toBe(true);
    expect(linearIntegrationCommit(fixture.repo, worktree.branch)).toBeNull();
    expect(isExecBranchMergedIntoCurrent({ context: fixture.context, worktree })).toBe(true);
    expect(Number(git(fixture.repo, "rev-list", "--count", "HEAD"))).toBeGreaterThan(count + 1);
    expect(readFileSync(join(fixture.repo, "docs", "side.md"), "utf8")).toBe(
      "from the side branch\n",
    );
    // 畳んだ commit は木を保つだけで、取り込んだ commit の内容は統合先に入っている。
    expect(sideTip).toMatch(/^[0-9a-f]{40}$/);
  });

  it("leaves the target untouched when the pre-merge-commit hook rejects", async () => {
    vi.spyOn(process.stdout, "write").mockImplementation(() => true);
    const fixture = setupRepository();
    const worktree = await prepareWork(fixture);
    advanceTarget(fixture);
    const targetBefore = git(fixture.repo, "rev-parse", "HEAD");
    const tip = git(fixture.repo, "rev-parse", worktree.branch);
    const hook = join(fixture.repo, ".git", "hooks", "pre-merge-commit");
    // PJR-SQKP: hook があるときは Git の merge が流し、拒まれたら merge を中止する。
    writeFile(
      hook,
      [
        "#!/bin/sh",
        'git diff --cached --name-only > "$(git rev-parse --git-common-dir)/seen-by-hook"',
        "echo 'rejected by the merge hook' >&2",
        "exit 1",
        "",
      ].join("\n"),
    );
    chmodSync(hook, 0o755);
    const logPath = join(fixture.worktreeBase, "integrate.log");

    await expect(
      mergeWorktreeIntoCurrent({
        context: fixture.context,
        worktree,
        taskId: TASK_ID,
        message: messageFor(worktree),
        foldMessage: "exec(T): task",
        linear: true,
        releaseRootPaths: recordPaths(fixture),
        failureLogPath: logPath,
      }),
    ).rejects.toThrow(/git merge failed: .*rejected by the merge hook/s);

    expect(git(fixture.repo, "rev-parse", "HEAD")).toBe(targetBefore);
    expect(git(fixture.repo, "rev-parse", worktree.branch)).toBe(tip);
    expect(readFileSync(join(fixture.repo, ".git", "seen-by-hook"), "utf8")).toContain("docs/a.md");
    expect(git(fixture.repo, "status", "--porcelain", "--", "docs")).toBe("");
    const log = readFileSync(logPath, "utf8");
    expect(log).toContain("git merge --no-ff ");
    expect(log).toContain("--- merge --abort ---\nexit: 0");
    expect(isExecBranchMergedIntoCurrent({ context: fixture.context, worktree })).toBe(false);

    rmSync(hook);
    await integrate(fixture, worktree);
    expect(git(fixture.repo, "rev-parse", "HEAD^")).toBe(targetBefore);
    expect(isExecBranchMergedIntoCurrent({ context: fixture.context, worktree })).toBe(true);
  });

  it("prunes a linearly integrated branch whose worktree is gone", async () => {
    vi.spyOn(process.stdout, "write").mockImplementation(() => true);
    const fixture = setupRepository();
    const worktree = await prepareWork(fixture, `prj-0001:${TASK_ID}`);
    await integrate(fixture, worktree);
    git(fixture.repo, "worktree", "remove", "--force", worktree.path);

    expect(listOrphanedExecBranches({ repoRoot: fixture.repo, projectId: "prj-0001" })).toEqual([
      { branch: worktree.branch, mergedIntoCurrent: true, linearlyIntegrated: true },
    ]);
    pruneOrphanedExecBranches({ repoRoot: fixture.repo, projectId: "prj-0001" });
    expect(git(fixture.repo, "branch", "--list", worktree.branch)).toBe("");
  });
});
