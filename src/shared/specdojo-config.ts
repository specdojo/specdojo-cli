import { warnDeprecated } from "./deprecation.js";
import { validateReferences } from "./reference-directories.js";
import { type Command, Option } from "commander";
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, isAbsolute, join, posix, resolve } from "node:path";
import dotenv from "dotenv";
import { isValidBranchName, validateBranchTemplate } from "./branch-template.js";
import { hasRefspecSyntax, isReservedPreviewBranch } from "./preview-branch.js";
import { parseRepoRef, REPO_NAME_PATTERN, type RepoQualifiedRef } from "./repo-ref.js";
import { VALID_COMMIT_TYPES } from "./commit-types.js";
import { validateCommitMessageTemplate } from "./commit-message-template.js";
import { load } from "./yaml.js";
import {
  DEFAULT_KATA_LOCALE,
  invalidKataLocaleMessage,
  isKataLocale,
  type KataLocale,
} from "./kata-locale.js";
import Ajv2020Module from "ajv/dist/2020.js";
import type { ValidateFunction } from "ajv";
import type { AgentStageRole, Proficiency, SchedulerStrategy, TaskMode } from "./agent-types.js";
import {
  GLOBAL_SCAFFOLD_UNSUPPORTED_MESSAGE,
  runProviderScaffold,
  specdojoPackageRootDir,
} from "./provider-scaffold.js";
import { runWorkspaceScaffold } from "./workspace-scaffold.js";
import { runViewpointsScaffold } from "./viewpoints-scaffold.js";
import { runGithubActionsScaffold } from "./github-actions-scaffold.js";
import { runLefthookScaffold } from "./lefthook-scaffold.js";
import { ensureMarkdownlintConfig } from "./markdownlint-config.js";
import { runSlidevScaffold, SLIDEV_KATA_PATTERNS } from "./slidev-scaffold.js";
import {
  ensureGitignore,
  formatGitignoreReport,
  gitignorePatternsForLayouts,
  type ProjectGitignoreLayout,
} from "./specdojo-gitignore.js";
import { ensureGitattributes, formatGitattributesReport } from "./specdojo-gitattributes.js";
import {
  applyLocalConfigs,
  formatConfigShow,
  readLocalConfigs,
  repositoryIdentityRoot,
  type LocalConfigFileSource,
  type LocalConfigOrigin,
  type LocalConfigOverride,
} from "./local-config.js";

export type SpecDojoRunConfig = {
  exec_defaults?: string;
  /** @deprecated Use exec_defaults. */
  agent_config?: string;
  /** Parent-runner validations appended to pipeline.parent_validations from exec_defaults. */
  parent_validations?: Array<string | { id: string; repo: string }>;
  /** Remove matching ID/repository pairs from exec_defaults before appending parent_validations. */
  parent_validations_exclude?: Array<string | { id: string; repo: string }>;
  worktree_base?: string;
  /**
   * Copy the dependencies that are npm links in the main working tree into the task worktrees
   * after `npm ci` (PJR-D209). Defaults to true; false keeps the published versions of the lock.
   */
  inherit_linked_dependencies?: boolean;
  /**
   * IANA time zone name used to compute the pjr-index registration date (登録日) and completion
   * date (完了日) defaults. The date is derived with Intl.DateTimeFormat's timeZone option so it
   * never depends on the host/container TZ environment variable. Defaults to `UTC`.
   */
  register_date_timezone?: string;
};

/** Default IANA time zone for register date derivation when run.register_date_timezone is unset. */
export const DEFAULT_REGISTER_DATE_TIMEZONE = "UTC";

export const SPECDOJO_CONFIG_REFERENCE_URL =
  "https://docs.specdojo.org/ja/specdojo/references/specdojo-config-reference.html";

export type SpecDojoProjectConfig = {
  /**
   * Optional repo-root-relative prefix shared by every project document path below
   * (catalog/schedule/execution/members/reviews/roles/viewpoints/project_register/routines/jobs). When set, those
   * fields are interpreted relative to `base_path`. `run.*` paths are NOT affected and stay
   * repo-root relative. Resolve project paths via the getProject*Path accessors so base_path is
   * applied consistently.
   */
  base_path?: string;
  /** Branch that receives direct project-register commits. */
  integration_branch?: string;
  /**
   * Opt-in synchronization through dedicated branches under `project/<id>/sync/` (PJR-VKY2).
   * `branches.register` carries register tickets and events; `branches.exec-events` carries
   * `execution/exec/events/`. Mutually exclusive with the legacy `register_sync`.
   */
  sync?: {
    enabled?: boolean;
    remote?: string;
    branches?: Partial<Record<SyncBranchKind, { branch?: string }>>;
  };
  /**
   * Legacy single-branch synchronization: register mutations and schedule events share one
   * branch (default `project/<id>/register`). Kept for compatibility; migrate to `sync`.
   */
  register_sync?: {
    enabled?: boolean;
    branch?: string;
    remote?: string;
  };
  catalog_path?: string;
  schedule_path?: string;
  execution_path?: string;
  timeline_path?: string;
  members_path?: string;
  roles_path?: string;
  viewpoints_path?: string;
  project_register_path?: string;
  routines_path?: string;
  /** Orchestrator playbook file (relative to base_path). Defaults to DEFAULT_PLAYBOOK_PATH. */
  playbook_path?: string;
  jobs_path?: string;
  /**
   * Project-level document ids supplied to deliverable edit/review plans independently from
   * catalog depends_on. Omit to use the default prj-overview context; set [] to opt out.
   */
  project_context?: string[];
  /**
   * Mapping from register item types to Conventional Commits types for this project.
   */
  commit_types?: Record<string, string>;
  /**
   * Product repositories that tasks of this project may change in addition to the project
   * repository itself. The project repository is implicit and never declared here. Omit (or set
   * []) to keep the single-repository behavior.
   */
  repos?: SpecDojoRepoConfig[];
  run?: SpecDojoRunConfig;
};

/** Whether exec prepares a worktree of the repository with dependency install and/or build. */
export type SpecDojoRepoSetup = {
  install?: boolean;
  build?: boolean;
};

export type SpecDojoRepoConfig = {
  /** Prefix used in targets/paths (`<name>:<path>`). Must match REPO_NAME_PATTERN. */
  name: string;
  /** Repository root, relative to the SpecDojo root. */
  path: string;
  /** Branch exec integrates into. Omit to use the repository's current branch. */
  integration_branch?: string;
  /**
   * Publishing branch (for example `site/next`) that guarded-push may fast-forward to the tip of
   * the integration branch (PJR-J0WP). Omit to disallow preview pushes for this repository.
   */
  preview_branch?: string;
  /** Local merge commit (default), fast-forward only, or retain the branch for PR review. */
  integration_strategy?: "merge" | "branch-only" | "ff";
  /** Product work branch name. Defaults to exec/{project}-{id}. */
  branch_template?: string;
  setup?: SpecDojoRepoSetup;
  /** Mapping from register item types to Conventional Commits types for this repository. */
  commit_types?: Record<string, string>;
  /** Subject of product commits. Omit to retain the exec(register ...) subject. */
  commit_subject_template?: string;
  /** Product merge message, with an automatic Refs trailer. */
  merge_message_template?: string;
  /**
   * Put the executor-reported reason and summary of the change into the body of product commits
   * (PJR-3KWM). Omit or false to keep the body as the `Refs:` trailer only.
   */
  commit_body?: boolean;
  /** Extra rules for writing that body (language, style), shown to the executor. */
  commit_body_instructions?: string;
  /**
   * Shape of the product commit when the same register item is integrated again (PJR-AHZK).
   * `numbered` (default) adds ` (run N)` to a new commit; `fixup` makes the subject
   * `fixup! <subject of the item's first commit>` so `git rebase -i --autosquash` folds it.
   */
  rerun_commit?: SpecDojoRerunCommit;
};

/** Values of `repos[].rerun_commit`. History-rewriting shapes (amend) are deliberately absent. */
export const RERUN_COMMIT_VALUES = ["numbered", "fixup"] as const;
export type SpecDojoRerunCommit = (typeof RERUN_COMMIT_VALUES)[number];

