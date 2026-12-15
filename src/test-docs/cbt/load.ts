import { readFile } from "node:fs/promises";
import path from "node:path";
import { matchesTestPath } from "../paths.js";
import { indexRequirementDocuments, readRequirementDocument } from "../requirements.js";
import type { RequirementDocument } from "../types.js";
import { parseCbtReportConfig } from "./config.js";
import { readContractsDocument } from "./contracts.js";
import { cbtFail, CbtInputError } from "./errors.js";
import { parseTestInventory } from "./inventory.js";
import { isManualRow } from "./placement.js";
import { readSmokeDocument } from "./smoke.js";
import { locationText } from "./table.js";
import type { CbtReportConfig, ContractsDocument, SmokeDocument, TestInventory } from "./types.js";

export interface CbtInputs {
  config: CbtReportConfig;
  contracts: ContractsDocument;
  smoke: SmokeDocument | null;
  // 母集団はまだ当てはめていない（契約一覧の `population` を正本とする）。
  requirements: RequirementDocument[];
  inventories: TestInventory[];
}

async function readText(root: string, relative: string, purpose: string): Promise<string> {
  try {
    return await readFile(path.resolve(root, relative), "utf8");
  } catch (error) {
    throw new CbtInputError(`${relative}: cannot read ${purpose}`, { cause: error });
  }
}

// 旧形式と共有する部品の誤りを、検査不能（終了コード 2）として投げ直す。
function asInputError<T>(read: () => T): T {
  try {
    return read();
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new CbtInputError(message, { cause: error });
  }
}

async function loadRequirements(
  root: string,
  config: CbtReportConfig,
): Promise<RequirementDocument[]> {
  const documents: RequirementDocument[] = [];
  for (const source of config.requirements) {
    const content = await readText(root, source.path, "requirement document");
    documents.push(
      asInputError(() =>
        readRequirementDocument(content, { ...source, population: true, items: null }),
      ),
    );
  }
  asInputError(() =>
    indexRequirementDocuments(
      documents,
      `set a different id in requirements of ${config.configPath}`,
    ),
  );
  return documents;
}

// 設定の置き場と、表の「テストの置き場」の食い違いを止める（K-01・K-07）。
function checkPlacements(
  config: CbtReportConfig,
  contracts: ContractsDocument,
  smoke: SmokeDocument | null,
): void {
  const { internalTests, manualRecords } = config;
  if (internalTests !== null) {
    for (const row of [...contracts.rows, ...(smoke?.rows ?? [])]) {
      const placement = row.placement.path;
      if (matchesTestPath(placement, internalTests) || matchesTestPath(internalTests, placement)) {
        cbtFail(
          locationText(row.at),
          `テストの置き場 ${placement} overlaps internal_tests ${internalTests}`,
        );
      }
    }
  }
  for (const row of contracts.rows) {
    if (isManualRow(row, manualRecords) && row.placement.kind === "directory") {
      cbtFail(
        locationText(row.at),
        `テストの置き場 ${row.placement.path} is under manual_records and must be one record file`,
      );
    }
  }
}

// CBT 向けの設定と、設定が指す入力を読む。
// 実行の記録は、レポートと結ぶときに読むため、ここでは読まない（PJR-6FRM の段 4）。
export async function loadCbtInputs(root: string, configPath: string): Promise<CbtInputs> {
  const config = parseCbtReportConfig(await readText(root, configPath, "config"), configPath);
  const contracts = readContractsDocument(
    await readText(root, config.contracts, "contracts document"),
    config.contracts,
  );
  const smoke =
    config.smoke === null
      ? null
      : readSmokeDocument(await readText(root, config.smoke, "smoke document"), config.smoke);
  checkPlacements(config, contracts, smoke);
  if (config.requirements.length > 0 && contracts.population === null) {
    cbtFail(
      config.contracts,
      "概要 has no population table (要求の文書, 項目, 扱い, 理由), but requirements are configured",
    );
  }
  const requirements = await loadRequirements(root, config);
  const inventories: TestInventory[] = [];
  for (const inventory of config.inventories) {
    inventories.push(
      parseTestInventory(await readText(root, inventory, "test inventory"), inventory),
    );
  }
  return { config, contracts, smoke, requirements, inventories };
}
