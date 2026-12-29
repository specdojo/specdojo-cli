import { afterEach, describe, expect, it, vi } from "vitest";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { load } from "js-yaml";
import { lint } from "markdownlint/sync";
import { globFilesSync } from "../../../packages/docs-lint/src/glob-files.js";
import { buildValidator, formatErrors } from "../../helpers/schema.js";
import { specdojoRootDir } from "../../../src/shared/specdojo-config.js";
import { flattenTemplateFrontmatter } from "../../../src/docs/template-frontmatter.js";
import { parseTableCells } from "../../../src/register/core.js";
import { assertStatusAllowedForType } from "../../../src/register/item.js";
import {
  type RegisterAddFields,
  PJR_ID_RE,
  type PjrItem,
  type RegisterPaths,
  buildRegisterItemContent,
  extractTableHeading,
  findMarkdownReferenceFiles,
  generatePjrId,
  generateDerivedViewFiles,
  injectRegisterRows,
  injectViewSlots,
  loadRegisterItems,
  parsePjrIndex,
  parseTicketFilename,
  planRegisterItem,
  planRenumber,
  planRetopic,
  renumberPjrItem,
  renumberReferences,
  renumberTicketContent,
  ticketTopicFromFilename,
  updateTicketFrontmatterStatus,
  updateTicketStatusForItem,
} from "../../../src/register/register.js";

// 章番号アンカーと見出し流用が言語非依存であることを固定する。
// 見出し文言・列名を英語にしても、章 1 を登録項目一覧として解釈できることを検証する。
const EN_PJR_INDEX = [
  "# Project Register",
  "",
  "## 1. Registered Items",
  "",
  "<!-- prettier-ignore -->",
  "| ID | Status | Title | Description | Type | Priority | Owner | Registered | Due | Completed | Conclusion | Ticket |",
  "| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |",
  "| PJR-0001 | open | first | desc | todo | high | ARC | 2026-01-01 | 2026-01-01 | - | - | - |",
  "",
  "## 2. Derived Views",
  "",
  "| ID | should-not | be | parsed | x | x | x | x | x | x | x | x |",
].join("\n");

function extractFrontmatter(content: string, filePath: string): string {
  const match = content.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!match) throw new Error(`frontmatter が見つかりません: ${filePath}`);
  return match[1];
}

function applySubstitutions(text: string, subs: Array<[string, string]>): string {
  return subs.reduce((acc, [from, to]) => acc.replaceAll(from, to), text);
}

function markdownlintErrors(content: string): unknown[] {
  const parsed = load(readFileSync(join(specdojoRootDir(), ".markdownlint.yaml"), "utf8"));
  const config =
    typeof parsed === "object" && parsed !== null ? (parsed as Record<string, unknown>) : {};
  const results = lint({
    strings: { generated: content },
    config,
  });
  return results.generated ?? [];
}

// register add が生成するファイルのプレースホルダと同じ置換ルール
const PJR_SUBSTITUTIONS: Array<[string, string]> = [
  ["_PJR_DOCUMENT_ID_", "prj-test-0001:pjr-0001-sample-topic"],
  ["_PROJECT_ID_", "prj-test-0001"],
];

const PJR_FILES = globFilesSync("docs/ja/specdojo/templates/pjr-*-template.md");

const DEFAULT_ADD_FIELDS: RegisterAddFields = {
  type: "todo",
  title: "登録項目",
  description: "_TODO_",
  priority: "medium",
  status: "open",
  owner: "_TODO_",
  registeredAt: "2026-08-09T12:00:00Z",
  due: "_TODO_",
  completedAt: "-",
  conclusion: "-",
};

