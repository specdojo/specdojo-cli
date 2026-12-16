// 実行レポートの結果を収集一覧のテストと結び、契約と道筋の行に環境・回・分割ごとの結果を足す
// （PJR-6FRM の段 4）。失敗は、後の成功で消さない。

import { stripVTControlCharacters } from "node:util";
import type { TestResult } from "../types.js";
import { cbtFail } from "./errors.js";
import {
  compareFindings,
  testAt,
  testLabel,
  type CbtMatchResult,
  type ContractMatch,
  type JourneyMatch,
} from "./match.js";
import { shardLabel } from "./run-record.js";
import type { ReportedTest, ReportPosition } from "./run-report.js";
import type { CbtRun } from "./runs.js";
import type { CbtFinding, CbtReportConfig, InventoryTest, TestInventory } from "./types.js";

// 悪い順。同じ回に結果が重なったときは、いちばん悪いものをその回の結果とする。
// `flaky` は再実行で通ったもの、`retry-unknown` は再実行の有無が分からない合格。
export const CBT_TEST_RESULTS = [
  "failed",
  "flaky",
  "retry-unknown",
  "not_run",
  "skipped",
  "passed",
] as const;

export type CbtTestResult = (typeof CBT_TEST_RESULTS)[number];
export type ResultCounts = Record<CbtTestResult, number>;

// レポートの 1 件の結果と、その場所。
export interface ResultSource {
  report: string;
  shard: string | null;
  position: ReportPosition;
  result: CbtTestResult;
}

// CI の run とやり直しの回ごとの結果。分割は同じ回の中で合わせる。
export interface RoundResult {
  runId: string;
  attempt: number;
  result: CbtTestResult;
  // 結果がなければ空。
  sources: ResultSource[];
}

export interface EnvironmentResult {
  environment: string;
  result: CbtTestResult;
  // 古い順。
  rounds: RoundResult[];
}

export interface TestOutcome {
  test: InventoryTest;
  // 設定の `environments` の順。
  environments: EnvironmentResult[];
}

export interface RowResults {
  // 行のテストの順。結果を示さない行（対象外・別の検査・人が行うテストの記録など）は空。
  outcomes: TestOutcome[];
  // 環境ごとのテストの件数。
  environments: Array<{ environment: string; counts: ResultCounts }>;
  // 行のテストのファイルのうち、テストに結べない失敗（ファイルや beforeAll・afterAll の失敗など）が
  // 同じ suite の実行にあるもの。
  unboundFailureFiles: string[];
  // テストが 1 件以上あり、対象の環境ですべて `passed` で、`unboundFailureFiles` が空。
  // 正本が未確定の行は常に false。
  allPassed: boolean;
}

export type ContractResult = ContractMatch & RowResults;
export type JourneyResult = JourneyMatch & RowResults;

export interface CbtResults {
  contracts: ContractResult[];
  journeys: JourneyResult[];
  // 契約と道筋の行の、テストと環境の組ごとの件数。
  counts: ResultCounts;
}

// 1 つの回で、あるテストに当たった結果。
interface RoundEntry {
  sources: ResultSource[];
  // 名前で見分けられない収集一覧のテストの数（同じ名前のテストがなければ 1）。
  expected: number;
}

export interface BoundRound {
  suite: string;
  environment: string;
  runId: string;
  attempt: number;
  startedAt: number;
  tests: Map<InventoryTest, RoundEntry>;
}

export interface BoundRuns {
  // レポートの tag を合わせた収集一覧。照合にはこれを使う。
  inventories: TestInventory[];
  // 環境ごとに古い順。
  rounds: BoundRound[];
  // suite の名前ごとの、テストに結べない失敗のあるファイル。
  failedFiles: Map<string, Set<string>>;
  findings: CbtFinding[];
}

function emptyCounts(): ResultCounts {
  return Object.fromEntries(CBT_TEST_RESULTS.map((result) => [result, 0])) as ResultCounts;
}

function worst(results: readonly CbtTestResult[]): CbtTestResult {
  return CBT_TEST_RESULTS.find((result) => results.includes(result)) ?? "not_run";
}

