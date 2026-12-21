import {
  buildSpecdojoFrontmatter,
  readSpecdojoNamespace,
} from "../shared/frontmatter-namespace.js";
import { dump } from "../shared/yaml.js";
import {
  isKnownLevel,
  previousSection,
  stageLabel,
  testLabel,
  type TermView,
  type TraceRow,
  type TraceView,
} from "./analyze.js";
import { parseTables } from "./markdown.js";
import { labelsOf, type TestDocsLabel, type TestDocsTranslator } from "./messages/index.js";
import { isRequirementTag, parseRequirementTag, priorityOf } from "./tags.js";
import type {
  Finding,
  FindingKind,
  ManualCase,
  RequirementDocument,
  ReportSource,
  TestDocsConfig,
  TestRecord,
} from "./types.js";

export const GENERATOR_COMMAND = "specdojo test-docs generate";

const RESULT_COLUMNS = [
  "passed",
  "failed",
  "skipped",
  "flaky",
  "not-run",
  "not-performed",
  "pending",
] as const;
type ResultColumn = (typeof RESULT_COLUMNS)[number];

function resultLabel(result: ResultColumn, t: TestDocsTranslator): string {
  return result === "not-run" || result === "not-performed" || result === "pending"
    ? t(`result.${result}`)
    : result;
}

// 表のセルへ入れる。エスケープされていない `|` だけを `\|` にし、改行は空白にする。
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

function frontmatter(fields: Record<string, unknown>): string {
  const lines = dump(fields, { lineWidth: -1 }).trimEnd().split("\n");
  return buildSpecdojoFrontmatter(lines);
}

function previousStatus(existing: string | undefined): string {
  const status = existing === undefined ? undefined : readSpecdojoNamespace(existing).status;
  return typeof status === "string" ? status : "draft";
}

// 前の版の節が、どれかの言語の生成の文のままか。整形による改行の違いは無視する。
function isGeneratedText(section: string, key: TestDocsLabel): boolean {
  const compact = (text: string): string => text.replace(/\s+/g, "");
  return labelsOf(key).some((text) => compact(text) === compact(section));
}

function reportLabel(report: ReportSource, t: TestDocsTranslator): string {
  return t(`report.${report.format}`, { path: code(report.path) });
}

function requirementText(test: TestRecord, t: TestDocsTranslator): string {
  const refs = test.tags.filter(isRequirementTag).map((tag) => {
    const ref = parseRequirementTag(tag);
    return code(ref === null ? tag : `${ref.docId} ${ref.itemId}`);
  });
  return refs.length === 0 ? "-" : refs.join(t("common.listSeparator"));
}

function stateText(test: TestRecord, t: TestDocsTranslator): string {
  if (test.state === "active") return t("state.active");
  const state = code(test.state);
  return test.stateReason ? t("state.withReason", { state, reason: test.stateReason }) : state;
}

function testRows(view: TermView, t: TestDocsTranslator): string[][] {
  return view.tests.map((test) => {
    const priority = priorityOf(test.tags);
    const common = [test.describe ?? "-", test.title];
    const tail = [stateText(test, t), code(resultLabel(test.result, t)), code(test.file)];
    if (!view.catalog.traceable) return [...common, ...tail];
    return [
      ...common,
      requirementText(test, t),
      priority ? code(priority.toLowerCase()) : t("term.priorityUnset"),
      ...tail,
    ];
  });
}

function manualResultColumn(manual: ManualCase): ResultColumn {
  return manual.result === "unknown" ? "not-performed" : manual.result;
}

function countRow(label: string, columns: ResultColumn[]): string[] {
  const counts = RESULT_COLUMNS.map((column) => columns.filter((entry) => entry === column).length);
  return [label, ...counts.map(String), String(columns.length)];
}

