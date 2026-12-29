import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it, vi } from "vitest";
import {
  DEVELOP_REQUIRED_WORKFLOWS,
  DOCS_SITE_ENGLISH_ONLY_DOCUMENTS,
  DOCS_SITE_GUIDED_DOCUMENTS,
  classifyWorktreeChanges,
  checksFromStatusRollup,
  checksFromWorkflowRuns,
  chunkTags,
  defaultRunInteractive,
  docsSiteCheckUrls,
  evaluateDevelopGate,
  evaluatePrChecks,
  extractStageId,
  formatUsage,
  groupByApprovalOrder,
  isAutomatedReviewPending,
  isNonBlockingCheck,
  main,
  parseArgs,
  parseRemoteTags,
  resolveDevelopBranch,
  resolveReleasePackages,
  runPublish,
  selectWorkflowRun,
  type ExecCommandOptions,
  type ExecCommandResult,
  type PublishDeps,
  type ReleasePhase,
} from "../../tools/release/publish.mjs";

/** makeReadFile の設定にある project `one` の統合ブランチ。 */
const PROJECT_DEVELOP_BRANCH = "project/one/develop";

/** gh pr checks 相当の簡単な形を、gh pr view --json statusCheckRollup の CheckRun の形にする。 */
function rollupOf(checks: { name: string; workflow?: string; bucket: string; link?: string }[]) {
  return checks.map((check) => ({
    __typename: "CheckRun",
    name: check.name,
    workflowName: check.workflow ?? "",
    status: check.bucket === "pending" ? "IN_PROGRESS" : "COMPLETED",
    conclusion:
      check.bucket === "pass"
        ? "SUCCESS"
        : check.bucket === "fail"
          ? "FAILURE"
          : check.bucket === "skipping"
            ? "SKIPPED"
            : check.bucket === "cancel"
              ? "CANCELLED"
              : "",
    detailsUrl: check.link ?? "",
  }));
}

/** main の検査（ci の job 1 件が成功）を返す。ほかの照会なら null。 */
function passedMainChecks(args: string[], mergeCommit: string): ExecCommandResult | null {
  if (args[0] === "run" && args[1] === "list" && args.includes("--commit")) {
    const run = {
      databaseId: 900,
      workflowName: "ci",
      status: "completed",
      conclusion: "success",
      headBranch: "main",
      headSha: mergeCommit,
      url: "https://example/runs/900",
    };
    return { status: 0, stdout: JSON.stringify([run]), stderr: "" };
  }
  if (args.join(" ") === "run view 900 --json jobs") {
    const job = { name: "test", status: "completed", conclusion: "success", url: "" };
    return { status: 0, stdout: JSON.stringify({ jobs: [job] }), stderr: "" };
  }
  return null;
}

/** 統合ブランチの先頭の commit。 */
const DEVELOP_HEAD = "dddddd1";

/**
 * 統合ブランチの先頭の commit と、その commit の検査の照会に答える。ほかの照会なら null。
 * conclusions は workflow ごとの結果で、"running" は未完了、null は実行なし。
 */
function developGate(
  command: string,
  args: string[],
  branch: string,
  conclusions: Record<string, string | null> = {},
): ExecCommandResult | null {
  const key = `${command} ${args.join(" ")}`;
  if (key === `git ls-remote origin refs/heads/${branch}`) {
    return { status: 0, stdout: `${DEVELOP_HEAD}\trefs/heads/${branch}\n`, stderr: "" };
  }
  if (!key.startsWith(`gh run list --branch ${branch} --commit ${DEVELOP_HEAD} `)) return null;
  const runs = DEVELOP_REQUIRED_WORKFLOWS.flatMap((workflowName, index) => {
    const conclusion = workflowName in conclusions ? conclusions[workflowName] : "success";
    if (conclusion === null) return [];
    return [
      {
        databaseId: 800 + index,
        workflowName,
        status: conclusion === "running" ? "in_progress" : "completed",
        conclusion: conclusion === "running" ? "" : conclusion,
        headBranch: branch,
        headSha: DEVELOP_HEAD,
        url: `https://example/runs/${800 + index}`,
      },
    ];
  });
  return { status: 0, stdout: JSON.stringify(runs), stderr: "" };
}

const urlOpens = async () => ({ ok: true, status: 200 });

function makeReadFile(versions: {
  specdojo?: string;
  docsSite?: string;
  docsLint?: string;
  update?: string;
}): (filePath: string) => string {
  const map: Record<string, string> = {
    ".specdojo/specdojo.config.json": JSON.stringify({
      projects: { one: { base_path: "docs/ja/projects/one" } },
    }),
    "package.json": JSON.stringify({
      name: "specdojo",
      version: versions.specdojo ?? "0.14.0",
    }),
    "packages/docs-site/package.json": JSON.stringify({
      name: "@specdojo/docs-site",
      version: versions.docsSite ?? "0.9.0",
    }),
    "packages/docs-lint/package.json": JSON.stringify({
      name: "@specdojo/docs-lint",
      version: versions.docsLint ?? "0.7.0",
    }),
    "packages/update/package.json": JSON.stringify({
      name: "@specdojo/update",
      version: versions.update ?? "0.1.1",
    }),
  };
  return (filePath: string) => {
    const normalized = filePath.split(path.sep).join("/");
    for (const [suffix, content] of Object.entries(map).sort(([a], [b]) => b.length - a.length)) {
      if (normalized.endsWith(`/${suffix}`) || normalized === suffix) {
        return content;
      }
    }
    throw new Error(`unexpected readFile: ${filePath}`);
  };
}

