import { afterEach, describe, expect, it, vi } from "vitest";
import { Command } from "commander";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import {
  appendToTicketSection,
  applyWorkEdit,
  workEditFromOptions,
} from "../../../src/register/ticket-edit.js";
import { registerRegisterCommands } from "../../../src/register/register.js";
import {
  appendRegisterEvent,
  buildRegisterEvent,
  readRegisterEventsFromContent,
  registerEventFilePath,
} from "../../../src/register/events.js";

const REGISTER_REL = "docs/ja/projects/prj-0001/controls/project-register";

const CONFIG = {
  version: 1,
  current_project: "prj-0001",
  kata_authority: "customer",
  projects: {
    "prj-0001": {
      base_path: "docs/ja/projects/prj-0001",
      catalog_path: "010-deliverables-catalog",
      schedule_path: "schedule",
      execution_path: "execution",
      members_path: "030-project-management/pm-members.yaml",
      project_register_path: "controls/project-register",
      run: { register_date_timezone: "UTC" },
    },
  },
};

function ticketWith(table: string[]): string {
  return [
    "---",
    "specdojo:",
    "  id: prj-0001:pjr-ab12-topic",
    "  type: project",
    "  status: draft",
    "  rulebook: specdojo:pjr-rulebook",
    "  part_of:",
    "    - prj-0001:pjr-index",
    "  item_type: todo",
    "  item_status: open",
    "  priority: medium",
    "---",
    "",
    "# PJR-AB12 テスト用タスク",
    "",
    "## 1. 概要",
    "",
    "概要の説明",
    "",
    "## 2. 作業内容",
    "",
    ...table,
    "",
    "## 3. 対応結果",
    "",
    "- 既存の結果",
    "",
  ].join("\n");
}

const TABLE = [
  "| No  | 作業         | 担当     | 状態 | メモ |",
  "| --- | ------------ | -------- | ---- | ---- |",
  "| 1   | 実装         | executor | open | -    |",
  "| 2   | 確かめ       | orch     | open | -    |",
];

