// CBT 向けの派生レポートの Markdown の表示。`cbt-report.json` の内容だけから描く（PJR-6FRM の段 5）。

import type { CbtRowState } from "./match.js";
import {
  REPORT_RESULTS,
  type CbtReport,
  type ReportContract,
  type ReportCounts,
  type ReportDocumentRole,
  type ReportJourney,
  type ReportTest,
  type ReportTestRef,
} from "./report.js";
import type { FindingLocation } from "./types.js";

// 本機能の出力であることの印。上書きしてよいファイルを、これで見分ける。
export const CBT_REPORT_MARKDOWN_MARKER =
  "<!-- specdojo-cbt-report: generated from cbt-report.json; do not edit -->";

const DOCUMENT_ROLES: Record<ReportDocumentRole, string> = {
  contracts: "契約一覧",
  smoke: "導通テスト",
  requirements: "要求",
};

const ROW_STATES: Record<CbtRowState, string> = {
  decided: "確定",
  undecided: "正本が未確定（合格に数えない）",
  out_of_scope: "この run の対象外",
  external: "別の検査",
  no_suite: "結ぶ `suites` なし",
};

const MISSING_COMMIT = "なし（未 commit の変更があるか、Git の管理外）";

function oneLine(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

// テスト名などの文字を、Markdown の記法として読ませない。
function plain(text: string): string {
  return oneLine(text).replace(/[\\`*_[\]<>|&~]/g, "\\$&");
}

function code(text: string): string {
  const value = oneLine(text);
  // GFM の表はコード内でも \| を先に読む。直前の \ の数によって列が割れるため、
  // \ と | が隣り合う値は HTML のコードにする。コード内の \ の二重化は表示を変えてしまう。
  if (value.includes("\\|")) {
    // HTML タグの間でも Markdown の記号は読まれるので、内容はすべて文字参照にする。
    const content = Array.from(value, (character) => `&#${character.codePointAt(0)};`).join("");
    return `<code>${content}</code>`;
  }
  const content = value.replaceAll("|", "\\|");
  const longest = Math.max(0, ...[...content.matchAll(/`+/g)].map((match) => match[0].length));
  if (longest === 0) return `\`${content}\``;
  const fence = "`".repeat(longest + 1);
  return `${fence} ${content} ${fence}`;
}

// 文書の表から写したセル（Markdown のまま）。区切りの `|` だけを逃がす。
function copied(cell: string): string {
  return oneLine(cell).replace(/(?<!\\)\|/g, "\\|");
}

function table(header: string[], rows: string[][]): string {
  if (rows.length === 0) return "なし";
  return [
    `| ${header.join(" | ")} |`,
    `| ${header.map(() => "---").join(" | ")} |`,
    ...rows.map((row) => `| ${row.map((cell) => (cell === "" ? "-" : cell)).join(" | ")} |`),
  ].join("\n");
}

function location(at: FindingLocation): string {
  return code(at.line === null ? at.path : `${at.path}:${at.line}`);
}

function testName(test: ReportTestRef): string {
  const project = test.project === null ? "" : ` [${test.project}]`;
  return plain(`${test.title_path.join(" > ")}${project}`);
}

// 0 件の結果は省く。
function countsText(counts: ReportCounts): string {
  const shown = REPORT_RESULTS.filter((result) => counts[result] > 0);
  return shown.length === 0
    ? "テストなし"
    : shown.map((result) => `${code(result)} ${counts[result]}`).join("、");
}

function premiseSection({ inputs }: CbtReport): string[] {
  return [
    "## 1. 生成の前提",
    "",
    `- テストしたコードの commit: ${code(inputs.commit)}`,
    `- 設定: ${code(inputs.config.path)}（SHA-256 ${code(inputs.config.sha256)}）`,
    "",
    "### 1.1. 入力の文書",
    "",
    table(
      ["種類", "文書", "パス", "文書の commit", "SHA-256"],
      inputs.documents.map((document) => [
        DOCUMENT_ROLES[document.role],
        code(document.id),
        code(document.path),
        document.commit === null ? MISSING_COMMIT : code(document.commit),
        code(document.sha256),
      ]),
    ),
    "",
    "### 1.2. テストの収集一覧",
    "",
    table(
      ["パス", "道具", "テストの件数", "SHA-256"],
      inputs.inventories.map((inventory) => [
        code(inventory.path),
        plain(`${inventory.tool.name} ${inventory.tool.version}`),
        String(inventory.tests),
        code(inventory.sha256),
      ]),
    ),
    "",
    "### 1.3. 実行の記録",
    "",
    table(
      ["記録", "`suite`", "環境", "run", "回", "分割", "開始日時", "配置した版", "レポート"],
      inputs.runs.map((run) => [
        code(run.path),
        code(run.suite),
        code(run.environment),
        code(run.run_id),
        String(run.attempt),
        run.shard ?? "-",
        run.started_at,
        run.deployed_version === null ? "-" : code(run.deployed_version),
        code(run.report.path),
      ]),
    ),
  ];
}

function passedText(rows: ReadonlyArray<ReportContract | ReportJourney>): string {
  const counted = rows.filter((row) => row.counted);
  return `結果を示す ${counted.length} 行のうち ${counted.filter((row) => row.all_passed).length} 行（全 ${rows.length} 行）`;
}

function summarySection({ check, results, contracts, journeys }: CbtReport): string[] {
  const failing = check.findings.filter((finding) => finding.failing).length;
  const records = contracts.flatMap((row) => row.record ?? []);
  const recorded = records.filter((record) => record.exists).length;
  return [
    "## 2. 検査と結果の要約",
    "",
    "検査の成否とテストの結果は別のものである。テストの失敗は検査を失敗にせず、関門の合否は、ここではなくテスト方針の条件で決める。",
    "",
    "### 2.1. 検査",
    "",
    `- 検査: ${code(check.status)}（失敗にする診断 ${failing} 件、ほかの診断 ${check.findings.length - failing} 件）`,
    `- 失敗にする種別: ${check.fail_on.length === 0 ? "なし" : check.fail_on.map(code).join("、")}`,
    "",
    "### 2.2. テストの結果",
    "",
    table(
      ["結果", "件数"],
      REPORT_RESULTS.map((result) => [code(result), String(results[result])]),
    ),
    "",
    "- 件数は、結果を示す契約と道筋の行の、テストと環境の組で数える。どの行にも結ばれないテストは入らない。",
    `- すべて合格した契約: ${passedText(contracts)}`,
    `- すべて合格した道筋: ${passedText(journeys)}`,
    `- 人が行うテストの記録: 記録あり ${recorded} 行、記録なし ${records.length - recorded} 行。記録の中の合否は読んでいないため、合格に数えない。`,
  ];
}

function recordText(row: ReportContract): string {
  if (row.record === null) return "";
  const exists = row.record.exists ? "記録あり" : "記録なし";
  return `。人が行うテストの記録: ${exists}（合否は読んでいない）`;
}

function resultCells(row: ReportContract | ReportJourney): string[] {
  if (!row.counted) return ["-", "数えない"];
  const environments = row.environments.map(
    ({ environment, counts }) => `${code(environment)}: ${countsText(counts)}`,
  );
  const unbound = row.unbound_failure_files.map(code).join("、");
  const passed = row.all_passed ? "はい" : "いいえ";
  return [
    environments.join("。"),
    unbound === "" ? passed : `${passed}（テストに結べない失敗がある: ${unbound}）`,
  ];
}

function roundsText(rounds: ReportTest["environments"][number]["rounds"]): string {
  return rounds
    .map((round) => {
      const sources = round.sources.map((source) => {
        const position = source.testcase === null ? source.spec : `testcase ${source.testcase}`;
        const shard = source.shard === null ? "" : `、分割 ${source.shard}`;
        return `${code(source.report)}${position === null ? "" : ` の ${code(position)}`}${shard}`;
      });
      const detail = sources.length === 0 ? "" : `（${sources.join("。")}）`;
      return `run ${code(round.run_id)} の ${round.attempt} 回目 ${code(round.result)}${detail}`;
    })
    .join("、");
}

function testRows(label: string, tests: readonly ReportTest[]): string[][] {
  return tests.flatMap((test) => {
    const cells = [label, testName(test), location({ path: test.file, line: test.line })];
    return test.environments.length === 0
      ? [[...cells, "-", "-", "-"]]
      : test.environments.map(({ environment, result, rounds }) => [
          ...cells,
          code(environment),
          code(result),
          roundsText(rounds),
        ]);
  });
}

const TEST_HEADER = ["テスト", "場所", "環境", "結果", "回ごとの結果とレポートの位置"];

function contractSourceText({ source }: ReportContract): string {
  const parts = [
    source.document === null ? "" : code(source.document),
    copied(source.location),
    source.location === "" || source.undecided || source.checked_items.length > 0
      ? ""
      : "（箇所は未検査）",
  ];
  return parts.filter((part) => part !== "").join(" ");
}

function contractSection({ contracts }: CbtReport): string[] {
  return [
    "## 3. 契約から結果",
    "",
    "### 3.1. 契約ごとの結果",
    "",
    table(
      [
        "接点",
        "契約",
        "自分か相手か",
        "階層",
        "正本",
        "段",
        "テストの置き場",
        "状態",
        "環境ごとの結果",
        "すべて合格",
      ],
      contracts.map((row) => [
        plain(row.interface),
        plain(row.contract),
        row.side,
        row.layer,
        contractSourceText(row),
        plain(row.frequency === null ? row.stage : `${row.stage}（${row.frequency}）`),
        code(row.placement),
        `${ROW_STATES[row.state]}${recordText(row)}`,
        ...resultCells(row),
      ]),
    ),
    "",
    "### 3.2. 契約のテスト",
    "",
    table(
      ["契約", ...TEST_HEADER],
      contracts.flatMap((row) => testRows(plain(row.contract), row.tests)),
    ),
  ];
}

function journeySection({ journeys }: CbtReport): string[] {
  return [
    "## 4. 導通テストから結果",
    "",
    "### 4.1. 道筋ごとの結果",
    "",
    table(
      ["道筋", "最上位の `describe`", "テストの置き場", "状態", "環境ごとの結果", "すべて合格"],
      journeys.map((row) => [
        copied(row.journey),
        row.describe === null ? "-" : plain(row.describe),
        code(row.placement),
        ROW_STATES[row.state],
        ...resultCells(row),
      ]),
    ),
    "",
    "### 4.2. 道筋のテスト",
    "",
    table(
      ["道筋", ...TEST_HEADER],
      journeys.flatMap((row) => testRows(copied(row.journey), row.tests)),
    ),
  ];
}

function requirementSection({ requirements }: CbtReport): string[] {
  return [
    "## 5. 要求からシナリオ",
    "",
    table(
      ["要求", "要約", "シナリオの契約", "要求の tag を持つテスト"],
      requirements.map((requirement) => [
        code(`${requirement.document} ${requirement.item}`),
        copied(requirement.summary),
        requirement.contracts
          .map(({ contract, at }) => `${plain(contract)}（${location(at)}）`)
          .join("、") || "なし",
        requirement.tests
          .map((test) => `${testName(test)}（${location({ path: test.file, line: test.line })}）`)
          .join("、") || "なし",
      ]),
    ),
  ];
}

function findingSection({ check }: CbtReport): string[] {
  return [
    "## 6. 診断",
    "",
    table(
      ["種別", "失敗にする", "内容", "直す入力"],
      check.findings.map((finding) => [
        code(finding.kind),
        finding.failing ? "はい" : "いいえ",
        plain(finding.message),
        location(finding.at),
      ]),
    ),
  ];
}

export function renderCbtReportMarkdown(report: CbtReport): string {
  return [
    CBT_REPORT_MARKDOWN_MARKER,
    "",
    "# Contract-Based Testing の派生レポート",
    "",
    ...premiseSection(report),
    "",
    ...summarySection(report),
    "",
    ...contractSection(report),
    "",
    ...journeySection(report),
    "",
    ...requirementSection(report),
    "",
    ...findingSection(report),
    "",
  ].join("\n");
}
