// CBT 向けの派生レポートの JSON（`specdojo-cbt-report` の版 1。値の正本は cbt-report.schema.yaml）を組み立てる
// （PJR-6FRM の段 5）。生成日時・絶対パス・失敗の文面は入れない。並びは、契約と道筋は文書の順、
// テストはファイル・行・名前の順、結果は環境・回の順とする。

import { testDocsTranslator, type TestDocsTranslator } from "../messages/index.js";
import type { CbtEvaluation } from "./evaluate.js";
import type { CbtRowBinding, CbtRowState } from "./match.js";
import type { CbtTestResult, ResultCounts, RowResults, TestOutcome } from "./results.js";
import { shardLabel } from "./run-record.js";
import {
  CBT_FINDING_KINDS,
  type CbtFindingKind,
  type ContractLayer,
  type ContractSide,
  type FindingLocation,
  type InventoryMode,
  type InventoryTest,
  type RunReportFormat,
} from "./types.js";

export const CBT_REPORT_FORMAT = "specdojo-cbt-report";

// 件数と要約を示す順。
export const REPORT_RESULTS = [
  "passed",
  "failed",
  "skipped",
  "flaky",
  "retry_unknown",
  "not_run",
] as const;

export type ReportResult = (typeof REPORT_RESULTS)[number];
export type ReportCounts = Record<ReportResult, number>;

export type ReportDocumentRole = "contracts" | "smoke" | "requirements";

export interface ReportDocument {
  role: ReportDocumentRole;
  path: string;
  id: string;
  sha256: string;
  // 文書のあるリポジトリの commit。commit していない変更があるか、Git で管理していなければ null。
  commit: string | null;
}

export interface ReportRun {
  path: string;
  suite: string;
  environment: string;
  run_id: string;
  attempt: number;
  shard: string | null;
  started_at: string;
  deployed_version: string | null;
  report: { path: string; format: RunReportFormat; sha256: string };
}

export interface ReportFinding {
  kind: CbtFindingKind;
  // `fail_on` の種別か。
  failing: boolean;
  message: string;
  at: FindingLocation;
}

export interface ReportTestRef {
  file: string;
  line: number | null;
  title_path: string[];
  project: string | null;
}

export interface ReportSource {
  report: string;
  shard: string | null;
  // JUnit は testcase の順番（1 から）、Playwright は spec の ID。
  testcase: number | null;
  spec: string | null;
  result: ReportResult;
}

export interface ReportRound {
  run_id: string;
  attempt: number;
  result: ReportResult;
  sources: ReportSource[];
}

export interface ReportTest extends ReportTestRef {
  mode: InventoryMode;
  tags: string[];
  // 結果を示さない行では空。
  environments: Array<{ environment: string; result: ReportResult; rounds: ReportRound[] }>;
}

interface ReportRow {
  at: FindingLocation;
  stage: string;
  placement: string;
  suite: string | null;
  state: CbtRowState;
  // テストの結果をこの行に示すか。
  counted: boolean;
  environments: Array<{ environment: string; counts: ReportCounts }>;
  // テストに結べない失敗のあるファイル。あれば `all_passed` は false。
  unbound_failure_files: string[];
  all_passed: boolean;
  tests: ReportTest[];
}

export interface ReportContract extends ReportRow {
  interface: string;
  contract: string;
  side: ContractSide;
  layer: ContractLayer;
  // `checked_items` は、要求文書にあることを確かめた項目。ほかの箇所は未検査。
  source: {
    document: string | null;
    location: string;
    undecided: boolean;
    checked_items: string[];
  };
  frequency: string | null;
  // 人が行うテストの記録。中の合否は読まない。記録で確かめる行でなければ null。
  record: { path: string; exists: boolean; result_read: false } | null;
}

export interface ReportJourney extends ReportRow {
  journey: string;
  describe: string | null;
}

export interface ReportRequirement {
  document: string;
  item: string;
  summary: string;
  contracts: Array<{ contract: string; at: FindingLocation }>;
  tests: ReportTestRef[];
}

export interface CbtReport {
  format: typeof CBT_REPORT_FORMAT;
  version: 1;
  inputs: {
    commit: string;
    config: { path: string; sha256: string };
    documents: ReportDocument[];
    inventories: Array<{
      path: string;
      sha256: string;
      tool: { name: string; version: string };
      tests: number;
    }>;
    runs: ReportRun[];
  };
  check: { status: "pass" | "fail"; fail_on: CbtFindingKind[]; findings: ReportFinding[] };
  results: ReportCounts;
  contracts: ReportContract[];
  journeys: ReportJourney[];
  requirements: ReportRequirement[];
}

function reportResult(result: CbtTestResult): ReportResult {
  return result === "retry-unknown" ? "retry_unknown" : result;
}

function reportCounts(counts: ResultCounts): ReportCounts {
  return {
    passed: counts.passed,
    failed: counts.failed,
    skipped: counts.skipped,
    flaky: counts.flaky,
    retry_unknown: counts["retry-unknown"],
    not_run: counts.not_run,
  };
}

