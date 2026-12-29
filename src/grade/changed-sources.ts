import type { GradeResult } from "../shared/grade-result.js";
import {
  createGradeSourceContext,
  gradeSourceStatusMatches,
  loadViewpointsIfConfigured,
  resolveGradeSourceHashes,
  resolveSafeMarkdownPath,
} from "./targets.js";
import { VIEWPOINTS_SOURCE_KEY } from "./viewpoints-source.js";

/**
 * `source_hashes` keys whose current content differs from the one the stored grade was based on:
 * dependencies, comparison sources, the rulebook, the authoring standard, and the viewpoints.
 * Only content is compared, so grading a source again without editing it is not a change.
 *
 * A source without a record counts as changed because its freshness cannot be shown. The exception
 * is the viewpoints, which results recorded before PJR-S7X7 never have: those compare the rubric
 * version, so that the existing results are not all graded again.
 */
export function changedGradeSources(opts: {
  subjectPath: string;
  projectId: string;
  rootDir: string;
  result: Pick<GradeResult, "target" | "rubric" | "source_hashes">;
}): string[] {
  const { subjectPath, projectId, rootDir, result } = opts;
  const viewpoints = loadViewpointsIfConfigured(projectId, rootDir);
  const current = resolveGradeSourceHashes(
    { path: subjectPath, target: result.target, project: projectId, viewpoints },
    rootDir,
  );
  const context = createGradeSourceContext(projectId, rootDir);
  const documentPath = resolveSafeMarkdownPath(subjectPath, rootDir, projectId);
  return Object.entries(current)
    .filter(([key, hash]) => {
      const recorded = result.source_hashes?.[key];
      if (key === VIEWPOINTS_SOURCE_KEY && recorded === undefined) {
        const rubricId = viewpoints?.grade_rubric?.id;
        return rubricId !== undefined && result.rubric !== rubricId;
      }
      return recorded !== hash && !gradeSourceStatusMatches(key, recorded, documentPath, context);
    })
    .map(([key]) => key);
}