/** A project register hosted by another repository and addressed locally by an alias. */
export type SpecDojoExternalProjectConfig = {
  /** Repository root, relative to the SpecDojo root. */
  path: string;
  /** Project id understood by the SpecDojo installation in the external repository. */
  project_id: string;
  /**
   * Base URL that turns a repository-relative path of the external repository into a link
   * (for example `https://github.com/<owner>/<repo>/blob/main`). The docs site uses it to
   * resolve wikilinks to the external project's doc ids.
   */
  source_url?: string;
};

/** A directory made available only for reference, outside the managed repositories. */
export type SpecDojoReferenceConfig = { path: string };

export { REPO_NAME_PATTERN };

/**
 * Directory name of the project repository worktree under `<worktree_base>/<task-id>/` when the
 * project declares `repos`. Product worktrees sit beside it as `<task-id>/<repo-name>/`, so a
 * repository must not use this name.
 */
export const PROJECT_REPO_WORKTREE_DIRNAME = "project";

function readTextFileOrNull(path: string): string | null {
  try {
    return readFileSync(path, "utf8");
  } catch {
    return null;
  }
}

/**
 * True when `rootDir` is the project worktree of a multi-repository exec task, i.e.
 * `<worktree_base>/<task-name>/project/` checked out on `exec/<task-name>`. Detected from the
 * linked worktree's `.git` file and HEAD only (no git process), so it is cheap enough to run on
 * every config load.
 */
export function isMultiRepoProjectWorktree(rootDir: string): boolean {
  const root = resolve(rootDir);
  if (basename(root) !== PROJECT_REPO_WORKTREE_DIRNAME) return false;
  const dotGit = join(root, ".git");
  if (!existsSync(dotGit) || statSync(dotGit).isDirectory()) return false;
  const gitdirLine = readTextFileOrNull(dotGit)
    ?.split(/\r?\n/)
    .find((line) => line.startsWith("gitdir:"));
  if (!gitdirLine) return false;
  const gitdir = resolve(root, gitdirLine.slice("gitdir:".length).trim());
  const head = readTextFileOrNull(join(gitdir, "HEAD"))?.trim();
  return head === `ref: refs/heads/exec/${basename(dirname(root))}`;
}

/**
 * Absolute root of a declared repository. `path` is resolved from the main working tree root, even inside a linked worktree.
 * Inside the project worktree of a multi-repository exec task, the repository is the sibling
 * worktree `<task-name>/<repo-name>/`, so `path` (written for the main checkout) is not used.
 */
export function resolveRepoRoot(
  rootDir: string,
  repo: Pick<SpecDojoRepoConfig, "name" | "path">,
): string {
  if (isMultiRepoProjectWorktree(rootDir)) return join(dirname(resolve(rootDir)), repo.name);
  return resolve(repositoryIdentityRoot(rootDir), repo.path);
}

/** Require a product directory only when resolving a path inside that repository. */
export function requireRepoRoot(
  rootDir: string,
  repo: Pick<SpecDojoRepoConfig, "name" | "path">,
): string {
  const repoRoot = resolveRepoRoot(rootDir, repo);
  const at = `Product repository "${repo.name}" (repos[].path "${repo.path}", resolved to ${repoRoot})`;
  if (!existsSync(repoRoot)) throw new Error(`${at} does not exist`);
  if (!statSync(repoRoot).isDirectory()) throw new Error(`${at} is not a directory`);
  return repoRoot;
}

export const DEFAULT_PROJECT_CONTEXT = ["prj-overview"] as const;

// Agent runtime provider family. Selects which providers.<name> override in
// exec-defaults.yaml applies to a member's failure handling.
export type AgentProvider = "opencode" | "claude" | "codex" | "copilot" | "antigravity" | "custom";

// Member launch profiles include the task-facing executor modes plus the reporter-only
// profile. `report` never becomes a TaskMode: reporter eligibility is resolved by stage_role.
export type AgentMode = TaskMode | "report";

export type ProjectMember = {
  nickname: string;
  display_name: string;
  email: string | null;
  roles: string[];
  type: "human" | "agent";
  provider?: AgentProvider; // agent only: runtime CLI that executes the command
  model?: string; // agent only: provider model identifier, including its version
  effort?: string; // agent only: provider-specific reasoning effort
  persona?: string;
  focus?: string[];
  capabilities?: string[]; // agent only: tool access (e.g. web_search)
  proficiency?: Proficiency; // agent only: quality tier
  priority?: number; // agent only: tiebreaker within same profile (lower = tried first)
  command?: string; // agent only: shell command executed by exec run
  mode?: AgentMode; // agent only: launch profile; report is reserved for stage_role: reporter
  stage_role?: AgentStageRole; // agent only: pipeline stage; omit for legacy flow
  disabled?: boolean; // agent only: when true, excluded from exec run --auto candidate selection
  scheduler_strategy?: SchedulerStrategy;
  note?: string;
};

export type AgentAlias = {
  nickname: string;
  alias_of: string;
};

export type MemberRoster = {
  version: number;
  project_id?: string;
  members: ProjectMember[];
  aliases?: AgentAlias[];
};

// Register events also have a small set of product-owned actors that do not represent a
// roster member. Keep this list closed: accepting arbitrary strings would make the audit log
// impossible to trace back to either a person, an agent, or a known SpecDojo component.
export const RESERVED_REGISTER_ACTORS = [
  "SpecDojo",
  "specdojo-orchestrator",
  "night-orchestrator",
] as const;

// Resolve either a concrete agent nickname or a backward-compatible alias to the concrete
// member. Alias validity is checked while loading the roster, but keep the traversal guarded so
// callers and tests that construct a roster directly cannot loop forever on malformed input.
export function resolveAgentMember(
  roster: MemberRoster | null,
  nickname: string,
): ProjectMember | undefined {
  if (!roster) return undefined;

  const members = new Map(
    roster.members
      .filter((member) => member.type === "agent")
      .map((member) => [member.nickname, member] as const),
  );
  const direct = members.get(nickname);
  if (direct) return direct;

  const aliases = new Map(
    (roster.aliases ?? []).map((alias) => [alias.nickname, alias.alias_of] as const),
  );
  const seen = new Set<string>();
  let current = nickname;
  while (!seen.has(current)) {
    seen.add(current);
    const target = aliases.get(current);
    if (!target) return undefined;
    const member = members.get(target);
    if (member) return member.disabled ? undefined : member;
    current = target;
  }
  return undefined;
}

export function resolveRegisterActor(actor: string, roster: MemberRoster | null): string {
  const normalized = actor.trim();
  if (!normalized) {
    throw new Error("Register event actor must not be empty");
  }
  if ((RESERVED_REGISTER_ACTORS as readonly string[]).includes(normalized)) return normalized;

  const agent = resolveAgentMember(roster, normalized);
  if (agent) return agent.nickname;

  const humans =
    roster?.members.filter((member) => member.type === "human" && member.nickname === normalized) ??
    [];
  if (humans.length === 1) return humans[0].nickname;
  if (humans.length > 1) {
    throw new Error(`Duplicate human actor nickname in members_path: ${normalized}`);
  }

  const rosterNames = [
    ...(roster?.members.map((member) => member.nickname) ?? []),
    ...(roster?.aliases?.map((alias) => alias.nickname) ?? []),
  ];
  const accepted = [...new Set([...rosterNames, ...RESERVED_REGISTER_ACTORS])].sort();
  throw new Error(
    `Unknown register actor: "${normalized}". Use a human nickname from members_path, ` +
      `an agent nickname or alias from agent_members_path, or a reserved actor: ` +
      accepted.join(", "),
  );
}

export type SpecDojoConfig = {
  version: 1;
  current_project?: string;
  /** Repository-wide authority used by locally authored kata. */
  kata_authority?: string;
  /** Language of the kata resolved from SpecDojo (`ja` when omitted). */
  kata_locale?: KataLocale;
  /** Repository-wide protected agent registry. Must stay under .specdojo/. */
  agent_members_path?: string;
  projects: Record<string, SpecDojoProjectConfig>;
  /** External project registers delegated to the SpecDojo installation in another repository. */
  external_projects?: Record<string, SpecDojoExternalProjectConfig>;
  /** Read-only directories for the interactive orchestrator; never exec targets. */
  references?: Record<string, SpecDojoReferenceConfig>;
};

