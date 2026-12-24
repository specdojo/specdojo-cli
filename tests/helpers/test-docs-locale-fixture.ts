// test-docs の言語のテストに使う入力。利用者のデータは ASCII だけにし、日本語が残れば固定の文と分かるようにする。
import { createHash } from "node:crypto";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { formatTestInventory } from "../../src/test-docs/cbt/inventory.js";
import { formatTestRunRecord } from "../../src/test-docs/cbt/run-record.js";
import type { InventoryTest } from "../../src/test-docs/cbt/types.js";
import type { OutputLocale } from "../../src/shared/output-locale.js";

const COMMIT = "a".repeat(40);

// 人が書く入力の、決まった名前（節・列・値）。文書の中では `{{name}}` と書く。
const WORDS: Record<OutputLocale, Record<string, string>> = {
  ja: {
    overview: "概要",
    populationHeader: "| 要求の文書 | 項目 | 扱い | 理由 |",
    population: "母集団",
    excluded: "外す",
    all: "すべて",
    contracts: "契約一覧",
    contractHeader:
      "| 契約 | 自分か相手か | 階層 | 正本 | 確かめること | 段 | テストの置き場 |\n| --- | --- | --- | --- | --- | --- | --- |",
    own: "自分",
    counterpart: "相手",
    syntax: "構文",
    behavior: "振る舞い",
    synchronization: "同期",
    quality: "サービスの品質",
    scenario: "シナリオの契約のテスト",
    smoke: "導通テスト",
    journeys: "道筋",
    journeyHeader: "| 道筋 | 通る部品と相手 | 観測点 | 根拠の契約 | テストの置き場 |",
    open: "（",
    close: "）",
    separator: "、",
    targetHeader:
      "| `atc-<term>` | Outcome | 確かめる要求項目 | テストコードの場所 | 根拠仕様 | 表示名 | 分割の判断 |",
    testPaths: "テストコードの場所",
    stage: "段",
    manualSection: "自動化しないテストのケース",
    manualHeader: "| `case_id` | Why | 要求 | 優先度 | 結果 |",
    notPerformed: "未実施",
    pending: "判定保留",
    purpose: "目的と適用範囲",
    gaps: "ギャップと対応方針",
    gapsHeader: "| 要求ID | ギャップ | 対応方針 | 解消の判定条件 |",
    history: "変更履歴と更新ルール",
  },
  en: {
    overview: "Overview",
    populationHeader: "| Requirement document | Items | Treatment | Reason |",
    population: "Population",
    excluded: "Excluded",
    all: "All",
    contracts: "Contract list",
    contractHeader:
      "| Contract | Own or counterpart | Layer | Source of truth | What to verify | Stage | Test location |\n| --- | --- | --- | --- | --- | --- | --- |",
    own: "Own",
    counterpart: "Counterpart",
    syntax: "Syntax",
    behavior: "Behavior",
    synchronization: "Synchronization",
    quality: "Quality of service",
    scenario: "Scenario contract tests",
    smoke: "Smoke tests",
    journeys: "Journeys",
    journeyHeader:
      "| Journey | Components and counterparts | Observation points | Supporting contracts | Test location |",
    open: " (",
    close: ")",
    separator: ", ",
    targetHeader:
      "| `atc-<term>` | Outcome | Requirement items to verify | Test code location | Supporting specs | Display name | Split decision |",
    testPaths: "Test code location",
    stage: "Stage",
    manualSection: "Manual test cases",
    manualHeader: "| `case_id` | Why | Requirements | Priority | Result |",
    notPerformed: "not performed",
    pending: "pending",
    purpose: "Purpose and scope",
    gaps: "Gaps and responses",
    gapsHeader: "| Requirement ID | Gap | Response | Resolved when |",
    history: "Change history and update rules",
  },
};

export function fillWords(text: string, language: OutputLocale): string {
  return text.replace(/\{\{(\w+)\}\}/g, (_match, name: string) => {
    const word = WORDS[language][name];
    if (word === undefined) throw new Error(`unknown word ${name}`);
    return word;
  });
}

export function putFile(root: string, path: string, text: string): void {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), text, "utf8");
}

