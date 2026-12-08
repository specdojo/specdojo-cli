import { existsSync } from "node:fs";
import { basename, resolve } from "node:path";
import { gitOutput, gitResult } from "../shared/git.js";
import { registerSyncBranchName } from "../shared/register-branch.js";
import {
  getProjectRegisterPath,
  loadConfig,
  requireExternalProjectRoot,
  specdojoRootDir,
  type SpecDojoConfig,
  type SpecDojoExternalProjectConfig,
} from "../shared/specdojo-config.js";
import {
  displayIdFromTicketFilename,
  loadRegisterItemDocs,
  PJR_ID_RE,
  type PjrItem,
} from "./item.js";
import type { RegisterItemView, RegisterPaths } from "./command-types.js";
import { resolveProjectIntegrationBranch } from "./cross-project.js";

const QUALIFIED_REGISTER_ITEM_REF_RE = /^([a-z][a-z0-9-]*):(PJR-[0-9ABCDEFGHJKMNPQRSTVWXYZ]{4})$/;

export type ParsedRegisterItemRef = {
  projectId: string;
  itemId: string;
};

export type DerivedRegisterRelation = {
  sourceId: string;
  derivedProjectId: string;
  derivedItem: PjrItem;
  derivedTicketPath: string;
};

export function parseRegisterItemRef(
  value: string,
  currentProjectId: string,
): ParsedRegisterItemRef | undefined {
  if (PJR_ID_RE.test(value)) return { projectId: currentProjectId, itemId: value };
  const match = QUALIFIED_REGISTER_ITEM_REF_RE.exec(value);
  return match ? { projectId: match[1], itemId: match[2] } : undefined;
}

export function normalizeDerivedFrom(
  values: string[] | undefined,
  options: { allowRemove: boolean },
): string[] | undefined {
  if (values === undefined) return undefined;
  const refs = [...new Set(values.map((value) => value.trim()).filter(Boolean))];
  if (refs.includes("-")) {
    if (!options.allowRemove) throw new Error("--from - is only valid with register update");
    if (refs.length !== 1) throw new Error("--from - cannot be combined with other item IDs");
    return undefined;
  }
  if (refs.length === 0) throw new Error("--from must contain a register item ID");
  return refs;
}

/** IDs of the register tickets under `registerPath` in each ref, merged. */
function itemIdsInRefs(
  repoRoot: string,
  refs: readonly string[],
  registerPath: string,
): Set<string> {
  const ids = new Set<string>();
  for (const ref of refs) {
    const files = gitOutput(repoRoot, [
      "ls-tree",
      "-r",
      "--name-only",
      ref,
      "--",
      registerPath.replaceAll("\\", "/"),
    ]);
    for (const path of files.split(/\r?\n/)) {
      const id = displayIdFromTicketFilename(basename(path));
      if (id !== undefined) ids.add(id);
    }
  }
  return ids;
}

function refExists(repoRoot: string, ref: string): boolean {
  return gitResult(repoRoot, ["show-ref", "--verify", "--quiet", ref]).status === 0;
}

/**
 * The item IDs could not be read (repository missing, config unreadable, no ref). The caller
 * warns instead of failing, so another repository's state does not stop this project's register.
 */
type UnverifiableProject = { unverifiable: string };

type ProjectItemIds = Set<string> | UnverifiableProject;

function findExternalProject(
  config: SpecDojoConfig,
  projectId: string,
): { alias: string; project: SpecDojoExternalProjectConfig } | undefined {
  const entries = Object.entries(config.external_projects ?? {});
  const found =
    entries.find(([alias]) => alias === projectId) ??
    entries.find(([, project]) => project.project_id === projectId);
  return found ? { alias: found[0], project: found[1] } : undefined;
}

/**
 * Read the IDs of an `external_projects` project from the Git refs of its repository, resolved
 * like cross-repository `register add` (local config `path` overrides included).
 *
 * The working tree is not read: the external checkout may be on any branch (with `path: "."` it
 * is the caller's own main checkout). The integration branch carries items already taken in; when
 * the target enables `sync` / `register_sync`, items are published on the register sync branch
 * first and reach the integration branch only after intake, so that branch (local and
 * remote-tracking) is read as well and the union is used.
 */
