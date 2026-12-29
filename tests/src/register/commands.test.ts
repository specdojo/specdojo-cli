import { afterEach, describe, expect, it, vi } from "vitest";
import { Command } from "commander";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { registerRegisterCommands } from "../../../src/register/register.js";
import { readRegisterInput } from "../../../src/register/input.js";
import {
  appendRegisterEvent,
  buildRegisterEvent,
  readRegisterEventsFromContent,
  registerEventFilePath,
} from "../../../src/register/events.js";

// register サブコマンドの読み書き先が個票 frontmatter であることを、CLI 経由で確認する。
// 一時リポジトリを cwd にして specdojoRootDir() / loadConfig() を temp 内へ閉じ込める。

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

const MINIMAL_CONFIG = {
  version: 1,
  current_project: "prj-0001",
  projects: {
    "prj-0001": {
      project_register_path: REGISTER_REL,
    },
  },
};

function buildIndex(rows: string[]): string {
  return [
    "---",
    "specdojo:",
    "  id: prj-0001:pjr-index",
    "  type: project",
    "  status: ready",
    "---",
    "",
    "# プロジェクト登録簿",
    "",
    "## 1. 登録項目一覧",
    "",
    "<!-- prettier-ignore -->",
    "| ID | ステータス | タイトル | 説明 | 分類 | 優先度 | 担当 | 登録日 | 期限 | 完了日 | 結論 | 個票 |",
    "| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |",
    ...rows,
    "",
  ].join("\n");
}

function buildTicket(id: string, extraFields: string[], body = "個票本文の説明。"): string {
  return [
    "---",
    "specdojo:",
    `  id: prj-0001:${id.toLowerCase()}-topic`,
    "  type: project",
    "  status: draft",
    "  rulebook: specdojo:pjr-rulebook",
    "  part_of:",
    "    - prj-0001:pjr-index",
    "  item_type: todo",
    ...extraFields.map((line) => `  ${line}`),
    "---",
    "",
    `# ${id} 在庫初期値を決める`,
    "",
    "## 1. 概要",
    "",
    body,
    "",
    "## 2. 完了条件",
    "",
    "- 初期値が決まっている。",
    "",
  ].join("\n");
}

type Fixture = { root: string; registerDir: string };

function readEvents(registerDir: string, id: string) {
  const path = registerEventFilePath(registerDir, id);
  return readRegisterEventsFromContent(readFileSync(path, "utf8"), path);
}

function writeInitialEvent(
  registerDir: string,
  id: string,
  filename: string,
  ticket: string,
): void {
  const event = buildRegisterEvent({
    afterContent: ticket,
    filename,
    timeZone: "UTC",
    action: "add",
    actor: "test",
    reason: "item added",
    ts: "2026-08-01T00:00:00Z",
  });
  if (!event) throw new Error("initial event not built");
  const path = registerEventFilePath(registerDir, id);
  mkdirSync(join(registerDir, "events"), { recursive: true });
  writeFileSync(path, appendRegisterEvent(undefined, event), "utf8");
}

function writeApproachTargets(root: string): void {
  const catalogDir = join(root, "docs/ja/projects/prj-0001/010-deliverables-catalog");
  mkdirSync(catalogDir, { recursive: true });
  mkdirSync(join(root, "docs/ja/product"), { recursive: true });
  mkdirSync(join(root, "docs/ja/specdojo/rulebooks"), { recursive: true });
  writeFileSync(
    join(root, "docs/ja/product/deliverable.md"),
    [
      "---",
      "specdojo:",
      "  id: deliverable-doc",
      "  type: project",
      "  status: draft",
      "---",
      "",
      "# Deliverable",
      "",
    ].join("\n"),
    "utf8",
  );
  writeFileSync(
    join(root, "docs/ja/specdojo/rulebooks/example-rulebook.md"),
    [
      "---",
      "specdojo:",
      "  id: specdojo:example-rulebook",
      "  type: rulebook",
      "  status: draft",
      "---",
      "",
      "# Rulebook",
      "",
    ].join("\n"),
    "utf8",
  );
  writeFileSync(
    join(catalogDir, "dct-example.yaml"),
    [
      "id: prj-0001:dct-example",
      "type: project",
      "status: draft",
      "project_id: prj-0001",
      "domain: example",
      "base_path: /docs/ja/product",
      "groups:",
      "  - deliverables:",
      "      - local_id: deliverable",
      "        name: Deliverable",
      "        kind: work",
      "        overview: Example",
      "        path: deliverable.md",
      "        done_criteria: []",
      "",
    ].join("\n"),
    "utf8",
  );
  writeFileSync(
    join(catalogDir, "dct-uncreated.yaml"),
    [
      "id: prj-0001:dct-uncreated",
      "type: project",
      "status: draft",
      "project_id: prj-0001",
      "domain: uncreated",
      "base_path: /docs/ja/product/specs",
      "groups:",
      "  - deliverables:",
      "      - local_id: uncreated",
      "        name: Uncreated",
      "        kind: work",
      "        overview: Example",
      "        path: uncreated.md",
      "        done_criteria: []",
      "",
    ].join("\n"),
    "utf8",
  );
}

function writeActorRosters(root: string): void {
  const humanPath = join(root, "docs/ja/projects/prj-0001/030-project-management/pm-members.yaml");
  mkdirSync(join(root, "docs/ja/projects/prj-0001/030-project-management"), {
    recursive: true,
  });
  writeFileSync(
    humanPath,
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
    [
      "version: 1",
      "members:",
      "  - nickname: codex",
      "    display_name: Codex",
      "    roles: []",
      "    type: agent",
      "    provider: codex",
      "    capabilities: []",
      "    proficiency: normal",
      "    priority: 1",
      "aliases:",
      "  - nickname: legacy-codex",
      "    alias_of: codex",
      "",
    ].join("\n"),
    "utf8",
  );
}

// テンプレート（個票・派生ビュー）は実リポジトリのものを temp へ複製し、生成処理を成立させる。
function withRepo(
  fn: (fixture: Fixture) => Promise<void> | void,
  opts: { config?: typeof CONFIG | typeof MINIMAL_CONFIG; copyTemplates?: boolean } = {},
): Promise<void> {
  const originalCwd = process.cwd();
  const root = mkdtempSync(join(tmpdir(), "specdojo-register-cli-"));
  return (async () => {
    try {
      mkdirSync(join(root, ".specdojo"), { recursive: true });
      writeFileSync(
        join(root, ".specdojo/specdojo.config.json"),
        `${JSON.stringify(opts.config ?? CONFIG, null, 2)}\n`,
        "utf8",
      );
      writeActorRosters(root);
      const registerDir = join(root, REGISTER_REL);
      mkdirSync(registerDir, { recursive: true });
      if (opts.copyTemplates !== false) {
        cpSync(
          join(originalCwd, "docs/ja/specdojo/templates"),
          join(root, "docs/ja/specdojo/templates"),
          { recursive: true },
        );
      }
      process.chdir(root);
      await fn({ root, registerDir });
    } finally {
      process.chdir(originalCwd);
      rmSync(root, { recursive: true, force: true });
    }
  })();
}

async function runRegister(args: string[]): Promise<void> {
  const program = new Command();
  program.exitOverride();
  registerRegisterCommands(program);
  await program.parseAsync(["register", ...args], { from: "user" });
}

// 非推奨の警告はプロセスごとに 1 回なので、警告を確かめるテストはモジュールを読み直して数え直す。
async function runRegisterFresh(args: string[]): Promise<void> {
  vi.resetModules();
  const fresh = await import("../../../src/register/register.js");
  const program = new Command();
  program.exitOverride();
  fresh.registerRegisterCommands(program);
  await program.parseAsync(["register", ...args], { from: "user" });
}

function stderrText(spy: { mock: { calls: unknown[][] } }): string {
  return spy.mock.calls.map((call) => String(call[0])).join("");
}

