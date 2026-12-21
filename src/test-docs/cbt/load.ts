import { readFile } from "node:fs/promises";
import path from "node:path";
import { matchesTestPath } from "../paths.js";
import { indexRequirementDocuments, readRequirementDocument } from "../requirements.js";
import type { RequirementDocument } from "../types.js";
import type { TestDocsTranslator } from "../messages/index.js";
import { parseCbtReportConfig } from "./config.js";
import { missingPopulationMessage, readContractsDocument } from "./contracts.js";
import { asInputError, cbtFail, CbtInputError } from "./errors.js";
import { parseTestInventory } from "./inventory.js";
import { isManualRow } from "./placement.js";
import { sha256Of } from "./runs.js";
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
  // 読んだファイルのパスごとの SHA-256。
  sha256: Map<string, string>;
}

type ReadInput = (relative: string, purpose: string) => Promise<string>;

// 読んだ内容の SHA-256 を残しながら読む（読んだ後に変わったファイルの値を出力に書かないため）。
function inputReader(root: string, sha256: Map<string, string>): ReadInput {
  return async (relative, purpose) => {
    let content: Buffer;
    try {
      content = await readFile(path.resolve(root, relative));
    } catch (error) {
      throw new CbtInputError(`${relative}: cannot read ${purpose}`, { cause: error });
    }
    sha256.set(relative, sha256Of(content));
    return content.toString("utf8");
  };
}

async function loadRequirements(
  readText: ReadInput,
  config: CbtReportConfig,
): Promise<RequirementDocument[]> {
  const documents: RequirementDocument[] = [];
  for (const source of config.requirements) {
    const content = await readText(source.path, "requirement document");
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
  t: TestDocsTranslator,
): void {
  const { internalTests, manualRecords } = config;
  if (internalTests !== null) {
    for (const row of [...contracts.rows, ...(smoke?.rows ?? [])]) {
      const placement = row.placement.path;
      if (matchesTestPath(placement, internalTests) || matchesTestPath(internalTests, placement)) {
        cbtFail(
          locationText(row.at),
          `${t("column.testLocation")} ${placement} overlaps internal_tests ${internalTests}`,
        );
      }
    }
  }
  for (const row of contracts.rows) {
    if (isManualRow(row, manualRecords) && row.placement.kind === "directory") {
      cbtFail(
        locationText(row.at),
        `${t("column.testLocation")} ${row.placement.path} is under manual_records and must be one record file`,
      );
    }
  }
}

// CBT 向けの設定と、設定が指す入力を読む。
// 実行の記録とレポートは、版を確かめながら runs.ts で読む。
export async function loadCbtInputs(
  root: string,
  configPath: string,
  t: TestDocsTranslator,
): Promise<CbtInputs> {
  const sha256 = new Map<string, string>();
  const readText = inputReader(root, sha256);
  const config = parseCbtReportConfig(await readText(configPath, "config"), configPath, t);
  const contracts = readContractsDocument(
    await readText(config.contracts, "contracts document"),
    config.contracts,
    t,
  );
  const smoke =
    config.smoke === null
      ? null
      : readSmokeDocument(await readText(config.smoke, "smoke document"), config.smoke, t);
  checkPlacements(config, contracts, smoke, t);
  if (config.requirements.length > 0 && contracts.population === null) {
    cbtFail(config.contracts, missingPopulationMessage(t));
  }
  const requirements = await loadRequirements(readText, config);
  const inventories: TestInventory[] = [];
  for (const inventory of config.inventories) {
    inventories.push(parseTestInventory(await readText(inventory, "test inventory"), inventory));
  }
  return { config, contracts, smoke, requirements, inventories, sha256 };
}
