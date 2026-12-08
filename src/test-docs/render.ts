import {
  buildSpecdojoFrontmatter,
  readSpecdojoNamespace,
} from "../shared/frontmatter-namespace.js";
import { dump } from "../shared/yaml.js";
import {
  MANUAL_SECTION_TITLE,
  stageLabel,
  testLabel,
  type TermView,
  type TraceRow,
  type TraceView,
} from "./analyze.js";
import { extractSection } from "./markdown.js";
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

const CATALOG_LABELS: Record<string, string> = {
  atc: "受入テストカタログ",
  stc: "総合テストカタログ",
  etc: "外部結合テストカタログ",
  itc: "内部結合テストカタログ",
  utc: "単体テストカタログ",
};

const RESULT_COLUMNS = ["passed", "failed", "skipped", "flaky", "未実行", "未実施", "判定保留"];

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

function reportLabel(report: ReportSource): string {
  const format = report.format === "playwright" ? "Playwright の JSON レポーター" : "JUnit XML";
  return `${code(report.path)}（${format}）`;
}

function requirementText(test: TestRecord): string {
  const refs = test.tags.filter(isRequirementTag).map((tag) => {
    const ref = parseRequirementTag(tag);
    return code(ref === null ? tag : `${ref.docId} ${ref.itemId}`);
  });
  return refs.length === 0 ? "-" : refs.join("、");
}

function stateText(test: TestRecord): string {
  if (test.state === "active") return "有効";
  return test.stateReason ? `${code(test.state)}（${test.stateReason}）` : code(test.state);
}

function resultText(test: TestRecord): string {
  return test.result === "not-run" ? "`未実行`" : code(test.result);
}

function testRows(view: TermView): string[][] {
  return view.tests.map((test) => {
    const priority = priorityOf(test.tags);
    const common = [test.describe ?? "-", test.title];
    const tail = [stateText(test), resultText(test), code(test.file)];
    if (!view.catalog.traceable) return [...common, ...tail];
    return [
      ...common,
      requirementText(test),
      priority ? code(priority.toLowerCase()) : "未設定",
      ...tail,
    ];
  });
}

function autoResultColumn(test: TestRecord): string {
  return test.result === "not-run" ? "未実行" : test.result;
}

function manualResultColumn(manual: ManualCase): string {
  if (manual.result === "passed" || manual.result === "failed") return manual.result;
  return manual.result === "pending" ? "判定保留" : "未実施";
}

function countRow(label: string, columns: string[]): string[] {
  const counts = RESULT_COLUMNS.map((column) => columns.filter((entry) => entry === column).length);
  return [label, ...counts.map(String), String(columns.length)];
}

function summaryTable(view: TermView): string {
  const header = ["区分", ...RESULT_COLUMNS.map(code), "合計"];
  if (!view.catalog.traceable) {
    return table(header, [
      countRow("自動化したテスト", view.tests.map(autoResultColumn)),
      countRow("自動化しないテストのケース", view.manualCases.map(manualResultColumn)),
    ]);
  }
  const entries = [
    ...view.tests.map((test) => ({
      priority: priorityOf(test.tags),
      column: autoResultColumn(test),
    })),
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
        "未設定",
        unset.map((entry) => entry.column),
      ),
    );
  header[0] = "優先度";
  return table(header, rows);
}

function listOrNone(items: string[]): string {
  return items.length === 0 ? "なし" : items.join("、");
}

function findingMessages(findings: Finding[], kind: FindingKind): string[] {
  return findings.filter((finding) => finding.kind === kind).map((finding) => finding.detail);
}

