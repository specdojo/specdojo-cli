import { execFileSync, spawnSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { gitEnvironment } from "../../../../src/shared/git-environment.js";
import { parseJsonInput } from "../../../../src/test-docs/cbt/json-input.js";
import type { CbtReport } from "../../../../src/test-docs/cbt/report.js";

const entry = resolve("src/specdojo.ts");
const tsx = resolve("node_modules/tsx/dist/loader.mjs");
const vitest = resolve("node_modules/vitest/vitest.mjs");
const JSON_OUT = "reports/cbt/cbt-report.json";
const MARKDOWN_OUT = "reports/cbt/cbt-report.md";

// 小さな見本のリポジトリ。契約 1 行・シナリオ 1 行を、vitest の 1 回の実行で確かめる。
const FILES: Record<string, string> = {
  ".gitignore": "reports/\nnode_modules\n.vitest/\n",
  "package.json": '{ "type": "module" }\n',
  "vitest.config.mjs": `export default {
  test: {
    include: ["tests/**/*.test.ts"],
    tags: [{ name: "@req:bac-checkout:BAC-01" }],
  },
};
`,
  "src/sale.ts": "export const total = (price: number, count: number): number => price * count;\n",
  "tests/own/total.test.ts": `import { describe, expect, it } from "vitest";
import { total } from "../../src/sale.js";

describe("合計の計算", () => {
  it.each([1, 2])("%i 個の合計を返す", (count) => {
    expect(total(100, count)).toBe(100 * count);
  });
});
`,
  "tests/scenario/bac-01.test.ts": `import { describe, expect, it } from "vitest";
import { total } from "../../src/sale.js";

describe("現金販売の確定", () => {
  it("合計を控えに残す", { tags: ["@req:bac-checkout:BAC-01"] }, () => {
    expect(total(100, 1)).toBe(100);
  });
});
`,
  "docs/api.md": "---\nspecdojo:\n  id: prj-0001:ifx-api\n---\n\n# API\n",
  "docs/bac.md":
    "---\nspecdojo:\n  id: prj-0001:bac-checkout\n---\n\n# 受入条件\n\n## BAC-01 現金販売\n",
  "docs/contracts.md": `---
specdojo:
  id: prj-0001:cbt-contracts
---

# 契約一覧

## 1. 概要

| 要求の文書 | 項目 | 扱い | 理由 |
| --- | --- | --- | --- |
| [[prj-0001:bac-checkout\\|BAC]] | すべて | 母集団 | - |

## 2. 契約一覧

### 2.1. 売上

| 契約 | 自分か相手か | 階層 | 正本 | 確かめること | 段 | テストの置き場 |
| --- | --- | --- | --- | --- | --- | --- |
| 合計の計算 | 自分 | 振る舞い | [[prj-0001:ifx-api\\|API]] | 成り立つ | 自分の契約のテスト | \`tests/own/\` |
| 現金販売の確定 | 自分 | 振る舞い | [[prj-0001:bac-checkout\\|BAC]] \`BAC-01\` | 成り立つ | シナリオの契約のテスト | \`tests/scenario/\` |
`,
  "cbt.yaml": `kind: cbt-report
version: 1
contracts: docs/contracts.md
documents: [docs/]
requirements:
  - path: docs/bac.md
test_files: ["tests/**/*.test.ts"]
inventories:
  - path: reports/inventory/vitest.json
suites:
  - { name: own, stage: 自分の契約のテスト, environments: [ci], runs: reports/own/ }
  - { name: scenario, stage: シナリオの契約のテスト, environments: [ci], runs: reports/scenario/ }
out_dir: reports/cbt/
`,
};

let root: string;

function put(relative: string, content: string): void {
  const target = join(root, relative);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, content, "utf8");
}

const read = (relative: string): string => readFileSync(join(root, relative), "utf8");

function git(...args: string[]): string {
  return execFileSync("git", args, { cwd: root, encoding: "utf8", env: gitEnvironment() }).trim();
}

function commitAll(): string {
  git("init", "--quiet");
  git("add", "--all");
  git("commit", "--quiet", "--message", "test");
  return git("rev-parse", "HEAD");
}

// このテストの vitest から切り離して流す。
function node(...args: string[]) {
  const env = Object.fromEntries(
    Object.entries(process.env).filter(([name]) => !/^(?:VITEST|TEST$|NODE_ENV$)/.test(name)),
  );
  return spawnSync(process.execPath, args, { cwd: root, encoding: "utf8", env, timeout: 60_000 });
}

