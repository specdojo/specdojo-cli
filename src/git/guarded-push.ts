import { spawnSync } from "node:child_process";
import { resolve } from "node:path";
import { AGENT_ROLE_ENV } from "../shared/agent-role.js";
import { CrossProcessMutex } from "../shared/cross-process-lock.js";
import { gitEnvironment } from "../shared/git-environment.js";
import { registerLifecyclePoolPath } from "../register/lifecycle-lock.js";
import { resolveProjectIntegrationBranch } from "../register/cross-project.js";
import { getProjectRepos, loadConfig, requireRepoRoot } from "../shared/specdojo-config.js";
import { hasRefspecSyntax, isReservedPreviewBranch } from "../shared/preview-branch.js";
import { pendingSyncIntakeWarnings } from "../shared/register-merge.js";
import { gitExecutionPath, runGitChild } from "./git.js";
import { checkWaitTiming, waitForGithubChecks, type CheckWaitOptions } from "./github-checks.js";

export type GuardedPushOptions = CheckWaitOptions & {
  project: string;
  /** Declared product repository (`projects.<id>.repos[].name`); omitted means the project repository. */
  repo?: string;
  branch?: string;
  /**
   * Source branch of a preview push (PJR-J0WP). Only the repository's integration branch is
   * accepted; omitted means the integration branch. Ordinary pushes refuse it.
   */
  from?: string;
  remote?: string;
  expect?: string;
  dryRun?: boolean;
  waitChecks?: boolean;
  cwd?: string;
};

/** Options of the read-only range display; there is no option that turns it into a push. */
export type PushRangeOptions = Omit<
  GuardedPushOptions,
  "dryRun" | "waitChecks" | keyof CheckWaitOptions
>;

export type WaitChecksOptions = Pick<GuardedPushOptions, "project" | "repo" | "remote" | "cwd"> &
  CheckWaitOptions & { commit: string };

/** What the shared checks settled: the commit, the destination ref and the resolved push URL. */
type CheckedPush = { root: string; endpoint: string; ref: string; tip: string };

/** The two integration branch names the branching standard allows (PJR-DK3Q, PJR-WW5X). */
function integrationBranchShapes(project: string): string[] {
  return ["develop", `project/${project}/develop`];
}

function hasTopic(branch: string, prefix: string): boolean {
  return branch.startsWith(prefix) && branch.length > prefix.length;
}

/**
 * `feature/<topic>` of a product repository (PJR-H3WP): one non-empty segment, so that
 * `feature/<other-project>/<topic>` stays out of scope, and not the project ID itself, which the
 * branching standard forbids as a terminal branch beside `feature/<project-id>/<topic>`.
 */
function isProductFeatureTopic(project: string, branch: string): boolean {
  const topic = branch.slice("feature/".length);
  return hasTopic(branch, "feature/") && !topic.includes("/") && topic !== project;
}

/**
 * Branches pushed under their own name: integration, project feature, and for a product
 * repository feature, release (cut from `develop` to prepare a release, PJR-VKDS) and hotfix.
 */
function isOrdinaryBranch(project: string, branch: string, isProductRepo: boolean): boolean {
  return (
    integrationBranchShapes(project).includes(branch) ||
    hasTopic(branch, `feature/${project}/`) ||
    (isProductRepo && isProductFeatureTopic(project, branch)) ||
    (isProductRepo && hasTopic(branch, "release/")) ||
    (isProductRepo && hasTopic(branch, "hotfix/"))
  );
}

function assertNoRefspecSyntax(branch: string): void {
  // Reject refspecs and option-like input before invoking Git. Git checks the remaining syntax.
  if (hasRefspecSyntax(branch)) throw new Error(`Invalid branch: ${branch}`);
}

/**
 * Shape check that runs before Git and the config: the integration branch (`develop` or
 * `project/<project-id>/develop`), `feature/<project-id>/<topic>`, and for a product repository
 * `feature/<topic>`, `release/<topic>` and `hotfix/<topic>`. `main`, `exec/*`, `release/*` of the
 * project repository and other projects' `feature/<project-id>/<topic>` branches never match. A
 * product repository may also name a
 * candidate preview branch outside the reserved families; it is checked against
 * `repos[].preview_branch` once the config is read (PJR-J0WP).
 */