function summaryBullets(view: TermView): string[] {
  const labels = (filter: (test: TestRecord) => boolean): string =>
    listOrNone(view.tests.filter(filter).map(testLabel));
  const manualOpen = view.manualCases
    .filter(
      (manual) =>
        manual.result === "not-performed" ||
        manual.result === "pending" ||
        manual.result === "unknown",
    )
    .map((manual) => code(manual.caseId));
  const bullets = [
    `\`failed\`・\`flaky\`: ${labels((test) => test.result === "failed" || test.result === "flaky")}`,
    `\`未実行\`: ${labels((test) => test.result === "not-run")}`,
    `\`skip\`・\`fixme\`・\`todo\`: ${labels((test) => test.state !== "active")}`,
    `観点のないテスト: ${labels((test) => test.describe === null)}`,
  ];
  if (view.catalog.traceable) {
    bullets.push(
      `優先度が未設定のテスト: ${labels((test) => priorityOf(test.tags) === null)}`,
      `存在しない要求の ID: ${listOrNone(findingMessages(view.findings, "unknown-id"))}`,
      `母集団外の要求: ${listOrNone(findingMessages(view.findings, "out-of-population"))}`,
      `本 term に割り当てていない要求: ${listOrNone(findingMessages(view.findings, "unassigned-in-term"))}`,
      `割り当てた要求項目のうちテストがないもの: ${listOrNone(findingMessages(view.findings, "missing-in-term"))}`,
    );
  } else if (findingMessages(view.findings, "unknown-id").length > 0) {
    bullets.push(
      `存在しない要求の ID: ${listOrNone(findingMessages(view.findings, "unknown-id"))}`,
    );
  }
  bullets.push(`自動化しないテストのケースの \`未実施\`・\`判定保留\`: ${listOrNone(manualOpen)}`);
  return bullets.map((bullet) => `- ${bullet}`);
}

function overviewRows(view: TermView): string[][] {
  if (view.target.overview.length > 0)
    return view.target.overview.map(([label, value]) => [label, value]);
  const refs = view.target.requirements.map((ref) => code(`${ref.docId} ${ref.itemId}`));
  const rows: string[][] = [];
  if (refs.length > 0) rows.push(["確かめる要求項目", refs.join("、")]);
  rows.push(["テストコードの場所", listOrNone(view.target.testPaths.map(code))]);
  return rows;
}

function generationRows(
  context: Array<[string, string]>,
  reports: ReportSource[],
  config: TestDocsConfig,
): string[][] {
  return [
    ...context.map(([label, value]) => [label, value]),
    ["レポート", listOrNone(reports.map(reportLabel))],
    ["生成の手段", code(`${GENERATOR_COMMAND} --config ${config.configPath}`)],
  ];
}

export function renderTermDocument(
  view: TermView,
  config: TestDocsConfig,
  existing: string | undefined,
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
  const source =
    catalog.indexPath === null
      ? `設定 ${code(config.configPath)} の対象 ${code(target.term)} から生成した。`
      : `${code(catalog.indexPath)} の対象の表の ${code(target.id)} の行から生成した。`;
  const listHeader = catalog.traceable
    ? ["観点", "テスト名", "要求", "優先度", "状態", "結果", "テストコード"]
    : ["観点", "テスト名", "状態", "結果", "テストコード"];
  const manual =
    view.manualSection !== null && view.manualSection.length > 0 ? view.manualSection : "なし";
  return [
    frontmatter(fields),
    "",
    `# ${CATALOG_LABELS[catalog.level] ?? `${catalog.level} テストカタログ`}: ${target.title}`,
    "",
    `## 1. 概要（\`${target.term}\`）`,
    "",
    source,
    "",
    table(["項目", "内容"], overviewRows(view)),
    "",
    "## 2. 生成の前提",
    "",
    table(["項目", "内容"], generationRows(catalog.context, catalog.reports, config)),
    "",
    "## 3. テストの一覧",
    "",
    view.tests.length === 0 ? "なし" : table(listHeader, testRows(view)),
    "",
    "## 4. 実行結果のサマリ",
    "",
    summaryTable(view),
    "",
    `合計は自動化したテスト${view.tests.length}件と自動化しないテストのケース${view.manualCases.length}件の${view.tests.length + view.manualCases.length}件である。検査で見つけたテストと要求項目は次のとおり。`,
    "",
    ...summaryBullets(view),
    "",
    `## 5. ${MANUAL_SECTION_TITLE}`,
    "",
    manual,
    "",
  ].join("\n");
}

const TRACE_HANDWRITTEN = ["目的と適用範囲", "ギャップと対応方針", "変更履歴と更新ルール"];