describe("tools/release/publish.mjs pure helpers", () => {
  it("excludes only configured monitoring paths and keeps rename boundaries safe", () => {
    const config = {
      projects: {
        one: { base_path: "docs/p1" },
        two: { base_path: "docs/p2", execution_path: "runs" },
      },
    };
    const changes = classifyWorktreeChanges(
      " M docs/p1/execution/watch/a.json\0?? docs/p2/runs/reports/space name.json\0 M docs/p1/execution/watchful/a\0R  docs/p1/execution/watch/new\0src/old\0",
      config,
    );
    expect(changes.ignored).toEqual([
      "docs/p1/execution/watch/a.json",
      "docs/p2/runs/reports/space name.json",
    ]);
    expect(changes.blocking).toEqual([
      "docs/p1/execution/watchful/a",
      "docs/p1/execution/watch/new",
      "src/old",
    ]);
    expect(() => classifyWorktreeChanges("", { projects: { bad: {} } } as never)).toThrow();
  });

  it("parses CLI arguments and normalizes optional leading v", () => {
    expect(parseArgs(["--version", "0.14.0", "--body", "pr.md", "--yes", "--dry-run"])).toEqual({
      version: "0.14.0",
      phase: null,
      body: "pr.md",
      developBranch: null,
      yes: true,
      dryRun: true,
      help: false,
    });

    expect(parseArgs(["--version=v0.14.0-rc.1", "--body=tmp/pr.md"])).toEqual({
      version: "0.14.0-rc.1",
      phase: null,
      body: "tmp/pr.md",
      developBranch: null,
      yes: false,
      dryRun: false,
      help: false,
    });

    expect(parseArgs(["--help"])).toEqual({
      version: null,
      phase: null,
      body: null,
      developBranch: null,
      yes: false,
      dryRun: false,
      help: true,
    });

    expect(() => parseArgs([])).toThrow(/--version/);
    expect(() => parseArgs(["--version", "not-a-semver"])).toThrow(/不正/);
    expect(() => parseArgs(["--version", "0.14.0", "--unknown"])).toThrow(/不明な引数/);
  });

  it("parses --phase and rejects unknown values with the accepted ones", () => {
    expect(parseArgs(["--version", "0.15.0", "--phase", "merge"]).phase).toBe("merge");
    expect(parseArgs(["--version", "0.15.0", "--phase=publish"]).phase).toBe("publish");
    for (const args of [["--phase", "tag"], ["--phase=tag"], ["--phase"], ["--phase="]]) {
      expect(() => parseArgs(["--version", "0.15.0", ...args])).toThrow(
        /--phase の値が不正です.*使える値: merge、publish/,
      );
    }
  });

  it("shows only the steps of the selected phase in the usage", () => {
    const stepsOf = (phase?: ReleasePhase) =>
      [...formatUsage(phase).matchAll(/^ {2}(\d)\. /gm)].map((match) => Number(match[1]));
    expect(stepsOf()).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(stepsOf("merge")).toEqual([1, 2, 3, 4, 5]);
    expect(stepsOf("publish")).toEqual([1, 5, 6, 7, 8, 9]);
  });

  it("parses --develop-branch in both separated and joined forms", () => {
    expect(parseArgs(["--version", "0.15.0", "--develop-branch", "develop"]).developBranch).toBe(
      "develop",
    );
    expect(parseArgs(["--version", "0.15.0", "--develop-branch=release/x"]).developBranch).toBe(
      "release/x",
    );
    expect(() => parseArgs(["--version", "0.15.0", "--develop-branch"])).toThrow(
      /--develop-branch にはブランチ名/,
    );
  });

  it("accepts develop and project/<id>/develop for configured projects as the integration branch", () => {
    expect(resolveDevelopBranch({ currentBranch: "develop", projectIds: [] })).toBe("develop");
    expect(
      resolveDevelopBranch({ currentBranch: "project/prj-0001/develop", projectIds: ["prj-0001"] }),
    ).toBe("project/prj-0001/develop");
  });

  it("rejects other branches and project branches of unconfigured projects", () => {
    expect(() => resolveDevelopBranch({ currentBranch: "main", projectIds: ["prj-0001"] })).toThrow(
      /main は統合ブランチではありません。develop、project\/prj-0001\/develop のいずれか/,
    );
    expect(() =>
      resolveDevelopBranch({ currentBranch: "project/prj-0002/develop", projectIds: ["prj-0001"] }),
    ).toThrow(/統合ブランチではありません/);
    expect(() =>
      resolveDevelopBranch({ currentBranch: "feature/prj-0001/x", projectIds: ["prj-0001"] }),
    ).toThrow(/--develop-branch で指定/);
  });

  it("accepts only the hotfix branch named after the version being released", () => {
    expect(
      resolveDevelopBranch({ currentBranch: "hotfix/0.22.1", projectIds: [], version: "0.22.1" }),
    ).toBe("hotfix/0.22.1");
    for (const currentBranch of ["hotfix/0.22.2", "hotfix/fix-crash"]) {
      expect(() =>
        resolveDevelopBranch({ currentBranch, projectIds: [], version: "0.22.1" }),
      ).toThrow(/develop、release\/0\.22\.1、hotfix\/0\.22\.1 のいずれか/);
    }
    expect(() => resolveDevelopBranch({ currentBranch: "hotfix/0.22.1", projectIds: [] })).toThrow(
      /統合ブランチではありません/,
    );
  });

  it("accepts only the release branch named after the version being released (PJR-VKDS)", () => {
    expect(
      resolveDevelopBranch({ currentBranch: "release/0.23.0", projectIds: [], version: "0.23.0" }),
    ).toBe("release/0.23.0");
    for (const currentBranch of [
      "release/0.24.0",
      "release/0.23",
      "release/v0.23.0",
      "release/0.23.0/rc",
      "release/",
    ]) {
      expect(() =>
        resolveDevelopBranch({ currentBranch, projectIds: ["prj-0001"], version: "0.23.0" }),
      ).toThrow(
        /develop、project\/prj-0001\/develop、release\/0\.23\.0、hotfix\/0\.23\.0 のいずれか/,
      );
    }
    expect(() => resolveDevelopBranch({ currentBranch: "release/0.23.0", projectIds: [] })).toThrow(
      /統合ブランチではありません/,
    );
    // develop と hotfix/<版> の扱いは変わらない。
    expect(
      resolveDevelopBranch({ currentBranch: "develop", projectIds: [], version: "0.23.0" }),
    ).toBe("develop");
    expect(formatUsage()).toContain("release/<版>");
  });

  it("requires the current branch to match an explicitly requested branch", () => {
    expect(
      resolveDevelopBranch({ currentBranch: "release/x", requested: "release/x", projectIds: [] }),
    ).toBe("release/x");
    expect(() =>
      resolveDevelopBranch({ currentBranch: "develop", requested: "release/x", projectIds: [] }),
    ).toThrow(/現在のブランチは develop です。release\/x に切り替えて/);
  });

  it("parses remote tags and prefers peeled SHAs for annotated tags", () => {
    const output = [
      "1111111111111111111111111111111111111111\trefs/tags/v0.13.0",
      "2222222222222222222222222222222222222222\trefs/tags/docs-site-v0.9.0",
      "3333333333333333333333333333333333333333\trefs/tags/docs-site-v0.9.0^{}",
    ].join("\n");

    const tags = parseRemoteTags(output);
    expect(tags.get("v0.13.0")).toBe("1111111111111111111111111111111111111111");
    expect(tags.get("docs-site-v0.9.0")).toBe("3333333333333333333333333333333333333333");
  });

  it("resolves release packages, skipping unbumped packages and supporting resume", () => {
    const remoteTags = new Map<string, string>([
      ["v0.13.0", "aaaaaaa"],
      ["docs-site-v0.9.0", "aaaaaaa"],
      ["docs-lint-v0.6.0", "aaaaaaa"],
      ["update-v0.1.1", "aaaaaaa"],
    ]);

    const preMerge = resolveReleasePackages({
      packageVersions: {
        specdojo: "0.14.0",
        "@specdojo/docs-site": "0.9.0",
        "@specdojo/docs-lint": "0.7.0",
        "@specdojo/update": "0.1.1",
      },
      remoteTags,
      mergeCommit: null,
      targetVersion: "0.14.0",
    });

    expect(
      preMerge.map((p) => ({ name: p.name, include: p.include, tagState: p.tagState })),
    ).toEqual([
      { name: "@specdojo/update", include: false, tagState: "at-other-commit" },
      { name: "specdojo", include: true, tagState: "missing" },
      { name: "@specdojo/docs-site", include: false, tagState: "at-other-commit" },
      { name: "@specdojo/docs-lint", include: true, tagState: "missing" },
    ]);

    const resumedTags = new Map(remoteTags);
    resumedTags.set("v0.14.0", "bbbbbbb");
    resumedTags.set("docs-lint-v0.7.0", "bbbbbbb");

    const resumed = resolveReleasePackages({
      packageVersions: {
        specdojo: "0.14.0",
        "@specdojo/docs-site": "0.9.0",
        "@specdojo/docs-lint": "0.7.0",
        "@specdojo/update": "0.1.1",
      },
      remoteTags: resumedTags,
      mergeCommit: "bbbbbbb",
      targetVersion: "0.14.0",
    });

    expect(
      resumed.map((p) => ({ name: p.name, include: p.include, tagState: p.tagState })),
    ).toEqual([
      { name: "@specdojo/update", include: false, tagState: "at-other-commit" },
      { name: "specdojo", include: true, tagState: "at-merge-commit" },
      { name: "@specdojo/docs-site", include: false, tagState: "at-other-commit" },
      { name: "@specdojo/docs-lint", include: true, tagState: "at-merge-commit" },
    ]);

    expect(() =>
      resolveReleasePackages({
        packageVersions: {
          specdojo: "0.13.0",
          "@specdojo/docs-site": "0.9.0",
          "@specdojo/docs-lint": "0.6.0",
          "@specdojo/update": "0.1.1",
        },
        remoteTags,
        targetVersion: "0.14.0",
      }),
    ).toThrow(/一致しません/);

    expect(() =>
      resolveReleasePackages({
        packageVersions: {
          specdojo: "0.13.0",
          "@specdojo/docs-site": "0.9.0",
          "@specdojo/docs-lint": "0.6.0",
          "@specdojo/update": "0.1.1",
        },
        remoteTags,
        mergeCommit: "ccccccc",
        targetVersion: "0.13.0",
      }),
    ).toThrow(/別の commit/);
  });

  it("classifies non-blocking checks (CodeQL, trace-touched, report-only) vs blocking checks", () => {
    expect(
      isNonBlockingCheck({
        name: "Analyze (javascript-typescript)",
        workflow: "CodeQL",
        bucket: "fail",
      }),
    ).toBe(true);
    expect(
      isNonBlockingCheck({
        name: "trace-touched",
        workflow: "Warn on ready document evidence changes",
        bucket: "fail",
      }),
    ).toBe(true);
    expect(
      isNonBlockingCheck({
        name: "Audit all dependencies (report only)",
        workflow: "Security audit",
        bucket: "fail",
      }),
    ).toBe(true);
    expect(
      isNonBlockingCheck({
        name: "audit",
        workflow: "Security audit",
        bucket: "fail",
      }),
    ).toBe(false);
    expect(
      isNonBlockingCheck({
        name: "layout",
        workflow: "Check execution record layout",
        bucket: "pass",
      }),
    ).toBe(false);

    const passedIgnoringCodeql = evaluatePrChecks([
      { name: "audit", workflow: "Security audit", bucket: "pass" },
      { name: "layout", workflow: "Check execution record layout", bucket: "pass" },
      { name: "Analyze (javascript-typescript)", workflow: "CodeQL", bucket: "fail" },
    ]);
    expect(passedIgnoringCodeql.status).toBe("passed");
    expect(passedIgnoringCodeql.nonBlocking).toHaveLength(1);

    const failedBlocking = evaluatePrChecks([
      { name: "audit", workflow: "Security audit", bucket: "fail" },
      { name: "Analyze (javascript-typescript)", workflow: "CodeQL", bucket: "pass" },
    ]);
    expect(failedBlocking.status).toBe("failed");
    expect(failedBlocking.blockingFailed).toHaveLength(1);

    const pendingBlocking = evaluatePrChecks([
      { name: "scan", workflow: "Check evidence for secrets", bucket: "pending" },
    ]);
    expect(pendingBlocking.status).toBe("pending");
  });

  it("extracts stage ID from workflow logs including ANSI codes and timestamps", () => {
    expect(
      extractStageId(
        "2026-12-05T12:00:00Z npm notice specdojo@0.14.0 staged with id stg_01JABC123XYZ\n",
      ),
    ).toBe("stg_01JABC123XYZ");

    expect(
      extractStageId(
        '\u001b[32mPackage @specdojo/docs-lint@0.7.0 staged with id: "abc-123.def"\u001b[0m',
      ),
    ).toBe("abc-123.def");

    expect(extractStageId("no stage id in this log")).toBeNull();
  });

  it("selects the latest matching workflow run by tag or mergeCommit", () => {
    const runs = [
      {
        databaseId: 10,
        status: "completed",
        conclusion: "success",
        headBranch: "v0.14.0",
        headSha: "deadbeef",
        url: "https://example/runs/10",
        createdAt: "2026-12-05T10:00:00Z",
      },
      {
        databaseId: 20,
        status: "completed",
        conclusion: "success",
        headBranch: "v0.14.0",
        headSha: "deadbeef",
        url: "https://example/runs/20",
        createdAt: "2026-12-05T11:00:00Z",
      },
    ];
    expect(selectWorkflowRun(runs, { tag: "v0.14.0", mergeCommit: "deadbeef" })?.databaseId).toBe(
      20,
    );
    expect(
      selectWorkflowRun(
        [
          {
            databaseId: 30,
            status: "completed",
            conclusion: "success",
            headBranch: "main",
            headSha: "deadbeef",
            url: "https://example/runs/30",
            createdAt: "2026-12-05T12:00:00Z",
          },
        ],
        { tag: "v0.14.0", mergeCommit: "deadbeef" },
      )?.databaseId,
    ).toBe(30);
  });
});

