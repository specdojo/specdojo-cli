// The one place that decides which project a command works on when `--project` is omitted. Every
// command goes through it, so that all of them select the same project in the same order.

import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { gitProbe } from "./git.js";
import { readGitPointer } from "./git-pointer.js";
import type { SpecDojoConfig, SpecDojoProjectConfig } from "./specdojo-config.js";

const HEADS_PREFIX = "refs/heads/";
/** What HEAD names in a repository whose refs are in the reftable format instead of files. */
const REFTABLE_HEAD = `${HEADS_PREFIX}.invalid`;

type SelectableConfig = Pick<SpecDojoConfig, "current_project" | "projects">;

/** Where the selected project came from, in order of priority. */
export type ProjectSelectionSource =
  "--project" | "SPECDOJO_PROJECT" | "branch" | "current_project" | "projects";

export type ProjectSelection = { projectId: string; source: ProjectSelectionSource };

/** Branch a project integrates into; `project/<project-id>/develop` unless configured. */
export function resolveProjectIntegrationBranch(
  projectId: string,
  project: Pick<SpecDojoProjectConfig, "integration_branch">,
): string {
  return project.integration_branch?.trim() || `project/${projectId}/develop`;
}

function readText(path: string): string | undefined {
  try {
    return readFileSync(path, "utf8");
  } catch {
    return undefined;
  }
}

/**
 * Branch checked out in the working tree at `rootDir`. Undefined, never an error, with a detached
 * HEAD, outside a Git repository, and on a branch without a commit. Read from files, because
 * resolving one document may select the project hundreds of times.
 */
export function checkedOutBranch(rootDir: string): string | undefined {
  const { gitDir, commonDir } = readGitPointer(rootDir);
  if (!gitDir || !commonDir) return undefined;
  const ref = /^ref: (\S+)\s*$/u.exec(readText(join(gitDir, "HEAD")) ?? "")?.[1];
  if (!ref?.startsWith(HEADS_PREFIX)) return undefined;
  if (ref === REFTABLE_HEAD) {
    const head = gitProbe(rootDir, ["rev-parse", "--symbolic-full-name", "HEAD"]);
    return head.status === 0 && head.stdout.startsWith(HEADS_PREFIX)
      ? head.stdout.slice(HEADS_PREFIX.length)
      : undefined;
  }
  const hasCommit =
    existsSync(join(commonDir, ...ref.split("/"))) ||
    (readText(join(commonDir, "packed-refs")) ?? "")
      .split(/\r?\n/u)
      .some((line) => line.endsWith(` ${ref}`));
  return hasCommit ? ref.slice(HEADS_PREFIX.length) : undefined;
}

/**
 * Declared project that a branch name belongs to: the project that integrates into it, else the one
 * named by `project/<id>/`, `feature/<id>/` or `exec/<id>-`. A branch that several projects
 * integrate into (a single `develop`) belongs to none of them.
 */
export function projectIdForBranch(
  config: Pick<SpecDojoConfig, "projects">,
  branch: string,
): string | undefined {
  const projectIds = Object.keys(config.projects ?? {});
  const integrating = projectIds.filter(
    (id) => resolveProjectIntegrationBranch(id, config.projects[id] ?? {}) === branch,
  );
  if (integrating.length > 0) return integrating.length === 1 ? integrating[0] : undefined;
  // `exec/<id>-<task>` has no fixed end of the ID, so of `app` and `app-web` the longer one wins.
  return projectIds
    .filter((id) =>
      [`project/${id}/`, `feature/${id}/`, `exec/${id}-`].some((prefix) =>
        branch.startsWith(prefix),
      ),
    )
    .sort((left, right) => right.length - left.length)[0];
}

/**
 * Project that the working tree at `rootDir` belongs to, without `--project` and
 * `SPECDOJO_PROJECT`: its branch, `current_project`, then the first entry of `projects`.
 */
export function selectWorkingTreeProject(
  config: SelectableConfig | null,
  rootDir: string,
): ProjectSelection | undefined {
  if (!config) return undefined;
  const projectIds = Object.keys(config.projects ?? {});
  const branch = projectIds.length > 0 ? checkedOutBranch(rootDir) : undefined;
  const branchProject = branch === undefined ? undefined : projectIdForBranch(config, branch);
  if (branchProject) return { projectId: branchProject, source: "branch" };
  // Some callers read the config without validating it.
  const current: unknown = config.current_project;
  if (typeof current === "string" && current.trim()) {
    return { projectId: current.trim(), source: "current_project" };
  }
  return projectIds[0] ? { projectId: projectIds[0], source: "projects" } : undefined;
}

/**
 * Project a command works on: `--project`, `SPECDOJO_PROJECT`, the branch of `rootDir`,
 * `current_project`, then the first entry of `projects`. `rootDir` is the working tree whose files
 * the command reads, which is not always the one the command was typed in. Undefined when none of
 * them names a project. The ID is not checked against `projects`; the caller reports an unknown one.
 */
export function selectProject(
  config: SelectableConfig | null,
  projectOption: string | undefined,
  rootDir: string,
  env: NodeJS.ProcessEnv = process.env,
): ProjectSelection | undefined {
  const option = projectOption?.trim();
  if (option) return { projectId: option, source: "--project" };
  const fromEnv = env.SPECDOJO_PROJECT?.trim();
  if (fromEnv) return { projectId: fromEnv, source: "SPECDOJO_PROJECT" };
  return selectWorkingTreeProject(config, rootDir);
}

/** ID of `selectProject`, or an empty string when nothing names a project. */
export function selectConfigProjectId(
  config: SelectableConfig | null,
  projectOption: string | undefined,
  rootDir: string,
  env: NodeJS.ProcessEnv = process.env,
): string {
  return selectProject(config, projectOption, rootDir, env)?.projectId ?? "";
}