describe("register CLI — 個票 frontmatter への読み書き", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    process.exitCode = undefined;
  });

  it("nfr-sec-015: 状態を変える各コマンドは既存 event の内容と順を保って末尾へ追記する", async () => {
    await withRepo(async ({ registerDir }) => {
      vi.spyOn(process.stdout, "write").mockReturnValue(true);
      for (const id of ["PJR-AB12", "PJR-CD34"]) {
        const filename = `${id.toLowerCase()}-topic.md`;
        const ticket = buildTicket(id, ["item_status: open", "priority: medium"]);
        writeFileSync(join(registerDir, filename), ticket, "utf8");
        writeInitialEvent(registerDir, id, filename, ticket);
      }
      const eventPath = registerEventFilePath(registerDir, "PJR-AB12");
      const unrelatedPath = registerEventFilePath(registerDir, "PJR-CD34");
      const unrelatedBefore = readFileSync(unrelatedPath, "utf8");
      const transitions = [
        { command: "start", status: "in-progress", args: [] },
        { command: "wait", status: "waiting", args: ["--reason", "dependency"] },
        { command: "review", status: "review", args: [] },
        { command: "close", status: "done", args: ["--conclusion", "checked"] },
        { command: "reopen", status: "open", args: [] },
        { command: "reject", status: "rejected", args: ["--conclusion", "out of scope"] },
        { command: "reopen", status: "open", args: [] },
        { command: "defer", status: "deferred", args: [] },
        { command: "reopen", status: "open", args: [] },
        { command: "update", status: "open", args: ["--priority", "high"] },
      ];

      for (const { command, status, args } of transitions) {
        const bytesBefore = readFileSync(eventPath, "utf8");
        const eventsBefore = readEvents(registerDir, "PJR-AB12");

        await runRegister([command, "--id", "PJR-AB12", "--by", "po", ...args]);

        expect(process.exitCode, command).toBeUndefined();
        const eventsAfter = readEvents(registerDir, "PJR-AB12");
        expect(eventsAfter, command).toHaveLength(eventsBefore.length + 1);
        expect(eventsAfter.slice(0, eventsBefore.length), command).toEqual(eventsBefore);
        expect(readFileSync(eventPath, "utf8").startsWith(bytesBefore), command).toBe(true);
        expect(eventsAfter.at(-1), command).toMatchObject({
          action: command,
          actor: "po",
          to_status: status,
          previous_event_id: eventsBefore.at(-1)!.id,
        });
        expect(readFileSync(join(registerDir, "pjr-ab12-topic.md"), "utf8"), command).toContain(
          `item_status: ${status}`,
        );
        expect(readFileSync(unrelatedPath, "utf8"), command).toBe(unrelatedBefore);
      }
    });
  });

  it("--input を繰り返して記録し、未指定で保持・一覧置換・削除・topic 同時変更を行う", async () => {
    await withRepo(async ({ registerDir }) => {
      vi.spyOn(process.stdout, "write").mockReturnValue(true);
      await runRegister([
        "add",
        "--type",
        "todo",
        "--id",
        "PJR-AB12",
        "--topic",
        "input",
        "--title",
        "入力",
        "--input",
        "前提一",
        "--input",
        "前提二",
      ]);
      const ticketPath = join(registerDir, "pjr-ab12-input.md");
      const read = () => readRegisterInput(readFileSync(ticketPath, "utf8"));
      expect(read()).toEqual(["前提一", "前提二"]);
      expect(readEvents(registerDir, "PJR-AB12")[0].changes).toContainEqual({
        field: "input",
        from: "",
        to: '["前提一","前提二"]',
      });
      await runRegister(["update", "--id", "PJR-AB12", "--priority", "high"]);
      expect(read()).toEqual(["前提一", "前提二"]);
      const beforeDryRun = readFileSync(ticketPath, "utf8");
      await runRegister(["update", "--id", "PJR-AB12", "--input", "仮の前提", "--dry-run"]);
      expect(readFileSync(ticketPath, "utf8")).toBe(beforeDryRun);
      await runRegister(["update", "--id", "PJR-AB12", "--input", "新しい前提"]);
      expect(read()).toEqual(["新しい前提"]);
      const count = readEvents(registerDir, "PJR-AB12").length;
      await runRegister(["update", "--id", "PJR-AB12", "--input", "新しい前提"]);
      expect(readEvents(registerDir, "PJR-AB12")).toHaveLength(count);
      await runRegister(["update", "--id", "PJR-AB12", "--input", "-", "--topic", "renamed"]);
      const renamed = readFileSync(join(registerDir, "pjr-ab12-renamed.md"), "utf8");
      expect(readRegisterInput(renamed)).toBeUndefined();
      expect(readEvents(registerDir, "PJR-AB12").at(-1)?.changes).toContainEqual({
        field: "input",
        from: '["新しい前提"]',
        to: "-",
      });
      expect(process.exitCode).toBeUndefined();
    });
  });

  it("入力節のない個票を update --input で更新する", async () => {
    await withRepo(async ({ registerDir }) => {
      vi.spyOn(process.stdout, "write").mockReturnValue(true);
      const ticket = buildTicket("PJR-AB12", ["item_status: open"]);
      const ticketPath = join(registerDir, "pjr-ab12-topic.md");
      writeFileSync(ticketPath, ticket);
      writeInitialEvent(registerDir, "PJR-AB12", "pjr-ab12-topic.md", ticket);
      await runRegister(["update", "--id", "PJR-AB12", "--input", "既存個票への前提"]);
      expect(readRegisterInput(readFileSync(ticketPath, "utf8"))).toEqual(["既存個票への前提"]);
      expect(readFileSync(ticketPath, "utf8")).toContain("- 初期値が決まっている。");
      expect(readEvents(registerDir, "PJR-AB12").at(-1)?.changes).toEqual([
        { field: "input", from: "-", to: '["既存個票への前提"]' },
      ]);
      expect(process.exitCode).toBeUndefined();
    });
  });

  it("epic を track 付きで起票・更新・close し、子ビューと履歴を生成する", async () => {
    await withRepo(async ({ root, registerDir }) => {
      vi.spyOn(process.stdout, "write").mockReturnValue(true);
      await runRegister([
        "add",
        "--type",
        "epic",
        "--id",
        "PJR-AB12",
        "--topic",
        "epic",
        "--title",
        "track の仕事",
        "--track",
        "business",
      ]);
      const path = join(registerDir, "pjr-ab12-epic.md");
      expect(readFileSync(path, "utf8")).toContain("track: business");
      await runRegister(["update", "--id", "PJR-AB12", "--track", "implementation"]);
      expect(readFileSync(path, "utf8")).toContain("track: implementation");
      expect(readEvents(registerDir, "PJR-AB12").at(-1)?.changes).toContainEqual({
        field: "track",
        from: "business",
        to: "implementation",
      });
      await runRegister([
        "add",
        "--type",
        "todo",
        "--id",
        "PJR-CD12",
        "--topic",
        "child",
        "--title",
        "子の作業",
        "--from",
        "PJR-AB12",
      ]);
      const externalRegisterDir = join(root, "docs/ja/projects/prj-0002/controls/project-register");
      mkdirSync(externalRegisterDir, { recursive: true });
      writeFileSync(
        join(root, ".specdojo/specdojo.config.json"),
        JSON.stringify({
          ...CONFIG,
          projects: {
            ...CONFIG.projects,
            "prj-0002": {
              base_path: "docs/ja/projects/prj-0002",
              project_register_path: "controls/project-register",
            },
          },
        }),
      );
      writeFileSync(
        join(externalRegisterDir, "pjr-ef12-topic.md"),
        buildTicket("PJR-EF12", [
          "item_status: waiting",
          "priority: medium",
          "derived_from: [prj-0001:PJR-AB12]",
        ]).replace("prj-0001:", "prj-0002:"),
      );
      await runRegister(["build"]);
      expect(process.exitCode).toBeUndefined();
      const epicView = readFileSync(join(registerDir, "generated/pjr-epic-items.md"), "utf8");
      expect(epicView).toContain("prj-0002:PJR-EF12");
      expect(epicView).toContain("| todo | waiting |");
      expect(readFileSync(join(registerDir, "generated/pjr-epic-items.md"), "utf8")).toContain(
        "| todo | open | 子の作業 |",
      );
      await runRegister(["close", "--id", "PJR-AB12", "--conclusion", "人が完了を確認"]);
      expect(process.exitCode).toBeUndefined();
      expect(readFileSync(path, "utf8")).toContain("item_status: done");
      expect(readEvents(registerDir, "PJR-AB12").at(-1)).toMatchObject({
        action: "close",
        to_status: "done",
      });
    });
  });

  it.each(["reject", "defer"])("epic の %s と reopen を記帳できる", async (command) => {
    await withRepo(async ({ registerDir }) => {
      vi.spyOn(process.stdout, "write").mockReturnValue(true);
      await runRegister([
        "add",
        "--type",
        "epic",
        "--id",
        "PJR-AB12",
        "--topic",
        "epic",
        "--title",
        "track の仕事",
        "--track",
        "business",
      ]);
      await runRegister([command, "--id", "PJR-AB12"]);
      expect(process.exitCode).toBeUndefined();
      expect(readEvents(registerDir, "PJR-AB12").at(-1)?.to_status).toBe(
        command === "reject" ? "rejected" : "deferred",
      );
      await runRegister(["reopen", "--id", "PJR-AB12"]);
      expect(process.exitCode).toBeUndefined();
      expect(readFileSync(join(registerDir, "pjr-ab12-epic.md"), "utf8")).toContain(
        "item_status: open",
      );
    });
  });

  it("epic の track 必須と type 制約を、書き込み前に検証する", async () => {
    await withRepo(async ({ registerDir }) => {
      vi.spyOn(process.stdout, "write").mockReturnValue(true);
      const stderr = vi.spyOn(process.stderr, "write").mockReturnValue(true);
      for (const args of [[], ["--track", "-"], ["--track", "Bad Track"]]) {
        process.exitCode = undefined;
        await runRegister([
          "add",
          "--type",
          "epic",
          "--id",
          "PJR-AB12",
          "--topic",
          "epic",
          "--title",
          "x",
          ...args,
        ]);
        expect(process.exitCode).toBe(1);
        expect(existsSync(join(registerDir, "pjr-ab12-epic.md"))).toBe(false);
      }
      process.exitCode = undefined;
      await runRegister(["add", "--type", "todo", "--title", "x", "--track", "business"]);
      expect(process.exitCode).toBe(1);
      expect(stderr.mock.calls.flat().join("")).toContain("only valid for epic");
    });
  });

  it("timeline にない track も作成でき、重複 track と削除を拒否する", async () => {
    await withRepo(async ({ registerDir }) => {
      vi.spyOn(process.stdout, "write").mockReturnValue(true);
      const stderr = vi.spyOn(process.stderr, "write").mockReturnValue(true);
      await runRegister([
        "add",
        "--type",
        "epic",
        "--id",
        "PJR-AB12",
        "--topic",
        "epic",
        "--title",
        "x",
        "--track",
        "new",
        "--domain",
        "a",
        "--domain",
        "b",
      ]);
      expect(process.exitCode).toBeUndefined();
      const ticketPath = join(registerDir, "pjr-ab12-epic.md");
      expect(readFileSync(ticketPath, "utf8")).toContain("domains:");
      await runRegister(["update", "--id", "PJR-AB12", "--domain", "c"]);
      expect(process.exitCode).toBeUndefined();
      expect(readFileSync(ticketPath, "utf8")).toContain("  - c");
      expect(readFileSync(ticketPath, "utf8")).not.toContain("  - a");
      expect(readEvents(registerDir, "PJR-AB12").at(-1)?.changes).toContainEqual({
        field: "domains",
        from: '["a","b"]',
        to: '["c"]',
      });
      await runRegister(["update", "--id", "PJR-AB12", "--domain", "-"]);
      expect(process.exitCode).toBeUndefined();
      expect(readFileSync(ticketPath, "utf8")).not.toContain("domains:");
      expect(readEvents(registerDir, "PJR-AB12").at(-1)?.changes).toContainEqual({
        field: "domains",
        from: '["c"]',
        to: "-",
      });
      await runRegister([
        "add",
        "--type",
        "epic",
        "--id",
        "PJR-AB13",
        "--topic",
        "epic",
        "--title",
        "y",
        "--track",
        "new",
      ]);
      expect(process.exitCode).toBe(1);
      expect(stderr.mock.calls.flat().join("")).toContain("Duplicate epic track");
      process.exitCode = undefined;
      await runRegister(["update", "--id", "PJR-AB12", "--track", "-"]);
      expect(process.exitCode).toBe(1);
      process.exitCode = undefined;
      await runRegister(["build"]);
      expect(process.exitCode).toBeUndefined();
      writeFileSync(
        join(registerDir, "pjr-ab13-epic.md"),
        readFileSync(ticketPath, "utf8").replaceAll("ab12", "ab13").replaceAll("AB12", "AB13"),
      );
      await runRegister(["build"]);
      expect(process.exitCode).toBe(1);
    });
  });

  it("epic の予定開始日を追加・保持・変更・削除し、逆転は build で警告する", async () => {
    await withRepo(async ({ registerDir }) => {
      vi.spyOn(process.stdout, "write").mockReturnValue(true);
      const stderr = vi.spyOn(process.stderr, "write").mockReturnValue(true);
      await runRegister([
        "add",
        "--type",
        "epic",
        "--id",
        "PJR-AB12",
        "--topic",
        "epic",
        "--title",
        "x",
        "--track",
        "business",
        "--start-on",
        "2026-11-06",
        "--due",
        "2026-11-30",
      ]);
      const path = join(registerDir, "pjr-ab12-epic.md");
      expect(process.exitCode).toBeUndefined();
      expect(readFileSync(path, "utf8")).toContain('start_on: "2026-11-06"');
      expect(readEvents(registerDir, "PJR-AB12")[0].changes).toContainEqual({
        field: "start_on",
        from: "",
        to: "2026-11-06",
      });
      await runRegister(["update", "--id", "PJR-AB12", "--priority", "high"]);
      expect(readFileSync(path, "utf8")).toContain('start_on: "2026-11-06"');
      const before = readFileSync(path, "utf8");
      const eventsBefore = readFileSync(registerEventFilePath(registerDir, "PJR-AB12"), "utf8");
      for (const invalid of [
        "2026-11-6",
        "2026-02-29",
        "2026-13-01",
        "2026-11-06T00:00:00Z",
        "",
        "_TODO_",
      ]) {
        process.exitCode = undefined;
        await runRegister(["update", "--id", "PJR-AB12", "--start-on", invalid]);
        expect(process.exitCode, invalid).toBe(1);
        expect(readFileSync(path, "utf8")).toBe(before);
        expect(readFileSync(registerEventFilePath(registerDir, "PJR-AB12"), "utf8")).toBe(
          eventsBefore,
        );
      }
      process.exitCode = undefined;
      await runRegister(["update", "--id", "PJR-AB12", "--start-on", "2026-12-01"]);
      expect(readEvents(registerDir, "PJR-AB12").at(-1)?.changes).toContainEqual({
        field: "start_on",
        from: "2026-11-06",
        to: "2026-12-01",
      });
      stderr.mockClear();
      await runRegister(["build"]);
      expect(process.exitCode).toBeUndefined();
      expect(stderr.mock.calls.flat().join("")).toContain(
        "PJR-AB12: start_on (2026-12-01) is after due_on (2026-11-30); period is unknown",
      );
      expect(readFileSync(path, "utf8")).toContain('start_on: "2026-12-01"');
      await runRegister(["update", "--id", "PJR-AB12", "--start-on", "-"]);
      expect(readFileSync(path, "utf8")).not.toContain("start_on:");
      expect(readEvents(registerDir, "PJR-AB12").at(-1)?.changes).toContainEqual({
        field: "start_on",
        from: "2026-12-01",
        to: "-",
      });
      stderr.mockClear();
      await runRegister(["build"]);
      expect(process.exitCode).toBeUndefined();
      expect(stderr.mock.calls.flat().join("")).not.toContain("start_on");
      await runRegister([
        "add",
        "--type",
        "epic",
        "--id",
        "PJR-AB13",
        "--topic",
        "epic",
        "--title",
        "y",
        "--track",
        "implementation",
        "--start-on",
        "-",
      ]);
      expect(process.exitCode).toBeUndefined();
      expect(readFileSync(join(registerDir, "pjr-ab13-epic.md"), "utf8")).not.toContain(
        "start_on:",
      );
      await runRegister(["update", "--id", "PJR-AB13", "--start-on", "2028-02-29"]);
      expect(process.exitCode).toBeUndefined();
      expect(readFileSync(join(registerDir, "pjr-ab13-epic.md"), "utf8")).toContain(
        'start_on: "2028-02-29"',
      );
    });
  });

  it("不正な予定開始日と epic 以外への指定は、add / update とも記帳しない", async () => {
    await withRepo(async ({ registerDir }) => {
      vi.spyOn(process.stdout, "write").mockReturnValue(true);
      const stderr = vi.spyOn(process.stderr, "write").mockReturnValue(true);
      for (const date of ["2026-02-29", "2026-11-6", "_TODO_"]) {
        process.exitCode = undefined;
        await runRegister([
          "add",
          "--type",
          "epic",
          "--id",
          "PJR-AB12",
          "--topic",
          "epic",
          "--title",
          "x",
          "--track",
          "business",
          "--start-on",
          date,
        ]);
        expect(process.exitCode).toBe(1);
        expect(existsSync(join(registerDir, "pjr-ab12-epic.md"))).toBe(false);
        expect(existsSync(registerEventFilePath(registerDir, "PJR-AB12"))).toBe(false);
      }
      for (const type of [
        "todo",
        "question",
        "risk",
        "issue",
        "change-request",
        "decision",
        "note",
      ]) {
        for (const date of ["2026-11-06", "-"]) {
          process.exitCode = undefined;
          await runRegister([
            "add",
            "--type",
            type,
            "--id",
            "PJR-AB12",
            "--topic",
            "topic",
            "--title",
            "x",
            "--start-on",
            date,
          ]);
          expect(process.exitCode).toBe(1);
          expect(existsSync(join(registerDir, "pjr-ab12-topic.md"))).toBe(false);
          expect(existsSync(registerEventFilePath(registerDir, "PJR-AB12"))).toBe(false);
        }
        process.exitCode = undefined;
        await runRegister([
          "add",
          "--type",
          type,
          "--id",
          "PJR-AB12",
          "--topic",
          "topic",
          "--title",
          "x",
        ]);
        const path = join(registerDir, "pjr-ab12-topic.md");
        const before = readFileSync(path, "utf8");
        const eventsBefore = readFileSync(registerEventFilePath(registerDir, "PJR-AB12"), "utf8");
        for (const date of ["2026-11-06", "-"]) {
          process.exitCode = undefined;
          await runRegister(["update", "--id", "PJR-AB12", "--start-on", date]);
          expect(process.exitCode).toBe(1);
          expect(readFileSync(path, "utf8")).toBe(before);
          expect(readFileSync(registerEventFilePath(registerDir, "PJR-AB12"), "utf8")).toBe(
            eventsBefore,
          );
        }
        rmSync(path);
        rmSync(registerEventFilePath(registerDir, "PJR-AB12"));
      }
      expect(stderr.mock.calls.flat().join("")).toContain("only valid for epic");
    });
  });

  it("scaffold は generated 配下の一覧を作成し、追跡対象の参照ページは作らない", async () => {
    await withRepo(async ({ registerDir }) => {
      vi.spyOn(process.stdout, "write").mockReturnValue(true);

      await runRegister(["scaffold"]);

      expect(existsSync(join(registerDir, "pjr-index.md"))).toBe(false);
      const generated = readFileSync(join(registerDir, "generated/pjr-index.md"), "utf8");
      expect(generated).toContain("id: prj-0001:pjr-index");
      expect(generated).toContain("status: ready");
      expect(generated).toContain("## 1. 登録項目一覧");
    });
  });

  it("add は個票を作成し、構造化フィールドを frontmatter へ書く（表へ行を追記しない）", async () => {
    await withRepo(async ({ registerDir }) => {
      writeFileSync(join(registerDir, "pjr-index.md"), buildIndex([]), "utf8");
      vi.spyOn(process.stdout, "write").mockReturnValue(true);

      await runRegister([
        "add",
        "--type",
        "todo",
        "--title",
        "在庫初期値を決める",
        "--description",
        "開店時の在庫初期値を決める。",
        "--topic",
        "inventory-seed",
        "--id",
        "PJR-AB12",
        "--priority",
        "high",
        "--difficulty",
        "hard",
        "--owner",
        "ARC",
        "--registered",
        "2026-08-01T23:30:00+09:00",
        "--due",
        "2026-08-31",
      ]);

      const ticket = readFileSync(join(registerDir, "pjr-ab12-inventory-seed.md"), "utf8");
      expect(ticket).toContain("  item_type: todo");
      expect(ticket).toContain("  item_status: open");
      expect(ticket).toContain("  priority: high");
      expect(ticket).toContain("  difficulty: hard");
      expect(ticket).toContain("  owner: ARC");
      // タイムゾーン付きの指定は UTC へ正規化して保存する。
      expect(ticket).toContain('  registered_at: "2026-08-01T14:30:00Z"');
      expect(ticket).toContain('  due_on: "2026-08-31"');
      expect(ticket).toContain("# PJR-AB12 在庫初期値を決める");
      expect(ticket).toContain("開店時の在庫初期値を決める。");
      expect(readEvents(registerDir, "PJR-AB12")[0]).toMatchObject({
        action: "add",
        actor: "SpecDojo",
        from_status: null,
        to_status: "open",
      });
      expect(readEvents(registerDir, "PJR-AB12")[0]?.changes).toContainEqual({
        field: "difficulty",
        from: "",
        to: "hard",
      });
      // 未定値（完了日時・結論）はキーを置かない。
      expect(ticket).not.toContain("completed_at");
      expect(ticket).not.toContain("conclusion");
      expect(ticket).not.toContain("register_events:");

      // 一覧本体には行を追記しない（生成ビューとして扱う）。
      expect(readFileSync(join(registerDir, "pjr-index.md"), "utf8")).not.toContain("PJR-AB12");
      // 派生ビューは個票の走査から生成される。
      expect(readFileSync(join(registerDir, "generated/pjr-views-by-status.md"), "utf8")).toContain(
        "PJR-AB12",
      );
    });
  });

  it("update --difficulty は難易度を event 付きで変更・削除する", async () => {
    await withRepo(async ({ registerDir }) => {
      vi.spyOn(process.stdout, "write").mockReturnValue(true);
      const ticketPath = join(registerDir, "pjr-ab12-topic.md");
      const original = buildTicket("PJR-AB12", ["item_status: open", "priority: high"]);
      writeFileSync(ticketPath, original, "utf8");
      writeInitialEvent(registerDir, "PJR-AB12", "pjr-ab12-topic.md", original);

      await runRegister(["update", "--id", "PJR-AB12", "--difficulty", "easy"]);
      expect(readFileSync(ticketPath, "utf8")).toContain("  difficulty: easy");
      expect(readEvents(registerDir, "PJR-AB12").at(-1)?.changes).toContainEqual({
        field: "difficulty",
        from: "-",
        to: "easy",
      });

      await runRegister(["update", "--id", "PJR-AB12", "--difficulty", "-"]);
      expect(readFileSync(ticketPath, "utf8")).not.toContain("  difficulty:");
      expect(readEvents(registerDir, "PJR-AB12").at(-1)?.changes).toContainEqual({
        field: "difficulty",
        from: "easy",
        to: "-",
      });
    });
  });

  it.each(["fully-guided", "condense", "draft"])(
    "add は %s と target を検証して個票へ書く",
    async (approach) => {
      await withRepo(async ({ root, registerDir }) => {
        writeApproachTargets(root);
        vi.spyOn(process.stdout, "write").mockReturnValue(true);

        await runRegister([
          "add",
          "--type",
          "todo",
          "--title",
          "成果物を直す",
          "--topic",
          "edit-deliverable",
          "--id",
          "PJR-AB12",
          "--approach",
          approach,
          "--target",
          "deliverable-doc",
        ]);

        const ticket = readFileSync(join(registerDir, "pjr-ab12-edit-deliverable.md"), "utf8");
        expect(ticket).toContain(`  approach: ${approach}`);
        expect(ticket).toContain("  targets:\n    - deliverable-doc");
        expect(readEvents(registerDir, "PJR-AB12")[0].changes).toEqual(
          expect.arrayContaining([
            { field: "approach", from: "", to: approach },
            { field: "targets", from: "", to: '["deliverable-doc"]' },
          ]),
        );
      });
    },
  );

  it.each(["project", "sample"])(
    "add / update は type: %s の sample を保守対象にでき、誤った対象では記帳しない",
    async (type) => {
      await withRepo(async ({ root, registerDir }) => {
        writeApproachTargets(root);
        const sampleDir = join(root, "docs/ja/kata/samples");
        mkdirSync(sampleDir, { recursive: true });
        writeFileSync(
          join(sampleDir, "example-sample.md"),
          `---\nspecdojo:\n  id: customer:example-sample\n  type: ${type}\n  status: draft\n  rulebook: none\n---\n\n# Sample\n`,
          "utf8",
        );
        vi.spyOn(process.stdout, "write").mockReturnValue(true);
        const stderr = vi.spyOn(process.stderr, "write").mockReturnValue(true);
        const addArgs = [
          "add",
          "--type",
          "todo",
          "--title",
          "sample を直す",
          "--topic",
          "edit-sample",
          "--id",
          "PJR-AB12",
          "--approach",
          "sample-maintenance",
          "--target",
          "customer:example-sample",
        ];
        const ticketPath = join(registerDir, "pjr-ab12-edit-sample.md");

        await runRegister([...addArgs, "--dry-run"]);
        expect(process.exitCode).not.toBe(1);
        expect(existsSync(ticketPath)).toBe(false);
        await runRegister(addArgs);
        expect(process.exitCode).not.toBe(1);
        expect(readFileSync(ticketPath, "utf8")).toContain("  approach: sample-maintenance");

        await runRegister([
          "update",
          "--id",
          "PJR-AB12",
          "--approach",
          "rulebook-maintenance",
          "--target",
          "specdojo:example-rulebook",
        ]);
        expect(process.exitCode).not.toBe(1);
        await runRegister([
          "update",
          "--id",
          "PJR-AB12",
          "--approach",
          "sample-maintenance",
          "--target",
          "customer:example-sample",
        ]);
        expect(process.exitCode).not.toBe(1);
        const before = readFileSync(ticketPath, "utf8");
        const eventsBefore = readEvents(registerDir, "PJR-AB12");
        expect(before).toContain("  targets:\n    - customer:example-sample");

        await runRegister(["update", "--id", "PJR-AB12", "--target", "deliverable-doc"]);
        expect(process.exitCode).toBe(1);
        expect(readFileSync(ticketPath, "utf8")).toBe(before);
        expect(readEvents(registerDir, "PJR-AB12")).toEqual(eventsBefore);

        process.exitCode = undefined;
        const invalidAddArgs = addArgs.map((arg) => (arg === "PJR-AB12" ? "PJR-CD34" : arg));
        await runRegister([...invalidAddArgs.slice(0, -1), "specdojo:example-rulebook"]);
        expect(process.exitCode).toBe(1);
        expect(stderr.mock.calls.map((call) => String(call[0])).join("")).toContain(
          "requires a sample document target",
        );
        expect(existsSync(join(registerDir, "pjr-cd34-edit-sample.md"))).toBe(false);
        expect(readEvents(registerDir, "PJR-AB12")).toEqual(eventsBefore);
      });
    },
  );

  it("add は DCT にある未作成成果物の doc id を target にできる", async () => {
    await withRepo(async ({ root, registerDir }) => {
      writeApproachTargets(root);
      vi.spyOn(process.stdout, "write").mockReturnValue(true);

      await runRegister([
        "add",
        "--type",
        "todo",
        "--title",
        "成果物を作る",
        "--topic",
        "create-deliverable",
        "--id",
        "PJR-AB12",
        "--approach",
        "bootstrap",
        "--target",
        "prj-0001:uncreated",
      ]);

      const ticket = readFileSync(join(registerDir, "pjr-ab12-create-deliverable.md"), "utf8");
      expect(ticket).toContain("  approach: bootstrap");
      expect(ticket).toContain("  targets:\n    - prj-0001:uncreated");
    });
  });

  it("add は approach がない target を複数回指定できる", async () => {
    await withRepo(async ({ root, registerDir }) => {
      writeApproachTargets(root);
      vi.spyOn(process.stdout, "write").mockReturnValue(true);

      await runRegister([
        "add",
        "--type",
        "todo",
        "--title",
        "複数文書を直す",
        "--topic",
        "edit-documents",
        "--id",
        "PJR-AB12",
        "--target",
        "deliverable-doc",
        "--target",
        "specdojo:example-rulebook",
      ]);

      const ticket = readFileSync(join(registerDir, "pjr-ab12-edit-documents.md"), "utf8");
      expect(ticket).not.toContain("  approach:");
      expect(ticket).toContain(
        "  targets:\n    - deliverable-doc\n    - specdojo:example-rulebook",
      );
    });
  });

  it("add は繰り返し指定した --from を derived_from と event に記録する", async () => {
    await withRepo(async ({ registerDir }) => {
      for (const id of ["PJR-CD34", "PJR-EF56"]) {
        writeFileSync(
          join(registerDir, `${id.toLowerCase()}-source.md`),
          buildTicket(id, [
            "item_status: open",
            "priority: medium",
            'registered_at: "2026-08-01T12:00:00Z"',
          ]),
          "utf8",
        );
      }
      vi.spyOn(process.stdout, "write").mockReturnValue(true);

      await runRegister([
        "add",
        "--type",
        "todo",
        "--title",
        "派生作業",
        "--topic",
        "derived-work",
        "--id",
        "PJR-AB12",
        "--from",
        "PJR-CD34",
        "--from",
        "PJR-EF56",
      ]);

      const ticket = readFileSync(join(registerDir, "pjr-ab12-derived-work.md"), "utf8");
      expect(ticket).toContain("  derived_from:\n    - PJR-CD34\n    - PJR-EF56");
      expect(readEvents(registerDir, "PJR-AB12")[0].changes).toContainEqual({
        field: "derived_from",
        from: "",
        to: '["PJR-CD34","PJR-EF56"]',
      });
    });
  });

  it("depends_on を add/update で置換・削除し、event と history に記録する", async () => {
    await withRepo(async ({ registerDir }) => {
      for (const id of ["PJR-CD34", "PJR-EF56"]) {
        const filename = `${id.toLowerCase()}-topic.md`;
        const content = buildTicket(id, ["item_status: open", "priority: high"]);
        writeFileSync(join(registerDir, filename), content);
        writeInitialEvent(registerDir, id, filename, content);
      }
      const stdout = vi.spyOn(process.stdout, "write").mockReturnValue(true);
      await runRegister([
        "add",
        "--type",
        "todo",
        "--title",
        "順序あり",
        "--topic",
        "dependent",
        "--id",
        "PJR-AB12",
        "--depends-on",
        "PJR-CD34",
        "--depends-on",
        "PJR-EF56",
      ]);
      const ticketPath = join(registerDir, "pjr-ab12-dependent.md");
      expect(readFileSync(ticketPath, "utf8")).toContain(
        "  depends_on:\n    - PJR-CD34\n    - PJR-EF56",
      );
      expect(readEvents(registerDir, "PJR-AB12")[0].changes).toContainEqual({
        field: "depends_on",
        from: "",
        to: '["PJR-CD34","PJR-EF56"]',
      });
      await runRegister(["update", "--id", "PJR-AB12", "--depends-on", "PJR-EF56"]);
      await runRegister(["update", "--id", "PJR-AB12", "--depends-on", "-"]);
      expect(readFileSync(ticketPath, "utf8")).not.toContain("depends_on:");
      expect(readEvents(registerDir, "PJR-AB12").at(-1)?.changes).toContainEqual({
        field: "depends_on",
        from: '["PJR-EF56"]',
        to: "-",
      });
      await runRegister(["build"]);
      expect(process.exitCode).toBeUndefined();
      stdout.mockClear();
      await runRegister(["history", "--id", "PJR-AB12"]);
      expect(stdout.mock.calls.flat().join("")).toContain("depends_on");
    });
  });

  it.each([
    ["PJR-ZZ99", "Depends-on item not found"],
    ["PJR-AB12", "cannot depend on itself"],
  ])("不正な --depends-on %s を書き込み前に拒否する", async (ref, message) => {
    await withRepo(async ({ registerDir }) => {
      const stderr = vi.spyOn(process.stderr, "write").mockReturnValue(true);
      await runRegister([
        "add",
        "--type",
        "todo",
        "--title",
        "依存",
        "--id",
        "PJR-AB12",
        "--topic",
        "dependency",
        "--depends-on",
        ref,
      ]);
      expect(process.exitCode).toBe(1);
      expect(stderr.mock.calls.flat().join("")).toContain(message);
      expect(existsSync(join(registerDir, "pjr-ab12-dependency.md"))).toBe(false);
      expect(existsSync(registerEventFilePath(registerDir, "PJR-AB12"))).toBe(false);
    });
  });

  it("循環する update を拒否し、手編集の循環も build で拒否する", async () => {
    await withRepo(async ({ registerDir }) => {
      for (const id of ["PJR-AB12", "PJR-CD34"]) {
        const filename = `${id.toLowerCase()}-topic.md`;
        const content = buildTicket(id, [
          "item_status: open",
          "priority: high",
          ...(id === "PJR-AB12" ? ["depends_on: [PJR-CD34]"] : []),
        ]);
        writeFileSync(join(registerDir, filename), content);
        writeInitialEvent(registerDir, id, filename, content);
      }
      const path = join(registerDir, "pjr-cd34-topic.md");
      const before = readFileSync(path, "utf8");
      const eventsBefore = readFileSync(registerEventFilePath(registerDir, "PJR-CD34"), "utf8");
      const stderr = vi.spyOn(process.stderr, "write").mockReturnValue(true);
      await runRegister(["update", "--id", "PJR-CD34", "--depends-on", "PJR-AB12"]);
      expect(process.exitCode).toBe(1);
      expect(readFileSync(path, "utf8")).toBe(before);
      expect(readFileSync(registerEventFilePath(registerDir, "PJR-CD34"), "utf8")).toBe(
        eventsBefore,
      );
      writeFileSync(
        path,
        before.replace("  item_status: open", "  item_status: open\n  depends_on: [PJR-AB12]"),
      );
      process.exitCode = undefined;
      stderr.mockClear();
      await runRegister(["build"]);
      expect(process.exitCode).toBe(1);
      expect(stderr.mock.calls.flat().join("")).toContain("depends_on cycle");
    });
  });

  it("add は存在しない --from と自己参照を拒否する", async () => {
    await withRepo(async ({ registerDir }) => {
      const stderr = vi.spyOn(process.stderr, "write").mockReturnValue(true);

      await runRegister([
        "add",
        "--type",
        "todo",
        "--title",
        "存在しない元項目",
        "--topic",
        "missing-source",
        "--id",
        "PJR-AB12",
        "--from",
        "PJR-CD34",
      ]);
      expect(process.exitCode).toBe(1);
      expect(stderr.mock.calls.map((call) => String(call[0])).join("")).toContain(
        "Derived-from item not found: PJR-CD34",
      );
      expect(existsSync(join(registerDir, "pjr-ab12-missing-source.md"))).toBe(false);

      process.exitCode = undefined;
      stderr.mockClear();
      await runRegister([
        "add",
        "--type",
        "todo",
        "--title",
        "自己参照",
        "--topic",
        "self-source",
        "--id",
        "PJR-AB12",
        "--from",
        "PJR-AB12",
      ]);
      expect(process.exitCode).toBe(1);
      expect(stderr.mock.calls.map((call) => String(call[0])).join("")).toContain(
        "Item PJR-AB12 cannot derive from itself",
      );
    });
  });

  it("add は approach と target の不一致をファイル作成前に拒否する", async () => {
    await withRepo(async ({ root, registerDir }) => {
      writeApproachTargets(root);
      vi.spyOn(process.stdout, "write").mockReturnValue(true);
      const stderr = vi.spyOn(process.stderr, "write").mockReturnValue(true);

      await runRegister([
        "add",
        "--type",
        "todo",
        "--title",
        "誤った対象",
        "--topic",
        "wrong-target",
        "--id",
        "PJR-AB12",
        "--approach",
        "rulebook-maintenance",
        "--target",
        "deliverable-doc",
      ]);

      expect(process.exitCode).toBe(1);
      expect(stderr.mock.calls.map((call) => String(call[0])).join("")).toContain(
        "requires a rulebook document target",
      );
      expect(existsSync(join(registerDir, "pjr-ab12-wrong-target.md"))).toBe(false);
    });
  });

  it("add は --source と互換の追加 --target を sources に記録し、追加 --target に警告を出す", async () => {
    await withRepo(async ({ root, registerDir }) => {
      writeApproachTargets(root);
      vi.spyOn(process.stdout, "write").mockReturnValue(true);
      const stderr = vi.spyOn(process.stderr, "write").mockReturnValue(true);

      await runRegisterFresh([
        "add",
        "--type",
        "todo",
        "--title",
        "rulebook を作る",
        "--topic",
        "author-rulebook",
        "--id",
        "PJR-AB12",
        "--approach",
        "rulebook-authoring",
        "--target",
        "customer:payment-rulebook",
        "--target",
        "deliverable-doc",
        "--source",
        "docs/ja/product/*.md",
      ]);

      const ticket = readFileSync(join(registerDir, "pjr-ab12-author-rulebook.md"), "utf8");
      expect(ticket).toContain("  targets:\n    - customer:payment-rulebook");
      expect(ticket).toContain("  sources:\n    - deliverable-doc\n    - docs/ja/product/*.md");
      expect(stderrText(stderr)).toContain(
        "WARN: register --target with *-authoring exemplars after the first target is deprecated. Pass the document once with --target and each exemplar with --source (e.g. `specdojo register add ... --target <doc-id> --source <exemplar>`).",
      );
      expect(readEvents(registerDir, "PJR-AB12")[0].changes).toEqual(
        expect.arrayContaining([
          {
            field: "sources",
            from: "",
            to: '["deliverable-doc","docs/ja/product/*.md"]',
          },
        ]),
      );
    });
  });

  it.each([
    {
      title: "支払い方法をどこまで扱うか",
      topic: "item",
      warning: true,
    },
    {
      title: "支払い方法を README に記載する",
      topic: "readme",
      warning: true,
    },
    {
      title: "Clarify supported payment methods",
      topic: "clarify-supported-payment-methods",
      warning: false,
    },
    {
      title: "item",
      topic: "item",
      warning: false,
    },
  ])(
    "add は省略した topic をタイトルから $topic として作り、必要な場合だけ警告する",
    async ({ title, topic, warning }) => {
      await withRepo(async ({ registerDir }) => {
        const stdout = vi.spyOn(process.stdout, "write").mockReturnValue(true);

        await runRegister([
          "add",
          "--type",
          "todo",
          "--title",
          title,
          "--id",
          "PJR-AB12",
          "--registered",
          "2026-08-01T00:00:00Z",
        ]);

        expect(existsSync(join(registerDir, `pjr-ab12-${topic}.md`))).toBe(true);
        const output = stdout.mock.calls.map(([message]) => String(message)).join("");
        if (warning) {
          expect(output).toContain(`Warning: derived topic "${topic}" may not describe the title.`);
          expect(output).toContain("Specify --topic");
          expect(output).toContain("register update --topic");
        } else {
          expect(output).not.toContain("Warning: derived topic");
        }
      });
    },
  );

  it("add は既存 ID と衝突する場合に stderr へ理由を出して失敗する", async () => {
    await withRepo(async ({ registerDir }) => {
      writeFileSync(join(registerDir, "pjr-index.md"), buildIndex([]), "utf8");
      writeFileSync(
        join(registerDir, "pjr-ab12-topic.md"),
        buildTicket("PJR-AB12", ["item_status: open", "priority: high"]),
        "utf8",
      );
      vi.spyOn(process.stdout, "write").mockReturnValue(true);
      const stderr = vi.spyOn(process.stderr, "write").mockReturnValue(true);

      await runRegister([
        "add",
        "--type",
        "todo",
        "--title",
        "重複",
        "--id",
        "PJR-AB12",
        "--registered",
        "2026-08-01T00:00:00Z",
      ]);

      expect(process.exitCode).toBe(1);
      expect(String(stderr.mock.calls[0][0])).toMatch(
        /ID already exists in the project register: PJR-AB12/,
      );
    });
  });

  it("add は title と description の山括弧プレースホルダを個票本文で code span 化する", async () => {
    await withRepo(async ({ registerDir }) => {
      writeFileSync(join(registerDir, "pjr-index.md"), buildIndex([]), "utf8");
      vi.spyOn(process.stdout, "write").mockReturnValue(true);

      await runRegister([
        "add",
        "--type",
        "todo",
        "--title",
        "dct-<domain>.yaml のプレースホルダを扱う",
        "--description",
        "dct-<domain>.yaml と <phase>. を確認する。",
        "--topic",
        "angle-placeholder",
        "--id",
        "PJR-AB12",
        "--registered",
        "2026-08-01T00:00:00Z",
      ]);

      const ticket = readFileSync(join(registerDir, "pjr-ab12-angle-placeholder.md"), "utf8");
      expect(ticket).toContain("# PJR-AB12 `dct-<domain>.yaml` のプレースホルダを扱う");
      expect(ticket).toContain("`dct-<domain>.yaml` と `<phase>`. を確認する。");
    });
  });

  it("build は個票ファイル名と frontmatter ID の不一致を検出して失敗する", async () => {
    await withRepo(async ({ registerDir }) => {
      writeFileSync(
        join(registerDir, "pjr-ab12-topic.md"),
        buildTicket("PJR-CD34", ["item_status: open", "priority: high"]),
        "utf8",
      );
      const stderr = vi.spyOn(process.stderr, "write").mockReturnValue(true);

      await runRegister(["build"]);

      expect(process.exitCode).toBe(1);
      expect(String(stderr.mock.calls[0][0])).toContain(
        'pjr-ab12-topic.md: PJR-AB12 must match frontmatter id "prj-0001:pjr-cd34-topic"',
      );
    });
  });

  it.each([
    "--reserve",
    "--local",
    "--strict-sync",
    "--integration-branch",
    "--integration-worktree",
  ])("%s は廃止済みのため Commander の未知オプションとして拒否する", async (removedOption) => {
    const removedArgs = [removedOption];
    if (removedOption.startsWith("--integration-")) removedArgs.push("value");
    await expect(
      runRegister(["add", "--type", "todo", "--title", "x", ...removedArgs]),
    ).rejects.toThrow(new RegExp(`unknown option '${removedOption}`));
  });

  it("状態遷移（start / close）は個票 frontmatter を更新する", async () => {
    await withRepo(async ({ registerDir }) => {
      const ticketPath = join(registerDir, "pjr-ab12-topic.md");
      writeFileSync(join(registerDir, "pjr-index.md"), buildIndex([]), "utf8");
      writeFileSync(
        ticketPath,
        buildTicket("PJR-AB12", [
          "item_status: open",
          "priority: high",
          "owner: ARC",
          'registered_at: "2026-08-01T12:00:00Z"',
        ]),
        "utf8",
      );
      vi.spyOn(process.stdout, "write").mockReturnValue(true);

      await runRegister(["start", "--id", "PJR-AB12", "--by", "codex"]);
      const started = readFileSync(ticketPath, "utf8");
      expect(started).toContain("  item_status: in-progress");
      expect(readEvents(registerDir, "PJR-AB12")[0]).toMatchObject({
        action: "start",
        actor: "codex",
        from_status: "open",
        to_status: "in-progress",
      });

      // 同じ遷移の再実行は現在値もイベント列も増やさない。
      await runRegister(["start", "--id", "PJR-AB12", "--by", "codex"]);
      expect(readEvents(registerDir, "PJR-AB12")).toHaveLength(1);

      await runRegister([
        "close",
        "--id",
        "PJR-AB12",
        "--completed",
        "2026-08-05T10:15:30Z",
        "--conclusion",
        "初期値を決定した",
        "--by",
        "po",
      ]);

      const closed = readFileSync(ticketPath, "utf8");
      expect(closed).toContain("  item_status: done");
      expect(closed).toContain('  completed_at: "2026-08-05T10:15:30Z"');
      expect(closed).toContain("  conclusion: 初期値を決定した");
      // 文書成熟度（status）は登録項目の処理状態とは別軸で昇格する。
      expect(closed).toContain("  status: ready");
      const events = readEvents(registerDir, "PJR-AB12");
      expect(events).toHaveLength(2);
      expect(events[1]).toMatchObject({
        action: "close",
        actor: "po",
        previous_event_id: events[0].id,
        from_status: "in-progress",
        to_status: "done",
      });
    });
  });

  it("register actor は agent alias を実体名へ解決して event に記録する", async () => {
    await withRepo(async ({ registerDir }) => {
      const ticketPath = join(registerDir, "pjr-ab12-topic.md");
      writeFileSync(
        ticketPath,
        buildTicket("PJR-AB12", ["item_status: open", "priority: high"]),
        "utf8",
      );
      vi.spyOn(process.stdout, "write").mockReturnValue(true);

      await runRegister(["start", "--id", "PJR-AB12", "--by", "legacy-codex"]);

      expect(readEvents(registerDir, "PJR-AB12")[0]).toMatchObject({
        action: "start",
        actor: "codex",
      });
    });
  });

  it("register actor は予約名を受け付ける", async () => {
    await withRepo(async ({ registerDir }) => {
      const ticketPath = join(registerDir, "pjr-ab12-topic.md");
      writeFileSync(
        ticketPath,
        buildTicket("PJR-AB12", ["item_status: open", "priority: high"]),
        "utf8",
      );
      vi.spyOn(process.stdout, "write").mockReturnValue(true);

      await runRegister(["start", "--id", "PJR-AB12", "--by", "specdojo-orchestrator"]);

      expect(readEvents(registerDir, "PJR-AB12")[0].actor).toBe("specdojo-orchestrator");
    });
  });

  it("register actor は名簿にも予約一覧にもない値を変更前に拒否する", async () => {
    await withRepo(async ({ registerDir }) => {
      const ticketPath = join(registerDir, "pjr-ab12-topic.md");
      const original = buildTicket("PJR-AB12", ["item_status: open", "priority: high"]);
      writeFileSync(ticketPath, original, "utf8");
      const stderr = vi.spyOn(process.stderr, "write").mockReturnValue(true);

      await runRegister(["start", "--id", "PJR-AB12", "--by", "PO"]);

      expect(process.exitCode).toBe(1);
      expect(stderr.mock.calls.map((call) => String(call[0])).join("")).toContain(
        'Unknown register actor: "PO"',
      );
      expect(readFileSync(ticketPath, "utf8")).toBe(original);
      expect(existsSync(registerEventFilePath(registerDir, "PJR-AB12"))).toBe(false);
    });
  });

  it("update --autopilot は夜間承認を event 付きで設定・解除する", async () => {
    await withRepo(async ({ registerDir }) => {
      const ticketPath = join(registerDir, "pjr-ab12-topic.md");
      writeFileSync(
        ticketPath,
        buildTicket("PJR-AB12", [
          "item_status: open",
          "priority: high",
          "owner: ARC",
          'registered_at: "2026-08-01T12:00:00Z"',
        ]),
        "utf8",
      );
      vi.spyOn(process.stdout, "write").mockReturnValue(true);

      await runRegister([
        "update",
        "--id",
        "PJR-AB12",
        "--autopilot",
        "approved",
        "--by",
        "po",
        "--reason",
        "completion conditions approved",
      ]);
      expect(readFileSync(ticketPath, "utf8")).toContain("  autopilot: approved");
      expect(readEvents(registerDir, "PJR-AB12")[0].changes).toContainEqual({
        field: "autopilot",
        from: "-",
        to: "approved",
      });

      await runRegister([
        "update",
        "--id",
        "PJR-AB12",
        "--autopilot",
        "-",
        "--by",
        "po",
        "--reason",
        "approval revoked",
      ]);
      expect(readFileSync(ticketPath, "utf8")).not.toContain("  autopilot:");
      expect(readEvents(registerDir, "PJR-AB12")[1].changes).toContainEqual({
        field: "autopilot",
        from: "approved",
        to: "-",
      });
    });
  });

  it.each([
    { command: "close", expectedStatus: "done", expectedDocumentStatus: "ready" },
    { command: "reject", expectedStatus: "rejected", expectedDocumentStatus: "deprecated" },
    { command: "defer", expectedStatus: "deferred", expectedDocumentStatus: "draft" },
  ])(
    "$command は note 以外の item_type を従来どおり終端できる",
    async ({ command, expectedStatus, expectedDocumentStatus }) => {
      await withRepo(async ({ registerDir }) => {
        const ticketPath = join(registerDir, "pjr-ab12-topic.md");
        writeFileSync(join(registerDir, "pjr-index.md"), buildIndex([]), "utf8");
        writeFileSync(
          ticketPath,
          buildTicket("PJR-AB12", ["item_status: open", "priority: high"]),
          "utf8",
        );
        vi.spyOn(process.stdout, "write").mockReturnValue(true);

        await runRegister([command, "--id", "PJR-AB12"]);

        const updated = readFileSync(ticketPath, "utf8");
        expect(updated).toContain(`  item_status: ${expectedStatus}`);
        expect(updated).toContain(`  status: ${expectedDocumentStatus}`);
      });
    },
  );

  it.each([{ statusArgs: [] }, { statusArgs: ["--status", "done"] }])(
    "note を close（$statusArgs）で done にし、build の状態別一覧と reopen に反映する",
    async ({ statusArgs }) => {
      await withRepo(async ({ registerDir }) => {
        const ticketPath = join(registerDir, "pjr-ab12-topic.md");
        writeFileSync(
          ticketPath,
          buildTicket("PJR-AB12", ["item_status: open", "priority: high"]).replace(
            "  item_type: todo",
            "  item_type: note",
          ),
          "utf8",
        );
        for (const [id, status] of [
          ["PJR-CD34", "done"],
          ["PJR-EF56", "open"],
        ]) {
          const filename = `pjr-${id.slice("PJR-".length).toLowerCase()}-topic.md`;
          const ticket = buildTicket(id, [`item_status: ${status}`, "priority: high"]);
          writeFileSync(join(registerDir, filename), ticket, "utf8");
          writeInitialEvent(registerDir, id, filename, ticket);
        }
        vi.spyOn(process.stdout, "write").mockReturnValue(true);

        await runRegister([
          "close",
          "--id",
          "PJR-AB12",
          ...statusArgs,
          "--completed",
          "2026-11-28T07:30:00Z",
          "--conclusion",
          "運用ガイドへ移した",
        ]);

        expect(process.exitCode).toBeUndefined();
        const closed = readFileSync(ticketPath, "utf8");
        expect(closed).toContain("  item_status: done");
        expect(closed).toContain('  completed_at: "2026-11-28T07:30:00Z"');
        expect(closed).toContain("  conclusion: 運用ガイドへ移した");
        expect(readEvents(registerDir, "PJR-AB12")[0]).toMatchObject({
          action: "close",
          from_status: "open",
          to_status: "done",
        });

        await runRegister(["build", "--scope", "register"]);
        expect(process.exitCode).toBeUndefined();
        const views = readFileSync(join(registerDir, "generated/pjr-views-by-status.md"), "utf8");
        const open = views.match(/### \d+\.\d+\. open\n([\s\S]*?)(?=\n### |$)/)?.[1];
        const done = views.match(/### \d+\.\d+\. done\n([\s\S]*?)(?=\n### |$)/)?.[1];
        expect(open).toContain("| PJR-EF56 | open |");
        expect(open).not.toContain("PJR-AB12");
        expect(done).toContain("| PJR-AB12 | done |");
        expect(done).toContain("| PJR-CD34 | done |");

        await runRegister(["reopen", "--id", "PJR-AB12"]);
        expect(process.exitCode).toBeUndefined();
        const reopened = readFileSync(ticketPath, "utf8");
        expect(reopened).toContain("  item_status: open");
        expect(reopened).not.toContain("  completed_at:");
        expect(reopened).toContain("  conclusion: 運用ガイドへ移した");
        expect(readEvents(registerDir, "PJR-AB12")[1]).toMatchObject({
          action: "reopen",
          from_status: "done",
          to_status: "open",
        });
      });
    },
  );

  it.each([
    {
      args: ["--status", "decided", "--conclusion", "古くなった"],
      message: 'only allows "done" for close',
    },
    ...["open", "rejected", "deferred"].map((status) => ({
      args: ["--status", status, "--conclusion", "古くなった"],
      message: '--status must be "done" or "decided"',
    })),
    ...[[], ["--conclusion", ""], ["--conclusion", "  "], ["--conclusion", "-"]].map((args) => ({
      args,
      message: '--conclusion is required for item type "note"',
    })),
  ])("note の不正な close（$args）を変更せず拒否する", async ({ args, message }) => {
    await withRepo(async ({ registerDir }) => {
      const ticketPath = join(registerDir, "pjr-ab12-topic.md");
      const original = buildTicket("PJR-AB12", [
        "item_status: open",
        "priority: high",
        "conclusion: 以前の記録",
      ]).replace("  item_type: todo", "  item_type: note");
      writeFileSync(ticketPath, original, "utf8");
      vi.spyOn(process.stdout, "write").mockReturnValue(true);
      const stderr = vi.spyOn(process.stderr, "write").mockReturnValue(true);

      await runRegister(["close", "--id", "PJR-AB12", ...args]);

      expect(process.exitCode).toBe(1);
      const error = stderr.mock.calls.map((call) => String(call[0])).join("");
      expect(error).toContain(message);
      if (!args.includes("--status")) {
        expect(error).toContain("where the note was moved or why it became obsolete");
      }
      expect(readFileSync(ticketPath, "utf8")).toBe(original);
      expect(existsSync(registerEventFilePath(registerDir, "PJR-AB12"))).toBe(false);
      expect(existsSync(join(registerDir, "generated"))).toBe(false);
    });
  });

  it.each(["reject", "defer"])(
    "%s は note を書き換えず終了コード 1 で拒否する",
    async (command) => {
      await withRepo(async ({ registerDir }) => {
        const ticketPath = join(registerDir, "pjr-ab12-topic.md");
        writeFileSync(join(registerDir, "pjr-index.md"), buildIndex([]), "utf8");
        const original = buildTicket("PJR-AB12", ["item_status: open", "priority: high"]).replace(
          "  item_type: todo",
          "  item_type: note",
        );
        writeFileSync(ticketPath, original, "utf8");
        vi.spyOn(process.stdout, "write").mockReturnValue(true);
        const stderr = vi.spyOn(process.stderr, "write").mockReturnValue(true);

        await runRegister([command, "--id", "PJR-AB12"]);

        expect(process.exitCode).toBe(1);
        expect(stderr.mock.calls.map((call) => String(call[0])).join("")).toContain(
          `Cannot ${command} PJR-AB12: item type "note" does not use rejected or deferred`,
        );
        expect(stderr.mock.calls.map((call) => String(call[0])).join("")).toContain(
          'Use "register close" to mark a no-longer-needed note as "done"',
        );
        expect(readFileSync(ticketPath, "utf8")).toBe(original);
        expect(existsSync(registerEventFilePath(registerDir, "PJR-AB12"))).toBe(false);
      });
    },
  );

  it("handoff を template の章で起票し、受け取った主体で close して done にする", async () => {
    await withRepo(async ({ registerDir }) => {
      writeFileSync(join(registerDir, "pjr-index.md"), buildIndex([]), "utf8");
      vi.spyOn(process.stdout, "write").mockReturnValue(true);

      await runRegister([
        "add",
        "--type",
        "handoff",
        "--title",
        "夜のセッションから朝のセッションへ",
        "--topic",
        "night-to-morning",
        "--id",
        "PJR-AB12",
      ]);

      const ticketPath = join(registerDir, "pjr-ab12-night-to-morning.md");
      const ticket = readFileSync(ticketPath, "utf8");
      expect(ticket).toContain("  item_type: handoff");
      expect(ticket).toContain("  item_status: open");
      expect(ticket.match(/^## \d+\. .+$/gm)).toEqual([
        "## 1. 引き継ぎ元と先",
        "## 2. 有効な承認の範囲",
        "## 3. 進行中",
        "## 4. 判断待ち",
        "## 5. 注意点",
        "## 6. 関連ドキュメント",
      ]);

      await runRegister(["close", "--id", "PJR-AB12", "--by", "codex"]);

      expect(readFileSync(ticketPath, "utf8")).toContain("  item_status: done");
      expect(readEvents(registerDir, "PJR-AB12").at(-1)).toMatchObject({
        action: "close",
        actor: "codex",
        from_status: "open",
        to_status: "done",
      });
    });
  });

  it.each([["start"], ["wait"], ["review"], ["reject"], ["defer"]])(
    "%s は handoff を書き換えず終了コード 1 で拒否する",
    async (command) => {
      await withRepo(async ({ registerDir }) => {
        const ticketPath = join(registerDir, "pjr-ab12-topic.md");
        writeFileSync(join(registerDir, "pjr-index.md"), buildIndex([]), "utf8");
        const original = buildTicket("PJR-AB12", ["item_status: open", "priority: high"]).replace(
          "  item_type: todo",
          "  item_type: handoff",
        );
        writeFileSync(ticketPath, original, "utf8");
        vi.spyOn(process.stdout, "write").mockReturnValue(true);
        const stderr = vi.spyOn(process.stderr, "write").mockReturnValue(true);

        await runRegister([command, "--id", "PJR-AB12"]);

        expect(process.exitCode).toBe(1);
        expect(stderr.mock.calls.map((call) => String(call[0])).join("")).toContain(
          'item type "handoff" only allows status "open" or "done"',
        );
        expect(readFileSync(ticketPath, "utf8")).toBe(original);
        expect(existsSync(registerEventFilePath(registerDir, "PJR-AB12"))).toBe(false);
      });
    },
  );

  it("close は作業内容の表に理由のない open の行が残る個票を書き換えず終了コード 1 で拒否する", async () => {
    await withRepo(async ({ registerDir }) => {
      const ticketPath = join(registerDir, "pjr-ab12-topic.md");
      writeFileSync(join(registerDir, "pjr-index.md"), buildIndex([]), "utf8");
      const original = [
        buildTicket("PJR-AB12", ["item_status: in-progress", "priority: high"]),
        "## 3. 作業内容",
        "",
        "| No  | 作業 | 担当 | 状態 | メモ |",
        "| --- | ---- | ---- | ---- | ---- |",
        "| 1   | 実装 | DEV  | done | -    |",
        "| 2   | 文書 | DEV  | open | -    |",
        "",
      ].join("\n");
      writeFileSync(ticketPath, original, "utf8");
      vi.spyOn(process.stdout, "write").mockReturnValue(true);
      const stderr = vi.spyOn(process.stderr, "write").mockReturnValue(true);

      await runRegister(["close", "--id", "PJR-AB12"]);

      expect(process.exitCode).toBe(1);
      expect(stderr.mock.calls.map((call) => String(call[0])).join("")).toContain(
        'Cannot close PJR-AB12: the 作業内容 table of PJR-AB12 does not match the work done: row 2 is "open" without a reason in メモ',
      );
      expect(readFileSync(ticketPath, "utf8")).toBe(original);
      expect(existsSync(registerEventFilePath(registerDir, "PJR-AB12"))).toBe(false);
    });
  });

  it("close は作業内容の表の行がすべて done か理由つきで残された個票を終端できる", async () => {
    await withRepo(async ({ registerDir }) => {
      const ticketPath = join(registerDir, "pjr-ab12-topic.md");
      writeFileSync(join(registerDir, "pjr-index.md"), buildIndex([]), "utf8");
      writeFileSync(
        ticketPath,
        [
          buildTicket("PJR-AB12", ["item_status: in-progress", "priority: high"]),
          "## 3. 作業内容",
          "",
          "| No  | 作業       | 担当 | 状態 | メモ                         |",
          "| --- | ---------- | ---- | ---- | ---------------------------- |",
          "| 1   | 実装       | DEV  | done | -                            |",
          "| 2   | grade 起動 | DEV  | open | executor から起動できないため |",
          "",
        ].join("\n"),
        "utf8",
      );
      vi.spyOn(process.stdout, "write").mockReturnValue(true);

      await runRegister(["close", "--id", "PJR-AB12"]);

      expect(process.exitCode).toBeUndefined();
      expect(readFileSync(ticketPath, "utf8")).toContain("  item_status: done");
    });
  });

  it("update は note の内容を従来どおり更新できる", async () => {
    await withRepo(async ({ registerDir }) => {
      const ticketPath = join(registerDir, "pjr-ab12-topic.md");
      writeFileSync(join(registerDir, "pjr-index.md"), buildIndex([]), "utf8");
      writeFileSync(
        ticketPath,
        buildTicket("PJR-AB12", ["item_status: open", "priority: high"]).replace(
          "  item_type: todo",
          "  item_type: note",
        ),
        "utf8",
      );
      vi.spyOn(process.stdout, "write").mockReturnValue(true);

      await runRegister(["update", "--id", "PJR-AB12", "--description", "新しい事実を追記した。"]);

      const updated = readFileSync(ticketPath, "utf8");
      expect(updated).toContain("  item_type: note");
      expect(updated).toContain("  item_status: open");
      expect(updated).toContain("新しい事実を追記した。");
    });
  });

  it("wait はブロック理由を記録し、waiting を離れると event に残して削除する", async () => {
    await withRepo(async ({ registerDir }) => {
      const ticketPath = join(registerDir, "pjr-ab12-topic.md");
      writeFileSync(join(registerDir, "pjr-index.md"), buildIndex([]), "utf8");
      writeFileSync(
        ticketPath,
        buildTicket("PJR-AB12", [
          "item_status: open",
          "priority: high",
          'registered_at: "2026-08-01T12:00:00Z"',
        ]),
        "utf8",
      );
      vi.spyOn(process.stdout, "write").mockReturnValue(true);

      await runRegister([
        "wait",
        "--id",
        "PJR-AB12",
        "--reason",
        "dct-<domain>.yaml と <phase>. を確認する",
      ]);

      const waiting = readFileSync(ticketPath, "utf8");
      expect(waiting).toContain('block_reason: "`dct-<domain>.yaml` と `<phase>`. を確認する"');
      expect(waiting).not.toContain("conclusion:");

      await runRegister(["start", "--id", "PJR-AB12"]);
      const started = readFileSync(ticketPath, "utf8");
      expect(started).toContain("item_status: in-progress");
      expect(started).not.toContain("block_reason:");
      expect(readEvents(registerDir, "PJR-AB12").at(-1)?.changes).toContainEqual({
        field: "block_reason",
        from: "`dct-<domain>.yaml` と `<phase>`. を確認する",
        to: "-",
      });

      await runRegister(["review", "--id", "PJR-AB12"]);
      await runRegister(["close", "--id", "PJR-AB12", "--completed", "2026-08-05T10:15:30Z"]);

      const completed = readFileSync(ticketPath, "utf8");
      expect(completed).toContain("item_status: done");
      expect(completed).not.toContain("block_reason:");
      expect(completed).not.toContain("conclusion:");
    });
  });

  it.each([
    { command: "review", extraArgs: [] },
    { command: "close", extraArgs: ["--completed", "2026-08-05T10:15:30Z"] },
    { command: "reject", extraArgs: ["--completed", "2026-08-05T10:15:30Z"] },
    { command: "defer", extraArgs: [] },
  ])("$command は waiting の block_reason を削除する", async ({ command, extraArgs }) => {
    await withRepo(async ({ registerDir }) => {
      const ticketPath = join(registerDir, "pjr-ab12-topic.md");
      writeFileSync(join(registerDir, "pjr-index.md"), buildIndex([]), "utf8");
      writeFileSync(
        ticketPath,
        buildTicket("PJR-AB12", [
          "item_status: waiting",
          "priority: high",
          "block_reason: dependency unavailable",
        ]),
        "utf8",
      );
      vi.spyOn(process.stdout, "write").mockReturnValue(true);

      await runRegister([command, "--id", "PJR-AB12", ...extraArgs]);

      expect(readFileSync(ticketPath, "utf8")).not.toContain("block_reason:");
      expect(readEvents(registerDir, "PJR-AB12").at(-1)?.changes).toContainEqual({
        field: "block_reason",
        from: "dependency unavailable",
        to: "-",
      });
    });
  });

  it("wait の旧 --conclusion オプションも block_reason へ記録する", async () => {
    await withRepo(async ({ registerDir }) => {
      const ticketPath = join(registerDir, "pjr-ab12-topic.md");
      writeFileSync(join(registerDir, "pjr-index.md"), buildIndex([]), "utf8");
      writeFileSync(
        ticketPath,
        buildTicket("PJR-AB12", ["item_status: open", "priority: high"]),
        "utf8",
      );
      vi.spyOn(process.stdout, "write").mockReturnValue(true);
      const stderr = vi.spyOn(process.stderr, "write").mockReturnValue(true);

      await runRegisterFresh(["wait", "--id", "PJR-AB12", "--conclusion", "互換オプション"]);

      const waiting = readFileSync(ticketPath, "utf8");
      expect(waiting).toContain("block_reason: 互換オプション");
      expect(waiting).not.toContain("conclusion:");
      expect(stderrText(stderr)).toContain(
        'WARN: register wait --conclusion is deprecated. Use --reason instead (e.g. `specdojo register wait --id PJR-XXXX --reason "<text>"`).',
      );
    });
  });

  it("wait --reason と close --conclusion は正規の指定なので非推奨の警告を出さない", async () => {
    await withRepo(async ({ registerDir }) => {
      const ticketPath = join(registerDir, "pjr-ab12-topic.md");
      writeFileSync(join(registerDir, "pjr-index.md"), buildIndex([]), "utf8");
      writeFileSync(
        ticketPath,
        buildTicket("PJR-AB12", ["item_status: open", "priority: high"]),
        "utf8",
      );
      vi.spyOn(process.stdout, "write").mockReturnValue(true);
      const stderr = vi.spyOn(process.stderr, "write").mockReturnValue(true);

      await runRegisterFresh(["wait", "--id", "PJR-AB12", "--reason", "回答待ち"]);
      await runRegisterFresh(["close", "--id", "PJR-AB12", "--conclusion", "人が完了を確認"]);

      expect(readFileSync(ticketPath, "utf8")).toContain("item_status: done");
      expect(stderrText(stderr)).not.toContain("deprecated");
    });
  });

  it("update は conclusion を更新・削除できる", async () => {
    await withRepo(async ({ registerDir }) => {
      const ticketPath = join(registerDir, "pjr-ab12-topic.md");
      writeFileSync(join(registerDir, "pjr-index.md"), buildIndex([]), "utf8");
      writeFileSync(
        ticketPath,
        buildTicket("PJR-AB12", ["item_status: review", "priority: high"]),
        "utf8",
      );
      vi.spyOn(process.stdout, "write").mockReturnValue(true);

      await runRegister(["update", "--id", "PJR-AB12", "--conclusion", "初期値を決定した"]);
      expect(readFileSync(ticketPath, "utf8")).toContain("conclusion: 初期値を決定した");

      await runRegister(["update", "--id", "PJR-AB12", "--conclusion", "-"]);
      expect(readFileSync(ticketPath, "utf8")).not.toContain("conclusion:");
    });
  });

  it("update は waiting の block_reason を更新でき、- で削除できる", async () => {
    await withRepo(async ({ registerDir }) => {
      const ticketPath = join(registerDir, "pjr-ab12-topic.md");
      writeFileSync(join(registerDir, "pjr-index.md"), buildIndex([]), "utf8");
      writeFileSync(
        ticketPath,
        buildTicket("PJR-AB12", [
          "item_status: waiting",
          "priority: high",
          "block_reason: old reason",
        ]),
        "utf8",
      );
      vi.spyOn(process.stdout, "write").mockReturnValue(true);

      await runRegister([
        "update",
        "--id",
        "PJR-AB12",
        "--block-reason",
        "dct-<domain>.yaml を待つ",
      ]);
      expect(readFileSync(ticketPath, "utf8")).toContain(
        'block_reason: "`dct-<domain>.yaml` を待つ"',
      );

      await runRegister(["update", "--id", "PJR-AB12", "--block-reason", "-"]);
      expect(readFileSync(ticketPath, "utf8")).not.toContain("block_reason:");
      expect(readEvents(registerDir, "PJR-AB12").at(-1)?.changes).toContainEqual({
        field: "block_reason",
        from: "`dct-<domain>.yaml` を待つ",
        to: "-",
      });
    });
  });

  it("update は waiting 以外への block_reason 設定を拒否する", async () => {
    await withRepo(async ({ registerDir }) => {
      const ticketPath = join(registerDir, "pjr-ab12-topic.md");
      writeFileSync(join(registerDir, "pjr-index.md"), buildIndex([]), "utf8");
      const original = buildTicket("PJR-AB12", ["item_status: open", "priority: high"]);
      writeFileSync(ticketPath, original, "utf8");
      vi.spyOn(process.stdout, "write").mockReturnValue(true);
      const stderr = vi.spyOn(process.stderr, "write").mockReturnValue(true);

      await runRegister(["update", "--id", "PJR-AB12", "--block-reason", "not waiting"]);

      expect(process.exitCode).toBe(1);
      expect(stderr.mock.calls.map((call) => String(call[0])).join("")).toContain(
        'status is "open" (expected "waiting")',
      );
      expect(readFileSync(ticketPath, "utf8")).toBe(original);
    });
  });

  it("reopen は完了日時のキーを削除して活動中の状態へ戻す", async () => {
    await withRepo(async ({ registerDir }) => {
      const ticketPath = join(registerDir, "pjr-ab12-topic.md");
      writeFileSync(join(registerDir, "pjr-index.md"), buildIndex([]), "utf8");
      writeFileSync(
        ticketPath,
        buildTicket("PJR-AB12", [
          "item_status: done",
          "priority: high",
          'registered_at: "2026-08-01T12:00:00Z"',
          'completed_at: "2026-08-05T10:15:30Z"',
          "block_reason: stale reason",
        ]),
        "utf8",
      );
      vi.spyOn(process.stdout, "write").mockReturnValue(true);

      await runRegister(["reopen", "--id", "PJR-AB12"]);

      const reopened = readFileSync(ticketPath, "utf8");
      expect(reopened).toContain("  item_status: open");
      expect(reopened).not.toContain("block_reason:");
      expect(reopened).not.toContain("completed_at");
    });
  });

  it("update は frontmatter のフィールドと本文のタイトル・説明を更新する", async () => {
    await withRepo(async ({ registerDir }) => {
      const ticketPath = join(registerDir, "pjr-ab12-topic.md");
      writeFileSync(join(registerDir, "pjr-index.md"), buildIndex([]), "utf8");
      writeFileSync(
        ticketPath,
        buildTicket("PJR-AB12", [
          "item_status: open",
          "priority: high",
          'registered_at: "2026-08-01T12:00:00Z"',
        ]),
        "utf8",
      );
      vi.spyOn(process.stdout, "write").mockReturnValue(true);

      await runRegister([
        "update",
        "--id",
        "PJR-AB12",
        "--priority",
        "low",
        "--owner",
        "PO",
        "--due",
        "2026-09-30",
        "--title",
        "在庫初期値を見直す",
        "--description",
        "仕入れ先変更に伴う見直し。",
      ]);

      const updated = readFileSync(ticketPath, "utf8");
      expect(updated).toContain("  priority: low");
      expect(updated).toContain("  owner: PO");
      expect(updated).toContain('  due_on: "2026-09-30"');
      expect(updated).toContain("# PJR-AB12 在庫初期値を見直す");
      expect(updated).toContain("仕入れ先変更に伴う見直し。");
    });
  });

  it("update は approach と target を変更・削除できる", async () => {
    await withRepo(async ({ root, registerDir }) => {
      writeApproachTargets(root);
      const ticketPath = join(registerDir, "pjr-ab12-topic.md");
      writeFileSync(
        ticketPath,
        buildTicket("PJR-AB12", [
          "item_status: open",
          "priority: high",
          "approach: fully-guided",
          "targets:",
          "  - deliverable-doc",
        ]),
        "utf8",
      );
      vi.spyOn(process.stdout, "write").mockReturnValue(true);

      await runRegister(["update", "--id", "PJR-AB12", "--approach", "draft"]);
      expect(readFileSync(ticketPath, "utf8")).toContain("  approach: draft");

      await runRegister([
        "update",
        "--id",
        "PJR-AB12",
        "--approach",
        "rulebook-maintenance",
        "--target",
        "specdojo:example-rulebook",
      ]);
      const changed = readFileSync(ticketPath, "utf8");
      expect(changed).toContain("  approach: rulebook-maintenance");
      expect(changed).toContain("    - specdojo:example-rulebook");

      await runRegister(["update", "--id", "PJR-AB12", "--approach", "-", "--target", "-"]);
      const removed = readFileSync(ticketPath, "utf8");
      expect(removed).not.toContain("  approach:");
      expect(removed).not.toContain("  targets:");
    });
  });

  it("update は authoring の sources を置換し、旧 target 手本を正規化する", async () => {
    await withRepo(async ({ root, registerDir }) => {
      writeApproachTargets(root);
      const ticketPath = join(registerDir, "pjr-ab12-topic.md");
      writeFileSync(
        ticketPath,
        buildTicket("PJR-AB12", [
          "item_status: open",
          "priority: high",
          "approach: rulebook-authoring",
          "targets:",
          "  - customer:payment-rulebook",
          "  - deliverable-doc",
        ]),
        "utf8",
      );
      vi.spyOn(process.stdout, "write").mockReturnValue(true);
      const stderr = vi.spyOn(process.stderr, "write").mockReturnValue(true);

      await runRegisterFresh(["update", "--id", "PJR-AB12", "--source", "docs/ja/product/*.md"]);

      const changed = readFileSync(ticketPath, "utf8");
      expect(changed).toContain("  targets:\n    - customer:payment-rulebook");
      expect(changed).not.toContain("    - deliverable-doc");
      expect(changed).toContain("  sources:\n    - docs/ja/product/*.md");
      // 保存済みの旧手本の読取りと --source は正規の入力なので警告しない。
      expect(stderrText(stderr)).not.toContain("deprecated");
    });
  });

  it("update は追加 --target の手本を sources に移し、--source への移行を警告する", async () => {
    await withRepo(async ({ root, registerDir }) => {
      writeApproachTargets(root);
      const ticketPath = join(registerDir, "pjr-ab12-topic.md");
      writeFileSync(
        ticketPath,
        buildTicket("PJR-AB12", [
          "item_status: open",
          "priority: high",
          "approach: rulebook-authoring",
          "targets:",
          "  - customer:payment-rulebook",
        ]),
        "utf8",
      );
      vi.spyOn(process.stdout, "write").mockReturnValue(true);
      const stderr = vi.spyOn(process.stderr, "write").mockReturnValue(true);

      await runRegisterFresh([
        "update",
        "--id",
        "PJR-AB12",
        "--target",
        "customer:payment-rulebook",
        "--target",
        "deliverable-doc",
      ]);

      const changed = readFileSync(ticketPath, "utf8");
      expect(changed).toContain("  targets:\n    - customer:payment-rulebook");
      expect(changed).toContain("  sources:\n    - deliverable-doc");
      expect(stderrText(stderr)).toContain(
        "Pass the document once with --target and each exemplar with --source (e.g. `specdojo register update ... --target <doc-id> --source <exemplar>`).",
      );
    });
  });

  it("既存 authoring kata があっても通常項目の update は通し、approach 関連の変更は検証する", async () => {
    await withRepo(async ({ root, registerDir }) => {
      const ticketPath = join(registerDir, "pjr-ab12-topic.md");
      const kataDir = join(root, "docs/ja/specdojo/templates/customer");
      mkdirSync(kataDir, { recursive: true });
      writeFileSync(
        join(kataDir, "existing.md"),
        [
          "---",
          "specdojo:",
          "  id: customer:existing-template",
          "  type: template",
          "  status: draft",
          "---",
          "",
          "# Existing",
          "",
        ].join("\n"),
        "utf8",
      );
      writeFileSync(
        ticketPath,
        buildTicket("PJR-AB12", [
          "item_status: open",
          "priority: high",
          "approach: template-authoring",
          "targets:",
          "  - customer:existing-template",
        ]),
        "utf8",
      );
      vi.spyOn(process.stdout, "write").mockReturnValue(true);

      await runRegister([
        "update",
        "--id",
        "PJR-AB12",
        "--owner",
        "BA",
        "--due",
        "2026-10-31",
        "--priority",
        "low",
      ]);
      expect(readFileSync(ticketPath, "utf8")).toContain("  owner: BA");
      expect(readFileSync(ticketPath, "utf8")).toContain('  due_on: "2026-10-31"');

      const stderr = vi.spyOn(process.stderr, "write").mockReturnValue(true);
      await runRegister(["update", "--id", "PJR-AB12", "--source", "docs/ja/product/*.md"]);
      expect(process.exitCode).toBe(1);
      expect(stderr.mock.calls.map((call) => String(call[0])).join("")).toContain(
        "Kata id customer:existing-template already exists",
      );
    });
  });

  it("update は derived_from を変更・削除できる", async () => {
    await withRepo(async ({ registerDir }) => {
      for (const id of ["PJR-AB12", "PJR-CD34", "PJR-EF56"]) {
        const fields = [
          "item_status: open",
          "priority: high",
          'registered_at: "2026-08-01T12:00:00Z"',
          ...(id === "PJR-AB12" ? ["derived_from:", "  - PJR-CD34"] : []),
        ];
        const filename = `${id.toLowerCase()}-topic.md`;
        const ticket = buildTicket(id, fields);
        writeFileSync(join(registerDir, filename), ticket, "utf8");
        writeInitialEvent(registerDir, id, filename, ticket);
      }
      vi.spyOn(process.stdout, "write").mockReturnValue(true);

      await runRegister(["update", "--id", "PJR-AB12", "--from", "PJR-EF56"]);
      const changed = readFileSync(join(registerDir, "pjr-ab12-topic.md"), "utf8");
      expect(changed).toContain("  derived_from:\n    - PJR-EF56");
      expect(changed).not.toContain("PJR-CD34");

      await runRegister(["update", "--id", "PJR-AB12", "--from", "-"]);
      expect(readFileSync(join(registerDir, "pjr-ab12-topic.md"), "utf8")).not.toContain(
        "derived_from:",
      );
    });
  });

  it("update は title と description の山括弧プレースホルダを個票本文で code span 化する", async () => {
    await withRepo(async ({ registerDir }) => {
      const ticketPath = join(registerDir, "pjr-ab12-topic.md");
      writeFileSync(join(registerDir, "pjr-index.md"), buildIndex([]), "utf8");
      writeFileSync(
        ticketPath,
        buildTicket("PJR-AB12", [
          "item_status: open",
          "priority: high",
          'registered_at: "2026-08-01T12:00:00Z"',
        ]),
        "utf8",
      );
      vi.spyOn(process.stdout, "write").mockReturnValue(true);

      await runRegister([
        "update",
        "--id",
        "PJR-AB12",
        "--title",
        "dct-<domain>.yaml を見直す",
        "--description",
        "<phase> の定義を確認する。",
      ]);

      const updated = readFileSync(ticketPath, "utf8");
      expect(updated).toContain("# PJR-AB12 `dct-<domain>.yaml` を見直す");
      expect(updated).toContain("`<phase>` の定義を確認する。");
    });
  });

  it("update --topic は個票名・文書 ID・参照・event・生成ビューを一括更新する", async () => {
    await withRepo(async ({ root, registerDir }) => {
      const oldTicketPath = join(registerDir, "pjr-ab12-topic.md");
      const newTicketPath = join(registerDir, "pjr-ab12-inventory-policy.md");
      writeFileSync(
        join(registerDir, "pjr-index.md"),
        buildIndex([
          "| PJR-AB12 | open | 在庫初期値を決める | 個票本文の説明。 | todo | high | - | _TODO_ | - | - | - | [pjr-ab12-topic](./pjr-ab12-topic.md) |",
        ]),
        "utf8",
      );
      writeFileSync(
        oldTicketPath,
        buildTicket("PJR-AB12", ["item_status: open", "priority: high"]),
        "utf8",
      );
      const referencePath = join(root, "docs/ja/topic-reference.md");
      writeFileSync(
        referencePath,
        "詳細は [[prj-0001:pjr-ab12-topic|登録項目]] を参照。\n",
        "utf8",
      );
      vi.spyOn(process.stdout, "write").mockReturnValue(true);

      await runRegister([
        "update",
        "--id",
        "PJR-AB12",
        "--topic",
        "inventory-policy",
        "--title",
        "在庫方針を決める",
        "--by",
        "po",
        "--reason",
        "主題変更",
      ]);

      expect(existsSync(oldTicketPath)).toBe(false);
      const updated = readFileSync(newTicketPath, "utf8");
      expect(updated).toContain("id: prj-0001:pjr-ab12-inventory-policy");
      expect(updated).toContain("# PJR-AB12 在庫方針を決める");
      expect(readFileSync(referencePath, "utf8")).toContain(
        "[[prj-0001:pjr-ab12-inventory-policy|登録項目]]",
      );
      // 移行前の pjr-index.md は読み取り互換の入力であり正本ではないため、topic 変更では更新しない。
      expect(readFileSync(join(registerDir, "generated/pjr-index.md"), "utf8")).toContain(
        "pjr-ab12-inventory-policy.md",
      );

      const event = readEvents(registerDir, "PJR-AB12")[0];
      expect(event).toMatchObject({ action: "update", actor: "po", reason: "主題変更" });
      expect(event.changes).toContainEqual({
        field: "id",
        from: "prj-0001:pjr-ab12-topic",
        to: "prj-0001:pjr-ab12-inventory-policy",
      });
    });
  });

  it("update --topic --dry-run は変更対象を表示するだけでファイルを更新しない", async () => {
    await withRepo(async ({ registerDir }) => {
      const ticketPath = join(registerDir, "pjr-ab12-topic.md");
      writeFileSync(join(registerDir, "pjr-index.md"), buildIndex([]), "utf8");
      const original = buildTicket("PJR-AB12", ["item_status: open", "priority: high"]);
      writeFileSync(ticketPath, original, "utf8");
      const stdout = vi.spyOn(process.stdout, "write").mockReturnValue(true);

      await runRegister(["update", "--id", "PJR-AB12", "--topic", "inventory-policy", "--dry-run"]);

      expect(readFileSync(ticketPath, "utf8")).toBe(original);
      expect(existsSync(join(registerDir, "pjr-ab12-inventory-policy.md"))).toBe(false);
      const printed = stdout.mock.calls.map((call) => String(call[0])).join("");
      expect(printed).toContain("Would change topic for PJR-AB12: topic → inventory-policy");
      expect(printed).toContain("Rename:");
    });
  });

  it("update --topic は不正な形式と既存ファイルへの衝突を拒否する", async () => {
    await withRepo(async ({ registerDir }) => {
      const ticketPath = join(registerDir, "pjr-ab12-topic.md");
      writeFileSync(join(registerDir, "pjr-index.md"), buildIndex([]), "utf8");
      writeFileSync(
        ticketPath,
        buildTicket("PJR-AB12", ["item_status: open", "priority: high"]),
        "utf8",
      );
      vi.spyOn(process.stdout, "write").mockReturnValue(true);
      const stderr = vi.spyOn(process.stderr, "write").mockReturnValue(true);

      await runRegister(["update", "--id", "PJR-AB12", "--topic", "Bad--Topic"]);
      expect(process.exitCode).toBe(1);
      expect(String(stderr.mock.calls.at(-1)?.[0])).toContain("Invalid topic");
      expect(readFileSync(ticketPath, "utf8")).toContain("pjr-ab12-topic");

      process.exitCode = undefined;
      writeFileSync(join(registerDir, "pjr-ab12-inventory-policy.md"), "occupied\n", "utf8");
      await runRegister(["update", "--id", "PJR-AB12", "--topic", "inventory-policy"]);
      expect(process.exitCode).toBe(1);
      expect(String(stderr.mock.calls.at(-1)?.[0])).toContain("Target ticket file already exists");
      expect(existsSync(ticketPath)).toBe(true);
    });
  });

  it("未移行（pjr-index の行のみ）の項目は、遷移時に行の値を個票 frontmatter へ移す", async () => {
    await withRepo(async ({ registerDir }) => {
      const ticketPath = join(registerDir, "pjr-ab12-topic.md");
      writeFileSync(
        join(registerDir, "pjr-index.md"),
        buildIndex([
          "| PJR-AB12 | open | 行タイトル | 行説明 | todo | medium | ARC | 2026-01-10 | 2026-02-01 | - | - | [pjr-ab12-topic](./pjr-ab12-topic.md) |",
        ]),
        "utf8",
      );
      writeFileSync(ticketPath, buildTicket("PJR-AB12", []), "utf8");
      vi.spyOn(process.stdout, "write").mockReturnValue(true);

      await runRegister(["review", "--id", "PJR-AB12"]);

      const migrated = readFileSync(ticketPath, "utf8");
      expect(migrated).toContain("  item_status: review");
      expect(migrated).toContain("  priority: medium");
      expect(migrated).toContain("  owner: ARC");
      // 旧一覧の登録日セルは暦日しか持たないため、21:00（プロジェクトタイムゾーン）を補う。
      expect(migrated).toContain('  registered_at: "2026-01-10T21:00:00Z"');
      expect(migrated).toContain('  due_on: "2026-02-01"');
    });
  });

  it("個票が無い項目の遷移は、書き込み先が無いことを理由に失敗する", async () => {
    await withRepo(async ({ registerDir }) => {
      writeFileSync(
        join(registerDir, "pjr-index.md"),
        buildIndex([
          "| PJR-CD34 | open | 行のみ | 説明 | todo | medium | ARC | 2026-01-10 | - | - | - | - |",
        ]),
        "utf8",
      );
      vi.spyOn(process.stdout, "write").mockReturnValue(true);
      const stderr = vi.spyOn(process.stderr, "write").mockReturnValue(true);

      await runRegister(["start", "--id", "PJR-CD34"]);

      expect(process.exitCode).toBe(1);
      expect(String(stderr.mock.calls[0][0])).toMatch(/PJR-CD34 has no ticket file/);
    });
  });

  it("--dry-run は個票を書き換えず、変更予定のフィールドを表示する", async () => {
    await withRepo(async ({ registerDir }) => {
      const ticketPath = join(registerDir, "pjr-ab12-topic.md");
      writeFileSync(join(registerDir, "pjr-index.md"), buildIndex([]), "utf8");
      const original = buildTicket("PJR-AB12", [
        "item_status: open",
        "priority: high",
        'registered_at: "2026-08-01T12:00:00Z"',
      ]);
      writeFileSync(ticketPath, original, "utf8");
      const stdout = vi.spyOn(process.stdout, "write").mockReturnValue(true);

      await runRegister(["start", "--id", "PJR-AB12", "--dry-run"]);

      expect(readFileSync(ticketPath, "utf8")).toBe(original);
      const printed = stdout.mock.calls.map((call) => String(call[0])).join("");
      expect(printed).toContain(`Would update ${ticketPath}`);
      expect(printed).toContain("item_status: in-progress");
    });
  });

  it("close は日時オプションを省略すると実行時刻を UTC で記録する", async () => {
    await withRepo(async ({ registerDir }) => {
      const ticketPath = join(registerDir, "pjr-ab12-topic.md");
      writeFileSync(join(registerDir, "pjr-index.md"), buildIndex([]), "utf8");
      writeFileSync(
        ticketPath,
        buildTicket("PJR-AB12", [
          "item_status: in-progress",
          "priority: high",
          'registered_at: "2026-08-01T12:00:00Z"',
        ]),
        "utf8",
      );
      vi.spyOn(process.stdout, "write").mockReturnValue(true);
      vi.useFakeTimers();
      vi.setSystemTime(new Date("2026-08-05T10:15:30.500Z"));

      try {
        await runRegister(["close", "--id", "PJR-AB12"]);
      } finally {
        vi.useRealTimers();
      }

      expect(readFileSync(ticketPath, "utf8")).toContain('  completed_at: "2026-08-05T10:15:30Z"');
    });
  });

  it("close はタイムゾーンを含まない日時を拒否し、受け付ける書式を示す", async () => {
    await withRepo(async ({ registerDir }) => {
      writeFileSync(join(registerDir, "pjr-index.md"), buildIndex([]), "utf8");
      writeFileSync(
        join(registerDir, "pjr-ab12-topic.md"),
        buildTicket("PJR-AB12", ["item_status: open", "priority: high"]),
        "utf8",
      );
      vi.spyOn(process.stdout, "write").mockReturnValue(true);
      const stderr = vi.spyOn(process.stderr, "write").mockReturnValue(true);

      await runRegister(["close", "--id", "PJR-AB12", "--completed", "2026-08-05"]);

      expect(process.exitCode).toBe(1);
      expect(String(stderr.mock.calls[0][0])).toMatch(
        /Must be an RFC 3339 date-time with a time zone/,
      );
    });
  });

  it("build は個票の走査から派生ビューを生成する", async () => {
    await withRepo(async ({ registerDir }) => {
      writeFileSync(join(registerDir, "pjr-index.md"), buildIndex([]), "utf8");
      const ticket = buildTicket("PJR-AB12", [
        "item_status: open",
        "priority: high",
        "owner: ARC",
        'registered_at: "2026-08-01T12:00:00Z"',
      ]);
      writeFileSync(join(registerDir, "pjr-ab12-topic.md"), ticket, "utf8");
      writeInitialEvent(registerDir, "PJR-AB12", "pjr-ab12-topic.md", ticket);
      vi.spyOn(process.stdout, "write").mockReturnValue(true);

      await runRegister(["build", "--scope", "register"]);

      const views = readFileSync(join(registerDir, "generated/pjr-views-by-status.md"), "utf8");
      expect(views).toContain("| PJR-AB12 | open | 在庫初期値を決める | 個票本文の説明。");
      expect(existsSync(join(registerDir, "generated/pjr-views-by-priority.md"))).toBe(true);
      expect(existsSync(join(registerDir, "generated/pjr-views-by-owner.md"))).toBe(true);
    });
  });

  it("project_register_path だけの構成で同梱テンプレートから add と build が成功する", async () => {
    await withRepo(
      async ({ root, registerDir }) => {
        expect(existsSync(join(root, "docs/ja/specdojo/templates"))).toBe(false);
        vi.spyOn(process.stdout, "write").mockReturnValue(true);

        await runRegister([
          "add",
          "--type",
          "todo",
          "--title",
          "同梱テンプレートを使う",
          "--topic",
          "bundled-template",
          "--id",
          "PJR-AB12",
          "--registered",
          "2026-08-01T00:00:00Z",
        ]);
        await runRegister(["build"]);

        expect(existsSync(join(registerDir, "pjr-ab12-bundled-template.md"))).toBe(true);
        const index = readFileSync(join(registerDir, "generated/pjr-index.md"), "utf8");
        expect(index).toContain("PJR-AB12");
        expect(process.exitCode).toBeUndefined();
      },
      { config: MINIMAL_CONFIG, copyTemplates: false },
    );
  });
});
