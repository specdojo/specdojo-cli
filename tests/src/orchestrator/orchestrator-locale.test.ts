import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Command } from "commander";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { runOrchestratorBrief } from "../../../src/orchestrator/brief.js";
import {
  buildHandoffRegisterAddArgs,
  buildInProgressSection,
  buildPendingDecisionsSection,
  runOrchestratorHandoff,
  type HandoffItem,
  type HandoffSnapshot,
} from "../../../src/orchestrator/handoff.js";
import { parseInboxTriageProposal } from "../../../src/orchestrator/inbox-triage.js";
import {
  derivedApprovalText,
  isDerivedApprovalTitle,
  renderNightReport,
} from "../../../src/orchestrator/night.js";
import { renderNightlyIntegrationReport } from "../../../src/orchestrator/nightly-integration-tests.js";
import { registerRegisterCommands, type PjrItem } from "../../../src/register/register.js";
import { OUTPUT_LOCALES, type OutputLocale } from "../../../src/shared/output-locale.js";

const GOLDEN = "../../fixtures/orchestrator-locale";
const JAPANESE_RE = /[\u3000-\u30ff\u3400-\u9fff\uff00-\uffef]/u;

function japaneseLines(text: string): string[] {
  return text.split("\n").filter((line) => JAPANESE_RE.test(line));
}

function handoffItem(id: string, type: string, status: string): HandoffItem {
  return { id, title: `Title of ${id}`, type, status, docId: `prj-0001:${id.toLowerCase()}-topic` };
}

const SNAPSHOT: HandoffSnapshot = {
  queues: [
    { queueId: "q-run", state: "running", done: 1, total: 3, current: "exec run" },
    { queueId: "q-stop", state: "stopped", done: 2, total: 2, stoppedStep: 2, reason: "failed" },
  ],
  olderStoppedQueues: 1,
  runs: [
    { slot: "primary", actor: "claude", pid: 42, acquiredAt: "2026-11-23T00:00:00Z", label: "run" },
    { slot: "slot-1", actor: "codex", pid: 7, acquiredAt: "" },
  ],
  items: [
    handoffItem("PJR-AB12", "todo", "in-progress"),
    handoffItem("PJR-AB13", "todo", "review"),
    handoffItem("PJR-AB14", "todo", "waiting"),
    handoffItem("PJR-AB15", "question", "open"),
  ],
};

function nightItem(id: string): PjrItem {
  return {
    id,
    status: "open",
    title: id,
    description: "test",
    type: "todo",
    priority: "medium",
    owner: "DEV",
    registeredAt: "2026-10-19T00:00:00Z",
    due: "-",
    completedAt: "-",
    conclusion: "-",
    ticket: `${id}.md`,
  };
}

const PERIOD = {
  projectId: "prj-0001",
  startedAt: "2026-10-19T17:00:00.000Z",
  completedAt: "2026-10-19T17:10:00.000Z",
};

function nightReports(locale?: OutputLocale): string[] {
  return [
    renderNightReport(
      {
        ...PERIOD,
        selected: ["PJR-AB12", "PJR-AB13", "PJR-AB14", "PJR-AB15"].map(nightItem),
        outcomes: [
          { id: "PJR-AB12", outcome: "success", transition: "done" },
          { id: "PJR-AB13", outcome: "success", transition: "done" },
          { id: "PJR-AB14", outcome: "failure", transition: "waiting", reason: "a | b" },
        ],
        approvalIssues: new Map([
          ["PJR-AB14", "PJR-CD34"],
          ["PJR-AB13", "PJR-CD35"],
        ]),
      },
      locale,
    ),
    renderNightReport({ ...PERIOD, selected: [], outcomes: [], approvalIssues: new Map() }, locale),
  ];
}

function integrationReports(locale?: OutputLocale): string[] {
  const counts = { total: 3, passed: 1, failed: 1, skipped: 1 };
  return [
    { exitCode: 0, summary: { ...counts, passed: 2, failed: 0, failures: [] } },
    {
      exitCode: 1,
      repo: "cli",
      summary: { ...counts, failures: [{ file: "a.test.ts", name: "a | b", message: "boom" }] },
    },
    { exitCode: 1, outputTail: "boom happened" },
  ].map((result) => renderNightlyIntegrationReport({ ...PERIOD, ...result }, locale));
}

function triageRejections(locale?: OutputLocale): string[] {
  const create = { title: "t", description: "d" };
  return [
    { autopilot: "approved" },
    { close: true },
    { files: [] },
    { questions: [{ ...create, autopilot: "approved" }] },
    { handoffs: [{ ...create, status: "done" }] },
    { questions: [{ ...create, run: "x" }] },
  ].map((extra) => {
    const proposal = JSON.stringify({ id: "PJR-AB12", note: "n", ...extra });
    const result = parseInboxTriageProposal(
      `<inbox-triage>${proposal}</inbox-triage>`,
      "PJR-AB12",
      locale,
    );
    if (result.ok) throw new Error("expected the proposal to be rejected");
    return result.reason;
  });
}