function assertBranchShape(project: string, branch: string, isProductRepo: boolean): void {
  if (
    !isOrdinaryBranch(project, branch, isProductRepo) &&
    !(isProductRepo && branch.length > 0 && !isReservedPreviewBranch(branch))
  ) {
    throw new Error(`Branch outside guarded-push scope: ${branch}`);
  }
  assertNoRefspecSyntax(branch);
}

type PushTarget = {
  root: string;
  label: string;
  integrationBranch: string;
  previewBranch?: string;
};

/**
 * Resolve the repository to push and its integration branch from the project's config. The
 * project repository uses `projects.<id>.integration_branch` (default `project/<id>/develop`);
 * a product repository uses `repos[].integration_branch` (default `develop`).
 */
function resolvePushTarget(projectRoot: string, options: GuardedPushOptions): PushTarget {
  const { config, configPath } = loadConfig(projectRoot);
  const project = config?.projects[options.project];
  if (!project) throw new Error(`Unknown project in ${configPath}: ${options.project}`);
  if (options.repo === undefined) {
    return {
      root: projectRoot,
      label: "project repository",
      integrationBranch: resolveProjectIntegrationBranch(options.project, project),
    };
  }
  const repo = getProjectRepos(project).find((candidate) => candidate.name === options.repo);
  if (!repo) {
    throw new Error(
      `guarded-push --repo must name a repository declared in projects.${options.project}.repos: ${options.repo}`,
    );
  }
  return {
    root: git(requireRepoRoot(projectRoot, repo), ["rev-parse", "--show-toplevel"]),
    label: `repository ${repo.name}`,
    integrationBranch: repo.integration_branch?.trim() || "develop",
    ...(repo.preview_branch ? { previewBranch: repo.preview_branch } : {}),
  };
}

/**
 * Check the branch against the resolved config. Returns the local source branch: the branch
 * itself for an ordinary push, or the integration branch for a push to the declared preview
 * branch (PJR-J0WP).
 */
function assertBranchInScope(
  project: string,
  branch: string,
  target: PushTarget,
  isProductRepo: boolean,
  from: string | undefined,
): string {
  assertBranchShape(project, branch, isProductRepo);
  if (!integrationBranchShapes(project).includes(target.integrationBranch)) {
    throw new Error(
      `guarded-push only pushes an integration branch named develop or project/${project}/develop; ` +
        `the ${target.label} declares ${target.integrationBranch}`,
    );
  }
  if (isOrdinaryBranch(project, branch, isProductRepo)) {
    if (integrationBranchShapes(project).includes(branch) && branch !== target.integrationBranch) {
      throw new Error(
        `Branch outside guarded-push scope: ${branch} (the ${target.label} integrates into ${target.integrationBranch})`,
      );
    }
    if (from !== undefined) {
      throw new Error(
        "guarded-push --from applies only to a push to the declared preview branch (repos[].preview_branch)",
      );
    }
    return branch;
  }
  if (target.previewBranch === undefined || branch !== target.previewBranch) {
    throw new Error(
      `Branch outside guarded-push scope: ${branch} (not the preview_branch declared for the ${target.label})`,
    );
  }
  const source = from ?? target.integrationBranch;
  if (source !== target.integrationBranch) {
    throw new Error(
      `guarded-push sends only the integration branch ${target.integrationBranch} to the preview branch ${branch}; ` +
        `refusing --from ${source}`,
    );
  }
  return source;
}

function git(cwd: string, args: string[], input?: string): string {
  const result = spawnSync("git", ["--no-replace-objects", ...args], {
    cwd,
    env: gitEnvironment(),
    encoding: "utf8",
    input,
    stdio: [input === undefined ? "ignore" : "pipe", "pipe", "pipe"],
  });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    // Remote URLs can contain credentials; do not echo Git's stderr or the arguments.
    throw new Error(`guarded-push: git ${args[0]} failed (exit ${result.status})`);
  }
  return result.stdout.trim();
}

