import { afterEach, describe, expect, it, vi } from "vitest";
import { Command } from "commander";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import {
  appendToTicketSection,
  applyWorkEdit,
  completeWorkEdit,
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

  it("繰り返しとカンマ区切りの行に同じ列を適用し、空・重複の No を拒否する", () => {
    expect(workEditFromOptions({ workRow: ["1, 2", "3"], workStatus: "done" })).toEqual({
      rows: ["1", "2", "3"].map((no) => ({ no, status: "done" })),
      adds: [],
    });
    expect(() => workEditFromOptions({ workRow: ["1", "1"], workStatus: "done" })).toThrow(
      "specified more than once",
    );
    expect(() => workEditFromOptions({ workRow: "1,", workStatus: "done" })).toThrow(
      "must not be empty",
    );
  });
});

describe("completeWorkEdit", () => {
  it("英語で列順が異なる表の未完了行だけを done にし、既存のメモを保つ", () => {
    const content = ticketWith([
      "| Notes | State | No | Work item | Owner |",
      "| --- | --- | --- | --- | --- |",
      "| kept | done | 1 | implementation | DEV |",
      "| checked | waiting | 2 | docs | DEV |",
    ]).replace("作業内容", "Work items");
    const edit = completeWorkEdit(content)!;
    expect(edit).toEqual({ rows: [{ no: "2", status: "done" }], adds: [] });
    const updated = applyWorkEdit(content, edit).content;
    expect(updated).toMatch(/\| checked +\| done +\| 2/);
    expect(completeWorkEdit(updated)).toEqual({ rows: [], adds: [] });
    expect(completeWorkEdit("# no table")).toBeUndefined();
  });

  it("曖昧な行番号・足りない列・壊れた表は一括完了を拒否する", () => {
    expect(() => completeWorkEdit(ticketWith([...TABLE, TABLE[2]!]))).toThrow("unique");
    expect(() => completeWorkEdit(ticketWith(TABLE).replace("| 状態 |", "| 他列 |"))).toThrow(
      "requires No and State",
    );
    expect(() => completeWorkEdit(ticketWith([TABLE[0]!, TABLE[2]!]))).toThrow(
      "no header and separator",
    );
    expect(() => completeWorkEdit(ticketWith(TABLE).replace("| open |", "| _TODO_ |"))).toThrow(
      "still contains _TODO_",
    );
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

  it("章の置き換え・2 種の追記・複数行の更新を一度に行い、event を 1 件だけ足す", async () => {
    await withRepo(async ({ root, registerDir, ticketPath, ticket }) => {
      const replacement = join(root, "overview.md");
      const addition = join(root, "result.md");
      writeFileSync(replacement, "新しい概要\n");
      writeFileSync(addition, "- ファイルからの追記\n");
      const eventPath = registerEventFilePath(registerDir, "PJR-AB12");
      const beforeEvents = readFileSync(eventPath, "utf8");
      const args = [
        "update",
        "--id",
        "PJR-AB12",
        "--section",
        "対応結果",
        "--append",
        "- 文字列からの追記",
        "--section",
        "概要",
        "--section-file",
        replacement,
        "--section",
        "対応結果",
        "--append-file",
        addition,
        "--work-row",
        "1",
        "--work-row",
        "2",
        "--work-status",
        "done",
      ];
      const stdout = vi.spyOn(process.stdout, "write").mockReturnValue(true);
      await run([...args, "--dry-run"]);
      expect(process.exitCode).toBeUndefined();
      expect(stdout.mock.calls.map(([chunk]) => String(chunk)).join("")).toContain("+ | 2");
      expect(readFileSync(ticketPath, "utf8")).toBe(ticket);
      expect(readFileSync(eventPath, "utf8")).toBe(beforeEvents);

      await run(args);
      expect(process.exitCode).toBeUndefined();
      const content = readFileSync(ticketPath, "utf8");
      expect(content).toContain("新しい概要");
      expect(content).toContain("- 既存の結果\n\n- 文字列からの追記\n\n- ファイルからの追記");
      expect(content).not.toMatch(/\| open \|/);
      const events = readRegisterEventsFromContent(readFileSync(eventPath, "utf8"), eventPath);
      expect(events).toHaveLength(2);
      expect(events[1]?.changes?.filter((change) => change.field === "section")).toHaveLength(5);
    });
  });

  it.each([
    ["--section", "概要", "--append", "x", "--work-row", "1,9", "--work-status", "done"],
    ["--section", "対応結果", "--append", "x", "--section", "不在", "--append", "y"],
    ["--work-row", "1,1", "--work-status", "done"],
    ["--section", "概要", "--append", "x", "--section", "対応結果"],
  ])("一部だけが無効な update でも個票と event を変えない: %j", async (...args) => {
    await withRepo(async ({ registerDir, ticketPath, ticket }) => {
      vi.spyOn(process.stdout, "write").mockReturnValue(true);
      vi.spyOn(process.stderr, "write").mockReturnValue(true);
      const eventPath = registerEventFilePath(registerDir, "PJR-AB12");
      const before = readFileSync(eventPath, "utf8");
      await run(["update", "--id", "PJR-AB12", ...args]);
      expect(process.exitCode).toBe(1);
      expect(readFileSync(ticketPath, "utf8")).toBe(ticket);
      expect(readFileSync(eventPath, "utf8")).toBe(before);
    });
  });

  it("close の明示指定は全行を同じ event で完了にし、dry-run は書かない", async () => {
    await withRepo(async ({ registerDir, ticketPath, ticket }) => {
      vi.spyOn(process.stdout, "write").mockReturnValue(true);
      vi.spyOn(process.stderr, "write").mockReturnValue(true);
      const eventPath = registerEventFilePath(registerDir, "PJR-AB12");
      const before = readFileSync(eventPath, "utf8");
      await run(["close", "--id", "PJR-AB12"]);
      expect(process.exitCode).toBe(1);
      expect(readFileSync(ticketPath, "utf8")).toBe(ticket);
      expect(readFileSync(eventPath, "utf8")).toBe(before);
      process.exitCode = undefined;

      await run(["close", "--id", "PJR-AB12", "--complete-work", "--dry-run"]);
      expect(process.exitCode).toBeUndefined();
      expect(readFileSync(ticketPath, "utf8")).toBe(ticket);
      expect(readFileSync(eventPath, "utf8")).toBe(before);
      await run(["close", "--id", "PJR-AB12", "--complete-work"]);
      expect(process.exitCode).toBeUndefined();
      expect(readFileSync(ticketPath, "utf8")).toContain("item_status: done");
      expect(readFileSync(ticketPath, "utf8")).not.toMatch(/\| open \|/);
      const events = readRegisterEventsFromContent(readFileSync(eventPath, "utf8"), eventPath);
      expect(events).toHaveLength(2);
      expect(events[1]?.action).toBe("close");
      expect(events[1]?.changes?.filter((change) => change.field === "section")).toHaveLength(2);
    });
  });

  it.each(["--status", "--completed", "--complete-work"])(
    "close は不正な状態・日時・未記入行があれば表も event も書かない: %s",
    async (option) => {
      await withRepo(async ({ registerDir, ticketPath, ticket }) => {
        const content = option === "--complete-work" ? ticket.replace("実装", "_TODO_") : ticket;
        writeFileSync(ticketPath, content);
        vi.spyOn(process.stdout, "write").mockReturnValue(true);
        vi.spyOn(process.stderr, "write").mockReturnValue(true);
        const eventPath = registerEventFilePath(registerDir, "PJR-AB12");
        const before = readFileSync(eventPath, "utf8");
        await run([
          "close",
          "--id",
          "PJR-AB12",
          "--complete-work",
          ...(option === "--complete-work" ? [] : [option, "invalid"]),
        ]);
        expect(process.exitCode).toBe(1);
        expect(readFileSync(ticketPath, "utf8")).toBe(content);
        expect(readFileSync(eventPath, "utf8")).toBe(before);
      });
    },
  );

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