const CONTRACTS = `---
specdojo:
  id: test:cbt-contracts
---

# Contracts

## 1. {{overview}}

{{populationHeader}}
| --- | --- | --- | --- |
| [[test:bac-checkout]] | \`BAC-01\`{{separator}}\`BAC-02\` | {{population}} | - |
| [[test:bac-checkout]] | \`BAC-03\` | {{excluded}} | Not in the UI |

## 2. {{contracts}}

### 2.1. HQ API

{{contractHeader}}
| Confirm a sale | {{own}} | {{behavior}} | [[test:ifx-api]] \`createSale\` | It is confirmed | Own tests | \`tests/own/\` |
| Rate limit | {{counterpart}} | {{synchronization}} | [[test:ifx-missing]] | It retries | Partner tests{{open}}nightly{{close}} | \`tests/partner/\` |
| Products | {{counterpart}} | {{syntax}} | \`products.yaml\` _UNDECIDED_ | It matches | Own tests | \`tests/products/\` |
| Types | {{own}} | {{syntax}} | [[test:ifx-api]] | They match | Type check | \`tests/types/\` |
| Paper out | {{own}} | {{behavior}} | [[test:ifx-api]] | It reports | Own tests | \`records/manual/paper.md\` |
| Power off | {{own}} | {{quality}} | [[test:ifx-api]] | It recovers | Own tests | \`records/manual/power.md\` |
| No suite | {{own}} | {{quality}} | [[test:ifx-api]] | Nothing | Other tests{{open}}weekly{{close}} | \`tests/other/\` |

### 2.2. Scenarios

{{contractHeader}}
| Cash sale | {{own}} | {{behavior}} | [[test:bac-checkout]] \`BAC-01\` \`BAC-09\` | It holds | {{scenario}} | \`tests/scenario/\` |
`;

const SMOKE = `---
specdojo:
  id: test:cbt-smoke
---

# Smoke

## 1. {{journeys}}

{{journeyHeader}}
| --- | --- | --- | --- | --- |
| Sale to print | CLI | Exit code 0 | Confirm a sale | \`tests/smoke/sale.test.ts\` \`Cash sale smoke\` |
| Unnamed | CLI | Exit code 0 | Confirm a sale | \`tests/smoke/other.test.ts\` |
`;

const CBT_CONFIG = `kind: cbt-report
version: 1
contracts: docs/contracts.md
smoke: docs/smoke.md
documents: [docs/]
requirements:
  - path: docs/bac.md
test_files: ["tests/**/*.test.ts"]
inventories:
  - path: reports/inventory.json
suites:
  - { name: own, stage: Own tests, environments: [ci, local], runs: reports/own/ }
  - { name: partner, stage: Partner tests, frequency: nightly, in_scope: false }
  - { name: types, stage: Type check, evidence: external }
  - { name: scenario, stage: "{{scenario}}", environments: [ci], runs: reports/scenario/ }
  - { name: smoke, stage: "{{smoke}}", environments: [store], runs: reports/smoke/ }
manual_records: records/manual/
out_dir: reports/cbt/
`;

function test(file: string, titlePath: string[], tags: string[] = []): InventoryTest {
  return { file, titlePath, project: null, line: 3, mode: "run", retry: 0, tags };
}

const OWN = test("tests/own/sale.test.ts", ["Confirm a sale", "keeps a receipt"]);
const OWN_TAGGED = test(
  "tests/own/sale.test.ts",
  ["Confirm a sale", "has a tag"],
  ["@req:bac-checkout:BAC-01"],
);
const SCENARIO = test(
  "tests/scenario/sale.test.ts",
  ["Cash sale", "holds"],
  ["@req:bac-checkout:BAC-02", "@req:bac-checkout:BAC-03"],
);
const SMOKE_TEST = test("tests/smoke/sale.test.ts", ["Cash sale smoke", "prints"]);
const UNLISTED = test("tests/own/sale.test.ts", ["Not in the list", "x"]);
const MISPLACED = test("tests/unit/a.test.ts", ["Confirm a sale", "x"]);
const TESTS = [OWN, OWN_TAGGED, SCENARIO, SMOKE_TEST, UNLISTED, MISPLACED];

interface Run {
  suite: string;
  name: string;
  environment: string;
  cases: Array<[Pick<InventoryTest, "file" | "titlePath">, "passed" | "failed"]>;
  attempt?: number;
  shard?: { index: number; total: number };
  deployedVersion?: string;
}