function pushEndpoint(root: string, remote: string): string {
  const urls = git(root, ["remote", "get-url", "--push", "--all", remote]).split(/\r?\n/u);
  if (urls.length !== 1 || !urls[0]) {
    throw new Error("guarded-push requires exactly one push URL for the named remote");
  }
  const url = urls[0];
  // A local path must not be interpreted as another configured remote name by `push`.
  return /^[a-z][a-z0-9+.-]*:\/\//iu.test(url) || /^[^/]+:/u.test(url) ? url : resolve(root, url);
}

const COMMIT_ID = /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/u;
const SHOWN_BASE_BRANCHES = 5;

function fetchObjects(root: string, endpoint: string, commits: string[]): void {
  // Fetch objects only, never remote-tracking refs or FETCH_HEAD. This also handles stale
  // tracking refs and a push URL different from the fetch URL, including during dry-run.
  git(root, [
    "fetch",
    "--no-tags",
    "--no-recurse-submodules",
    "--no-write-fetch-head",
    "--no-auto-maintenance",
    "--",
    endpoint,
    ...commits,
  ]);
}

type RemoteHead = { name: string; commit: string };

function remoteHeads(root: string, endpoint: string): RemoteHead[] {
  const advertisement = git(root, ["ls-remote", "--refs", "--heads", "--", endpoint]);
  if (!advertisement) return [];
  return advertisement
    .split(/\r?\n/u)
    .map((line) => {
      const [commit, ref, ...rest] = line.split("\t");
      if (
        rest.length > 0 ||
        !commit ||
        !COMMIT_ID.test(commit) ||
        !ref?.startsWith("refs/heads/") ||
        ref.length === "refs/heads/".length
      ) {
        throw new Error("Unexpected remote branch advertisement");
      }
      return { name: ref.slice("refs/heads/".length), commit };
    })
    .sort((left, right) => (left.name < right.name ? -1 : left.name > right.name ? 1 : 0));
}

function missingCommits(root: string, commits: string[]): string[] {
  const output = git(
    root,
    ["cat-file", "--batch-check=%(objectname) %(objecttype)"],
    `${commits.join("\n")}\n`,
  );
  const present = new Set(
    output
      .split(/\r?\n/u)
      .filter((line) => line.endsWith(" commit"))
      .map((line) => line.slice(0, line.indexOf(" "))),
  );
  return commits.filter((commit) => !present.has(commit));
}

/**
 * For a branch the remote does not have yet, count only commits that no remote branch
 * contains, and name the remote branches used as the base.
 */
function newBranchRange(
  root: string,
  endpoint: string,
  remote: string,
  tip: string,
): { range: string; count: string } {
  const heads = remoteHeads(root, endpoint);
  if (heads.length === 0) {
    return {
      range: `(new branch) ${tip}; ${remote} has no branches, so the full history is counted`,
      count: git(root, ["rev-list", "--count", tip, "--"]),
    };
  }
  const bases = [...new Set(heads.map((head) => head.commit))];
  const missing = missingCommits(root, bases);
  if (missing.length > 0) fetchObjects(root, endpoint, missing);
  const count = git(root, ["rev-list", "--count", tip, "--not", ...bases, "--"]);
  const names = heads.slice(0, SHOWN_BASE_BRANCHES).map((head) => head.name);
  const more = heads.length - names.length;
  const listed = `${names.join(", ")}${more > 0 ? `, +${more} more` : ""}`;
  const noun = heads.length === 1 ? "branch" : "branches";
  return {
    range: `(new branch) ${tip}, excluding commits on ${heads.length} ${remote} ${noun} (${listed})`,
    count,
  };
}

/**
 * Check the branch scope, the expected tip and the fast-forward, print the range, then run `next`
 * under the same lifecycle lock. `push-range`, `guarded-push --dry-run` and `guarded-push` all go
 * through here, so that the range a person approves is the range that is pushed (PJR-VDET).
 */
