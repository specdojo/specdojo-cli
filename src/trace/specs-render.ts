import {
  buildSpecdojoFrontmatter,
  readSpecdojoNamespace,
} from "../shared/frontmatter-namespace.js";
import { dump } from "../shared/yaml.js";
import { extractSection } from "../test-docs/markdown.js";
import type { RequirementDocument } from "../test-docs/types.js";
import type { SpecDocument, SpecTraceConfig, SpecTraceRow, SpecTraceView } from "./specs-types.js";

export const SPEC_TRACE_COMMAND = "specdojo trace specs";

// 前の版から引き継ぐ、作成者が書く章。
export const SPEC_TRACE_HANDWRITTEN = [
  "目的と適用範囲",
  "ギャップと対応方針",
  "変更履歴と更新ルール",
];

function cell(text: string): string {
  const flattened = text.replace(/\r?\n/g, " ").trim();
  return flattened.length === 0 ? "-" : flattened.replace(/(?<!\\)\|/g, "\\|");
}

function table(header: string[], rows: string[][]): string {
  return [
    `| ${header.join(" | ")} |`,
    `| ${header.map(() => "---").join(" | ")} |`,
    ...rows.map((row) => `| ${row.map(cell).join(" | ")} |`),
  ].join("\n");
}

function code(text: string): string {
  return `\`${text}\``;
}

function listOrNone(items: string[]): string {
  return items.length === 0 ? "なし" : items.join("、");
}

function previousStatus(existing: string | undefined): string {
  const status = existing === undefined ? undefined : readSpecdojoNamespace(existing).status;
  return typeof status === "string" ? status : "draft";
}

function specList(specs: SpecDocument[]): string {
  return specs.length === 0 ? "なし" : specs.map((spec) => spec.docId).join(", ");
}

function matrixRow(row: SpecTraceRow): string[] {
  return [
    code(`${row.item.docId} ${row.item.itemId}`),
    row.item.summary,
    specList(row.specs),
    code(row.status),
    row.gaps.length === 0 ? "なし" : row.gaps.join("、"),
    row.specs.length === 0
      ? "-"
      : row.specs.map((spec) => `${code(spec.docId)}: ${code(spec.status)}`).join("、"),
  ];
}

function defaultGapSection(view: SpecTraceView): string {
  const targets = [
    ...view.rows
      .filter((row) => row.status !== "充足")
      .map((row) => [
        code(`${row.item.docId} ${row.item.itemId}`),
        row.gaps.length === 0 ? "対応仕様に `ready` でないものがある" : row.gaps.join("、"),
      ]),
    ...view.unmapped.map((entry) => [code(entry.spec.docId), entry.gap]),
  ];
  if (targets.length === 0) return "なし";
  return table(
    ["対象", "ギャップ", "直す生成元の成果物と直し方", "解消の判定条件"],
    targets.map(([target, gap]) => [
      target,
      gap,
      "_TODO_: 直す仕様または要求の文書と直し方を書く",
      "_TODO_: 再生成で解消と判定できる条件を書く",
    ]),
  );
}

function specCountLabel(specs: SpecDocument[]): string {
  return `${specs.length} 件`;
}

export function renderSpecTraceDocument(
  view: SpecTraceView,
  config: SpecTraceConfig,
  documents: RequirementDocument[],
  specs: SpecDocument[],
  existing: string | undefined,
): string {
  const population = documents.filter((document) => document.population);
  const outside = documents.flatMap((document) =>
    document.items
      .filter((item) => !item.population)
      .map((item) => code(`${document.docId} ${item.itemId}`)),
  );
  const preserved = new Map(
    SPEC_TRACE_HANDWRITTEN.map((title) => [
      title,
      existing === undefined ? null : extractSection(existing, title),
    ]),
  );
  const mapped = new Set(view.rows.flatMap((row) => row.specs.map((spec) => spec.fullId)));
  const basedOn = [
    ...new Set([
      ...config.basedOn,
      ...population.map((document) => document.fullId),
      ...[...mapped].sort((left, right) => left.localeCompare(right)),
    ]),
  ];
  const fields = {
    id: config.id,
    type: "project",
    status: previousStatus(existing),
    rulebook: "specdojo:trc-requirements-to-specs-rulebook",
    based_on: basedOn,
  };
  const premises: string[][] = [
    [
      "要求の母集団",
      `${population
        .map(
          (document) =>
            `${code(document.docId)}（${document.items.filter((item) => item.population).length} 件）`,
        )
        .join("、")}。計 ${view.rows.length} 件`,
    ],
    ["母集団外の要求項目", listOrNone(outside)],
    [
      "仕様の抽出範囲",
      `${config.specs
        .map((source) =>
          source.idPattern === null
            ? code(source.path)
            : `${code(source.path)}（id が ${code(source.idPattern)} に合うもの）`,
        )
        .join("、")}。${specCountLabel(specs)}`,
    ],
    ["トレース単位", "1 要求項目に 0 件以上の仕様（1:N）。1 つの仕様は複数の要求項目を充足できる"],
    [
      "対応の書き方",
      `仕様の frontmatter の ${code("relations.satisfies")} に要求文書の ID、本文に ${code("@req:<要求文書ID>:<項目ID>")}`,
    ],
    ...config.context.map(([label, value]) => [label, value]),
    ["生成の手段", code(`${SPEC_TRACE_COMMAND} --config ${config.configPath}`)],
  ];
  const statuses = ["未着手", "一部充足", "充足"] as const;
  const counts = statuses.map((status) => [
    code(status),
    String(view.rows.filter((row) => row.status === status).length),
  ]);
  const purpose =
    preserved.get("目的と適用範囲") || "_TODO_: 対象の要求群・仕様群と対象外（理由付き）を書く。";
  const sections: string[] = [
    buildSpecdojoFrontmatter(dump(fields, { lineWidth: -1 }).trimEnd().split("\n")),
    "",
    `# ${config.title}`,
    "",
    "## 1. 目的と適用範囲",
    "",
    purpose,
    "",
    "## 2. トレース対象の前提",
    "",
    table(["項目", "内容"], premises),
    "",
    "## 3. トレースマトリクス",
    "",
    view.rows.length === 0
      ? "なし"
      : table(
          ["要求ID", "要求要約", "対応仕様ID", "充足状況", "ギャップ", "備考"],
          view.rows.map(matrixRow),
        ),
    "",
    view.unmapped.length === 0
      ? "どの要求項目にも対応しない仕様: なし"
      : table(
          ["仕様ID", "`relations.satisfies` の宣言", "ギャップ"],
          view.unmapped.map((entry) => [entry.spec.docId, entry.declaration, entry.gap]),
        ),
    "",
    "## 4. 充足状況サマリ",
    "",
    table(["充足状況", "件数"], [...counts, ["合計", String(view.rows.length)]]),
    "",
    `どの要求項目にも対応しない仕様は ${view.unmapped.length} 件であり、充足状況ごとの件数に含めない。`,
    "",
    "## 5. ギャップと対応方針",
    "",
    preserved.get("ギャップと対応方針") || defaultGapSection(view),
    "",
  ];
  const history = preserved.get("変更履歴と更新ルール");
  if (history) sections.push("## 6. 変更履歴と更新ルール", "", history, "");
  return sections.join("\n");
}