function putRun(root: string, run: Run): void {
  const cases = run.cases.map(
    ([{ file, titlePath }, result]) =>
      `<testcase classname="${file}" name="${titlePath.join(" &gt; ")}">${result === "failed" ? '<failure message="x"/>' : ""}</testcase>`,
  );
  const text = `<testsuites tests="${cases.length}"><testsuite name="a" tests="${cases.length}">${cases.join("")}</testsuite></testsuites>`;
  putFile(root, `reports/${run.suite}/${run.name}.xml`, text);
  putFile(
    root,
    `reports/${run.suite}/${run.name}.run.json`,
    formatTestRunRecord({
      suite: run.suite,
      environment: run.environment,
      commit: COMMIT,
      dirty: false,
      deployedVersion: run.deployedVersion ?? null,
      runId: "100",
      attempt: run.attempt ?? 1,
      shard: run.shard ?? null,
      startedAt: "2026-12-16T10:00:00Z",
      report: {
        path: `${run.name}.xml`,
        format: "junit",
        pathPrefix: "",
        sha256: createHash("sha256").update(text).digest("hex"),
      },
    }),
  );
}

function putInventory(root: string, tests: InventoryTest[]): void {
  putFile(
    root,
    "reports/inventory.json",
    formatTestInventory({
      tool: { name: "vitest", version: "5.1.2" },
      commit: COMMIT,
      dirty: false,
      tests,
    }),
  );
  for (const { file } of tests) putFile(root, file, "// test\n");
}

/** 行の状態・診断・回・分割・記録の有無をひととおり通す CBT の入力。設定は `cbt.yaml`。 */
export function writeCbtProject(root: string, language: OutputLocale): void {
  putFile(root, "docs/api.md", "---\nspecdojo:\n  id: test:ifx-api\n---\n\n# API\n");
  putFile(
    root,
    "docs/bac.md",
    "---\nspecdojo:\n  id: test:bac-checkout\n---\n\n# Criteria\n\n## BAC-01 Cash sale\n\n## BAC-02 No stock\n\n## BAC-03 Returns\n\n## BAC-04 Credit\n",
  );
  putFile(root, "docs/contracts.md", fillWords(CONTRACTS, language));
  putFile(root, "docs/smoke.md", fillWords(SMOKE, language));
  putFile(root, "cbt.yaml", fillWords(CBT_CONFIG, language));
  putFile(root, "records/manual/paper.md", "Result: failed\n");
  putFile(root, "records/manual/stray.md", "Result: passed\n");
  putInventory(root, TESTS);
  const own = { suite: "own", environment: "ci" };
  putRun(root, { ...own, name: "ci-1", cases: [[OWN, "failed"]], shard: { index: 1, total: 2 } });
  putRun(root, {
    ...own,
    name: "ci-1b",
    cases: [[OWN_TAGGED, "passed"]],
    shard: { index: 2, total: 2 },
  });
  putRun(root, {
    ...own,
    name: "ci-2",
    attempt: 2,
    cases: [
      [OWN, "passed"],
      [{ file: OWN.file, titlePath: ["Confirm a sale"] }, "failed"],
    ],
  });
  putRun(root, { ...own, name: "local", environment: "local", cases: [[OWN, "passed"]] });
  putRun(root, {
    suite: "scenario",
    name: "ci",
    environment: "ci",
    cases: [[SCENARIO, "passed"]],
  });
  putRun(root, {
    suite: "smoke",
    name: "store",
    environment: "store",
    deployedVersion: "v1.2.0",
    cases: [[SMOKE_TEST, "passed"]],
  });
}

