import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { readSpecDocument } from "../../../src/trace/specs-analyze.js";
import { parseSpecTraceConfig } from "../../../src/trace/specs-config.js";
import { DEFAULT_SPEC_FAIL_ON, generateSpecTrace } from "../../../src/trace/specs-generate.js";

const bacDocument = `---
specdojo:
  id: specdojo:bac-sales
  type: spec
  status: draft
---

# 業務受入条件

## 1. 受入条件

### 1.1. BAC-01 現金販売を確定して記録を照合する

### 1.2. BAC-02 在庫不足なら販売を確定しない

### 1.3. BAC-03 監査証跡を 7 年保持する

### 1.4. BAC-04 次期リリースの分析
`;

function spec(id: string, status: string, satisfies: string[], body: string): string {
  const relations =
    satisfies.length === 0
      ? ""
      : `  relations:\n    satisfies:\n${satisfies.map((entry) => `      - ${entry}\n`).join("")}`;
  return `---\nspecdojo:\n  id: ${id}\n  type: spec\n  status: ${status}\n${relations}---\n\n# ${id}\n\n${body}\n`;
}

const configText = `requirements:
  - path: req/bac-sales.md
    items: [BAC-01, BAC-02, BAC-03]
specs:
  - specs
out: out/trc-requirements-to-specs.md
context:
  生成元の版: "\`main\` の \`7c41e9d\`"
`;