async function withCheckedRange<T>(
  options: PushRangeOptions,
  next: (checked: CheckedPush) => Promise<T>,
): Promise<T> {
  // Check before even resolving cwd/config/locks, and before the first Git process.
  if (Object.hasOwn(process.env, AGENT_ROLE_ENV)) {
    throw new Error("guarded-push is forbidden during executor/reporter execution");
  }
  if (!/^[a-z0-9][a-z0-9-]*$/u.test(options.project)) {
    throw new Error("guarded-push requires an explicit project ID");
  }
  const remote = options.remote ?? "origin";
  if (!/^[a-zA-Z0-9][a-zA-Z0-9._/-]*$/u.test(remote)) {
    throw new Error("guarded-push requires a named remote, not a URL or Git options");
  }
  if (options.repo !== undefined && !/^[a-zA-Z0-9][a-zA-Z0-9._-]*$/u.test(options.repo)) {
    throw new Error("guarded-push --repo requires a declared repository name");
  }
  const isProductRepo = options.repo !== undefined;
  if (options.branch !== undefined)
    assertBranchShape(options.project, options.branch, isProductRepo);
  if (options.from !== undefined) {
    if (!isProductRepo) {
      throw new Error("guarded-push --from requires --repo and a declared preview branch");
    }
    if (options.from.length === 0 || options.from.startsWith("-")) {
      throw new Error(`Invalid branch: ${options.from}`);
    }
    assertNoRefspecSyntax(options.from);
  }
  if (options.expect !== undefined && !COMMIT_ID.test(options.expect)) {
    throw new Error(
      "guarded-push --expect requires a full lowercase commit SHA (40 or 64 hex digits)",
    );
  }
  const projectRoot = git(options.cwd ?? process.cwd(), ["rev-parse", "--show-toplevel"]);
  // The lifecycle lock always belongs to the project repository, also when pushing a product one.
  const executionPath = gitExecutionPath(projectRoot, options.project);
  const target = resolvePushTarget(projectRoot, options);
  const root = target.root;
  const mutex = new CrossProcessMutex(
    registerLifecyclePoolPath(executionPath),
    { actor: "specdojo-guarded-push", label: "guarded push" },
    {
      onWait: () =>
        process.stderr.write("Waiting for the exec-lifecycle lock held by another operation\n"),
    },
  );
  return mutex.runExclusive(async () => {
    const branch = options.branch ?? git(root, ["symbolic-ref", "--quiet", "--short", "HEAD"]);
    const source = assertBranchInScope(
      options.project,
      branch,
      target,
      isProductRepo,
      options.from,
    );
    const isPreview = source !== branch;
    const ref = `refs/heads/${branch}`;
    const sourceRef = `refs/heads/${source}`;
    git(root, ["check-ref-format", ref]);
    git(root, ["check-ref-format", sourceRef]);
    const tip = git(root, ["rev-parse", "--verify", `${sourceRef}^{commit}`]);
    if (options.expect !== undefined && options.expect !== tip) {
      const count =
        missingCommits(root, [options.expect]).length === 0
          ? git(root, ["rev-list", "--count", `${options.expect}...${tip}`, "--"])
          : "unavailable (expected commit is not present locally)";
      throw new Error(
        `guarded-push tip mismatch\nExpected: ${options.expect}\nActual: ${tip}\nCommits between (symmetric difference): ${count}`,
      );
    }
    const endpoint = pushEndpoint(root, remote);
    const advertisement = git(root, ["ls-remote", "--refs", "--heads", "--", endpoint, ref]);
    const entries = advertisement ? advertisement.split(/\r?\n/u) : [];
    if (entries.length > 1 || (entries.length === 1 && entries[0].split("\t")[1] !== ref)) {
      throw new Error("Unexpected remote branch advertisement");
    }
    const base = entries[0]?.split("\t")[0];
    if (base) {
      if (!COMMIT_ID.test(base)) {
        throw new Error("Invalid remote commit ID");
      }
      fetchObjects(root, endpoint, [base]);
      const check = spawnSync(
        "git",
        ["--no-replace-objects", "merge-base", "--is-ancestor", base, tip],
        {
          cwd: root,
          env: gitEnvironment(),
          stdio: "ignore",
        },
      );
      if (check.error) throw check.error;
      if (check.status !== 0) {
        throw new Error(
          isPreview
            ? `guarded-push refuses a non-fast-forward push: ${remote} ${branch} is not an ancestor of ${source}`
            : "guarded-push refuses a non-fast-forward push",
        );
      }
    }
    const { range, count } = base
      ? {
          range: `${base}..${tip}`,
          count: git(root, ["rev-list", "--count", `${base}..${tip}`, "--"]),
        }
      : newBranchRange(root, endpoint, remote, tip);
    process.stdout.write(
      `${isProductRepo ? `Repository: ${options.repo}\n` : ""}${isPreview ? `Source: ${source} ${tip}\n` : ""}Branch: ${branch}\nRemote: ${remote}\nRange: ${range}\nCommits: ${count}\n`,
    );
    // PJR-CRMQ: the integration branch is sent without bookkeeping the sync branches already
    // hold; tell it so that the intake is not forgotten. It never stops the push.
    if (!isProductRepo) {
      try {
        const pending = pendingSyncIntakeWarnings(options.project, {
          repoRoot: root,
          commit: tip,
          branch,
        });
        for (const warning of pending) process.stderr.write(`Warning: ${warning}\n`);
      } catch {
        // The sync branches cannot be read here: nothing to tell.
      }
    }
    return next({ root, endpoint, ref, tip });
  });
}