function keyOf(...parts: readonly (string | null)[]): string {
  return JSON.stringify(parts);
}

// XML に書けない文字は、レポートを書く道具が除く。比べる両側から除く。
function junitName(name: string): string {
  return stripVTControlCharacters(name).replace(/(?![\t\n\r])\p{Cc}/gu, "");
}

// 実行レポートのテストに当たる、収集一覧のテストを引く。
class InventoryIndex {
  private readonly byTitle = new Map<string, InventoryTest[]>();
  private readonly byName = new Map<string, InventoryTest[]>();

  constructor(inventories: readonly TestInventory[]) {
    for (const { tool, tests } of inventories) {
      // JUnit の名前は分けず、収集一覧の並びをつないだ文字列と比べる。名前に区切りを含むことがあるため。
      const separator = tool.name === "playwright" ? " › " : " > ";
      for (const test of tests) {
        this.add(this.byTitle, keyOf(test.file, test.project, ...test.titlePath), test);
        this.add(this.byName, keyOf(test.file, junitName(test.titlePath.join(separator))), test);
      }
    }
  }

  private add(index: Map<string, InventoryTest[]>, key: string, test: InventoryTest): void {
    index.set(key, [...(index.get(key) ?? []), test]);
  }

  // 同じ名前のテストが収集一覧に複数あれば（`duplicate-test`）、そのすべてを返す。
  find(reported: ReportedTest, reportPath: string): InventoryTest[] {
    if (reported.titlePath !== null) {
      return this.byTitle.get(keyOf(reported.file, reported.project, ...reported.titlePath)) ?? [];
    }
    const named = this.byName.get(keyOf(reported.file, junitName(reported.name))) ?? [];
    const projects = new Set(named.map((test) => test.project ?? ""));
    if (projects.size <= 1) return named;
    const selected = named.filter((test) => (test.project ?? "") === reported.suiteName);
    if (selected.length === 0) {
      cbtFail(
        reportPath,
        `${reported.file} > ${reported.name} is in the projects ${[...projects].join(", ")}, and JUnit XML does not tell which one ran; set suiteNameTemplate: "{displayName}" of the vitest junit reporter`,
      );
    }
    return selected;
  }
}

function resultOf(
  result: TestResult,
  test: InventoryTest,
  format: CbtRun["record"]["report"]["format"],
): CbtTestResult {
  if (result === "not-run") return "not_run";
  // JUnit XML では、再実行で通ったテストが通常の合格と同じに見える。
  return result === "passed" && format === "junit" && test.retry > 0 ? "retry-unknown" : result;
}

// 古い順に並べる。同じ run の中は回の順、run の間は最初に始まった順とする。
function sortRounds(rounds: BoundRound[]): BoundRound[] {
  const started = new Map<string, number>();
  for (const { runId, startedAt } of rounds) {
    started.set(runId, Math.min(started.get(runId) ?? startedAt, startedAt));
  }
  return rounds.sort(
    (left, right) =>
      started.get(left.runId)! - started.get(right.runId)! ||
      (left.runId < right.runId ? -1 : left.runId > right.runId ? 1 : 0) ||
      left.attempt - right.attempt,
  );
}

function roundLabel(round: BoundRound): string {
  return `run ${round.runId} attempt ${round.attempt} of suite ${round.suite} (${round.environment})`;
}

function duplicateResults(round: BoundRound): CbtFinding[] {
  const findings: CbtFinding[] = [];
  const reported = new Set<ResultSource>();
  for (const [test, { sources, expected }] of round.tests) {
    // 同じ名前のテストは同じ結果の組を持つため、1 回だけ示す。
    if (sources.length <= expected || reported.has(sources[0])) continue;
    reported.add(sources[0]);
    const reports = [...new Set(sources.map((source) => source.report))].join(", ");
    findings.push({
      kind: "duplicate-result",
      message: `${testLabel(test)} has ${sources.length} results in ${roundLabel(round)}: ${reports}`,
      at: testAt(test),
    });
  }
  return findings;
}

