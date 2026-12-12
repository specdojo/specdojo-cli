// Accessors that resolve the document paths of a project config against its base_path.
import { posix } from "node:path";
import { warnDeprecated } from "./deprecation.js";
import type { SpecDojoProjectConfig, SpecDojoRepoConfig } from "./specdojo-config.js";

export const DEFAULT_PROJECT_CONTEXT = ["prj-overview"] as const;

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
