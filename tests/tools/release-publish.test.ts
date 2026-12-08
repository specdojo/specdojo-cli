import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import {
  classifyWorktreeChanges,
  checksFromStatusRollup,
  evaluatePrChecks,
  extractStageId,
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

function makeReadFile(versions: {
  specdojo?: string;
  docsSite?: string;
  docsLint?: string;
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
      body: "pr.md",
      developBranch: null,
      yes: true,
      dryRun: true,
      help: false,
    });

    expect(parseArgs(["--version=v0.14.0-rc.1", "--body=tmp/pr.md"])).toEqual({
      version: "0.14.0-rc.1",
      body: "tmp/pr.md",
      developBranch: null,
      yes: false,
      dryRun: false,
      help: false,
    });

    expect(parseArgs(["--help"])).toEqual({
      version: null,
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
    ]);

    const preMerge = resolveReleasePackages({
      packageVersions: {
        specdojo: "0.14.0",
        "@specdojo/docs-site": "0.9.0",
        "@specdojo/docs-lint": "0.7.0",
      },
      remoteTags,
      mergeCommit: null,
      targetVersion: "0.14.0",
    });

    expect(
      preMerge.map((p) => ({ name: p.name, include: p.include, tagState: p.tagState })),
    ).toEqual([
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
      },
      remoteTags: resumedTags,
      mergeCommit: "bbbbbbb",
      targetVersion: "0.14.0",
    });

    expect(
      resumed.map((p) => ({ name: p.name, include: p.include, tagState: p.tagState })),
    ).toEqual([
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
  it("runs all 8 steps end-to-end with mocked external commands", async () => {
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
          ].join("\n"),
          stderr: "",
        };
      }
      if (command === "gh" && args[0] === "pr" && args[1] === "list") {
        return { status: 0, stdout: "[]", stderr: "" };
      }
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
        args.includes("statusCheckRollup")
      ) {
        prChecksPoll += 1;
        if (prChecksPoll === 1) {
          return {
            status: 8,
            stdout: JSON.stringify({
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
            statusCheckRollup: rollupOf([
              { name: "audit", workflow: "Security audit", bucket: "pass" },
              { name: "Analyze (javascript-typescript)", workflow: "CodeQL", bucket: "fail" },
            ]),
          }),
          stderr: "",
        };
      }
      if (key === "gh pr merge 51 --merge") {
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
        return { status: 0, stdout: npmSpecdojoPoll >= 2 ? "0.14.0\n" : "0.13.0\n", stderr: "" };
      }
      if (key === "npm view @specdojo/docs-lint dist-tags.latest") {
        npmDocsLintPoll += 1;
        return { status: 0, stdout: npmDocsLintPoll >= 2 ? "0.7.0\n" : "0.6.0\n", stderr: "" };
      }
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
        sleep: async () => {},
        log: (msg) => logs.push(msg),
        warn: (msg) => logs.push(msg),
        pollIntervalMs: 0,
        maxPollAttempts: 5,
      },
    );

    expect(result.prNumber).toBe(51);
    expect(result.mergeCommit).toBe("9999999");
    expect(result.targetPackages.map((p) => p.tag)).toEqual(["v0.14.0", "docs-lint-v0.7.0"]);
    expect(result.skippedPackages.map((p) => p.name)).toEqual(["@specdojo/docs-site"]);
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
          stdout: "1111111\trefs/tags/docs-site-v0.9.0\n1111111\trefs/tags/docs-lint-v0.6.0\n",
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
    expect(logs.some((l) => l.includes("[dry-run] gh pr create"))).toBe(true);
    expect(logs.some((l) => l.includes("[dry-run] gh pr merge"))).toBe(true);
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
              args.includes("statusCheckRollup")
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
