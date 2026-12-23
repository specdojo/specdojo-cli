/** Execution mode shared by configuration and exec modules. */
export type TaskMode = "edit" | "review";

/** Pipeline role shared by agent configuration and exec modules. */
export type AgentStageRole = "executor" | "reporter";

/** Task scheduling strategy shared by configuration and exec modules. */
export type SchedulerStrategy = "critical-first" | "fifo";

// タスクの進め方プロファイル。draft は文脈で任された範囲を調べて下書きし、
// fully-guided は宣言された参照だけで既存成果物を磨き込む。
// fully-guided / recipe-guided / freeform は参考資料をどの程度参照するかを表し、
// <kind>-maintenance は成果物や finding が指す規範を根拠に対象の参考資料を見直す進め方
// （参照の向きが逆転する）。
// bootstrap は成果物とその参考資料一式（rulebook/recipe/sample/template）を一貫した一組として
// 同一タスクで作成・整備する進め方（初期立ち上げ専用）。
// retrofit は宣言済みの実装エビデンスを現在動作の根拠として読み、成果物へ反映・新設する。
// condense は 1 文書の冗長さを直し、修正・保持の記録と原因を result に残す。
// cross-deliverable-dedup は明示した成果物群を横断して正本を選び、重複を要約と参照へ置換する。
// cross-deliverable-check は採点の前に成果物群を一式として通して読み、文書間の食い違い・範囲の漏れ・
// 置き場の誤りを記録し、根拠のあるものだけを直す。
// finalize は human が成果物のみを最終確認して status を ready へ確定する進め方、
// bootstrap-finalize は bootstrap と対になり、成果物と参考資料一式をまとめて確定する進め方。
// catalog-planning / strategy-planning は register の domain / track 単位で計画を生成する。
export const APPROACHES = [
  "draft",
  "fully-guided",
  "condense",
  "recipe-guided",
  "freeform",
  "bootstrap",
  "catalog-planning",
  "strategy-planning",
  "rulebook-authoring",
  "recipe-authoring",
  "sample-authoring",
  "template-authoring",
  "retrofit",
  "cross-deliverable-dedup",
  "cross-deliverable-check",
  "rulebook-maintenance",
  "recipe-maintenance",
  "sample-maintenance",
  "template-maintenance",
  "finalize",
  "bootstrap-finalize",
] as const;

export type Approach = (typeof APPROACHES)[number];

// Frontier is above expert and requires an explicit tier request or a named agent.
export const PROFICIENCIES = ["low", "normal", "high", "expert", "frontier"] as const;

export type Proficiency = (typeof PROFICIENCIES)[number];

export function isProficiency(value: unknown): value is Proficiency {
  return PROFICIENCIES.some((proficiency) => proficiency === value);
}

export type AgentAssignment = {
  executor: string;
  reporter?: string;
};
