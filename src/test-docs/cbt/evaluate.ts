import { testDocsTranslator, type TestDocsTranslator } from "../messages/index.js";
import { loadCbtInputs, type CbtInputs } from "./load.js";
import { loadMatchContext } from "./match-context.js";
import { compareFindings, matchCbt, type RequirementMatch } from "./match.js";
import { attachResults, bindRuns, type CbtResults } from "./results.js";
import { loadCbtRuns, type CbtRun } from "./runs.js";
import type { CbtFinding, CbtReportConfig, TestInventory } from "./types.js";

export interface CbtEvaluation extends CbtResults {
  config: CbtReportConfig;
  inputs: CbtInputs;
  // 収集一覧とすべての実行の記録に共通の commit。
  commit: string;
  inventories: TestInventory[];
  runs: CbtRun[];
  requirements: RequirementMatch[];
  findings: CbtFinding[];
}

// CBT 向けの設定が指す入力を読み、照合と結果をまとめて返す。何も書かない。
// 入力の誤りや不足、版の違いは検査不能（CbtInputError、終了コード 2）とする。
export async function evaluateCbt(
  root: string,
  configPath: string,
  options: { commit: string | null; t?: TestDocsTranslator },
): Promise<CbtEvaluation> {
  const t = options.t ?? testDocsTranslator();
  const inputs = await loadCbtInputs(root, configPath, t);
  const { config } = inputs;
  const { commit, runs } = loadCbtRuns(root, config, inputs.inventories, options.commit, t);
  // レポートにだけ残る要求の tag（実行時の annotation）も照合に使うため、先に結果と結ぶ。
  const bound = bindRuns(inputs.inventories, runs);
  const match = matchCbt({
    ...inputs,
    inventories: bound.inventories,
    context: loadMatchContext(root, config),
    t,
  });
  return {
    ...attachResults(match, config, bound),
    config,
    inputs,
    commit,
    inventories: bound.inventories,
    runs,
    requirements: match.requirements,
    findings: [...match.findings, ...bound.findings].sort(compareFindings),
  };
}