describe("tools/release/publish.mjs orchestration", () => {
  it("runs all 9 steps end-to-end with mocked external commands", async () => {
    const calls: string[] = [];
    let npmSpecdojoPoll = 0;
    let npmDocsLintPoll = 0;
    let prChecksPoll = 0;

    const execCommand = (
      command: string,
      args: string[],
      _options?: ExecCommandOptions,
    ): ExecCommandResult => {
      const key = `${command} ${args.join(" ")}`;
      calls.push(key);

      if (key === "git rev-parse --abbrev-ref HEAD") {
        return { status: 0, stdout: `${PROJECT_DEVELOP_BRANCH}\n`, stderr: "" };
      }
      if (key === "git status --porcelain -z --untracked-files=all") {
        return { status: 0, stdout: "", stderr: "" };
      }
      if (key === "git ls-remote --tags origin") {
        return {
          status: 0,
          stdout: [
            "1111111\trefs/tags/v0.13.0",
            "1111111\trefs/tags/docs-site-v0.9.0",
            "1111111\trefs/tags/docs-lint-v0.6.0",
            "1111111\trefs/tags/update-v0.1.1",
          ].join("\n"),
          stderr: "",
        };
      }
      if (command === "gh" && args[0] === "pr" && args[1] === "list") {
        return { status: 0, stdout: "[]", stderr: "" };
      }
      const gate = developGate(command, args, PROJECT_DEVELOP_BRANCH);
      if (gate) return gate;
      if (command === "gh" && args[0] === "pr" && args[1] === "create") {
        return { status: 0, stdout: "https://github.com/specdojo/specdojo/pull/51\n", stderr: "" };
      }
      if (
        command === "gh" &&
        args[0] === "pr" &&
        args[1] === "view" &&
        args.includes("number,url,state,title")
      ) {
        return {
          status: 0,
          stdout: JSON.stringify({
            number: 51,
            url: "https://github.com/specdojo/specdojo/pull/51",
            state: "OPEN",
            title: "release: v0.14.0",
          }),
          stderr: "",
        };
      }
      if (
        command === "gh" &&
        args[0] === "pr" &&
        args[1] === "view" &&
        args.includes("headRefOid,statusCheckRollup")
      ) {
        prChecksPoll += 1;
        if (prChecksPoll === 1) {
          return {
            status: 8,
            stdout: JSON.stringify({
              headRefOid: DEVELOP_HEAD,
              statusCheckRollup: rollupOf([
                { name: "audit", workflow: "Security audit", bucket: "pending" },
                { name: "Analyze (javascript-typescript)", workflow: "CodeQL", bucket: "pending" },
              ]),
            }),
            stderr: "",
          };
        }
        return {
          status: 1,
          stdout: JSON.stringify({
            headRefOid: DEVELOP_HEAD,
            statusCheckRollup: rollupOf([
              { name: "audit", workflow: "Security audit", bucket: "pass" },
              { name: "Analyze (javascript-typescript)", workflow: "CodeQL", bucket: "fail" },
            ]),
          }),
          stderr: "",
        };
      }
      if (key === `gh pr merge 51 --merge --match-head-commit ${DEVELOP_HEAD}`) {
        return { status: 0, stdout: "Merged pull request #51\n", stderr: "" };
      }
      if (
        command === "gh" &&
        args[0] === "pr" &&
        args[1] === "view" &&
        args.includes("state,mergeCommit")
      ) {
        return {
          status: 0,
          stdout: JSON.stringify({ state: "MERGED", mergeCommit: { oid: "9999999" } }),
          stderr: "",
        };
      }
      if (key === "git fetch origin main --tags") {
        return { status: 0, stdout: "", stderr: "" };
      }
      if (command === "git" && args[0] === "rev-parse" && args[1] === "--verify") {
        return { status: 1, stdout: "", stderr: "" };
      }
      if (command === "git" && (args[0] === "tag" || args[0] === "push")) {
        return { status: 0, stdout: "", stderr: "" };
      }
      if (key === "npm view specdojo dist-tags.latest") {
        npmSpecdojoPoll += 1;
        return { status: 0, stdout: npmSpecdojoPoll >= 3 ? "0.14.0\n" : "0.13.0\n", stderr: "" };
      }
      if (key === "npm view @specdojo/docs-lint dist-tags.latest") {
        npmDocsLintPoll += 1;
        return { status: 0, stdout: npmDocsLintPoll >= 3 ? "0.7.0\n" : "0.6.0\n", stderr: "" };
      }
      const mainChecks = command === "gh" ? passedMainChecks(args, "9999999") : null;
      if (mainChecks) return mainChecks;
      if (command === "gh" && args[0] === "run" && args[1] === "list") {
        const wf = args[args.indexOf("--workflow") + 1];
        if (wf === "publish-specdojo.yml") {
          return {
            status: 0,
            stdout: JSON.stringify([
              {
                databaseId: 101,
                status: "completed",
                conclusion: "success",
                headBranch: "v0.14.0",
                headSha: "9999999",
                url: "https://github.com/specdojo/specdojo/actions/runs/101",
                createdAt: "2026-12-05T12:00:00Z",
              },
            ]),
            stderr: "",
          };
        }
        if (wf === "publish-docs-lint.yml") {
          return {
            status: 0,
            stdout: JSON.stringify([
              {
                databaseId: 102,
                status: "completed",
                conclusion: "success",
                headBranch: "docs-lint-v0.7.0",
                headSha: "9999999",
                url: "https://github.com/specdojo/specdojo/actions/runs/102",
                createdAt: "2026-12-05T12:00:00Z",
              },
            ]),
            stderr: "",
          };
        }
        if (wf === "deploy.yml") {
          return {
            status: 0,
            stdout: JSON.stringify([
              {
                databaseId: 103,
                status: "completed",
                conclusion: "success",
                headBranch: "v0.14.0",
                headSha: "9999999",
                url: "https://github.com/specdojo/specdojo/actions/runs/103",
                createdAt: "2026-12-05T12:05:00Z",
              },
            ]),
            stderr: "",
          };
        }
      }
      if (key === "gh run view 101 --log") {
        return { status: 0, stdout: "npm notice staged with id stage-specdojo-0140\n", stderr: "" };
      }
      if (key === "gh run view 102 --log") {
        return { status: 0, stdout: "npm notice staged with id stage-docslint-070\n", stderr: "" };
      }
      if (key === "npm view specdojo@0.14.0 dist.attestations.provenance.predicateType") {
        return { status: 0, stdout: "https://slsa.dev/provenance/v1\n", stderr: "" };
      }
      if (key === "npm view @specdojo/docs-lint@0.7.0 dist.attestations.provenance.predicateType") {
        return { status: 0, stdout: "https://slsa.dev/provenance/v1\n", stderr: "" };
      }
      throw new Error(`unexpected command: ${key}`);
    };

    const logs: string[] = [];
    const result = await runPublish(
      { version: "0.14.0", body: "tmp/pr-body.md", yes: true, dryRun: false, help: false },
      {
        cwd: "/repo",
        execCommand,
        readFile: makeReadFile({ specdojo: "0.14.0", docsSite: "0.9.0", docsLint: "0.7.0" }),
        fileExists: () => true,
        isInteractive: () => false,
        sleep: async () => {},
        checkUrl: urlOpens,
        log: (msg) => logs.push(msg),
        warn: (msg) => logs.push(msg),
        pollIntervalMs: 0,
        maxPollAttempts: 5,
      },
    );

    expect(result.prNumber).toBe(51);
    expect(result.mergeCommit).toBe("9999999");
    expect(result.targetPackages.map((p) => p.tag)).toEqual(["v0.14.0", "docs-lint-v0.7.0"]);
    expect(result.skippedPackages.map((p) => p.name)).toEqual([
      "@specdojo/update",
      "@specdojo/docs-site",
    ]);
    expect(result.stageIds).toEqual({
      specdojo: "stage-specdojo-0140",
      "@specdojo/docs-lint": "stage-docslint-070",
    });
    expect(result.provenance).toEqual({
      specdojo: "https://slsa.dev/provenance/v1",
      "@specdojo/docs-lint": "https://slsa.dev/provenance/v1",
    });
    expect(result.pagesRun?.databaseId).toBe(103);
    expect(calls).toContain("git push origin v0.14.0 docs-lint-v0.7.0");
    expect(logs.some((l) => l.includes("stage approve stage-specdojo-0140"))).toBe(true);
  });

  it("does not mutate anything in --dry-run mode and prints planned commands", async () => {
    const calls: string[] = [];
    const logs: string[] = [];
    const confirm = vi.fn(async () => true);

    const execCommand = (command: string, args: string[]): ExecCommandResult => {
      const key = `${command} ${args.join(" ")}`;
      calls.push(key);
      if (key === "git rev-parse --abbrev-ref HEAD") {
        return { status: 0, stdout: `${PROJECT_DEVELOP_BRANCH}\n`, stderr: "" };
      }
      if (key === "git status --porcelain -z --untracked-files=all") {
        return { status: 0, stdout: "", stderr: "" };
      }
      if (key === "git ls-remote --tags origin") {
        return {
          status: 0,
          stdout:
            "1111111\trefs/tags/docs-site-v0.9.0\n1111111\trefs/tags/docs-lint-v0.6.0\n1111111\trefs/tags/update-v0.1.1\n",
          stderr: "",
        };
      }
      if (command === "gh" && args[0] === "pr" && args[1] === "list") {
        return { status: 0, stdout: "[]", stderr: "" };
      }
      if (key === "npm view specdojo dist-tags.latest") {
        return { status: 0, stdout: "0.13.0\n", stderr: "" };
      }
      throw new Error(`unexpected command in dry-run: ${key}`);
    };

    const result = await runPublish(
      { version: "0.14.0", body: "tmp/pr.md", yes: false, dryRun: true, help: false },
      {
        cwd: "/repo",
        execCommand,
        readFile: makeReadFile({ specdojo: "0.14.0", docsSite: "0.9.0", docsLint: "0.6.0" }),
        fileExists: () => true,
        confirm,
        log: (msg) => logs.push(msg),
      },
    );

    expect(result.dryRun).toBe(true);
    expect(confirm).not.toHaveBeenCalled();
    expect(calls).toEqual([
      "git rev-parse --abbrev-ref HEAD",
      "git status --porcelain -z --untracked-files=all",
      "git ls-remote --tags origin",
      "gh pr list --base main --head project/one/develop --state all --limit 20 --json number,url,state,title,mergeCommit,headRefOid",
      "npm view specdojo dist-tags.latest",
    ]);
    expect(
      logs.some((l) => l.includes("[dry-run] gh run list --branch project/one/develop --commit")),
    ).toBe(true);
    expect(logs.some((l) => l.includes("[dry-run] gh pr create"))).toBe(true);
    expect(logs.some((l) => /\[dry-run\] gh pr merge .*--merge --match-head-commit /.test(l))).toBe(
      true,
    );
    expect(logs.some((l) => l.includes("[dry-run] git push origin v0.14.0"))).toBe(true);
  });

  it("resumes from step 8 when PR is merged, tags are pushed, and npm latest is already updated", async () => {
    const calls: string[] = [];

    const execCommand = (command: string, args: string[]): ExecCommandResult => {
      const key = `${command} ${args.join(" ")}`;
      calls.push(key);
      if (key === "git rev-parse --abbrev-ref HEAD") {
        return { status: 0, stdout: `${PROJECT_DEVELOP_BRANCH}\n`, stderr: "" };
      }
      if (key === "git status --porcelain -z --untracked-files=all") {
        return { status: 0, stdout: "", stderr: "" };
      }
      if (key === "git ls-remote --tags origin") {
        return {
          status: 0,
          stdout: [
            "8888888\trefs/tags/v0.14.0",
            "1111111\trefs/tags/docs-site-v0.9.0",
            "1111111\trefs/tags/docs-lint-v0.6.0",
            "1111111\trefs/tags/update-v0.1.1",
          ].join("\n"),
          stderr: "",
        };
      }
      if (command === "gh" && args[0] === "pr" && args[1] === "list") {
        return {
          status: 0,
          stdout: JSON.stringify([
            {
              number: 51,
              url: "https://github.com/specdojo/specdojo/pull/51",
              state: "MERGED",
              title: "release: v0.14.0",
              mergeCommit: { oid: "8888888" },
            },
          ]),
          stderr: "",
        };
      }
      if (key === "npm view specdojo dist-tags.latest") {
        return { status: 0, stdout: "0.14.0\n", stderr: "" };
      }
      if (key === "npm view specdojo@0.14.0 dist.attestations.provenance.predicateType") {
        return { status: 0, stdout: "https://slsa.dev/provenance/v1\n", stderr: "" };
      }
      if (command === "gh" && args[0] === "run" && args[1] === "list") {
        return {
          status: 0,
          stdout: JSON.stringify([
            {
              databaseId: 200,
              status: "completed",
              conclusion: "success",
              headBranch: "v0.14.0",
              headSha: "8888888",
              url: "https://github.com/specdojo/specdojo/actions/runs/200",
              createdAt: "2026-12-05T13:00:00Z",
            },
          ]),
          stderr: "",
        };
      }
      throw new Error(`unexpected command on resume: ${key}`);
    };

    const result = await runPublish(
      { version: "0.14.0", body: null, yes: true, dryRun: false, help: false },
      {
        cwd: "/repo",
        execCommand,
        readFile: makeReadFile({ specdojo: "0.14.0", docsSite: "0.9.0", docsLint: "0.6.0" }),
        sleep: async () => {},
        checkUrl: urlOpens,
        log: () => {},
        pollIntervalMs: 0,
      },
    );

    expect(result.mergeCommit).toBe("8888888");
    expect(result.pagesRun?.databaseId).toBe(200);
    expect(
      calls.some(
        (c) =>
          c.startsWith("gh pr create") || c.startsWith("gh pr merge") || c.startsWith("git push"),
      ),
    ).toBe(false);
  });

  it("reports excluded files before stopping for other changes", async () => {
    const messages: string[] = [];
    await expect(
      runPublish(
        { version: "0.14.0", body: null, yes: true, dryRun: false, help: false },
        {
          cwd: "/repo",
          readFile: makeReadFile({}),
          log: (message) => messages.push(message),
          execCommand: (_cmd, args) => ({
            status: 0,
            stderr: "",
            stdout:
              args[0] === "rev-parse"
                ? `${PROJECT_DEVELOP_BRANCH}\n`
                : "?? docs/ja/projects/one/execution/watch/events.jsonl\0 M README.md\0",
          }),
        },
      ),
    ).rejects.toThrow(/README.md/);
    expect(
      messages.some(
        (message) =>
          message.includes("1 ファイル") && message.includes("execution/watch/events.jsonl"),
      ),
    ).toBe(true);
  });

  it("stops on wrong branch, dirty working tree, declined confirmation, or blocking CI failure", async () => {
    const baseDeps: PublishDeps = {
      cwd: "/repo",
      readFile: makeReadFile({ specdojo: "0.14.0", docsSite: "0.9.0", docsLint: "0.6.0" }),
      fileExists: () => true,
      sleep: async () => {},
      log: () => {},
      pollIntervalMs: 0,
    };

    await expect(
      runPublish(
        { version: "0.14.0", body: "pr.md", yes: true, dryRun: false, help: false },
        {
          ...baseDeps,
          execCommand: () => ({ status: 0, stdout: "main\n", stderr: "" }),
        },
      ),
    ).rejects.toThrow(/統合ブランチではありません/);

    await expect(
      runPublish(
        { version: "0.14.0", body: "pr.md", yes: true, dryRun: false, help: false },
        {
          ...baseDeps,
          execCommand: (_cmd, args) => {
            if (args[0] === "rev-parse") {
              return { status: 0, stdout: `${PROJECT_DEVELOP_BRANCH}\n`, stderr: "" };
            }
            return { status: 0, stdout: " M README.md\0", stderr: "" };
          },
        },
      ),
    ).rejects.toThrow(/未コミットの変更/);

    await expect(
      runPublish(
        { version: "0.14.0", body: "pr.md", yes: false, dryRun: false, help: false },
        {
          ...baseDeps,
          confirm: async () => false,
          execCommand: (cmd, args) => {
            if (cmd === "git" && args[0] === "rev-parse") {
              return { status: 0, stdout: `${PROJECT_DEVELOP_BRANCH}\n`, stderr: "" };
            }
            if (cmd === "git" && args[0] === "status") {
              return { status: 0, stdout: "", stderr: "" };
            }
            const gate = developGate(cmd, args, PROJECT_DEVELOP_BRANCH);
            if (gate) return gate;
            if (cmd === "git" && args[0] === "ls-remote") {
              return { status: 0, stdout: "", stderr: "" };
            }
            return { status: 0, stdout: "[]", stderr: "" };
          },
        },
      ),
    ).rejects.toThrow(/利用者により中断/);

    await expect(
      runPublish(
        { version: "0.14.0", body: "pr.md", yes: true, dryRun: false, help: false },
        {
          ...baseDeps,
          execCommand: (cmd, args) => {
            if (cmd === "git" && args[0] === "rev-parse") {
              return { status: 0, stdout: `${PROJECT_DEVELOP_BRANCH}\n`, stderr: "" };
            }
            if (cmd === "git" && args[0] === "status") {
              return { status: 0, stdout: "", stderr: "" };
            }
            const gate = developGate(cmd, args, PROJECT_DEVELOP_BRANCH);
            if (gate) return gate;
            if (cmd === "git" && args[0] === "ls-remote") {
              return { status: 0, stdout: "", stderr: "" };
            }
            if (cmd === "gh" && args[0] === "pr" && args[1] === "list") {
              return {
                status: 0,
                stdout: JSON.stringify([
                  {
                    number: 52,
                    url: "https://github.com/specdojo/specdojo/pull/52",
                    state: "OPEN",
                    title: "release: v0.14.0",
                  },
                ]),
                stderr: "",
              };
            }
            if (
              cmd === "gh" &&
              args[0] === "pr" &&
              args[1] === "view" &&
              args.includes("headRefOid,statusCheckRollup")
            ) {
              return {
                status: 1,
                stdout: JSON.stringify({
                  statusCheckRollup: rollupOf([
                    {
                      name: "audit",
                      workflow: "Security audit",
                      bucket: "fail",
                      link: "https://example/fail",
                    },
                  ]),
                }),
                stderr: "",
              };
            }
            throw new Error(`unexpected: ${cmd} ${args.join(" ")}`);
          },
        },
      ),
    ).rejects.toThrow(/必須チェックが失敗/);
  });

  it("prints usage and returns { help: true } on --help", async () => {
    const logs: string[] = [];
    const res = await main(["--help"], { log: (msg) => logs.push(msg) });
    expect(res).toEqual({ help: true });
    expect(logs.join("\n")).toContain("tools/release/publish.mjs");
  });
});

