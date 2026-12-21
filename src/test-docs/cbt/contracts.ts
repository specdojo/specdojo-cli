import { codeSpans, parseTables, wikilinkIds } from "../markdown.js";
import {
  isLabel,
  labelsOf,
  testDocsTranslator,
  type LabelText,
  type TestDocsLabel,
  type TestDocsTranslator,
} from "../messages/index.js";
import { cbtFail } from "./errors.js";
import { rowKey } from "./placement.js";
import {
  locationText,
  nameKey,
  placementSpans,
  readDocumentId,
  readPlacement,
  readSectionRows,
  readTableRows,
  type SectionRow,
} from "./table.js";
import {
  CONTRACT_LAYERS,
  CONTRACT_SIDES,
  type CbtFinding,
  type ContractRow,
  type ContractSource,
  type ContractsDocument,
  type PopulationRow,
} from "./types.js";

const CONTRACT_COLUMNS = [
  "column.contract",
  "column.side",
  "column.layer",
  "column.source",
  "column.verifies",
  "column.stage",
  "column.testLocation",
] as const;

const POPULATION_COLUMNS = [
  "column.requirementDocument",
  "column.items",
  "column.treatment",
  "column.reason",
] as const;
const POPULATION_TREATMENTS = ["treatment.population", "treatment.excluded"] as const;

const UNDECIDED = "_UNDECIDED_";

// 決まった値のセルを読む。値は、文書に書かれた言語のまま返す。
function oneOf<K extends TestDocsLabel>(
  cell: string,
  keys: readonly K[],
  context: string,
  column: TestDocsLabel,
  t: TestDocsTranslator,
): LabelText<K> {
  const value = nameKey(cell);
  if (!keys.some((key) => isLabel(value, key))) {
    const values = keys.map((key: TestDocsLabel) => t(key)).join(", ");
    cbtFail(context, `${t(column)} must be one of ${values} (got ${cell})`);
  }
  return value as LabelText<K>;
}

interface StageCell {
  stage: string;
  frequency: string | null;
}

// 「段」のセルを、括弧の前の段と、中の頻度に分ける。括弧は全角でも半角でもよい。
export function parseStage(
  cell: string,
  context: string,
  t: TestDocsTranslator = testDocsTranslator(),
): StageCell {
  // i18n-exempt: 段と頻度を分ける括弧の記号。
  const match = /^([^（()）]+)(?:[（(]([^（()）]+)[)）])?$/.exec(nameKey(cell));
  if (!match) {
    const form = t("stage.withFrequency", { stage: "<stage>", frequency: "<frequency>" });
    cbtFail(context, `${t("column.stage")} must be <stage> or ${form} (got ${cell})`);
  }
  return { stage: match[1].trim(), frequency: match[2]?.trim() ?? null };
}

// 文書は wikilink の ID、なければ先頭のコードスパン。残りを箇所とする。
export function parseContractSource(
  cell: string,
  context: string,
  t: TestDocsTranslator = testDocsTranslator(),
): ContractSource {
  const undecided = cell.includes(UNDECIDED);
  const linked = wikilinkIds(cell)[0];
  const document = linked ?? codeSpans(cell)[0] ?? null;
  if (document === null) {
    if (!undecided) {
      cbtFail(
        context,
        `${t("column.source")} needs a wikilink or a code span for the document (got ${cell})`,
      );
    }
    return { document, location: cell, undecided };
  }
  const marker = linked === undefined ? /`[^`]+`/ : /\[\[[^\]]*\]\]/;
  return { document, location: cell.replace(marker, "").trim(), undecided };
}

function readContractRow(
  row: SectionRow<(typeof CONTRACT_COLUMNS)[number]>,
  documentId: string,
  t: TestDocsTranslator,
): ContractRow {
  const { cells, at } = row;
  const context = locationText(at);
  const { stage, frequency } = parseStage(cells["column.stage"], context, t);
  const [placement] = placementSpans(cells["column.testLocation"], context, 1, t);
  return {
    documentId,
    interface: row.subsection,
    contract: cells["column.contract"],
    contractKey: nameKey(cells["column.contract"]),
    side: oneOf(cells["column.side"], CONTRACT_SIDES, context, "column.side", t),
    layer: oneOf(cells["column.layer"], CONTRACT_LAYERS, context, "column.layer", t),
    source: parseContractSource(cells["column.source"], context, t),
    verifies: cells["column.verifies"],
    stage,
    frequency,
    placement: readPlacement(placement, context, t),
    at,
  };
}

function populationItemIds(cell: string, context: string, t: TestDocsTranslator): string[] | null {
  if (isLabel(nameKey(cell), "items.all")) return null;
  const items = codeSpans(cell);
  // 範囲（`〜`）などで略した項目を読み落とさないよう、コードスパンと区切りの記号以外を認めない。
  const separators = new Set(labelsOf("common.listSeparator").map((label) => label.trim()));
  const rest = [...cell.replace(/`[^`]+`/g, "").replace(/\s/g, "")].filter(
    (character) => !separators.has(character),
  );
  if (items.length === 0 || rest.length > 0 || items.some((item) => isLabel(item, "items.all"))) {
    cbtFail(
      context,
      `${t("column.items")} must be ${t("items.all")} or code spans separated by ${t("common.listSeparator").trim()} (got ${cell})`,
    );
  }
  return items;
}

