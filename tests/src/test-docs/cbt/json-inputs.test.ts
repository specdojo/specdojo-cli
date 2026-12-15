import { describe, expect, it } from "vitest";
import { CbtInputError } from "../../../../src/test-docs/cbt/errors.js";
import { parseTestInventory } from "../../../../src/test-docs/cbt/inventory.js";
import { parseTestRunRecord } from "../../../../src/test-docs/cbt/run-record.js";

const commit = "a".repeat(40);

const test = {
  file: "tests/scenario/bac-01.test.ts",
  title_path: ["現金販売の確定と記録の照合", "控えが 1 件残る"],
  project: null,
  line: 12,
  mode: "run",
  retry: 0,
  tags: ["@req:bac-checkout:BAC-01", "@req:bac-checkout BAC-02"],
};
const inventory = {
  format: "specdojo-test-inventory",
  version: 1,
  tool: { name: "vitest", version: "5.1.2" },
  commit,
  dirty: false,
  tests: [test],
};
const run = {
  format: "specdojo-test-run",
  version: 1,
  suite: "scenario",
  environment: "ci",
  commit,
  dirty: false,
  run_id: "123",
  attempt: 1,
  shard: "2/4",
  started_at: "2026-12-15T10:00:00Z",
  report: { path: "reports/scenario/junit.xml", format: "junit", sha256: "b".repeat(64) },
};

const readInventory = (value: unknown) => parseTestInventory(JSON.stringify(value), "inv.json");
const readRun = (value: unknown) => parseTestRunRecord(JSON.stringify(value), "run.json");

describe("parseTestInventory", () => {
  it("reads the tests and keeps a malformed requirement tag as written", () => {
    const { title_path: titlePath, ...rest } = test;

    expect(readInventory(inventory)).toEqual({
      path: "inv.json",
      tool: inventory.tool,
      commit,
      dirty: false,
      tests: [{ ...rest, titlePath }],
    });
  });

  it.each([
    ["another format", { ...inventory, format: "vitest" }, /format must be equal to constant/],
    ["a short commit", { ...inventory, commit: "abc1234" }, /commit must match pattern/],
    [
      "an unknown mode",
      { ...inventory, tests: [test, { ...test, mode: "only" }] },
      /tests\[1\]\.mode must be equal to one of the allowed values/,
    ],
    [
      "an absolute file path",
      { ...inventory, tests: [{ ...test, file: "/repo/tests/a.test.ts" }] },
      /tests\[0\]\.file must match pattern/,
    ],
    [
      "an unknown key",
      { ...inventory, tests: [{ ...test, only: true }] },
      /tests\[0\] must NOT have additional properties \("only"\)/,
    ],
    [
      "an unknown retry",
      { ...inventory, tests: [{ ...test, retry: undefined }] },
      /tests\[0\] must have required property 'retry'/,
    ],
  ])("stops on %s", (_label, value, message) => {
    expect(() => readInventory(value)).toThrow(message);
    expect(() => readInventory(value)).toThrow(CbtInputError);
  });

  it("stops on text that is not JSON", () => {
    expect(() => parseTestInventory("<xml/>", "inv.json")).toThrow(/inv\.json: invalid JSON/);
  });
});

describe("parseTestRunRecord", () => {
  it("reads the suite, environment, version, CI run, and report", () => {
    expect(readRun({ ...run, deployed_version: "v1.2.0" })).toEqual({
      path: "run.json",
      suite: "scenario",
      environment: "ci",
      commit,
      dirty: false,
      deployedVersion: "v1.2.0",
      runId: "123",
      attempt: 1,
      shard: { index: 2, total: 4 },
      startedAt: "2026-12-15T10:00:00Z",
      report: {
        path: "reports/scenario/junit.xml",
        format: "junit",
        pathPrefix: "",
        sha256: "b".repeat(64),
      },
    });
    expect(readRun({ ...run, shard: undefined })).toMatchObject({
      shard: null,
      deployedVersion: null,
    });
  });

  it.each([
    ["a shard out of range", { ...run, shard: "5/4" }, /shard 5\/4 is out of range/],
    ["a malformed shard", { ...run, shard: "1" }, /shard must match pattern/],
    ["an impossible date", { ...run, started_at: "2026-13-15T10:00:00Z" }, /started_at/],
    ["attempt 0", { ...run, attempt: 0 }, /attempt must be >= 1/],
    [
      "an unsupported report format",
      { ...run, report: { ...run.report, format: "tap" } },
      /report\.format must be equal to one of the allowed values/,
    ],
  ])("stops on %s", (_label, value, message) => {
    expect(() => readRun(value)).toThrow(message);
    expect(() => readRun(value)).toThrow(CbtInputError);
  });
});
