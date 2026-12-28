import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Command } from "commander";
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { isAutopilotOnlyUpdate } from "../../../src/register/autopilot-update.js";
import { rebuildRegisterTicketFromEvents } from "../../../src/register/event-merge.js";
import {
  readRegisterEventsFromContent,
  registerEventFilePath,
} from "../../../src/register/events.js";
import { readRegisterItemContent } from "../../../src/register/item.js";
import { registerRegisterCommands } from "../../../src/register/register.js";
import { ticketResponseMissing } from "../../../src/register/ticket-response-check.js";

// 調べるだけの項目の宣言（PJR-65DF）: 起票・更新・一括・記録の統合。

const REGISTER_REL = "docs/ja/projects/prj-0001/controls/project-register";
const TICKET = "pjr-ab12-topic.md";
const originalCwd = process.cwd();
let root: string;
let registerDir: string;

function readTicket(): string {
  return readFileSync(join(registerDir, TICKET), "utf8");
}

function readEvents() {
  const path = registerEventFilePath(registerDir, "PJR-AB12");
  return readRegisterEventsFromContent(readFileSync(path, "utf8"), path);
}

async function run(args: string[]): Promise<string> {
  process.exitCode = undefined;
  const stderr = vi.spyOn(process.stderr, "write").mockReturnValue(true);
  stderr.mockClear();
  const program = new Command();
  program.exitOverride();
  registerRegisterCommands(program);
  await program.parseAsync(["register", ...args], { from: "user" });
  return stderr.mock.calls.map((call) => String(call[0])).join("");
}

const add = (...options: string[]) =>
  run([
    "add",
    "--type",
    "todo",
    "--id",
    "PJR-AB12",
    "--topic",
    "topic",
    "--title",
    "調べる項目",
    ...options,
  ]);

const update = (...options: string[]) => run(["update", "--id", "PJR-AB12", ...options]);

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "specdojo-register-read-only-"));
  registerDir = join(root, REGISTER_REL);
  mkdirSync(join(root, ".specdojo"));
  mkdirSync(registerDir, { recursive: true });
  writeFileSync(
    join(root, ".specdojo/specdojo.config.json"),
    JSON.stringify({
      version: 1,
      current_project: "prj-0001",
      projects: {
        "prj-0001": {
          base_path: "docs/ja/projects/prj-0001",
          schedule_path: "schedule",
          execution_path: "execution",
          project_register_path: "controls/project-register",
          run: { register_date_timezone: "UTC" },
        },
      },
    }),
  );
  cpSync(
    join(__dirname, "../../../docs/ja/specdojo/templates"),
    join(root, "docs/ja/specdojo/templates"),
    { recursive: true },
  );
  process.chdir(root);
  vi.spyOn(process.stdout, "write").mockReturnValue(true);
});

afterEach(() => {
  process.chdir(originalCwd);
  process.exitCode = undefined;
  vi.restoreAllMocks();
  rmSync(root, { recursive: true, force: true });
});