// どの項目も、母集団か外すかのどちらか一方に 1 回だけ入る。
function rejectRepeatedItems(rows: readonly PopulationRow[], t: TestDocsTranslator): void {
  const listed = new Map<string, Set<string>>();
  const whole = new Set<string>();
  for (const row of rows) {
    const context = locationText(row.at);
    const items = listed.get(row.document);
    if (whole.has(row.document) || (row.items === null && items !== undefined)) {
      cbtFail(context, `${row.document} is listed as ${t("items.all")} and also in another row`);
    }
    if (row.items === null) {
      whole.add(row.document);
      continue;
    }
    const known = items ?? new Set<string>();
    for (const item of row.items) {
      if (known.has(item)) cbtFail(context, `${row.document} ${item} is listed more than once`);
      known.add(item);
    }
    listed.set(row.document, known);
  }
}

// 「概要」の検査の母集団の表（K-08）を読む。表がなければ null。
// 文書は frontmatter の `specdojo.id` そのまま（tag に書く短縮 ID ではない）で持つ。
export function readPopulation(
  content: string,
  path: string,
  t: TestDocsTranslator = testDocsTranslator(),
): PopulationRow[] | null {
  const tables = parseTables(content).filter(
    (table) =>
      isLabel(table.section, "section.population") &&
      table.header.some((label) =>
        (["column.requirementDocument", "column.treatment"] as const).some((column) =>
          isLabel(nameKey(label), column),
        ),
      ),
  );
  if (tables.length === 0) return null;
  if (tables.length > 1) {
    cbtFail(`${path}:${tables[1].line}`, "the population table appears more than once");
  }
  const rows = readTableRows(tables[0], path, POPULATION_COLUMNS, t).map(
    ({ cells, at }): PopulationRow => {
      const context = locationText(at);
      const cell = cells["column.requirementDocument"];
      const document = wikilinkIds(cell)[0] ?? codeSpans(cell)[0];
      if (document === undefined) {
        cbtFail(
          context,
          `${t("column.requirementDocument")} needs a wikilink or a code span for the document`,
        );
      }
      const treatment = isLabel(
        oneOf(cells["column.treatment"], POPULATION_TREATMENTS, context, "column.treatment", t),
        "treatment.excluded",
      )
        ? "excluded"
        : "population";
      const reason = cells["column.reason"];
      if (treatment === "excluded" && reason === "-") {
        cbtFail(context, `${t("column.reason")} is required for ${t("treatment.excluded")}`);
      }
      const items = populationItemIds(cells["column.items"], context, t);
      return { document, items, treatment, reason, at };
    },
  );
  rejectRepeatedItems(rows, t);
  return rows;
}

// 要求があるのに、検査の母集団の表がないときの誤り。
export function missingPopulationMessage(t: TestDocsTranslator): string {
  const columns = POPULATION_COLUMNS.map((column) => t(column)).join(", ");
  return `${t("section.population")} has no population table (${columns}), but requirements are configured`;
}

function contractFindings(rows: readonly ContractRow[], t: TestDocsTranslator): CbtFinding[] {
  const first = new Map<string, ContractRow>();
  return rows.flatMap((row) => {
    const findings: CbtFinding[] = [];
    const key = rowKey(row.placement, row.contractKey);
    const existing = first.get(key);
    if (existing === undefined) {
      first.set(key, row);
    } else {
      findings.push({
        kind: "ambiguous-contract",
        message: `contract ${row.contractKey} at ${row.placement.path} is also at ${locationText(existing.at)}`,
        at: row.at,
      });
    }
    if (row.source.undecided) {
      findings.push({
        kind: "undecided-source",
        message: `contract ${row.contractKey} has an undecided ${t("column.source")}`,
        at: row.at,
      });
    }
    return findings;
  });
}

// 契約一覧（cbt-contracts）を読む。同じ正本の複数行はまとめずに残す。
export function readContractsDocument(
  content: string,
  path: string,
  t: TestDocsTranslator = testDocsTranslator(),
): ContractsDocument {
  const documentId = readDocumentId(content, path);
  const rows = readSectionRows(content, path, "section.contracts", CONTRACT_COLUMNS, {
    bySubsection: true,
    t,
  }).map((row) => readContractRow(row, documentId, t));
  return {
    path,
    documentId,
    population: readPopulation(content, path, t),
    rows,
    findings: contractFindings(rows, t),
  };
}