/** 要求を確かめるテストと、導通テストの `suites` が足りない CBT の入力。 */
export function writeUnmetCbtProject(root: string, language: OutputLocale): void {
  writeCbtProject(root, language);
  putFile(
    root,
    "cbt.yaml",
    fillWords(CBT_CONFIG, language).replace(/^ {2}- \{ name: smoke, .*\n/m, ""),
  );
  rmSync(join(root, "reports/smoke"), { recursive: true });
  putInventory(root, [OWN, { ...SCENARIO, tags: [] }]);
}

/** 道筋・要求・実行の記録・診断のない CBT の入力。空の表を通す。 */
export function writeMinimalCbtProject(root: string, language: OutputLocale): void {
  putFile(root, "docs/api.md", "---\nspecdojo:\n  id: test:ifx-api\n---\n\n# API\n");
  putFile(
    root,
    "docs/contracts.md",
    fillWords(
      "---\nspecdojo:\n  id: test:cbt-contracts\n---\n\n# Contracts\n\n## 1. {{contracts}}\n\n### 1.1. API\n\n{{contractHeader}}\n| Types | {{own}} | {{syntax}} | [[test:ifx-api]] | They match | Type check | `tests/types/` |\n",
      language,
    ),
  );
  putFile(
    root,
    "cbt.yaml",
    `kind: cbt-report
version: 1
contracts: docs/contracts.md
documents: [docs/]
test_files: ["tests/**/*.test.ts"]
inventories:
  - path: reports/inventory.json
suites:
  - { name: types, stage: Type check, evidence: external }
internal_tests: tests/internal/
out_dir: reports/cbt/
`,
  );
  putInventory(root, [test("tests/internal/a.test.ts", ["a", "b"])]);
}

interface Mistake {
  file: string;
  from: string;
  to: string;
}

// 日本語の列名・値・段の名前を示して止める誤り。1 つずつ直した入力を入れ替えて流す。
export const CBT_MISTAKES: Record<string, Mistake> = {
  "no contract section": {
    file: "docs/contracts.md",
    from: "## 2. {{contracts}}",
    to: "## 2. Other",
  },
  "contract section twice": {
    file: "docs/contracts.md",
    from: "### 2.2. Scenarios",
    to: "## 3. {{contracts}}",
  },
  "table before the first H3": {
    file: "docs/contracts.md",
    from: "### 2.1. HQ API\n",
    to: "",
  },
  "section without a table": {
    file: "docs/smoke.md",
    from: "## 1. {{journeys}}\n",
    to: "## 1. {{journeys}}\n\n## 2. Other\n",
  },
  "no column": { file: "docs/contracts.md", from: "| {{stage}} |", to: "| Other |" },
  "column twice": {
    file: "docs/contracts.md",
    from: "| {{stage}} |",
    to: "| {{stage}} | {{stage}} |",
  },
  "empty cell": {
    file: "docs/contracts.md",
    from: "| Own tests | `tests/own/`",
    to: "| | `tests/own/`",
  },
  "unknown side": { file: "docs/contracts.md", from: "| {{own}} |", to: "| both |" },
  "unknown layer": { file: "docs/contracts.md", from: "| {{behavior}} |", to: "| speed |" },
  "stage with two parentheses": {
    file: "docs/contracts.md",
    from: "| Own tests |",
    to: "| Own (a) (b) |",
  },
  "source without a document": {
    file: "docs/contracts.md",
    from: "[[test:ifx-api]] `createSale`",
    to: "the API",
  },
  "two test locations": {
    file: "docs/contracts.md",
    from: "`tests/own/`",
    to: "`tests/own/` `tests/b/`",
  },
  "absolute test location": { file: "docs/contracts.md", from: "`tests/own/`", to: "`/tests/`" },
  "unknown treatment": { file: "docs/contracts.md", from: "| {{excluded}} |", to: "| maybe |" },
  "requirement document without a link": {
    file: "docs/contracts.md",
    from: "| [[test:bac-checkout]] | `BAC-03`",
    to: "| the criteria | `BAC-03`",
  },
  "excluded without a reason": {
    file: "docs/contracts.md",
    from: "| Not in the UI |",
    to: "| - |",
  },
  "range of items": {
    file: "docs/contracts.md",
    from: "| `BAC-03` |",
    to: "| `BAC-03` to `BAC-04` |",
  },
  "all items and another row": {
    file: "docs/contracts.md",
    from: "| `BAC-03` |",
    to: "| {{all}} |",
  },
  "no population table": {
    file: "docs/contracts.md",
    from: "## 1. {{overview}}",
    to: "## 1. Other",
  },
  "unknown requirement document": {
    file: "docs/contracts.md",
    from: "| [[test:bac-checkout]] | `BAC-03`",
    to: "| [[test:bac-missing]] | `BAC-03`",
  },
  "unknown item": { file: "docs/contracts.md", from: "| `BAC-03` |", to: "| `BAC-08` |" },
  "population in the config": {
    file: "cbt.yaml",
    from: "  - path: docs/bac.md\n",
    to: "  - path: docs/bac.md\n    population: true\n",
  },
  "same stage and frequency twice": {
    file: "cbt.yaml",
    from: "  - { name: types, stage: Type check, evidence: external }",
    to: "  - { name: types, stage: Partner tests, frequency: nightly, evidence: external }",
  },
  "smoke stage without smoke": { file: "cbt.yaml", from: "smoke: docs/smoke.md\n", to: "" },
  "location under internal tests": {
    file: "cbt.yaml",
    from: "manual_records: records/manual/\n",
    to: "manual_records: records/manual/\ninternal_tests: tests/own/\n",
  },
  "manual record directory": {
    file: "docs/contracts.md",
    from: "`records/manual/paper.md`",
    to: "`records/manual/`",
  },
  "smoke run without a version": {
    file: "reports/smoke/store.run.json",
    from: '"deployed_version": "v1.2.0"',
    to: '"deployed_version": null',
  },
};

const CBT_TEMPLATES: Record<string, string> = {
  "docs/contracts.md": CONTRACTS,
  "docs/smoke.md": SMOKE,
  "cbt.yaml": CBT_CONFIG,
};

export function writeCbtMistake(
  root: string,
  language: OutputLocale,
  name: string,
  readFile: (path: string) => string,
): void {
  const { file, from, to } = CBT_MISTAKES[name]!;
  const template = CBT_TEMPLATES[file];
  // 見出し行は `{{contractHeader}}` を展開してから入れ替える。
  const before = template === undefined ? readFile(file) : fillWords(template, language);
  const after = before.replace(fillWords(from, language), () => fillWords(to, language));
  if (after === before) throw new Error(`mistake ${name} changed nothing`);
  putFile(root, file, after);
}

const BAC = `---
specdojo:
  id: test:bac-sales
  type: spec
  status: draft
---

# Criteria

## BAC-01 Complete a cash sale

## BAC-02 Reject a sale without stock

## BAC-03 Keep the audit trail

## BAC-04 Analyze sales

## BAC-05 Return goods
`;

const ATC_INDEX = `---
specdojo:
  id: test:atc-index
---

# Targets

## 1. Targets

{{targetHeader}}
| --- | --- | --- | --- | --- | --- | --- |
| \`atc-cash-sale\` | Sold | \`bac-sales BAC-01\`{{separator}}\`BAC-02\`{{separator}}\`BAC-05\`{{separator}}\`BAC-08\` | \`tests/acceptance/\` | [[test:sf-checkout]] | Cash sale | One flow |
| \`atc-empty\` | Nothing | - | \`tests/empty/\` | - | Empty | None |
`;

interface Spec {
  title: string;
  tags?: string[];
  status?: string;
  annotation?: { type: string; description?: string };
  results?: number;
}

function playwright(specs: Spec[], loose: Spec[]): string {
  const convert = ({ title, tags = [], status = "expected", annotation, results = 1 }: Spec) => ({
    title,
    file: "sale.spec.ts",
    line: 1,
    tags,
    tests: [
      {
        status,
        expectedStatus: annotation ? "skipped" : "passed",
        annotations: annotation ? [annotation] : [],
        results: Array.from({ length: results }, () => ({ status: "passed" })),
      },
    ],
  });
  return JSON.stringify({
    suites: [
      {
        title: "sale.spec.ts",
        file: "sale.spec.ts",
        specs: loose.map(convert),
        suites: [{ title: "Checkout", specs: specs.map(convert) }],
      },
    ],
  });
}

const LEGACY_CONFIG = `requirements:
  - path: docs/bac-sales.md
    items: [BAC-01, BAC-02, BAC-03, BAC-05]
catalogs:
  - level: atc
    out_dir: docs/atc
    index: docs/atc-index.md
    based_on: [atc-index]
    reports:
      - path: reports/at.json
        format: playwright
        path_prefix: tests/acceptance/
    context:
      Release: "\`v1.0.0\`"
  - level: utc
    out_dir: docs/utc
    reports:
      - path: reports/unit.xml
        format: junit
    targets:
      - term: checkout
        title: Checkout
        requirements: ["bac-sales:BAC-09"]
        test_paths: [tests/unit/]
  - level: perf
    traceable: true
    out_dir: docs/perf
    targets:
      - term: load
        requirements: ["bac-sales:BAC-05"]
trace:
  out: docs/trace.md
  levels: [atc, perf]
`;

/** 段・結果・状態・検査の種別をひととおり通す旧形式の入力。設定は `test-docs.yaml`。 */
export function writeLegacyProject(root: string, language: OutputLocale): void {
  putFile(root, "docs/bac-sales.md", BAC);
  putFile(root, "docs/atc-index.md", fillWords(ATC_INDEX, language));
  putFile(
    root,
    "reports/at.json",
    playwright(
      [
        { title: "sells two items", tags: ["req:bac-sales:BAC-01", "p0"] },
        { title: "fails", tags: ["req:bac-sales:BAC-04", "p1"], status: "unexpected" },
        { title: "points nowhere", tags: ["req:bac-sales:BAC-09", "p9"], status: "flaky" },
        { title: "not assigned", tags: ["req:bac-sales:BAC-03"], results: 0 },
        {
          title: "waits",
          tags: ["req:bac-sales:BAC-02", "p2"],
          annotation: { type: "fixme", description: "Printer is missing" },
        },
      ],
      [{ title: "has no describe" }],
    ),
  );
  putFile(
    root,
    "reports/unit.xml",
    '<testsuites><testsuite name="a"><testcase classname="tests/unit/a.test.ts" name="Total &gt; adds"/><testcase classname="tests/unit/a.test.ts" name="Total &gt; waits"><skipped/></testcase><testcase classname="tests/other/b.test.ts" name="Other &gt; x"/></testsuite></testsuites>',
  );
  putFile(root, "test-docs.yaml", LEGACY_CONFIG);
}

const HANDWRITTEN_ATC = `# Previous

## 5. {{manualSection}}

{{manualHeader}}
| --- | --- | --- | --- | --- |
| \`manual-010\` | Needs a person | \`@req:bac-sales:BAC-05\` | \`P0\` | \`{{notPerformed}}\` |
| \`manual-020\` | Needs a person | \`@req:bac-sales:BAC-02\` | \`P1\` | {{pending}} |
| \`manual-030\` | Needs a person | \`@req:bac-sales:BAC-01\`{{separator}}\`@req:bac-sales:BAC-09\` | \`P1\` | \`passed\` |
| \`manual-040\` | Needs a person | \`@req:bac-sales:BAC-04\` | - | \`failed\` |
`;

const HANDWRITTEN_TRACE = `# Previous

## 1. {{purpose}}

Sales only.

## 5. {{gaps}}

{{gapsHeader}}
| --- | --- | --- | --- |
| \`bac-sales BAC-03\` | Not assigned | Assign it to acceptance tests | It is assigned |

## 6. {{history}}

- First version
`;

/** 前の版に、人が書いた章と自動化しないケースがある旧形式の入力。 */
export function writeHandwrittenLegacyProject(root: string, language: OutputLocale): void {
  writeLegacyProject(root, language);
  putFile(root, "docs/atc/atc-cash-sale.md", fillWords(HANDWRITTEN_ATC, language));
  putFile(root, "docs/trace.md", fillWords(HANDWRITTEN_TRACE, language));
}

/** 要求・テスト・母集団外の項目がない旧形式の入力。 */
export function writeEmptyLegacyProject(root: string): void {
  putFile(root, "docs/bac-none.md", "---\nspecdojo:\n  id: test:bac-none\n---\n\n# None\n");
  putFile(
    root,
    "test-docs.yaml",
    "requirements:\n  - path: docs/bac-none.md\ncatalogs:\n  - level: stc\n    out_dir: docs/stc\n    targets:\n      - term: none\ntrace:\n  out: docs/trace.md\n",
  );
}

/** 対象の表に、テストコードの場所の列がない旧形式の入力。 */
export function breakLegacyIndex(root: string, language: OutputLocale): void {
  putFile(
    root,
    "docs/atc-index.md",
    fillWords(ATC_INDEX, language).replace(fillWords("{{testPaths}}", language), "Other"),
  );
}

export function removeOutput(root: string): void {
  rmSync(join(root, "reports/cbt"), { recursive: true, force: true });
}
