import { buildSpecdojoFrontmatter } from "../shared/frontmatter-namespace.js";
import { compareInFixedLocale } from "../shared/text.js";
import { dump } from "../shared/yaml.js";
import type { RequirementDocument } from "../test-docs/types.js";
import type { TraceTranslator } from "./messages/index.js";
import type {
  SatisfactionStatus,
  SpecDocument,
  SpecTraceConfig,
  SpecTraceRow,
  SpecTraceView,
} from "./specs-types.js";

export const SPEC_TRACE_COMMAND = "specdojo trace specs";

// 「目的と適用範囲」の冒頭に必ず置く文。前の版の章が生成したものかを、この文で見分ける。
export function specTraceNotice(t: TraceTranslator): string {
  return t("purpose.notice", { command: SPEC_TRACE_COMMAND });
}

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

function statusLabel(status: SatisfactionStatus, t: TraceTranslator): string {
  return code(t(`status.${status}`));
}

function listOrNone(items: string[], t: TraceTranslator): string {
  return items.length === 0 ? t("common.none") : items.join(t("common.listSeparator"));
}

function specList(specs: SpecDocument[], t: TraceTranslator): string {
  return specs.length === 0 ? t("common.none") : specs.map((spec) => spec.docId).join(", ");
}

function matrixRow(row: SpecTraceRow, t: TraceTranslator): string[] {
  return [
    code(`${row.item.docId} ${row.item.itemId}`),
    row.item.summary,
    specList(row.specs, t),
    statusLabel(row.status, t),
    listOrNone(row.gaps, t),
    row.specs.length === 0
      ? "-"
      : row.specs
          .map((spec) => `${code(spec.docId)}: ${code(spec.status)}`)
          .join(t("common.listSeparator")),
  ];
}

function specRange(config: SpecTraceConfig, t: TraceTranslator): string {
  return config.specs
    .map((source) =>
      source.idPattern === null
        ? code(source.path)
        : t("premises.rangeWithPattern", {
            path: code(source.path),
            pattern: code(source.idPattern),
          }),
    )
    .join(t("common.listSeparator"));
}

function defaultPurpose(
  config: SpecTraceConfig,
  population: RequirementDocument[],
  t: TraceTranslator,
): string {
  const requirements = listOrNone(
    population.map((document) => code(document.docId)),
    t,
  );
  return t("purpose.default", { requirements, range: specRange(config, t) });
}

function outOfScopeText(config: SpecTraceConfig, outside: string[], t: TraceTranslator): string {
  if (config.outOfScope.length > 0) {
    const rows = config.outOfScope.map((entry) => [entry.target, entry.reason]);
    return `${t("purpose.outOfScope")}\n\n${table([t("column.outOfScope"), t("column.reason")], rows)}`;
  }
  return outside.length === 0 ? t("purpose.noOutOfScope") : t("purpose.noOutOfScopeButOutside");
}

// 充足していない理由。マトリクスの「ギャップ」列の内容に、`ready` でない仕様を加える。
function unsatisfiedReasons(row: SpecTraceRow, t: TraceTranslator): string {
  const notReady = row.specs
    .filter((spec) => spec.status !== "ready")
    .map((spec) => t("gap.notReady", { spec: code(spec.docId), status: code(spec.status) }));
  return [...notReady, ...row.gaps].join(t("common.listSeparator"));
}

function gapTable(view: SpecTraceView, t: TraceTranslator): string {
  const unsatisfied = view.rows.filter((row) => row.status !== "satisfied");
  if (unsatisfied.length === 0) return t("gaps.none");
  return table(
    [t("column.requirementId"), t("column.status"), t("column.reason")],
    unsatisfied.map((row) => [
      code(`${row.item.docId} ${row.item.itemId}`),
      statusLabel(row.status, t),
      unsatisfiedReasons(row, t),
    ]),
  );
}

export function renderSpecTraceDocument(
  view: SpecTraceView,
  config: SpecTraceConfig,
  documents: RequirementDocument[],
  specs: SpecDocument[],
  t: TraceTranslator,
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
      ...[...mapped].sort(compareInFixedLocale),
    ]),
  ];
  const fields = {
    id: config.id,
    type: "project",
    status: config.status,
    rulebook: "specdojo:trc-requirements-to-specs-rulebook",
    based_on: basedOn,
  };
  const populationDocuments = population
    .map((document) =>
      t("premises.populationDocument", {
        document: code(document.docId),
        count: document.items.filter((item) => item.population).length,
      }),
    )
    .join(t("common.listSeparator"));
  const premises: string[][] = [
    [
      t("premises.population"),
      t("premises.populationTotal", { documents: populationDocuments, count: view.rows.length }),
    ],
    [t("premises.outside"), listOrNone(outside, t)],
    [
      t("premises.range"),
      t("premises.rangeTotal", { range: specRange(config, t), count: specs.length }),
    ],
    [t("premises.unit"), t("premises.unitValue")],
    [t("premises.notation"), t("premises.notationValue")],
    ...config.context.map(([label, value]) => [label, value]),
    [t("premises.command"), code(`${SPEC_TRACE_COMMAND} --config ${config.configPath}`)],
  ];
  const statuses = ["not-started", "partial", "satisfied"] as const;
  const counts = statuses.map((status) => [
    statusLabel(status, t),
    String(view.rows.filter((row) => row.status === status).length),
  ]);
  return [
    buildSpecdojoFrontmatter(dump(fields, { lineWidth: -1 }).trimEnd().split("\n")),
    "",
    `# ${config.title}`,
    "",
    `## 1. ${t("purpose.heading")}`,
    "",
    specTraceNotice(t),
    "",
    config.purpose ?? defaultPurpose(config, population, t),
    "",
    outOfScopeText(config, outside, t),
    "",
    `## 2. ${t("premises.heading")}`,
    "",
    table([t("column.item"), t("column.content")], premises),
    "",
    `## 3. ${t("matrix.heading")}`,
    "",
    view.rows.length === 0
      ? t("common.none")
      : table(
          [
            t("column.requirementId"),
            t("column.requirementSummary"),
            t("column.satisfyingSpecIds"),
            t("column.status"),
            t("column.gap"),
            t("column.notes"),
          ],
          view.rows.map((row) => matrixRow(row, t)),
        ),
    "",
    view.unmapped.length === 0
      ? t("matrix.noUnmapped")
      : table(
          [t("column.specId"), t("column.declaration"), t("column.gap")],
          view.unmapped.map((entry) => [entry.spec.docId, entry.declaration, entry.gap]),
        ),
    "",
    `## 4. ${t("summary.heading")}`,
    "",
    table(
      [t("column.status"), t("column.count")],
      [...counts, [t("summary.total"), String(view.rows.length)]],
    ),
    "",
    t("summary.unmapped", { count: view.unmapped.length }),
    "",
    `## 5. ${t("gaps.heading")}`,
    "",
    gapTable(view, t),
    "",
    t("gaps.howToManage"),
    "",
  ].join("\n");
}