const REVIEW_PENDING_STDERR = [
  "npm error code E409",
  "npm error 409 Conflict - POST https://registry.npmjs.org/-/stage/x/approve - This package can't be approved yet because automated review hasn't finished. Try again in a few minutes.",
].join("\n");

describe("isAutomatedReviewPending", () => {
  it("matches only the E409 of the unfinished automated review", () => {
    expect(isAutomatedReviewPending(REVIEW_PENDING_STDERR)).toBe(true);
    expect(
      isAutomatedReviewPending(
        "\u001b[31mnpm error\u001b[0m code E409\nnpm error automated review\nnpm error hasn't finished",
      ),
    ).toBe(true);
    expect(isAutomatedReviewPending("npm error code E409\nnpm error 409 Conflict")).toBe(false);
    expect(isAutomatedReviewPending("npm error code E403\nautomated review hasn't finished")).toBe(
      false,
    );
    expect(isAutomatedReviewPending(undefined)).toBe(false);
  });
});

describe("defaultRunInteractive", () => {
  const script = 'process.stderr.write("reason"); process.exitCode = 3;';

  it("passes stderr through to the terminal while returning it", async () => {
    const write = vi.spyOn(process.stderr, "write").mockReturnValue(true);
    try {
      const result = await defaultRunInteractive(process.execPath, ["-e", script], {
        captureStderr: true,
      });
      expect(result).toEqual({ status: 3, stderr: "reason" });
      expect(write).toHaveBeenCalledWith("reason");
    } finally {
      write.mockRestore();
    }
  });

  it("reports a failure when the command cannot be started", async () => {
    expect((await defaultRunInteractive("/nonexistent/command", [])).status).toBe(1);
  });
});