// 1 から始まる回のうち、後の回の記録があるのに記録のない回（`1`、`3-5` など）。
function attemptGaps(attempts: readonly number[]): string[] {
  const gaps: string[] = [];
  let expected = 1;
  for (const attempt of [...new Set(attempts)].sort((left, right) => left - right)) {
    if (attempt === expected + 1) gaps.push(String(expected));
    else if (attempt > expected) gaps.push(`${expected}-${attempt - 1}`);
    expected = attempt + 1;
  }
  return gaps;
}

// 前の回の失敗を見落とさないよう、同じ CI の run の記録が 1 回目からそろっているかを確かめる。
function missingAttempts(runs: readonly CbtRun[]): CbtFinding[] {
  const groups = new Map<string, CbtRun["record"][]>();
  for (const { record } of runs) {
    const key = keyOf(record.suite, record.environment, record.runId);
    groups.set(key, [...(groups.get(key) ?? []), record]);
  }
  return [...groups.values()].flatMap((records): CbtFinding[] => {
    const gaps = attemptGaps(records.map((record) => record.attempt));
    if (gaps.length === 0) return [];
    const last = records.reduce((left, right) => (right.attempt > left.attempt ? right : left));
    return [
      {
        kind: "missing-attempt",
        message: `run ${last.runId} of suite ${last.suite} (${last.environment}) has a record of attempt ${last.attempt}, but none of attempt ${gaps.join(", ")}; keep the record and report of every attempt`,
        at: { path: last.path, line: null },
      },
    ];
  });
}

// レポートの誤りの文面は入れない（値や失敗の内容を含みうる）。
function runErrors(runs: readonly CbtRun[]): CbtFinding[] {
  return runs
    .filter((run) => run.errorCount > 0)
    .map(({ reportPath, errorCount }): CbtFinding => ({
      kind: "run-error",
      message: `the report has ${errorCount} error${errorCount === 1 ? "" : "s"} outside the tests (such as global setup or teardown, or an unhandled error); read the report`,
      at: { path: reportPath, line: null },
    }));
}

// 実行レポートのテストを、収集一覧のテストと結ぶ。
export function bindRuns(source: readonly TestInventory[], runs: readonly CbtRun[]): BoundRuns {
  const inventories = source.map((inventory) => ({
    ...inventory,
    tests: inventory.tests.map((test) => ({ ...test, tags: [...test.tags] })),
  }));
  const index = new InventoryIndex(inventories);
  const rounds = new Map<string, BoundRound>();
  const uncollected = new Map<string, { test: ReportedTest; reports: Set<string> }>();
  const failedFiles = new Map<string, Set<string>>();
  for (const { record, reportPath, tests, errorFiles } of runs) {
    const { suite, environment, runId, attempt } = record;
    const failed = failedFiles.get(suite) ?? new Set<string>();
    failedFiles.set(suite, failed);
    errorFiles.forEach((file) => failed.add(file));
    const startedAt = Date.parse(record.startedAt);
    const key = keyOf(suite, environment, runId, String(attempt));
    let round = rounds.get(key);
    if (round === undefined) {
      round = { suite, environment, runId, attempt, startedAt, tests: new Map() };
      rounds.set(key, round);
    }
    round.startedAt = Math.min(round.startedAt, startedAt);
    for (const reported of tests) {
      const found = index.find(reported, reportPath);
      if (found.length === 0) {
        const testKey = keyOf(reported.file, reported.project, reported.name);
        const entry = uncollected.get(testKey) ?? { test: reported, reports: new Set<string>() };
        entry.reports.add(`${reportPath} (${reported.result})`);
        uncollected.set(testKey, entry);
        if (reported.result === "failed" || reported.result === "flaky") failed.add(reported.file);
        continue;
      }
      // 名前で見分けられないテストは、どれも同じ結果の組を持たせる（推測で 1 つずつ割り当てない）。
      const shared: ResultSource = {
        report: reportPath,
        shard: shardLabel(record.shard),
        position: reported.position,
        result: worst(found.map((test) => resultOf(reported.result, test, record.report.format))),
      };
      for (const test of found) {
        test.tags.push(...reported.tags.filter((tag) => !test.tags.includes(tag)));
        if (reported.result === "not-run") continue;
        const entry = round.tests.get(test) ?? { sources: [], expected: found.length };
        entry.sources.push(shared);
        round.tests.set(test, entry);
      }
    }
  }
  const groups = new Map<string, BoundRound[]>();
  for (const round of rounds.values()) {
    const key = keyOf(round.suite, round.environment);
    groups.set(key, [...(groups.get(key) ?? []), round]);
  }
  const ordered = [...groups.values()].flatMap(sortRounds);
  return {
    inventories,
    rounds: ordered,
    failedFiles,
    findings: [
      ...missingAttempts(runs),
      ...runErrors(runs),
      ...ordered.flatMap(duplicateResults),
      ...[...uncollected.values()].map(({ test, reports }): CbtFinding => ({
        kind: "uncollected-test",
        message: `${testLabel({ titlePath: [test.name], project: test.project })} is not in the inventories, but is in ${[...reports].join(", ")}`,
        at: { path: test.file, line: test.line },
      })),
    ].sort(compareFindings),
  };
}

