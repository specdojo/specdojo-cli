import { codeSpans, parseTables, wikilinkIds } from "../markdown.js";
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
  type PopulationTreatment,
} from "./types.js";

const CONTRACT_SECTION = "契約一覧";
const CONTRACT_COLUMNS = [
  "契約",
  "自分か相手か",
  "階層",
  "正本",
  "確かめること",
  "段",
  "テストの置き場",
] as const;

const POPULATION_SECTION = "概要";
const POPULATION_COLUMNS = ["要求の文書", "項目", "扱い", "理由"] as const;
const POPULATION_TREATMENTS: readonly PopulationTreatment[] = ["母集団", "外す"];
const ALL_ITEMS = "すべて";

const UNDECIDED = "_UNDECIDED_";

function oneOf<T extends string>(
  cell: string,
  values: readonly T[],
  context: string,
  column: string,
): T {
  const value = nameKey(cell);
  return (
    values.find((entry) => entry === value) ??
    cbtFail(context, `${column} must be one of ${values.join(", ")} (got ${cell})`)
  );
}

interface StageCell {
  stage: string;
  frequency: string | null;
}

// 「段」のセルを、括弧の前の段と、中の頻度に分ける。
export function parseStage(cell: string, context: string): StageCell {
  const match = /^([^（()）]+)(?:[（(]([^（()）]+)[)）])?$/.exec(nameKey(cell));
  if (!match) cbtFail(context, `段 must be <stage> or <stage>（<frequency>） (got ${cell})`);
  return { stage: match[1].trim(), frequency: match[2]?.trim() ?? null };
}

// 文書は wikilink の ID、なければ先頭のコードスパン。残りを箇所とする。
export function parseContractSource(cell: string, context: string): ContractSource {
  const undecided = cell.includes(UNDECIDED);
  const linked = wikilinkIds(cell)[0];
  const document = linked ?? codeSpans(cell)[0] ?? null;
  if (document === null) {
    if (!undecided) {
      cbtFail(context, `正本 needs a wikilink or a code span for the document (got ${cell})`);
    }
    return { document, location: cell, undecided };
  }
  const marker = linked === undefined ? /`[^`]+`/ : /\[\[[^\]]*\]\]/;
  return { document, location: cell.replace(marker, "").trim(), undecided };
}

function readContractRow(
  row: SectionRow<(typeof CONTRACT_COLUMNS)[number]>,
  documentId: string,
): ContractRow {
  const { cells, at } = row;
  const context = locationText(at);
  const { stage, frequency } = parseStage(cells["段"], context);
  const [placement] = placementSpans(cells["テストの置き場"], context, 1);
  return {
    documentId,
    interface: row.subsection,
    contract: cells["契約"],
    contractKey: nameKey(cells["契約"]),
    side: oneOf(cells["自分か相手か"], CONTRACT_SIDES, context, "自分か相手か"),
    layer: oneOf(cells["階層"], CONTRACT_LAYERS, context, "階層"),
    source: parseContractSource(cells["正本"], context),
    verifies: cells["確かめること"],
    stage,
    frequency,
    placement: readPlacement(placement, context),
    at,
  };
}

function populationItemIds(cell: string, context: string): string[] | null {
  if (nameKey(cell) === ALL_ITEMS) return null;
  const items = codeSpans(cell);
  const rest = cell.replace(/`[^`]+`/g, "").replace(/[、\s]/g, "");
  // 範囲（`〜`）などで略した項目を読み落とさないよう、コードスパンと `、` 以外を認めない。
  if (items.length === 0 || rest.length > 0 || items.includes(ALL_ITEMS)) {
    cbtFail(context, `項目 must be ${ALL_ITEMS} or code spans separated by 、 (got ${cell})`);
  }
  return items;
}

// どの項目も、母集団か外すかのどちらか一方に 1 回だけ入る。
function rejectRepeatedItems(rows: readonly PopulationRow[]): void {
  const listed = new Map<string, Set<string>>();
  const whole = new Set<string>();
  for (const row of rows) {
    const context = locationText(row.at);
    const items = listed.get(row.document);
    if (whole.has(row.document) || (row.items === null && items !== undefined)) {
      cbtFail(context, `${row.document} is listed as ${ALL_ITEMS} and also in another row`);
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
export function readPopulation(content: string, path: string): PopulationRow[] | null {
  const tables = parseTables(content).filter(
    (table) =>
      table.section === POPULATION_SECTION &&
      table.header.some((label) => ["要求の文書", "扱い"].includes(nameKey(label))),
  );
  if (tables.length === 0) return null;
  if (tables.length > 1) {
    cbtFail(`${path}:${tables[1].line}`, "the population table appears more than once");
  }
  const rows = readTableRows(tables[0], path, POPULATION_COLUMNS).map(
    ({ cells, at }): PopulationRow => {
      const context = locationText(at);
      const cell = cells["要求の文書"];
      const document = wikilinkIds(cell)[0] ?? codeSpans(cell)[0];
      if (document === undefined) {
        cbtFail(context, "要求の文書 needs a wikilink or a code span for the document");
      }
      const treatment = oneOf(cells["扱い"], POPULATION_TREATMENTS, context, "扱い");
      const reason = cells["理由"];
      if (treatment === "外す" && reason === "-") cbtFail(context, "理由 is required for 外す");
      return { document, items: populationItemIds(cells["項目"], context), treatment, reason, at };
    },
  );
  rejectRepeatedItems(rows);
  return rows;
}

function contractFindings(rows: readonly ContractRow[]): CbtFinding[] {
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
        message: `contract ${row.contractKey} has an undecided 正本`,
        at: row.at,
      });
    }
    return findings;
  });
}

// 契約一覧（cbt-contracts）を読む。同じ正本の複数行はまとめずに残す。
export function readContractsDocument(content: string, path: string): ContractsDocument {
  const documentId = readDocumentId(content, path);
  const rows = readSectionRows(content, path, CONTRACT_SECTION, CONTRACT_COLUMNS, {
    bySubsection: true,
  }).map((row) => readContractRow(row, documentId));
  return {
    path,
    documentId,
    population: readPopulation(content, path),
    rows,
    findings: contractFindings(rows),
  };
}
