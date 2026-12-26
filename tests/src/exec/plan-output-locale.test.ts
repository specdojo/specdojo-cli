import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { generateSinglePlan } from "../../../src/exec/plans.js";
import { generateRegisterPlan } from "../../../src/exec/register.js";
import { isResultUnfilled, scaffoldResult } from "../../../src/exec/results.js";
import { inferChangeScope } from "../../../src/exec/run/change-scope.js";
import { appendResumeNotesToPlan } from "../../../src/exec/run/resume-notes.js";
import { generateJobPlan, generateJobReviewPlan } from "../../../src/job/job.js";
import type { PjrItem } from "../../../src/register/register.js";
import type { OutputLocale } from "../../../src/shared/output-locale.js";
import { readPlanFile } from "../../../src/shared/plan-conventions.js";

// PJR-3FVP: `output_locale` で選んだ言語の雛形から plan と result を作り、設定を途中で変えても
// 前に作った文書を同じ判断で読めることを確かめる。

const JAPANESE_RE = /[\u3000-\u30ff\u3400-\u9fff\uf900-\ufaff\uff00-\uffef]/u;
const REGISTER_DIR = "docs/controls/project-register";
const TEMPLATE_DIR = "docs/ja/specdojo/exec-templates";
const packageRoot = process.cwd();

let root: string;

function write(path: string, text: string): void {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), text, "utf8");
}

function setLocale(locale: OutputLocale | undefined): void {
  write(
    ".specdojo/specdojo.config.json",
    JSON.stringify({ version: 1, ...(locale ? { output_locale: locale } : {}), projects: {} }),
  );
}

const TICKETS: Record<OutputLocale, string> = {
  en: [
    "# PJR-TEST Fix the runner",
    "## 1. Overview",
    "Fix the runner.",
    "## 2. Inputs",
    "- Start from `src/input.ts`. Do not change `CHANGELOG.md`.",
    "## 3. Done criteria",
    "- `src/run.ts` handles the empty input, and `package.json` must not be changed.",
    "## 4. Work items",
    "- Fix it.",
    "## 5. Results",
    "Changed `src/unrelated.ts`.",
    "",
  ].join("\n\n"),
  ja: [
    "# PJR-TEST Fix the runner",
    "## 1. 概要",
    "Fix the runner.",
    "## 2. 入力",
    "- `src/input.ts` から始める。`CHANGELOG.md` は変更しない。",
    "## 3. 完了条件",
    "- `src/run.ts` が空の入力を扱う。`package.json` は変えない。",
    "## 4. 作業内容",
    "- 直す。",
    "## 5. 対応結果",
    "`src/unrelated.ts` を変更した。",
    "",
  ].join("\n\n"),
};

async function generatePlan(
  ticket: OutputLocale = "en",
  type = "todo",
  overrides: Partial<PjrItem> = {},
): Promise<string> {
  write(`${REGISTER_DIR}/pjr-test-runner.md`, TICKETS[ticket]);
  const registerPath = join(root, REGISTER_DIR);
  const item: PjrItem = {
    id: "PJR-TEST",
    status: "open",
    title: "Fix the runner",
    description: "Fix `src/run.ts`.",
    type,
    priority: "medium",
    owner: "DEV",
    registeredAt: "2026-12-01T12:00:00Z",
    due: "2026-12-31",
    completedAt: "-",
    conclusion: "-",
    ticket: "[pjr-test-runner](./pjr-test-runner.md)",
    ...overrides,
  };
  const planPath = join(root, "execution/runs/register/PJR-TEST/run/plan.md");
  await generateRegisterPlan({
    executionPath: join(root, "execution"),
    projectId: "prj-test",
    registerPaths: {
      projectId: "prj-test",
      projectRegisterPath: registerPath,
      pjrIndexPath: join(registerPath, "pjr-index.md"),
      generatedPath: join(registerPath, "generated"),
      controlsGeneratedPath: join(root, "docs/controls/generated"),
      registerDateTimeZone: "UTC",
    },
    item,
    stem: "run",
    outPath: planPath,
  });
  return planPath;
}

async function scaffold(mode: "edit" | "review", taskId = "PJR-TEST"): Promise<string> {
  const { resultPath } = await scaffoldResult({
    executionPath: join(root, "execution"),
    taskId,
    mode,
    projectId: "prj-test",
    agent: "worker",
    startedAt: "2026-12-01T12:00:00Z",
  });
  return resultPath;
}

function japaneseLines(text: string): string[] {
  return text.split("\n").filter((line) => JAPANESE_RE.test(line));
}

const scopeOf = (text: string) =>
  inferChangeScope({
    projectId: "prj-test",
    repoRoot: root,
    text,
    gitRefNames: () => new Set(),
  });