describe("tools/release/publish.mjs npm approval", () => {
  const MERGE_COMMIT = "9999999";
  const PACKAGES = {
    "@specdojo/update": { version: "0.2.0", tag: "update-v0.2.0", workflow: "publish-update.yml" },
    specdojo: { version: "0.20.0", tag: "v0.20.0", workflow: "publish-specdojo.yml" },
    "@specdojo/docs-site": {
      version: "0.10.0",
      tag: "docs-site-v0.10.0",
      workflow: "publish-docs-site.yml",
    },
    "@specdojo/docs-lint": {
      version: "0.8.0",
      tag: "docs-lint-v0.8.0",
      workflow: "publish-docs-lint.yml",
    },
  } as const;
  type PackageName = keyof typeof PACKAGES;
  const NAMES = Object.keys(PACKAGES) as PackageName[];
  const NPM_CLI = "npx -y npm@^11.15.0";
  const stageOf = (name: PackageName) => `stage-${PACKAGES[name].tag}`;
  const approveOf = (name: PackageName) => `${NPM_CLI} stage approve ${stageOf(name)}`;

  interface ScenarioInit {
    published?: PackageName[];
    tagsPushed?: boolean;
    noStageId?: boolean;
    loggedIn?: boolean;
    loginStatus?: number;
    approveStatus?: number;
    /** 自動の確認が終わっておらず、承認が E409 で失敗する回数。 */
    reviewPending?: Partial<Record<PackageName, number>>;
    interactive?: boolean;
    /** 文書サイトの公開の workflow の状態。省略時は成功。 */
    pages?: { status?: string; conclusion?: string };
  }

  /** PR の merge まで済んだ状態から始める。承認した package は、2 回目の照会で latest に反映される。 */
  function makeScenario(init: ScenarioInit = {}) {
    const events: string[] = [];
    const pushes: string[] = [];
    const logs: string[] = [];
    const published = new Set<PackageName>(init.published ?? []);
    const pending = new Map<PackageName, number>();
    const reviewPending = { ...init.reviewPending };
    let loggedIn = init.loggedIn ?? true;

    const ok = (stdout: string): ExecCommandResult => ({ status: 0, stdout, stderr: "" });
    const runOf = (databaseId: number, headBranch: string) => ({
      databaseId,
      status: "completed",
      conclusion: "success",
      headBranch,
      headSha: MERGE_COMMIT,
      url: `https://example/runs/${databaseId}`,
    });

    const execCommand = (command: string, args: string[]): ExecCommandResult => {
      const key = `${command} ${args.join(" ")}`;
      if (key === "git rev-parse --abbrev-ref HEAD") return ok("develop\n");
      if (key.startsWith("git status")) return ok("");
      if (key.startsWith("git ls-remote")) {
        if (init.tagsPushed === false) return ok("");
        return ok(
          NAMES.map((name) => `${MERGE_COMMIT}\trefs/tags/${PACKAGES[name].tag}`).join("\n"),
        );
      }
      if (key.startsWith("git rev-parse --verify")) return { status: 1, stdout: "", stderr: "" };
      if (key.startsWith("git fetch") || key.startsWith("git tag")) return ok("");
      if (key.startsWith("git push")) {
        pushes.push(key);
        return ok("");
      }
      if (key.startsWith("gh pr list")) {
        return ok(
          JSON.stringify([
            {
              number: 60,
              url: "https://example/pull/60",
              state: "MERGED",
              title: "release: v0.20.0",
              mergeCommit: { oid: MERGE_COMMIT },
            },
          ]),
        );
      }
      if (command === "npm" && args[2] === "dist-tags.latest") {
        const name = args[1] as PackageName;
        const left = pending.get(name);
        if (left === 0) {
          pending.delete(name);
          published.add(name);
          events.push(`latest ${name}`);
        } else if (left !== undefined) {
          pending.set(name, left - 1);
        }
        return ok(published.has(name) ? `${PACKAGES[name].version}\n` : "0.0.1\n");
      }
      if (command === "npm") return ok("https://slsa.dev/provenance/v1\n");
      const mainChecks = command === "gh" ? passedMainChecks(args, MERGE_COMMIT) : null;
      if (mainChecks) return mainChecks;
      if (key.startsWith("gh run list")) {
        const workflow = args[args.indexOf("--workflow") + 1];
        const index = NAMES.findIndex((name) => PACKAGES[name].workflow === workflow);
        return ok(
          JSON.stringify([
            index < 0
              ? { ...runOf(99, PACKAGES.specdojo.tag), ...init.pages }
              : runOf(index, PACKAGES[NAMES[index]].tag),
          ]),
        );
      }
      if (key.startsWith("gh run view")) {
        return ok(
          init.noStageId ? "no id\n" : `staged with id ${stageOf(NAMES[Number(args[2])])}\n`,
        );
      }
      if (key === `${NPM_CLI} whoami`) {
        return loggedIn ? ok("someone\n") : { status: 1, stdout: "", stderr: "ENEEDAUTH" };
      }
      throw new Error(`unexpected command: ${key}`);
    };

    const runInteractive = vi.fn((command: string, args: string[]) => {
      const key = `${command} ${args.join(" ")}`;
      events.push(key);
      if (key === `${NPM_CLI} login`) {
        const status = init.loginStatus ?? 0;
        loggedIn = status === 0;
        return { status };
      }
      const status = init.approveStatus ?? 0;
      const name = NAMES.find((candidate) => key === approveOf(candidate));
      if (!name) throw new Error(`unexpected interactive command: ${key}`);
      const reviewsLeft = reviewPending[name] ?? 0;
      if (reviewsLeft > 0) {
        reviewPending[name] = reviewsLeft - 1;
        return { status: 1, stderr: REVIEW_PENDING_STDERR };
      }
      if (status === 0) pending.set(name, 1);
      return { status };
    });

    const deps: PublishDeps = {
      cwd: "/repo",
      execCommand,
      runInteractive,
      isInteractive: () => init.interactive ?? true,
      readFile: makeReadFile({
        specdojo: "0.20.0",
        docsSite: "0.10.0",
        docsLint: "0.8.0",
        update: "0.2.0",
      }),
      sleep: async () => {},
      checkUrl: urlOpens,
      log: (msg) => logs.push(msg),
      warn: (msg) => logs.push(msg),
      pollIntervalMs: 0,
      maxPollAttempts: 3,
    };
    const publish = (extra: PublishDeps = {}, dryRun = false) =>
      runPublish(
        { version: "0.20.0", body: null, yes: true, dryRun, help: false },
        { ...deps, ...extra },
      );
    const approvals = () => events.filter((event) => event.includes(" stage approve "));
    return { events, pushes, logs, published, runInteractive, publish, approvals };
  }

  it("includes @specdojo/update when its tag is missing and puts it in the first group", () => {
    const resolved = resolveReleasePackages({
      packageVersions: Object.fromEntries(NAMES.map((name) => [name, PACKAGES[name].version])),
      remoteTags: new Map([["update-v0.1.1", "aaaaaaa"]]),
      targetVersion: "0.20.0",
    });
    expect(resolved.find((pkg) => pkg.name === "@specdojo/update")).toMatchObject({
      include: true,
      tag: "update-v0.2.0",
      workflowFile: "publish-update.yml",
    });
    expect(groupByApprovalOrder([...resolved].reverse()).map((g) => g.map((p) => p.name))).toEqual([
      ["@specdojo/update"],
      ["@specdojo/docs-lint", "@specdojo/docs-site", "specdojo"],
    ]);
  });

  it("splits the tag push so that GitHub still creates push events for four packages", async () => {
    expect(chunkTags([])).toEqual([]);
    const scenario = makeScenario({ tagsPushed: false });
    await scenario.publish();
    expect(scenario.pushes).toEqual([
      "git push origin update-v0.2.0 v0.20.0 docs-site-v0.10.0",
      "git push origin docs-lint-v0.8.0",
    ]);
  });

  it("approves the others only after @specdojo/update is reflected in latest", async () => {
    const scenario = makeScenario();
    await scenario.publish();
    expect(scenario.events).toEqual([
      approveOf("@specdojo/update"),
      "latest @specdojo/update",
      approveOf("specdojo"),
      approveOf("@specdojo/docs-site"),
      approveOf("@specdojo/docs-lint"),
      "latest specdojo",
      "latest @specdojo/docs-site",
      "latest @specdojo/docs-lint",
    ]);
  });

  it("logs in once on the same terminal before the first approval", async () => {
    const scenario = makeScenario({ loggedIn: false });
    await scenario.publish();
    expect(scenario.events[0]).toBe(`${NPM_CLI} login`);
    expect(scenario.events.filter((event) => event.endsWith(" login"))).toHaveLength(1);
    expect(scenario.approvals()).toHaveLength(4);
  });

  const fallbackCases: [string, ScenarioInit, RegExp, number][] = [
    ["the approval fails", { approveStatus: 1 }, /exit code 1/, 4],
    ["login fails", { loggedIn: false, loginStatus: 1 }, /login できませんでした/, 0],
    ["it is not on a terminal", { interactive: false }, /端末ではありません/, 0],
    ["the stage id is unknown", { noStageId: true }, /stage-id を取得できていません/, 0],
  ];
  it.each(fallbackCases)(
    "shows the command and continues after an approval elsewhere when %s",
    async (_label, init, reason, approvalCount) => {
      const scenario = makeScenario(init);
      // 反映を待っている package が、別の端末で承認されたことにする。
      const sleep = async () => {
        const waiting = scenario.logs.filter((line) => line.includes("npm 反映待ち")).at(-1) ?? "";
        for (const name of NAMES) {
          if (waiting.includes(`${name}@${PACKAGES[name].version}`)) scenario.published.add(name);
        }
      };
      const result = await scenario.publish({ sleep });
      expect(result.pagesRun?.databaseId).toBe(99);
      const text = scenario.logs.join("\n");
      expect(text).toMatch(reason);
      expect(text).toContain(
        init.noStageId ? `${NPM_CLI} stage approve <stage-id>` : approveOf("@specdojo/update"),
      );
      expect(scenario.approvals()).toHaveLength(approvalCount);
      expect(scenario.events.filter((event) => event.endsWith(" login"))).toHaveLength(
        init.loginStatus ? 1 : 0,
      );
    },
  );

  it("does not move on to specdojo while @specdojo/update is not reflected", async () => {
    const scenario = makeScenario({ approveStatus: 1 });
    await expect(scenario.publish()).rejects.toThrow(/未反映: @specdojo\/update@0\.2\.0）.*再開/);
    expect(scenario.events).toEqual([approveOf("@specdojo/update")]);
  });

  it("does not approve published packages again on resume", async () => {
    const scenario = makeScenario({ published: ["@specdojo/update"] });
    await scenario.publish();
    expect(scenario.approvals()).toEqual([
      approveOf("specdojo"),
      approveOf("@specdojo/docs-site"),
      approveOf("@specdojo/docs-lint"),
    ]);

    scenario.runInteractive.mockClear();
    await scenario.publish();
    expect(scenario.runInteractive).not.toHaveBeenCalled();
  });

  it("skips a package approved elsewhere while waiting for the first group", async () => {
    const scenario = makeScenario();
    await scenario.publish({
      sleep: async () => {
        scenario.published.add("specdojo");
      },
    });
    expect(scenario.approvals()).toEqual([
      approveOf("@specdojo/update"),
      approveOf("@specdojo/docs-site"),
      approveOf("@specdojo/docs-lint"),
    ]);
  });

  it("approves the other packages first and retries while the automated review is running", async () => {
    const scenario = makeScenario({
      published: ["@specdojo/update"],
      reviewPending: { specdojo: 2 },
    });
    await scenario.publish({ approvalRetryPolls: 2 });
    expect(scenario.approvals()).toEqual([
      approveOf("specdojo"),
      approveOf("@specdojo/docs-site"),
      approveOf("@specdojo/docs-lint"),
      approveOf("specdojo"),
      approveOf("specdojo"),
    ]);
    const text = scenario.logs.join("\n");
    expect(text).toMatch(/自動の確認待ち: specdojo@0\.20\.0（.*手動の承認は不要/);
    expect(text).not.toContain("手動の承認が必要");
    expect(text).not.toContain("スクリプトから完了できませんでした");
  });

  it("retries @specdojo/update before approving the others", async () => {
    const scenario = makeScenario({ reviewPending: { "@specdojo/update": 1 } });
    await scenario.publish({ approvalRetryPolls: 1 });
    expect(scenario.events.slice(0, 4)).toEqual([
      approveOf("@specdojo/update"),
      approveOf("@specdojo/update"),
      "latest @specdojo/update",
      approveOf("specdojo"),
    ]);
  });

  it("does not retry a package approved elsewhere during the wait", async () => {
    const scenario = makeScenario({
      published: ["@specdojo/update", "@specdojo/docs-site", "@specdojo/docs-lint"],
      reviewPending: { specdojo: 1 },
    });
    await scenario.publish({
      approvalRetryPolls: 1,
      sleep: async () => {
        scenario.published.add("specdojo");
      },
    });
    expect(scenario.approvals()).toEqual([approveOf("specdojo")]);
  });

  it("waits for the retry interval between approvals", async () => {
    const scenario = makeScenario({
      published: ["@specdojo/update", "@specdojo/docs-site", "@specdojo/docs-lint"],
      reviewPending: { specdojo: 1 },
    });
    const sleptAtApproval: number[] = [];
    let slept = 0;
    await scenario.publish({
      pollIntervalMs: 10000,
      maxPollAttempts: 180,
      sleep: async (ms) => {
        if (scenario.approvals().length > sleptAtApproval.length) sleptAtApproval.push(slept);
        slept += ms;
      },
    });
    expect(sleptAtApproval).toEqual([0, 180000]);
  });

  it("asks for a manual approval after the retry limit", async () => {
    const scenario = makeScenario({
      published: ["@specdojo/update", "@specdojo/docs-site", "@specdojo/docs-lint"],
      reviewPending: { specdojo: 99 },
    });
    await expect(
      scenario.publish({ approvalRetryPolls: 1, maxApprovalRetries: 2 }),
    ).rejects.toThrow(/未反映: specdojo@0\.20\.0）.*再開/);
    expect(scenario.approvals()).toHaveLength(3);
    const text = scenario.logs.join("\n");
    expect(text).toMatch(/やり直しの上限（2 回）に達しました/);
    expect(scenario.logs.at(-1)).toContain("手動の承認が必要");
    expect(scenario.logs.at(-1)).toContain(`specdojo@0.20.0: ${approveOf("specdojo")}`);
  });

  it("checks the docs site and the guided URLs in both languages before the first approval", async () => {
    const scenario = makeScenario();
    await scenario.publish({
      checkUrl: async (url) => {
        scenario.events.push(`url ${url}`);
        return { ok: true, status: 200 };
      },
    });
    const urls = scenario.events.filter((event) => event.startsWith("url "));
    expect(urls.map((event) => event.slice(4))).toEqual(docsSiteCheckUrls());
    for (const locale of ["ja", "en"]) {
      expect(urls).toContain(
        `url https://docs.specdojo.org/${locale}/specdojo/guides/quick-start-guide.html`,
      );
    }
    expect(scenario.events.lastIndexOf(urls[urls.length - 1])).toBeLessThan(
      scenario.events.indexOf(approveOf("@specdojo/update")),
    );
    const steps = scenario.logs.filter((line) => /^\[[89]\/9\]/.test(line));
    expect(steps).toHaveLength(2);
    expect(steps[0]).toMatch(/^\[8\/9\] 文書サイト/);
    expect(steps[1]).toMatch(/^\[9\/9\] npm 公開の承認/);
  });

  const pagesCases: [string, { status?: string; conclusion?: string }, RegExp][] = [
    [
      "failed",
      { conclusion: "failure" },
      /成功しなかったため、npm の承認へ進まずに止めました（conclusion=failure）/,
    ],
    ["was cancelled", { conclusion: "cancelled" }, /conclusion=cancelled/],
    [
      "does not finish",
      { status: "in_progress", conclusion: "" },
      /待っても終わらないため、npm の承認へ進まずに止めました/,
    ],
  ];
  it.each(pagesCases)(
    "does not approve when the docs site deploy %s",
    async (_label, pages, reason) => {
      const scenario = makeScenario({ pages });
      await expect(scenario.publish()).rejects.toThrow(reason);
      expect(scenario.runInteractive).not.toHaveBeenCalled();
    },
  );

  it("does not approve when a guided URL stays closed and names the URL and the reason", async () => {
    const scenario = makeScenario();
    const closed = "https://docs.specdojo.org/en/specdojo/guides/quick-start-guide.html";
    const checked: string[] = [];
    await expect(
      scenario.publish({
        urlCheckAttempts: 3,
        checkUrl: async (url) => {
          checked.push(url);
          return url === closed ? { ok: false, status: 404 } : { ok: true, status: 200 };
        },
      }),
    ).rejects.toThrow(
      /URL が開けないため、npm の承認へ進まずに止めました:\n {2}- \S+\/en\/\S+quick-start-guide\.html（HTTP 404）/,
    );
    expect(scenario.runInteractive).not.toHaveBeenCalled();
    // 開けた URL は確かめ直さず、開けない URL だけを回数の上限まで確かめる。
    expect(checked.filter((url) => url === closed)).toHaveLength(3);
    expect(checked).toHaveLength(docsSiteCheckUrls().length + 2);
  });

  it("waits until a guided URL opens", async () => {
    const scenario = makeScenario();
    let left = 2;
    await scenario.publish({
      checkUrl: async () => (left-- > 0 ? { ok: false, error: "fetch failed" } : { ok: true }),
    });
    expect(scenario.approvals()).toHaveLength(4);
    expect(scenario.logs.join("\n")).toContain("案内の URL の公開待ち: 2 件");
  });

  it("only shows the approval order in --dry-run mode", async () => {
    const scenario = makeScenario({ loggedIn: false, tagsPushed: false });
    await scenario.publish({}, true);
    expect(scenario.runInteractive).not.toHaveBeenCalled();
    expect(scenario.pushes).toEqual([]);
    const text = scenario.logs.join("\n");
    expect(text).toContain(
      "承認の順番: @specdojo/update@0.2.0 → specdojo@0.20.0, @specdojo/docs-site@0.10.0, @specdojo/docs-lint@0.8.0",
    );
    expect(text).toContain("[dry-run] GET https://docs.specdojo.org/ja/");
    expect(text.indexOf("[dry-run] GET https://docs.specdojo.org/en/")).toBeGreaterThan(-1);
    expect(text.indexOf("[dry-run] GET https://docs.specdojo.org/en/")).toBeLessThan(
      text.indexOf("stage approve <stage-id>"),
    );
  });
});