function externalItemIds(
  alias: string,
  externalProject: SpecDojoExternalProjectConfig,
): ProjectItemIds {
  const targetId = externalProject.project_id;
  try {
    const repoRoot = requireExternalProjectRoot(specdojoRootDir(), alias, externalProject);
    const { config: targetConfig, configPath } = loadConfig(repoRoot);
    const project = targetConfig?.projects[targetId];
    if (!project) {
      return { unverifiable: `project ${targetId} is not configured in ${configPath}` };
    }
    const registerPath = getProjectRegisterPath(project);
    if (!registerPath) {
      return { unverifiable: `project_register_path is not set for ${targetId} in ${configPath}` };
    }
    const candidates = [`refs/heads/${resolveProjectIntegrationBranch(targetId, project)}`];
    const sync = registerSyncBranchName(targetId, project);
    if (sync) {
      candidates.push(`refs/heads/${sync.branch}`, `refs/remotes/${sync.remote}/${sync.branch}`);
    }
    const refs = candidates.filter((ref) => refExists(repoRoot, ref));
    if (refs.length === 0) {
      return { unverifiable: `none of ${candidates.join(", ")} exists in ${repoRoot}` };
    }
    return itemIdsInRefs(repoRoot, refs, registerPath);
  } catch (error) {
    return { unverifiable: error instanceof Error ? error.message : String(error) };
  }
}

function configuredItemIds(
  config: SpecDojoConfig,
  projectId: string,
  currentProjectId: string,
): ProjectItemIds {
  const project = config.projects[projectId];
  if (!project) {
    const external = findExternalProject(config, projectId);
    if (external) return externalItemIds(external.alias, external.project);
    throw new Error(`Cannot verify derived_from item: unknown project ${projectId}`);
  }
  const registerPath = getProjectRegisterPath(project);
  if (!registerPath) {
    throw new Error(
      `Cannot verify derived_from item in configured project ${projectId}: project_register_path is not set`,
    );
  }
  if (projectId !== currentProjectId) {
    const repoRoot = specdojoRootDir();
    const branch = resolveProjectIntegrationBranch(projectId, project);
    if (!refExists(repoRoot, `refs/heads/${branch}`)) {
      throw new Error(
        `Cannot verify derived_from item in project ${projectId}: ` +
          `integration branch does not exist locally: ${branch}`,
      );
    }
    return itemIdsInRefs(repoRoot, [branch], registerPath);
  }
  const absolutePath = resolve(specdojoRootDir(), registerPath);
  return new Set(loadRegisterItemDocs(absolutePath).map((doc) => doc.id));
}

function validateDerivedFromWithConfig(
  opts: {
    projectId: string;
    itemId: string;
    derivedFrom: readonly string[];
  },
  config: SpecDojoConfig,
  idsByProject: Map<string, ProjectItemIds>,
): void {
  for (const ref of opts.derivedFrom) {
    const parsed = parseRegisterItemRef(ref, opts.projectId);
    if (!parsed) {
      throw new Error(`Invalid --from item ID: "${ref}". Use PJR-XXXX or <project-id>:PJR-XXXX`);
    }
    if (parsed.projectId === opts.projectId && parsed.itemId === opts.itemId) {
      throw new Error(`Item ${opts.itemId} cannot derive from itself`);
    }
    let ids = idsByProject.get(parsed.projectId);
    if (ids === undefined) {
      ids = configuredItemIds(config, parsed.projectId, opts.projectId);
      idsByProject.set(parsed.projectId, ids);
    }
    if (!(ids instanceof Set)) {
      process.stderr.write(
        `WARN: ${opts.itemId}: cannot verify derived_from ${ref} ` +
          `in external project ${parsed.projectId}: ${ids.unverifiable}\n`,
      );
      continue;
    }
    if (!ids.has(parsed.itemId)) {
      throw new Error(
        `Derived-from item not found: ${ref} (searched configured project ${parsed.projectId})`,
      );
    }
  }
}

export function validateDerivedFrom(opts: {
  projectId: string;
  itemId: string;
  derivedFrom: readonly string[] | undefined;
}): void {
  if (!opts.derivedFrom) return;
  const { config } = loadConfig();
  if (!config) throw new Error("register commands require specdojo.config.json");
  validateDerivedFromWithConfig({ ...opts, derivedFrom: opts.derivedFrom }, config, new Map());
}

