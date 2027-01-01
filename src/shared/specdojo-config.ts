import { warnDeprecated } from "./deprecation.js";
import { validateReferences } from "./reference-directories.js";
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, isAbsolute, join, resolve } from "node:path";
import { isValidBranchName, validateBranchTemplate } from "./branch-template.js";
import { expandShortPathNames } from "./comparable-path.js";
import { hasRefspecSyntax, isReservedPreviewBranch } from "./preview-branch.js";
import { parseRepoRef, REPO_NAME_PATTERN, type RepoQualifiedRef } from "./repo-ref.js";
import { isRepositoryName, REPOSITORY_NAME_PATTERN } from "./repository-name.js";
import { VALID_COMMIT_TYPES } from "./commit-types.js";
import { validateCommitMessageTemplate } from "./commit-message-template.js";
import {
  DEFAULT_KATA_LOCALE,
  invalidKataLocaleMessage,
  isKataLocale,
  type KataLocale,
} from "./kata-locale.js";
import {
  DEFAULT_OUTPUT_LOCALE,
  invalidOutputLocaleMessage,
  isOutputLocale,
  type OutputLocale,
} from "./output-locale.js";
import {
  applyLocalConfigs,
  readLocalConfigs,
  repositoryIdentityRoot,
  rosterNicknames,
  unknownUserNicknameMessage,
  type LocalConfigApplication,
  type LocalConfigFileSource,
  type LocalConfigOrigin,
  type LocalConfigOverride,
} from "./local-config.js";
import { getProjectMembersPath, getProjectRepos } from "./specdojo-project-paths.js";
import { validateEvidenceConfig, type SpecDojoEvidenceConfig } from "./evidence-exclude.js";
import { validateFinalizeConfig, type SpecDojoFinalizeConfig } from "./finalize-config.js";
import { validateLogRetentionConfig } from "./run-log-retention.js";
import { removedRegisterSyncMessage } from "./register-sync-removal.js";
import {
  assertProtectedAgentMembersPath,
  loadMemberRoster,
  type MemberRoster,
} from "./specdojo-members.js";
import {
  validateCoordinatorDeclarations,
  type SpecDojoCoordinatedByConfig,
  type SpecDojoCoordinatorConfig,
} from "./coordinator-config.js";

export type { SpecDojoCoordinatedByConfig, SpecDojoCoordinatorConfig };

// The project path accessors, the member roster, and the config/project commands live in
// separate modules; re-export them so existing imports from this module keep working.
export {
  DEFAULT_PLAYBOOK_PATH,
  DEFAULT_PROJECT_CONTEXT,
  getProjectCatalogPath,
  getProjectContext,
  getProjectExecutionPath,
  getProjectJobsPath,
  getProjectMembersPath,
  getProjectPlaybookPath,
  getProjectRegisterPath,
  getProjectRepos,
  getProjectRolesPath,
  getProjectRoutinesPath,
  getProjectSchedulePath,
  getProjectTimelinePath,
  getProjectViewpointsPath,
} from "./specdojo-project-paths.js";
export {
  assertRegisterActorMayPerform,
  type RegisterActorOperation,
  assertValidActor,
  assertValidExecActor,
  DEFAULT_AGENT_MEMBERS_PATH,
  loadMemberRoster,
  RESERVED_REGISTER_ACTORS,
  resolveAgentMember,
  resolveRegisterActor,
  type AgentAlias,
  type AgentMode,
  type AgentProvider,
  type MemberRoster,
  type ProjectMember,
} from "./specdojo-members.js";
export {
  projectGitignoreLayout,
  registerConfigCommands,
  registerProjectCommands,
} from "./specdojo-config-commands.js";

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
  /**
   * Days after which the untracked run logs and metrics of a closed item are removed from this
   * machine at the start of `exec run`. Defaults to 7; false keeps them.
   */
  log_retention_days?: number | false;
};

/** Default IANA time zone for register date derivation when run.register_date_timezone is unset. */
export const DEFAULT_REGISTER_DATE_TIMEZONE = "UTC";