describe("tools/release/publish.mjs phases and main checks", () => {
  const MERGE_COMMIT = "7777777";
  type Item = { name: string; status?: string; conclusion?: string };
  type Run = Item & { headBranch?: string; headSha?: string; jobs?: Item[] };

  const ciRun = (conclusion = "success"): Run => ({
    name: "ci",
    conclusion,
    jobs: [{ name: "test", conclusion }],
  });
  const CI_RUNNING: Run = {
    name: "ci",
    status: "in_progress",
    conclusion: "",
    jobs: [{ name: "test", status: "in_progress", conclusion: "" }],
  };

  interface PhaseInit {
    pr?: "none" | "open" | "merged";
    /** main の検査を読むたびに返す実行。最後の要素を繰り返す。"error" は読み取りの失敗。 */
    polls?: (Run[] | "error")[];
    tagsPushed?: boolean;
    /** 統合ブランチの先頭の commit の検査の結果。省略時は ci・Onboarding とも成功。 */
    develop?: Record<string, string | null>;
    /** PR の CI を読んだ時点の PR の先頭。省略時は develop の先頭。 */
    checkedHead?: string;
    /** 最初の 1 回のマージの時点の PR の先頭。省略時は develop の先頭。 */
    mergeHead?: string;
  }

  /** PR・タグの状態を保ち、同じ場面で繰り返し流せる。公開の対象は specdojo だけ。 */
  function makeScenario(init: PhaseInit = {}) {
    let pr = init.pr ?? "none";
    let tagsPushed = init.tagsPushed ?? false;
    let poll = 0;
    let mergeHead = init.mergeHead ?? DEVELOP_HEAD;
    const polls = init.polls ?? [[ciRun()]];
    let current: Run[] = [];
    const calls: string[] = [];
    const logs: string[] = [];
    const ok = (value: unknown): ExecCommandResult => ({
      status: 0,
      stdout: typeof value === "string" ? value : JSON.stringify(value),
      stderr: "",
    });
    const itemOf = (item: Item) => ({ status: "completed", conclusion: "success", ...item });
    const prOf = () => ({
      number: 70,
      url: "https://example/pull/70",
      state: pr === "merged" ? "MERGED" : "OPEN",
      title: "release: v0.21.0",
      mergeCommit: pr === "merged" ? { oid: MERGE_COMMIT } : null,
    });

    const execCommand = (command: string, args: string[]): ExecCommandResult => {
      const key = `${command} ${args.join(" ")}`;
      calls.push(key);
      if (key === "git rev-parse --abbrev-ref HEAD") return ok("develop\n");
      if (key.startsWith("git status") || key.startsWith("git fetch")) return ok("");
      const gate = developGate(command, args, "develop", init.develop);
      if (gate) return gate;
      if (key.startsWith("git ls-remote")) {
        const others = ["docs-site-v0.9.0", "docs-lint-v0.7.0", "update-v0.1.1"].map(
          (tag) => `1111111\trefs/tags/${tag}`,
        );
        const own = tagsPushed ? [`${MERGE_COMMIT}\trefs/tags/v0.21.0`] : [];
        return ok([...others, ...own].join("\n"));
      }
      if (key.startsWith("git rev-parse --verify")) return { status: 1, stdout: "", stderr: "" };
      if (key.startsWith("git tag")) return ok("");
      if (key.startsWith("git push")) {
        tagsPushed = true;
        return ok("");
      }
      if (key.startsWith("gh pr list")) return ok(pr === "none" ? [] : [prOf()]);
      if (key.startsWith("gh pr create")) {
        pr = "open";
        return ok("https://example/pull/70\n");
      }
      if (key.startsWith("gh pr merge")) {
        // GitHub と同じく、指定の commit が PR の先頭でなければ拒む。
        const head = mergeHead;
        mergeHead = DEVELOP_HEAD;
        if (args[args.indexOf("--match-head-commit") + 1] !== head) {
          return { status: 1, stdout: "", stderr: "Head branch was modified." };
        }
        pr = "merged";
        return ok("");
      }
      if (key.startsWith("gh pr view") && args.includes("headRefOid,statusCheckRollup")) {
        return ok({
          headRefOid: init.checkedHead ?? DEVELOP_HEAD,
          statusCheckRollup: rollupOf([{ name: "test", bucket: "pass" }]),
        });
      }
      if (key.startsWith("gh pr view")) return ok(prOf());
      if (key.startsWith("gh run list") && args.includes("--commit")) {
        const next = polls[Math.min(poll, polls.length - 1)];
        poll += 1;
        if (next === "error") return { status: 1, stdout: "", stderr: "HTTP 502" };
        current = next;
        return ok(
          current.map(({ name, jobs: _jobs, ...run }, index) => ({
            ...itemOf({ name, ...run }),
            workflowName: name,
            databaseId: index,
            headBranch: run.headBranch ?? "main",
            headSha: run.headSha ?? MERGE_COMMIT,
          })),
        );
      }
      if (key.startsWith("gh run view") && args.includes("jobs")) {
        return ok({ jobs: (current[Number(args[2])].jobs ?? []).map(itemOf) });
      }
      if (key.startsWith("gh run list")) {
        return ok([{ ...itemOf({ name: "" }), databaseId: 500, headBranch: "v0.21.0" }]);
      }
      if (key === "npm view specdojo dist-tags.latest") return ok(tagsPushed ? "0.21.0" : "0.20.0");
      if (command === "npm") return ok("https://slsa.dev/provenance/v1\n");
      throw new Error(`unexpected command: ${key}`);
    };

    const run = (phase: ReleasePhase | null, extra: { body?: string; dryRun?: boolean } = {}) =>
      runPublish(
        {
          version: "0.21.0",
          phase,
          body: extra.body ?? null,
          yes: true,
          dryRun: extra.dryRun ?? false,
          help: false,
        },
        {
          cwd: "/repo",
          execCommand,
          readFile: makeReadFile({ specdojo: "0.21.0" }),
          fileExists: () => true,
          isInteractive: () => false,
          sleep: async () => {},
          checkUrl: urlOpens,
          log: (msg) => logs.push(msg),
          warn: (msg) => logs.push(msg),
          pollIntervalMs: 0,
          maxPollAttempts: 5,
          checksGraceAttempts: 2,
        },
      );
    const called = (prefix: string) => calls.filter((call) => call.startsWith(prefix)).length;
    const steps = () =>
      logs.flatMap((line) => {
        const match = /^\[(\d)\/9\]/.exec(line);
        return match ? [Number(match[1])] : [];
      });
    return { calls, logs, run, called, steps };
  }

  it("stops after the main checks with --phase merge and shows the publish command", async () => {
    const scenario = makeScenario({ polls: [[], [CI_RUNNING], [ciRun()]] });
    const result = await scenario.run("merge", { body: "pr.md" });
    expect(result.mergeCommit).toBe(MERGE_COMMIT);
    expect(result.pagesRun).toBeNull();
    expect(scenario.steps()).toEqual([1, 2, 3, 4, 5]);
    expect(scenario.called("gh run list --commit")).toBe(3);
    expect(scenario.called("git tag") + scenario.called("git push")).toBe(0);
    expect(scenario.logs.at(-1)).toContain(
      "node tools/release/publish.mjs --version 0.21.0 --phase publish",
    );
  });

  it("publishes a merged version with --phase publish without --body", async () => {
    const scenario = makeScenario({ pr: "merged" });
    const result = await scenario.run("publish");
    expect(result.pagesRun?.databaseId).toBe(500);
    expect(scenario.steps()).toEqual([1, 5, 6, 7, 8, 9]);
    expect(scenario.calls).toContain(`git tag v0.21.0 ${MERGE_COMMIT}`);
    expect(scenario.calls).toContain("git push origin v0.21.0");
    expect(scenario.calls.findIndex((call) => call.includes("--commit"))).toBeLessThan(
      scenario.calls.findIndex((call) => call.startsWith("git tag")),
    );
  });

  const developCases: [string, Record<string, string | null>, RegExp][] = [
    [
      "ci failed",
      { ci: "failure" },
      /ci: 成功していません（conclusion=failure） https:\/\/example\/runs\/800/,
    ],
    ["Onboarding failed", { Onboarding: "failure" }, /Onboarding: 成功していません/],
    [
      "Onboarding was cancelled",
      { Onboarding: "cancelled" },
      /Onboarding: 成功していません（conclusion=cancelled）/,
    ],
    ["ci is still running", { ci: "running" }, /ci: 未完了（status=in_progress）/],
    ["Onboarding did not run", { Onboarding: null }, /Onboarding: 実行が見つかりません/],
  ];
  it.each(developCases)(
    "does not create or merge the PR when %s on the head of develop",
    async (_label, develop, reason) => {
      for (const pr of ["none", "open"] as const) {
        for (const phase of ["merge", null] as const) {
          const scenario = makeScenario({ pr, develop });
          const error = await scenario.run(phase, { body: "pr.md" }).catch((e: Error) => e);
          expect(error).toBeInstanceOf(Error);
          const message = (error as Error).message;
          expect(message).toMatch(reason);
          expect(message).toContain(
            `develop の先頭の commit（${DEVELOP_HEAD}）の検査が成功していない`,
          );
          expect(scenario.steps()).toEqual([1]);
          expect(scenario.called("gh pr create") + scenario.called("gh pr merge")).toBe(0);
          expect(scenario.called("git tag") + scenario.called("git push")).toBe(0);
        }
      }
    },
  );

  it("checks the head of develop before the PR and not again once it is merged", async () => {
    const scenario = makeScenario();
    await scenario.run("merge", { body: "pr.md" });
    const gateIndex = scenario.calls.findIndex((call) =>
      call.startsWith(`gh run list --branch develop --commit ${DEVELOP_HEAD}`),
    );
    expect(gateIndex).toBeGreaterThan(-1);
    expect(gateIndex).toBeLessThan(
      scenario.calls.findIndex((call) => call.startsWith("gh pr create")),
    );
    await scenario.run("publish");
    expect(scenario.called("gh run list --branch develop")).toBe(1);
  });

  it("does not merge when the PR head differs from the commit that passed the gate", async () => {
    const scenario = makeScenario({ pr: "open", checkedHead: "eeeeee2" });
    await expect(scenario.run("merge")).rejects.toThrow(
      /eeeeee2[\s\S]*dddddd1[\s\S]*マージせずに止めました/,
    );
    expect(scenario.called("gh pr merge")).toBe(0);
  });

  it("does not merge when the PR head advances after the checks, and rechecks on resume", async () => {
    const scenario = makeScenario({ pr: "open", mergeHead: "eeeeee2" });
    await expect(scenario.run(null)).rejects.toThrow(
      /マージできませんでした[\s\S]*Head branch was modified[\s\S]*同じコマンドを流してください/,
    );
    expect(scenario.steps()).toEqual([1, 2, 3, 4]);
    expect(scenario.called("git tag") + scenario.called("git push")).toBe(0);

    await scenario.run("merge");
    expect(scenario.called(`gh run list --branch develop --commit ${DEVELOP_HEAD}`)).toBe(2);
    expect(scenario.called(`gh pr merge 70 --merge --match-head-commit ${DEVELOP_HEAD}`)).toBe(2);
  });

  it("stops when the integration branch is not on the remote", async () => {
    const calls: string[] = [];
    const run = runPublish(
      { version: "0.21.0", phase: "merge", body: "pr.md", yes: true, dryRun: false, help: false },
      {
        cwd: "/repo",
        readFile: makeReadFile({ specdojo: "0.21.0" }),
        log: () => {},
        execCommand: (command, args) => {
          calls.push(`${command} ${args.join(" ")}`);
          if (command === "git" && args[0] === "rev-parse") {
            return { status: 0, stdout: "develop\n", stderr: "" };
          }
          return { status: 0, stdout: command === "gh" ? "[]" : "", stderr: "" };
        },
      },
    );
    await expect(run).rejects.toThrow(/origin に develop が見つかりません/);
    expect(calls.at(-1)).toBe("git ls-remote origin refs/heads/develop");
  });

  it.each(["none", "open"] as const)(
    "refuses --phase publish and shows the merge command when the PR is %s",
    async (pr) => {
      for (const dryRun of [false, true]) {
        const scenario = makeScenario({ pr });
        await expect(scenario.run("publish", { dryRun })).rejects.toThrow(
          /取り込まれていません[\s\S]*publish\.mjs --version 0\.21\.0 --phase merge --body/,
        );
        expect(scenario.called("gh pr create") + scenario.called("gh pr merge")).toBe(0);
        expect(scenario.called("git push")).toBe(0);
      }
    },
  );

  it.each([
    ["merge", { pr: "none" }],
    ["publish", { pr: "merged" }],
    [null, { pr: "none" }],
  ] as [ReleasePhase | null, PhaseInit][])(
    "does not tag when a main check failed or was cancelled (phase: %s)",
    async (phase, init) => {
      for (const conclusion of ["failure", "cancelled"]) {
        const scenario = makeScenario({ ...init, polls: [[CI_RUNNING], [ciRun(conclusion)]] });
        await expect(scenario.run(phase, { body: "pr.md" })).rejects.toThrow(
          /main の検査が失敗または取り消し[\s\S]*ci \/ test/,
        );
        expect(scenario.called("git tag") + scenario.called("git push")).toBe(0);
      }
    },
  );

  const CODEQL_FAILED: Run = {
    name: "CodeQL",
    conclusion: "failure",
    jobs: [{ name: "analyze", conclusion: "failure" }],
  };

  it("ignores the same non-blocking checks as the PR", async () => {
    const scenario = makeScenario({ pr: "merged", polls: [[ciRun(), CODEQL_FAILED]] });
    await scenario.run("merge");
    expect(scenario.logs.join("\n")).toContain("[non-blocking] CodeQL: analyze (failed)");
  });

  it.each([
    ["there are none", []],
    ["only non-blocking ones exist", [CODEQL_FAILED]],
    ["they belong to a tag or another branch", [{ ...ciRun(), headBranch: "develop" }]],
    ["they belong to another commit", [{ ...ciRun(), headSha: "6666666" }]],
  ] as [string, Run[]][])("does not treat main checks as passed when %s", async (_label, runs) => {
    const scenario = makeScenario({ pr: "merged", polls: [runs] });
    await expect(scenario.run("publish")).rejects.toThrow(/main の検査が見つからない/);
    expect(scenario.called("git tag") + scenario.called("git push")).toBe(0);
  });

  it("retries a temporary read error and stops when it continues", async () => {
    await makeScenario({ pr: "merged", polls: ["error", [ciRun()]] }).run("merge");
    await expect(makeScenario({ pr: "merged", polls: ["error"] }).run("publish")).rejects.toThrow(
      /取得に失敗しました: HTTP 502/,
    );
  });

  it("times out while the main checks keep running", async () => {
    const scenario = makeScenario({ pr: "merged", polls: [[CI_RUNNING]] });
    await expect(scenario.run("publish")).rejects.toThrow(/main の検査の待機がタイムアウト/);
    expect(scenario.called("git push")).toBe(0);
  });

  it("resumes each phase from where it stopped", async () => {
    const scenario = makeScenario({ polls: [[ciRun("failure")], [ciRun()]] });
    await expect(scenario.run("merge", { body: "pr.md" })).rejects.toThrow(/失敗または取り消し/);
    await scenario.run("merge", { body: "pr.md" });
    expect(scenario.called("gh pr create")).toBe(1);
    expect(scenario.called("gh pr merge")).toBe(1);

    await scenario.run("publish");
    const checksRead = scenario.calls.filter((call) => call.includes("--commit")).length;
    await scenario.run("publish");
    expect(scenario.called("git push")).toBe(1);
    // タグを打った後の再開では、main の検査を読み直さない。
    expect(scenario.calls.filter((call) => call.includes("--commit"))).toHaveLength(checksRead);
  });

  it("runs through all steps without --phase", async () => {
    const scenario = makeScenario();
    await scenario.run(null, { body: "pr.md" });
    expect(scenario.steps()).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(scenario.called("git push")).toBe(1);
  });

  it("shows only the selected steps in --dry-run mode", async () => {
    const merge = makeScenario();
    await merge.run("merge", { dryRun: true });
    expect(merge.steps()).toEqual([1, 2, 3, 4, 5]);
    expect(merge.logs.join("\n")).toContain("[dry-run] gh run list --commit");

    const publish = makeScenario({ pr: "merged" });
    await publish.run("publish", { dryRun: true });
    expect(publish.steps()).toEqual([1, 5, 6, 7, 8, 9]);
    for (const scenario of [merge, publish]) {
      expect(scenario.called("gh pr create") + scenario.called("gh pr merge")).toBe(0);
      expect(scenario.called("git tag") + scenario.called("git push")).toBe(0);
    }
  });
});

