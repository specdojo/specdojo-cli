import { describe, expect, it } from "vitest";
import type { CoordinatorCollectResult } from "../../../src/coordinator/collect.js";
import {
  formatCoordinatorDashboard,
  type CoordinatorDashboard,
} from "../../../src/coordinator/dashboard.js";
import {
  computePlanDigest,
  extractPlanSection,
  parsePlanTable,
  planDateFromTitle,
  planDigestReason,
  planInputLines,
  planTitle,
  renderPlanTable,
  verifyPlanDigest,
} from "../../../src/coordinator/plan.js";
import { OUTPUT_LOCALES, type OutputLocale } from "../../../src/shared/output-locale.js";

const GOLDEN = "../../fixtures/coordinator-locale";
const JAPANESE_RE = /[\u3000-\u30ff\u3400-\u9fff\uff00-\uffef]/u;

const DASHBOARD: CoordinatorDashboard = {
  coordinator: "prj-0000",
  collected_at: "2026-12-13T00:00:00Z",
  today: "2026-12-13",
  projects: [
    {
      label: "prj-0001",
      project_id: "prj-0001",
      repository: "hub",
      status: "read",
      counts: { open: 1, "in-progress": 2, waiting: 3, review: 4 },
      overdue: ["prj-0001:PJR-AAAA", "prj-0001:PJR-BBBB"],
      blocked: ["prj-0001:PJR-CCCC"],
      autopilot: [],
      inbox: 5,
    },
    {
      label: "gone",
      project_id: "prj-0009",
      repository: "gone",
      status: "unreadable",
      reason: "missing | repo",
      counts: { open: 0, "in-progress": 0, waiting: 0, review: 0 },
      overdue: [],
      blocked: [],
      autopilot: [],
      inbox: 0,
    },
  ],
};

const COLLECTED: CoordinatorCollectResult = {
  coordinator: "prj-0000",
  collected_at: "2026-12-13T07:00:00Z",
  statuses: ["open"],
  projects: [
    {
      label: "prj-0001",
      project_id: "prj-0001",
      repository: "hub",
      status: "read",
      refs: [
        { ref: "refs/heads/main", commit: "abc1234" },
        { ref: "refs/heads/sync", commit: "def5678" },
      ],
    },
    { label: "empty", project_id: "prj-0002", repository: "hub", status: "read", refs: [] },
    {
      label: "gone",
      project_id: "prj-0009",
      repository: "gone",
      status: "unreadable",
      reason: "no refs",
      refs: [],
    },
  ],
  rows: [],
};

const ROWS = [
  { order: 1, ref: "prj-0001:PJR-AAAA", repository: "hub", reason: "a | b", difficulty: "hard" },
  { order: 2, ref: "prj-0001:PJR-BBBB", repository: "hub", reason: "c", difficulty: "-" },
];

function messageOf(operation: () => unknown): string {
  try {
    operation();
  } catch (error) {
    return (error as Error).message;
  }
  throw new Error("expected the operation to fail");
}

/** 利用者に見える文をひととおり並べる。データはすべて ASCII にする。 */
function renderAll(locale?: OutputLocale): string {
  return [
    formatCoordinatorDashboard(DASHBOARD, locale),
    planTitle("2026-12-13", locale),
    renderPlanTable(ROWS, locale),
    ...planInputLines(COLLECTED, locale),
    messageOf(() => parsePlanTable("", locale)),
    messageOf(() => parsePlanTable("| a | b |\n| --- | --- |\n| 1 | 2 |", locale)),
    messageOf(() => extractPlanSection("# PJR-1 t\n", locale)),
    "",
  ].join("\n");
}

function ticket(section: string, table: string): string {
  return `# PJR-1 t\n\n## 1. Background\n\nb\n\n## 3. ${section}\n\n${table}\n## 4. Rationale\n\n- r\n`;
}

// ja.snap は、文を表へ移す前の実装で作った。日本語の文面を意図して変えるとき以外は作り直さない。
describe("coordinator language", () => {
  it("keeps the Japanese output", async () => {
    await expect(renderAll()).toMatchFileSnapshot(`${GOLDEN}/ja.snap`);
  });

  it("leaves no Japanese in English", async () => {
    const output = renderAll("en");

    expect(output.split("\n").filter((line) => JAPANESE_RE.test(line))).toEqual([]);
    await expect(output).toMatchFileSnapshot(`${GOLDEN}/en.snap`);
  });

  it.each(
    OUTPUT_LOCALES.flatMap((written) =>
      ["決定内容", "Decision"].map((section) => ({ written, section })),
    ),
  )("reads a plan written in $written under $section", ({ written, section }) => {
    const content = ticket(section, renderPlanTable(ROWS, written));
    const digest = computePlanDigest(ROWS);

    expect(planDateFromTitle(planTitle("2026-12-13", written))).toBe("2026-12-13");
    expect(parsePlanTable(extractPlanSection(content))).toEqual(ROWS);
    // 承認の要約値は値だけから作るため、表の言語では変わらない。
    expect(verifyPlanDigest(content, planDigestReason(digest, "ok"))).toEqual({ ok: true, digest });
  });

  it("does not take a similar title as a plan", () => {
    expect(planDateFromTitle("Execution plan for 2026-13-40")).toBeUndefined();
    expect(planDateFromTitle("Execution plan for 2026-12-13 (draft)")).toBeUndefined();
    expect(planDateFromTitle("2026-12-13")).toBeUndefined();
  });

  it("rejects a header that mixes the languages", () => {
    expect(() =>
      parsePlanTable("| 順 | ref | repository | Reason | Difficulty |\n| --- |\n| 1 |"),
    ).toThrow(/plan table header must be/);
  });
});