describe("applyWorkEdit", () => {
  it("行の状態とメモを見出しの名前で更新し、表を整形する", () => {
    const result = applyWorkEdit(ticketWith(TABLE), {
      rows: [{ no: "1", status: "done", memo: "実装済み" }],
      adds: [],
    });
    expect(result.changes).toEqual(["作業内容 row 1: 状態, メモ"]);
    expect(result.content).toContain(
      [
        "| No  | 作業   | 担当     | 状態 | メモ     |",
        "| --- | ------ | -------- | ---- | -------- |",
        "| 1   | 実装   | executor | done | 実装済み |",
        "| 2   | 確かめ | orch     | open | -        |",
      ].join("\n"),
    );
    expect(result.content).toContain("## 3. 対応結果\n\n- 既存の結果\n");
    expect(result.diff.some((line) => line.startsWith("+ | 1"))).toBe(true);
  });

  it("列の並びが違う表でも列の名前で更新する", () => {
    const table = [
      "| メモ | 状態 | No | 作業 | 担当 |",
      "| ---- | ---- | --- | ---- | ---- |",
      "| -    | open | 7  | 実装 | DEV  |",
    ];
    const result = applyWorkEdit(ticketWith(table), {
      rows: [{ no: "7", status: "done", owner: "PM" }],
      adds: [],
    });
    expect(result.content).toContain("| -    | done | 7   | 実装 | PM   |");
    expect(result.changes).toEqual(["作業内容 row 7: 担当, 状態"]);
  });

  it("セルの中の `\\|` を列の区切りにせず、書く値の `|` はエスケープする", () => {
    const table = [
      "| No | 作業 | 担当 | 状態 | メモ |",
      "| --- | ---- | ---- | ---- | ---- |",
      "| 1  | a \\| b | DEV | open | x \\| y |",
    ];
    const result = applyWorkEdit(ticketWith(table), {
      rows: [{ no: "1", memo: "p|q" }],
      adds: [],
    });
    expect(result.content).toContain("| 1   | a \\| b | DEV  | open | p\\|q |");
  });

  it("行を末尾へ足し、No は最大の次、状態は open、メモは - を既定にする", () => {
    const result = applyWorkEdit(ticketWith(TABLE), {
      rows: [],
      adds: [{ title: "文書", owner: "DEV" }],
    });
    expect(result.changes).toEqual(["作業内容 row 3 added"]);
    expect(result.content).toMatch(/\| 3 +\| 文書 +\| DEV +\| open \| - +\|\n\n## 3\. 対応結果/);
  });

  it("見つからない行・列、表が無い個票はエラーにする", () => {
    expect(() =>
      applyWorkEdit(ticketWith(TABLE), { rows: [{ no: "9", memo: "x" }], adds: [] }),
    ).toThrow("Work row 9 not found");
    const noOwner = [
      "| No | 作業 | 状態 | メモ |",
      "| --- | ---- | ---- | ---- |",
      "| 1 | a | open | - |",
    ];
    expect(() =>
      applyWorkEdit(ticketWith(noOwner), { rows: [{ no: "1", owner: "PM" }], adds: [] }),
    ).toThrow("Column for owner not found");
    expect(() =>
      applyWorkEdit("# T\n\n## 1. 概要\n\n本文\n", { rows: [], adds: [{ title: "x" }] }),
    ).toThrow("not found in ticket");
  });

  it("オプションの組み合わせの誤りはエラーにする", () => {
    expect(() => workEditFromOptions({ workRow: "1", workAdd: "x" })).toThrow(
      "cannot be specified together",
    );
    expect(() => workEditFromOptions({ workMemo: "x" })).toThrow(
      "require --work-row or --work-add",
    );
    expect(() => workEditFromOptions({ workRow: "1" })).toThrow("needs at least one of");
    expect(workEditFromOptions({})).toBeUndefined();
  });
});

describe("appendToTicketSection", () => {
  it("章の本文を消さずに末尾へ段落を足す", () => {
    const result = appendToTicketSection(ticketWith(TABLE), "対応結果", "- 追記した結果");
    expect(result.content).toContain("## 3. 対応結果\n\n- 既存の結果\n\n- 追記した結果\n");
    expect(() => appendToTicketSection(ticketWith(TABLE), "存在しない", "x")).toThrow("not found");
  });
});

describe("register update --work-row / --work-add / --append", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    process.exitCode = undefined;
  });

  async function run(args: string[]): Promise<void> {
    const program = new Command();
    program.exitOverride();
    registerRegisterCommands(program);
    await program.parseAsync(["node", "specdojo", "register", ...args]);
  }

  async function withRepo(
    fn: (ctx: {
      root: string;
      registerDir: string;
      ticketPath: string;
      ticket: string;
    }) => Promise<void>,
  ): Promise<void> {
    const originalCwd = process.cwd();
    const root = mkdtempSync(join(tmpdir(), "specdojo-work-rows-test-"));
    try {
      mkdirSync(join(root, ".specdojo"), { recursive: true });
      writeFileSync(
        join(root, ".specdojo/specdojo.config.json"),
        `${JSON.stringify(CONFIG, null, 2)}\n`,
        "utf8",
      );
      const membersDir = join(root, "docs/ja/projects/prj-0001/030-project-management");
      mkdirSync(membersDir, { recursive: true });
      writeFileSync(
        join(membersDir, "pm-members.yaml"),
        [
          "id: prj-0001:pm-members",
          "type: project",
          "status: ready",
          "title: Test members",
          "rulebook: specdojo:pm-members-rulebook",
          "version: 1",
          "project_id: prj-0001",
          "members:",
          "  - nickname: po",
          "    display_name: Project Owner",
          "    roles: [PO]",
          "    type: human",
          "",
        ].join("\n"),
        "utf8",
      );
      writeFileSync(
        join(root, ".specdojo/agent-members.yaml"),
        "version: 1\nmembers: []\n",
        "utf8",
      );
      const registerDir = join(root, REGISTER_REL);
      mkdirSync(registerDir, { recursive: true });
      cpSync(
        join(originalCwd, "docs/ja/specdojo/templates"),
        join(root, "docs/ja/specdojo/templates"),
        { recursive: true },
      );
      const ticket = ticketWith(TABLE);
      const ticketPath = join(registerDir, "pjr-ab12-topic.md");
      writeFileSync(ticketPath, ticket, "utf8");
      const event = buildRegisterEvent({
        afterContent: ticket,
        filename: "pjr-ab12-topic.md",
        timeZone: "UTC",
        action: "add",
        actor: "test",
        reason: "item added",
        ts: "2026-08-01T00:00:00Z",
      });
      if (!event) throw new Error("initial event not built");
      mkdirSync(join(registerDir, "events"), { recursive: true });
      writeFileSync(
        registerEventFilePath(registerDir, "PJR-AB12"),
        appendRegisterEvent(undefined, event),
        "utf8",
      );
      process.chdir(root);
      await fn({ root, registerDir, ticketPath, ticket });
    } finally {
      process.chdir(originalCwd);
      rmSync(root, { recursive: true, force: true });
    }
  }

  it("--dry-run は差分を示して書かず、実行は行を更新して変えた行を記帳する", async () => {
    await withRepo(async ({ registerDir, ticketPath, ticket }) => {
      const out: string[] = [];
      vi.spyOn(process.stdout, "write").mockImplementation((chunk) => {
        out.push(String(chunk));
        return true;
      });
      await run([
        "update",
        "--id",
        "PJR-AB12",
        "--work-row",
        "1",
        "--work-status",
        "done",
        "--dry-run",
      ]);
      expect(readFileSync(ticketPath, "utf8")).toBe(ticket);
      expect(out.join("")).toContain("+ | 1");

      await run(["update", "--id", "PJR-AB12", "--work-row", "1", "--work-status", "done"]);
      expect(readFileSync(ticketPath, "utf8")).toContain("| 1   | 実装");
      expect(readFileSync(ticketPath, "utf8")).toContain("done");
      const path = registerEventFilePath(registerDir, "PJR-AB12");
      const events = readRegisterEventsFromContent(readFileSync(path, "utf8"), path);
      expect(events.at(-1)?.changes).toContainEqual({
        field: "section",
        from: "",
        to: "作業内容 row 1: 状態",
      });
    });
  });

  it("--work-add と --section --append で行と段落を足す", async () => {
    await withRepo(async ({ registerDir, ticketPath }) => {
      vi.spyOn(process.stdout, "write").mockReturnValue(true);
      await run(["update", "--id", "PJR-AB12", "--work-add", "文書", "--work-owner", "DEV"]);
      await run(["update", "--id", "PJR-AB12", "--section", "対応結果", "--append", "- 追記"]);
      const content = readFileSync(ticketPath, "utf8");
      expect(content).toMatch(/\| 3 +\| 文書 +\| DEV +\| open \| - +\|/);
      expect(content).toContain("- 既存の結果\n\n- 追記\n");
      const path = registerEventFilePath(registerDir, "PJR-AB12");
      const events = readRegisterEventsFromContent(readFileSync(path, "utf8"), path);
      expect(events.at(-1)?.changes).toContainEqual({
        field: "section",
        from: "",
        to: "対応結果 appended",
      });
    });
  });

  it("見つからない行・同時指定のエラーでは個票を書き換えない", async () => {
    await withRepo(async ({ ticketPath, ticket }) => {
      vi.spyOn(process.stdout, "write").mockReturnValue(true);
      const err: string[] = [];
      vi.spyOn(process.stderr, "write").mockImplementation((chunk) => {
        err.push(String(chunk));
        return true;
      });
      await run(["update", "--id", "PJR-AB12", "--work-row", "9", "--work-memo", "x"]);
      expect(process.exitCode).toBe(1);
      expect(err.join("")).toContain("Work row 9 not found");
      process.exitCode = undefined;
      await run(["update", "--id", "PJR-AB12", "--work-row", "1", "--work-add", "x"]);
      expect(process.exitCode).toBe(1);
      process.exitCode = undefined;
      await run(["update", "--id", "PJR-AB12", "--section", "存在しない", "--append", "x"]);
      expect(process.exitCode).toBe(1);
      expect(readFileSync(ticketPath, "utf8")).toBe(ticket);
    });
  });
});
