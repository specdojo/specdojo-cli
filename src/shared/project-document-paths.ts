import { posix } from "node:path";
import { loadConfig, type SpecDojoConfig, type SpecDojoProjectConfig } from "./specdojo-config.js";

// project の文書の置き場を、設定の `base_path` から引く。既定の置き場（`docs/ja/projects/`）の下は
// 設定に無い project も含めて 1 つの置き場として扱う。

/** Directory that holds project documents when no `base_path` says otherwise. */
export const DEFAULT_PROJECTS_DIRECTORY = "docs/ja/projects";

type ProjectLocation = Pick<SpecDojoProjectConfig, "base_path">;

/** The configuration, or null when it is missing or unreadable. */
export function readableConfig(rootDir: string): SpecDojoConfig | null {
  try {
    return loadConfig(rootDir).config;
  } catch {
    return null;
  }
}

/**
 * Normalized repository-relative `base_path`. Undefined when it is not set, or names the top of the
 * repository or a location outside it, which hold more than the documents of a project.
 */
export function projectBasePath(project: ProjectLocation | undefined): string | undefined {
  const basePath: unknown = project?.base_path;
  if (typeof basePath !== "string" || basePath.trim() === "") return undefined;
  const normalized = posix.normalize(`${basePath.trim().replaceAll("\\", "/")}/`).slice(0, -1);
  return normalized === "." || /^(?:\.\.)?(?:\/|$)/.test(normalized) ? undefined : normalized;
}

/** `<locale>` of a `base_path` of `docs/<locale>/projects/...`. */
export function projectDocumentLocale(project: ProjectLocation | undefined): string | undefined {
  return /^docs\/([^/]+)\/projects(?:\/|$)/.exec(projectBasePath(project) ?? "")?.[1];
}

export function isInDirectory(path: string, directory: string): boolean {
  return path === directory || path.startsWith(`${directory}/`);
}

/** Directory of the documents of a project: its `base_path` unless that is in the default one. */
export function projectDocumentsDirectory(project: ProjectLocation | undefined): string {
  const basePath = projectBasePath(project);
  return basePath === undefined || isInDirectory(basePath, DEFAULT_PROJECTS_DIRECTORY)
    ? DEFAULT_PROJECTS_DIRECTORY
    : basePath;
}

/** The default directory and those of the configured projects, without duplicates. */
export function allProjectDocumentsDirectories(config: SpecDojoConfig | null): string[] {
  return [
    ...new Set([
      DEFAULT_PROJECTS_DIRECTORY,
      ...Object.values(config?.projects ?? {}).map(projectDocumentsDirectory),
    ]),
  ];
}