describe("findMarkdownReferenceFiles — 参照更新対象の列挙", () => {
  it("docs/ja の Markdown を絶対パスの辞書順で返し generated と隠し項目を除く", () => {
    const root = mkdtempSync(join(tmpdir(), "specdojo-reference-files-"));
    try {
      const files = ["docs/ja/z.md", "docs/ja/nested/a.md"];
      for (const file of [
        ...files,
        "docs/ja/generated/ignored.md",
        "docs/ja/nested/generated/ignored.md",
        "docs/ja/.hidden/ignored.md",
      ]) {
        mkdirSync(join(root, file, ".."), { recursive: true });
        writeFileSync(join(root, file), "# test\n", "utf8");
      }
      writeFileSync(join(root, "docs/ja/nested/not-markdown.txt"), "test\n", "utf8");

      expect(findMarkdownReferenceFiles(root)).toEqual(
        files.map((file) => join(root, file)).sort((left, right) => left.localeCompare(right)),
      );
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it.each([
    ["docs/ja/projects/prj-0001", []],
    ["docs/en/projects/prj-0001", ["docs/en/product/a.md", "docs/en/projects/prj-0001/a.md"]],
    ["projects/prj-0001", ["projects/prj-0001/a.md"]],
    ["../outside", []],
  ])("base_path が %s の project では、その置き場の言語の階層も対象にする", (basePath, added) => {
    const root = mkdtempSync(join(tmpdir(), "specdojo-reference-files-"));
    try {
      for (const file of [
        "docs/ja/a.md",
        "docs/en/product/a.md",
        "docs/en/projects/prj-0001/a.md",
        "projects/prj-0001/a.md",
        "README.md",
      ]) {
        mkdirSync(join(root, file, ".."), { recursive: true });
        writeFileSync(join(root, file), "# test\n", "utf8");
      }
      mkdirSync(join(root, ".specdojo"));
      writeFileSync(
        join(root, ".specdojo/specdojo.config.json"),
        JSON.stringify({ version: 1, projects: { "prj-0001": { base_path: basePath } } }),
        "utf8",
      );

      expect(findMarkdownReferenceFiles(root).sort()).toEqual(
        ["docs/ja/a.md", ...added].map((file) => join(root, file)).sort(),
      );
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});

describe("PJR-ID の乱数衝突救済", () => {
  it("既存 ID またはブロックリストに衝突した候補は再抽選する", () => {
    const candidates = ["PJR-0001", "PJR-DAMN", "PJR-AB12"];
    let index = 0;

    expect(generatePjrId(["PJR-0001"], () => candidates[index++])).toBe("PJR-AB12");
  });

  it("作成時に既存 ID を明示した場合は書き込み前に拒否する", () => {
    expect(() =>
      planRegisterItem({
        existingIds: ["PJR-AB12"],
        explicitId: "PJR-AB12",
        fields: DEFAULT_ADD_FIELDS,
        topic: "sample",
      }),
    ).toThrow(/ID already exists in the project register: PJR-AB12/);
  });

  it("採番済み ID を避けた個票ファイル名を返す", () => {
    const result = planRegisterItem({
      existingIds: ["PJR-0001"],
      fields: DEFAULT_ADD_FIELDS,
      topic: "sample",
    });

    expect(result.assignedId).toMatch(PJR_ID_RE);
    expect(result.assignedId).not.toBe("PJR-0001");
    expect(result.ticketFilename).toBe(`${result.assignedId.toLowerCase()}-sample.md`);
  });

  it("採番後の個票ファイル名が読み取りの拒否に当たるときは当たらない ID を引き直す", () => {
    const deny = {
      provider: "claude" as const,
      source: ".claude/settings.json",
      pattern: "./**/*key*",
    };
    const candidates = ["PJR-KEY1", "PJR-AB12"];
    let index = 0;

    const result = planRegisterItem({
      existingIds: [],
      fields: DEFAULT_ADD_FIELDS,
      topic: "sample",
      findReadDeny: (filename) => (filename.includes("key") ? deny : undefined),
      nextCandidate: () => candidates[index++] ?? "",
    });

    expect(result).toEqual({
      assignedId: "PJR-AB12",
      ticketFilename: "pjr-ab12-sample.md",
    });
  });

  it("引き直しても読み取りの拒否に当たるときは止めずに未使用 ID と拒否規則を返す", () => {
    const deny = {
      provider: "claude" as const,
      source: ".claude/settings.json",
      pattern: "./**/*key*",
    };
    const candidates = ["PJR-0001", "PJR-KEY1", "PJR-KEY2"];
    let index = 0;

    const result = planRegisterItem({
      existingIds: ["PJR-0001"],
      fields: DEFAULT_ADD_FIELDS,
      topic: "sample",
      findReadDeny: (filename) => (filename.includes("key") ? deny : undefined),
      nextCandidate: () => candidates[index++] ?? "",
      maxAttempts: 4,
    });

    expect(result).toEqual({
      assignedId: "PJR-KEY1",
      ticketFilename: "pjr-key1-sample.md",
      readDeny: deny,
    });
  });

  it("明示した ID が読み取りの拒否に当たるときは引き直さず拒否規則を返す", () => {
    const deny = {
      provider: "claude" as const,
      source: ".claude/settings.json",
      pattern: "./**/*key*",
    };
    let draws = 0;

    const result = planRegisterItem({
      existingIds: [],
      explicitId: "PJR-KEY1",
      fields: DEFAULT_ADD_FIELDS,
      topic: "sample",
      findReadDeny: (filename) => (filename.includes("key") ? deny : undefined),
      nextCandidate: () => {
        draws += 1;
        return "PJR-AB12";
      },
    });

    expect(draws).toBe(0);
    expect(result).toEqual({
      assignedId: "PJR-KEY1",
      ticketFilename: "pjr-key1-sample.md",
      readDeny: deny,
    });
  });
});

describe("handoff の状態の制限", () => {
  it("handoff を open 以外・done 以外の状態で起票しようとすると書き込み前に拒否する", () => {
    expect(() =>
      planRegisterItem({
        existingIds: [],
        fields: { ...DEFAULT_ADD_FIELDS, type: "handoff", status: "in-progress" },
        topic: "sample",
      }),
    ).toThrow(/Item type "handoff" allows only: open, done/);
  });

  it("handoff を open で起票できる", () => {
    const result = planRegisterItem({
      existingIds: [],
      fields: { ...DEFAULT_ADD_FIELDS, type: "handoff", status: "open" },
      topic: "sample",
    });

    expect(result.ticketFilename).toBe(`${result.assignedId.toLowerCase()}-sample.md`);
  });

  it("handoff の open と done は許し、それ以外の状態への変更を拒否する", () => {
    expect(() => assertStatusAllowedForType("handoff", "open", "PJR-AB12")).not.toThrow();
    expect(() => assertStatusAllowedForType("handoff", "done", "PJR-AB12")).not.toThrow();
    expect(() => assertStatusAllowedForType("handoff", "review", "PJR-AB12")).toThrow(
      /Cannot set PJR-AB12 to "review": item type "handoff" only allows status "open" or "done"/,
    );
    expect(() => assertStatusAllowedForType("handoff", "decided", "PJR-AB12")).toThrow(
      /item type "handoff"/,
    );
  });

  it("状態の制限がない種類はすべての状態を許す", () => {
    expect(() => assertStatusAllowedForType("todo", "waiting")).not.toThrow();
  });

  it("schema は handoff の open / done 以外の状態を拒否する", () => {
    const validator = buildValidator(
      "docs/specdojo/schemas/v1/register-item-frontmatter.schema.yaml",
    );
    const base = {
      id: "prj-test-0001:pjr-ab12-sample",
      type: "project",
      status: "draft",
      rulebook: "specdojo:pjr-rulebook",
      part_of: ["prj-test-0001:pjr-index"],
      item_type: "handoff",
      priority: "medium",
    };

    expect(validator({ specdojo: { ...base, item_status: "open" } })).toBe(true);
    expect(
      validator({
        specdojo: { ...base, item_status: "done", completed_at: "2026-11-23T00:00:00Z" },
      }),
      formatErrors(validator.errors),
    ).toBe(true);
    expect(validator({ specdojo: { ...base, item_status: "waiting" } })).toBe(false);
  });
});

describe("register add — pjr テンプレート frontmatter スキーマ適合検証", () => {
  it.each(PJR_FILES)(
    "%s の生成物 frontmatter が deliverable-frontmatter スキーマに適合する",
    (filePath) => {
      const validator = buildValidator(
        "docs/specdojo/schemas/v1/deliverable-frontmatter.schema.yaml",
      );
      const raw = readFileSync(resolve(filePath), "utf8");
      // テンプレート自身の frontmatter ではなく、生成物形（frontmatter_template を
      // 展開した出力 Frontmatter）を検証する。register が実際に生成する形に一致する。
      const flattened = flattenTemplateFrontmatter(raw);
      const data = load(
        applySubstitutions(extractFrontmatter(flattened, filePath), PJR_SUBSTITUTIONS),
      ) as Record<string, unknown>;

      expect(validator(data), formatErrors(validator.errors)).toBe(true);
      if (raw.includes("_PJR_DOCUMENT_ID_")) {
        expect(data).toMatchObject({
          specdojo: {
            id: "prj-test-0001:pjr-0001-sample-topic",
            part_of: ["prj-test-0001:pjr-index"],
          },
        });
        expect(flattened).not.toContain("## 1. 基本情報");
      }
    },
  );

  it("テンプレートに finding コメントがあっても生成した個票へ複製しない", () => {
    const dir = mkdtempSync(join(tmpdir(), "specdojo-register-finding-"));
    const templatePath = join(dir, "pjr-todo-template.md");
    try {
      writeFileSync(
        templatePath,
        [
          "---",
          "specdojo:",
          "  id: specdojo:pjr-todo-template",
          "  type: template",
          "  status: draft",
          "  frontmatter_template:",
          "    specdojo:",
          "      id: _PJR_DOCUMENT_ID_",
          "      type: project",
          "      status: draft",
          "      rulebook: specdojo:pjr-rulebook",
          "      item_type: todo",
          "---",
          "",
          "<!-- specdojo:finding id=F001 severity=major rule=vp-test line=1 複製しない -->",
          "",
          "# _PJR-XXXX_ _TODO_TITLE_",
          "",
          "## 1. 概要",
          "",
          "_TODO_: 概要を記載する。",
          "",
        ].join("\n"),
        "utf8",
      );

      const content = buildRegisterItemContent({
        projectId: "prj-test-0001",
        displayId: "PJR-AB12",
        topic: "finding-copy",
        fields: DEFAULT_ADD_FIELDS,
        templatePath,
      });

      expect(content).not.toContain("specdojo:finding");
      expect(content).toContain("# PJR-AB12 登録項目");
      expect(content).toContain("id: prj-test-0001:pjr-ab12-finding-copy");
      expect(markdownlintErrors(content)).toEqual([]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("parsePjrIndex — 章番号アンカーの言語非依存", () => {
  it("見出し文言が英語でも章 1 のテーブルを解釈する", () => {
    const items = parsePjrIndex(EN_PJR_INDEX, "UTC");

    expect(items).toHaveLength(1);
    expect(items[0].id).toBe("PJR-0001");
    expect(items[0].status).toBe("open");
    expect(items[0].owner).toBe("ARC");
    // 登録日列（Owner と Due の間）を正しい位置から読み取り、暦日へ 21:00 を補って日時にする。
    expect(items[0].registeredAt).toBe("2026-01-01T21:00:00Z");
    expect(items[0].due).toBe("2026-01-01");
  });

  it("章 2 以降のテーブル行は解釈しない", () => {
    const items = parsePjrIndex(EN_PJR_INDEX, "UTC");

    expect(items.map((it) => it.id)).toEqual(["PJR-0001"]);
  });

  it("生成時に付与されたコードスパンを保持して読み戻す", () => {
    const content = EN_PJR_INDEX.replace(
      "| PJR-0001 | open | first | desc | todo | high | ARC |",
      "| PJR-0001 | open | `prefix-<term>-suffix` | `dct-<domain>`.yaml | todo | high | ARC |",
    );

    const [item] = parsePjrIndex(content, "UTC");

    expect(item.title).toBe("`prefix-<term>-suffix`");
    expect(item.description).toBe("`dct-<domain>`.yaml");
  });
});

describe("extractTableHeading — 見出し行を pjr-index から採用", () => {
  it("章 1 テーブルの見出し行と区切り行を返す", () => {
    const heading = extractTableHeading(EN_PJR_INDEX);

    expect(heading.header).toBe(
      "| ID | Status | Title | Description | Type | Priority | Owner | Registered | Due | Completed | Conclusion | Ticket |",
    );
    expect(heading.separator).toBe(
      "| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |",
    );
  });

  it("登録項目一覧テーブルが無い場合は文脈付きで失敗する", () => {
    const content = "# Project Register\n\n## 1. Registered Items\n\n本文のみ\n";

    expect(() => extractTableHeading(content)).toThrow(
      /header row not found in the register list source/,
    );
  });
});

describe("injectRegisterRows — 一覧 template へ行を差し込む", () => {
  it("章 1 テーブルの区切り行直後へ行を挿入し、後続の章を保持する", () => {
    const rows = ["| PJR-0002 | open | b |", "| PJR-0003 | open | c |"];

    const actual = injectRegisterRows(EN_PJR_INDEX, rows);

    const lines = actual.split("\n");
    const separatorIndex = lines.findIndex((line) => /^\|\s*---/.test(line));
    expect(lines.slice(separatorIndex + 1, separatorIndex + 3)).toEqual(rows);
    expect(actual).toContain("## 2. Derived Views");
  });

  it("行が空でもテーブル構造を壊さない", () => {
    const actual = injectRegisterRows(EN_PJR_INDEX, []);

    expect(actual).toBe(EN_PJR_INDEX);
  });

  it("章 1 のテーブルが無い template は文脈付きで失敗する", () => {
    const content = "# Project Register\n\n## 1. Registered Items\n\n本文のみ\n";

    expect(() => injectRegisterRows(content, ["| PJR-0001 |"])).toThrow(
      /Register table not found in template: pjr-index-template.md/,
    );
  });
});

describe("injectViewSlots — 派生ビュー template の slot 差し込み", () => {
  it("slot 行を周囲の空行を保ったまま置換する", () => {
    const template = "# View\n\n## 1. 状態別\n\n<!-- specdojo:view-slot=by-status -->\n";

    const actual = injectViewSlots(template, { "by-status": "### 1.1. open\n\n| a |" });

    expect(actual).toBe("# View\n\n## 1. 状態別\n\n### 1.1. open\n\n| a |\n");
  });

  it("template に無い slot を指定すると失敗する", () => {
    const template = "# View\n\n<!-- specdojo:view-slot=table -->\n";

    expect(() => injectViewSlots(template, { table: "x", missing: "y" })).toThrow(
      /View-slot not found in template: missing/,
    );
  });

  it("template の未知 slot は失敗する", () => {
    const template = "# View\n\n<!-- specdojo:view-slot=unknown -->\n";

    expect(() => injectViewSlots(template, { table: "x" })).toThrow(
      /Unknown view-slot in template: unknown/,
    );
  });
});

describe("parseTicketFilename — 個票セルからファイル名を取り出す", () => {
  it("相対リンクセルからファイル名を返す", () => {
    const cell = "[pjr-0001-auth-boundary](./pjr-0001-auth-boundary.md)";

    expect(parseTicketFilename(cell)).toBe("pjr-0001-auth-boundary.md");
  });

  it("個票なし（`-`）は undefined を返す", () => {
    expect(parseTicketFilename("-")).toBeUndefined();
  });
});

describe("updateTicketFrontmatterStatus — 個票 Frontmatter の status 書き換え", () => {
  const ticket = (status: string): string =>
    [
      "---",
      "specdojo:",
      "  id: prj-0001:pjr-0001-topic",
      "  type: project",
      `  status: ${status}`,
      "  rulebook: specdojo:pjr-rulebook",
      "---",
      "",
      "# PJR-0001 タイトル",
      "",
      "本文",
      "",
    ].join("\n");

  it("draft を ready へ書き換え、本文を保持する", () => {
    const result = updateTicketFrontmatterStatus(ticket("draft"), "ready");

    expect(result.changed).toBe(true);
    expect(result.content).toContain("  status: ready");
    expect(result.content).not.toContain("  status: draft");
    expect(result.content).toContain("# PJR-0001 タイトル");
  });

  it("既に目的の status なら changed=false で内容を変えない", () => {
    const input = ticket("ready");
    const result = updateTicketFrontmatterStatus(input, "ready");

    expect(result.changed).toBe(false);
    expect(result.content).toBe(input);
  });

  it("frontmatter が無い場合は文脈付きで失敗する", () => {
    expect(() => updateTicketFrontmatterStatus("# 見出しのみ\n", "ready")).toThrow(
      /frontmatter not found/,
    );
  });
});

describe("updateTicketStatusForItem — close / reject に伴う個票 status 遷移", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  const makeItem = (ticketCell: string): PjrItem => ({
    id: "PJR-0001",
    status: "done",
    title: "t",
    description: "d",
    type: "todo",
    priority: "medium",
    owner: "ARC",
    registeredAt: "_TODO_",
    due: "-",
    completedAt: "2026-07-26T12:00:00Z",
    conclusion: "-",
    ticket: ticketCell,
  });

  const buildTicket = (status: string, body: string): string =>
    [
      "---",
      "specdojo:",
      "  id: prj-0001:pjr-0001-topic",
      "  type: project",
      `  status: ${status}`,
      "  rulebook: specdojo:pjr-rulebook",
      "---",
      "",
      "# PJR-0001 タイトル",
      "",
      body,
      "",
    ].join("\n");

  const withTempRepo = (fn: (paths: RegisterPaths, ticketPath: string) => void): void => {
    const dir = mkdtempSync(join(tmpdir(), "specdojo-ticket-"));
    try {
      const paths: RegisterPaths = {
        projectId: "prj-0001",
        projectRegisterPath: dir,
        pjrIndexPath: join(dir, "pjr-index.md"),
        generatedPath: join(dir, "generated"),
        controlsGeneratedPath: join(dir, "generated"),
        registerDateTimeZone: "UTC",
      };
      const ticketPath = join(dir, "pjr-0001-topic.md");
      fn(paths, ticketPath);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  };

  it("close 相当: 必須節に _TODO_ が無ければ ready へ昇格する", () => {
    withTempRepo((paths, ticketPath) => {
      writeFileSync(ticketPath, buildTicket("draft", "対応結果を記述済み"), "utf8");
      const item = makeItem("[pjr-0001-topic](./pjr-0001-topic.md)");

      updateTicketStatusForItem({ paths, item, targetStatus: "ready", dryRun: false });

      expect(readFileSync(ticketPath, "utf8")).toContain("  status: ready");
    });
  });

  it("警告: 本文に _TODO_ が残る場合は ready へ昇格せず draft を保つ", () => {
    withTempRepo((paths, ticketPath) => {
      const original = buildTicket("draft", "対応結果: _TODO_");
      writeFileSync(ticketPath, original, "utf8");
      const item = makeItem("[pjr-0001-topic](./pjr-0001-topic.md)");
      const stdout = vi.spyOn(process.stdout, "write").mockReturnValue(true);

      updateTicketStatusForItem({ paths, item, targetStatus: "ready", dryRun: false });

      expect(readFileSync(ticketPath, "utf8")).toBe(original);
      const warned = stdout.mock.calls.some((call) =>
        String(call[0]).includes("unresolved _TODO_"),
      );
      expect(warned).toBe(true);
    });
  });

  it.each([
    ["インラインコード", "プレースホルダ記法 `_TODO_` を説明する。"],
    ["バッククォートのフェンスコード", "```md\n_TODO_\n```"],
    ["チルダのフェンスコード", "~~~md\n_TODO_\n~~~"],
  ])("close 相当: %s 内の _TODO_ は無視して ready へ昇格する", (_label, body) => {
    withTempRepo((paths, ticketPath) => {
      writeFileSync(ticketPath, buildTicket("draft", body), "utf8");
      const item = makeItem("[pjr-0001-topic](./pjr-0001-topic.md)");

      updateTicketStatusForItem({ paths, item, targetStatus: "ready", dryRun: false });

      expect(readFileSync(ticketPath, "utf8")).toContain("  status: ready");
    });
  });

  it("警告: コード範囲の外にも _TODO_ が残る場合は draft を保つ", () => {
    withTempRepo((paths, ticketPath) => {
      const original = buildTicket("draft", "記法 `_TODO_` の説明。\n\n対応結果: _TODO_");
      writeFileSync(ticketPath, original, "utf8");
      const item = makeItem("[pjr-0001-topic](./pjr-0001-topic.md)");

      updateTicketStatusForItem({ paths, item, targetStatus: "ready", dryRun: false });

      expect(readFileSync(ticketPath, "utf8")).toBe(original);
    });
  });

  it("reject 相当: _TODO_ が残っていても deprecated へ更新する", () => {
    withTempRepo((paths, ticketPath) => {
      writeFileSync(ticketPath, buildTicket("draft", "対応結果: _TODO_"), "utf8");
      const item = makeItem("[pjr-0001-topic](./pjr-0001-topic.md)");

      updateTicketStatusForItem({ paths, item, targetStatus: "deprecated", dryRun: false });

      expect(readFileSync(ticketPath, "utf8")).toContain("  status: deprecated");
    });
  });

  it("個票なし（個票列が `-`）はエラーにならず何も書き換えない", () => {
    withTempRepo((paths) => {
      const item = makeItem("-");

      expect(() =>
        updateTicketStatusForItem({ paths, item, targetStatus: "ready", dryRun: false }),
      ).not.toThrow();
    });
  });

  it("dry-run では個票を書き換えず、変更予定を表示する", () => {
    withTempRepo((paths, ticketPath) => {
      const original = buildTicket("draft", "対応結果を記述済み");
      writeFileSync(ticketPath, original, "utf8");
      const item = makeItem("[pjr-0001-topic](./pjr-0001-topic.md)");
      const stdout = vi.spyOn(process.stdout, "write").mockReturnValue(true);

      updateTicketStatusForItem({ paths, item, targetStatus: "ready", dryRun: true });

      expect(readFileSync(ticketPath, "utf8")).toBe(original);
      const previewed = stdout.mock.calls.some((call) =>
        String(call[0]).includes("Would update ticket status → ready"),
      );
      expect(previewed).toBe(true);
    });
  });
});

describe("loadRegisterItems — 個票正本と未移行行の解決", () => {
  const buildIndex = (rows: string[]): string =>
    [
      "# Project Register",
      "",
      "## 1. Registered Items",
      "",
      "<!-- prettier-ignore -->",
      "| ID | Status | Title | Description | Type | Priority | Owner | Registered | Due | Completed | Conclusion | Ticket |",
      "| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |",
      ...rows,
      "",
    ].join("\n");

  const buildTicket = (id: string, extraFields: string[]): string =>
    [
      "---",
      "specdojo:",
      `  id: prj-0001:${id.toLowerCase()}-topic`,
      "  type: project",
      "  status: draft",
      "  rulebook: specdojo:pjr-rulebook",
      "  item_type: todo",
      ...extraFields.map((line) => `  ${line}`),
      "---",
      "",
      `# ${id} 個票のタイトル`,
      "",
      "## 1. 概要",
      "",
      "個票本文の説明。",
      "",
    ].join("\n");

  const withRegisterDir = (fn: (paths: RegisterPaths, dir: string) => void): void => {
    const dir = mkdtempSync(join(tmpdir(), "specdojo-register-load-"));
    try {
      const paths: RegisterPaths = {
        projectId: "prj-0001",
        projectRegisterPath: dir,
        pjrIndexPath: join(dir, "pjr-index.md"),
        generatedPath: join(dir, "generated"),
        controlsGeneratedPath: join(dir, "generated"),
        registerDateTimeZone: "UTC",
      };
      fn(paths, dir);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  };

  it("登録項目フィールドを持つ個票を正本として採用し、pjr-index の行より優先する", () => {
    withRegisterDir((paths, dir) => {
      writeFileSync(
        join(dir, "pjr-ab12-topic.md"),
        buildTicket("PJR-AB12", [
          "item_status: review",
          "priority: high",
          "owner: ARC",
          'registered_at: "2026-08-01T12:00:00Z"',
        ]),
        "utf8",
      );
      writeFileSync(
        paths.pjrIndexPath,
        buildIndex([
          "| PJR-AB12 | open | 旧タイトル | 旧説明 | todo | low | PO | 2026-01-01 | - | - | - | - |",
        ]),
        "utf8",
      );

      const views = loadRegisterItems(paths);

      expect(views).toHaveLength(1);
      expect(views[0].source).toBe("ticket");
      expect(views[0].ticketPath).toBe(join(dir, "pjr-ab12-topic.md"));
      expect(views[0].item.status).toBe("review");
      expect(views[0].item.title).toBe("個票のタイトル");
      expect(views[0].item.priority).toBe("high");
    });
  });

  it("未移行の個票は pjr-index の行を値とし、書き込み先として個票パスを持つ", () => {
    withRegisterDir((paths, dir) => {
      writeFileSync(join(dir, "pjr-ab12-topic.md"), buildTicket("PJR-AB12", []), "utf8");
      writeFileSync(
        paths.pjrIndexPath,
        buildIndex([
          "| PJR-AB12 | waiting | 行タイトル | 行説明 | todo | low | PO | 2026-01-01 | - | - | - | [pjr-ab12-topic](./pjr-ab12-topic.md) |",
        ]),
        "utf8",
      );

      const views = loadRegisterItems(paths);

      expect(views[0].source).toBe("index");
      expect(views[0].item.status).toBe("waiting");
      expect(views[0].item.title).toBe("行タイトル");
      expect(views[0].ticketPath).toBe(join(dir, "pjr-ab12-topic.md"));
    });
  });

  it("個票が無い行も一覧に残し、ID 昇順で返す", () => {
    withRegisterDir((paths, dir) => {
      writeFileSync(
        join(dir, "pjr-zz99-topic.md"),
        buildTicket("PJR-ZZ99", ["item_status: open", "priority: medium"]),
        "utf8",
      );
      writeFileSync(
        paths.pjrIndexPath,
        buildIndex([
          "| PJR-CD34 | open | 行のみ | 説明 | todo | medium | ARC | 2026-01-01 | - | - | - | - |",
        ]),
        "utf8",
      );

      const views = loadRegisterItems(paths);

      expect(views.map((view) => view.id)).toEqual(["PJR-CD34", "PJR-ZZ99"]);
      expect(views[0].ticketPath).toBeUndefined();
      expect(views[1].source).toBe("ticket");
    });
  });
});

describe("generateDerivedViewFiles — 個票を入力とする生成ビュー", () => {
  const buildTicket = (id: string, title: string, extraFields: string[]): string =>
    [
      "---",
      "specdojo:",
      `  id: prj-0001:${id.toLowerCase()}-topic`,
      "  type: project",
      "  status: draft",
      "  rulebook: specdojo:pjr-rulebook",
      "  item_type: todo",
      ...extraFields.map((line) => `  ${line}`),
      "---",
      "",
      `# ${id} ${title}`,
      "",
      "## 1. 概要",
      "",
      "個票本文の説明。",
      "",
    ].join("\n");

  const withRegisterDir = (fn: (paths: RegisterPaths, dir: string) => void): void => {
    const dir = mkdtempSync(join(tmpdir(), "specdojo-register-views-"));
    try {
      const paths: RegisterPaths = {
        projectId: "prj-0001",
        projectRegisterPath: join(dir, "project-register"),
        pjrIndexPath: join(dir, "project-register", "pjr-index.md"),
        generatedPath: join(dir, "project-register", "generated"),
        controlsGeneratedPath: join(dir, "generated"),
        registerDateTimeZone: "UTC",
      };
      mkdirSync(paths.projectRegisterPath, { recursive: true });
      fn(paths, paths.projectRegisterPath);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  };

  // 個票のみ（pjr-index.md なし）で一覧が生成できることが、一覧を生成物へ移す前提になる。
  const writeTwoTickets = (dir: string): void => {
    writeFileSync(
      join(dir, "pjr-zz99-topic.md"),
      buildTicket("PJR-ZZ99", "後の項目", [
        "item_status: open",
        "priority: low",
        "owner: PO",
        'registered_at: "2026-08-02T15:00:00Z"',
      ]),
      "utf8",
    );
    writeFileSync(
      join(dir, "pjr-ab12-topic.md"),
      buildTicket("PJR-AB12", "先の項目", [
        "item_status: review",
        "priority: high",
        "owner: ARC",
        'registered_at: "2026-08-01T12:00:00Z"',
      ]),
      "utf8",
    );
  };

  const findView = (views: { path: string; content: string }[], fileName: string): string => {
    const view = views.find((candidate) => candidate.path.endsWith(fileName));
    if (!view) throw new Error(`生成ビューが見つかりません: ${fileName}`);
    return view.content;
  };

  it("pjr-index.md が無くても個票から一覧を generated/ へ生成する", () => {
    withRegisterDir((paths, dir) => {
      writeTwoTickets(dir);

      const views = generateDerivedViewFiles(paths, "register");

      expect(views.map((view) => view.path)).toEqual([
        join(paths.generatedPath, "pjr-index.md"),
        join(paths.generatedPath, "pjr-views-by-status.md"),
        join(paths.generatedPath, "pjr-views-by-priority.md"),
        join(paths.generatedPath, "pjr-views-by-owner.md"),
        join(paths.generatedPath, "pjr-derived-items.md"),
        join(paths.generatedPath, "pjr-dependent-items.md"),
        join(paths.generatedPath, "pjr-epic-items.md"),
        join(paths.generatedPath, "pjr-handoffs.md"),
        join(paths.generatedPath, "pjr-inbox.md"),
      ]);
      expect(existsSync(paths.pjrIndexPath)).toBe(false);
    });
  });

  it("handoff だけを受け取り待ちと受け取り済みに分けた一覧を生成する", () => {
    withRegisterDir((paths, dir) => {
      writeTwoTickets(dir);
      writeFileSync(
        join(dir, "pjr-cd34-topic.md"),
        buildTicket("PJR-CD34", "夜の引き継ぎ", [
          "item_status: open",
          "priority: medium",
          'registered_at: "2026-08-03T12:00:00Z"',
        ]).replace("  item_type: todo", "  item_type: handoff"),
        "utf8",
      );
      writeFileSync(
        join(dir, "pjr-ef56-topic.md"),
        buildTicket("PJR-EF56", "朝の引き継ぎ", [
          "item_status: done",
          "priority: medium",
          'registered_at: "2026-08-02T12:00:00Z"',
          'completed_at: "2026-08-02T13:00:00Z"',
        ]).replace("  item_type: todo", "  item_type: handoff"),
        "utf8",
      );

      const content = findView(generateDerivedViewFiles(paths, "register"), "pjr-handoffs.md");

      const [openPart, donePart] = content.split("## 2. 受け取り済み");
      expect(openPart).toContain("| PJR-CD34 | open | 夜の引き継ぎ |");
      expect(openPart).not.toContain("PJR-EF56");
      expect(donePart).toContain("| PJR-EF56 | done | 朝の引き継ぎ |");
      expect(content).not.toContain("PJR-AB12");
      expect(content).not.toContain("PJR-ZZ99");
      expect(markdownlintErrors(content)).toEqual([]);
    });
  });

  it("handoff がない場合は受け取り待ちと受け取り済みに該当なしを書く", () => {
    withRegisterDir((paths, dir) => {
      writeTwoTickets(dir);

      const content = findView(generateDerivedViewFiles(paths, "register"), "pjr-handoffs.md");

      expect(content).toContain(
        "## 1. 受け取り待ち\n\n該当なし\n\n## 2. 受け取り済み\n\n該当なし\n",
      );
    });
  });

  it("一覧の行は ID 昇順で、個票リンクを generated/ 起点へ付け替える", () => {
    withRegisterDir((paths, dir) => {
      writeTwoTickets(dir);

      const content = findView(generateDerivedViewFiles(paths, "register"), "pjr-index.md");

      const rows = content.split("\n").filter((line) => line.startsWith("| PJR-"));
      expect(rows).toHaveLength(2);
      expect(rows[0]).toContain("| PJR-AB12 | review | 先の項目 |");
      expect(rows[0]).toContain("[pjr-ab12-topic](../pjr-ab12-topic.md)");
      expect(rows[1]).toContain("| PJR-ZZ99 | open | 後の項目 |");
    });
  });

  it("derived_from から元の項目を起点に派生先を辿れるビューを生成する", () => {
    withRegisterDir((paths, dir) => {
      writeTwoTickets(dir);
      const derivedPath = join(dir, "pjr-zz99-topic.md");
      writeFileSync(
        derivedPath,
        readFileSync(derivedPath, "utf8").replace(
          "  item_status: open",
          "  item_status: open\n  derived_from:\n    - PJR-AB12",
        ),
        "utf8",
      );

      const content = findView(generateDerivedViewFiles(paths, "register"), "pjr-derived-items.md");

      expect(content).toContain(
        "| [PJR-AB12](../pjr-ab12-topic.md) | [PJR-ZZ99](../pjr-zz99-topic.md) | todo | open | 後の項目 |",
      );
    });
  });

  it("depends_on を一覧に表示し、先行から後続を逆引きできる", () => {
    withRegisterDir((paths, dir) => {
      writeTwoTickets(dir);
      const path = join(dir, "pjr-zz99-topic.md");
      writeFileSync(
        path,
        readFileSync(path, "utf8").replace(
          "  item_status: open",
          "  item_status: open\n  depends_on: [PJR-AB12]",
        ),
      );
      const views = generateDerivedViewFiles(paths, "register");
      const index = findView(views, "pjr-index.md");
      const row = index.split("\n").find((line) => line.startsWith("| PJR-ZZ99"))!;
      expect(parseTableCells(row)[12]).toBe("PJR-AB12");
      expect(findView(views, "pjr-dependent-items.md")).toContain(
        "| [PJR-AB12](../pjr-ab12-topic.md) | [PJR-ZZ99](../pjr-zz99-topic.md) | todo | open |",
      );
    });
  });

  it("全表セルの山括弧をコード化し、既存コードスパンを二重化しない", () => {
    withRegisterDir((paths, dir) => {
      writeFileSync(
        join(dir, "pjr-ab12-topic.md"),
        buildTicket("PJR-AB12", "prefix-<term>-suffix", [
          "item_status: open",
          "priority: high",
          "owner: role-<name>",
          'registered_at: "2026-08-01T12:00:00Z"',
          'conclusion: "`dct-<domain>.yaml` と <br> を確認。sch-track-<track>.yaml と <phase>. も対象"',
        ]).replace("個票本文の説明。", "説明は Array<string>。"),
        "utf8",
      );

      const views = generateDerivedViewFiles(paths, "register");
      // 派生関係ビューは `derived_from` のある項目だけを載せるため、この個票は現れない。
      for (const view of views.filter(
        (view) =>
          !view.path.endsWith("pjr-derived-items.md") &&
          !view.path.endsWith("pjr-dependent-items.md") &&
          !view.path.endsWith("pjr-epic-items.md") &&
          !view.path.endsWith("pjr-handoffs.md") &&
          !view.path.endsWith("pjr-inbox.md"),
      )) {
        expect(view.content).toContain("`prefix-<term>-suffix`");
        expect(view.content).toContain("`Array<string>`");
        expect(view.content).toContain("`role-<name>`");
        expect(view.content).toContain("`dct-<domain>.yaml`");
        expect(view.content).toContain("`<br>`");
        expect(view.content).not.toContain("``dct-<domain>.yaml``");
        // 拡張子はコードスパンの内側へ含める。分断すると表示が割れる。
        expect(view.content).not.toContain("`sch-track-<track>`.yaml");
        expect(view.content).toContain("`sch-track-<track>.yaml`");
        // 文末の句点はコードスパンの外へ残す。
        expect(view.content).toContain("`<phase>`.");
      }
    });
  });

  it("結論やタイトルに `|` や改行を含む個票から生成した一覧の列数が正しく MD056 を満たす", () => {
    withRegisterDir((paths, dir) => {
      const ticketPath = join(dir, "pjr-ab12-topic.md");
      const originalContent = buildTicket("PJR-AB12", "タイトルに | を含む", [
        "item_status: done",
        "priority: high",
        "owner: DEV",
        'registered_at: "2026-08-01T12:00:00Z"',
        'completed_at: "2026-08-02T12:00:00Z"',
        'conclusion: "stop|wait|fallback で\\n処理する"',
      ]).replace("個票本文の説明。", "説明文の 1 行目。\n説明文の 2 行目 | 補足。");
      writeFileSync(ticketPath, originalContent, "utf8");

      const views = generateDerivedViewFiles(paths, "register");
      for (const view of views) {
        // markdownlint の MD056（表の列数不整合）エラーが無いこと
        const errors = markdownlintErrors(view.content) as Array<{ ruleNames: string[] }>;
        const md056Errors = errors.filter((err) => err.ruleNames.includes("MD056"));
        expect(md056Errors).toEqual([]);
      }

      const indexContent = findView(views, "pjr-index.md");
      const rows = indexContent.split("\n").filter((line) => line.startsWith("| PJR-"));
      expect(rows).toHaveLength(1);
      const cells = parseTableCells(rows[0]);
      expect(cells).toHaveLength(13);
      expect(cells[2]).toBe("タイトルに \\| を含む");
      expect(cells[3]).toBe("説明文の 1 行目。 説明文の 2 行目 \\| 補足。");
      expect(cells[10]).toBe("stop\\|wait\\|fallback で 処理する");

      // 個票の本文や frontmatter は変更されていないこと（表示時のみエスケープ）
      expect(readFileSync(ticketPath, "utf8")).toBe(originalContent);
    });
  });

  it("強調記号を含む自由記述から生成した一覧・派生ビュー・PM ログが MD037 を満たす", () => {
    withRegisterDir((paths, dir) => {
      writeFileSync(
        join(dir, "pjr-cd34-source.md"),
        buildTicket("PJR-CD34", "起票元", [
          "item_status: open",
          "priority: medium",
          "owner: DEV",
          'registered_at: "2026-08-01T12:00:00Z"',
        ]),
        "utf8",
      );
      const ticketPath = join(dir, "pjr-ab12-topic.md");
      const originalContent = buildTicket("PJR-AB12", "orch:* と orch:*:work", [
        "item_status: done",
        "priority: high",
        "owner: DEV",
        'registered_at: "2026-08-02T12:00:00Z"',
        'completed_at: "2026-08-03T12:00:00Z"',
        "derived_from:",
        "  - PJR-CD34",
        'conclusion: "done_* と done_*:work を反映"',
      ])
        .replace("  item_type: todo", "  item_type: issue")
        .replace("個票本文の説明。", "token_ と _next を確認し、`kept_*` は保持する。");
      writeFileSync(ticketPath, originalContent, "utf8");

      const views = generateDerivedViewFiles(paths, "all");
      for (const view of views) {
        const errors = markdownlintErrors(view.content) as Array<{ ruleNames: string[] }>;
        const md037Errors = errors.filter((error) => error.ruleNames.includes("MD037"));
        expect(md037Errors, view.path).toEqual([]);
      }

      for (const fileName of [
        "pjr-index.md",
        "pjr-views-by-status.md",
        "pjr-views-by-priority.md",
        "pjr-views-by-owner.md",
        "pjr-derived-items.md",
        "pm-issue-log.md",
      ]) {
        expect(findView(views, fileName)).toContain("orch:\\* と orch:\\*:work");
      }
      expect(findView(views, "pjr-index.md")).toContain(
        "token\\_ と \\_next を確認し、`kept_*` は保持する。",
      );

      // 個票の本文や frontmatter は変更されていないこと（表示時のみエスケープ）
      expect(readFileSync(ticketPath, "utf8")).toBe(originalContent);
    });
  });

  it("素の URL を含む自由記述から生成した一覧・派生ビュー・PM ログが MD034 を満たす", () => {
    withRegisterDir((paths, dir) => {
      writeFileSync(
        join(dir, "pjr-cd34-source.md"),
        buildTicket("PJR-CD34", "起票元", [
          "item_status: open",
          "priority: medium",
          "owner: DEV",
          'registered_at: "2026-08-01T12:00:00Z"',
        ]),
        "utf8",
      );
      const ticketPath = join(dir, "pjr-ab12-topic.md");
      const originalContent = buildTicket("PJR-AB12", "homepage は https://specdojo.org", [
        "item_status: done",
        "priority: high",
        "owner: DEV",
        'registered_at: "2026-08-02T12:00:00Z"',
        'completed_at: "2026-08-03T12:00:00Z"',
        "derived_from:",
        "  - PJR-CD34",
        'conclusion: "文中の https://example.com/a_b と <https://example.com/kept> を確認"',
      ])
        .replace("  item_type: todo", "  item_type: issue")
        .replace("個票本文の説明。", "（homepage は https://specdojo.org）。");
      writeFileSync(ticketPath, originalContent, "utf8");

      const views = generateDerivedViewFiles(paths, "all");
      for (const view of views) {
        const errors = markdownlintErrors(view.content) as Array<{ ruleNames: string[] }>;
        const md034Errors = errors.filter((error) => error.ruleNames.includes("MD034"));
        expect(md034Errors, view.path).toEqual([]);
      }

      for (const fileName of [
        "pjr-index.md",
        "pjr-views-by-status.md",
        "pjr-views-by-priority.md",
        "pjr-views-by-owner.md",
        "pm-issue-log.md",
      ]) {
        const content = findView(views, fileName);
        expect(content).toContain("homepage は <https://specdojo.org>");
        expect(content).toContain("（homepage は <https://specdojo.org>）。");
        expect(content).toContain(
          "文中の <https://example.com/a_b> と <https://example.com/kept> を確認",
        );
      }
      expect(findView(views, "pjr-derived-items.md")).toContain(
        "homepage は <https://specdojo.org>",
      );

      // 個票の本文や frontmatter は変更されていないこと（表示時のみ autolink 化）
      expect(readFileSync(ticketPath, "utf8")).toBe(originalContent);
    });
  });

  it("同一入力から同一出力を返す（生成が決定的）", () => {
    withRegisterDir((paths, dir) => {
      writeTwoTickets(dir);

      const first = generateDerivedViewFiles(paths, "all");
      const second = generateDerivedViewFiles(paths, "all");

      expect(second).toEqual(first);
    });
  });

  it("controls スコープでは登録簿一覧を生成しない", () => {
    withRegisterDir((paths, dir) => {
      writeTwoTickets(dir);

      const views = generateDerivedViewFiles(paths, "controls");

      expect(views.some((view) => view.path.endsWith(join("generated", "pjr-index.md")))).toBe(
        false,
      );
    });
  });

  it("登録項目が無い場合は列見出しだけの一覧を生成する", () => {
    withRegisterDir((paths) => {
      const content = findView(generateDerivedViewFiles(paths, "register"), "pjr-index.md");

      expect(content).toContain("## 1. 登録項目一覧");
      expect(content.split("\n").filter((line) => line.startsWith("| PJR-"))).toEqual([]);
      expect(content).toContain("specdojo register build");
    });
  });
});

describe("ticketTopicFromFilename — 個票ファイル名から topic を取り出す", () => {
  it("ID 接頭辞に一致する場合は topic を返す", () => {
    expect(ticketTopicFromFilename("PJR-0137", "pjr-0137-register-id-uniqueness.md")).toBe(
      "register-id-uniqueness",
    );
  });

  it("ID 接頭辞と一致しない場合は undefined を返す", () => {
    expect(ticketTopicFromFilename("PJR-0137", "pjr-0099-other.md")).toBeUndefined();
  });
});

describe("renumberTicketContent — 個票本文の再採番", () => {
  it("frontmatter の doc id と H1 の表示 ID を新しい ID へ更新する", () => {
    const content = [
      "---",
      "specdojo:",
      "  id: prj-0001:pjr-0137-register-id-uniqueness",
      "  type: project",
      "---",
      "",
      "# PJR-0137 pjr-indexの重複ID検知と再採番",
      "",
      "本文。",
      "",
    ].join("\n");

    const updated = renumberTicketContent(
      content,
      "PJR-0137",
      "PJR-0140",
      "register-id-uniqueness",
    );

    expect(updated).toContain("  id: prj-0001:pjr-0140-register-id-uniqueness");
    expect(updated).toContain("# PJR-0140 pjr-indexの重複ID検知と再採番");
    expect(updated).not.toContain("pjr-0137");
    expect(updated).not.toContain("# PJR-0137 ");
  });
});

describe("renumberReferences — 参照リンク・targets・sources の doc id 置換", () => {
  it("wikilink と targets・sources に含まれる doc id を置き換え、changed を返す", () => {
    const content = [
      "targets:",
      "  - prj-0001:pjr-0137-register-id-uniqueness",
      "sources:",
      "  - prj-0001:pjr-0137-register-id-uniqueness",
      "",
      "詳細は [[prj-0001:pjr-0137-register-id-uniqueness|一意性]] を参照。",
    ].join("\n");

    const { content: updated, changed } = renumberReferences(
      content,
      "prj-0001:pjr-0137-register-id-uniqueness",
      "prj-0001:pjr-0140-register-id-uniqueness",
    );

    expect(changed).toBe(true);
    expect(updated).not.toContain("pjr-0137");
    expect(updated).toContain("- prj-0001:pjr-0140-register-id-uniqueness");
    expect(updated).toContain("[[prj-0001:pjr-0140-register-id-uniqueness|一意性]]");
  });

  it("doc id を含まない場合は変更なしで changed=false を返す", () => {
    const content = "無関係な本文";
    const { content: updated, changed } = renumberReferences(
      content,
      "prj-0001:pjr-0137-register-id-uniqueness",
      "prj-0001:pjr-0140-register-id-uniqueness",
    );

    expect(changed).toBe(false);
    expect(updated).toBe(content);
  });
});

describe("planRenumber / renumberPjrItem — 再採番の一括更新", () => {
  const buildIndex = (rows: string[]): string =>
    [
      "# Project Register",
      "",
      "## 1. Registered Items",
      "",
      "<!-- prettier-ignore -->",
      "| ID | Status | Title | Description | Type | Priority | Owner | Registered | Due | Completed | Conclusion | Ticket |",
      "| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |",
      ...rows,
      "",
    ].join("\n");

  const ticketBody = (id: string): string =>
    [
      "---",
      "specdojo:",
      "  id: prj-0001:pjr-0137-register-id-uniqueness",
      "  type: project",
      "  status: draft",
      "---",
      "",
      `# ${id} pjr-indexの重複ID検知と再採番`,
      "",
      "本文。",
      "",
    ].join("\n");

  // specdojoRootDir() が temp を指すよう cwd を切り替える。参照走査を temp 内に閉じる。
  const withTempRepo = (
    fn: (paths: RegisterPaths, root: string) => void,
    indexRows: string[] = [
      "| PJR-0137 | open | dup | - | todo | medium | ARC | _TODO_ | - | - | - | [pjr-0137-register-id-uniqueness](./pjr-0137-register-id-uniqueness.md) |",
    ],
  ): void => {
    const root = mkdtempSync(join(tmpdir(), "specdojo-renumber-"));
    const originalCwd = process.cwd();
    try {
      mkdirSync(join(root, ".git"), { recursive: true });
      const registerDir = join(root, "docs/ja/projects/prj-0001/controls/project-register");
      mkdirSync(registerDir, { recursive: true });
      writeFileSync(join(registerDir, "pjr-index.md"), buildIndex(indexRows), "utf8");
      writeFileSync(
        join(registerDir, "pjr-0137-register-id-uniqueness.md"),
        ticketBody("PJR-0137"),
        "utf8",
      );
      const paths: RegisterPaths = {
        projectId: "prj-0001",
        projectRegisterPath: registerDir,
        pjrIndexPath: join(registerDir, "pjr-index.md"),
        generatedPath: join(registerDir, "generated"),
        controlsGeneratedPath: join(root, "docs/ja/projects/prj-0001/controls/generated"),
        registerDateTimeZone: "UTC",
      };
      process.chdir(root);
      fn(paths, root);
    } finally {
      process.chdir(originalCwd);
      rmSync(root, { recursive: true, force: true });
    }
  };

  it("plan がインデックス行・個票リネーム・参照 targets の更新を含む", () => {
    withTempRepo((paths, root) => {
      const planDir = join(root, "docs/ja/projects/prj-0001/execution/exec/plans");
      mkdirSync(planDir, { recursive: true });
      const planPath = join(planDir, "foo-plan.md");
      writeFileSync(
        planPath,
        ["targets:", "  - prj-0001:pjr-0137-register-id-uniqueness", ""].join("\n"),
        "utf8",
      );
      const dependentPath = join(paths.projectRegisterPath, "pjr-ab12-dependent-item.md");
      writeFileSync(
        dependentPath,
        ticketBody("PJR-AB12")
          .replace(
            "  id: prj-0001:pjr-0137-register-id-uniqueness",
            "  id: prj-0001:pjr-ab12-dependent-item\n  derived_from:\n    - PJR-0137\n  depends_on:\n    - PJR-0137\n    - prj-0001:PJR-0137",
          )
          .replace("pjr-indexの重複ID検知と再採番", "派生項目"),
        "utf8",
      );

      const plan = planRenumber(paths, "PJR-0137", "PJR-0140");

      expect(plan.ticketRename?.from).toBe(
        join(paths.projectRegisterPath, "pjr-0137-register-id-uniqueness.md"),
      );
      expect(plan.ticketRename?.to).toBe(
        join(paths.projectRegisterPath, "pjr-0140-register-id-uniqueness.md"),
      );

      const indexWrite = plan.writes.find((w) => w.path === paths.pjrIndexPath);
      expect(indexWrite?.content).toContain("| PJR-0140 | open | dup |");
      expect(indexWrite?.content).toContain("[pjr-0140-register-id-uniqueness]");
      expect(indexWrite?.content).not.toContain("PJR-0137");

      const ticketWrite = plan.writes.find((w) => w.path === plan.ticketRename?.to);
      expect(ticketWrite?.content).toContain("  id: prj-0001:pjr-0140-register-id-uniqueness");

      const planWrite = plan.writes.find((w) => w.path === planPath);
      expect(planWrite?.content).toContain("- prj-0001:pjr-0140-register-id-uniqueness");
      const dependentWrite = plan.writes.find((w) => w.path === dependentPath);
      expect(dependentWrite?.content).toContain("  derived_from:\n    - PJR-0140");
      expect(dependentWrite?.content).toContain(
        "  depends_on:\n    - PJR-0140\n    - prj-0001:PJR-0140",
      );
    });
  });

  it("docs/en に置いた project の文書からの参照も、再採番と topic の変更で付け替える", () => {
    withTempRepo((paths, root) => {
      mkdirSync(join(root, ".specdojo"));
      writeFileSync(
        join(root, ".specdojo/specdojo.config.json"),
        JSON.stringify({
          version: 1,
          projects: {
            "prj-0001": { base_path: "docs/ja/projects/prj-0001" },
            "prj-0002": { base_path: "docs/en/projects/prj-0002" },
          },
        }),
        "utf8",
      );
      const notePath = "docs/en/projects/prj-0002/note.md";
      mkdirSync(join(root, notePath, ".."), { recursive: true });
      writeFileSync(
        join(root, notePath),
        "See [[prj-0001:pjr-0137-register-id-uniqueness]].\n",
        "utf8",
      );
      const updated = (writes: { path: string; content: string }[]): string | undefined =>
        writes.find((write) => write.path.replaceAll("\\", "/").endsWith(notePath))?.content;

      expect(updated(planRenumber(paths, "PJR-0137", "PJR-0140").writes)).toBe(
        "See [[prj-0001:pjr-0140-register-id-uniqueness]].\n",
      );
      expect(updated(planRetopic(paths, "PJR-0137", "new-topic").writes)).toBe(
        "See [[prj-0001:pjr-0137-new-topic]].\n",
      );
    });
  });

  it("再採番先の ID が既に使われている場合は何も書き換えずにエラーで終了する", () => {
    withTempRepo(
      (paths) => {
        expect(() => planRenumber(paths, "PJR-0137", "PJR-0140")).toThrow(
          /Target ID already exists/,
        );
      },
      [
        "| PJR-0137 | open | dup | - | todo | medium | ARC | _TODO_ | - | - | - | [pjr-0137-register-id-uniqueness](./pjr-0137-register-id-uniqueness.md) |",
        "| PJR-0140 | open | other | desc | todo | medium | ARC | _TODO_ | - | - | - | - |",
      ],
    );
  });

  it("dry-run では何も書き換えず、個票ファイルが元のまま残る", () => {
    withTempRepo((paths) => {
      const stdout = vi.spyOn(process.stdout, "write").mockReturnValue(true);

      renumberPjrItem({ paths, fromId: "PJR-0137", toId: "PJR-0140", dryRun: true });

      expect(
        existsSync(join(paths.projectRegisterPath, "pjr-0137-register-id-uniqueness.md")),
      ).toBe(true);
      expect(
        existsSync(join(paths.projectRegisterPath, "pjr-0140-register-id-uniqueness.md")),
      ).toBe(false);
      const printed = stdout.mock.calls.some((call) =>
        String(call[0]).includes("Would renumber PJR-0137 → PJR-0140"),
      );
      expect(printed).toBe(true);
      vi.restoreAllMocks();
    });
  });

  it("同じ ID への再採番はエラーになる", () => {
    withTempRepo((paths) => {
      expect(() =>
        renumberPjrItem({ paths, fromId: "PJR-0137", toId: "PJR-0137", dryRun: true }),
      ).toThrow(/must differ/);
    });
  });
});
