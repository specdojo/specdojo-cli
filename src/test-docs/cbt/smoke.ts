import { rowKey } from "./placement.js";
import {
  locationText,
  nameKey,
  placementSpans,
  readDocumentId,
  readPlacement,
  readSectionRows,
} from "./table.js";
import { testDocsTranslator, type TestDocsTranslator } from "../messages/index.js";
import type { CbtFinding, JourneyRow, SmokeDocument } from "./types.js";

const JOURNEY_COLUMNS = [
  "column.journey",
  "column.components",
  "column.observationPoints",
  "column.supportingContracts",
  "column.testLocation",
] as const;

function journeyFindings(rows: readonly JourneyRow[], t: TestDocsTranslator): CbtFinding[] {
  const first = new Map<string, JourneyRow>();
  return rows.flatMap((row): CbtFinding[] => {
    if (row.describe === null) {
      return [
        {
          kind: "journey-name-missing",
          message: `${t("column.testLocation")} ${row.placement.path} has no top-level describe name (second code span)`,
          at: row.at,
        },
      ];
    }
    const key = rowKey(row.placement, row.describe);
    const existing = first.get(key);
    if (existing === undefined) {
      first.set(key, row);
      return [];
    }
    return [
      {
        kind: "ambiguous-contract",
        message: `journey ${row.describe} at ${row.placement.path} is also at ${locationText(existing.at)}`,
        at: row.at,
      },
    ];
  });
}

// 導通テストの道筋の表（cbt-smoke）を読む。1 つ目のコードスパンを置き場、2 つ目を最上位の `describe` とする。
export function readSmokeDocument(
  content: string,
  path: string,
  t: TestDocsTranslator = testDocsTranslator(),
): SmokeDocument {
  const documentId = readDocumentId(content, path);
  const rows = readSectionRows(content, path, "section.journeys", JOURNEY_COLUMNS, {
    bySubsection: false,
    t,
  }).map(({ cells, at }): JourneyRow => {
    const context = locationText(at);
    const spans = placementSpans(cells["column.testLocation"], context, 2, t);
    return {
      documentId,
      journey: cells["column.journey"],
      basis: cells["column.supportingContracts"],
      placement: readPlacement(spans[0], context, t),
      describe: spans.length > 1 ? nameKey(spans[1]) : null,
      at,
    };
  });
  return { path, documentId, rows, findings: journeyFindings(rows, t) };
}
