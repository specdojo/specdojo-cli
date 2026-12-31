import { runWorktreeProcess } from "./worktree-process.js";
import { existsSync, lstatSync, mkdirSync, rmSync, unlinkSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { expandShortPathNames, isSamePlace } from "../shared/comparable-path.js";
import {
  describeGitProcessFailure,
  formatGitCommandFailure,
  GitCommandError,
  gitEnvironment,
  gitOutput,
  gitResult,
} from "../shared/git.js";
import {
  gitPointerRepairHint,
  linkedWorktreeGitPointerProblem,
  refuseGitIn,
} from "../shared/git-pointer.js";
import { taskWorktreeLocalConfigEnvironment } from "../shared/local-config.js";
import { binShimName, npmExecutable, tsxCliPath } from "../shared/platform-spawn.js";
import { SYNC_WORKTREE_DIRNAME } from "../shared/worktree-base.js";
import { assertWorktreeBaseWritable } from "../shared/worktree-base-access.js";
import {
  getOutputLocale,
  loadConfig,
  readConfigUnvalidated,
  selectConfigProjectId,
  type SpecDojoConfig,
  specdojoRootDir,
} from "../shared/specdojo-config.js";
import { registerTaskRecordPaths } from "../shared/record-paths.js";
import {
  inheritLinkedDependencies,
  type InheritLinkedDependenciesOptions,
} from "./worktree-linked-deps.js";

export { resolveWorktreeBase } from "../shared/worktree-base.js";

export {
  appendGitFailureLog,
  appendGitResultFailureLog,
  describeGitProcessFailure,
  formatGitCommandFailure,
  formatGitResultFailure,
  GIT_LOCAL_ENV_VARS,
  GIT_OUTPUT_MAX_BUFFER,
  GitCommandError,
  gitEnvironment,
  gitOutput,
  gitResult,
  isGitDubiousOwnership,
  isGitIndexLockContention,
  isGitNotRepositoryWithGitMetadata,
  runGitWithTransientRetry,
  summarizeGitArguments,
  summarizeGitHookFailure,
  summarizeGitStderr,
  transientGitFailureReason,
} from "../shared/git.js";
export type {
  DubiousOwnershipRetryNotice,
  GitCommandOutcome,
  GitProcessOutcome,
  TransientGitRecovery,
  TransientGitRetryNotice,
  TransientGitRetryReason,
} from "../shared/git.js";

export type ExecWorktree = {
  path: string;
  branch: string;
  name: string;
  created: boolean;
  /**
   * Worktrees of the product repositories declared in `repos`, in declaration order. Absent for
   * projects without `repos`, which keep the single `<worktree_base>/<task-id>/` worktree.
   */
  repos?: ProductWorktree[];
};

/** Worktree of one declared product repository at `<worktree_base>/<task-id>/<name>/`. */
export type ProductWorktree = {
  /** Repository name from `repos[].name`. */
  name: string;
  /** Root of the product repository's main checkout (where the exec branch is created). */
  repoRoot: string;
  path: string;
  branch: string;
  created: boolean;
  /** Target recorded at the run start, else declared; undefined means the current branch. */
  integrationBranch?: string;
  /** Omitted means the conventional local merge commit. */
  integrationStrategy?: "merge" | "branch-only" | "ff";
};

export type RegisteredWorktree = {
  path: string;
  branch?: string;
};

export function worktreeNameFromTaskId(value: string): string {
  const slug = value
    .trim()
    .replace(/[^A-Za-z0-9._-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-+|-+$/g, "");
  if (!slug) throw new Error(`Task ID cannot be used as a worktree name: ${value}`);
  // `<worktree_base>/.sync/` holds the dedicated worktrees of the sync branches (PJR-37YQ).
  if (slug === SYNC_WORKTREE_DIRNAME) {
    throw new Error(
      `Task ID cannot be used as a worktree name: ${value} (${SYNC_WORKTREE_DIRNAME} is reserved for the sync branch worktrees)`,
    );
  }
  return slug;
}

export function listRegisteredWorktrees(repoRoot: string): RegisteredWorktree[] {
  const output = gitOutput(repoRoot, ["worktree", "list", "--porcelain"]);
  const result: RegisteredWorktree[] = [];
  let currentPath: string | undefined;
  let currentBranch: string | undefined;

  function pushCurrent(): void {
    if (currentPath) result.push({ path: currentPath, branch: currentBranch });
    currentPath = undefined;
    currentBranch = undefined;
  }

  for (const line of output.split(/\r?\n/)) {
    if (line.startsWith("worktree ")) {
      pushCurrent();
      currentPath = resolve(line.slice("worktree ".length));
    } else if (currentPath && line.startsWith("branch refs/heads/")) {
      currentBranch = line.slice("branch refs/heads/".length);
    } else if (line === "") {
      pushCurrent();
    }
  }
  pushCurrent();

  return result;
}

/**
 * Stops before any Git command runs in an existing task worktree whose `.git` no longer names its
 * own directory under the repository. A run that was blocked for it, and every later command on
 * the same worktree (resume, commit, merge, cleanup), reaches the worktree through here.
 */
export function assertWorktreeGitPointer(repoRoot: string, worktreePath: string): void {
  const problem = linkedWorktreeGitPointerProblem(repoRoot, worktreePath);
  if (!problem) return;
  refuseGitIn(worktreePath, problem);
  throw new Error(`worktree-git-pointer: ${problem}. ${gitPointerRepairHint(worktreePath)}`);
}

export function findExecWorktree(
  repoRoot: string,
  taskId: string,
  branchOverride?: string,
): ExecWorktree | null {
  const name = worktreeNameFromTaskId(taskId);
  const branch = branchOverride ?? `exec/${name}`;
  const registered = listRegisteredWorktrees(repoRoot).find((item) => item.branch === branch);
  if (!registered) return null;
  assertWorktreeGitPointer(repoRoot, registered.path);
  if (!branchOverride) registerTaskRecordPaths({ repoRoot, worktree: registered.path });
  return { path: registered.path, branch, name, created: false };
}

export function execBranchExists(repoRoot: string, taskId: string): boolean {
  const branch = `exec/${worktreeNameFromTaskId(taskId)}`;
  return (
    gitResult(repoRoot, ["show-ref", "--verify", "--quiet", `refs/heads/${branch}`]).status === 0
  );
}

function pathEntryExists(target: string): boolean {
  try {
    lstatSync(target);
    return true;
  } catch {
    return false;
  }
}

function trackedPackageLockDirs(worktreePath: string): string[] {
  const output = gitOutput(worktreePath, [
    "ls-files",
    "-z",
    "--",
    "package-lock.json",
    "*/package-lock.json",
  ]);
  const dirs = new Set<string>();
  for (const entry of output.split("\0")) {
    if (!entry) continue;
    dirs.add(resolve(worktreePath, entry.slice(0, -"package-lock.json".length) || "."));
  }
  return [...dirs].sort();
}

export type NpmCiRunner = (packageDir: string) => void | Promise<void>;

export const NPM_CI_ARGS: readonly string[] = [
  "ci",
  "--include=dev",
  "--prefer-offline",
  "--no-audit",
  "--no-fund",
];

async function runNpmCi(packageDir: string): Promise<void> {
  const command = npmExecutable();
  // PJR-T01P: lock から入れる依存は主の作業ツリーと同じになるため、cache にある tarball を
  // 再検証せずに使い（--prefer-offline）、準備に要らない audit と fund の問い合わせを省く。
  const result = await runWorktreeProcess(
    command,
    NPM_CI_ARGS,
    {
      cwd: packageDir,
      env: { ...gitEnvironment(), CI: "true", LEFTHOOK: "0" },
      stdio: "inherit",
    },
    "npm-ci",
  );
  if (result.error) {
    throw new Error(`npm ci could not start in ${packageDir}: ${result.error.message}`);
  }
  if (result.status !== 0) {
    throw new Error(`npm ci failed in ${packageDir} (exit ${result.status ?? "unknown"})`);
  }
}

function removeLegacyNodeModulesLink(packageDir: string): void {
  const target = join(packageDir, "node_modules");
  if (!pathEntryExists(target) || !lstatSync(target).isSymbolicLink()) return;
  unlinkSync(target);
}

export type WorktreeDependencyOptions = Partial<
  Pick<InheritLinkedDependenciesOptions, "listPackFiles" | "copyFile" | "log">
> & {
  /** Main working tree whose npm links are inherited after `npm ci` (PJR-D209). */
  sourceRoot?: string;
  /** `run.inherit_linked_dependencies`; false keeps the published versions from the lock. */
  inheritLinkedDependencies?: boolean;
};

const DEFAULT_INHERIT_LINKED_DEPENDENCIES = true;

/** Project id of a worktree task id: `<project>:<task>`, a job's `<project>-<run>`, or selected. */
function projectIdForWorktreeTask(config: SpecDojoConfig, taskId: string, rootDir: string): string {
  const separator = taskId.indexOf(":");
  if (separator > 0) return taskId.slice(0, separator);
  const prefixed = Object.keys(config.projects)
    .filter((id) => taskId.startsWith(`${id}-`))
    .sort((a, b) => b.length - a.length)[0];
  return prefixed ?? selectConfigProjectId(config, undefined, rootDir);
}

/** `run.inherit_linked_dependencies` of the task's project (default true). */
export function inheritLinkedDependenciesSetting(
  taskId: string,
  rootDir: string = specdojoRootDir(),
): boolean {
  let config: SpecDojoConfig | null;
  try {
    config = loadConfig(rootDir).config;
  } catch {
    return DEFAULT_INHERIT_LINKED_DEPENDENCIES;
  }
  if (!config) return DEFAULT_INHERIT_LINKED_DEPENDENCIES;
  const projectId = projectIdForWorktreeTask(config, taskId, rootDir);
  const value = config.projects[projectId]?.run?.inherit_linked_dependencies;
  return typeof value === "boolean" ? value : DEFAULT_INHERIT_LINKED_DEPENDENCIES;
}

/** Main working tree of `repoRoot` (the first `git worktree list` entry), else `repoRoot`. */
function mainWorkingTree(repoRoot: string): string {
  try {
    return listRegisteredWorktrees(repoRoot)[0]?.path ?? resolve(repoRoot);
  } catch {
    return resolve(repoRoot);
  }
}

/** Options that make `installWorktreeDependencies` inherit the links of the main working tree. */
export function worktreeDependencyOptions(
  repoRoot: string,
  taskId: string,
): WorktreeDependencyOptions {
  return {
    sourceRoot: mainWorkingTree(repoRoot),
    inheritLinkedDependencies: inheritLinkedDependenciesSetting(taskId),
  };
}

// Git worktree は独自の作業ツリーを持つだけで node_modules は引き継がないため、
// tracked package-lock.json ごとに npm ci を実行し、worktree 内へ独立して依存を配置する。
// 旧方式の共有 symlink は npm に辿らせず、先に link 自体だけを削除する。
// lock が無い worktree は導入しない。依存が無いまま検証が失敗したときに原因を追えるよう、
// 導入しなかったことをログに残す（PJR-86Q5）。
// `sourceRoot` を渡すと、本体の作業ツリーで link になっている依存を npm ci の後に実体として写す
// （PJR-D209、worktree-linked-deps.ts）。渡さないとき・設定で切ったときは npm ci だけである。
export async function installWorktreeDependencies(
  worktreePath: string,
  npmCi: NpmCiRunner = runNpmCi,
  options: WorktreeDependencyOptions = {},
): Promise<void> {
  const packageDirs = trackedPackageLockDirs(resolve(worktreePath));
  if (packageDirs.length === 0) {
    process.stdout.write(
      `Skipping worktree dependencies: no tracked package-lock.json in ${worktreePath}\n`,
    );
    return;
  }
  for (const packageDir of packageDirs) {
    if (!existsSync(join(packageDir, "package.json"))) {
      throw new Error(`package.json is missing next to package-lock.json: ${packageDir}`);
    }
    removeLegacyNodeModulesLink(packageDir);
    process.stdout.write(
      `Installing worktree dependencies: ${relative(worktreePath, packageDir) || "."}\n`,
    );
    await npmCi(packageDir);
    if (options.sourceRoot && options.inheritLinkedDependencies !== false) {
      await inheritLinkedDependencies(resolve(worktreePath), packageDir, {
        sourceRoot: options.sourceRoot,
        listPackFiles: options.listPackFiles,
        copyFile: options.copyFile,
        log: options.log,
      });
    }
  }
}

export type WorktreeArtifactBuilder = (worktreePath: string) => void | Promise<void>;

const SPECDOJO_CONFIG_REL = join(".specdojo", "specdojo.config.json");

// 生成物の失敗は成果物の失敗と混同されやすい。準備段階であることと、生成物が worktree ごとに
// 作り直しになる理由をメッセージ本体へ含める。
export function formatWorktreeBuildFailure(worktreePath: string, detail: string): string {
  return (
    `Worktree preparation failed: specdojo build ${detail} in ${worktreePath}. ` +
    `Generated docs are gitignored and must be rebuilt per worktree, so this is a ` +
    `preparation failure, not a task deliverable failure.`
  );
}

export type WorktreeCommand = { command: string; args: string[] };

/**
 * Environment of `specdojo build` in a task worktree, passing the effective local config of the
 * invoking working tree (`sourceRootDir`) so any local config inside `worktreePath` is ignored.
 */
export function worktreeBuildEnvironment(
  worktreePath: string,
  sourceRootDir?: string,
): NodeJS.ProcessEnv {
  return {
    ...gitEnvironment(),
    ...taskWorktreeLocalConfigEnvironment(worktreePath, sourceRootDir),
    CI: "true",
    LEFTHOOK: "0",
  };
}

// build は worktree 内で完結させる。依存と同じく、worktree の checkout にある CLI を使うため、
// 実行元プロセスの entry（テストランナー等）へは依存しない。SpecDojo 自身のリポジトリでは
// src の entry を worktree の tsx で、CLI を依存として使うリポジトリでは
// node_modules/.bin/specdojo を使う。
export function resolveWorktreeBuildCommand(worktreePath: string): WorktreeCommand | null {
  const root = resolve(worktreePath);
  const sourceEntry = join(root, "src", "specdojo.ts");
  const localTsx = tsxCliPath(root);
  if (existsSync(sourceEntry) && existsSync(localTsx)) {
    return { command: process.execPath, args: [localTsx, sourceEntry, "build"] };
  }
  const installedCli = join(root, "node_modules", ".bin", binShimName("specdojo"));
  if (existsSync(installedCli)) return { command: installedCli, args: ["build"] };
  const builtEntry = join(root, "dist", "specdojo.js");
  if (existsSync(builtEntry)) return { command: process.execPath, args: [builtEntry, "build"] };
  return null;
}

const WORKTREE_BUILD_STEPS = ["exec", "catalog", "register", "yaml-pages", "index"] as const;

/**
 * Arguments of the builds a task worktree needs, in the order of `specdojo build`. The dashboard is
 * left out when the project has every other step; `--only` fails on a step the project does not
 * have, so any other repository (a product repository, a partial project) keeps the plain build,
 * which skips what is missing.
 */
export function worktreeBuildArgs(worktreePath: string): string[][] {
  let config: ReturnType<typeof loadConfig>["config"];
  try {
    config = loadConfig(worktreePath).config;
  } catch {
    // An unreadable config is reported by the build itself, not while choosing its steps.
    return [[]];
  }
  const projectId = config ? selectConfigProjectId(config, undefined, worktreePath) : "";
  const project = projectId ? config?.projects[projectId] : undefined;
  const hasEveryStep =
    !!project?.schedule_path?.trim() &&
    !!project.execution_path?.trim() &&
    !!project.catalog_path?.trim() &&
    !!project.project_register_path?.trim();
  return hasEveryStep ? WORKTREE_BUILD_STEPS.map((step) => ["--only", step]) : [[]];
}

// worktree を cwd にして build を実行する。child は cwd から .specdojo/specdojo.config.json を
// 辿るため、生成先は worktree 側になる。ローカル設定は worktree へ複製せず、起動元の作業ツリーで
// 実際に効いている設定を環境変数で渡す（PJR-NC9R、PJR-QX7H）。
async function runWorktreeBuild(worktreePath: string, sourceRootDir?: string): Promise<void> {
  const resolved = resolveWorktreeBuildCommand(worktreePath);
  if (!resolved) {
    process.stdout.write(
      `Skipping worktree artifact generation: no SpecDojo CLI in ${worktreePath}\n`,
    );
    return;
  }
  for (const stepArgs of worktreeBuildArgs(worktreePath)) {
    process.stdout.write(
      `Generating worktree artifacts: ${["specdojo build", ...stepArgs].join(" ")}\n`,
    );
    const result = await runWorktreeProcess(
      resolved.command,
      [...resolved.args, ...stepArgs],
      {
        cwd: worktreePath,
        env: worktreeBuildEnvironment(worktreePath, sourceRootDir),
        stdio: "inherit",
      },
      ["specdojo-build", ...stepArgs.slice(1)].join("-"),
    );
    if (result.error) {
      throw new Error(
        formatWorktreeBuildFailure(worktreePath, `could not start: ${result.error.message}`),
      );
    }
    if (result.status !== 0) {
      throw new Error(
        formatWorktreeBuildFailure(worktreePath, `exited with ${result.status ?? "unknown"}`),
      );
    }
  }
}

// 生成物（docs/**/generated と .specdojo/doc-index.json）は .gitignore 済みで worktree へ
// 複製されない。生成物の存在を前提とする検証は、成果物と無関係に失敗するため、依存の install
// 直後にまとめて生成する。dashboard は人が見る一覧で、検証も agent も読まず、記録が増えると
// 1 分を超えるため作らない（worktreeBuildArgs）。
export async function generateWorktreeArtifacts(
  worktreePath: string,
  build?: WorktreeArtifactBuilder,
  sourceRootDir?: string,
): Promise<void> {
  const root = resolve(worktreePath);
  // SpecDojo の設定を持たないリポジトリには生成物が無い。build は失敗するだけなので実行しない。
  if (!existsSync(join(root, SPECDOJO_CONFIG_REL))) return;
  await (build ?? ((target) => runWorktreeBuild(target, sourceRootDir)))(root);
}

/**
 * Path of a task worktree. Without `repoDirName` (projects without `repos`) the worktree is
 * `<base>/<task-name>/`; with it, each repository gets `<base>/<task-name>/<repoDirName>/`.
 */
export function execWorktreePath(
  worktreeBase: string,
  taskId: string,
  repoDirName?: string,
): string {
  const name = worktreeNameFromTaskId(taskId);
  return resolve(repoDirName ? join(worktreeBase, name, repoDirName) : join(worktreeBase, name));
}

function branchTip(repoRoot: string, branch: string): string | undefined {
  const args = ["rev-parse", "--verify", "--quiet", `refs/heads/${branch}^{commit}`];
  const result = gitResult(repoRoot, args);
  if (result.status === 1 && !result.error) return undefined;
  if (result.status !== 0 || result.error) {
    const stderr = typeof result.stderr === "string" ? result.stderr : "";
    throw new GitCommandError(
      formatGitCommandFailure(args, stderr, describeGitProcessFailure(result)),
      args,
      stderr,
    );
  }
  if (typeof result.stdout !== "string") return undefined;
  return result.stdout.trim();
}

function assertExpectedBranchTip(repoRoot: string, branch: string, expectedCommit: string): void {
  const actualCommit = branchTip(repoRoot, branch);
  if (actualCommit === expectedCommit) return;
  throw new Error(
    `Existing branch ${branch} points to ${actualCommit ?? "an unreadable commit"}; ` +
      `expected ${expectedCommit}. Refusing to delete or reuse it.`,
  );
}

function recoverWorktreeAddAfterTransientFailure(params: {
  repoRoot: string;
  worktreePath: string;
  branch: string;
  expectedCommit: string;
  branchWasCreatedByAdd: boolean;
}): boolean {
  const { repoRoot, worktreePath, branch, expectedCommit, branchWasCreatedByAdd } = params;
  let registered = listRegisteredWorktrees(repoRoot);
  const registeredAtPath = registered.find((item) => isSamePlace(item.path, worktreePath));

  if (registeredAtPath) {
    if (registeredAtPath.branch !== branch) {
      throw new Error(
        `Worktree ${worktreePath} uses branch ${registeredAtPath.branch ?? "(detached)"}; ` +
          `expected ${branch}. Refusing to remove it after a transient Git failure.`,
      );
    }
    assertExpectedBranchTip(repoRoot, branch, expectedCommit);
    if (existsSync(worktreePath)) return true;

    // The add registered the worktree but did not leave its directory behind. Prune only the
    // missing registration; a live worktree at another path is never removed by this recovery.
    gitOutput(repoRoot, ["worktree", "prune", "--expire=now"]);
    registered = listRegisteredWorktrees(repoRoot);
    if (registered.some((item) => isSamePlace(item.path, worktreePath))) {
      throw new Error(`Failed to prune incomplete worktree registration: ${worktreePath}`);
    }
  }

  const registeredForBranch = registered.find((item) => item.branch === branch);
  if (registeredForBranch) {
    throw new Error(
      `Branch ${branch} is already checked out at ${registeredForBranch.path}; ` +
        `refusing to alter it after a transient Git failure.`,
    );
  }

  // ensureExecWorktree rejected a pre-existing unregistered path before starting `worktree add`,
  // so an unregistered entry appearing here belongs to the failed attempt and is safe to remove.
  if (existsSync(worktreePath)) rmSync(worktreePath, { recursive: true, force: true });

  const actualCommit = branchTip(repoRoot, branch);
  if (actualCommit === undefined) return false;
  assertExpectedBranchTip(repoRoot, branch, expectedCommit);
  if (branchWasCreatedByAdd) gitOutput(repoRoot, ["branch", "-D", branch]);
  return false;
}

export async function ensureExecWorktree(opts: {
  repoRoot: string;
  worktreeBase: string;
  taskId: string;
  startPoint?: string;
  /** Explicit product branch; project worktrees keep their conventional name. */
  branch?: string;
  /** Directory under `<base>/<task-name>/` for multi-repository tasks (see execWorktreePath). */
  repoDirName?: string;
  /** Replaces the default install (npm ci and the inherited links of the main working tree). */
  installDependencies?: NpmCiRunner;
  generateArtifacts?: WorktreeArtifactBuilder;
}): Promise<ExecWorktree> {
  const repoRoot = resolve(opts.repoRoot);
  const installDependencies = (target: string): void | Promise<void> =>
    opts.installDependencies
      ? opts.installDependencies(target)
      : installWorktreeDependencies(
          target,
          undefined,
          worktreeDependencyOptions(repoRoot, opts.taskId),
        );
  // 置き場は主の作業ツリー（Git の返す長い名前）から決まることがあるため、同じ形に直して比べる。
  const baseRelative = relative(
    expandShortPathNames(repoRoot),
    expandShortPathNames(resolve(opts.worktreeBase)),
  );
  if (baseRelative === "" || (!baseRelative.startsWith(`..${sep}`) && baseRelative !== "..")) {
    throw new Error(`Worktree base must be outside the repository: ${opts.worktreeBase}`);
  }
  const name = worktreeNameFromTaskId(opts.taskId);
  const branch = opts.branch ?? `exec/${name}`;
  const worktreePath = execWorktreePath(opts.worktreeBase, opts.taskId, opts.repoDirName);
  // project の worktree（branch の明示なし）だけを `<worktree>` にする。repos は toProductWorktree で登録する。
  if (!opts.branch) registerTaskRecordPaths({ repoRoot, worktree: worktreePath });
  const registered = listRegisteredWorktrees(repoRoot);
  // Git は登録した場所を長い名前で返すため、手元の綴りと同じ形に直して比べる。
  const registeredAtPath = registered.find((item) => isSamePlace(item.path, worktreePath));

  if (registeredAtPath) {
    if (!existsSync(worktreePath)) {
      throw new Error(`Registered worktree path does not exist: ${worktreePath}`);
    }
    assertWorktreeGitPointer(repoRoot, worktreePath);
    if (registeredAtPath.branch !== branch) {
      throw new Error(
        `Worktree ${worktreePath} uses branch ${registeredAtPath.branch ?? "(detached)"}; expected ${branch}`,
      );
    }
    await installDependencies(worktreePath);
    await (
      opts.generateArtifacts ?? ((target) => generateWorktreeArtifacts(target, undefined, repoRoot))
    )(worktreePath);
    return { path: worktreePath, branch, name, created: false };
  }

  if (existsSync(worktreePath)) {
    throw new Error(`Worktree path already exists but is not registered: ${worktreePath}`);
  }

  assertWorktreeBaseWritable(opts.worktreeBase, {
    target: dirname(worktreePath),
    locale: getOutputLocale(readConfigUnvalidated(repoRoot)),
  });
  mkdirSync(dirname(worktreePath), { recursive: true });
  const expectedCommit = gitOutput(repoRoot, [
    "rev-parse",
    "--verify",
    `${opts.startPoint ?? "HEAD"}^{commit}`,
  ]).trim();
  const branchExists = branchTip(repoRoot, branch) !== undefined;
  const registeredForBranch = registered.find((item) => item.branch === branch);
  if (registeredForBranch) {
    throw new Error(`Branch ${branch} is already checked out at ${registeredForBranch.path}`);
  }
  if (branchExists) assertExpectedBranchTip(repoRoot, branch, expectedCommit);
  const args = branchExists
    ? ["worktree", "add", worktreePath, branch]
    : [
        "worktree",
        "add",
        worktreePath,
        "-b",
        branch,
        ...(opts.startPoint ? [opts.startPoint] : []),
      ];
  gitOutput(repoRoot, args, () =>
    recoverWorktreeAddAfterTransientFailure({
      repoRoot,
      worktreePath,
      branch,
      expectedCommit,
      branchWasCreatedByAdd: !branchExists,
    }),
  );

  await installDependencies(worktreePath);
  await (
    opts.generateArtifacts ?? ((target) => generateWorktreeArtifacts(target, undefined, repoRoot))
  )(worktreePath);
  return { path: worktreePath, branch, name, created: true };
}