function matrixRow(row: TraceRow): string[] {
  return [
    code(`${row.item.docId} ${row.item.itemId}`),
    row.item.summary,
    row.levels.length === 0 ? "未割り当て" : row.levels.map(stageLabel).join("・"),
    row.tests.length === 0 ? "なし" : row.tests.map((test) => test.label).join("、"),
    code(row.status),
    row.gaps.length === 0 ? "なし" : row.gaps.join("、"),
    row.tests.length === 0
      ? "-"
      : row.tests.map((test) => `${stageLabel(test.level)}: ${test.stateLabel}`).join("、"),
  ];
}

function defaultGapSection(trace: TraceView): string {
  const gaps = trace.rows.filter((row) => row.gaps.length > 0);
  if (gaps.length === 0) return "なし";
  return table(
    ["要求ID", "ギャップ", "対応方針", "解消の判定条件"],
    gaps.map((row) => [
      code(`${row.item.docId} ${row.item.itemId}`),
      row.gaps.join("、"),
      "_TODO_: 直すテストコードまたは要求文書を書く",
      "_TODO_: 再生成で解消と判定できる条件を書く",
    ]),
  );
}

export function renderTraceDocument(
  trace: TraceView,
  config: TestDocsConfig,
  documents: RequirementDocument[],
  existing: string | undefined,
): string {
  const traceConfig = config.trace!;
  const population = documents.filter((document) => document.population);
  const outside = documents.flatMap((document) =>
    document.items
      .filter((item) => !item.population)
      .map((item) => `${document.docId} ${item.itemId}`),
  );
  const preserved = new Map(
    TRACE_HANDWRITTEN.map((title) => [
      title,
      existing === undefined ? null : extractSection(existing, title),
    ]),
  );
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
  const premises: string[][] = [
    [
      "要求の母集団",
      `${population.map((document) => `${code(document.docId)}（${document.items.filter((item) => item.population).length} 件）`).join("、")}。計 ${trace.rows.length} 件`,
    ],
    ["母集団外の要求項目", listOrNone(outside.map(code))],
    ["走査した段", listOrNone(trace.levels.map(stageLabel))],
    ["tag の書式", code("@req:<要求文書ID>:<項目ID>")],
    ...generationRows(traceConfig.context, reports, config),
  ];
  const statuses = ["未着手", "一部充足", "充足"] as const;
  const counts = statuses.map((status) => [
    code(status),
    String(trace.rows.filter((row) => row.status === status).length),
  ]);
  const unknownCount = trace.references.filter(
    (reference) => reference.kind === "存在しない ID",
  ).length;
  const sections: string[] = [
    frontmatter(fields),
    "",
    `# ${traceConfig.title}`,
    "",
    "## 1. 目的と適用範囲",
    "",
    preserved.get("目的と適用範囲") || "_TODO_: 対象の要求群・テスト群と対象外（理由付き）を書く。",
    "",
    "## 2. トレース対象の前提",
    "",
    table(["項目", "内容"], premises),
    "",
    "## 3. トレースマトリクス",
    "",
    trace.rows.length === 0
      ? "なし"
      : table(
          ["要求ID", "要求要約", "確かめる段", "対応テスト", "充足状況", "ギャップ", "備考"],
          trace.rows.map(matrixRow),
        ),
    "",
    trace.references.length === 0
      ? "検査で見つけた母集団外・存在しない ID の参照: なし"
      : table(
          ["参照ID", "テスト", "種別", "ギャップ"],
          trace.references.map((reference) => [
            code(reference.reference),
            reference.test,
            reference.kind,
            reference.kind === "存在しない ID"
              ? "tag を直すか、要求文書に項目を戻す"
              : "母集団に入れるか、tag を外す",
          ]),
        ),
    "",
    "## 4. 充足状況サマリ",
    "",
    table(["充足状況", "件数"], [...counts, ["合計", String(trace.rows.length)]]),
    "",
    `検査で見つけた参照は、存在しない ID が ${unknownCount} 件、母集団外が ${trace.references.length - unknownCount} 件である。`,
    "",
    "## 5. ギャップと対応方針",
    "",
    preserved.get("ギャップと対応方針") || defaultGapSection(trace),
    "",
  ];
  const history = preserved.get("変更履歴と更新ルール");
  if (history) sections.push("## 6. 変更履歴と更新ルール", "", history, "");
  return sections.join("\n");
}