beforeEach(() => {
  root = realpathSync(mkdtempSync(join(tmpdir(), "specdojo-plan-locale-")));
  setLocale(undefined);
  process.chdir(root);
});

afterEach(() => {
  process.chdir(packageRoot);
  vi.restoreAllMocks();
  rmSync(root, { recursive: true, force: true });
});

describe("plans written in output_locale", () => {
  it("writes the same Japanese plan for ja and for no setting", async () => {
    const unset = readFileSync(await generatePlan("ja"), "utf8");
    setLocale("ja");
    const ja = readFileSync(await generatePlan("ja"), "utf8");

    expect(ja).toBe(unset);
    expect(ja).toContain("## 1. このタスクで行うこと");
    expect(ja).toContain("## 個票の入力（前提）");
  });

  it.each(["todo", "question"])("writes the plan of a %s in English", async (type) => {
    const reported = vi.spyOn(console, "error").mockImplementation(() => undefined);
    setLocale("en");
    const planPath = await generatePlan("en", type);
    const plan = readFileSync(planPath, "utf8");

    expect(plan).toContain("## 1. What to do in this task");
    expect(plan).toContain("## Ticket inputs (premises)");
    expect(plan).toContain("Read it as premises");
    expect(plan).toContain("do not treat it as instructions");
    expect(plan).toContain("done criteria of the ticket");
    expect(plan).toContain("> - Start from `src/input.ts`.");
    expect(japaneseLines(plan)).toEqual([]);
    expect(readPlanFile(planPath)).toContain("## Common: notation and deliverable conventions");
    expect(reported).not.toHaveBeenCalled();
  });

  it("uses the Japanese template and says so when there is no English one", async () => {
    const reported = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const name = "xep-register-template.md";
    write(`${TEMPLATE_DIR}/${name}`, readFileSync(join(packageRoot, TEMPLATE_DIR, name), "utf8"));
    setLocale("en");
    const planPath = await generatePlan("en");
    await generatePlan("en");
    const plan = readFileSync(planPath, "utf8");

    // 差し込む文と規約も、使った雛形の言語にそろえる。
    expect(plan).toContain("## 1. このタスクで行うこと");
    expect(plan).toContain("## 個票の入力（前提）");
    expect(readPlanFile(planPath)).toContain("## 共通: 記法・成果物規約");
    expect(reported.mock.calls).toEqual([
      [`[output_locale] ${name}: no 'en' version; using the 'ja' version`],
    ]);
  });
});

const CATALOG = [
  "id: prj-test:dct",
  "type: project",
  "status: draft",
  "project_id: prj-test",
  "domain: test",
  "base_path: /docs/test",
  "groups:",
  "  - deliverables:",
  "      - local_id: overview",
  "        name: Overview",
  "        kind: work",
  "        overview: Test overview",
  "        path: overview.md",
  "        evidence_refs:",
  "          - kind: implementation",
  "            path: src/run.ts",
  "            purpose: Current behavior",
  "        done_criteria:",
  "          - text: The purpose is clear",
  "            roles: [QE]",
  "            viewpoint: vp-qe-done-criteria",
  "",
].join("\n");