/** 案内する画面（設定ができる前の `config init` とその誤り）はどの設定でも英語のため、英語版を示す。 */
export const SPECDOJO_CONFIG_REFERENCE_URL =
  "https://docs.specdojo.org/en/specdojo/references/specdojo-config-reference.html";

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
   * `execution/exec/events/`; `branches.routine` names the unmerged occurrence lease store,
   * and its `-reports` sibling carries daily report snapshots (PJR-EKTN). The single-branch
   * `register_sync` that preceded it was removed in 0.19.0 and stops config loading (PJR-0FSB).
   */
  sync?: {
    enabled?: boolean;
    remote?: string;
    /** Limit of one Git command that communicates with the remote (PJR-APTB, PJR-9S0T). */
    fetch_timeout_seconds?: number;
    branches?: Partial<Record<SyncBranchKind, { branch?: string }>>;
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
  /** How the evidence of deliverables (`evidence_refs`) is hashed (PJR-10A1). */
  evidence?: SpecDojoEvidenceConfig;
  /** How strictly the completion of a human finalize task reads the judgement of its result. */
  finalize?: SpecDojoFinalizeConfig;
  run?: SpecDojoRunConfig;
  /** Projects this coordinator project manages (PJR-QYGZ). Read by `coordinator collect`. */
  coordinator?: SpecDojoCoordinatorConfig;
  /** The coordinator project that manages this project (PJR-QYGZ). */
  coordinated_by?: SpecDojoCoordinatedByConfig;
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
  /** Product work branch name. Defaults to feature/{topic}. */
  branch_template?: string;
  setup?: SpecDojoRepoSetup;
  /**
   * The repository is not public. exec then leaves its content out of the run records, which are
   * committed to the project repository. Defaults to false (records are unchanged).
   */
  private?: boolean;
  /** Mapping from register item types to Conventional Commits types for this repository. */
  commit_types?: Record<string, string>;
  /** Subject of product commits. Defaults to {type}({scope}): {title}. */
  commit_subject_template?: string;
  /**
   * Source of `{title}` in product commit subjects (PJR-5VSS). `change` (default) uses the
   * executor-reported summary of the run's change; `item` always uses the register item title.
   */
  commit_subject_source?: SpecDojoCommitSubjectSource;
  /**
   * Product merge message, with an automatic Refs trailer. Defaults to
   * Merge branch '{branch}' into {target}.
   */
  merge_message_template?: string;
  /**
   * Put the executor-reported reason and summary of the change into the body of product commits
   * (PJR-3KWM). Defaults to true; false keeps the body as the `Refs:` trailer only.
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

/** Values of `repos[].commit_subject_source`. */
export const COMMIT_SUBJECT_SOURCE_VALUES = ["change", "item"] as const;
export type SpecDojoCommitSubjectSource = (typeof COMMIT_SUBJECT_SOURCE_VALUES)[number];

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

export type SpecDojoConfig = {
  version: 1;
  current_project?: string;
  /** Repository-wide authority used by locally authored kata. */
  kata_authority?: string;
  /** Language of the kata resolved from SpecDojo (`ja` when omitted). */
  kata_locale?: KataLocale;
  /** Language of the text and documents the CLI writes (`ja` when omitted). */
  output_locale?: OutputLocale;
  /**
   * Name recorded as `origin_repository` when filing to another repository's register, instead of
   * the directory name. Lets a private repository choose a name that may be published.
   */
  repository_name?: string;
  /** Repository-wide protected agent registry. Must stay under .specdojo/. */
  agent_members_path?: string;
  projects: Record<string, SpecDojoProjectConfig>;
  /** External project registers delegated to the SpecDojo installation in another repository. */
  external_projects?: Record<string, SpecDojoExternalProjectConfig>;
  /** Read-only directories for the interactive orchestrator; never exec targets. */
  references?: Record<string, SpecDojoReferenceConfig>;
};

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

/** `readConfigUnvalidated` で読んだ設定も受けるため、知らない言語は既定の言語とみなす。 */
export function getOutputLocale(config: SpecDojoConfig | null): OutputLocale {
  const locale: unknown = config?.output_locale;
  return isOutputLocale(locale) ? locale : DEFAULT_OUTPUT_LOCALE;
}

/**
 * Project a command works on: `--project`, `SPECDOJO_PROJECT`, `current_project`, then the first
 * entry of `projects`. Returns an empty string when none of them names a project.
 */
export function selectConfigProjectId(
  config: Pick<SpecDojoConfig, "current_project" | "projects"> | null,
  projectOption?: string,
): string {
  return (
    projectOption?.trim() ||
    process.env.SPECDOJO_PROJECT?.trim() ||
    config?.current_project?.trim() ||
    Object.keys(config?.projects ?? {})[0] ||
    ""
  );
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
  /** Nickname of the person using this checkout, from the local config's `user.nickname`. */
  userNickname?: string;
};

/** Whether a human roster exists yet. An existing empty or unreadable roster still needs validation. */
export function configHasMemberRoster(rootDir: string, config: SpecDojoConfig): boolean {
  return Object.values(config.projects).some((project) => {
    const path = getProjectMembersPath(project);
    return path !== undefined && existsSync(resolve(rootDir, path));
  });
}

/**
 * Human nicknames and aliases of every project's member roster (`members_path`) in `config`.
 * A roster that cannot be read is skipped here; the commands that use it report the error.
 */
export function configRosterNicknames(rootDir: string, config: SpecDojoConfig): Set<string> {
  const rosters: Array<MemberRoster | null> = [];
  for (const project of Object.values(config.projects)) {
    try {
      rosters.push(loadMemberRoster(rootDir, project));
    } catch {
      // 読めない名簿は、それを使うコマンドが誤りを示す。
    }
  }
  return rosterNicknames(rosters);
}

export function specdojoRootDir(startDir: string = process.cwd()): string {
  const current = resolve(startDir);
  // Windows の一時ディレクトリは短い名前（`RUNNER~1`）で届くことがあるため、同じ形に直して比べる。
  const systemTmp = expandShortPathNames(resolve(tmpdir()));

  let dir = current;
  let firstGitDir: string | null = null;

  while (true) {
    // 一時ディレクトリのルートそのもの（/tmp など）にある設定は、テストや検証の
    // 漏洩・干渉を防ぐため親として拾わない。また一時ディレクトリ内から systemTmp を越えて探索しない。
    if (expandShortPathNames(dir) === systemTmp) {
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

export function defaultConfigPath(rootDir: string = specdojoRootDir()): string {
  return join(resolve(rootDir), ".specdojo", "specdojo.config.json");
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
  "private",
  "commit_types",
  "commit_subject_template",
  "commit_subject_source",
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
  // PJR-7VTQ: commit_body defaults to true, so only an explicit false contradicts the rules.
  if (repo.commit_body === false) {
    errors.push(`${at}.commit_body_instructions cannot be used with ${at}.commit_body: false`);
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
      repo.commit_subject_source !== undefined &&
      !(COMMIT_SUBJECT_SOURCE_VALUES as readonly unknown[]).includes(repo.commit_subject_source)
    ) {
      errors.push(
        `${at}.commit_subject_source must be one of: ${COMMIT_SUBJECT_SOURCE_VALUES.join(", ")} when present`,
      );
    }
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

    if (repo.private !== undefined && typeof repo.private !== "boolean") {
      errors.push(`${at}.private must be a boolean`);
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

function isOmittedOrNonEmptyString(value: unknown): boolean {
  if (value === undefined) return true;
  return typeof value === "string" && value.trim().length > 0;
}

export const SYNC_BRANCH_KINDS = ["register", "exec-events", "routine"] as const;
export type SyncBranchKind = (typeof SYNC_BRANCH_KINDS)[number];

/** `sync.fetch_timeout_seconds` の既定。遅い回線の初回の取り込みでも普通は当たらない長さ。 */
export const DEFAULT_SYNC_FETCH_TIMEOUT_SECONDS = 600;
/** 設定できる最大（1 日）。Node.js のタイマーが扱える範囲に収める。 */
const MAX_SYNC_FETCH_TIMEOUT_SECONDS = 86_400;
const SYNC_KEYS: readonly string[] = ["enabled", "remote", "fetch_timeout_seconds", "branches"];

function isValidSyncConfig(sync: unknown): boolean {
  if (!isRecord(sync)) return false;
  if (Object.keys(sync).some((key) => !SYNC_KEYS.includes(key))) return false;
  const timeout = sync.fetch_timeout_seconds;
  if (timeout !== undefined) {
    if (typeof timeout !== "number" || !Number.isInteger(timeout)) return false;
    if (timeout < 1 || timeout > MAX_SYNC_FETCH_TIMEOUT_SECONDS) return false;
  }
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

/** True when the project publishes bookkeeping through `sync`. */
export function isProjectSyncEnabled(project: SpecDojoProjectConfig | undefined): boolean {
  return Boolean(project?.sync?.enabled);
}

function isValidProjectConfig(project: unknown): project is SpecDojoProjectConfig {
  if (!project || typeof project !== "object" || Array.isArray(project)) return false;

  const candidate = project as {
    schedule_path?: unknown;
    execution_path?: unknown;
    integration_branch?: unknown;
    project_context?: unknown;
    sync?: unknown;
  };
  // 省略は既定値へ解決するため許容する。ただし指定したうえでの空文字は、設定漏れと
  // 意図的な省略を区別できないため引き続き不正として扱う。
  if (!isOmittedOrNonEmptyString(candidate.schedule_path)) return false;
  if (!isOmittedOrNonEmptyString(candidate.execution_path)) return false;
  if (!isOmittedOrNonEmptyString(candidate.integration_branch)) return false;
  if (candidate.sync !== undefined && !isValidSyncConfig(candidate.sync)) return false;
  if (
    candidate.project_context !== undefined &&
    (!Array.isArray(candidate.project_context) ||
      !candidate.project_context.every((ref) => typeof ref === "string" && ref.trim().length > 0))
  ) {
    return false;
  }
  return true;
}

function parseConfigJson(configPath: string): SpecDojoConfig {
  const raw = readFileSync(configPath, "utf8");
  try {
    return JSON.parse(raw) as SpecDojoConfig;
  } catch (error) {
    // JSON.parse の文は元の内容を改行ごと引くことがあるため、1 行にする。
    const reason = (error instanceof Error ? error.message : String(error)).replace(/\s+/gu, " ");
    throw new Error(`Invalid .specdojo/specdojo.config.json (${configPath}): ${reason}`, {
      cause: error,
    });
  }
}

export function loadConfig(configRootDir: string = specdojoRootDir()): ConfigLoadResult {
  const configPath = defaultConfigPath(configRootDir);
  if (!existsSync(configPath)) {
    return { configPath, config: null };
  }

  const parsed = parseConfigJson(configPath);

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

  if (parsed.output_locale !== undefined && !isOutputLocale(parsed.output_locale)) {
    throw new Error(
      invalidOutputLocaleMessage(parsed.output_locale, ".specdojo/specdojo.config.json"),
    );
  }

  if (parsed.repository_name !== undefined && !isRepositoryName(parsed.repository_name)) {
    throw new Error(
      `Invalid .specdojo/specdojo.config.json: repository_name must match ${REPOSITORY_NAME_PATTERN}`,
    );
  }

  for (const [projectId, project] of Object.entries(parsed.projects)) {
    const legacyRegisterSync = isRecord(project)
      ? (project as Record<string, unknown>).register_sync
      : undefined;
    if (legacyRegisterSync !== undefined) {
      throw new Error(
        `Invalid .specdojo/specdojo.config.json: ` +
          removedRegisterSyncMessage(
            `projects.${projectId}`,
            legacyRegisterSync,
            parsed.output_locale,
          ),
      );
    }
    if (project?.timeline_path !== undefined)
      warnDeprecated("timeline_path", "Use register epics and dashboard build.");
    if (!isValidProjectConfig(project)) {
      throw new Error(
        `Invalid .specdojo/specdojo.config.json: projects.${projectId} must omit ` +
          `schedule_path/execution_path/integration_branch or set them to non-empty strings, ` +
          `project_context must be a string[] when present, and sync must contain only ` +
          `enabled (boolean), remote (non-empty string), fetch_timeout_seconds (integer from 1 to ` +
          `${MAX_SYNC_FETCH_TIMEOUT_SECONDS}) and branches.{register,exec-events,routine}.branch ` +
          `(non-empty strings)`,
      );
    }
  }

  const projectIds = Object.keys(parsed.projects);
  const rootDir = dirname(dirname(configPath));
  // The local config layers are read after the shared one and may change only allowlisted keys
  // (PJR-NC9R, PJR-QX7H). The merged result goes through the same validation as the shared config.
  const localLayers = readLocalConfigs(rootDir);
  const applied: LocalConfigApplication =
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
  const evidenceErrors = projectIds.flatMap((projectId) => {
    const { evidence, repos } = effective.projects[projectId];
    const repoNames = Array.isArray(repos) ? repos.map((repo) => repo?.name) : [];
    return validateEvidenceConfig(projectId, evidence, repoNames);
  });
  const finalizeErrors = projectIds.flatMap((projectId) =>
    validateFinalizeConfig(projectId, effective.projects[projectId].finalize),
  );
  const logRetentionErrors = projectIds.flatMap((projectId) =>
    validateLogRetentionConfig(projectId, effective.projects[projectId].run),
  );
  const externalProjectErrors = validateExternalProjects(
    effective.external_projects,
    projectIds,
    rootDir,
  );
  const coordinatorScope = {
    projectIds,
    externalAliases: isRecord(effective.external_projects)
      ? Object.keys(effective.external_projects)
      : [],
  };
  const coordinatorErrors = projectIds.flatMap((projectId) =>
    validateCoordinatorDeclarations(
      projectId,
      effective.projects[projectId] as Record<string, unknown>,
      coordinatorScope,
    ),
  );
  // 名簿がまだ無い間は init で保存した名前を使い、名簿ができたら人の nickname・別名と照合する。
  const nicknameError =
    applied.userNickname !== undefined && configHasMemberRoster(rootDir, effective)
      ? unknownUserNicknameMessage(applied.userNickname, configRosterNicknames(rootDir, effective))
      : undefined;
  const configErrors = [
    ...repoErrors,
    ...evidenceErrors,
    ...finalizeErrors,
    ...logRetentionErrors,
    ...externalProjectErrors,
    ...coordinatorErrors,
    ...validateReferences(rootDir, effective),
    ...(nicknameError ? [nicknameError] : []),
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
        ...(applied.userNickname !== undefined ? { userNickname: applied.userNickname } : {}),
      }
    : { configPath, config: parsed };
}

/**
 * The shared config read without validation or local overrides, for diagnostics (`doctor`,
 * `notice list`) that still point at the cause and the fix when `loadConfig` stops on an error
 * such as the removed `register_sync`. Null when the file is missing or is not a config object.
 */
export function readConfigUnvalidated(
  configRootDir: string = specdojoRootDir(),
): SpecDojoConfig | null {
  const configPath = defaultConfigPath(configRootDir);
  if (!existsSync(configPath)) return null;
  try {
    const parsed = JSON.parse(readFileSync(configPath, "utf8")) as unknown;
    if (!isRecord(parsed) || !isRecord(parsed.projects)) return null;
    const projects = Object.fromEntries(
      Object.entries(parsed.projects).filter(([, project]) => isRecord(project)),
    ) as Record<string, SpecDojoProjectConfig>;
    return { ...(parsed as unknown as SpecDojoConfig), projects };
  } catch {
    return null;
  }
}

/**
 * The shared config with the local overrides applied, without validating it or warning about
 * missing repositories. For `specdojo git`.
 */
export function readConfigWithLocal(rootDir: string): SpecDojoConfig | null {
  const shared = readConfigUnvalidated(rootDir);
  return shared ? applyLocalConfigs(shared, readLocalConfigs(rootDir), REPO_KEYS).config : null;
}

export function writeConfig(config: SpecDojoConfig): void {
  const configPath = defaultConfigPath();
  mkdirSync(dirname(configPath), { recursive: true });
  writeFileSync(configPath, JSON.stringify(config, null, 2) + "\n", "utf8");
}
