import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  existsSync,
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
import { CbtInputError } from "../../../../src/test-docs/cbt/errors.js";
import { evaluateCbt } from "../../../../src/test-docs/cbt/evaluate.js";
import { parseTestRunRecord } from "../../../../src/test-docs/cbt/run-record.js";
import { stampTestRun, type StampOptions } from "../../../../src/test-docs/cbt/stamp.js";

const entry = resolve("src/specdojo.ts");
const tsx = resolve("node_modules/tsx/dist/loader.mjs");
const vitest = resolve("node_modules/vitest/vitest.mjs");
const EMPTY_REPORT =
  '<testsuites tests="0"><testsuite name="a" tests="0"></testsuite></testsuites>';
let root: string;

beforeEach(() => {
  root = realpathSync(mkdtempSync(join(tmpdir(), "specdojo-test-docs-stamp-")));
  put(".gitignore", "reports/\nnode_modules\n.vitest/\n");
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

function put(relative: string, content: string): void {
  const target = join(root, relative);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, content, "utf8");
}

function git(...args: string[]): string {
  return execFileSync("git", args, { cwd: root, encoding: "utf8", env: gitEnvironment() }).trim();
}

function commitAll(): string {
  git("init", "--quiet");
  git("add", "--all");
  git("commit", "--quiet", "--allow-empty", "--message", "test");
  return git("rev-parse", "HEAD");
}

// このテストの vitest から切り離して流す。
function node(...args: string[]) {
  const env = Object.fromEntries(
    Object.entries(process.env).filter(([name]) => !/^(?:VITEST|TEST$|NODE_ENV$)/.test(name)),
  );
  return spawnSync(process.execPath, args, { cwd: root, encoding: "utf8", env, timeout: 25_000 });
}

const cli = (...args: string[]) => node("--import", tsx, entry, "test-docs", ...args);

const options = (change: Partial<StampOptions> = {}): StampOptions => ({
  cwd: root,
  suite: "own",
  environment: "ci",
  report: "reports/own/junit.xml",
  format: "junit",
  output: "reports/own/run-1.json",
  runId: "100",
  attempt: "1",
  shard: null,
  startedAt: "2026-12-16T10:00:00Z",
  deployedVersion: null,
  commit: null,
  pathPrefix: null,
  ...change,
});

const readRecord = (path: string) =>
  parseTestRunRecord(readFileSync(join(root, path), "utf8"), path);

describe("stampTestRun", () => {
  it("records the commit, the CI run, and the report relative to the record", async () => {
    const commit = commitAll();
    put("reports/own/junit.xml", EMPTY_REPORT);
    const { uncommitted } = await stampTestRun(
      options({ shard: "2/4", attempt: "3", output: "reports/own/records/run.json" }),
    );

    expect(uncommitted).toEqual([]);
    expect(readRecord("reports/own/records/run.json")).toEqual({
      path: "reports/own/records/run.json",
      suite: "own",
      environment: "ci",
      commit,
      dirty: false,
      deployedVersion: null,
      runId: "100",
      attempt: 3,
      shard: { index: 2, total: 4 },
      startedAt: "2026-12-16T10:00:00Z",
      report: {
        path: "../junit.xml",
        format: "junit",
        pathPrefix: "",
        sha256: createHash("sha256").update(EMPTY_REPORT).digest("hex"),
      },
    });
  });

  it("marks uncommitted code as dirty and adds the package directory to JUnit paths", async () => {
    put("packages/pos/package.json", "{}");
    commitAll();
    put("packages/pos/new.ts", "");
    put("packages/pos/reports/junit.xml", EMPTY_REPORT);
    const { record, uncommitted } = await stampTestRun(
      options({
        cwd: join(root, "packages/pos"),
        report: "reports/junit.xml",
        output: "reports/run.json",
      }),
    );

    expect(uncommitted).toEqual(["packages/pos/new.ts"]);
    expect(record).toMatchObject({ dirty: true, report: { pathPrefix: "packages/pos/" } });
  });

  it("reads the start time and the test directory from a report made by Playwright", async () => {
    put("tests/smoke/cash-sale.test.ts", "// test\n");
    commitAll();
    git("tag", "v1.2.0");
    const text = readFileSync(
      resolve("tests/fixtures/test-docs-cbt/playwright-1.66.0/run.json"),
      "utf8",
    );
    put("reports/smoke/pw.json", text.replaceAll("/work/app", root.replaceAll("\\", "/")));
    const { record } = await stampTestRun(
      options({
        report: "reports/smoke/pw.json",
        format: "playwright",
        output: "reports/smoke/run.json",
        startedAt: null,
        deployedVersion: "v1.2.0",
      }),
    );

    expect(record).toMatchObject({
      startedAt: "2026-12-16T13:06:39.891Z",
      deployedVersion: "v1.2.0",
      report: { path: "pw.json", pathPrefix: "tests/smoke/" },
    });
  });

  it("checks the commit that the deployed version points to", async () => {
    const deployed = commitAll();
    git("tag", "v1.2.0");
    put("a.txt", "a");
    const head = commitAll();
    put("reports/own/junit.xml", EMPTY_REPORT);

    await expect(stampTestRun(options({ deployedVersion: "v1.2.0" }))).rejects.toThrow(
      `v1.2.0 points to ${deployed}, but the tests are checked out at ${head}`,
    );
    await expect(stampTestRun(options({ deployedVersion: "image-7" }))).rejects.toThrow(
      /image-7 is not a tag .* --commit/,
    );
    await expect(
      stampTestRun(options({ deployedVersion: "image-7", commit: deployed })),
    ).rejects.toThrow(/--commit: .* differs from the checked out commit/);
    expect(existsSync(join(root, "reports/own/run-1.json"))).toBe(false);

    const { record } = await stampTestRun(options({ deployedVersion: "image-7", commit: head }));
    expect(record).toMatchObject({ commit: head, deployedVersion: "image-7" });
  });

  it("does not replace the record of an earlier attempt", async () => {
    commitAll();
    put("reports/own/junit.xml", EMPTY_REPORT);
    await stampTestRun(options());

    await expect(stampTestRun(options({ attempt: "2" }))).rejects.toThrow(/already exists/);
    expect(readRecord("reports/own/run-1.json").attempt).toBe(1);
  });

  it.each<[string, Partial<StampOptions>, RegExp]>([
    ["a missing report", { report: "reports/none.xml" }, /none\.xml: cannot read the report/],
    ["a broken report", { report: "reports/own/broken.xml" }, /broken\.xml: unclosed tag/],
    ["a JUnit report without --started-at", { startedAt: null }, /--started-at: is required/],
    ["a start time without a time zone", { startedAt: "2026-12-16T10:00:00" }, /started_at/],
    ["attempt 0", { attempt: "0" }, /--attempt: must be an integer of 1 or more/],
    ["a malformed shard", { shard: "2" }, /--shard: must be index\/total/],
    ["a shard out of range", { shard: "5/4" }, /shard 5\/4 is out of range/],
  ])("writes nothing on %s", async (_label, change, message) => {
    commitAll();
    put("reports/own/junit.xml", EMPTY_REPORT);
    put("reports/own/broken.xml", "<testsuites>");

    await expect(stampTestRun(options(change))).rejects.toThrow(message);
    await expect(stampTestRun(options(change))).rejects.toBeInstanceOf(CbtInputError);
    expect(existsSync(join(root, "reports/own/run-1.json"))).toBe(false);
  });
});

describe("test-docs stamp", () => {
  it("shows the usage in --help and exits 2 when it cannot make the record", () => {
    const help = cli("stamp", "--help");
    expect(help.status, help.stderr).toBe(0);
    expect(help.stdout).toContain("specdojo test-docs stamp --suite scenario --environment ci");

    commitAll();
    const failed = cli(
      ...["stamp", "--suite", "own", "--environment", "ci", "--report", "reports/none.xml"],
      ...["--format", "junit", "--started-at", "2026-12-16T10:00:00Z"],
      ...["--run-id", "1", "--attempt", "1", "--output", "reports/run.json"],
    );
    expect(failed.status).toBe(2);
    expect(failed.stderr).toContain("test-docs stamp: reports/none.xml: cannot read the report");
    expect(existsSync(join(root, "reports/run.json"))).toBe(false);
  });

  it("binds the JUnit XML written by vitest to the inventory collected from it", async () => {
    symlinkSync(resolve("node_modules"), join(root, "node_modules"), "junction");
    put("package.json", '{ "type": "module" }');
    put("vitest.config.mjs", 'export default { test: { include: ["tests/**/*.test.ts"] } };\n');
    put(
      "tests/own/sale.test.ts",
      `import { describe, expect, it } from "vitest";

let runs = 0;

describe("会計の確定", () => {
  it("合計 > 60 円 & 控え", async ({ annotate }) => {
    await annotate("bac-checkout:BAC-01", "req");
  });
  it("必ず失敗する", () => {
    expect(1).toBe(2);
  });
  it.skip("飛ばす試験", () => {});
  it.todo("これから書く試験");
  it("2 回目で通る", { retry: 2 }, () => {
    runs += 1;
    expect(runs).toBe(2);
  });
});
`,
    );
    put("docs/api.md", "---\nspecdojo:\n  id: prj-0001:ifx-api\n---\n\n# API\n");
    put(
      "docs/contracts.md",
      `---
specdojo:
  id: prj-0001:cbt-contracts
---

# 契約一覧

## 1. 契約一覧

### 1.1. 本部 API

| 契約 | 自分か相手か | 階層 | 正本 | 確かめること | 段 | テストの置き場 |
| --- | --- | --- | --- | --- | --- | --- |
| 会計の確定 | 自分 | 振る舞い | [[prj-0001:ifx-api\\|API]] | 成り立つ | 自分の契約のテスト | \`tests/own/\` |
`,
    );
    put(
      "cbt.yaml",
      `kind: cbt-report
version: 1
contracts: docs/contracts.md
documents: [docs/]
test_files: ["tests/**/*.test.ts"]
inventories:
  - path: reports/inventory.json
suites:
  - name: own
    stage: 自分の契約のテスト
    environments: [ci]
    runs: reports/own/
out_dir: reports/cbt/
`,
    );
    const commit = commitAll();

    const collected = cli("collect", "--tool", "vitest", "--output", "reports/inventory.json");
    expect(collected.status, collected.stderr).toBe(0);
    // 失敗するテストを含むため、vitest は 1 で終わる。
    const run = node(vitest, "run", "--reporter=junit", "--outputFile=reports/own/junit.xml");
    expect(run.status, run.stderr).toBe(1);
    const stamped = cli(
      ...["stamp", "--suite", "own", "--environment", "ci", "--report", "reports/own/junit.xml"],
      ...["--format", "junit", "--started-at", "2026-12-16T10:00:00Z"],
      ...["--run-id", "1", "--attempt", "1", "--output", "reports/own/run.json"],
    );
    expect(stamped.status, stamped.stderr).toBe(0);
    expect(stamped.stderr).toContain("wrote: reports/own/run.json\n");
    expect(stamped.stderr).not.toContain("uncommitted");

    const evaluation = await evaluateCbt(root, "cbt.yaml", { commit });
    const [contract] = evaluation.contracts;
    expect(
      contract.outcomes.map((outcome) => [
        outcome.test.titlePath.at(-1),
        outcome.environments[0].result,
      ]),
    ).toEqual([
      ["合計 > 60 円 & 控え", "passed"],
      ["必ず失敗する", "failed"],
      ["飛ばす試験", "skipped"],
      ["これから書く試験", "skipped"],
      ["2 回目で通る", "retry-unknown"],
    ]);
    expect(contract.allPassed).toBe(false);
    // 実行時の annotation は、収集一覧でなくレポートにだけ残る。
    expect(contract.outcomes[0].test.tags).toEqual(["@req:bac-checkout:BAC-01"]);
    expect(
      evaluation.findings.filter((finding) =>
        ["uncollected-test", "uncollected-file", "duplicate-result"].includes(finding.kind),
      ),
    ).toEqual([]);
  }, 90_000);
});
