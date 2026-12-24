// 実行の記録とレポートを読み、収集一覧と同じ版・設定どおりの環境と分割であることを確かめる
// （PJR-6FRM の段 4）。食い違いや不足は、一部だけの結果を作らずに検査不能とする。

import { createHash } from "node:crypto";
import { readFileSync, statSync } from "node:fs";
import path from "node:path";
import { isRecord } from "../../shared/catalog-render.js";
import type { TestDocsTranslator } from "../messages/index.js";
import { matchesTestPath } from "../paths.js";
import { cbtFail, CbtInputError } from "./errors.js";
import { walkFiles } from "./match-context.js";
import { parseTestRunRecord, TEST_RUN_FORMAT } from "./run-record.js";
import { readRunReport, type RunReport } from "./run-report.js";
import { isStage, stageName } from "./stage.js";
import type { CbtReportConfig, CbtSuite, TestInventory, TestRunRecord } from "./types.js";

export interface CbtRun extends RunReport {
  record: TestRunRecord;
  // 基準のディレクトリからの相対パス。
  reportPath: string;
}

export interface CbtRunSet {
  // 収集一覧とすべての実行の記録に共通の commit。
  commit: string;
  // 記録のパスの順。
  runs: CbtRun[];
}

const FULL_COMMIT = /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/;

export function sha256Of(content: Buffer): string {
  return createHash("sha256").update(content).digest("hex");
}

// `runs` を、`walkFiles` と `matchesTestPath` に渡せる形（末尾の `/` なし、根は空文字）にする。
function runsDirectory(runs: string): string {
  const normalized = path.posix.normalize(runs).replace(/\/+$/, "");
  return normalized === "." ? "" : normalized;
}

function isInRuns(file: string, suite: CbtSuite): boolean {
  const directory = runsDirectory(suite.runs ?? "");
  return directory === "" || matchesTestPath(file, directory);
}

function listRunFiles(root: string, config: CbtReportConfig, suites: readonly CbtSuite[]) {
  const files = suites.flatMap((suite) => {
    const directory = runsDirectory(suite.runs ?? "");
    if (!statSync(path.resolve(root, directory), { throwIfNoEntry: false })?.isDirectory()) {
      cbtFail(`${config.configPath}: suite ${suite.name}`, `runs ${suite.runs} is not a directory`);
    }
    return walkFiles(root, directory).filter((file) => file.endsWith(".json"));
  });
  return [...new Set(files)].sort();
}

// 同じディレクトリに Playwright の JSON などを置けるように、記録でない JSON は読み飛ばす。
function readRecord(root: string, file: string): TestRunRecord | null {
  const text = readFileSync(path.resolve(root, file), "utf8");
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (error) {
    cbtFail(file, `invalid JSON: ${error instanceof Error ? error.message : String(error)}`);
  }
  return isRecord(parsed) && parsed.format === TEST_RUN_FORMAT
    ? parseTestRunRecord(text, file)
    : null;
}

// 記録の `suite` と `environment` を設定と突き合わせる。
function checkAgainstConfig(
  record: TestRunRecord,
  config: CbtReportConfig,
  t: TestDocsTranslator,
): void {
  const suite = config.suites.find((entry) => entry.name === record.suite);
  if (suite === undefined) {
    cbtFail(record.path, `suite ${record.suite} is not in suites of ${config.configPath}`);
  }
  if (!suite.inScope || suite.evidence === "external") {
    const setting = suite.inScope ? "evidence: external" : "in_scope: false";
    cbtFail(
      record.path,
      `suite ${suite.name} has ${setting} in ${config.configPath}, but it has a run record`,
    );
  }
  if (!isInRuns(record.path, suite)) {
    cbtFail(record.path, `is outside runs ${suite.runs} of suite ${suite.name}`);
  }
  if (!suite.environments.includes(record.environment)) {
    cbtFail(
      record.path,
      `environment ${record.environment} is not in environments of suite ${suite.name} in ${config.configPath}`,
    );
  }
  if (isStage(suite.stage, "stage.smoke") && record.deployedVersion === null) {
    cbtFail(record.path, `deployed_version is required for ${stageName(suite.stage, t)}`);
  }
}

