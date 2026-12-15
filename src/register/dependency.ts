import { basename } from "node:path";
import { gitOutput, gitResult } from "../shared/git.js";
import {
  getProjectRegisterPath,
  loadConfig,
  specdojoRootDir,
  type SpecDojoConfig,
} from "../shared/specdojo-config.js";
import type { RegisterPaths } from "./command-types.js";
import { resolveProjectIntegrationBranch } from "./cross-project.js";
import { parseRegisterItemRef } from "./derivation.js";
import { loadRegisterItemDocs, readRegisterItemContent, type PjrItem } from "./item.js";

export function normalizeDependsOn(values: string[] | undefined): string[] | undefined {
  if (values === undefined) return undefined;
  const refs = [...new Set(values.map((value) => value.trim()).filter(Boolean))];
  if (refs.includes("-")) {
    if (refs.length !== 1) throw new Error("--depends-on - cannot be combined with other item IDs");
    return undefined;
  }
  if (refs.length === 0) throw new Error("--depends-on must contain a register item ID");
  return refs;
}

/** Items of another configured project, keyed by display ID. Throws when they cannot be read. */
export type RegisterProjectItemsLoader = (projectId: string) => Map<string, PjrItem>;

/**
 * Read other projects of the repository at `repoRoot` from their local integration branches, the
 * same refs used to verify derived_from, never from unrelated worktrees. `config` is read lazily so
 * an item without cross-project dependencies does not need the config.
 */
export function integrationBranchItemsLoader(
  repoRoot: string,
  readConfig: () => SpecDojoConfig | null,
): RegisterProjectItemsLoader {
  return (projectId) => {
    const project = readConfig()?.projects[projectId];
    if (!project) throw new Error(`depends_on: unknown project ${projectId}`);
    const registerPath = getProjectRegisterPath(project);
    if (!registerPath)
      throw new Error(`depends_on: project_register_path is not set for ${projectId}`);
    const branch = resolveProjectIntegrationBranch(projectId, project);
    if (
      gitResult(repoRoot, ["show-ref", "--verify", "--quiet", `refs/heads/${branch}`]).status !== 0
    ) {
      throw new Error(`depends_on: integration branch does not exist locally: ${branch}`);
    }
    const files = gitOutput(repoRoot, [
      "ls-tree",
      "-r",
      "--name-only",
      branch,
      "--",
      registerPath.replaceAll("\\", "/"),
    ]);
    const items = new Map<string, PjrItem>();
    for (const file of files.split(/\r?\n/).filter(Boolean)) {
      if (!/^pjr-[0-9a-z]{4}-.+\.md$/.test(basename(file))) continue;
      const parsed = readRegisterItemContent(
        gitOutput(repoRoot, ["show", `${branch}:${file}`]),
        basename(file),
      );
      if (parsed) items.set(parsed.id, parsed.item);
    }
    return items;
  };
}

// Each operation gets a fresh snapshot. `local` is the project's own items; other projects come
// from `loadOther`, cached for the operation.
function dependencyGraph(
  projectId: string,
  local: Map<string, PjrItem>,
  loadOther: RegisterProjectItemsLoader,
) {
  const projects = new Map<string, Map<string, PjrItem>>([[projectId, local]]);
  const projectItems = (id: string): Map<string, PjrItem> => {
    const cached = projects.get(id);
    if (cached) return cached;
    const items = loadOther(id);
    projects.set(id, items);
    return items;
  };
  const lookup = (ref: string, ownerProjectId: string) => {
    const parsed = parseRegisterItemRef(ref, ownerProjectId);
    if (!parsed)
      throw new Error(
        `Invalid depends_on item ID: "${ref}". Use PJR-XXXX or <project-id>:PJR-XXXX`,
      );
    const item = projectItems(parsed.projectId).get(parsed.itemId);
    if (!item)
      throw new Error(
        `Depends-on item not found: ${ref} (searched configured project ${parsed.projectId})`,
      );
    return { ...parsed, key: `${parsed.projectId}:${parsed.itemId}`, item };
  };
  const visited = new Set<string>();
  const visiting: string[] = [];
  const visit = (item: PjrItem, ownerProjectId: string): void => {
    const key = `${ownerProjectId}:${item.id}`;
    if (visiting.includes(key))
      throw new Error(`depends_on cycle: ${[...visiting, key].join(" -> ")}`);
    if (visited.has(key)) return;
    visiting.push(key);
    for (const ref of item.dependsOn ?? []) {
      const target = lookup(ref, ownerProjectId);
      if (target.key === key) throw new Error(`Item ${key} cannot depend on itself`);
      visit(target.item, target.projectId);
    }
    visiting.pop();
    visited.add(key);
  };
  return { local, lookup, visit };
}

function workingTreeGraph(paths: RegisterPaths, replacement?: PjrItem) {
  const local = new Map(
    loadRegisterItemDocs(paths.projectRegisterPath).map((doc) => [doc.id, doc.item]),
  );
  if (replacement) local.set(replacement.id, replacement);
  return dependencyGraph(
    paths.projectId,
    local,
    integrationBranchItemsLoader(specdojoRootDir(), () => loadConfig().config),
  );
}

export function validateRegisterDependencies(paths: RegisterPaths, replacement?: PjrItem): void {
  const graph = workingTreeGraph(paths, replacement);
  for (const item of graph.local.values()) graph.visit(item, paths.projectId);
}

export function validateRegisterDependencyDocs(paths: RegisterPaths): string[] {
  try {
    validateRegisterDependencies(paths);
    return [];
  } catch (error) {
    return [error instanceof Error ? error.message : String(error)];
  }
}

/**
 * Why `item` cannot start yet because of depends_on, or undefined when nothing blocks it. The
 * project's own items are `local` (replaced by `item`), other projects come from `loadOther`.
 * `registerDependencyBlockReason` and `coordinator collect` share this judgment.
 */
export function dependencyBlockReason(
  projectId: string,
  item: PjrItem,
  local: ReadonlyMap<string, PjrItem>,
  loadOther: RegisterProjectItemsLoader,
): string | undefined {
  if (!item.dependsOn?.length) return undefined;
  try {
    const graph = dependencyGraph(projectId, new Map(local).set(item.id, item), loadOther);
    graph.visit(item, projectId);
    const pending = item.dependsOn.flatMap((ref) => {
      const target = graph.lookup(ref, projectId);
      return ["done", "decided"].includes(target.item.status)
        ? []
        : [`${ref} (${target.item.status})`];
    });
    return pending.length ? `Unfinished depends_on: ${pending.join(", ")}` : undefined;
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
}

export function registerDependencyBlockReason(
  paths: RegisterPaths,
  item: PjrItem,
): string | undefined {
  if (!item.dependsOn?.length) return undefined;
  let local: Map<string, PjrItem>;
  try {
    local = new Map(
      loadRegisterItemDocs(paths.projectRegisterPath).map((doc) => [doc.id, doc.item]),
    );
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
  return dependencyBlockReason(
    paths.projectId,
    item,
    local,
    integrationBranchItemsLoader(specdojoRootDir(), () => loadConfig().config),
  );
}