function summaryTable(view: TermView, t: TestDocsTranslator): string {
  const header = [
    t(view.catalog.traceable ? "column.priority" : "column.category"),
    ...RESULT_COLUMNS.map((column) => code(resultLabel(column, t))),
    t("column.total"),
  ];
  if (!view.catalog.traceable) {
    return table(header, [
      countRow(
        t("term.automatedTests"),
        view.tests.map((test) => test.result),
      ),
      countRow(t("term.manualCases"), view.manualCases.map(manualResultColumn)),
    ]);
  }
  const entries: Array<{ priority: string | null; column: ResultColumn }> = [
    ...view.tests.map((test) => ({ priority: priorityOf(test.tags), column: test.result })),
    ...view.manualCases.map((manual) => ({
      priority: manual.priority,
      column: manualResultColumn(manual),
    })),
  ];
  const priorities = ["P0", "P1", "P2"];
  const rows = priorities.map((priority) =>
    countRow(
      code(priority),
      entries.filter((entry) => entry.priority === priority).map((entry) => entry.column),
    ),
  );
  const unset = entries.filter(
    (entry) => entry.priority === null || !priorities.includes(entry.priority),
  );
  if (unset.length > 0)
    rows.push(
      countRow(
        t("term.priorityUnset"),
        unset.map((entry) => entry.column),
      ),
    );
  return table(header, rows);
}

function listOrNone(items: string[], t: TestDocsTranslator): string {
  return items.length === 0 ? t("common.none") : items.join(t("common.listSeparator"));
}

function findingMessages(findings: Finding[], kind: FindingKind): string[] {
  return findings.filter((finding) => finding.kind === kind).map((finding) => finding.detail);
}

function summaryBullets(view: TermView, t: TestDocsTranslator): string[] {
  const labels = (filter: (test: TestRecord) => boolean): string =>
    listOrNone(
      view.tests.filter(filter).map((test) => testLabel(test, t)),
      t,
    );
  const found = (kind: FindingKind): string => listOrNone(findingMessages(view.findings, kind), t);
  const manualOpen = view.manualCases
    .filter(
      (manual) =>
        manual.result === "not-performed" ||
        manual.result === "pending" ||
        manual.result === "unknown",
    )
    .map((manual) => code(manual.caseId));
  const bullets = [
    t("term.failed", {
      tests: labels((test) => test.result === "failed" || test.result === "flaky"),
    }),
    t("term.notRun", { tests: labels((test) => test.result === "not-run") }),
    t("term.inactive", { tests: labels((test) => test.state !== "active") }),
    t("term.noViewpoint", { tests: labels((test) => test.describe === null) }),
  ];
  if (view.catalog.traceable) {
    bullets.push(
      t("term.noPriority", { tests: labels((test) => priorityOf(test.tags) === null) }),
      t("term.unknownIds", { items: found("unknown-id") }),
      t("term.outOfPopulation", { items: found("out-of-population") }),
      t("term.unassigned", { items: found("unassigned-in-term") }),
      t("term.missing", { items: found("missing-in-term") }),
    );
  } else if (findingMessages(view.findings, "unknown-id").length > 0) {
    bullets.push(t("term.unknownIds", { items: found("unknown-id") }));
  }
  bullets.push(t("term.manualOpen", { cases: listOrNone(manualOpen, t) }));
  return bullets.map((bullet) => `- ${bullet}`);
}

function overviewRows(view: TermView, t: TestDocsTranslator): string[][] {
  if (view.target.overview.length > 0)
    return view.target.overview.map(([label, value]) => [label, value]);
  const refs = view.target.requirements.map((ref) => code(`${ref.docId} ${ref.itemId}`));
  const rows: string[][] = [];
  if (refs.length > 0) {
    rows.push([t("column.requirementItems"), refs.join(t("common.listSeparator"))]);
  }
  rows.push([t("column.testPaths"), listOrNone(view.target.testPaths.map(code), t)]);
  return rows;
}

function generationRows(
  context: Array<[string, string]>,
  reports: ReportSource[],
  config: TestDocsConfig,
  t: TestDocsTranslator,
): string[][] {
  const reportLabels = reports.map((report) => reportLabel(report, t));
  return [
    ...context.map(([label, value]) => [label, value]),
    [t("column.report"), listOrNone(reportLabels, t)],
    [t("term.generatedBy"), code(`${GENERATOR_COMMAND} --config ${config.configPath}`)],
  ];
}