describe("evaluateDevelopGate", () => {
  const criteria = { branch: "develop", sha: DEVELOP_HEAD };
  const runOf = (workflowName: string, conclusion: string, extra: object = {}) => ({
    databaseId: 1,
    workflowName,
    status: "completed",
    conclusion,
    headBranch: "develop",
    headSha: DEVELOP_HEAD,
    ...extra,
  });

  it("requires ci and Onboarding", () => {
    expect(DEVELOP_REQUIRED_WORKFLOWS).toEqual(["ci", "Onboarding"]);
    expect(
      evaluateDevelopGate([runOf("ci", "success"), runOf("Onboarding", "success")], criteria),
    ).toEqual({ passed: true, problems: [] });
  });

  it.each(["failure", "cancelled", "skipped", "neutral", "timed_out", ""])(
    "does not treat the conclusion %j as a success",
    (conclusion) => {
      const gate = evaluateDevelopGate(
        [runOf("ci", "success"), runOf("Onboarding", conclusion)],
        criteria,
      );
      expect(gate.passed).toBe(false);
      expect(gate.problems.map((p) => [p.workflow, p.state])).toEqual([["Onboarding", "failed"]]);
    },
  );

  it("ignores runs of another commit or branch and of other workflows", () => {
    const gate = evaluateDevelopGate(
      [
        runOf("ci", "success", { headSha: "0000000" }),
        runOf("Onboarding", "success", { headBranch: "main" }),
        runOf("CodeQL", "success"),
      ],
      criteria,
    );
    expect(gate.problems.map((p) => [p.workflow, p.state])).toEqual([
      ["ci", "missing"],
      ["Onboarding", "missing"],
    ]);
  });

  it("judges the newest run of each workflow", () => {
    const older = { databaseId: 1, createdAt: "2026-12-25T10:00:00Z" };
    const newer = { databaseId: 2, createdAt: "2026-12-25T11:00:00Z" };
    const rerunPassed = [
      runOf("ci", "success"),
      runOf("Onboarding", "failure", older),
      runOf("Onboarding", "success", newer),
    ];
    expect(evaluateDevelopGate(rerunPassed, criteria).passed).toBe(true);
    const rerunRunning = [
      runOf("ci", "success"),
      runOf("Onboarding", "success", older),
      runOf("Onboarding", "", { ...newer, status: "in_progress" }),
    ];
    expect(evaluateDevelopGate(rerunRunning, criteria).problems.map((p) => p.state)).toEqual([
      "pending",
    ]);
  });
});

