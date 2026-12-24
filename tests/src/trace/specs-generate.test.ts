import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { Command } from "commander";
import { registerTraceCommands } from "../../../src/trace/command.js";
import { traceTranslator } from "../../../src/trace/messages/index.js";
import { readSpecDocument } from "../../../src/trace/specs-analyze.js";
import { parseSpecTraceConfig } from "../../../src/trace/specs-config.js";
import { DEFAULT_SPEC_FAIL_ON, generateSpecTrace } from "../../../src/trace/specs-generate.js";
import { HandwrittenSectionsError } from "../../../src/trace/specs-handwritten.js";
import { withDefaultLocale } from "../../helpers/default-locale.js";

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
        status: "partial",
        gaps: ["`bes-stock-allocation` に未決事項が 1 件残る"],
      },
      {
        item: "BAC-02",
        specs: ["bes-stock-allocation"],
        status: "partial",
        gaps: ["`bes-stock-allocation` に未決事項が 1 件残る"],
      },
      { item: "BAC-03", specs: [], status: "not-started", gaps: ["対応する仕様がない"] },
    ]);
  });

  it("generates the same document in environments with different default locales", async () => {
    for (const name of ["亜", "一"]) {
      await writeSpec(
        `${name}.md`,
        spec(`specdojo:${name}`, "ready", ["bac-sales"], "`@req:bac-sales:BAC-01`"),
      );
    }

    const ja = await withDefaultLocale("ja", () => run(true));
    const en = await withDefaultLocale("en", () => run(true));

    expect(ja.content).toContain("一");
    expect(ja.content).toBe(en.content);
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

    expect(outcome.view.rows.map((row) => row.status)).toEqual([
      "satisfied",
      "satisfied",
      "satisfied",
    ]);
    expect(outcome.failing).toEqual([]);
  });

  const outFile = () => path.join(root, "out", "trc-requirements-to-specs.md");

  async function writeOut(content: string): Promise<void> {
    await mkdir(path.dirname(outFile()), { recursive: true });
    await writeFile(outFile(), content, "utf8");
  }

  function legacyDocument(purpose: string, gaps: string, history = ""): string {
    return `---\nspecdojo:\n  id: trc-requirements-to-specs\n  type: project\n  status: ready\n---\n\n# トレース\n\n## 1. 目的と適用範囲\n\n${purpose}\n\n## 5. ギャップと対応方針\n\n${gaps}\n${history}`;
  }

  const legacyPurpose = "_TODO_: 対象の要求群・仕様群と対象外（理由付き）を書く。";
  const legacyGaps = `| 対象 | ギャップ | 直す生成元の成果物と直し方 | 解消の判定条件 |
| --- | --- | --- | --- |
| \`bac-sales BAC-03\` | 対応する仕様がない | _TODO_: 直す仕様または要求の文書と直し方を書く | _TODO_: 再生成で解消と判定できる条件を書く |`;

  it("generates the same document with and without a previous version", async () => {
    await writeStandardSpecs();
    const { content: fresh } = await run();

    const regenerated = await run(true);
    await writeFile(outFile(), fresh.replace("status: draft", "status: ready"), "utf8");
    const overEdited = await run();
    await writeFile(
      path.join(root, "trace.yaml"),
      `${configText}purpose: 販売の要求を確かめる。\n`,
    );
    const overOlderPurpose = await run();
    await rm(outFile());
    const afterRemoval = await run();

    expect(regenerated.changed).toBe(false);
    expect(overEdited.content).toBe(fresh);
    expect(overOlderPurpose.content).not.toBe(fresh);
    expect(afterRemoval.content).toBe(overOlderPurpose.content);
  });

  it("writes the purpose, the out-of-scope table and the status from the config", async () => {
    await writeStandardSpecs();
    await writeFile(
      path.join(root, "trace.yaml"),
      `${configText}status: ready\npurpose: |\n  初期リリースの販売の要求を対象とする。\n\n  仕様レビューで使う。\nout_of_scope:\n  - target: 次期リリースの分析\n    reason: 要求が固まっていないため\n`,
      "utf8",
    );

    const { content } = await run();

    expect(content).toContain("\n  status: ready\n");
    expect(content).toContain(
      "\n初期リリースの販売の要求を対象とする。\n\n仕様レビューで使う。\n\n対象外は次のとおり。\n",
    );
    expect(content).toMatch(/\| 次期リリースの分析 +\| 要求が固まっていないため +\|/);
  });

  it("writes default sentences without _TODO_ when the config has no purpose", async () => {
    await writeStandardSpecs();

    const { content } = await run();

    expect(content).toContain("\n  status: draft\n");
    expect(content).toContain(
      "要求文書（`bac-sales`）の要求と、仕様の抽出範囲（`specs`）にある仕様の対応を示す。",
    );
    expect(content).toContain("対象外の指定はない。母集団に入れていない要求項目は");
    expect(content).not.toContain("_TODO_");
  });

  it("lists the reasons of every unsatisfied requirement", async () => {
    await writeStandardSpecs();
    await writeSpec(
      "sf-stock.md",
      spec("specdojo:sf-stock", "draft", ["bac-sales"], "`@req:bac-sales:BAC-02`"),
    );

    const { content } = await run();
    const gaps = content.slice(content.indexOf("## 5. ギャップ\n"));

    expect(gaps).toMatch(
      /\| `bac-sales BAC-01` \| `一部充足` \| `bes-stock-allocation` に未決事項が 1 件残る +\|/,
    );
    expect(gaps).toMatch(
      /\| `bac-sales BAC-02` \| `一部充足` \| `sf-stock` が `ready` でない（`draft`）、`bes-stock-allocation` に未決事項が 1 件残る +\|/,
    );
    expect(gaps).toMatch(/\| `bac-sales BAC-03` \| `未着手` +\| 対応する仕様がない +\|/);
    expect(gaps).toContain(
      "直し方・担当・期限は本書に書かず、プロジェクト登録簿の項目で管理する。",
    );
    expect(content).not.toContain("変更履歴と更新ルール");
  });

  it.each([false, true])(
    "stops without writing when handwritten sections remain (check: %s)",
    async (check) => {
      await writeStandardSpecs();
      const previous = legacyDocument(
        "初期リリースの販売の要求を対象とする。",
        legacyGaps.replace(/_TODO_: 直す[^|]*\|/, "`bes-audit-log` に追記する |"),
        "\n## 6. 変更履歴と更新ルール\n\n- 2026-05-08 初回\n",
      );
      await writeOut(previous);

      const error: unknown = await run(check).catch((cause: unknown) => cause);

      expect(error).toBeInstanceOf(HandwrittenSectionsError);
      const { message } = error as Error;
      expect(message).toMatch(/「目的と適用範囲」.*`purpose`.*`out_of_scope`/);
      expect(message).toMatch(/「ギャップと対応方針」.*登録簿/);
      expect(message).toMatch(/「変更履歴と更新ルール」.*Git/);
      expect(message).toMatch(/`status`（`ready`）/);
      expect(message).toContain("章を消して流し直す");
      expect(await readFile(outFile(), "utf8")).toBe(previous);
    },
  );

  it("names only the sections that still have handwritten content", async () => {
    await writeStandardSpecs();
    await writeOut(legacyDocument("初期リリースの販売の要求を対象とする。", legacyGaps));

    await expect(run()).rejects.toThrow(/^(?=[\s\S]*「目的と適用範囲」)(?![\s\S]*「ギャップと)/);
  });

  it.each([
    ["the gap skeleton", legacyGaps],
    ["no gaps", "なし"],
  ])("overwrites a previous version that only has placeholders (%s)", async (_name, gaps) => {
    await writeStandardSpecs();
    await writeOut(legacyDocument(legacyPurpose, gaps));

    const overLegacy = await run();
    await rm(outFile());

    expect(overLegacy.content).toBe((await run()).content);
  });

  it("exits 2 with the guidance on stderr from the command", async () => {
    await writeStandardSpecs();
    await writeOut(legacyDocument("初期リリースの販売の要求を対象とする。", "なし"));
    const stderr = vi.spyOn(process.stderr, "write").mockReturnValue(true);
    vi.spyOn(process, "cwd").mockReturnValue(root);
    const previousExitCode = process.exitCode;
    try {
      const program = new Command();
      registerTraceCommands(program);
      await program.parseAsync(["trace", "specs", "--config", "trace.yaml", "--check"], {
        from: "user",
      });

      expect(process.exitCode).toBe(2);
      expect(stderr.mock.calls.join("")).toContain("「目的と適用範囲」");
    } finally {
      process.exitCode = previousExitCode;
      vi.restoreAllMocks();
    }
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
  const parse = (text: string) => parseSpecTraceConfig(text, "trace.yaml", traceTranslator());

  it("rejects a config without specs", () => {
    expect(() => parse("requirements:\n  - path: a.md\nout: b.md\n")).toThrow(
      /trace\.yaml: specs: must be a non-empty list/,
    );
  });

  it("rejects an unknown status and an out-of-scope entry without a reason", () => {
    expect(() => parse(`${configText}status: done\n`)).toThrow(
      /trace\.yaml: status: must be one of draft, ready, deprecated/,
    );
    expect(() => parse(`${configText}out_of_scope:\n  - target: 分析\n`)).toThrow(
      /out_of_scope\[0\]\.reason: is required/,
    );
  });
});