export function renderTermDocument(
  view: TermView,
  config: TestDocsConfig,
  existing: string | undefined,
  t: TestDocsTranslator,
): string {
  const { catalog, target } = view;
  const fields: Record<string, unknown> = {
    id: target.id,
    type: "test",
    status: previousStatus(existing),
    rulebook: `specdojo:${catalog.level}-rulebook`,
  };
  const basedOn = [...new Set([...catalog.basedOn, ...target.basedOn])];
  if (basedOn.length > 0) fields.based_on = basedOn;
  if (catalog.traceable && view.verifies.length > 0) fields.relations = { verifies: view.verifies };
  const catalogTitle = isKnownLevel(catalog.level)
    ? t(`catalog.${catalog.level}`)
    : t("catalog.other", { level: catalog.level });
  const source =
    catalog.indexPath === null
      ? t("term.fromConfig", { config: code(config.configPath), target: code(target.term) })
      : t("term.fromIndex", { index: code(catalog.indexPath), target: code(target.id) });
  const itemHeader = [t("column.item"), t("column.content")];
  const listHeader = [
    t("column.viewpoint"),
    t("column.testName"),
    ...(catalog.traceable ? [t("column.requirement"), t("column.priority")] : []),
    t("column.state"),
    t("column.result"),
    t("column.testCode"),
  ];
  const none = t("common.none");
  // 人が書いた表は、書かれた言語のまま引き継ぐ。
  const manual =
    view.manualSection && !isGeneratedText(view.manualSection, "common.none")
      ? view.manualSection
      : none;
  return [
    frontmatter(fields),
    "",
    `# ${catalogTitle}: ${target.title}`,
    "",
    `## 1. ${t("term.overview", { term: code(target.term) })}`,
    "",
    source,
    "",
    table(itemHeader, overviewRows(view, t)),
    "",
    `## 2. ${t("term.premises")}`,
    "",
    table(itemHeader, generationRows(catalog.context, catalog.reports, config, t)),
    "",
    `## 3. ${t("term.tests")}`,
    "",
    view.tests.length === 0 ? none : table(listHeader, testRows(view, t)),
    "",
    `## 4. ${t("term.summary")}`,
    "",
    summaryTable(view, t),
    "",
    t("term.total", {
      automated: view.tests.length,
      manual: view.manualCases.length,
      count: view.tests.length + view.manualCases.length,
    }),
    "",
    ...summaryBullets(view, t),
    "",
    `## 5. ${t("term.manualCases")}`,
    "",
    manual,
    "",
  ].join("\n");
}

function matrixRow(row: TraceRow, t: TestDocsTranslator): string[] {
  const testLabels = row.tests.map((test) => test.label);
  return [
    code(`${row.item.docId} ${row.item.itemId}`),
    row.item.summary,
    row.levels.length === 0
      ? t("trace.unassigned")
      : row.levels.map((level) => stageLabel(level, t)).join(t("common.levelSeparator")),
    listOrNone(testLabels, t),
    code(t(`status.${row.status}`)),
    listOrNone(row.gaps, t),
    row.tests.length === 0
      ? "-"
      : row.tests
          .map((test) => `${stageLabel(test.level, t)}: ${test.stateLabel}`)
          .join(t("common.listSeparator")),
  ];
}

const GAP_COLUMNS = [
  "column.requirementId",
  "column.gap",
  "column.response",
  "column.resolution",
] as const;

function defaultGapSection(trace: TraceView, t: TestDocsTranslator): string {
  const gaps = trace.rows.filter((row) => row.gaps.length > 0);
  if (gaps.length === 0) return t("common.none");
  return table(
    GAP_COLUMNS.map((column) => t(column)),
    gaps.map((row) => [
      code(`${row.item.docId} ${row.item.itemId}`),
      row.gaps.join(t("common.listSeparator")),
      t("trace.responsePlaceholder"),
      t("trace.resolutionPlaceholder"),
    ]),
  );
}

// 別の言語で生成したまま、誰も書き込んでいないギャップの章か。書き込みがあれば、そのまま引き継ぐ。
function isUntouchedGapSection(section: string, t: TestDocsTranslator): boolean {
  if (isGeneratedText(section, "common.none")) return true;
  const lines = section.split(/\r?\n/);
  if (lines.some((line) => line.trim().length > 0 && !line.startsWith("|"))) return false;
  const [gaps] = parseTables(section);
  if (gaps === undefined) return false;
  // 今の言語の表は、前の版のまま残す（作り直しても、書く人の知らないうちに行を変えない）。
  if (gaps.header.join("|") === GAP_COLUMNS.map((column) => t(column)).join("|")) return false;
  return gaps.rows.every(
    (row) =>
      isGeneratedText(row[2] ?? "", "trace.responsePlaceholder") &&
      isGeneratedText(row[3] ?? "", "trace.resolutionPlaceholder"),
  );
}

