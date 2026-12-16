import { buildSpecdojoFrontmatter } from "../shared/frontmatter-namespace.js";
import { dump } from "../shared/yaml.js";
import type { RequirementDocument } from "../test-docs/types.js";
import type { SpecDocument, SpecTraceConfig, SpecTraceRow, SpecTraceView } from "./specs-types.js";

export const SPEC_TRACE_COMMAND = "specdojo trace specs";

// 「目的と適用範囲」の冒頭に必ず置く文。前の版の章が生成したものかを、この文で見分ける。
export const SPEC_TRACE_NOTICE = `本書は \`${SPEC_TRACE_COMMAND}\` が要求文書・仕様の文書・生成の設定から作る。手で直さず、生成元を直して生成し直す。`;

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

function specRange(config: SpecTraceConfig): string {
  return config.specs
    .map((source) =>
      source.idPattern === null
        ? code(source.path)
        : `${code(source.path)}（id が ${code(source.idPattern)} に合うもの）`,
    )
    .join("、");
}

function defaultPurpose(config: SpecTraceConfig, population: RequirementDocument[]): string {
  const requirements = listOrNone(population.map((document) => code(document.docId)));
  return `要求文書（${requirements}）の要求と、仕様の抽出範囲（${specRange(config)}）にある仕様の対応を示す。仕様のない要求と、どの要求にも対応しない仕様を見つけるために使う。`;
}

function outOfScopeText(config: SpecTraceConfig, outside: string[]): string {
  if (config.outOfScope.length > 0) {
    const rows = config.outOfScope.map((entry) => [entry.target, entry.reason]);
    return `対象外は次のとおり。\n\n${table(["対象外", "理由"], rows)}`;
  }
  return outside.length === 0
    ? "対象外の指定はない。"
    : "対象外の指定はない。母集団に入れていない要求項目は「トレース対象の前提」に示す。";
}

// 充足していない理由。マトリクスの `ギャップ` 列の内容に、`ready` でない仕様を加える。
function unsatisfiedReasons(row: SpecTraceRow): string {
  const notReady = row.specs
    .filter((spec) => spec.status !== "ready")
    .map((spec) => `${code(spec.docId)} が ${code("ready")} でない（${code(spec.status)}）`);
  return [...notReady, ...row.gaps].join("、");
}

function gapTable(view: SpecTraceView): string {
  const unsatisfied = view.rows.filter((row) => row.status !== "充足");
  if (unsatisfied.length === 0) return "充足していない要求: なし";
  return table(
    ["要求ID", "充足状況", "理由"],
    unsatisfied.map((row) => [
      code(`${row.item.docId} ${row.item.itemId}`),
      code(row.status),
      unsatisfiedReasons(row),
    ]),
  );
}

export function renderSpecTraceDocument(
  view: SpecTraceView,
  config: SpecTraceConfig,
  documents: RequirementDocument[],
  specs: SpecDocument[],
): string {
  const population = documents.filter((document) => document.population);
  const outside = documents.flatMap((document) =>
    document.items
      .filter((item) => !item.population)
      .map((item) => code(`${document.docId} ${item.itemId}`)),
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
    status: config.status,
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
    ["仕様の抽出範囲", `${specRange(config)}。${specs.length} 件`],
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
  return [
    buildSpecdojoFrontmatter(dump(fields, { lineWidth: -1 }).trimEnd().split("\n")),
    "",
    `# ${config.title}`,
    "",
    "## 1. 目的と適用範囲",
    "",
    SPEC_TRACE_NOTICE,
    "",
    config.purpose ?? defaultPurpose(config, population),
    "",
    outOfScopeText(config, outside),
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
    "## 5. ギャップ",
    "",
    gapTable(view),
    "",
    "直し方・担当・期限は本書に書かず、プロジェクト登録簿の項目で管理する。",
    "",
  ].join("\n");
}
