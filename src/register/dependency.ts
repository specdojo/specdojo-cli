import { basename } from "node:path";
import { gitOutput } from "../shared/git.js";
import {
  getProjectRegisterPath,
  loadConfig,
  specdojoRootDir,
  type SpecDojoConfig,
} from "../shared/specdojo-config.js";
import type { RegisterPaths } from "./command-types.js";
import { parseRegisterItemRef } from "./derivation.js";
import { existingRegisterRefs } from "./ref-snapshot.js";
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
 * The project is not usable by its configuration (not in `projects`, or no register path). It is a
 * typo or a configuration mistake, so even `register build` stops on it instead of warning.
 */
export class RegisterProjectConfigError extends Error {}

/**
 * Read other projects of the repository at `repoRoot` from Git refs, the same refs used to verify
 * derived_from, never from unrelated worktrees: the integration branch and, when the project
 * enables `sync`, the register sync branch (local and remote-tracking). An item found in several
 * refs is taken from the earliest one (the integration branch); the sync branch adds the items
 * published there before intake (PJR-HWRM). `config` is read lazily so an item without
 * cross-project dependencies does not need the config.
 */
export function registerRefsItemsLoader(
  repoRoot: string,
  readConfig: () => SpecDojoConfig | null,
): RegisterProjectItemsLoader {
  return (projectId) => {
    const project = readConfig()?.projects[projectId];
    if (!project) throw new RegisterProjectConfigError(`depends_on: unknown project ${projectId}`);
    const registerPath = getProjectRegisterPath(project);
    if (!registerPath)
      throw new RegisterProjectConfigError(
        `depends_on: project_register_path is not set for ${projectId}`,
      );
    const found = existingRegisterRefs(repoRoot, projectId, project);
    if ("unreadable" in found) {
      throw new Error(`depends_on: cannot read project ${projectId}: ${found.unreadable}`);
    }
    const items = new Map<string, PjrItem>();
    for (const ref of found.refs) {
      const files = gitOutput(repoRoot, [
        "ls-tree",
        "-r",
        "--name-only",
        ref,
        "--",
        registerPath.replaceAll("\\", "/"),
      ]);
      for (const file of files.split(/\r?\n/).filter(Boolean)) {
        if (!/^pjr-[0-9a-z]{4}-.+\.md$/.test(basename(file))) continue;
        const parsed = readRegisterItemContent(
          gitOutput(repoRoot, ["show", `${ref}:${file}`]),
          basename(file),
        );
        if (parsed && !items.has(parsed.id)) items.set(parsed.id, parsed.item);
      }
    }
    return items;
  };
}

/** Called for another project's item that cannot be found or read; the caller skips it. */
type OtherProjectMiss = (message: string) => void;

// Each operation gets a fresh snapshot. `local` is the project's own items; other projects come
// from `loadOther`, cached for the operation. Without `onOtherProjectMiss`, an item of another
// project that cannot be found or read is an error; with it, the item is reported and skipped.
// A project the configuration does not provide (`RegisterProjectConfigError`) is always an error.
function dependencyGraph(
  projectId: string,
  local: Map<string, PjrItem>,
  loadOther: RegisterProjectItemsLoader,
  onOtherProjectMiss?: OtherProjectMiss,
) {
  const projects = new Map<string, Map<string, PjrItem> | Error>([[projectId, local]]);
  const projectItems = (id: string): Map<string, PjrItem> => {
    let items = projects.get(id);
    if (items === undefined) {
      try {
        items = loadOther(id);
      } catch (error) {
        items = error instanceof Error ? error : new Error(String(error));
      }
      projects.set(id, items);
    }
    if (items instanceof Error) throw items;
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
      let target: ReturnType<typeof lookup>;
      try {
        target = lookup(ref, ownerProjectId);
      } catch (error) {
        const other = parseRegisterItemRef(ref, ownerProjectId);
        if (
          !onOtherProjectMiss ||
          !other ||
          other.projectId === projectId ||
          error instanceof RegisterProjectConfigError
        )
          throw error;
        onOtherProjectMiss(`${key}: ${error instanceof Error ? error.message : String(error)}`);
        continue;
      }
      if (target.key === key) throw new Error(`Item ${key} cannot depend on itself`);
      visit(target.item, target.projectId);
    }
    visiting.pop();
    visited.add(key);
  };
  return { local, lookup, visit };
}

function workingTreeGraph(
  paths: RegisterPaths,
  replacement?: PjrItem,
  onOtherProjectMiss?: OtherProjectMiss,
) {
  const local = new Map(
    loadRegisterItemDocs(paths.projectRegisterPath).map((doc) => [doc.id, doc.item]),
  );
  if (replacement) local.set(replacement.id, replacement);
  return dependencyGraph(
    paths.projectId,
    local,
    registerRefsItemsLoader(specdojoRootDir(), () => loadConfig().config),
    onOtherProjectMiss,
  );
}

/**
 * Strict check for `register add` / `register update` `--depends-on`: an item that cannot be
 * found, in this project or another, is an error so a typo stops at registration.
 */
export function validateRegisterDependencies(paths: RegisterPaths, replacement?: PjrItem): void {
  const graph = workingTreeGraph(paths, replacement);
  for (const item of graph.local.values()) graph.visit(item, paths.projectId);
}

/**
 * Check for rebuilding the views (`register build`): another project's item that cannot be found
 * or read is reported as a `WARN:` line and skipped, so the state of another project does not stop
 * this project's register. Missing items of this project, a project that is not configured (or has
 * no register path), and cycles are still errors.
 */
export function validateRegisterDependencyDocs(paths: RegisterPaths): string[] {
  try {
    const graph = workingTreeGraph(paths, undefined, (message) => {
      process.stderr.write(`WARN: cannot verify depends_on ${message}\n`);
    });
    for (const item of graph.local.values()) graph.visit(item, paths.projectId);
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
    registerRefsItemsLoader(specdojoRootDir(), () => loadConfig().config),
  );
}