export function renderTraceDocument(
  trace: TraceView,
  config: TestDocsConfig,
  documents: RequirementDocument[],
  existing: string | undefined,
  t: TestDocsTranslator,
): string {
  const traceConfig = config.trace!;
  const population = documents.filter((document) => document.population);
  const outside = documents.flatMap((document) =>
    document.items
      .filter((item) => !item.population)
      .map((item) => `${document.docId} ${item.itemId}`),
  );
  // 人が書いた章は、書かれた言語のまま引き継ぐ。
  const previous = (title: TestDocsLabel): string =>
    existing === undefined ? "" : (previousSection(existing, title) ?? "");
  const purpose = previous("trace.purpose");
  const gaps = previous("trace.gaps");
  const history = previous("trace.history");
  const fields: Record<string, unknown> = {
    id: traceConfig.id,
    type: "project",
    status: previousStatus(existing),
    rulebook: "specdojo:trc-requirements-to-tests-rulebook",
    based_on: [
      ...new Set([...traceConfig.basedOn, ...population.map((document) => document.fullId)]),
    ],
  };
  const reports = config.catalogs
    .filter((catalog) => trace.levels.includes(catalog.level))
    .flatMap((catalog) => catalog.reports);
  const populationDocuments = population.map((document) =>
    t("trace.populationDocument", {
      document: code(document.docId),
      count: document.items.filter((item) => item.population).length,
    }),
  );
  const levels = trace.levels.map((level) => stageLabel(level, t));
  const premises: string[][] = [
    [
      t("trace.population"),
      t("trace.populationTotal", {
        documents: populationDocuments.join(t("common.listSeparator")),
        count: trace.rows.length,
      }),
    ],
    [t("trace.outside"), listOrNone(outside.map(code), t)],
    [t("trace.levels"), listOrNone(levels, t)],
    [t("trace.tagFormat"), code(t("trace.tagFormatValue"))],
    ...generationRows(traceConfig.context, reports, config, t),
  ];
  const statuses = ["not-started", "partial", "satisfied"] as const;
  const counts = statuses.map((status) => [
    code(t(`status.${status}`)),
    String(trace.rows.filter((row) => row.status === status).length),
  ]);
  const unknownCount = trace.references.filter((reference) => reference.kind === "unknown").length;
  const sections: string[] = [
    frontmatter(fields),
    "",
    `# ${traceConfig.title ?? t("trace.title")}`,
    "",
    `## 1. ${t("trace.purpose")}`,
    "",
    purpose === "" || isGeneratedText(purpose, "trace.purposePlaceholder")
      ? t("trace.purposePlaceholder")
      : purpose,
    "",
    `## 2. ${t("trace.premises")}`,
    "",
    table([t("column.item"), t("column.content")], premises),
    "",
    `## 3. ${t("trace.matrix")}`,
    "",
    trace.rows.length === 0
      ? t("common.none")
      : table(
          [
            t("column.requirementId"),
            t("column.requirementSummary"),
            t("column.stagesToVerify"),
            t("column.coveringTests"),
            t("column.coverage"),
            t("column.gap"),
            t("column.notes"),
          ],
          trace.rows.map((row) => matrixRow(row, t)),
        ),
    "",
    trace.references.length === 0
      ? t("trace.noReferences")
      : table(
          [t("column.reference"), t("column.test"), t("column.kind"), t("column.gap")],
          trace.references.map((reference) => [
            code(reference.reference),
            reference.test,
            t(`trace.reference.${reference.kind}`),
            t(`trace.fix.${reference.kind}`),
          ]),
        ),
    "",
    `## 4. ${t("trace.summary")}`,
    "",
    table(
      [t("column.coverage"), t("column.count")],
      [...counts, [t("column.total"), String(trace.rows.length)]],
    ),
    "",
    t("trace.referenceCounts", {
      unknown: unknownCount,
      outside: trace.references.length - unknownCount,
    }),
    "",
    `## 5. ${t("trace.gaps")}`,
    "",
    gaps === "" || isUntouchedGapSection(gaps, t) ? defaultGapSection(trace, t) : gaps,
    "",
  ];
  if (history) sections.push(`## 6. ${t("trace.history")}`, "", history, "");
  return sections.join("\n");
}
