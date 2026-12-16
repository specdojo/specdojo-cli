import { cbtFail } from "./errors.js";
import { parseJsonInput } from "./json-input.js";
import type { RunReportFormat, TestRunRecord } from "./types.js";

export const TEST_RUN_SCHEMA = "test-run.schema.yaml";

interface RunJson {
  suite: string;
  environment: string;
  commit: string;
  dirty: boolean;
  deployed_version?: string | null;
  run_id: string;
  attempt: number;
  shard?: string | null;
  started_at: string;
  report: { path: string; format: RunReportFormat; path_prefix?: string; sha256: string };
}

function parseShard(value: string | null | undefined, path: string): TestRunRecord["shard"] {
  if (value === undefined || value === null) return null;
  const [index, total] = value.split("/").map(Number);
  if (index > total) cbtFail(path, `shard ${value} is out of range`);
  return { index, total };
}

export const TEST_RUN_FORMAT = "specdojo-test-run";

export function shardLabel(shard: TestRunRecord["shard"]): string | null {
  return shard === null ? null : `${shard.index}/${shard.total}`;
}

// 実行の記録を JSON にする（`parseTestRunRecord` の逆）。
export function formatTestRunRecord(record: Omit<TestRunRecord, "path">): string {
  const json: RunJson & { format: string; version: number } = {
    format: TEST_RUN_FORMAT,
    version: 1,
    suite: record.suite,
    environment: record.environment,
    commit: record.commit,
    dirty: record.dirty,
    deployed_version: record.deployedVersion,
    run_id: record.runId,
    attempt: record.attempt,
    shard: shardLabel(record.shard),
    started_at: record.startedAt,
    report: {
      path: record.report.path,
      format: record.report.format,
      path_prefix: record.report.pathPrefix,
      sha256: record.report.sha256,
    },
  };
  return `${JSON.stringify(json, null, 2)}\n`;
}

// 実行の記録（`specdojo-test-run` の版 1）を読む。設定・収集一覧・レポートとの突き合わせは runs.ts で行う。
export function parseTestRunRecord(text: string, path: string): TestRunRecord {
  const parsed = parseJsonInput(text, path, TEST_RUN_SCHEMA) as RunJson;
  if (Number.isNaN(Date.parse(parsed.started_at))) {
    cbtFail(path, `started_at is not a valid date-time (got ${parsed.started_at})`);
  }
  return {
    path,
    suite: parsed.suite,
    environment: parsed.environment,
    commit: parsed.commit,
    dirty: parsed.dirty,
    deployedVersion: parsed.deployed_version ?? null,
    runId: parsed.run_id,
    attempt: parsed.attempt,
    shard: parseShard(parsed.shard, path),
    startedAt: parsed.started_at,
    report: {
      path: parsed.report.path,
      format: parsed.report.format,
      pathPrefix: parsed.report.path_prefix ?? "",
      sha256: parsed.report.sha256,
    },
  };
}
