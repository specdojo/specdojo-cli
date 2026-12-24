import { existsSync, readFileSync, statSync } from "node:fs";
import { basename, delimiter, dirname, isAbsolute, join, resolve } from "node:path";
import { resolveReferences } from "./reference-directories.js";
import { removedRegisterSyncMessage } from "./register-sync-removal.js";
import type { MemberRoster } from "./specdojo-members.js";
import type {
  ConfigLoadResult,
  SpecDojoConfig,
  SpecDojoExternalProjectConfig,
  SpecDojoRepoConfig,
  SpecDojoReferenceConfig,
} from "./specdojo-config.js";

/**
 * Untracked per-machine overrides of `.specdojo/specdojo.config.json` (PJR-NC9R, PJR-QX7H). Only
 * the keys allowed below are accepted; the shared config stays the single source for everything else.
 */
export const LOCAL_CONFIG_RELATIVE_PATH = ".specdojo/specdojo.local.config.json";

/**
 * Environment variable passed to child processes in task worktrees, or set explicitly by a caller.
 * Accepts an absolute path to `specdojo.local.config.json`, multiple absolute paths joined with
 * `path.delimiter` (applied left-to-right), or `"none"` when the invoking tree has no local config.
 */
export const LOCAL_CONFIG_ENV = "SPECDOJO_LOCAL_CONFIG";

/** Sentinel value of `SPECDOJO_LOCAL_CONFIG` disabling local config lookup in a task worktree. */
export const LOCAL_CONFIG_NONE = "none";

/** Origin of a local config file or overridden value. */
export type LocalConfigOrigin = "main" | "worktree" | "env";

export type LocalConfigFileSource = {
  path: string;
  source: LocalConfigOrigin;
};

/** Keys a local entry may set on a repository already declared in the shared config. */
const OVERRIDE_REPO_KEYS: readonly string[] = ["name", "path"];

/**
 * Local `external_projects[<alias>]` accepts only `path`. The shared alias stays as `project_id`
 * (cross-repository target id); overriding only the local path keeps the same project binding
 * while letting the caller point at a per-machine checkout.
 */
const EXTERNAL_PROJECT_OVERRIDE_KEYS: readonly string[] = ["path"];

export type LocalConfigOverride =
  | { project: string; repo: string; kind: "path"; path: string; shared_path: string }
  | { project: string; repo: string; kind: "added"; path: string }
  | { external: string; kind: "external-path"; path: string; shared_path: string }
  | { external: string; kind: "external-added"; path: string }
  | { reference: string; kind: "reference-path"; path: string; shared_path: string }
  | { reference: string; kind: "reference-added"; path: string };

export type LocalConfigLayer = {
  path: string;
  value: unknown;
  source: LocalConfigOrigin;
  /**
   * True when a linked worktree inherited the main working tree's local config. Projects the
   * worktree's shared config does not declare are skipped instead of rejected.
   */
  inherited?: boolean;
};

export type LocalConfigApplication = {
  config: SpecDojoConfig;
  overrides: LocalConfigOverride[];
  overrideOrigins: LocalConfigOrigin[];
  /** Absolute directory for the sync branches' dedicated worktrees (PJR-P05C), when set. */
  syncWorktreeRoot?: string;
  syncWorktreeRootOrigin?: LocalConfigOrigin;
  /** Nickname of the person using this checkout (`user.nickname`, PJR-EW25), when set. */
  userNickname?: string;
};

/**
 * Local-only key that moves the dedicated worktrees of the sync branches (PJR-P05C). It is a
 * property of one machine's file systems, so the shared config does not accept it.
 */
export const SYNC_WORKTREE_ROOT_KEY = "sync_worktree_root";

/**
 * Local-only key naming the person who uses this checkout (`user.nickname`, PJR-EW25). The
 * orchestrator reads it at startup to tell a first-time participant from a known member.
 */
export const USER_KEY = "user";
const USER_KEYS: readonly string[] = ["nickname"];

const LOCAL_TOP_LEVEL_KEYS: readonly string[] = [
  "version",
  "projects",
  "external_projects",
  "references",
  SYNC_WORKTREE_ROOT_KEY,
  USER_KEY,
];