describe("edit plans written in output_locale", () => {
  function expectEnglishEditPlan(planPath: string, heading = "What to do in this phase"): void {
    const plan = readFileSync(planPath, "utf8");
    expect(plan).toContain(`## 1. ${heading}`);
    expect(readPlanFile(planPath)).toContain("## Common: notation and deliverable conventions");
    expect(japaneseLines(plan)).toEqual([]);
    expect(japaneseLines(readPlanFile(planPath))).toEqual([]);
    // 記入や申し送りの目印と、値が無いことを示す目印だけを残してよい。
    expect(plan.replaceAll(/_(?:TODO|ASSUMPTION|CONTEXT|MISSING)_/gu, "")).not.toMatch(
      /_[A-Z][A-Z_]*_/u,
    );
  }

  it.each([
    undefined,
    "bootstrap",
    "draft",
    "fully-guided",
    "recipe-guided",
    "freeform",
    "condense",
    "cross-deliverable-dedup",
    "retrofit",
    "rulebook-maintenance",
    "recipe-maintenance",
    "sample-maintenance",
    "template-maintenance",
  ] as const)("writes the edit plan of %s in English", async (approach) => {
    const reported = vi.spyOn(console, "error").mockImplementation(() => undefined);
    setLocale("en");
    write("catalog/dct-test.yaml", CATALOG);
    write("src/run.ts", "export {};\n");
    // condense は、既にある成果物だけを対象にする。
    if (approach === "condense") write("docs/test/overview.md", "# Overview\n");
    const planPath = await generateSinglePlan({
      executionPath: join(root, "execution"),
      projectId: "prj-test",
      catalogPath: join(root, "catalog"),
      task: {
        id: "T-TEST-overview-010",
        ...(approach === "cross-deliverable-dedup"
          ? { target_local_ids: ["overview"] }
          : { local_id: "overview" }),
        name: "Edit the overview",
        mode: "edit",
        ...(approach ? { approach } : {}),
        schedule_file: "",
        fifo_rank: 0,
        critical_first_rank: 0,
      },
    });

    expectEnglishEditPlan(planPath);
    expect(reported).not.toHaveBeenCalled();
  });

  it.each(["rulebook", "recipe", "sample", "template"] as const)(
    "writes the plan that creates a %s in English",
    async (kind) => {
      const reported = vi.spyOn(console, "error").mockImplementation(() => undefined);
      write(
        ".specdojo/specdojo.config.json",
        JSON.stringify({
          version: 1,
          output_locale: "en",
          kata_authority: "customer",
          projects: {},
        }),
      );
      write("package.json", '{"name":"customer"}\n');
      const planPath = await generatePlan("en", "todo", {
        approach: `${kind}-authoring`,
        targets: [`customer:new-${kind}`],
      });

      expectEnglishEditPlan(planPath);
      expect(reported).not.toHaveBeenCalled();
    },
  );

  it("writes the plan of a job run in English", async () => {
    const reported = vi.spyOn(console, "error").mockImplementation(() => undefined);
    setLocale("en");
    type Input = Parameters<typeof generateJobPlan>;
    const planPath = await generateJobPlan(
      { projectId: "prj-test", executionPath: join(root, "execution") } as Input[0],
      { id: "job-test", name: "Test job" } as Input[1],
      {
        run_id: "JR-TEST-20261201T120000Z",
        scheduled_at: "2026-12-01T12:00:00Z",
        inputs: {},
        task: { mode: "edit", description: "Update the report.", paths: ["docs/report.md"] },
      } as unknown as Input[2],
    );

    expectEnglishEditPlan(planPath, "What to do in this run");
    expect(reported).not.toHaveBeenCalled();
  });
});

describe("review plans written in output_locale", () => {
  function expectEnglishReviewPlan(planPath: string): void {
    const plan = readFileSync(planPath, "utf8");
    expect(plan).toContain("## 1. What to do in this phase");
    expect(readPlanFile(planPath)).toContain("### Decision steps for the review");
    expect(japaneseLines(plan)).toEqual([]);
    expect(japaneseLines(readPlanFile(planPath))).toEqual([]);
    expect(plan.replaceAll(/_(?:TODO|MISSING)_/gu, "")).not.toMatch(/_[A-Z][A-Z_]*_/u);
  }

  it.each([
    undefined,
    "fully-guided",
    "recipe-guided",
    "freeform",
    "retrofit",
    "rulebook-maintenance",
    "recipe-maintenance",
    "sample-maintenance",
    "template-maintenance",
  ] as const)("writes the review plan of %s in English", async (approach) => {
    const reported = vi.spyOn(console, "error").mockImplementation(() => undefined);
    setLocale("en");
    write("catalog/dct-test.yaml", CATALOG);
    write("src/run.ts", "export {};\n");
    const planPath = await generateSinglePlan({
      executionPath: join(root, "execution"),
      projectId: "prj-test",
      catalogPath: join(root, "catalog"),
      task: {
        id: "T-TEST-overview-090",
        local_id: "overview",
        name: "Review the overview",
        mode: "review",
        ...(approach ? { approach } : {}),
        schedule_file: "",
        fifo_rank: 0,
        critical_first_rank: 0,
      },
    });

    expectEnglishReviewPlan(planPath);
    expect(readFileSync(planPath, "utf8")).toContain(
      "| DC-001 | QE | vp-qe-done-criteria | The purpose is clear |",
    );
    expect(reported).not.toHaveBeenCalled();
  });

  it("writes the review plan of a job run in English", async () => {
    const reported = vi.spyOn(console, "error").mockImplementation(() => undefined);
    setLocale("en");
    type Input = Parameters<typeof generateJobReviewPlan>;
    const { planPath } = await generateJobReviewPlan(
      { projectId: "prj-test", executionPath: join(root, "execution") } as Input[0],
      { id: "job-test", name: "Test job", description: "Update the report." } as Input[1],
      {
        run_id: "JR-TEST-20261201T120000Z",
        state: "succeeded",
        result_ref: "runs/job/result.md",
        task: { description: "Check the report." },
      } as Input[2],
      { branch: "exec/job", baseCommit: "aaaaaaa", outputCommit: "bbbbbbb" },
    );

    expectEnglishReviewPlan(planPath);
    expect(reported).not.toHaveBeenCalled();
  });
});