export function validateDerivedFromDocs(paths: RegisterPaths): string[] {
  const docs = loadRegisterItemDocs(paths.projectRegisterPath);
  const derivedDocs = docs.filter((doc) => doc.item.derivedFrom !== undefined);
  if (derivedDocs.length === 0) return [];

  let config: SpecDojoConfig | null;
  try {
    ({ config } = loadConfig());
  } catch (error) {
    return [`derived_from: ${error instanceof Error ? error.message : String(error)}`];
  }
  if (!config) return ["derived_from: register commands require specdojo.config.json"];

  const errors: string[] = [];
  const idsByProject = new Map<string, ProjectItemIds>([
    [paths.projectId, new Set(docs.map((doc) => doc.id))],
  ]);
  for (const doc of derivedDocs) {
    try {
      validateDerivedFromWithConfig(
        {
          projectId: paths.projectId,
          itemId: doc.id,
          derivedFrom: doc.item.derivedFrom!,
        },
        config,
        idsByProject,
      );
    } catch (error) {
      errors.push(`${doc.filename}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  return errors;
}

function configuredExternalRegisterDirectories(paths: RegisterPaths): Array<{
  projectId: string;
  registerPath: string;
}> {
  let config: SpecDojoConfig | null;
  try {
    ({ config } = loadConfig());
  } catch {
    // `init --dry-run` may intentionally preserve an existing, non-SpecDojo config file.
    // The current project can still produce an empty/local derivation view in that case.
    return [];
  }
  if (!config) return [];
  const configuredCurrent = config.projects[paths.projectId];
  const configuredCurrentPath = configuredCurrent
    ? getProjectRegisterPath(configuredCurrent)
    : undefined;
  if (
    !configuredCurrentPath ||
    resolve(specdojoRootDir(), configuredCurrentPath) !== resolve(paths.projectRegisterPath)
  ) {
    return [];
  }

  return Object.entries(config.projects).flatMap(([projectId, project]) => {
    if (projectId === paths.projectId) return [];
    const registerPath = getProjectRegisterPath(project);
    if (!registerPath) return [];
    const absolutePath = resolve(specdojoRootDir(), registerPath);
    return existsSync(absolutePath) ? [{ projectId, registerPath: absolutePath }] : [];
  });
}

export function collectDerivedRegisterRelations(
  paths: RegisterPaths,
  currentItems: readonly RegisterItemView[],
  relationField: "derivedFrom" | "dependsOn" = "derivedFrom",
): DerivedRegisterRelation[] {
  const relations: DerivedRegisterRelation[] = [];
  const collect = (
    projectId: string,
    items: ReadonlyArray<{ item: PjrItem; ticketPath: string }>,
  ): void => {
    for (const item of items) {
      for (const ref of item.item[relationField] ?? []) {
        const source = parseRegisterItemRef(ref, projectId);
        if (!source || source.projectId !== paths.projectId) continue;
        relations.push({
          sourceId: source.itemId,
          derivedProjectId: projectId,
          derivedItem: item.item,
          derivedTicketPath: item.ticketPath,
        });
      }
    }
  };

  collect(
    paths.projectId,
    currentItems.flatMap((view) =>
      view.ticketPath ? [{ item: view.item, ticketPath: view.ticketPath }] : [],
    ),
  );
  for (const project of configuredExternalRegisterDirectories(paths)) {
    collect(
      project.projectId,
      loadRegisterItemDocs(project.registerPath).map((doc) => ({
        item: doc.item,
        ticketPath: doc.path,
      })),
    );
  }
  return relations.sort((left, right) => {
    if (left.sourceId !== right.sourceId) return left.sourceId < right.sourceId ? -1 : 1;
    if (left.derivedProjectId !== right.derivedProjectId) {
      return left.derivedProjectId < right.derivedProjectId ? -1 : 1;
    }
    if (left.derivedItem.id === right.derivedItem.id) return 0;
    return left.derivedItem.id < right.derivedItem.id ? -1 : 1;
  });
}
