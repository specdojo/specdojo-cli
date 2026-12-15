import { describe, expect, it } from "vitest";
import { parseCbtReportConfig } from "../../../../src/test-docs/cbt/config.js";
import { CbtInputError } from "../../../../src/test-docs/cbt/errors.js";
import { parseTestDocsConfig } from "../../../../src/test-docs/config.js";
import { detectConfigKind } from "../../../../src/test-docs/config-kind.js";

const config = `kind: cbt-report
version: 1
contracts: docs/cbt-contracts.md
smoke: docs/cbt-smoke.md
documents: [docs/]
requirements:
  - path: docs/bac.md
  - path: docs/sac.md
    id: sac-checkout
    item_pattern: "SAC-[A-Z]+-[0-9]+"
test_files: ["tests/**/*.test.ts"]
inventories:
  - path: reports/inventory/vitest.json
suites:
  - name: scenario
    stage: シナリオの契約のテスト
    environments: [ci]
    runs: reports/scenario/
  - name: scenario-release
    stage: シナリオの契約のテスト
    frequency: リリース前
    in_scope: false
  - name: consistency
    stage: 契約の整合
    evidence: external
  - name: smoke
    stage: 導通テスト
    environments: [store]
    runs: reports/smoke/
manual_records: records/manual-tests
internal_tests: ./tests/internal/
out_dir: reports/cbt/
`;

const parse = (text: string) => parseCbtReportConfig(text, "cbt.yaml");

describe("detectConfigKind", () => {
  it("treats a config without kind as legacy, even when it has CBT keys", () => {
    expect(detectConfigKind("catalogs: []\n", "c.yaml")).toBe("legacy");
    expect(detectConfigKind("contracts: docs/a.md\n", "c.yaml")).toBe("legacy");
    expect(detectConfigKind(config, "c.yaml")).toBe("cbt-report");
  });

  it.each([
    ["an unknown kind", "kind: report\nversion: 1\n", /c\.yaml: kind: unknown kind "report"/],
    ["a null kind", "kind:\ncatalogs: []\n", /c\.yaml: kind: unknown kind null/],
    ["an unknown version", "kind: cbt-report\nversion: 2\n", /c\.yaml: version: .*version: 1/],
    ["a missing version", "kind: cbt-report\n", /c\.yaml: version: .*got null/],
  ])("stops on %s instead of falling back to legacy", (_label, text, message) => {
    expect(() => detectConfigKind(text, "c.yaml")).toThrow(message);
    expect(() => detectConfigKind(text, "c.yaml")).toThrow(CbtInputError);
  });

  it("does not let the legacy reader read a CBT config", () => {
    expect(() => parseTestDocsConfig(`${config}catalogs: []\n`, "c.yaml")).toThrow(CbtInputError);
  });
});

describe("parseCbtReportConfig", () => {
  it("reads every key, including the places of manual records and internal tests", () => {
    const parsed = parse(config);

    expect(parsed).toMatchObject({
      contracts: "docs/cbt-contracts.md",
      smoke: "docs/cbt-smoke.md",
      documents: ["docs/"],
      requirements: [
        { path: "docs/bac.md", id: null, itemPattern: null },
        { path: "docs/sac.md", id: "sac-checkout", itemPattern: "SAC-[A-Z]+-[0-9]+" },
      ],
      testFiles: ["tests/**/*.test.ts"],
      inventories: ["reports/inventory/vitest.json"],
      manualRecords: "records/manual-tests/",
      internalTests: "tests/internal/",
      outDir: "reports/cbt/",
    });
    expect(
      parsed.suites.map((suite) => [suite.name, suite.frequency, suite.inScope, suite.evidence]),
    ).toEqual([
      ["scenario", null, true, "tests"],
      ["scenario-release", "リリース前", false, "tests"],
      ["consistency", null, true, "external"],
      ["smoke", null, true, "tests"],
    ]);
  });

  it("leaves the optional places as null when they are omitted", () => {
    const parsed = parse(config.replace(/^(manual_records|internal_tests):.*\n/gm, ""));

    expect(parsed.manualRecords).toBeNull();
    expect(parsed.internalTests).toBeNull();
  });

  it.each([
    ["catalogs mixed in", `${config}catalogs: []\n`, /cbt\.yaml: catalogs: .*legacy config/],
    ["trace mixed in", `${config}trace: { out: a.md }\n`, /cbt\.yaml: trace: .*legacy config/],
    ["an unknown key", `${config}smokes: a\n`, /cbt\.yaml: smokes: unknown key/],
    [
      "an unknown suite key",
      config.replace("in_scope: false", "inscope: false"),
      /cbt\.yaml: suites\[1\]\.inscope: unknown key/,
    ],
    [
      "a missing contracts path",
      config.replace("contracts: docs/cbt-contracts.md\n", ""),
      /cbt\.yaml: contracts: is required/,
    ],
    [
      "a smoke suite without the smoke document",
      config.replace("smoke: docs/cbt-smoke.md\n", ""),
      /cbt\.yaml: suites\[3\]\.stage: .*needs smoke/,
    ],
    [
      "two suites for one stage and frequency",
      config.replace("    frequency: リリース前\n", ""),
      /cbt\.yaml: suites\[1\]: duplicate stage and frequency/,
    ],
    [
      "a suite in scope without runs",
      config.replace("    runs: reports/scenario/\n", ""),
      /cbt\.yaml: suites\[0\]\.runs: is required/,
    ],
    [
      "an absolute path",
      config.replace("out_dir: reports/cbt/", "out_dir: /tmp/cbt"),
      /cbt\.yaml: out_dir: must be a relative path/,
    ],
    [
      "the legacy population key",
      config.replace("  - path: docs/bac.md\n", "  - path: docs/bac.md\n    items: [BAC-01]\n"),
      /cbt\.yaml: requirements\[0\]\.items: .*contracts document/,
    ],
    [
      "overlapping places",
      config.replace("./tests/internal/", "records/"),
      /cbt\.yaml: internal_tests: overlaps manual_records/,
    ],
  ])("stops on %s and shows the key to fix", (_label, text, message) => {
    expect(() => parse(text)).toThrow(message);
    expect(() => parse(text)).toThrow(CbtInputError);
  });
});
