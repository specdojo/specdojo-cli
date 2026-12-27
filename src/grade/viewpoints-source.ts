import type { ReviewViewpointsDoc } from "../review/types.js";
import { gradedViewpoints, isRecord, type GradeTarget } from "./core.js";
import { gradeContentHash } from "./result.js";

// キー順に依存しない直列化。YAML 上のキー順の入れ替えで hash が変わらないようにする。
export function stableJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map((item) => stableJson(item)).join(",")}]`;
  if (isRecord(value)) {
    const keys = Object.keys(value)
      .filter((key) => value[key] !== undefined)
      .sort();
    return `{${keys.map((key) => `${JSON.stringify(key)}:${stableJson(value[key])}`).join(",")}}`;
  }
  return JSON.stringify(value) ?? "null";
}

/** `source_hashes` key of the viewpoints and the rubric that apply to the document. */
export const VIEWPOINTS_SOURCE_KEY = "viewpoints";

// 適用される観点とルーブリックだけを hash する。ほかの文書だけに効く観点の変更で採点し直さない。
export function viewpointsSourceHash(
  viewpoints: ReviewViewpointsDoc,
  target: GradeTarget,
  metadata: Record<string, unknown>,
): string {
  const rubric = viewpoints.grade_rubric;
  return gradeContentHash(
    stableJson({
      viewpoints: gradedViewpoints(viewpoints, target, metadata),
      rubric: rubric && { ...rubric, weights: rubric.weights?.[target] },
    }),
  );
}
