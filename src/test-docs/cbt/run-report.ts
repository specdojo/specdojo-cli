import { isRecord } from "../../shared/catalog-render.js";
import {
  junitCountMismatches,
  readJunitCases,
  readPlaywrightSpecs,
  reportFilePath,
} from "../reports.js";
import type { ReportSource, TestResult } from "../types.js";
import { asInputError, cbtFail } from "./errors.js";

// レポートの中の位置。JUnit は testcase の順番（1 から）、Playwright は spec の ID。
export interface ReportPosition {
  testcase: number | null;
  spec: string | null;
}

// 実行レポートのテスト 1 件。project・分割・やり直しの回をまとめる前の結果。
export interface ReportedTest {
  file: string;
  // Playwright の describe からテスト名までの並び。JUnit は分けられないため null。
  titlePath: string[] | null;
  // レポートの名前のまま（JUnit は describe とテスト名をつないだ文字列）。
  name: string;
  // Playwright の project。JUnit には残らないため null。
  project: string | null;
  // JUnit の testsuite の名前。同じテストを複数の project で流したときの見分けに使う。
  suiteName: string | null;
  line: number | null;
  tags: string[];
  result: TestResult;
  position: ReportPosition;
}

export interface RunReport {
  tests: ReportedTest[];
  // テストの外で起きた誤りの数（Playwright の globalTeardown、vitest の捕まえられなかった誤りなど）。
  // 文面は持たない。
  errorCount: number;
  // その誤りのうち、レポートから起きたファイルが分かるもの。
  errorFiles: string[];
}

// vitest の JUnit レポーターは、テストの外の誤りを、この名前の testsuite に文面をテスト名として書く。
const VITEST_UNHANDLED_SUITE = "vitest unhandled errors";

// 絶対パスは収集一覧と結べず、診断を通して出力にも残るため止める。
function testFile(source: ReportSource, file: string): string {
  if (/^(?:\/|[A-Za-z]:)/.test(file)) {
    cbtFail(
      source.path,
      `test file ${file} is an absolute path; make the tool write relative paths`,
    );
  }
  return reportFilePath(source.pathPrefix, file);
}

function readJunit(text: string, source: ReportSource): RunReport {
  // パスを確かめてから接頭辞を足す。
  const cases = readJunitCases(text, { ...source, pathPrefix: "" });
  const mismatches = junitCountMismatches(text, source);
  if (mismatches.length > 0) {
    cbtFail(
      mismatches.join("; "),
      "the report is incomplete or was written by a tool that counts differently",
    );
  }
  const errors = cases.filter((entry) => entry.suiteName === VITEST_UNHANDLED_SUITE);
  return {
    tests: cases
      .filter((entry) => entry.suiteName !== VITEST_UNHANDLED_SUITE)
      .map(({ record, name, suiteName }) => ({
        file: testFile(source, record.file),
        titlePath: null,
        name,
        project: null,
        suiteName,
        line: record.line,
        tags: record.tags,
        result: record.result,
        position: { testcase: record.order + 1, spec: null },
      })),
    errorCount: errors.length,
    // `addFileAttribute` のないレポートでは、ファイルの代わりに testsuite と同じ名前が入る。
    errorFiles: errors
      .filter(({ record }) => record.file !== VITEST_UNHANDLED_SUITE)
      .map(({ record }) => testFile(source, record.file)),
  };
}

function readPlaywright(text: string, source: ReportSource): RunReport {
  const specs = readPlaywrightSpecs(text, { ...source, pathPrefix: "" });
  const tests = specs.flatMap(({ record, specId, projects }) =>
    projects.map((test) => {
      const name = record.titlePath.join(" > ");
      if (!test.knownStatus) {
        cbtFail(source.path, `${name}: unknown Playwright status ${test.status ?? "(none)"}`);
      }
      return {
        file: testFile(source, record.file),
        titlePath: record.titlePath,
        name,
        project: test.project || null,
        suiteName: null,
        line: record.line,
        tags: test.tags,
        result: test.result,
        position: { testcase: null, spec: specId },
      };
    }),
  );
  const report: unknown = JSON.parse(text);
  const errors = isRecord(report) && Array.isArray(report.errors) ? report.errors : [];
  return { tests, errorCount: errors.length, errorFiles: [] };
}

// 実行レポートを読む。件数の食い違う JUnit XML と、Playwright の知らない `status` は検査不能とする。
export function readRunReport(text: string, source: ReportSource): RunReport {
  return asInputError(() =>
    source.format === "playwright" ? readPlaywright(text, source) : readJunit(text, source),
  );
}
