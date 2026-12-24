import { describe, expect, it } from "vitest";
import {
  junitCountMismatches,
  parsePlaywrightReport,
  readPlaywrightSpecs,
} from "../../../src/test-docs/reports.js";
import type { ReportSource } from "../../../src/test-docs/types.js";

const playwright: ReportSource = { path: "pw.json", format: "playwright", pathPrefix: "" };
const junit: ReportSource = { path: "unit.xml", format: "junit", pathPrefix: "" };

describe("readPlaywrightSpecs", () => {
  it("keeps the result of each project and marks a status it does not know", () => {
    const text = JSON.stringify({
      suites: [
        {
          file: "a.spec.ts",
          specs: [
            {
              id: "spec-1",
              title: "t",
              tests: [
                { projectName: "chromium", status: "expected", results: [{}] },
                { projectName: "webkit", status: "unexpected", results: [{}, {}] },
                { projectName: "firefox", status: "interrupted", results: [{}] },
              ],
            },
          ],
        },
      ],
    });
    const [entry] = readPlaywrightSpecs(text, playwright);

    expect(entry.specId).toBe("spec-1");
    expect(
      entry.projects.map((item) => [item.project, item.result, item.attempts, item.knownStatus]),
    ).toEqual([
      ["chromium", "passed", 1, true],
      ["webkit", "failed", 2, true],
      ["firefox", "passed", 1, false],
    ]);
    expect(() => parsePlaywrightReport(text, playwright)).toThrow(/interrupted/);
    expect(entry.record.result).toBe("failed");
  });
});

describe("junitCountMismatches", () => {
  it("names the elements whose tests attribute differs from the number of testcase elements", () => {
    const report = (tests: number): string =>
      `<testsuites tests="1"><testsuite name="a" tests="${tests}"><testcase name="t"/></testsuite></testsuites>`;

    expect(junitCountMismatches(report(1), junit)).toEqual([]);
    expect(junitCountMismatches(report(2), junit)).toEqual([
      'unit.xml: testsuite a declares tests="2" but has 1 testcase elements',
    ]);
  });
});