export const DEFAULT_AGENT_MEMBERS_PATH = ".specdojo/agent-members.yaml";

export const KATA_AUTHORITY_PATTERN = /^(?!prj-)(?!specdojo$)[a-z][a-z0-9-]*$/;

export function defaultKataAuthority(rootDir: string = specdojoRootDir()): string {
  const directoryName = basename(repositoryIdentityRoot(rootDir));
  const normalized = directoryName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  const withLetterPrefix = /^[a-z]/.test(normalized) ? normalized : `repo-${normalized}`;
  const withoutReservedAuthority =
    withLetterPrefix === "specdojo" || withLetterPrefix.startsWith("prj-")
      ? `repo-${withLetterPrefix}`
      : withLetterPrefix;
  return KATA_AUTHORITY_PATTERN.test(withoutReservedAuthority)
    ? withoutReservedAuthority
    : "repository";
}

export function getKataAuthority(
  config: SpecDojoConfig | null,
  rootDir: string = specdojoRootDir(),
): string {
  return config?.kata_authority?.trim() || defaultKataAuthority(rootDir);
}

export function getKataLocale(config: SpecDojoConfig | null): KataLocale {
  return config?.kata_locale ?? DEFAULT_KATA_LOCALE;
}

export function isSpecdojoSourceRepository(rootDir: string = specdojoRootDir()): boolean {
  try {
    const pkg = JSON.parse(readFileSync(join(rootDir, "package.json"), "utf8")) as {
      name?: unknown;
    };
    return pkg.name === "specdojo" && existsSync(join(rootDir, "src", "specdojo.ts"));
  } catch {
    return false;
  }
}

type AgentMemberRoster = {
  version: number;
  members: ProjectMember[];
  aliases?: AgentAlias[];
};

export type ConfigLoadResult = {
  configPath: string;
  config: SpecDojoConfig | null;
  /** Highest-priority local config applied after the shared one (absent when none was read). */
  localConfigPath?: string;
  /** Ordered local config files read for this load (from lowest priority to highest). */
  localConfigFiles?: LocalConfigFileSource[];
  /** Values that came from the local config, in application order. */
  localOverrides?: LocalConfigOverride[];
  /** Origin of each entry in `localOverrides` (`"main"`, `"worktree"`, or `"env"`). */
  localOverrideOrigins?: LocalConfigOrigin[];
  /** Absolute directory of the sync branches' dedicated worktrees, from the local config. */
  syncWorktreeRoot?: string;
  /** Origin of `syncWorktreeRoot`, when set. */
  syncWorktreeRootOrigin?: LocalConfigOrigin;
};

export function specdojoRootDir(startDir: string = process.cwd()): string {
  const current = resolve(startDir);
  const systemTmp = resolve(tmpdir());

  let dir = current;
  let firstGitDir: string | null = null;

  while (true) {
    // 一時ディレクトリのルートそのもの（/tmp など）にある設定は、テストや検証の
    // 漏洩・干渉を防ぐため親として拾わない。また一時ディレクトリ内から systemTmp を越えて探索しない。
    if (dir === systemTmp) {
      break;
    }

    if (existsSync(join(dir, ".specdojo", "specdojo.config.json"))) {
      return dir;
    }

    if (!firstGitDir && existsSync(join(dir, ".git"))) {
      firstGitDir = dir;
      // リポジトリ境界に到達した。.git より親の .specdojo は拾わない。
      break;
    }

    const parent = dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }

  if (firstGitDir) {
    return firstGitDir;
  }

  return current;
}

/** Default worktree directory beside the repository, derived from its directory name. */
export function defaultWorktreeBase(rootDir: string = specdojoRootDir()): string {
  return `../${basename(resolve(rootDir))}-worktrees`;
}

export function loadEnv(rootDir: string = specdojoRootDir()): void {
  // Load .env from the repository root if present.
  // Safe if missing.
  dotenv.config({ path: resolve(rootDir, ".env"), quiet: true });
}

export function defaultConfigPath(rootDir: string = specdojoRootDir()): string {
  return join(resolve(rootDir), ".specdojo", "specdojo.config.json");
}

// Join a project document path with the project's base_path, returning a repo-root-relative path.
// An empty/undefined base_path leaves the path unchanged (full backward compatibility).
function withBasePath(project: SpecDojoProjectConfig, relPath: string): string {
  const base = project.base_path?.trim();
  const rel = relPath.trim();
  // Repo-root-relative paths use `/` on every platform, as in the config file itself.
  return base ? posix.join(base, rel) : rel;
}

function withOptionalBasePath(
  project: SpecDojoProjectConfig,
  relPath: string | undefined,
): string | undefined {
  if (!relPath || !relPath.trim()) return undefined;
  return withBasePath(project, relPath);
}

// schedule と execution は project 直下の固定ディレクトリに置く。設定を省いても既定値へ
// 解決することで、登録簿だけを使う構成でも path 設定を書かずに始められる。戻り値は
// string のままなので、呼び出し側の扱いは変わらない。
export function getProjectSchedulePath(project: SpecDojoProjectConfig): string {
  return withBasePath(project, project.schedule_path?.trim() || "schedule");
}

export function getProjectExecutionPath(project: SpecDojoProjectConfig): string {
  return withBasePath(project, project.execution_path?.trim() || "execution");
}

// Timeline lives in a fixed cross-cutting directory under the project root, so an
// unset timeline_path falls back to "timeline" instead of disabling the command.
export function getProjectTimelinePath(project: SpecDojoProjectConfig): string {
  if (project.timeline_path !== undefined)
    warnDeprecated("timeline_path", "Use register epics and dashboard build.");
  return withBasePath(project, project.timeline_path?.trim() || "timeline");
}

export function getProjectMembersPath(project: SpecDojoProjectConfig): string | undefined {
  return withOptionalBasePath(project, project.members_path);
}

export function getProjectCatalogPath(project: SpecDojoProjectConfig): string | undefined {
  return withOptionalBasePath(project, project.catalog_path);
}

export function getProjectRolesPath(project: SpecDojoProjectConfig): string | undefined {
  return withOptionalBasePath(project, project.roles_path);
}

export function getProjectViewpointsPath(project: SpecDojoProjectConfig): string | undefined {
  return withOptionalBasePath(project, project.viewpoints_path);
}

export function getProjectRegisterPath(project: SpecDojoProjectConfig): string | undefined {
  return withOptionalBasePath(project, project.project_register_path);
}

export function getProjectRoutinesPath(project: SpecDojoProjectConfig): string | undefined {
  return withOptionalBasePath(project, project.routines_path);
}

export const DEFAULT_PLAYBOOK_PATH = "030-project-management/pm-orchestrator-playbook.md";

export function getProjectPlaybookPath(project: SpecDojoProjectConfig): string {
  return withBasePath(project, project.playbook_path?.trim() || DEFAULT_PLAYBOOK_PATH);
}

export function getProjectJobsPath(project: SpecDojoProjectConfig): string | undefined {
  return withOptionalBasePath(project, project.jobs_path);
}

export function getProjectContext(project: SpecDojoProjectConfig): string[] {
  return project.project_context === undefined
    ? [...DEFAULT_PROJECT_CONTEXT]
    : [...project.project_context];
}