const cli = (...args: string[]) => node("--import", tsx, entry, "test-docs", ...args);

// コマンドリファレンスの CI の手順どおりに、収集・テストの実行・記録を流す。
function runCi(expectedTestStatus: number): void {
  const collected = cli("collect", "--tool", "vitest", "--output", "reports/inventory/vitest.json");
  expect(collected.status, collected.stderr).toBe(0);
  for (const suite of ["own", "scenario"]) {
    const report = `reports/${suite}/junit-1.xml`;
    const run = node(
      ...[vitest, "run", `tests/${suite}/`, "--reporter=junit", `--outputFile=${report}`],
    );
    expect(run.status, run.stderr).toBe(suite === "own" ? expectedTestStatus : 0);
    const stamped = cli(
      ...["stamp", "--suite", suite, "--environment", "ci", "--report", report],
      ...["--format", "junit", "--started-at", "2026-12-16T10:00:00Z"],
      ...["--run-id", "100", "--attempt", "1", "--output", `reports/${suite}/run-1.json`],
    );
    expect(stamped.status, stamped.stderr).toBe(0);
    expect(stamped.stderr).not.toContain("uncommitted");
  }
}

const readReport = (): CbtReport =>
  parseJsonInput(read(JSON_OUT), JSON_OUT, "cbt-report.schema.yaml") as CbtReport;

beforeEach(() => {
  root = realpathSync(mkdtempSync(join(tmpdir(), "specdojo-test-docs-ci-")));
  for (const [file, content] of Object.entries(FILES)) put(file, content);
  symlinkSync(resolve("node_modules"), join(root, "node_modules"), "junction");
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

describe("test-docs in the steps of CI", () => {
  it("E10: goes from collect to generate, and generates the same report twice", () => {
    const commit = commitAll();
    runCi(0);

    const generated = cli("generate", "--config", "cbt.yaml", "--commit", commit);
    expect(generated.status, generated.stdout + generated.stderr).toBe(0);
    const first = [read(JSON_OUT), read(MARKDOWN_OUT)];
    const report = readReport();
    expect(report.inputs.commit).toBe(commit);
    expect(report.inputs.documents.map((document) => document.commit)).toEqual([commit, commit]);
    expect(report.check).toMatchObject({ status: "pass", findings: [] });
    expect(report.results).toMatchObject({ passed: 3, failed: 0, not_run: 0 });
    expect(report.contracts.map((row) => [row.contract, row.all_passed])).toEqual([
      ["合計の計算", true],
      ["現金販売の確定", true],
    ]);
    expect(report.requirements[0].tests).toHaveLength(1);
    expect(first.join("")).not.toContain(root);

    expect(cli("generate", "--config", "cbt.yaml", "--commit", commit).status).toBe(0);
    expect([read(JSON_OUT), read(MARKDOWN_OUT)]).toEqual(first);
    const checked = cli("generate", "--config", "cbt.yaml", "--check");
    expect(checked.status, checked.stderr).toBe(0);
    expect(checked.stdout).toMatch(
      /^output: unchanged .*\ncheck: pass .*\nresults: passed 3, .*\n$/,
    );
  }, 180_000);

  it("does not call a contract passed when a hook or the run failed outside its tests", () => {
    put(
      "tests/own/total.test.ts",
      `import { afterAll, describe, expect, it } from "vitest";

describe("合計の計算", () => {
  afterAll(() => {
    throw new Error("後始末の失敗の文面");
  });
  it("合計を返す", async () => {
    void Promise.reject(new Error("捕まえない誤りの文面"));
    await new Promise((done) => setTimeout(done, 50));
    expect(1).toBe(1);
  });
});
`,
    );
    commitAll();
    runCi(1);

    const generated = cli("generate", "--config", "cbt.yaml");
    expect(generated.status, generated.stdout + generated.stderr).toBe(1);
    const report = readReport();
    expect(report.check.findings.map((finding) => finding.kind).sort()).toEqual([
      "run-error",
      "uncollected-test",
    ]);
    expect(report.contracts[0]).toMatchObject({
      all_passed: false,
      unbound_failure_files: ["tests/own/total.test.ts"],
      environments: [{ environment: "ci", counts: { passed: 1 } }],
    });
    expect(report.contracts[1].all_passed).toBe(true);
    expect(generated.stdout + read(JSON_OUT) + read(MARKDOWN_OUT)).not.toContain("の文面");
  }, 180_000);
});
