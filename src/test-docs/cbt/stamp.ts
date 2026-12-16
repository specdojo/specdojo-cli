import { mkdir, readFile, writeFile } from "node:fs/promises";
import { existsSync, realpathSync } from "node:fs";
import path from "node:path";
import { isRecord } from "../../shared/catalog-render.js";
import { gitResult } from "../../shared/git.js";
import { cbtFail, CbtInputError } from "./errors.js";
import { readRepositoryState, type RepositoryState } from "./repository-state.js";
import { formatTestRunRecord, parseTestRunRecord } from "./run-record.js";
import { readRunReport } from "./run-report.js";
import { sha256Of } from "./runs.js";
import type { RunReportFormat, TestRunRecord } from "./types.js";

export const RUN_REPORT_FORMATS = ["junit", "playwright"] as const;

export interface StampOptions {
  cwd: string;
  suite: string;
  environment: string;
  report: string;
  format: RunReportFormat;
  output: string;
  runId: string;
  attempt: string;
  shard: string | null;
  // 省くと Playwright はレポートの開始日時。JUnit XML には残らないため必須。
  startedAt: string | null;
  // 導通テストで配置した版と、それが指す commit。
  deployedVersion: string | null;
  commit: string | null;
  // 省くと JUnit は cwd、Playwright はレポートの rootDir の、リポジトリの根からの位置。
  pathPrefix: string | null;
}

export interface StampOutcome {
  record: TestRunRecord;
  uncommitted: string[];
}

function parseShardOption(value: string): TestRunRecord["shard"] {
  const match = /^([1-9]\d*)\/([1-9]\d*)$/.exec(value);
  if (match === null) cbtFail("--shard", `must be index/total, for example 2/4 (got ${value})`);
  return { index: Number(match[1]), total: Number(match[2]) };
}

// 根からの相対の場所を、レポートのパスの前に足す形（末尾が `/`、根は空文字）で返す。
function prefixOf(root: string, directory: string): string {
  const real = existsSync(directory) ? realpathSync(directory) : directory;
  const relative = path.relative(root, real).split(path.sep).join("/");
  if (relative.split("/")[0] === ".." || path.isAbsolute(relative)) {
    cbtFail("--path-prefix", `is required, because ${directory} is outside the repository`);
  }
  return relative === "" ? "" : `${relative}/`;
}

// Playwright の JSON から、記録に要る値を読む。形の誤りは readRunReport が先に示す。
function playwrightFacts(text: string): { rootDir: string | null; startTime: string | null } {
  const report = JSON.parse(text) as Record<string, unknown>;
  const textOf = (parent: unknown, key: string): string | null => {
    const value = isRecord(parent) ? parent[key] : undefined;
    return typeof value === "string" ? value : null;
  };
  return {
    rootDir: textOf(report.config, "rootDir"),
    startTime: textOf(report.stats, "startTime"),
  };
}

// 配置した版が、今のテストのコードと同じ commit を指すことを確かめる。
function checkCommit(options: StampOptions, { root, commit }: RepositoryState): void {
  const { deployedVersion, commit: expected } = options;
  if (expected !== null && expected !== commit) {
    cbtFail("--commit", `${expected} differs from the checked out commit ${commit}`);
  }
  if (deployedVersion === null) return;
  const result = gitResult(root, [
    "rev-parse",
    "--verify",
    "--quiet",
    `refs/tags/${deployedVersion}^{commit}`,
  ]);
  if (result.status !== 0) {
    if (expected !== null) return;
    cbtFail(
      "--deployed-version",
      `${deployedVersion} is not a tag in this repository; pass the commit it points to with --commit`,
    );
  }
  const tagged = String(result.stdout).trim();
  if (tagged !== commit) {
    cbtFail(
      "--deployed-version",
      `${deployedVersion} points to ${tagged}, but the tests are checked out at ${commit}`,
    );
  }
}

// 実行の記録を書く。テストの直後に、レポートごとに 1 つ作る。
export async function stampTestRun(options: StampOptions): Promise<StampOutcome> {
  const { cwd, report, format, output } = options;
  if (!/^[1-9]\d*$/.test(options.attempt)) {
    cbtFail("--attempt", `must be an integer of 1 or more (got ${options.attempt})`);
  }
  const shard = options.shard === null ? null : parseShardOption(options.shard);
  const repository = readRepositoryState(cwd);
  checkCommit(options, repository);

  let content: Buffer;
  try {
    content = await readFile(path.resolve(cwd, report));
  } catch (error) {
    throw new CbtInputError(`${report}: cannot read the report`, { cause: error });
  }
  const text = content.toString("utf8");
  // 壊れたレポートは、記録を作る前に止める。
  readRunReport(text, { path: report, format, pathPrefix: "" });
  const facts = format === "playwright" ? playwrightFacts(text) : { rootDir: cwd, startTime: null };
  const startedAt =
    options.startedAt ??
    facts.startTime ??
    cbtFail("--started-at", `is required, because ${report} does not have the start time`);
  const pathPrefix =
    options.pathPrefix ??
    (facts.rootDir === null
      ? cbtFail("--path-prefix", `is required, because ${report} has no config.rootDir`)
      : prefixOf(repository.root, facts.rootDir));

  const target = path.resolve(cwd, output);
  const recordText = formatTestRunRecord({
    suite: options.suite,
    environment: options.environment,
    commit: repository.commit,
    dirty: repository.uncommitted.length > 0,
    deployedVersion: options.deployedVersion,
    runId: options.runId,
    attempt: Number(options.attempt),
    shard,
    startedAt,
    report: {
      path: path
        .relative(path.dirname(target), path.resolve(cwd, report))
        .split(path.sep)
        .join("/"),
      format,
      pathPrefix,
      sha256: sha256Of(content),
    },
  });
  // 読み手と同じ schema の検査を通ったものだけを書く。
  const record = parseTestRunRecord(recordText, output);
  try {
    await mkdir(path.dirname(target), { recursive: true });
    // 前の回の記録（失敗を含みうる）を、後の回の記録で消さない。
    await writeFile(target, recordText, { encoding: "utf8", flag: "wx" });
  } catch (error) {
    const exists = (error as NodeJS.ErrnoException).code === "EEXIST";
    throw new CbtInputError(
      `${output}: ${exists ? "already exists; write each attempt and shard to its own file" : "cannot write the run record"}`,
      { cause: error },
    );
  }
  return { record, uncommitted: repository.uncommitted };
}