export function getProjectRepos(project: SpecDojoProjectConfig): SpecDojoRepoConfig[] {
  return project.repos ? project.repos.map((repo) => ({ ...repo })) : [];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

const REPO_KEYS = new Set([
  "name",
  "path",
  "integration_branch",
  "preview_branch",
  "integration_strategy",
  "branch_template",
  "setup",
  "commit_types",
  "commit_subject_template",
  "merge_message_template",
  "commit_body",
  "commit_body_instructions",
  "rerun_commit",
]);
/** Upper bound of `repos[].commit_body_instructions`, which is copied into every executor prompt. */
export const COMMIT_BODY_INSTRUCTIONS_MAX_LENGTH = 4_000;
const REPO_SETUP_KEYS = new Set(["install", "build"]);
const EXTERNAL_PROJECT_KEYS = new Set(["path", "project_id", "source_url"]);

function validateCommitTypes(value: unknown, at: string): string[] {
  if (value === undefined) return [];
  if (!isRecord(value)) return [`${at} must be an object mapping item types to commit types`];
  return Object.entries(value).flatMap(([itemType, commitType]) =>
    typeof commitType === "string" && (VALID_COMMIT_TYPES as readonly string[]).includes(commitType)
      ? []
      : [`${at}.${itemType} must be one of: ${VALID_COMMIT_TYPES.join(", ")}`],
  );
}

export type ResolvedExternalProject = SpecDojoExternalProjectConfig & {
  alias: string;
  repoRoot: string;
};

/**
 * Resolve a configured external-project repository from the SpecDojo root. A linked worktree
 * resolves `path` from the main working tree root, because the sibling repository sits next to
 * the main checkout, not next to the task worktree.
 */
export function resolveExternalProjectRoot(
  rootDir: string,
  project: Pick<SpecDojoExternalProjectConfig, "path">,
): string {
  return resolve(repositoryIdentityRoot(rootDir), project.path);
}

function missingExternalProjectMessage(
  alias: string,
  project: SpecDojoExternalProjectConfig,
  repoRoot: string,
): string {
  return (
    `external_projects.${alias}.path "${project.path}" does not exist ` +
    `(project_id "${project.project_id}", resolved to ${repoRoot})`
  );
}

/** Require the directory only when an operation uses this external project. */
export function requireExternalProjectRoot(
  rootDir: string,
  alias: string,
  project: SpecDojoExternalProjectConfig,
): string {
  const repoRoot = resolveExternalProjectRoot(rootDir, project);
  if (!existsSync(repoRoot)) {
    throw new Error(missingExternalProjectMessage(alias, project, repoRoot));
  }
  if (!statSync(repoRoot).isDirectory()) {
    throw new Error(
      `external_projects.${alias}.path "${project.path}" is not a directory ` +
        `(project_id "${project.project_id}", resolved to ${repoRoot})`,
    );
  }
  return repoRoot;
}

const warnedMissingExternalProjects = new Set<string>();

/** Warn once per declaration and resolved path in this CLI process, even across config loads. */
function warnMissingExternalProjects(rootDir: string, config: SpecDojoConfig): void {
  for (const [alias, project] of Object.entries(config.external_projects ?? {})) {
    const repoRoot = resolveExternalProjectRoot(rootDir, project);
    if (existsSync(repoRoot)) continue;
    const message = missingExternalProjectMessage(alias, project, repoRoot);
    if (warnedMissingExternalProjects.has(message)) continue;
    warnedMissingExternalProjects.add(message);
    process.stderr.write(`WARN: ${message}. Operations using this external project will fail.\n`);
  }
}

/** Return external projects in configuration order, requiring every repository directory. */
export function resolveExternalProjects(
  rootDir: string,
  config: Pick<SpecDojoConfig, "external_projects">,
): ResolvedExternalProject[] {
  return Object.entries(config.external_projects ?? {}).map(([alias, project]) => ({
    alias,
    ...project,
    repoRoot: requireExternalProjectRoot(rootDir, alias, project),
  }));
}

/** Validate top-level `external_projects` declarations. */
export function validateExternalProjects(
  externalProjects: unknown,
  projectIds: readonly string[],
  rootDir: string,
): string[] {
  if (externalProjects === undefined) return [];
  if (!isRecord(externalProjects)) return ["external_projects must be an object"];

  const errors: string[] = [];
  for (const [alias, value] of Object.entries(externalProjects)) {
    const at = `external_projects.${alias}`;
    if (!REPO_NAME_PATTERN.test(alias)) {
      errors.push(
        `external project alias ${JSON.stringify(alias)} must match ${String(REPO_NAME_PATTERN)}`,
      );
    }
    if (projectIds.includes(alias)) {
      errors.push(`${at} collides with local project id "${alias}"`);
    }
    if (!isRecord(value)) {
      errors.push(`${at} must be an object with path and project_id`);
      continue;
    }
    for (const key of Object.keys(value).sort()) {
      if (!EXTERNAL_PROJECT_KEYS.has(key)) errors.push(`${at}: unknown key "${key}"`);
    }

    const path = value.path;
    if (typeof path !== "string" || path.trim().length === 0) {
      errors.push(`${at}.path must be a non-empty string`);
    } else if (isAbsolute(path)) {
      errors.push(`${at}.path must be relative to the SpecDojo root (got absolute "${path}")`);
    } else {
      const absolutePath = resolveExternalProjectRoot(rootDir, { path });
      if (existsSync(absolutePath) && !statSync(absolutePath).isDirectory()) {
        errors.push(`${at}.path "${path}" is not a directory (resolved to ${absolutePath})`);
      }
    }

    if (typeof value.project_id !== "string" || value.project_id.trim().length === 0) {
      errors.push(`${at}.project_id must be a non-empty string`);
    }
    if (
      value.source_url !== undefined &&
      (typeof value.source_url !== "string" || !/^https?:\/\/\S+$/.test(value.source_url))
    ) {
      errors.push(`${at}.source_url must be an http(s) URL without spaces`);
    }
  }
  return errors;
}

/** `repos[].commit_body` and `repos[].commit_body_instructions` (PJR-3KWM). */
function validateCommitBody(repo: Record<string, unknown>, at: string): string[] {
  const errors: string[] = [];
  if (repo.commit_body !== undefined && typeof repo.commit_body !== "boolean") {
    errors.push(`${at}.commit_body must be a boolean`);
  }
  const instructions = repo.commit_body_instructions;
  if (instructions === undefined) return errors;
  if (typeof instructions !== "string" || !instructions.trim()) {
    errors.push(`${at}.commit_body_instructions must be a non-empty string`);
  } else if (instructions.includes("\0")) {
    errors.push(`${at}.commit_body_instructions must not contain NUL`);
  } else if (instructions.length > COMMIT_BODY_INSTRUCTIONS_MAX_LENGTH) {
    errors.push(
      `${at}.commit_body_instructions must be at most ${COMMIT_BODY_INSTRUCTIONS_MAX_LENGTH} characters`,
    );
  }
  if (repo.commit_body !== true) {
    errors.push(`${at}.commit_body_instructions requires ${at}.commit_body: true`);
  }
  return errors;
}

/**
 * `repos[].preview_branch` (PJR-J0WP): a plain branch name outside the reserved families and
 * different from the repository's integration branch (guarded-push treats an omitted
 * `integration_branch` as `develop`).
 */
function validatePreviewBranch(
  repo: Record<string, unknown>,
  at: string,
  rootDir: string,
): string[] {
  const preview = repo.preview_branch;
  if (preview === undefined) return [];
  if (typeof preview !== "string" || preview.trim().length === 0 || preview !== preview.trim()) {
    return [`${at}.preview_branch must be a non-empty branch name without surrounding spaces`];
  }
  const integration =
    typeof repo.integration_branch === "string" && repo.integration_branch.trim()
      ? repo.integration_branch.trim()
      : "develop";
  if (preview === integration) {
    return [`${at}.preview_branch must differ from the integration branch (${integration})`];
  }
  if (isReservedPreviewBranch(preview)) {
    return [
      `${at}.preview_branch "${preview}" is reserved: main, master, develop, HEAD and ` +
        `main/, master/, develop/, release/, exec/, feature/, hotfix/, project/, refs/, tags/ branches ` +
        `cannot be preview branches`,
    ];
  }
  if (hasRefspecSyntax(preview) || !isValidBranchName(rootDir, preview)) {
    return [`${at}.preview_branch "${preview}" is not a valid Git branch name`];
  }
  return [];
}

/**
 * Validate `projects.<projectId>.repos`. Returns one message per problem (empty when valid) so
 * loadConfig can report every misconfigured repository at once. Missing directories are
 * allowed here and required only by operations that use them.
 */
export function validateProjectRepos(
  projectId: string,
  project: SpecDojoProjectConfig,
  projectIds: readonly string[],
  rootDir: string,
): string[] {
  const repos: unknown = project.repos;
  if (repos === undefined) return [];
  const where = `projects.${projectId}.repos`;
  if (!Array.isArray(repos)) return [`${where} must be an array`];

  const errors: string[] = [];
  const seen = new Map<string, number>();
  repos.forEach((repo: unknown, index) => {
    const at = `${where}[${index}]`;
    if (!isRecord(repo)) {
      errors.push(`${at} must be an object with name and path`);
      return;
    }
    for (const key of Object.keys(repo).sort()) {
      if (!REPO_KEYS.has(key)) errors.push(`${at}: unknown key "${key}"`);
    }
    errors.push(...validateCommitTypes(repo.commit_types, `${at}.commit_types`));
    for (const key of ["commit_subject_template", "merge_message_template"] as const) {
      errors.push(...validateCommitMessageTemplate(repo[key], `${at}.${key}`));
    }
    errors.push(...validateCommitBody(repo, at));
    if (
      repo.rerun_commit !== undefined &&
      !(RERUN_COMMIT_VALUES as readonly unknown[]).includes(repo.rerun_commit)
    ) {
      errors.push(
        `${at}.rerun_commit must be one of: ${RERUN_COMMIT_VALUES.join(", ")} when present`,
      );
    }

    errors.push(...validateBranchTemplate(repo.branch_template, `${at}.branch_template`, rootDir));

    const name = repo.name;
    if (typeof name !== "string" || !REPO_NAME_PATTERN.test(name)) {
      errors.push(
        `${at}.name must match ${String(REPO_NAME_PATTERN)} (got ${JSON.stringify(name)})`,
      );
    } else if (name === PROJECT_REPO_WORKTREE_DIRNAME) {
      errors.push(
        `${at}.name "${name}" is reserved: the project repository worktree uses ` +
          `<worktree_base>/<task-id>/${PROJECT_REPO_WORKTREE_DIRNAME}/`,
      );
    } else {
      const firstIndex = seen.get(name);
      if (firstIndex !== undefined) {
        errors.push(`${at}.name "${name}" duplicates ${where}[${firstIndex}].name`);
      } else {
        seen.set(name, index);
      }
      if (projectIds.includes(name)) {
        errors.push(
          `${at}.name "${name}" collides with project id "${name}"; ` +
            `"${name}:<...>" in targets would be ambiguous between a repository path and a doc id`,
        );
      }
    }

    const path = repo.path;
    if (typeof path !== "string" || path.trim().length === 0) {
      errors.push(`${at}.path must be a non-empty string`);
    } else if (isAbsolute(path)) {
      errors.push(`${at}.path must be relative to the SpecDojo root (got absolute "${path}")`);
    } else {
      const absolutePath =
        typeof name === "string" && REPO_NAME_PATTERN.test(name)
          ? resolveRepoRoot(rootDir, { name, path })
          : resolve(rootDir, path);
      if (existsSync(absolutePath) && !statSync(absolutePath).isDirectory()) {
        errors.push(`${at}.path "${path}" is not a directory (resolved to ${absolutePath})`);
      }
    }

    if (
      repo.integration_branch !== undefined &&
      !isOmittedOrNonEmptyString(repo.integration_branch)
    ) {
      errors.push(`${at}.integration_branch must be a non-empty string when present`);
    }

    errors.push(...validatePreviewBranch(repo, at, rootDir));

    if (
      repo.integration_strategy !== undefined &&
      repo.integration_strategy !== "merge" &&
      repo.integration_strategy !== "branch-only" &&
      repo.integration_strategy !== "ff"
    ) {
      errors.push(`${at}.integration_strategy must be "merge", "branch-only" or "ff" when present`);
    }

    const setup = repo.setup;
    if (setup !== undefined) {
      if (!isRecord(setup)) {
        errors.push(`${at}.setup must be an object ({ install?: boolean, build?: boolean })`);
      } else {
        for (const [key, value] of Object.entries(setup).sort(([a], [b]) => a.localeCompare(b))) {
          if (!REPO_SETUP_KEYS.has(key)) errors.push(`${at}.setup: unknown key "${key}"`);
          else if (typeof value !== "boolean") errors.push(`${at}.setup.${key} must be a boolean`);
        }
      }
    }
  });
  return errors;
}

const warnedMissingProjectRepos = new Set<string>();

/** Warn once per declaration and resolved path, after shared/local config validation. */
function warnMissingProjectRepos(
  rootDir: string,
  config: SpecDojoConfig,
  localPath?: string,
): void {
  const localNote = localPath ? ` with local overrides from ${localPath}` : "";
  for (const [projectId, project] of Object.entries(config.projects)) {
    for (const [index, repo] of (project.repos ?? []).entries()) {
      const repoRoot = resolveRepoRoot(rootDir, repo);
      if (existsSync(repoRoot)) continue;
      const message =
        `projects.${projectId}.repos[${index}].path "${repo.path}" does not exist ` +
        `(repository "${repo.name}", resolved to ${repoRoot})${localNote}`;
      if (warnedMissingProjectRepos.has(message)) continue;
      warnedMissingProjectRepos.add(message);
      process.stderr.write(`WARN: ${message}. Operations using this repository will fail.\n`);
    }
  }
}

export type { RepoQualifiedRef };

/**
 * Resolve a `targets` / `paths` value. Delegates to the shared parser in repo-ref.ts so exec,
 * catalog and authoring sources apply one `<repo>:<path>` rule.
 */
export function resolveRepoQualifiedRef(
  value: string,
  repos: readonly Pick<SpecDojoRepoConfig, "name">[],
): RepoQualifiedRef {
  return parseRepoRef(
    value,
    repos.map((repo) => repo.name),
  );
}

/**
 * Resolve a `<repo>:<path>` value to an absolute path under the declared repository. Returns
 * null for values that are not repository-qualified so callers keep their current handling.
 */
export function resolveRepoQualifiedPath(
  rootDir: string,
  project: SpecDojoProjectConfig,
  value: string,
): { repo: string; path: string; absolutePath: string } | null {
  const repos = getProjectRepos(project);
  const ref = resolveRepoQualifiedRef(value, repos);
  if (ref.kind !== "repo") return null;
  const repo = repos.find((candidate) => candidate.name === ref.repo);
  if (!repo) return null;
  return {
    repo: ref.repo,
    path: ref.path,
    absolutePath: resolve(requireRepoRoot(rootDir, repo), ref.path),
  };
}

export function loadMemberRoster(
  baseDir: string,
  project: SpecDojoProjectConfig,
): MemberRoster | null {
  const membersPath = getProjectMembersPath(project);
  let humanRoster: MemberRoster | undefined;
  let humanFullPath: string | undefined;
  if (membersPath) {
    humanFullPath = resolve(baseDir, membersPath);
    if (!existsSync(humanFullPath)) {
      throw new Error(`members_path not found: ${humanFullPath}`);
    }

    const parsed = readYamlFile(humanFullPath) as MemberRoster;
    if (!parsed || !Array.isArray(parsed.members)) {
      throw new Error(`Invalid members file: ${humanFullPath} (expected { members: [...] })`);
    }

    const legacyAgent = parsed.members.find((member) => member?.type === "agent");
    if (legacyAgent) {
      throw new Error(
        `Invalid members file: ${humanFullPath}: agent '${legacyAgent.nickname ?? "<unknown>"}' ` +
          `must be moved to ${resolve(baseDir, configuredAgentMembersPath(baseDir))}. ` +
          `Edit the files by hand to move agent members.`,
      );
    }
    validateMemberFile("pm-members.schema.yaml", humanFullPath, parsed);
    humanRoster = parsed;
  }

  const agentMembersPath = configuredAgentMembersPath(baseDir);
  const agentFullPath = resolve(baseDir, agentMembersPath);
  let agentRoster: AgentMemberRoster | undefined;
  if (existsSync(agentFullPath)) {
    agentRoster = readYamlFile(agentFullPath) as AgentMemberRoster;
    if (!agentRoster || !Array.isArray(agentRoster.members)) {
      throw new Error(`Invalid agent members file: ${agentFullPath} (expected { members: [...] })`);
    }
    const human = agentRoster.members.find((member) => member?.type === "human");
    if (human) {
      throw new Error(
        `Invalid agent members file: ${agentFullPath}: human '${human.nickname ?? "<unknown>"}' is not allowed`,
      );
    }
    validateMemberFile("agent-members.schema.yaml", agentFullPath, agentRoster);
    validateAgentAliases(agentFullPath, agentRoster);
  }

  if (!humanRoster && !agentRoster) return null;

  const membersWithSources = [
    ...(humanRoster?.members.map((member) => ({ member, source: humanFullPath as string })) ?? []),
    ...(agentRoster?.members.map((member) => ({ member, source: agentFullPath })) ?? []),
  ];
  const seen = new Map<string, string>();
  for (const { member, source } of membersWithSources) {
    const previousSource = seen.get(member.nickname);
    if (previousSource) {
      throw new Error(
        `Duplicate member nickname '${member.nickname}' across ${previousSource} and ${source}`,
      );
    }
    seen.set(member.nickname, source);
  }
  for (const alias of agentRoster?.aliases ?? []) {
    const previousSource = seen.get(alias.nickname);
    if (previousSource) {
      throw new Error(
        `Duplicate member or alias nickname '${alias.nickname}' across ${previousSource} and ${agentFullPath}`,
      );
    }
  }

  const members = membersWithSources.map(({ member }) => member);
  const aliases = agentRoster?.aliases;
  if (humanRoster) return { ...humanRoster, members, ...(aliases ? { aliases } : {}) };
  return { version: agentRoster?.version ?? 1, members, ...(aliases ? { aliases } : {}) };
}

function validateAgentAliases(path: string, roster: AgentMemberRoster): void {
  const members = new Map<string, ProjectMember>();
  for (const member of roster.members) {
    if (members.has(member.nickname)) {
      throw new Error(`Invalid agent members file: ${path}: duplicate member '${member.nickname}'`);
    }
    members.set(member.nickname, member);
  }

  const aliases = new Map<string, string>();
  for (const alias of roster.aliases ?? []) {
    if (members.has(alias.nickname)) {
      throw new Error(
        `Invalid agent alias '${alias.nickname}' in ${path}: name conflicts with a member`,
      );
    }
    if (aliases.has(alias.nickname)) {
      throw new Error(`Invalid agent alias '${alias.nickname}' in ${path}: duplicate alias name`);
    }
    aliases.set(alias.nickname, alias.alias_of);
  }

  const resolved = new Set<string>();
  const resolveAlias = (nickname: string, chain: string[]): void => {
    if (resolved.has(nickname)) return;
    const cycleStart = chain.indexOf(nickname);
    if (cycleStart >= 0) {
      const cycle = [...chain.slice(cycleStart), nickname].join(" -> ");
      throw new Error(`Invalid agent alias '${nickname}' in ${path}: alias cycle ${cycle}`);
    }

    const target = aliases.get(nickname);
    if (!target) return;
    const member = members.get(target);
    if (member) {
      if (member.disabled) {
        throw new Error(
          `Invalid agent alias '${nickname}' in ${path}: alias_of '${target}' resolves to a disabled member`,
        );
      }
      resolved.add(nickname);
      return;
    }
    if (!aliases.has(target)) {
      throw new Error(
        `Invalid agent alias '${nickname}' in ${path}: alias_of '${target}' does not resolve to a member`,
      );
    }
    resolveAlias(target, [...chain, nickname]);
    resolved.add(nickname);
  };

  for (const nickname of aliases.keys()) resolveAlias(nickname, []);
}

const Ajv2020 = Ajv2020Module.default;
const memberSchemaValidators = new Map<string, ValidateFunction>();

function readYamlFile(path: string): unknown {
  try {
    return load(readFileSync(path, "utf8"));
  } catch (error) {
    throw new Error(
      `Invalid YAML: ${path}: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}

function memberSchemaValidator(schemaName: string): ValidateFunction {
  const schemaDir = join(specdojoPackageRootDir(), "docs", "specdojo", "schemas", "v1");
  const cacheKey = `${schemaDir}/${schemaName}`;
  const cached = memberSchemaValidators.get(cacheKey);
  if (cached) return cached;
  const ajv = new Ajv2020({ allErrors: true, strict: false });
  ajv.addFormat("email", /^[^\s@]+@[^\s@]+\.[^\s@]+$/);
  for (const entry of ["exec-common.schema.yaml", "pm-members.schema.yaml"]) {
    if (entry === schemaName) continue;
    const path = join(schemaDir, entry);
    if (existsSync(path)) ajv.addSchema(readYamlFile(path) as object, entry);
  }
  const validator = ajv.compile(readYamlFile(join(schemaDir, schemaName)) as object);
  memberSchemaValidators.set(cacheKey, validator);
  return validator;
}

function validateMemberFile(schemaName: string, path: string, value: unknown): void {
  const validate = memberSchemaValidator(schemaName);
  if (validate(value)) return;
  const details = (validate.errors ?? [])
    .map((error) => `${error.instancePath || "/"} ${error.message ?? "is invalid"}`)
    .join("; ");
  throw new Error(`Schema validation failed: ${path}: ${details}`);
}

function configuredAgentMembersPath(baseDir: string): string {
  const configPath = resolve(baseDir, ".specdojo", "specdojo.config.json");
  if (!existsSync(configPath)) return DEFAULT_AGENT_MEMBERS_PATH;
  const parsed = JSON.parse(readFileSync(configPath, "utf8")) as Partial<SpecDojoConfig>;
  const configured = parsed.agent_members_path?.trim() || DEFAULT_AGENT_MEMBERS_PATH;
  assertProtectedAgentMembersPath(configured, configPath);
  return configured;
}

function assertProtectedAgentMembersPath(path: string, source: string): void {
  const normalized = path.replaceAll("\\", "/");
  if (
    isAbsolute(path) ||
    !normalized.startsWith(".specdojo/") ||
    normalized.includes("../") ||
    !/\.ya?ml$/i.test(normalized)
  ) {
    throw new Error(
      `Invalid agent_members_path in ${source}: expected a repository-relative YAML path under .specdojo/`,
    );
  }
}

export function assertValidActor(actor: string, roster: MemberRoster | null): void {
  if (!roster) return;
  const known = roster.members.map((m) => m.nickname);
  if (!known.includes(actor)) {
    throw new Error(
      `Unknown actor: "${actor}". Must be one of: ${known.join(", ")}\n` +
        `Register a human in members_path or an agent in agent_members_path before use.`,
    );
  }
}

// exec の記帳（claim・release など）の --by 用。名簿の人・agent に加え、登録簿と同じ
// RESERVED_REGISTER_ACTORS を受け付ける。grade の --by は agent 限定のため assertValidActor のまま。
export function assertValidExecActor(actor: string, roster: MemberRoster | null): void {
  if ((RESERVED_REGISTER_ACTORS as readonly string[]).includes(actor)) return;
  if (!roster) return;
  const known = roster.members.map((m) => m.nickname);
  if (known.includes(actor)) return;
  throw new Error(
    `Unknown actor: "${actor}". Must be one of: ${[...known, ...RESERVED_REGISTER_ACTORS].join(", ")}\n` +
      `Register a human in members_path or an agent in agent_members_path before use, or use a reserved actor.`,
  );
}

function isOmittedOrNonEmptyString(value: unknown): boolean {
  if (value === undefined) return true;
  return typeof value === "string" && value.trim().length > 0;
}

export const SYNC_BRANCH_KINDS = ["register", "exec-events"] as const;
export type SyncBranchKind = (typeof SYNC_BRANCH_KINDS)[number];

function isValidSyncConfig(sync: unknown): boolean {
  if (!isRecord(sync)) return false;
  if (Object.keys(sync).some((key) => !["enabled", "remote", "branches"].includes(key)))
    return false;
  if (sync.enabled !== undefined && typeof sync.enabled !== "boolean") return false;
  if (!isOmittedOrNonEmptyString(sync.remote)) return false;
  if (typeof sync.remote === "string" && !/^(?!-)[^\s:]+$/.test(sync.remote)) return false;
  if (sync.branches === undefined) return true;
  if (!isRecord(sync.branches)) return false;
  return Object.entries(sync.branches).every(
    ([kind, entry]) =>
      (SYNC_BRANCH_KINDS as readonly string[]).includes(kind) &&
      isRecord(entry) &&
      Object.keys(entry).every((key) => key === "branch") &&
      isOmittedOrNonEmptyString(entry.branch),
  );
}

/** True when the project publishes bookkeeping through `sync` or the legacy `register_sync`. */
export function isProjectSyncEnabled(project: SpecDojoProjectConfig | undefined): boolean {
  return Boolean(project?.sync?.enabled || project?.register_sync?.enabled);
}

function isValidProjectConfig(project: unknown): project is SpecDojoProjectConfig {
  if (!project || typeof project !== "object" || Array.isArray(project)) return false;

  const candidate = project as {
    schedule_path?: unknown;
    execution_path?: unknown;
    integration_branch?: unknown;
    project_context?: unknown;
    register_sync?: unknown;
    sync?: unknown;
  };
  // 省略は既定値へ解決するため許容する。ただし指定したうえでの空文字は、設定漏れと
  // 意図的な省略を区別できないため引き続き不正として扱う。
  if (!isOmittedOrNonEmptyString(candidate.schedule_path)) return false;
  if (!isOmittedOrNonEmptyString(candidate.execution_path)) return false;
  if (!isOmittedOrNonEmptyString(candidate.integration_branch)) return false;
  if (candidate.sync !== undefined) {
    if (candidate.register_sync !== undefined) return false;
    if (!isValidSyncConfig(candidate.sync)) return false;
  }
  if (candidate.register_sync !== undefined) {
    const sync = candidate.register_sync;
    if (!isRecord(sync)) return false;
    if (Object.keys(sync).some((key) => !["enabled", "branch", "remote"].includes(key)))
      return false;
    if (sync.enabled !== undefined && typeof sync.enabled !== "boolean") return false;
    if (!isOmittedOrNonEmptyString(sync.branch) || !isOmittedOrNonEmptyString(sync.remote))
      return false;
    if (typeof sync.remote === "string" && !/^(?!-)[^\s:]+$/.test(sync.remote)) return false;
  }
  if (
    candidate.project_context !== undefined &&
    (!Array.isArray(candidate.project_context) ||
      !candidate.project_context.every((ref) => typeof ref === "string" && ref.trim().length > 0))
  ) {
    return false;
  }
  return true;
}

export function loadConfig(configRootDir: string = specdojoRootDir()): ConfigLoadResult {
  loadEnv(configRootDir);

  const configPath = defaultConfigPath(configRootDir);
  if (!existsSync(configPath)) {
    return { configPath, config: null };
  }

  const raw = readFileSync(configPath, "utf8");
  const parsed = JSON.parse(raw) as SpecDojoConfig;

  if (!parsed || parsed.version !== 1 || typeof parsed.projects !== "object") {
    throw new Error(
      `Invalid .specdojo/specdojo.config.json: expected { version: 1, projects: { ... } }`,
    );
  }

  if (parsed.agent_members_path !== undefined) {
    if (!isOmittedOrNonEmptyString(parsed.agent_members_path)) {
      throw new Error(
        `Invalid .specdojo/specdojo.config.json: agent_members_path must be a non-empty string`,
      );
    }
    assertProtectedAgentMembersPath(parsed.agent_members_path, configPath);
  }

  if (
    parsed.kata_authority !== undefined &&
    (typeof parsed.kata_authority !== "string" ||
      !KATA_AUTHORITY_PATTERN.test(parsed.kata_authority))
  ) {
    throw new Error(
      `Invalid .specdojo/specdojo.config.json: kata_authority must match ${KATA_AUTHORITY_PATTERN}`,
    );
  }

  if (parsed.kata_locale !== undefined && !isKataLocale(parsed.kata_locale)) {
    throw new Error(invalidKataLocaleMessage(parsed.kata_locale, ".specdojo/specdojo.config.json"));
  }

  for (const [projectId, project] of Object.entries(parsed.projects)) {
    if (project?.timeline_path !== undefined)
      warnDeprecated("timeline_path", "Use register epics and dashboard build.");
    if (!isValidProjectConfig(project)) {
      throw new Error(
        `Invalid .specdojo/specdojo.config.json: projects.${projectId} must omit ` +
          `schedule_path/execution_path/integration_branch or set them to non-empty strings, ` +
          `project_context must be a string[] when present, register_sync must contain only ` +
          `enabled (boolean), branch and remote (non-empty strings), and sync must contain only ` +
          `enabled (boolean), remote (non-empty string) and branches.{register,exec-events}.branch ` +
          `(non-empty strings); sync and register_sync cannot be set together`,
      );
    }
  }

  const projectIds = Object.keys(parsed.projects);
  const rootDir = dirname(dirname(configPath));
  // The local config layers are read after the shared one and may change only allowlisted keys
  // (PJR-NC9R, PJR-QX7H). The merged result goes through the same validation as the shared config.
  const localLayers = readLocalConfigs(rootDir);
  const applied =
    localLayers.length > 0
      ? applyLocalConfigs(parsed, localLayers, REPO_KEYS)
      : { config: parsed, overrides: [], overrideOrigins: [] };
  const effective = applied.config;
  const localDescription =
    localLayers.length > 0 ? localLayers.map((layer) => layer.path).join(", ") : undefined;
  const repoErrors = projectIds
    .sort()
    .flatMap((projectId) => [
      ...validateCommitTypes(
        effective.projects[projectId].commit_types,
        `projects.${projectId}.commit_types`,
      ),
      ...validateProjectRepos(projectId, effective.projects[projectId], projectIds, rootDir),
    ]);
  const externalProjectErrors = validateExternalProjects(
    effective.external_projects,
    projectIds,
    rootDir,
  );
  const configErrors = [
    ...repoErrors,
    ...externalProjectErrors,
    ...validateReferences(rootDir, effective),
  ];
  if (configErrors.length > 0) {
    const localNote = localDescription ? ` with local overrides from ${localDescription}` : "";
    throw new Error(
      `Invalid .specdojo/specdojo.config.json (${configPath}${localNote}):\n` +
        configErrors.map((message) => `  - ${message}`).join("\n"),
    );
  }

  warnMissingExternalProjects(rootDir, effective);
  warnMissingProjectRepos(rootDir, effective, localDescription);

  return localLayers.length > 0
    ? {
        configPath,
        config: effective,
        localConfigPath: localLayers.at(-1)!.path,
        localConfigFiles: localLayers.map(({ path, source }) => ({ path, source })),
        localOverrides: applied.overrides,
        localOverrideOrigins: applied.overrideOrigins,
        ...(applied.syncWorktreeRoot
          ? {
              syncWorktreeRoot: applied.syncWorktreeRoot,
              syncWorktreeRootOrigin: applied.syncWorktreeRootOrigin,
            }
          : {}),
      }
    : { configPath, config: parsed };
}

export function writeConfig(config: SpecDojoConfig): void {
  const configPath = defaultConfigPath();
  mkdirSync(dirname(configPath), { recursive: true });
  writeFileSync(configPath, JSON.stringify(config, null, 2) + "\n", "utf8");
}

// Resolve the repo-root-relative paths whose generated/ outputs must stay untracked.
// members/roles/viewpoints are single files, so they never hold a generated/ directory.
export function projectGitignoreLayout(project: SpecDojoProjectConfig): ProjectGitignoreLayout {
  const projectPaths = [
    getProjectCatalogPath(project),
    getProjectSchedulePath(project),
    getProjectExecutionPath(project),
    getProjectTimelinePath(project),
    getProjectRegisterPath(project),
    getProjectRoutinesPath(project),
    getProjectJobsPath(project),
  ].filter((path): path is string => path !== undefined);
  return {
    basePath: project.base_path,
    projectPaths,
    executionPath: getProjectExecutionPath(project),
  };
}

function writeGitignoreForConfig(config: SpecDojoConfig, dryRun: boolean): void {
  const layouts = Object.keys(config.projects)
    .sort()
    .map((id) => projectGitignoreLayout(config.projects[id]));
  const result = ensureGitignore(specdojoRootDir(), gitignorePatternsForLayouts(layouts), {
    dryRun,
  });
  process.stdout.write(formatGitignoreReport(result, dryRun));
  const attributes = ensureGitattributes(specdojoRootDir(), { dryRun });
  process.stdout.write(formatGitattributesReport(attributes, dryRun));
}

export function registerConfigCommands(program: Command): void {
  const cfg = program
    .command("config")
    .description("Config helpers (.specdojo/specdojo.config.json)");

  cfg
    .command("init")
    .description(
      "Create .specdojo/specdojo.config.json template (does not overwrite existing) " +
        "and initialize .gitignore, .gitattributes and markdownlint settings",
    )
    .option(
      "--dry-run",
      "Show the planned config, .gitignore, .gitattributes and markdownlint settings without writing",
      false,
    )
    .action((opts: { dryRun?: boolean }) => {
      const rootDir = specdojoRootDir();
      if (resolve(rootDir) === resolve(tmpdir())) {
        throw new Error(
          "Refusing to initialize specdojo configuration directly under temporary directory root.",
        );
      }
      const dryRun = !!opts.dryRun;
      const { configPath, config } = loadConfig(rootDir);
      ensureMarkdownlintConfig(rootDir, dryRun);
      if (config) {
        process.stdout.write(`Already exists: ${configPath}\n`);
        writeGitignoreForConfig(config, dryRun);
        return;
      }
      const worktreeBase = defaultWorktreeBase();
      const template: SpecDojoConfig = {
        version: 1,
        current_project: "prj-0001",
        projects: {
          "prj-0001": {
            base_path: "docs/ja/projects/prj-0001",
            project_register_path: "controls/project-register",
            project_context: ["prj-overview"],
            run: {
              worktree_base: worktreeBase,
            },
          },
        },
      };
      if (dryRun) {
        process.stdout.write(`Would create (dry-run): ${configPath}\n`);
      } else {
        writeConfig(template);
        process.stdout.write(`Created: ${configPath}\n`);
      }
      writeGitignoreForConfig(template, dryRun);
      if (dryRun) return;
      process.stdout.write(
        "Next steps:\n" +
          "  1. Keep this repository beside the product repository as app1-specdojo/.\n" +
          `  2. Review the project ID and paths; worktrees default to ${worktreeBase}.\n` +
          "  3. Optional agent setup: npx specdojo config scaffold --provider <name>\n" +
          "  4. Create a register: npx specdojo register scaffold --project prj-0001\n" +
          `  5. Before using catalog or schedule, add the required paths: ${SPECDOJO_CONFIG_REFERENCE_URL}\n` +
          '  6. To let tasks change the product repository, declare it under "repos" ' +
          '(e.g. { "name": "app1", "path": "../app1" }) and write targets/paths as app1:<path>.\n',
      );
    });

  cfg
    .command("show")
    .description(
      "Show the effective repos and which values come from .specdojo/specdojo.local.config.json",
    )
    .option("--project <projectId>", "Show only one project")
    .action((opts: { project?: string }) => {
      try {
        process.stdout.write(formatConfigShow(loadConfig(), opts.project));
      } catch (error) {
        process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
        process.exitCode = 1;
      }
    });

  cfg
    .command("scaffold")
    .description(
      "Scaffold provider settings, review viewpoints, a VS Code multi-root workspace, Git hooks, a GitHub Actions workflow, or Slidev",
    )
    .option(
      "--provider <name>",
      "Provider template to copy (claude|codex|copilot|opencode|antigravity)",
    )
    .option(
      "--viewpoints",
      "Generate the project's review viewpoints overlay at viewpoints_path (extends specdojo:pm-review-viewpoints)",
      false,
    )
    .option(
      "--workspace",
      "Generate VS Code multi-root workspace (<project-id>.code-workspace) from repos config",
      false,
    )
    .option("--lefthook", "Generate pre-commit and pre-push hooks for SpecDojo repositories", false)
    .option(
      "--protect-main",
      "With --lefthook, also reject pushes to refs/heads/main in the pre-push hook",
      false,
    )
    .option(
      "--github-actions",
      "Generate a GitHub Actions workflow for the credential scan and run record layout check",
      false,
    )
    .option("--slidev", "Set up Slidev and formatting for kata", false)
    .option(
      "--project <id>",
      "Target project ID for --workspace and --viewpoints (defaults to current_project)",
    )
    .option("--force", "Overwrite existing files", false)
    .option("--dry-run", "Show planned files without writing", false)
    .addOption(
      new Option("--global", "Unsupported user-level settings option").default(false).hideHelp(),
    )
    .action(async (opts) => {
      try {
        if (opts.global) throw new Error(GLOBAL_SCAFFOLD_UNSUPPORTED_MESSAGE);
        if (
          !opts.provider &&
          !opts.viewpoints &&
          !opts.workspace &&
          !opts.lefthook &&
          !opts.githubActions &&
          !opts.slidev
        ) {
          throw new Error(
            "Specify --provider <name>, --viewpoints, --workspace, --lefthook, --github-actions, or --slidev to scaffold.",
          );
        }
        if (opts.protectMain && !opts.lefthook) {
          throw new Error("--protect-main requires --lefthook");
        }
        if (opts.provider) {
          await runProviderScaffold(String(opts.provider), {
            packageRoot: specdojoPackageRootDir(),
            repoRoot: specdojoRootDir(),
            force: !!opts.force,
            dryRun: !!opts.dryRun,
            global: !!opts.global,
          });
        }
        if (opts.viewpoints) {
          runViewpointsScaffold({
            projectId: opts.project ? String(opts.project) : undefined,
            force: !!opts.force,
            dryRun: !!opts.dryRun,
          });
        }
        if (opts.workspace) {
          await runWorkspaceScaffold({
            repoRoot: specdojoRootDir(),
            projectId: opts.project ? String(opts.project) : undefined,
            force: !!opts.force,
            dryRun: !!opts.dryRun,
          });
        }
        if (opts.lefthook) {
          const { configPath, config } = loadConfig();
          if (!config) {
            throw new Error(`No config found: ${configPath}. Run specdojo config init first.`);
          }
          await runLefthookScaffold({
            packageRoot: specdojoPackageRootDir(),
            repoRoot: specdojoRootDir(),
            config,
            slidevKataPatterns: opts.slidev ? SLIDEV_KATA_PATTERNS : [],
            protectMain: !!opts.protectMain,
            force: !!opts.force,
            dryRun: !!opts.dryRun,
          });
        }
        if (opts.githubActions) {
          const { configPath, config } = loadConfig();
          if (!config) {
            throw new Error(`No config found: ${configPath}. Run specdojo config init first.`);
          }
          await runGithubActionsScaffold({
            packageRoot: specdojoPackageRootDir(),
            repoRoot: specdojoRootDir(),
            config,
            force: !!opts.force,
            dryRun: !!opts.dryRun,
          });
        }
        if (opts.slidev) {
          await runSlidevScaffold({ repoRoot: specdojoRootDir(), dryRun: !!opts.dryRun });
        }
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        process.stderr.write(`${message}\n`);
        process.exitCode = 1;
      }
    });
}

export function registerProjectCommands(program: Command): Command {
  const pj = program.command("project").description("Project registry commands");

  pj.command("list")
    .description("List projects from .specdojo/specdojo.config.json")
    .action(() => {
      const { configPath, config } = loadConfig();
      if (!config) {
        process.stdout.write(`No config found: ${configPath}\n`);
        process.stdout.write(`Run: specdojo config init\n`);
        process.exitCode = 1;
        return;
      }

      const entries = Object.entries(config.projects).sort((a, b) => a[0].localeCompare(b[0]));
      if (entries.length === 0) {
        process.stdout.write(`No projects in ${configPath}\n`);
        return;
      }

      for (const [id, project] of entries) {
        const schedulePath = getProjectSchedulePath(project);
        const executionPath = getProjectExecutionPath(project);
        const suffix = executionPath ? `\t${executionPath}` : "";
        process.stdout.write(`${id}\t${schedulePath}${suffix}\n`);
      }
    });
  return pj;
}