// すべての収集一覧と記録が、commit 済みの同じ版であることを確かめ、その commit を返す。
function checkVersions(
  inventories: readonly TestInventory[],
  records: readonly TestRunRecord[],
  expectedCommit: string | null,
): string {
  if (expectedCommit !== null && !FULL_COMMIT.test(expectedCommit)) {
    cbtFail("--commit", `must be a full commit ID (got ${expectedCommit})`);
  }
  const base =
    expectedCommit === null
      ? { commit: inventories[0].commit, name: inventories[0].path }
      : { commit: expectedCommit, name: "--commit" };
  for (const { path: file, commit, dirty } of [...inventories, ...records]) {
    if (dirty) cbtFail(file, "dirty is true; run the tests on committed code");
    if (commit !== base.commit) {
      cbtFail(file, `commit ${commit} differs from ${base.commit} of ${base.name}`);
    }
  }
  return base.commit;
}

// 設定の環境ごとに記録があり、分割がやり直しの回ごとにそろっていることを確かめる。
function checkComplete(
  config: CbtReportConfig,
  suites: readonly CbtSuite[],
  records: readonly TestRunRecord[],
): void {
  for (const suite of suites) {
    for (const environment of suite.environments) {
      const found = records.filter(
        (record) => record.suite === suite.name && record.environment === environment,
      );
      if (found.length === 0) {
        cbtFail(
          `${config.configPath}: suite ${suite.name}`,
          `environment ${environment} has no run record in ${suite.runs}`,
        );
      }
      checkShards(found);
    }
  }
}

function checkShards(records: readonly TestRunRecord[]): void {
  const groups = new Map<string, { first: TestRunRecord; total: number; indexes: Set<number> }>();
  for (const record of records) {
    if (record.shard === null) continue;
    const { index, total } = record.shard;
    const key = JSON.stringify([record.runId, record.attempt, total]);
    const group = groups.get(key) ?? { first: record, total, indexes: new Set<number>() };
    group.indexes.add(index);
    groups.set(key, group);
  }
  for (const { first, total, indexes } of groups.values()) {
    if (indexes.size === total) continue;
    let missing = 1;
    while (indexes.has(missing)) missing += 1;
    cbtFail(
      first.path,
      `run ${first.runId} attempt ${first.attempt} of suite ${first.suite} (${first.environment}) has ${indexes.size} of ${total} shards; ${missing}/${total} has no run record`,
    );
  }
}

function readReport(root: string, record: TestRunRecord): CbtRun {
  const { format, pathPrefix, sha256 } = record.report;
  const reportPath = path.posix.join(path.posix.dirname(record.path), record.report.path);
  let content: Buffer;
  try {
    content = readFileSync(path.resolve(root, reportPath));
  } catch (error) {
    throw new CbtInputError(`${record.path}: cannot read the report ${reportPath}`, {
      cause: error,
    });
  }
  const actual = sha256Of(content);
  if (actual !== sha256) {
    cbtFail(record.path, `sha256 differs from ${reportPath} (recorded ${sha256}, got ${actual})`);
  }
  const source = { path: reportPath, format, pathPrefix };
  return { record, reportPath, ...readRunReport(content.toString("utf8"), source) };
}

// 設定の `suites` の実行の記録とレポートを読む。`expectedCommit` は `--commit` の値。
export function loadCbtRuns(
  root: string,
  config: CbtReportConfig,
  inventories: readonly TestInventory[],
  expectedCommit: string | null,
  t: TestDocsTranslator,
): CbtRunSet {
  const suites = config.suites.filter((suite) => suite.inScope && suite.evidence === "tests");
  const records = listRunFiles(root, config, suites).flatMap(
    (file) => readRecord(root, file) ?? [],
  );
  for (const record of records) checkAgainstConfig(record, config, t);
  const commit = checkVersions(inventories, records, expectedCommit);
  checkComplete(config, suites, records);
  return { commit, runs: records.map((record) => readReport(root, record)) };
}
