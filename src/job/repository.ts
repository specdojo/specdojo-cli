import { requireRepoRoot } from "../shared/specdojo-config.js";
import type { JobDefinition, JobPaths } from "./definition.js";

export type JobRepository = { name: string; root: string };

/**
 * Resolves the repository a Job examines from the project configuration. Returns undefined for
 * a Job without `repo` (the project repository). An undeclared or missing repository is an
 * error, so a Job never falls back to examining the project repository by accident.
 */
export function resolveJobRepository(
  paths: Pick<JobPaths, "projectId" | "rootDir" | "repos">,
  definition: Pick<JobDefinition, "id" | "repo">,
): JobRepository | undefined {
  if (!definition.repo) return undefined;
  const repo = paths.repos.find((candidate) => candidate.name === definition.repo);
  if (!repo) {
    throw new Error(
      `${definition.id}: repo "${definition.repo}" is not declared in projects.${paths.projectId}.repos`,
    );
  }
  return { name: repo.name, root: requireRepoRoot(paths.rootDir, repo) };
}