/** 利用者に見える文をひととおり並べる。データはすべて ASCII にする。 */
function renderAll(locale?: OutputLocale): string {
  return [
    buildInProgressSection(SNAPSHOT, locale),
    buildPendingDecisionsSection(SNAPSHOT, locale),
    ...buildHandoffRegisterAddArgs(
      { project: "prj-0001" },
      { inProgress: "a.md", pending: "b.md" },
      new Date("2026-11-23T03:47:20Z"),
      locale,
    ),
    ...nightReports(locale),
    ...integrationReports(locale),
    ...triageRejections(locale),
    "",
  ].join("\n");
}

// ja.snap は、文を表へ移す前の実装で作った。日本語の文面を意図して変えるとき以外は作り直さない。
describe("orchestrator language", () => {
  it("keeps the Japanese output", async () => {
    await expect(renderAll()).toMatchFileSnapshot(`${GOLDEN}/ja.snap`);
  });

  it("leaves no Japanese in English", async () => {
    const output = renderAll("en");

    expect(japaneseLines(output)).toEqual([]);
    await expect(output).toMatchFileSnapshot(`${GOLDEN}/en.snap`);
  });

  it("writes the text of a derived approval in both languages", () => {
    expect(derivedApprovalText("PJR-AB12", "protected")).toEqual({
      title: "PJR-AB12 夜間実行で見つかった承認待ち",
      description:
        "夜間 orchestrator は承認範囲外の対応が必要と判断した。元項目は PJR-AB12。理由: protected",
    });
    expect(
      japaneseLines(Object.values(derivedApprovalText("PJR-AB12", "x", "en")).join("\n")),
    ).toEqual([]);
  });

  it.each(OUTPUT_LOCALES)("finds a derived approval written in %s", (written) => {
    const { title } = derivedApprovalText("PJR-AB12", "protected", written);

    expect(isDerivedApprovalTitle(title, "PJR-AB12")).toBe(true);
    expect(isDerivedApprovalTitle(title, "PJR-AB13")).toBe(false);
  });
});

describe("orchestrator commands with output_locale en", () => {
  const originalCwd = process.cwd();
  const template = "docs/ja/specdojo/templates/pjr-handoff-template.md";
  let root: string;

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), "specdojo-orchestrator-locale-"));
    mkdirSync(join(root, ".specdojo"));
    mkdirSync(join(root, "register"));
    writeFileSync(
      join(root, ".specdojo/specdojo.config.json"),
      JSON.stringify({
        version: 1,
        output_locale: "en",
        current_project: "test",
        projects: {
          test: {
            schedule_path: "schedule",
            execution_path: "execution",
            project_register_path: "register",
          },
        },
      }),
    );
    writeFileSync(
      join(root, "register/pjr-ab12-ask.md"),
      "---\nspecdojo:\n  id: test:pjr-ab12-ask\n  item_type: question\n  item_status: waiting\n---\n\n# PJR-AB12 ask\n",
    );
    process.chdir(root);
  });

  afterEach(() => {
    process.chdir(originalCwd);
    process.exitCode = undefined;
    vi.restoreAllMocks();
    rmSync(root, { recursive: true, force: true });
  });

  it.each(["text", "json"])("orchestrator brief --format %s has no Japanese", async (format) => {
    const output = await runOrchestratorBrief({ project: "test", format });

    expect(output).toContain("waiting");
    expect(japaneseLines(output)).toEqual([]);
  });

  it("orchestrator handoff --dry-run adds no Japanese to the ticket template", async () => {
    let written = "";
    const capture = (chunk: unknown): boolean => {
      written += String(chunk);
      return true;
    };
    vi.spyOn(process.stdout, "write").mockImplementation(capture);
    vi.spyOn(process.stderr, "write").mockImplementation(capture);
    // register add は別プロセスで動くため、章のファイルを消される前に写し、同じ引数をここで流す。
    let registerArgs: string[] = [];
    const exitCode = runOrchestratorHandoff({ project: "test", dryRun: true }, (args) => {
      registerArgs = args.map((arg, index) => {
        if (args[index - 1] !== "--section-file") return arg;
        const copy = join(root, `section-${index}.md`);
        copyFileSync(arg, copy);
        return copy;
      });
      return true;
    });
    const program = new Command();
    registerRegisterCommands(program);
    await program.parseAsync(["node", "specdojo", ...registerArgs]);

    expect(exitCode).toBe(0);
    expect(process.exitCode).toBeUndefined();
    expect(written).toMatch(/# PJR-[0-9A-Z]{4} Orchestrator handoff \(/u);
    // 個票は日本語の雛形から作るため、章の見出しは日本語のまま。英語の章の名前で同じ章が埋まる。
    expect(written).toContain("## 3. 進行中\n\n- waiting items:\n  - [[test:pjr-ab12-ask|");
    expect(written).toContain("## 4. 判断待ち\n\n- Open questions:\n  - [[test:pjr-ab12-ask|");
    const templateLines = readFileSync(join(originalCwd, template), "utf8").split("\n");
    expect(japaneseLines(written).filter((line) => !templateLines.includes(line))).toEqual([]);
  });
});