describe("register の読み取り専用の宣言", () => {
  it("起票で宣言すると、個票の frontmatter とイベントに残る", async () => {
    await add("--read-only");
    expect(process.exitCode ?? 0).toBe(0);
    expect(readTicket()).toMatch(/^ {2}read_only: true$/m);
    expect(readRegisterItemContent(readTicket(), TICKET)?.item.readOnly).toBe(true);
    expect(readEvents()[0]!.changes).toContainEqual({ field: "read_only", from: "", to: "true" });
  });

  it("宣言しない起票では、個票に項目を足さない", async () => {
    await add();
    expect(readTicket()).not.toContain("read_only");
    expect(readRegisterItemContent(readTicket(), TICKET)?.item).not.toHaveProperty("readOnly");
  });

  it("更新で付け外しでき、ほかの更新では変わらない", async () => {
    await add();
    await update("--read-only");
    expect(readTicket()).toMatch(/^ {2}read_only: true$/m);
    await update("--priority", "high");
    expect(readTicket()).toMatch(/^ {2}read_only: true$/m);
    await update("--no-read-only");
    expect(process.exitCode ?? 0).toBe(0);
    expect(readTicket()).not.toContain("read_only");
    expect(readEvents().at(-1)!.changes).toEqual([{ field: "read_only", from: "true", to: "-" }]);
  });

  it("一括の起票と更新でも宣言できる", async () => {
    const file = join(root, "batch.yaml");
    writeFileSync(
      file,
      "items:\n  - id: PJR-AB12\n    type: todo\n    topic: topic\n    title: 調べる項目\n    read_only: true\n",
    );
    await run(["add", "--batch", file]);
    expect(readTicket()).toMatch(/^ {2}read_only: true$/m);
    writeFileSync(file, "items:\n  - id: PJR-AB12\n    read_only: false\n");
    await run(["update", "--batch", file]);
    expect(readTicket()).not.toContain("read_only");
  });

  it("変更の対象を持つ項目とは併用できない", async () => {
    writeFileSync(join(root, "docs/spec.md"), "---\nspecdojo:\n  id: my-spec\n---\n\n# 仕様\n");
    expect(await add("--read-only", "--target", "my-spec")).toContain(
      "A read-only item cannot have targets",
    );
    expect(process.exitCode).toBe(1);

    await add("--target", "my-spec");
    expect(process.exitCode ?? 0).toBe(0);
    expect(await update("--read-only")).toContain("A read-only item cannot have targets");
    expect(readTicket()).not.toContain("read_only");

    await update("--read-only", "--target", "-");
    expect(process.exitCode ?? 0).toBe(0);
    expect(readTicket()).toMatch(/^ {2}read_only: true$/m);
    expect(await update("--target", "my-spec")).toContain("A read-only item cannot have targets");
  });

  it.each([
    ["--target-path", "docs/spec.md"],
    ["--target-rulebook", "specdojo:pjr-rulebook"],
    ["--source", "docs/spec.md"],
  ])("%s とも、起票と更新のどちらでも記帳の前に拒否する", async (option, value) => {
    expect(await add("--read-only", option, value)).toContain(option);
    expect(process.exitCode).toBe(1);
    expect(existsSync(join(registerDir, TICKET))).toBe(false);

    await add("--read-only");
    const before = readTicket();
    expect(await update(option, value)).toContain(option);
    expect(process.exitCode).toBe(1);
    expect(await update("--read-only", option, value)).toContain(option);
    expect(process.exitCode).toBe(1);
    expect(readTicket()).toBe(before);
  });

  it("統合先で変わった宣言を、作業ブランチの個票へ反映する", async () => {
    await add();
    const before = readTicket();
    await update("--read-only");
    const rebuild = (content: string) => {
      const event = readEvents().at(-1)!;
      return rebuildRegisterTicketFromEvents(content, [event], new Set([event.id]));
    };
    const declared = rebuild(before);
    expect(declared.content).toMatch(/^ {2}read_only: true$/m);
    await update("--no-read-only");
    const removed = rebuild(declared.content);
    expect(removed.content).not.toContain("read_only");
  });

  it("宣言を外す更新は、autopilot だけの更新と数えない", () => {
    expect(isAutopilotOnlyUpdate({ autopilot: "approved", dryRun: false })).toBe(true);
    expect(isAutopilotOnlyUpdate({ autopilot: "approved", readOnly: false })).toBe(false);
    expect(isAutopilotOnlyUpdate({ autopilot: "approved", readOnly: true })).toBe(false);
  });
});

describe("ticketResponseMissing", () => {
  const ticket = (heading: string, body: string) =>
    `---\nspecdojo:\n  id: x\n---\n\n# X\n\n## 1. ${heading}\n\n${body}\n\n## 2. 関連ドキュメント\n\n-\n`;

  it.each([
    ["対応結果", "", true],
    ["対応結果", "-", true],
    ["対応結果", "_TODO_: 完了時に、実施内容を記載する。", true],
    ["対応結果", "<!-- 書き方 -->\n\n### 1.1. 実施内容\n\n- _TODO_", true],
    ["対応結果", "原因は設定の読み落としだった。", false],
    ["対応結果", "- 原因を書いた。\n- _TODO_: 残り", false],
    ["Results", "_TODO_: Describe what was done.", true],
    ["Results", "The cause is the config.", false],
    ["回答・結論", "_TODO_", false],
  ])("%s %j は %s", (heading, body, expected) => {
    expect(ticketResponseMissing(ticket(heading, body))).toBe(expected);
  });

  it("表の行に対応結果を持つ個票も読む", () => {
    const row = (value: string) =>
      `# X\n\n## 1. 実施追跡\n\n| 項目 | 内容 |\n| --- | --- |\n${value}`;
    expect(ticketResponseMissing(row("| 対応結果 | _TODO_ |\n"))).toBe(true);
    expect(ticketResponseMissing(row("| 対応結果 | 影響は無い。 |\n"))).toBe(false);
  });
});