describe("generateSpecTrace", () => {
  let root: string;

  beforeEach(async () => {
    root = await mkdtemp(path.join(tmpdir(), "specdojo-trace-specs-"));
    await mkdir(path.join(root, "req"), { recursive: true });
    await mkdir(path.join(root, "specs", "bes"), { recursive: true });
    await writeFile(path.join(root, "req", "bac-sales.md"), bacDocument, "utf8");
    await writeFile(path.join(root, "trace.yaml"), configText, "utf8");
  });

  afterEach(async () => {
    await rm(root, { recursive: true, force: true });
  });

  async function writeSpec(relative: string, content: string): Promise<void> {
    await writeFile(path.join(root, "specs", relative), content, "utf8");
  }

  async function writeStandardSpecs(): Promise<void> {
    await writeSpec(
      "sf-pos-checkout.md",
      spec(
        "specdojo:sf-pos-checkout",
        "ready",
        ["bac-sales"],
        "充足する要求: `@req:bac-sales:BAC-01`",
      ),
    );
    await writeSpec(
      "bes/bes-stock-allocation.md",
      spec(
        "specdojo:bes-stock-allocation",
        "ready",
        ["specdojo:bac-sales"],
        "- `@req:bac-sales:BAC-01`\n- `@req:bac-sales:BAC-02`\n\n_UNDECIDED_: 再送条件",
      ),
    );
    await writeSpec(
      "bes/bes-product-master.md",
      spec("specdojo:bes-product-master", "draft", [], "商品マスタ"),
    );
  }

  function run(check = false) {
    return generateSpecTrace({
      root,
      configPath: "trace.yaml",
      check,
      failOn: DEFAULT_SPEC_FAIL_ON,
    });
  }

  it("maps population items to specs through relations.satisfies and @req item references", async () => {
    await writeStandardSpecs();

    const outcome = await run();

    expect(
      outcome.view.rows.map((row) => ({
        item: row.item.itemId,
        specs: row.specs.map((entry) => entry.docId),
        status: row.status,
        gaps: row.gaps,
      })),
    ).toEqual([
      {
        item: "BAC-01",
        specs: ["bes-stock-allocation", "sf-pos-checkout"],
        status: "一部充足",
        gaps: ["`bes-stock-allocation` に未決事項が 1 件残る"],
      },
      {
        item: "BAC-02",
        specs: ["bes-stock-allocation"],
        status: "一部充足",
        gaps: ["`bes-stock-allocation` に未決事項が 1 件残る"],
      },
      { item: "BAC-03", specs: [], status: "未着手", gaps: ["対応する仕様がない"] },
    ]);
  });

  it("writes the trace document with the matrix, unmapped specs and summary", async () => {
    await writeStandardSpecs();

    await run();
    const written = await readFile(path.join(root, "out", "trc-requirements-to-specs.md"), "utf8");

    expect(written).toContain("rulebook: specdojo:trc-requirements-to-specs-rulebook");
    expect(written).toContain("    - specdojo:bac-sales\n");
    expect(written).toMatch(
      /\| `bac-sales BAC-03` +\| 監査証跡を 7 年保持する +\| なし +\| `未着手` +\|/,
    );
    expect(written).toMatch(/\| bes-product-master +\| 空 +\|/);
    expect(written).toMatch(/\| `一部充足` \| 2 +\|/);
    expect(written).toContain("`specdojo trace specs --config trace.yaml`");
  });

  it("reports unsatisfied requirements and unknown ids as failing findings", async () => {
    await writeStandardSpecs();
    await writeSpec(
      "sf-discount-apply.md",
      spec(
        "specdojo:sf-discount-apply",
        "ready",
        ["bac-sales", "bac-missing"],
        "`@req:bac-sales:BAC-09`",
      ),
    );

    const outcome = await run();

    expect(outcome.failing.map((finding) => [finding.kind, finding.message])).toEqual([
      [
        "unknown-id",
        "`sf-discount-apply` の `relations.satisfies` が存在しない要求 `bac-missing` を指す",
      ],
      ["unknown-id", "`sf-discount-apply` の本文の `@req:bac-sales:BAC-09` が存在しない要求を指す"],
      ["unsatisfied", "要求 `bac-sales BAC-03` に対応する仕様がない"],
    ]);
  });

  it("warns about undeclared relations, document-only declarations and out-of-population items", async () => {
    await writeSpec("sf-a.md", spec("specdojo:sf-a", "ready", [], "`@req:bac-sales:BAC-01`"));
    await writeSpec("sf-b.md", spec("specdojo:sf-b", "ready", ["bac-sales"], "項目 ID なし"));
    await writeSpec(
      "sf-c.md",
      spec("specdojo:sf-c", "ready", ["bac-sales"], "`@req:bac-sales:BAC-04`"),
    );

    const outcome = await run();
    const warnings = outcome.view.findings
      .filter((finding) => !outcome.failing.includes(finding))
      .map((finding) => `${finding.kind} ${finding.location}`);

    expect(warnings).toEqual([
      "undeclared-relation specs/sf-a.md",
      "unmapped-spec specs/sf-a.md",
      "document-only specs/sf-b.md",
      "unmapped-spec specs/sf-b.md",
      "out-of-population specs/sf-c.md",
      "unmapped-spec specs/sf-c.md",
    ]);
    expect(outcome.view.unmapped.map((entry) => [entry.spec.docId, entry.gap])).toEqual([
      ["sf-a", "`relations.satisfies` が空で、どの要求を充足するか不明"],
      ["sf-b", "本文に充足する要求の項目 ID を書いていない（`bac-sales`）"],
      ["sf-c", "宣言した要求が母集団の要求項目に対応しない"],
    ]);
  });

  it("marks a requirement satisfied when every spec is ready without open markers", async () => {
    await writeSpec(
      "sf-all.md",
      spec(
        "specdojo:sf-all",
        "ready",
        ["bac-sales"],
        "`@req:bac-sales:BAC-01` `@req:bac-sales:BAC-02` `@req:bac-sales:BAC-03`",
      ),
    );

    const outcome = await run();

    expect(outcome.view.rows.map((row) => row.status)).toEqual(["充足", "充足", "充足"]);
    expect(outcome.failing).toEqual([]);
  });

  it("keeps the handwritten sections and reports no change on --check after regeneration", async () => {
    await writeStandardSpecs();
    await run();
    const outPath = path.join(root, "out", "trc-requirements-to-specs.md");
    const generated = await readFile(outPath, "utf8");
    const edited = generated
      .replace(
        "_TODO_: 対象の要求群・仕様群と対象外（理由付き）を書く。",
        "初期リリースの販売の要求を対象とする。",
      )
      .replace("status: draft", "status: ready");
    await writeFile(outPath, edited, "utf8");

    const outcome = await run(true);

    expect(outcome.changed).toBe(false);
    expect(outcome.content).toContain("初期リリースの販売の要求を対象とする。");
    expect(outcome.content).toContain("status: ready");
  });

  it("reports an outdated document on --check without writing it", async () => {
    await writeStandardSpecs();
    await run();
    await writeSpec(
      "sf-audit.md",
      spec("specdojo:sf-audit", "draft", ["bac-sales"], "`@req:bac-sales:BAC-03`"),
    );
    const outPath = path.join(root, "out", "trc-requirements-to-specs.md");
    const before = await readFile(outPath, "utf8");

    const outcome = await run(true);

    expect(outcome.changed).toBe(true);
    expect(await readFile(outPath, "utf8")).toBe(before);
  });
});

describe("readSpecDocument", () => {
  it("ignores @req references in fenced code and skips files without specdojo.id", () => {
    const content = spec(
      "prj-0001:bes-x",
      "draft",
      ["bac-sales"],
      "`@req:bac-sales:BAC-01`\n\n```text\n`@req:bac-sales:BAC-02`\n```\n",
    );

    expect(readSpecDocument(content, "x.md")?.itemRefs).toEqual([
      { docId: "bac-sales", itemId: "BAC-01" },
    ]);
    expect(readSpecDocument("# no frontmatter\n", "y.md")).toBeNull();
  });
});

describe("parseSpecTraceConfig", () => {
  it("rejects a config without specs", () => {
    expect(() =>
      parseSpecTraceConfig("requirements:\n  - path: a.md\nout: b.md\n", "trace.yaml"),
    ).toThrow(/trace\.yaml: specs: must be a non-empty list/);
  });
});
