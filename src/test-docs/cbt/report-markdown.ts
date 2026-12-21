// CBT 向けの派生レポートの Markdown の表示。`cbt-report.json` の内容だけから描く（PJR-6FRM の段 5）。

import {
  isLabel,
  testDocsTranslator,
  type TestDocsLabel,
  type TestDocsTranslator,
} from "../messages/index.js";
import {
  REPORT_RESULTS,
  type CbtReport,
  type ReportContract,
  type ReportCounts,
  type ReportJourney,
  type ReportTest,
  type ReportTestRef,
} from "./report.js";
import { stageLabel } from "./stage.js";
import { CONTRACT_LAYERS, CONTRACT_SIDES, type FindingLocation } from "./types.js";

// 本機能の出力であることの印。上書きしてよいファイルを、これで見分ける。
export const CBT_REPORT_MARKDOWN_MARKER =
  "<!-- specdojo-cbt-report: generated from cbt-report.json; do not edit -->";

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

function table(header: string[], rows: string[][], t: TestDocsTranslator): string {
  if (rows.length === 0) return t("common.none");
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

function yesNo(value: boolean, t: TestDocsTranslator): string {
  return t(value ? "common.yes" : "common.no");
}

// 契約一覧に書かれた決まった値を、出力の言語の名前にそろえる。
function fixedValue(value: string, keys: readonly TestDocsLabel[], t: TestDocsTranslator): string {
  const key = keys.find((candidate) => isLabel(value, candidate));
  return key === undefined ? value : t(key);
}

// 0 件の結果は省く。
function countsText(counts: ReportCounts, t: TestDocsTranslator): string {
  const shown = REPORT_RESULTS.filter((result) => counts[result] > 0);
  return shown.length === 0
    ? t("cbt.noTests")
    : shown.map((result) => `${code(result)} ${counts[result]}`).join(t("common.listSeparator"));
}

function premiseSection({ inputs }: CbtReport, t: TestDocsTranslator): string[] {
  return [
    `## 1. ${t("cbt.premises")}`,
    "",
    `- ${t("cbt.commit", { commit: code(inputs.commit) })}`,
    `- ${t("cbt.config", { path: code(inputs.config.path), sha256: code(inputs.config.sha256) })}`,
    "",
    `### 1.1. ${t("cbt.documents")}`,
    "",
    table(
      [
        t("column.documentRole"),
        t("column.document"),
        t("column.path"),
        t("column.documentCommit"),
        "SHA-256",
      ],
      inputs.documents.map((document) => [
        t(`cbt.role.${document.role}`),
        code(document.id),
        code(document.path),
        document.commit === null ? t("cbt.noCommit") : code(document.commit),
        code(document.sha256),
      ]),
      t,
    ),
    "",
    `### 1.2. ${t("cbt.inventories")}`,
    "",
    table(
      [t("column.path"), t("column.tool"), t("column.testCount"), "SHA-256"],
      inputs.inventories.map((inventory) => [
        code(inventory.path),
        plain(`${inventory.tool.name} ${inventory.tool.version}`),
        String(inventory.tests),
        code(inventory.sha256),
      ]),
      t,
    ),
    "",
    `### 1.3. ${t("cbt.runs")}`,
    "",
    table(
      [
        t("column.record"),
        "`suite`",
        t("column.environment"),
        "run",
        t("column.attempt"),
        t("column.shard"),
        t("column.startedAt"),
        t("column.deployedVersion"),
        t("column.report"),
      ],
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
      t,
    ),
  ];
}

function passedCounts(rows: ReadonlyArray<ReportContract | ReportJourney>) {
  const counted = rows.filter((row) => row.counted);
  return {
    counted: counted.length,
    passed: counted.filter((row) => row.all_passed).length,
    total: rows.length,
  };
}

function summarySection(
  { check, results, contracts, journeys }: CbtReport,
  t: TestDocsTranslator,
): string[] {
  const failing = check.findings.filter((finding) => finding.failing).length;
  const records = contracts.flatMap((row) => row.record ?? []);
  const recorded = records.filter((record) => record.exists).length;
  const status = code(check.status);
  const others = check.findings.length - failing;
  const kinds =
    check.fail_on.length === 0
      ? t("common.none")
      : check.fail_on.map(code).join(t("common.listSeparator"));
  return [
    `## 2. ${t("cbt.summary")}`,
    "",
    t("cbt.summaryNotice"),
    "",
    `### 2.1. ${t("cbt.check")}`,
    "",
    `- ${t("cbt.checkStatus", { status, failing, others })}`,
    `- ${t("cbt.failOn", { kinds })}`,
    "",
    `### 2.2. ${t("cbt.testResults")}`,
    "",
    table(
      [t("column.result"), t("column.count")],
      REPORT_RESULTS.map((result) => [code(result), String(results[result])]),
      t,
    ),
    "",
    `- ${t("cbt.countNotice")}`,
    `- ${t("cbt.passedContracts", passedCounts(contracts))}`,
    `- ${t("cbt.passedJourneys", passedCounts(journeys))}`,
    `- ${t("cbt.manualRecords", { recorded, missing: records.length - recorded })}`,
  ];
}

function contractState(row: ReportContract, t: TestDocsTranslator): string {
  const state = t(`cbt.state.${row.state}`);
  if (row.record === null) return state;
  return t(row.record.exists ? "cbt.recordExists" : "cbt.recordMissing", { state });
}

function resultCells(row: ReportContract | ReportJourney, t: TestDocsTranslator): string[] {
  if (!row.counted) return ["-", t("cbt.notCounted")];
  const environments = row.environments.map(
    ({ environment, counts }) => `${code(environment)}: ${countsText(counts, t)}`,
  );
  const files = row.unbound_failure_files.map(code).join(t("common.listSeparator"));
  const passed = yesNo(row.all_passed, t);
  return [
    environments.join(t("common.sentenceSeparator")),
    files === "" ? passed : t("cbt.unboundFailures", { passed, files }),
  ];
}

function roundsText(
  rounds: ReportTest["environments"][number]["rounds"],
  t: TestDocsTranslator,
): string {
  return rounds
    .map((round) => {
      const sources = round.sources.map((source) => {
        const position = source.testcase === null ? source.spec : `testcase ${source.testcase}`;
        const report = code(source.report);
        const placed =
          position === null
            ? report
            : t("cbt.sourcePosition", { report, position: code(position) });
        return source.shard === null
          ? placed
          : t("cbt.sourceShard", { source: placed, shard: source.shard });
      });
      const values = {
        run: code(round.run_id),
        attempt: round.attempt,
        result: code(round.result),
      };
      return sources.length === 0
        ? t("cbt.round", values)
        : t("cbt.roundWithSources", {
            ...values,
            sources: sources.join(t("common.sentenceSeparator")),
          });
    })
    .join(t("common.listSeparator"));
}

function testRows(label: string, tests: readonly ReportTest[], t: TestDocsTranslator): string[][] {
  return tests.flatMap((test) => {
    const cells = [label, testName(test), location({ path: test.file, line: test.line })];
    return test.environments.length === 0
      ? [[...cells, "-", "-", "-"]]
      : test.environments.map(({ environment, result, rounds }) => [
          ...cells,
          code(environment),
          code(result),
          roundsText(rounds, t),
        ]);
  });
}

function testHeader(t: TestDocsTranslator): string[] {
  return [
    t("column.test"),
    t("column.location"),
    t("column.environment"),
    t("column.result"),
    t("column.rounds"),
  ];
}

function contractSourceText({ source }: ReportContract, t: TestDocsTranslator): string {
  const parts = [
    source.document === null ? "" : code(source.document),
    copied(source.location),
    source.location === "" || source.undecided || source.checked_items.length > 0
      ? ""
      : t("cbt.locationNotChecked"),
  ];
  return parts.filter((part) => part !== "").join(" ");
}

function contractSection({ contracts }: CbtReport, t: TestDocsTranslator): string[] {
  return [
    `## 3. ${t("cbt.contracts")}`,
    "",
    `### 3.1. ${t("cbt.contractResults")}`,
    "",
    table(
      [
        t("column.interface"),
        t("column.contract"),
        t("column.side"),
        t("column.layer"),
        t("column.source"),
        t("column.stage"),
        t("column.testLocation"),
        t("column.state"),
        t("column.environmentResults"),
        t("column.allPassed"),
      ],
      contracts.map((row) => [
        plain(row.interface),
        plain(row.contract),
        fixedValue(row.side, CONTRACT_SIDES, t),
        fixedValue(row.layer, CONTRACT_LAYERS, t),
        contractSourceText(row, t),
        plain(stageLabel(row.stage, row.frequency, t)),
        code(row.placement),
        contractState(row, t),
        ...resultCells(row, t),
      ]),
      t,
    ),
    "",
    `### 3.2. ${t("cbt.contractTests")}`,
    "",
    table(
      [t("column.contract"), ...testHeader(t)],
      contracts.flatMap((row) => testRows(plain(row.contract), row.tests, t)),
      t,
    ),
  ];
}

function journeySection({ journeys }: CbtReport, t: TestDocsTranslator): string[] {
  return [
    `## 4. ${t("cbt.journeys")}`,
    "",
    `### 4.1. ${t("cbt.journeyResults")}`,
    "",
    table(
      [
        t("column.journey"),
        t("column.topDescribe"),
        t("column.testLocation"),
        t("column.state"),
        t("column.environmentResults"),
        t("column.allPassed"),
      ],
      journeys.map((row) => [
        copied(row.journey),
        row.describe === null ? "-" : plain(row.describe),
        code(row.placement),
        t(`cbt.state.${row.state}`),
        ...resultCells(row, t),
      ]),
      t,
    ),
    "",
    `### 4.2. ${t("cbt.journeyTests")}`,
    "",
    table(
      [t("column.journey"), ...testHeader(t)],
      journeys.flatMap((row) => testRows(copied(row.journey), row.tests, t)),
      t,
    ),
  ];
}

function requirementSection({ requirements }: CbtReport, t: TestDocsTranslator): string[] {
  const listed = (entries: string[]): string =>
    entries.join(t("common.listSeparator")) || t("common.none");
  return [
    `## 5. ${t("cbt.requirements")}`,
    "",
    table(
      [
        t("column.requirement"),
        t("column.summary"),
        t("column.scenarioContracts"),
        t("column.taggedTests"),
      ],
      requirements.map((requirement) => [
        code(`${requirement.document} ${requirement.item}`),
        copied(requirement.summary),
        listed(
          requirement.contracts.map(({ contract, at }) =>
            t("common.nameAt", { name: plain(contract), location: location(at) }),
          ),
        ),
        listed(
          requirement.tests.map((test) =>
            t("common.nameAt", {
              name: testName(test),
              location: location({ path: test.file, line: test.line }),
            }),
          ),
        ),
      ]),
      t,
    ),
  ];
}

function findingSection({ check }: CbtReport, t: TestDocsTranslator): string[] {
  return [
    `## 6. ${t("cbt.findings")}`,
    "",
    table(
      [t("column.kind"), t("column.failing"), t("column.content"), t("column.inputToFix")],
      check.findings.map((finding) => [
        code(finding.kind),
        yesNo(finding.failing, t),
        plain(finding.message),
        location(finding.at),
      ]),
      t,
    ),
  ];
}

export function renderCbtReportMarkdown(
  report: CbtReport,
  t: TestDocsTranslator = testDocsTranslator(),
): string {
  return [
    CBT_REPORT_MARKDOWN_MARKER,
    "",
    `# ${t("cbt.title")}`,
    "",
    ...premiseSection(report, t),
    "",
    ...summarySection(report, t),
    "",
    ...contractSection(report, t),
    "",
    ...journeySection(report, t),
    "",
    ...requirementSection(report, t),
    "",
    ...findingSection(report, t),
    "",
  ].join("\n");
}
