// 名前の決まった段。導通テストの段の suites は道筋の表（`smoke`）と結ぶ。シナリオの契約のテストの段の
// 行のテストにだけ、要求の ID の tag を付ける。ほかの段の名前は、利用者が決めた文字のまま比べる。
import { isLabel, type TestDocsTranslator } from "../messages/index.js";

const FIXED_STAGES = ["stage.smoke", "stage.scenario"] as const;
type FixedStage = (typeof FIXED_STAGES)[number];

export function isStage(stage: string, fixed: FixedStage): boolean {
  return isLabel(stage, fixed);
}

/** 段の名前。名前の決まった段は、設定の言語の名前にそろえる。 */
export function stageName(stage: string, t: TestDocsTranslator): string {
  const fixed = FIXED_STAGES.find((key) => isStage(stage, key));
  return fixed === undefined ? stage : t(fixed);
}

/** 名前の決まった段は、設定と契約一覧に別の言語で書かれていても同じ段とみなす。 */
export function sameStage(left: string, right: string): boolean {
  return left === right || FIXED_STAGES.some((key) => isStage(left, key) && isStage(right, key));
}

/** 頻度を括弧で添えた段の名前。 */
export function stageLabel(stage: string, frequency: string | null, t: TestDocsTranslator): string {
  const name = stageName(stage, t);
  return frequency === null ? name : t("stage.withFrequency", { stage: name, frequency });
}