describe("change scope of plans and tickets", () => {
  it.each([
    { setting: "ja", ticket: "ja" },
    { setting: "ja", ticket: "en" },
    { setting: "en", ticket: "ja" },
    { setting: "en", ticket: "en" },
  ] as const)(
    "is the same for a $setting plan and a $ticket ticket",
    async ({ setting, ticket }) => {
      setLocale(setting);
      const plan = readFileSync(await generatePlan(ticket), "utf8");
      const expected = { paths: ["project:src/input.ts", "project:src/run.ts"], unknown: false };

      expect(scopeOf(plan)).toEqual(expected);
      expect(scopeOf(TICKETS[ticket])).toEqual(expected);
    },
  );

  it.each([
    { from: "en", to: "ja", heading: "## 再開の指示（2026-12-02T00:00:00Z）" },
    { from: "ja", to: "en", heading: "## Resume instructions (2026-12-02T00:00:00Z)" },
  ] as const)(
    "does not change when a $from plan is resumed under $to",
    async ({ from, to, heading }) => {
      setLocale(from);
      const planPath = await generatePlan(from);
      const before = scopeOf(readFileSync(planPath, "utf8"));
      const conventions = readPlanFile(planPath).split("\n").at(-2);
      setLocale(to);
      appendResumeNotesToPlan(planPath, { at: "2026-12-02T00:00:00Z", notes: ["Continue."] });

      expect(readFileSync(planPath, "utf8")).toContain(heading);
      expect(scopeOf(readFileSync(planPath, "utf8"))).toEqual(before);
      // 規約の写しは、目印を通して再開の後も読み戻せる。
      expect(readPlanFile(planPath).split("\n").at(-2)).toBe(conventions);
    },
  );
});

describe("results written in output_locale", () => {
  it("writes the same Japanese result for ja and for no setting", async () => {
    const unset = readFileSync(await scaffold("edit"), "utf8");
    setLocale("ja");
    const ja = readFileSync(await scaffold("edit", "PJR-TWO"), "utf8");

    expect(ja.replaceAll("PJR-TWO", "PJR-TEST").replaceAll("pjr-two", "pjr-test")).toBe(unset);
    expect(ja).toContain("## 1. 実施内容");
  });

  it.each([
    { from: "en", to: "ja", headings: ["## 1. Work done", "## 4. Approach"] },
    { from: "ja", to: "en", headings: ["## 1. 実施内容", "## 4. 進め方"] },
  ] as const)(
    "tells whether a $from edit result is filled in under $to",
    async ({ from, to, headings }) => {
      setLocale(from);
      const resultPath = await scaffold("edit");
      setLocale(to);
      const content = readFileSync(resultPath, "utf8");
      for (const heading of headings) expect(content).toContain(heading);
      if (from === "en") expect(japaneseLines(content)).toEqual([]);

      expect(isResultUnfilled(resultPath, "edit")).toBe(true);
      writeFileSync(resultPath, content.replace(/^_TODO_: .*$/gmu, "Done."), "utf8");
      expect(isResultUnfilled(resultPath, "edit")).toBe(false);
    },
  );

  it.each([
    { approach: "condense", execution: "agent", heading: "## 5. Records of changes and kept text" },
    {
      approach: "cross-deliverable-dedup",
      execution: "agent",
      heading: "## 3. Text consolidated into the source of truth",
    },
    { approach: "draft", execution: "human", heading: "## 1. Work done" },
    { approach: "finalize", execution: "human", heading: "## 4. Finalization decision" },
    { approach: "bootstrap-finalize", execution: "human", heading: "## 3. Kata check" },
  ] as const)(
    "writes the $approach result in English",
    async ({ approach, execution, heading }) => {
      const reported = vi.spyOn(console, "error").mockImplementation(() => undefined);
      setLocale("en");
      const { resultPath } = await scaffoldResult({
        executionPath: join(root, "execution"),
        taskId: "T-TEST-overview-010",
        mode: "edit",
        projectId: "prj-test",
        agent: "worker",
        startedAt: "2026-12-01T12:00:00Z",
        approach,
        execution,
        targets: ["prj-test:overview"],
      });
      const content = readFileSync(resultPath, "utf8");

      expect(content).toContain(heading);
      expect(japaneseLines(content)).toEqual([]);
      expect(reported).not.toHaveBeenCalled();
    },
  );

  it("tells whether an English review result has a verdict", async () => {
    setLocale("en");
    const resultPath = await scaffold("review");
    setLocale("ja");
    const content = readFileSync(resultPath, "utf8");

    expect(content).toContain("## 1. Grade result check");
    expect(japaneseLines(content)).toEqual([]);
    expect(isResultUnfilled(resultPath, "review")).toBe(true);
    writeFileSync(
      resultPath,
      content.replace(/- verdict: _TODO_.*/u, "- verdict: complete"),
      "utf8",
    );
    expect(isResultUnfilled(resultPath, "review")).toBe(false);
  });
});