/**
 * `push-range` and `guarded-push --dry-run`: show the range without pushing. It never reaches
 * `git push`, whatever options are given; keep the push itself in `runGuardedPush` only.
 */
export async function runPushRange(options: PushRangeOptions): Promise<number> {
  return withCheckedRange(options, async ({ tip }) => {
    process.stdout.write(`Tip: ${tip}\nDry run: nothing pushed\n`);
    return 0;
  });
}

export async function runGuardedPush(options: GuardedPushOptions): Promise<number> {
  if (options.waitChecks && options.dryRun) {
    throw new Error(
      "--wait-checks cannot be combined with --dry-run; use wait-checks after a push",
    );
  }
  if (options.waitChecks) {
    checkWaitTiming(options);
  } else {
    const unused = [
      options.checksTimeout !== undefined ? "--checks-timeout" : undefined,
      options.checksStartTimeout !== undefined ? "--checks-start-timeout" : undefined,
      options.checksInterval !== undefined ? "--checks-interval" : undefined,
    ].filter((name) => name !== undefined);
    if (unused.length > 0) throw new Error(`${unused.join(", ")} requires --wait-checks`);
  }
  if (options.dryRun) return runPushRange(options);
  // Pin the checked commit and destination. Using the resolved URL avoids remote.*.push /
  // mirror / receivepack; explicit flags suppress configured tag/submodule side pushes.
  // Ordinary Git/server fast-forward checks reject concurrent incompatible remote updates.
  const { code, pushed } = await withCheckedRange(options, async (checked) => {
    const { root, endpoint, ref, tip } = checked;
    const status = await runGitChild(
      [
        "--no-replace-objects",
        "push",
        "--no-force",
        "--no-follow-tags",
        "--recurse-submodules=no",
        "--",
        endpoint,
        `${tip}:${ref}`,
      ],
      root,
      true,
    );
    return { code: status, pushed: status === 0 ? checked : undefined };
  });
  // The lifecycle mutex has been released before starting any GitHub request or sleep.
  if (code !== 0 || !pushed || !options.waitChecks) return code;
  process.stdout.write(`Push succeeded: ${pushed.tip}\n`);
  return waitForGithubChecks({ ...pushed, commit: pushed.tip }, options);
}

/** Resume monitoring without fetching, pushing or acquiring a lifecycle lock. */
export async function runWaitChecks(options: WaitChecksOptions): Promise<number> {
  if (Object.hasOwn(process.env, AGENT_ROLE_ENV)) {
    throw new Error("wait-checks is forbidden during executor/reporter execution");
  }
  if (!COMMIT_ID.test(options.commit))
    throw new Error("wait-checks --commit requires a full lowercase commit SHA");
  if (!/^[a-z0-9][a-z0-9-]*$/u.test(options.project))
    throw new Error("wait-checks requires an explicit project ID");
  const remote = options.remote ?? "origin";
  if (!/^[a-zA-Z0-9][a-zA-Z0-9._/-]*$/u.test(remote))
    throw new Error("wait-checks requires a named remote");
  checkWaitTiming(options);
  const projectRoot = git(options.cwd ?? process.cwd(), ["rev-parse", "--show-toplevel"]);
  const target = resolvePushTarget(projectRoot, options);
  return waitForGithubChecks(
    { root: target.root, endpoint: pushEndpoint(target.root, remote), commit: options.commit },
    options,
  );
}
