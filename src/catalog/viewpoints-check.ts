import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { KATA_DIRS, type GradeTarget } from "../grade/core.js";
import { resolveViewpointsDoc } from "../review/plan.js";
import { isTrashedPath } from "../shared/catalog-paths.js";
import type { ReviewViewpoint } from "../review/types.js";
import { commonViewpointsPath } from "../shared/viewpoints-scaffold.js";
import { getProjectViewpointsPath, type SpecDojoProjectConfig } from "../shared/specdojo-config.js";

/** Viewpoints that done_criteria[].viewpoint is checked against, keyed by viewpoint id. */
export type CatalogViewpoints = ReadonlyMap<string, Pick<ReviewViewpoint, "id" | "grade_targets">>;

/**
 * Resolve the viewpoints a project's catalog is checked against: the project's `viewpoints_path`
 * (inheritance resolved), or the common viewpoints when it is unset. When `viewpoints_path` is set
 * but the file is missing, the check is skipped with one warning.
 */
export function loadCatalogViewpoints(
  project: SpecDojoProjectConfig | undefined,
  rootDir: string,
): { viewpoints?: CatalogViewpoints; warning?: string } {
  const configured = project ? getProjectViewpointsPath(project) : undefined;
  const path = configured ? resolve(rootDir, configured) : commonViewpointsPath();
  if (configured && !existsSync(path)) {
    return {
      warning: `viewpoints_path not found: ${configured}; skipped done_criteria viewpoint check`,
    };
  }
  const doc = resolveViewpointsDoc(path);
  return {
    viewpoints: new Map((doc.viewpoints ?? []).map((viewpoint) => [viewpoint.id, viewpoint])),
  };
}

/**
 * Whether grade reads this catalog item's done_criteria as a deliverable. Documents in the kata
 * directories (`docs/ja/specdojo/<rulebooks|recipes|samples|templates>/`, optionally
 * `<repo>:`-qualified) are graded as kata, which does not use done_criteria, and trashed
 * documents are not graded.
 */
export function isDeliverableGradedPath(resolvedPath: string | undefined): boolean {
  if (!resolvedPath) return true;
  const rel = resolvedPath.replace(/^[a-z0-9-]+:/, "").replace(/^\/+/, "");
  if (isTrashedPath(rel)) return false;
  return !KATA_DIRS.some((dir) => {
    const marker = `docs/ja/specdojo/${dir}/`;
    return rel.startsWith(marker) || rel.includes(`/${marker}`);
  });
}

/**
 * A done_criteria viewpoint must exist. For an item graded as a deliverable, its grade_targets
 * must also include `deliverable`; a viewpoint without grade_targets applies to every target.
 */
export function doneCriterionViewpointProblem(
  viewpointId: string,
  viewpoints: CatalogViewpoints,
  gradedAsDeliverable = true,
): string | undefined {
  const viewpoint = viewpoints.get(viewpointId);
  if (!viewpoint) return `done_criteria viewpoint not defined: ${viewpointId}`;
  const target: GradeTarget = "deliverable";
  if (
    gradedAsDeliverable &&
    viewpoint.grade_targets !== undefined &&
    !viewpoint.grade_targets.includes(target)
  ) {
    return `done_criteria viewpoint cannot grade deliverables (grade_targets: [${viewpoint.grade_targets.join(", ")}]): ${viewpointId}`;
  }
  return undefined;
}