describe("docsSiteCheckUrls", () => {
  const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

  function sourceFiles(dir: string): string[] {
    return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) return sourceFiles(full);
      return entry.name.endsWith(".ts") ? [full] : [];
    });
  }

  it("covers every page that the CLI guides to, in Japanese and English", () => {
    const guided = new Set<string>();
    const englishOnly = new Set<string>();
    for (const file of sourceFiles(path.join(repoRoot, "src"))) {
      const text = readFileSync(file, "utf8");
      for (const match of text.matchAll(/docsSiteUrl\(\s*"([^"]+)"/g)) guided.add(match[1]);
      for (const match of text.matchAll(
        /"https:\/\/docs\.specdojo\.org\/en\/specdojo\/([^"]+)\.html"/g,
      )) {
        englishOnly.add(match[1]);
      }
    }
    expect([...guided].sort()).toEqual([...DOCS_SITE_GUIDED_DOCUMENTS]);
    expect([...englishOnly].sort()).toEqual([...DOCS_SITE_ENGLISH_ONLY_DOCUMENTS]);

    const urls = docsSiteCheckUrls();
    expect(urls).toHaveLength(DOCS_SITE_GUIDED_DOCUMENTS.length * 2 + 1);
    for (const document of DOCS_SITE_GUIDED_DOCUMENTS) {
      for (const locale of ["ja", "en"]) {
        expect(urls).toContain(`https://docs.specdojo.org/${locale}/specdojo/${document}.html`);
      }
    }
  });
});

describe("checksFromWorkflowRuns", () => {
  const run = (status: string, conclusion: string, jobs: [string, string, string][]) => ({
    workflowName: "ci",
    status,
    conclusion,
    jobs: jobs.map(([name, jobStatus, jobConclusion]) => ({
      name,
      status: jobStatus,
      conclusion: jobConclusion,
    })),
  });
  const statusOf = (...runs: ReturnType<typeof run>[]) =>
    evaluatePrChecks(checksFromWorkflowRuns(runs)).status;

  it("keeps waiting until jobs that are not registered yet have finished", () => {
    expect(statusOf(run("queued", "", []))).toBe("pending");
    expect(statusOf(run("in_progress", "", [["a", "completed", "success"]]))).toBe("pending");
  });

  it("reports failures that do not appear in the jobs", () => {
    expect(statusOf(run("completed", "startup_failure", []))).toBe("failed");
    expect(statusOf(run("completed", "cancelled", [["a", "completed", "success"]]))).toBe("failed");
  });

  it("does not block on a run that failed only in a report-only job", () => {
    const jobs: [string, string, string][] = [
      ["a", "completed", "success"],
      ["Audit all dependencies (report only)", "completed", "failure"],
    ];
    expect(statusOf(run("completed", "failure", jobs))).toBe("passed");
  });
});

describe("checksFromStatusRollup", () => {
  it("maps check runs and status contexts to buckets that evaluatePrChecks reads", () => {
    const checks = checksFromStatusRollup([
      {
        __typename: "CheckRun",
        name: "audit",
        workflowName: "Security audit",
        status: "COMPLETED",
        conclusion: "SUCCESS",
        detailsUrl: "u1",
      },
      {
        __typename: "CheckRun",
        name: "layout",
        workflowName: "Check execution record layout",
        status: "IN_PROGRESS",
        conclusion: "",
        detailsUrl: "u2",
      },
      {
        __typename: "CheckRun",
        name: "docs",
        workflowName: "Docs",
        status: "COMPLETED",
        conclusion: "SKIPPED",
        detailsUrl: "u3",
      },
      {
        __typename: "CheckRun",
        name: "test",
        workflowName: "CI",
        status: "COMPLETED",
        conclusion: "TIMED_OUT",
        detailsUrl: "u4",
      },
      { __typename: "StatusContext", context: "CodeQL", state: "FAILURE", targetUrl: "u5" },
      { __typename: "StatusContext", context: "ci/legacy", state: "PENDING", targetUrl: "u6" },
    ]);

    expect(checks.map((check) => [check.name, check.bucket])).toEqual([
      ["audit", "pass"],
      ["layout", "pending"],
      ["docs", "skipping"],
      ["test", "fail"],
      ["CodeQL", "fail"],
      ["ci/legacy", "pending"],
    ]);
    const evaluation = evaluatePrChecks(checks);
    expect(evaluation.status).toBe("pending");
    expect(evaluation.nonBlocking.map((check) => check.name)).toEqual(["CodeQL"]);
  });

  it("returns an empty list for a missing rollup", () => {
    expect(checksFromStatusRollup(undefined)).toEqual([]);
  });
});