function roundResult(round: BoundRound, test: InventoryTest): RoundResult {
  const entry = round.tests.get(test) ?? { sources: [], expected: 1 };
  const results = entry.sources.map((source) => source.result);
  // 同じ名前のテストの一部にだけ結果があるときは、どれが流れなかったか分からない。
  if (results.length < entry.expected) results.push("not_run");
  return {
    runId: round.runId,
    attempt: round.attempt,
    result: worst(results),
    sources: entry.sources,
  };
}

// 回ごとの結果（古い順）から、環境の結果を決める。流さなかった回は、ほかの回の結果を変えない。
export function combineRounds(results: readonly CbtTestResult[]): CbtTestResult {
  const executed = results.filter((result) => result !== "not_run");
  const last = executed.at(-1);
  if (last === undefined) return "not_run";
  if (last === "failed") return "failed";
  if (last === "skipped") return worst(executed);
  // 最後の回で通った。前の回の失敗は `flaky` として残す。
  return executed.includes("failed")
    ? "flaky"
    : worst(executed.filter((result) => result !== "skipped"));
}

// 照合の結果に、環境・回・分割ごとの結果を足す。
export function attachResults(
  match: CbtMatchResult,
  config: CbtReportConfig,
  { rounds, failedFiles }: Pick<BoundRuns, "rounds" | "failedFiles">,
): CbtResults {
  const counts = emptyCounts();
  const resultsOf = (row: ContractMatch | JourneyMatch): RowResults => {
    const suite = config.suites.find((entry) => entry.name === row.suite);
    if (suite === undefined || !row.counted) {
      return { outcomes: [], environments: [], unboundFailureFiles: [], allPassed: false };
    }
    const outcomes = row.tests.map((test): TestOutcome => ({
      test,
      environments: suite.environments.map((environment) => {
        const results = rounds
          .filter((round) => round.suite === suite.name && round.environment === environment)
          .map((round) => roundResult(round, test));
        return {
          environment,
          result: combineRounds(results.map((round) => round.result)),
          rounds: results,
        };
      }),
    }));
    const environments = suite.environments.map((environment, index) => {
      const environmentCounts = emptyCounts();
      for (const outcome of outcomes) {
        const { result } = outcome.environments[index];
        environmentCounts[result] += 1;
        counts[result] += 1;
      }
      return { environment, counts: environmentCounts };
    });
    const unboundFailureFiles = [...new Set(row.tests.map((test) => test.file))].filter(
      (file) => failedFiles.get(suite.name)?.has(file) === true,
    );
    return {
      outcomes,
      environments,
      unboundFailureFiles,
      allPassed:
        row.state === "decided" &&
        outcomes.length > 0 &&
        unboundFailureFiles.length === 0 &&
        environments.every((entry) => entry.counts.passed === outcomes.length),
    };
  };
  return {
    contracts: match.contracts.map((row) => ({ ...row, ...resultsOf(row) })),
    journeys: match.journeys.map((row) => ({ ...row, ...resultsOf(row) })),
    counts,
  };
}
