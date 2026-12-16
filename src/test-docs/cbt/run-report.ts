import { junitCountMismatches, readJunitCases, readPlaywrightSpecs } from "../reports.js";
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

function readJunit(text: string, source: ReportSource): ReportedTest[] {
  const cases = readJunitCases(text, source);
  const mismatches = junitCountMismatches(text, source);
  if (mismatches.length > 0) {
    cbtFail(
      mismatches.join("; "),
      "the report is incomplete or was written by a tool that counts differently",
    );
  }
  return cases.map(({ record, name, suiteName }) => ({
    file: record.file,
    titlePath: null,
    name,
    project: null,
    suiteName,
    line: record.line,
    tags: record.tags,
    result: record.result,
    position: { testcase: record.order + 1, spec: null },
  }));
}

function readPlaywright(text: string, source: ReportSource): ReportedTest[] {
  return readPlaywrightSpecs(text, source).flatMap(({ record, specId, projects }) =>
    projects.map((test) => {
      const name = record.titlePath.join(" > ");
      if (!test.knownStatus) {
        cbtFail(source.path, `${name}: unknown Playwright status ${test.status ?? "(none)"}`);
      }
      return {
        file: record.file,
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
}

// 実行レポートを読む。件数の食い違う JUnit XML と、Playwright の知らない `status` は検査不能とする。
export function readRunReport(text: string, source: ReportSource): ReportedTest[] {
  return asInputError(() =>
    source.format === "playwright" ? readPlaywright(text, source) : readJunit(text, source),
  );
}