function readTextFileOrNull(path: string): string | null {
  try {
    return readFileSync(path, "utf8");
  } catch {
    return null;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** True when `rootDir` is a linked worktree (its `.git` is a file, not a directory). */
function isLinkedWorktree(rootDir: string): boolean {
  const dotGit = join(resolve(rootDir), ".git");
  return existsSync(dotGit) && !statSync(dotGit).isDirectory();
}

/**
 * Root of the main working tree. A linked worktree resolves to the checkout that owns its
 * `.git/worktrees/<name>` directory; any other directory resolves to itself.
 */
export function repositoryIdentityRoot(rootDir: string): string {
  const root = resolve(rootDir);
  if (!isLinkedWorktree(root)) return root;
  const gitdirLine = readTextFileOrNull(join(root, ".git"))
    ?.split(/\r?\n/)
    .find((line) => line.startsWith("gitdir:"));
  if (!gitdirLine) return root;
  const gitdir = resolve(root, gitdirLine.slice("gitdir:".length).trim()).replaceAll("\\", "/");
  const marker = "/.git/worktrees/";
  const markerIndex = gitdir.lastIndexOf(marker);
  return markerIndex >= 0 ? gitdir.slice(0, markerIndex) : root;
}

/**
 * Parse `SPECDOJO_LOCAL_CONFIG` into ordered file paths (empty when set to `"none"`).
 */
export function parseLocalConfigEnv(fromEnv: string): string[] {
  const trimmed = fromEnv.trim();
  if (trimmed === LOCAL_CONFIG_NONE) return [];
  const parts = trimmed.split(delimiter).map((part) => part.trim());
  const expectedName = basename(LOCAL_CONFIG_RELATIVE_PATH);
  if (parts.some((part) => !part || !isAbsolute(part) || basename(part) !== expectedName)) {
    throw new Error(
      `Invalid ${LOCAL_CONFIG_ENV}="${fromEnv}": expected an absolute path to ${expectedName}`,
    );
  }
  return parts;
}

/**
 * Local config files that exist and apply to `rootDir`, from lowest priority to highest:
 * - Main working tree: `<rootDir>/.specdojo/specdojo.local.config.json` (`SPECDOJO_LOCAL_CONFIG` is ignored).
 * - Linked worktree with `SPECDOJO_LOCAL_CONFIG`: the path(s) in the variable (or none for `"none"`).
 * - Linked worktree without `SPECDOJO_LOCAL_CONFIG`: `<main>/.specdojo/specdojo.local.config.json`,
 *   then `<rootDir>/.specdojo/specdojo.local.config.json` layered on top.
 */
export function resolveLocalConfigFiles(
  rootDir: string,
  env: NodeJS.ProcessEnv = process.env,
): LocalConfigFileSource[] {
  const root = resolve(rootDir);
  if (!isLinkedWorktree(root)) {
    const mainPath = join(root, LOCAL_CONFIG_RELATIVE_PATH);
    return existsSync(mainPath) ? [{ path: mainPath, source: "main" }] : [];
  }
  const fromEnv = env[LOCAL_CONFIG_ENV]?.trim();
  if (fromEnv) {
    return parseLocalConfigEnv(fromEnv).map((path) => ({ path, source: "env" }));
  }
  const mainPath = join(repositoryIdentityRoot(root), LOCAL_CONFIG_RELATIVE_PATH);
  const worktreePath = join(root, LOCAL_CONFIG_RELATIVE_PATH);
  const files: LocalConfigFileSource[] = [];
  if (existsSync(mainPath)) files.push({ path: mainPath, source: "main" });
  if (worktreePath !== mainPath && existsSync(worktreePath)) {
    files.push({ path: worktreePath, source: "worktree" });
  }
  return files;
}

/**
 * Highest-priority local config path for `rootDir`. In a main working tree, returns its own path
 * (`SPECDOJO_LOCAL_CONFIG` is ignored). In a linked worktree, uses `SPECDOJO_LOCAL_CONFIG` first,
 * then the worktree's own file when present, and otherwise falls back to the main working tree's path.
 */
export function resolveLocalConfigPath(
  rootDir: string,
  env: NodeJS.ProcessEnv = process.env,
): string {
  const root = resolve(rootDir);
  if (!isLinkedWorktree(root)) return join(root, LOCAL_CONFIG_RELATIVE_PATH);
  const fromEnv = env[LOCAL_CONFIG_ENV]?.trim();
  if (fromEnv) {
    const paths = parseLocalConfigEnv(fromEnv);
    return paths.at(-1) ?? LOCAL_CONFIG_NONE;
  }
  const worktreePath = join(root, LOCAL_CONFIG_RELATIVE_PATH);
  if (existsSync(worktreePath)) return worktreePath;
  return join(repositoryIdentityRoot(root), LOCAL_CONFIG_RELATIVE_PATH);
}

/**
 * Environment that hands the effective local config of `rootDir` to a child process in a task
 * worktree, preventing any `.specdojo/specdojo.local.config.json` inside the task worktree from
 * being read (even when `rootDir` itself has no local config).
 */
export function localConfigEnvironment(
  rootDir: string,
  env: NodeJS.ProcessEnv = process.env,
): Record<string, string> {
  const files = resolveLocalConfigFiles(rootDir, env);
  return {
    [LOCAL_CONFIG_ENV]:
      files.length > 0 ? files.map((file) => file.path).join(delimiter) : LOCAL_CONFIG_NONE,
  };
}

/**
 * Environment for a child process spawned inside `worktreePath` (an exec task worktree). Uses
 * `sourceRootDir` (the invoking checkout) when known; otherwise preserves an inherited
 * `SPECDOJO_LOCAL_CONFIG` or falls back to the main working tree, never trusting `worktreePath`.
 */
export function taskWorktreeLocalConfigEnvironment(
  worktreePath: string,
  sourceRootDir?: string,
  env: NodeJS.ProcessEnv = process.env,
): Record<string, string> {
  if (sourceRootDir !== undefined) return localConfigEnvironment(sourceRootDir, env);
  if (env[LOCAL_CONFIG_ENV]?.trim() && isLinkedWorktree(worktreePath)) {
    return localConfigEnvironment(worktreePath, env);
  }
  return localConfigEnvironment(repositoryIdentityRoot(worktreePath), env);
}

function validateRepoEntry(
  entry: unknown,
  at: string,
  sharedRepo: SpecDojoRepoConfig | undefined,
  addedRepoKeys: ReadonlySet<string>,
): string[] {
  if (!isRecord(entry)) return [`${at} must be an object with name and path`];
  const errors: string[] = [];
  const allowed = sharedRepo ? OVERRIDE_REPO_KEYS : [...addedRepoKeys];
  for (const key of Object.keys(entry).sort()) {
    if (!allowed.includes(key)) {
      errors.push(
        sharedRepo
          ? `${at}: key "${key}" cannot override shared repository "${sharedRepo.name}" ` +
              `(allowed: ${OVERRIDE_REPO_KEYS.join(", ")})`
          : `${at}: unknown key "${key}"`,
      );
    }
  }
  if (typeof entry.path !== "string" || entry.path.trim().length === 0) {
    errors.push(`${at}.path must be a non-empty string`);
  }
  return errors;
}

function sameOverrideTarget(a: LocalConfigOverride, b: LocalConfigOverride): boolean {
  if ("project" in a && "project" in b) return a.project === b.project && a.repo === b.repo;
  if ("external" in a && "external" in b) return a.external === b.external;
  if ("reference" in a && "reference" in b) return a.reference === b.reference;
  return false;
}

function upsertOverride(
  entries: Array<{ override: LocalConfigOverride; origin: LocalConfigOrigin }>,
  override: LocalConfigOverride,
  origin: LocalConfigOrigin,
): void {
  const index = entries.findIndex((candidate) => sameOverrideTarget(candidate.override, override));
  if (index >= 0) entries[index] = { override, origin };
  else entries.push({ override, origin });
}

/**
 * Apply ordered local config layers (for example `[main, worktree]`) onto the shared config. Each
 * layer replaces only the keys it specifies while preserving keys set by earlier layers.
 * `sync_worktree_root` is machine-wide (shared across worktrees via the Git common directory), so
 * a linked worktree's own local config file (`source: "worktree"`) may not set it.
 */
export function applyLocalConfigs(
  shared: SpecDojoConfig,
  layers: readonly LocalConfigLayer[],
  addedRepoKeys: ReadonlySet<string>,
): LocalConfigApplication {
  const projects = { ...shared.projects };
  const mergedExternalProjects: Record<string, SpecDojoExternalProjectConfig> = {};
  const sharedExternal = shared.external_projects;
  if (sharedExternal) {
    for (const [alias, entry] of Object.entries(sharedExternal)) {
      mergedExternalProjects[alias] = { ...entry };
    }
  }
  let localExternalApplied = false;
  const references = { ...shared.references };
  let localReferencesApplied = false;
  const recorded: Array<{ override: LocalConfigOverride; origin: LocalConfigOrigin }> = [];
  let effectiveSyncRoot: string | undefined;
  let effectiveSyncOrigin: LocalConfigOrigin | undefined;
  let effectiveNickname: string | undefined;

  for (const layer of layers) {
    const { path: localPath, value: local, source, inherited } = layer;
    const errors: string[] = [];
    const fail = (): never => {
      throw new Error(
        `Invalid ${LOCAL_CONFIG_RELATIVE_PATH} (${localPath}):\n` +
          errors.map((message) => `  - ${message}`).join("\n"),
      );
    };

    if (!isRecord(local)) {
      errors.push("expected { version: 1, projects: { ... } }");
      return fail();
    }
    for (const key of Object.keys(local).sort()) {
      if (!LOCAL_TOP_LEVEL_KEYS.includes(key)) {
        errors.push(`unknown key "${key}" (allowed: ${LOCAL_TOP_LEVEL_KEYS.join(", ")})`);
      }
    }
    if (local.version !== 1) errors.push("version must be 1");
    const syncWorktreeRoot = local[SYNC_WORKTREE_ROOT_KEY];
    if (syncWorktreeRoot !== undefined) {
      if (source === "worktree") {
        errors.push(
          `${SYNC_WORKTREE_ROOT_KEY} can only be set in the main working tree's ${LOCAL_CONFIG_RELATIVE_PATH}`,
        );
      } else if (typeof syncWorktreeRoot !== "string" || !isAbsolute(syncWorktreeRoot.trim())) {
        errors.push(`${SYNC_WORKTREE_ROOT_KEY} must be an absolute directory path`);
      }
    }
    const nickname = localUserNicknameErrors(local[USER_KEY], source, errors);
    const localProjects = local.projects ?? {};
    if (!isRecord(localProjects)) errors.push("projects must be an object");

    for (const [projectId, value] of Object.entries(isRecord(localProjects) ? localProjects : {})) {
      const at = `projects.${projectId}`;
      const sharedProject = shared.projects[projectId];
      if (!sharedProject) {
        if (inherited) continue;
        errors.push(`${at}: project is not declared in .specdojo/specdojo.config.json`);
        continue;
      }
      if (!isRecord(value)) {
        errors.push(`${at} must be an object`);
        continue;
      }
      for (const key of Object.keys(value).sort()) {
        if (key === "register_sync")
          errors.push(removedRegisterSyncMessage(at, value[key], shared.output_locale));
        else if (key !== "repos")
          errors.push(`${at}: key "${key}" cannot be overridden (allowed: repos)`);
      }
      if (value.repos === undefined) continue;
      if (!Array.isArray(value.repos)) {
        errors.push(`${at}.repos must be an array`);
        continue;
      }

      const sharedRepos = sharedProject.repos ?? [];
      const currentProject = projects[projectId];
      const merged = (currentProject.repos ?? []).map((repo) => ({ ...repo }));
      const seen = new Set<string>();
      value.repos.forEach((entry: unknown, index) => {
        const entryAt = `${at}.repos[${index}]`;
        const name = isRecord(entry) ? entry.name : undefined;
        if (typeof name !== "string" || name.trim().length === 0) {
          errors.push(`${entryAt}.name must be a non-empty string`);
          return;
        }
        if (seen.has(name)) {
          errors.push(`${entryAt}.name "${name}" is declared more than once`);
          return;
        }
        seen.add(name);
        const sharedRepo = sharedRepos.find((repo) => repo.name === name);
        const entryErrors = validateRepoEntry(entry, entryAt, sharedRepo, addedRepoKeys);
        errors.push(...entryErrors);
        if (entryErrors.length > 0 || !isRecord(entry)) return;
        const path = String(entry.path);
        const existingIndex = merged.findIndex((repo) => repo.name === name);
        if (sharedRepo) {
          if (existingIndex >= 0) merged[existingIndex] = { ...merged[existingIndex], path };
          upsertOverride(
            recorded,
            {
              project: projectId,
              repo: name,
              kind: "path",
              path,
              shared_path: sharedRepo.path,
            },
            source,
          );
        } else if (existingIndex >= 0) {
          merged[existingIndex] = {
            ...merged[existingIndex],
            ...(entry as SpecDojoRepoConfig),
          };
          upsertOverride(recorded, { project: projectId, repo: name, kind: "added", path }, source);
        } else {
          // validateRepoEntry checked the keys; the shared validator checks values after the merge.
          merged.push({ ...(entry as SpecDojoRepoConfig) });
          upsertOverride(recorded, { project: projectId, repo: name, kind: "added", path }, source);
        }
      });
      projects[projectId] = { ...currentProject, repos: merged };
    }

    const localExternalProjects = local.external_projects;
    if (localExternalProjects !== undefined) {
      if (!isRecord(localExternalProjects)) {
        errors.push("external_projects must be an object");
      } else {
        for (const [alias, entry] of Object.entries(localExternalProjects)) {
          const at = `external_projects.${alias}`;
          if (!isRecord(entry)) {
            errors.push(`${at} must be an object with path`);
            continue;
          }
          localExternalApplied = true;
          const sharedEntry = sharedExternal?.[alias];
          for (const key of Object.keys(entry).sort()) {
            // A local-only alias is a full definition; only overriding a shared alias is path-only.
            if (sharedEntry !== undefined && !EXTERNAL_PROJECT_OVERRIDE_KEYS.includes(key)) {
              errors.push(
                `${at}: key "${key}" cannot override external project "${alias}" ` +
                  `(allowed: ${EXTERNAL_PROJECT_OVERRIDE_KEYS.join(", ")})`,
              );
            }
          }
          const path = entry.path;
          if (typeof path !== "string" || path.trim().length === 0) {
            errors.push(`${at}.path must be a non-empty string`);
            continue;
          }
          if (sharedEntry) {
            mergedExternalProjects[alias] = { ...mergedExternalProjects[alias]!, path };
            upsertOverride(
              recorded,
              {
                external: alias,
                kind: "external-path",
                path,
                shared_path: sharedEntry.path,
              },
              source,
            );
          } else {
            // Local-only alias (possibly added by an earlier layer and updated here).
            const existing = mergedExternalProjects[alias];
            mergedExternalProjects[alias] = existing
              ? { ...existing, ...(entry as Partial<SpecDojoExternalProjectConfig>), path }
              : { ...(entry as SpecDojoExternalProjectConfig) };
            upsertOverride(recorded, { external: alias, kind: "external-added", path }, source);
          }
        }
      }
    }

    if (local.references !== undefined) {
      localReferencesApplied = true;
      if (!isRecord(local.references)) {
        errors.push("references must be an object");
      } else {
        for (const [alias, entry] of Object.entries(local.references)) {
          const at = `references.${alias}`;
          if (!isRecord(entry)) {
            errors.push(`${at} must be an object with path`);
            continue;
          }
          for (const key of Object.keys(entry).sort()) {
            if (key !== "path") errors.push(`${at}: unknown key "${key}"`);
          }
          if (typeof entry.path !== "string" || !entry.path.trim()) {
            errors.push(`${at}.path must be a non-empty string`);
            continue;
          }
          const sharedRef =
            shared.references && Object.hasOwn(shared.references, alias)
              ? shared.references[alias]
              : undefined;
          const existing = Object.hasOwn(references, alias) ? references[alias] : undefined;
          upsertOverride(
            recorded,
            sharedRef
              ? {
                  reference: alias,
                  kind: "reference-path",
                  path: entry.path,
                  shared_path: sharedRef.path,
                }
              : { reference: alias, kind: "reference-added", path: entry.path },
            source,
          );
          references[alias] = { ...existing, ...entry } as SpecDojoReferenceConfig;
        }
      }
    }

    if (errors.length > 0) return fail();
    if (typeof syncWorktreeRoot === "string") {
      effectiveSyncRoot = resolve(syncWorktreeRoot.trim());
      effectiveSyncOrigin = source;
    }
    if (nickname !== undefined) effectiveNickname = nickname;
  }

  const config: SpecDojoConfig = localExternalApplied
    ? { ...shared, projects, external_projects: mergedExternalProjects }
    : { ...shared, projects };
  if (localReferencesApplied) config.references = references;
  const overrides = recorded.map((item) => item.override);
  const overrideOrigins = recorded.map((item) => item.origin);
  return {
    config,
    overrides,
    overrideOrigins,
    ...(effectiveSyncRoot !== undefined
      ? { syncWorktreeRoot: effectiveSyncRoot, syncWorktreeRootOrigin: effectiveSyncOrigin }
      : {}),
    ...(effectiveNickname !== undefined ? { userNickname: effectiveNickname } : {}),
  };
}

/**
 * Check `user` of one local config layer and return its nickname. Like `sync_worktree_root`, it
 * belongs to the person using the main working tree, so a linked worktree's own file may not set it.
 */
function localUserNicknameErrors(
  user: unknown,
  source: LocalConfigOrigin,
  errors: string[],
): string | undefined {
  if (user === undefined) return undefined;
  if (source === "worktree") {
    errors.push(
      `${USER_KEY} can only be set in the main working tree's ${LOCAL_CONFIG_RELATIVE_PATH}`,
    );
    return undefined;
  }
  if (!isRecord(user)) {
    errors.push(`${USER_KEY} must be an object with nickname`);
    return undefined;
  }
  for (const key of Object.keys(user).sort()) {
    if (!USER_KEYS.includes(key)) {
      errors.push(`${USER_KEY}: unknown key "${key}" (allowed: ${USER_KEYS.join(", ")})`);
    }
  }
  const nickname = user.nickname;
  if (typeof nickname !== "string" || nickname.trim().length === 0) {
    errors.push(`${USER_KEY}.nickname must be a non-empty string`);
    return undefined;
  }
  return nickname.trim();
}

/**
 * Nickname in the local config that applies to `rootDir`, read without validation for diagnostics
 * (`orchestrator brief`) that must not stop on an invalid config. Undefined when absent or unreadable.
 */
export function readLocalUserNickname(
  rootDir: string,
  env: NodeJS.ProcessEnv = process.env,
): string | undefined {
  let nickname: string | undefined;
  try {
    for (const layer of readLocalConfigs(rootDir, env)) {
      if (layer.source === "worktree" || !isRecord(layer.value)) continue;
      const user = layer.value[USER_KEY];
      if (isRecord(user) && typeof user.nickname === "string" && user.nickname.trim()) {
        nickname = user.nickname.trim();
      }
    }
  } catch {
    return undefined;
  }
  return nickname;
}

/**
 * Nicknames and aliases a local `user.nickname` may name: only human members from `members_path`
 * (and any aliases that resolve to a human member). Agent members and agent aliases from
 * `agent-members.yaml` are excluded.
 */
export function rosterNicknames(rosters: ReadonlyArray<MemberRoster | null>): Set<string> {
  const names = new Set<string>();
  for (const roster of rosters) {
    if (!roster) continue;
    const humans = new Set<string>();
    for (const member of roster.members) {
      if (member.type === "human") {
        humans.add(member.nickname);
        names.add(member.nickname);
      }
    }
    const aliases = new Map(
      (roster.aliases ?? []).map((alias) => [alias.nickname, alias.alias_of] as const),
    );
    for (const aliasName of aliases.keys()) {
      const seen = new Set<string>();
      let current: string | undefined = aliasName;
      while (current && !seen.has(current)) {
        seen.add(current);
        const target = aliases.get(current);
        if (!target) break;
        if (humans.has(target)) {
          names.add(aliasName);
          break;
        }
        current = target;
      }
    }
  }
  return names;
}

/** Error message for a `user.nickname` that is not in the human member roster, or undefined when it is. */
export function unknownUserNicknameMessage(
  nickname: string,
  names: ReadonlySet<string>,
): string | undefined {
  if (names.has(nickname)) return undefined;
  const known = [...names].sort();
  return (
    `${USER_KEY}.nickname "${nickname}" is not a nickname or alias in the human member roster ` +
    `(members_path)` +
    (known.length > 0 ? `: ${known.join(", ")}` : "; no human member is defined in members_path")
  );
}

/**
 * Apply a single parsed local config to the shared config.
 */
export function applyLocalConfig(
  shared: SpecDojoConfig,
  local: unknown,
  localPath: string,
  addedRepoKeys: ReadonlySet<string>,
): LocalConfigApplication {
  return applyLocalConfigs(
    shared,
    [{ path: localPath, value: local, source: "main" }],
    addedRepoKeys,
  );
}

/** Read all active local config layers for `rootDir`, from lowest priority to highest. */
export function readLocalConfigs(
  rootDir: string,
  env: NodeJS.ProcessEnv = process.env,
): LocalConfigLayer[] {
  const root = resolve(rootDir);
  if (isLinkedWorktree(root)) {
    const fromEnv = env[LOCAL_CONFIG_ENV]?.trim();
    if (fromEnv) {
      return parseLocalConfigEnv(fromEnv).map((path) => {
        if (!existsSync(path)) {
          throw new Error(`${LOCAL_CONFIG_ENV} points to a missing file: ${path}`);
        }
        return { path, value: parseLocalConfigJson(path), source: "env" as const };
      });
    }
  }
  const linked = isLinkedWorktree(root);
  return resolveLocalConfigFiles(root, env).map(({ path, source }) => ({
    path,
    value: parseLocalConfigJson(path),
    source,
    ...(linked && source === "main" ? { inherited: true } : {}),
  }));
}

function parseLocalConfigJson(path: string): unknown {
  const raw = readFileSync(path, "utf8");
  try {
    return JSON.parse(raw) as unknown;
  } catch (error) {
    throw new Error(
      `Invalid ${LOCAL_CONFIG_RELATIVE_PATH} (${path}): ${error instanceof Error ? error.message : String(error)}`,
      { cause: error },
    );
  }
}

/** Read the highest-priority local config for `rootDir`, or null when none applies. */
export function readLocalConfig(
  rootDir: string,
  env: NodeJS.ProcessEnv = process.env,
): { path: string; value: unknown } | null {
  const layers = readLocalConfigs(rootDir, env);
  const last = layers.at(-1);
  return last ? { path: last.path, value: last.value } : null;
}

function formatOriginLabel(origin?: LocalConfigOrigin): string {
  return origin ? `local: ${origin}` : "local";
}

function shouldShowOrigins(result: ConfigLoadResult): boolean {
  return (result.localConfigFiles ?? []).some((file) => file.source !== "main");
}

function originForOverride(
  result: ConfigLoadResult,
  override: LocalConfigOverride,
): LocalConfigOrigin | undefined {
  if (!shouldShowOrigins(result)) return undefined;
  const index = (result.localOverrides ?? []).indexOf(override);
  return index >= 0 ? result.localOverrideOrigins?.[index] : undefined;
}

/** One line per local override, for `config show` and `where exec`. */
export function formatLocalOverride(
  override: LocalConfigOverride,
  origin?: LocalConfigOrigin,
): string {
  const label = formatOriginLabel(origin);
  switch (override.kind) {
    case "path":
      return (
        `projects.${override.project}.repos[${override.repo}].path = ${override.path} ` +
        `(${label}; shared: ${override.shared_path})`
      );
    case "added":
      return `projects.${override.project}.repos[${override.repo}] = ${override.path} (${label}; added)`;
    case "external-path":
      return (
        `external_projects.${override.external}.path = ${override.path} ` +
        `(${label}; shared: ${override.shared_path})`
      );
    case "external-added":
      return `external_projects.${override.external} = ${override.path} (${label}; added)`;
    case "reference-path":
      return `references.${override.reference}.path = ${override.path} (${label}; shared: ${override.shared_path})`;
    case "reference-added":
      return `references.${override.reference} = ${override.path} (${label}; added)`;
  }
}

/** Lines describing the local config and its overrides, for `config show` and `where`. */
export function formatLocalConfigLines(result: ConfigLoadResult, projectId?: string): string[] {
  if (!result.localConfigPath) return ["local-config: none"];
  const showOrigins = shouldShowOrigins(result);
  const fileLines =
    showOrigins && result.localConfigFiles && result.localConfigFiles.length > 0
      ? result.localConfigFiles.map((file) => `local-config: ${file.path} (${file.source})`)
      : [`local-config: ${result.localConfigPath}`];
  const localOverrides = result.localOverrides ?? [];
  // External-project and reference overrides are repository-wide, so they always show
  // up together with the project's repos.
  const overrides =
    projectId === undefined
      ? localOverrides
      : localOverrides.filter((override) =>
          "project" in override
            ? override.project === projectId
            : // Repository-wide entries are not project-scoped, always include them
              true,
        );
  const syncLabel = formatOriginLabel(showOrigins ? result.syncWorktreeRootOrigin : undefined);
  return [
    ...fileLines,
    ...overrides.map(
      (override) =>
        `local-override: ${formatLocalOverride(override, originForOverride(result, override))}`,
    ),
    ...(result.syncWorktreeRoot
      ? [`local-override: ${SYNC_WORKTREE_ROOT_KEY} = ${result.syncWorktreeRoot} (${syncLabel})`]
      : []),
    ...(result.userNickname ? [`local-user: nickname = ${result.userNickname}`] : []),
  ];
}

/** `config show` output: config files, repositories, and resolved read-only references. */
export function formatConfigShow(result: ConfigLoadResult, projectId?: string): string {
  if (!result.config) return `No config found: ${result.configPath}\n`;
  const config = result.config;
  if (projectId !== undefined && !config.projects[projectId]) {
    throw new Error(`Unknown project: ${projectId} (${result.configPath})`);
  }
  const lines = [`config: ${result.configPath}`, ...formatLocalConfigLines(result, projectId)];
  const projectIds = projectId === undefined ? Object.keys(config.projects).sort() : [projectId];
  for (const id of projectIds) {
    lines.push(`project: ${id}`);
    const repos = config.projects[id].repos ?? [];
    if (repos.length === 0) lines.push("  repos: none");
    for (const repo of repos) {
      const override = result.localOverrides?.find(
        (candidate): candidate is Extract<LocalConfigOverride, { kind: "path" | "added" }> =>
          "project" in candidate &&
          "repo" in candidate &&
          candidate.project === id &&
          candidate.repo === repo.name,
      );
      const label = override ? formatOriginLabel(originForOverride(result, override)) : "";
      const source = !override
        ? "shared"
        : override.kind === "added"
          ? `${label}; added`
          : `${label}; shared: ${override.shared_path}`;
      lines.push(`  repo ${repo.name}: ${repo.path} (${source})`);
    }
  }
  const externalProjects = config.external_projects;
  if (externalProjects) {
    lines.push("external_projects");
    for (const alias of Object.keys(externalProjects).sort()) {
      const entry = externalProjects[alias]!;
      const override = result.localOverrides?.find(
        (candidate): candidate is Extract<LocalConfigOverride, { kind: "external-path" }> =>
          "external" in candidate &&
          candidate.kind === "external-path" &&
          candidate.external === alias,
      );
      const externalAdded = result.localOverrides?.find(
        (candidate): candidate is Extract<LocalConfigOverride, { kind: "external-added" }> =>
          "external" in candidate &&
          candidate.kind === "external-added" &&
          candidate.external === alias,
      );
      const matched = override ?? externalAdded;
      const label = matched ? formatOriginLabel(originForOverride(result, matched)) : "";
      const source = override
        ? `${label}; shared: ${override.shared_path}`
        : externalAdded
          ? `${label}; added`
          : "shared";
      lines.push(`  external ${alias}: ${entry.path} (${source})`);
    }
  }
  for (const entry of resolveReferences(dirname(dirname(result.configPath)), config)) {
    const override = result.localOverrides?.find(
      (candidate) => "reference" in candidate && candidate.reference === entry.alias,
    );
    const label = override ? formatOriginLabel(originForOverride(result, override)) : "";
    const source =
      override?.kind === "reference-path"
        ? `${label}; shared: ${override.shared_path}`
        : override
          ? `${label}; added`
          : "shared";
    lines.push(`reference ${entry.alias}: ${entry.path} -> ${entry.root} (read-only; ${source})`);
  }
  return `${lines.join("\n")}\n`;
}