function testRef(test: InventoryTest): ReportTestRef {
  return { file: test.file, line: test.line, title_path: test.titlePath, project: test.project };
}

function reportTest({ test, environments }: TestOutcome): ReportTest {
  return {
    ...testRef(test),
    mode: test.mode,
    tags: test.tags,
    environments: environments.map(({ environment, result, rounds }) => ({
      environment,
      result: reportResult(result),
      rounds: rounds.map((round) => ({
        run_id: round.runId,
        attempt: round.attempt,
        result: reportResult(round.result),
        sources: round.sources.map((source) => ({
          report: source.report,
          shard: source.shard,
          testcase: source.position.testcase,
          spec: source.position.spec,
          result: reportResult(source.result),
        })),
      })),
    })),
  };
}

type RowMatch = CbtRowBinding & RowResults & { tests: InventoryTest[] };

// 契約と道筋の行に共通の項目。結果を示さない行も、結んだテストは示す。
function rowResults(match: RowMatch): Omit<ReportRow, "at" | "stage" | "placement"> {
  return {
    suite: match.suite,
    state: match.state,
    counted: match.counted,
    environments: match.environments.map(({ environment, counts }) => ({
      environment,
      counts: reportCounts(counts),
    })),
    unbound_failure_files: match.unboundFailureFiles,
    all_passed: match.allPassed,
    tests: match.counted
      ? match.outcomes.map(reportTest)
      : match.tests.map((test) => reportTest({ test, environments: [] })),
  };
}

function reportDocuments(
  { inputs }: CbtEvaluation,
  documentCommit: (path: string) => string | null,
): ReportDocument[] {
  const { contracts, smoke, requirements } = inputs;
  const documents: Array<Pick<ReportDocument, "role" | "path" | "id">> = [
    { role: "contracts", path: contracts.path, id: contracts.documentId },
    ...(smoke === null ? [] : [{ role: "smoke" as const, path: smoke.path, id: smoke.documentId }]),
    ...requirements.map(({ path, fullId }) => ({
      role: "requirements" as const,
      path,
      id: fullId,
    })),
  ];
  return documents.map((document) => ({
    ...document,
    sha256: inputs.sha256.get(document.path)!,
    commit: documentCommit(document.path),
  }));
}

export function buildCbtReport(
  evaluation: CbtEvaluation,
  options: {
    failOn: readonly CbtFindingKind[];
    documentCommit: (path: string) => string | null;
    t?: TestDocsTranslator;
  },
): CbtReport {
  const { config, inputs } = evaluation;
  const t = options.t ?? testDocsTranslator();
  // 指定の順や重なりで出力が変わらないようにする。
  const failOn = CBT_FINDING_KINDS.filter((kind) => options.failOn.includes(kind));
  const findings = evaluation.findings.map(({ kind, message, at }) => ({
    kind,
    failing: failOn.includes(kind),
    message,
    at,
  }));
  return {
    format: CBT_REPORT_FORMAT,
    version: 1,
    inputs: {
      commit: evaluation.commit,
      config: { path: config.configPath, sha256: inputs.sha256.get(config.configPath)! },
      documents: reportDocuments(evaluation, options.documentCommit),
      inventories: evaluation.inventories.map(({ path, tool, tests }) => ({
        path,
        sha256: inputs.sha256.get(path)!,
        tool,
        tests: tests.length,
      })),
      runs: evaluation.runs.map(({ record, reportPath }) => ({
        path: record.path,
        suite: record.suite,
        environment: record.environment,
        run_id: record.runId,
        attempt: record.attempt,
        shard: shardLabel(record.shard),
        started_at: record.startedAt,
        deployed_version: record.deployedVersion,
        report: { path: reportPath, format: record.report.format, sha256: record.report.sha256 },
      })),
    },
    check: {
      status: findings.some((finding) => finding.failing) ? "fail" : "pass",
      fail_on: failOn,
      findings,
    },
    results: reportCounts(evaluation.counts),
    contracts: evaluation.contracts.map((match): ReportContract => {
      const { row } = match;
      return {
        interface: row.interface,
        contract: row.contractKey,
        at: row.at,
        side: row.side,
        layer: row.layer,
        source: { ...row.source, checked_items: match.checkedItems },
        stage: row.stage,
        frequency: row.frequency,
        placement: row.placement.path,
        record: match.record === null ? null : { ...match.record, result_read: false },
        ...rowResults(match),
      };
    }),
    journeys: evaluation.journeys.map((match): ReportJourney => {
      const { row } = match;
      // 段は道筋の表に書かない。契約の行と同じく、入力に書かれた名前（結んだ suites の段）を残す。
      const suite = config.suites.find((entry) => entry.name === match.suite);
      return {
        journey: row.journey,
        describe: row.describe,
        at: row.at,
        stage: suite?.stage ?? t("stage.smoke"),
        placement: row.placement.path,
        ...rowResults(match),
      };
    }),
    requirements: evaluation.requirements.map((match) => ({
      document: match.document,
      item: match.itemId,
      summary: match.summary,
      contracts: match.rows.map((row) => ({ contract: row.contractKey, at: row.at })),
      tests: match.tests.map(testRef),
    })),
  };
}
