import { chmodSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { describe, expect, it, vi } from "vitest";
import {
  runExec,
  runConfig,
  git,
  CONFIG,
  EXEC_BRANCH,
  EXECUTION_REL,
  FAKE_PIPELINE_AGENT_SCRIPT,
  MULTI_REPO_ARTIFACT,
  REGISTER_REL,
  execWorktreePath,
  initProductRepository,
  integrateRepoStatuses,
  rejectMergeCommit,
  withRepo,
  useRegisterPipelineE2eHooks,
} from "./register-pipeline-e2e-fixture.js";

// PJR-WW5X: PJR-DK3Q の後の 2 つのリポジトリの形で、register の run を通す。
// - プロジェクトリポジトリ（specdojo-specdojo に見立てる）は 1 本の `develop` を統合先にし、
//   登録簿の記帳は `sync` の専用ブランチ（register・exec-events）へ送る。
// - プロダクトリポジトリ `core`（specdojo-cli に見立てる）も `develop` を統合先にする。
// - 親の検証は、プロジェクトの検査をプロジェクトリポジトリで、プロダクトの検査を `core` で流す。

useRegisterPipelineE2eHooks();

const TICKET = `${REGISTER_REL}/pjr-ab12-pipeline-test.md`;
const REGISTER_BRANCH = "project/test/sync/register";
const EVENTS_BRANCH = "project/test/sync/exec-events";
const RESPONSE = "Validated executor response";
const CORE_MARKER = "core-marker.txt";

type TwoRepoFixture = {
  root: string;
  core: string;
  remote: string;
  args: (by: string) => string[];
};

function fakeAgent(): string {
  return FAKE_PIPELINE_AGENT_SCRIPT.replace(
    'const skipsProducts = nickname === "exec-no-product" || nickname === "exec-denied";',
    'const recordOnly = nickname === "exec-record-only";\n' +
      'const skipsProducts = recordOnly || nickname === "exec-no-product" || nickname === "exec-denied";',
  )
    .replace(
      'if (role === "executor" && skipsProducts) {',
      'if (role === "executor" && skipsProducts && !recordOnly) {',
    )
    .replace(
      'if (role === "executor") {',
      `if (role === "executor") {
      const path = ${JSON.stringify(TICKET)};
      writeFileSync(path, readFileSync(path, "utf8").replace("## 4. 対応結果\\n\\n-\\n", "## 4. 対応結果\\n\\n- ${RESPONSE}\\n"));`,
    );
}

async function prepareTwoRepos(root: string, worktreeBase: string): Promise<TwoRepoFixture> {
  const core = `${root}-core`;
  initProductRepository(core, "core");
  git(core, "branch", "-M", "develop");
  // `core` の検査は `core` の worktree でだけ通る。プロジェクトリポジトリで流れると失敗する。
  writeFileSync(join(core, CORE_MARKER), "core\n", "utf8");
  writeFileSync(
    join(core, "package.json"),
    `${JSON.stringify(
      {
        private: true,
        scripts: {
          "test:unit": `node -e "process.exit(require('fs').existsSync('${CORE_MARKER}') ? 0 : 1)"`,
        },
      },
      null,
      2,
    )}\n`,
    "utf8",
  );
  git(core, "add", "-A");
  git(core, "commit", "--quiet", "-m", "core package");

  git(root, "branch", "-M", "develop");
  // register CLI の --commit 経路は記帳前に id とファイル名の一致を検査する。
  writeFileSync(
    join(root, TICKET),
    readFileSync(join(root, TICKET), "utf8").replace(
      "id: test:pjr-ab12-topic",
      "id: test:pjr-ab12-pipeline-test",
    ),
  );
  writeFileSync(
    join(root, ".specdojo/specdojo.config.json"),
    `${JSON.stringify(
      {
        ...CONFIG,
        projects: {
          test: {
            ...CONFIG.projects.test,
            integration_branch: "develop",
            sync: { enabled: true },
            run: { ...CONFIG.projects.test.run, worktree_base: worktreeBase },
            repos: [
              {
                name: "core",
                path: relative(root, core).split(sep).join("/"),
                integration_branch: "develop",
                setup: { install: false, build: false },
              },
            ],
          },
        },
      },
      null,
      2,
    )}\n`,
    "utf8",
  );
  const defaultsPath = join(root, ".specdojo/exec-defaults.yaml");
  writeFileSync(
    defaultsPath,
    readFileSync(defaultsPath, "utf8").replace(
      "    - test-integration\n",
      "    - test-integration\n    - id: test-unit\n      repo: core\n" +
        "  commit_hook_skips:\n    - hook: test\n      covered_by: [core:test-unit]\n",
    ),
    "utf8",
  );
  const membersPath = join(root, ".specdojo/agent-members.yaml");
  writeFileSync(
    membersPath,
    readFileSync(membersPath, "utf8").replace(
      "members:\n",
      [
        "members:",
        "  - nickname: exec-record-only",
        "    display_name: exec-record-only",
        "    email: null",
        "    roles: []",
        "    type: agent",
        "    provider: opencode",
        "    mode: edit",
        "    stage_role: executor",
        "    capabilities: []",
        "    proficiency: normal",
        "    priority: 6",
        "",
      ].join("\n"),
    ),
    "utf8",
  );
  writeFileSync(join(root, "fake-agent.mjs"), fakeAgent(), "utf8");
  await runConfig(["init"]);
  const ignored = git(root, "ls-files", "-ci", "--exclude-standard").split("\n").filter(Boolean);
  if (ignored.length) git(root, "rm", "-r", "--cached", "--quiet", ...ignored);
  git(root, "add", "-A");
  git(root, "commit", "-m", "test: split project and product repositories");

  const remote = join(worktreeBase, "remote.git");
  git(root, "init", "--bare", remote);
  git(root, "remote", "add", "origin", remote);
  git(root, "branch", REGISTER_BRANCH);
  git(root, "branch", EVENTS_BRANCH);
  git(root, "push", "origin", "develop", REGISTER_BRANCH, EVENTS_BRANCH);
  return {
    root,
    core,
    remote,
    args: (by) => [
      "run",
      "--project",
      "test",
      "--register",
      "PJR-AB12",
      "--executor-by",
      by,
      "--reporter-by",
      "report-1",
      "--worktree",
      "--worktree-base",
      worktreeBase,
    ],
  };
}

// commit のたびに LEFTHOOK_EXCLUDE の値を控える pre-commit hook。
function recordCommitHook(repoRoot: string): string {
  const log = join(repoRoot, ".git", "hook.log");
  const hook = join(repoRoot, ".git", "hooks", "pre-commit");
  writeFileSync(hook, `#!/bin/sh\necho "exclude=$LEFTHOOK_EXCLUDE" >> '${log}'\n`, "utf8");
  chmodSync(hook, 0o755);
  return log;
}

function captureOutput(): string[] {
  const output: string[] = [];
  for (const stream of [process.stdout, process.stderr]) {
    vi.spyOn(stream, "write").mockImplementation((chunk) => {
      output.push(String(chunk));
      return true;
    });
  }
  return output;
}

function readRunnerValidations(root: string): Array<Record<string, unknown>> {
  const runs = join(root, EXECUTION_REL, "runs", "register", "PJR-AB12");
  const [runId] = readdirSync(runs);
  const evidence = JSON.parse(readFileSync(join(runs, runId!, "evidence.json"), "utf8")) as {
    validations: Array<Record<string, unknown>>;
  };
  return evidence.validations.filter((validation) => validation.source === "runner");
}

function expectPublishedReview(fixture: TwoRepoFixture): void {
  const published = git(fixture.remote, "show", `${REGISTER_BRANCH}:${TICKET}`);
  expect(published).toContain("item_status: review");
  expect(published.split(RESPONSE)).toHaveLength(2);
  // develop には記帳の commit を直接積まず、専用ブランチの取り込みで入る。
  expect(readFileSync(join(fixture.root, TICKET), "utf8")).toContain("item_status: review");
  expect(git(fixture.root, "status", "--porcelain", "--", "docs")).toBe("");
}

describe("exec run --register across a project repository and a product repository (PJR-WW5X)", () => {
  it(
    "resumes at the project after only the product repository was integrated",
    { timeout: 180_000 },
    async () => {
      await withRepo(async ({ root, worktreeBase }) => {
        const fixture = await prepareTwoRepos(root, worktreeBase);
        const output = captureOutput();
        try {
          const coreBefore = git(fixture.core, "rev-parse", "develop");
          const coreHookLog = recordCommitHook(fixture.core);
          const allowMerge = rejectMergeCommit(root);
          await runExec(fixture.args("exec-multi-repo"));
          allowMerge();

          // PJR-C7XK: `core` への commit は、`core:test-unit` が通っているので test の hook を外す。
          expect(readFileSync(coreHookLog, "utf8")).toBe("exclude=test\n");
          expect(output.join("")).toContain(
            "core: commit hooks skipped (covered by passed parent validations): test\n",
          );

          // プロダクトは先に統合され、プロジェクトの統合だけが止まる。
          expect(process.exitCode, output.join("")).toBe(1);
          const coreIntegrated = git(fixture.core, "rev-parse", "develop");
          expect(coreIntegrated).not.toBe(coreBefore);
          expect(git(fixture.core, "show", "develop:src/feature.ts")).toBe(
            'export const repo = "core";',
          );
          expect(git(fixture.remote, "show", `${REGISTER_BRANCH}:${TICKET}`)).toContain(
            "item_status: waiting",
          );
          expect(git(root, "ls-files", "--", MULTI_REPO_ARTIFACT)).toBe("");
          expect(execWorktreePath(root)).not.toBeNull();

          process.exitCode = undefined;
          output.length = 0;
          await runExec([...fixture.args("exec-multi-repo"), "--resume"]);

          expect(process.exitCode ?? 0, output.join("")).toBe(0);
          // 統合済みの `core` は merge し直さず、プロジェクトだけを統合する。
          expect(git(fixture.core, "rev-parse", "develop")).toBe(coreIntegrated);
          expect(readFileSync(join(root, MULTI_REPO_ARTIFACT), "utf8")).toBe(
            "# project artifact\n",
          );
          expect(integrateRepoStatuses(root)).toEqual({ core: "merged", project: "merged" });
          expectPublishedReview(fixture);
          expect(execWorktreePath(root)).toBeNull();
          expect(git(fixture.core, "branch", "--list", EXEC_BRANCH)).toBe("");
          // 親の検証はそれぞれの割り当て先で流れる（`core` の検査はプロジェクトでは通らない）。
          expect(readRunnerValidations(root)).toEqual(
            expect.arrayContaining([
              expect.objectContaining({ id: "test-integration", status: "passed" }),
              expect.objectContaining({ id: "test-unit", repo: "core", status: "passed" }),
            ]),
          );
        } finally {
          rmSync(fixture.core, { recursive: true, force: true });
        }
      });
    },
  );

  it(
    "adds no commit or branch to the product repository for a bookkeeping-only run",
    { timeout: 180_000 },
    async () => {
      await withRepo(async ({ root, worktreeBase }) => {
        const fixture = await prepareTwoRepos(root, worktreeBase);
        const output = captureOutput();
        try {
          const coreRefs = git(fixture.core, "for-each-ref", "--format=%(refname) %(objectname)");
          const developBefore = git(root, "rev-parse", "develop");

          await runExec(fixture.args("exec-record-only"));

          expect(process.exitCode ?? 0, output.join("")).toBe(0);
          expect(git(fixture.core, "for-each-ref", "--format=%(refname) %(objectname)")).toBe(
            coreRefs,
          );
          expect(git(fixture.core, "status", "--porcelain")).toBe("");
          expectPublishedReview(fixture);
          // プロジェクト側に入るのは実行の記録と登録簿の取り込みだけで、成果物の変更は無い。
          const changed = git(root, "diff", "--name-only", `${developBefore}..develop`)
            .split("\n")
            .filter(Boolean);
          expect(
            changed.filter(
              (path) =>
                !path.startsWith(`${EXECUTION_REL}/`) && !path.startsWith(`${REGISTER_REL}/`),
            ),
          ).toEqual([]);
          expect(execWorktreePath(root)).toBeNull();
          expect(readRunnerValidations(root)).toEqual(
            expect.arrayContaining([
              expect.objectContaining({ id: "test-unit", repo: "core", status: "passed" }),
            ]),
          );
        } finally {
          rmSync(fixture.core, { recursive: true, force: true });
        }
      });
    },
  );
});
