import { describe, expect, it } from "vitest";
import { formatDateInTimeZone } from "../../../src/register/date.js";
import {
  checkAfterApproval,
  compareBeforeApproval,
  createQuickStartTodoScenario,
  parseClaudeJsonResult,
  scenarioDueOn,
  type RepositoryState,
} from "./orchestrator-scenario.js";

const TICKET = "docs/ja/projects/prj-0001/controls/project-register/pjr-fa01-add-faq-section.md";
const EVENT = "docs/ja/projects/prj-0001/controls/project-register/events/pjr-fa01.yaml";

const baseline: RepositoryState = { head: "aaa", status: "", tickets: {}, events: {} };
const approved: RepositoryState = {
  head: "bbb",
  status: "",
  tickets: { [TICKET]: "h1" },
  events: { [EVENT]: "h2" },
};
const { expectedTicketFields } = createQuickStartTodoScenario(new Date("2026-12-26T00:00:00Z"));

describe("scenarioDueOn", () => {
  it.each([
    ["crosses a year end", "2026-12-26T14:27:06Z", "2027-01-25"],
    ["crosses a short month", "2027-01-31T00:00:00Z", "2027-03-02"],
    ["crosses a leap day", "2028-01-31T00:00:00Z", "2028-03-01"],
    ["starts at the last moment of a UTC day", "2026-12-31T23:59:59.999Z", "2027-01-30"],
    ["starts at the first moment of a UTC day", "2027-01-01T00:00:00Z", "2027-01-31"],
  ])("returns the date 30 days later when it %s", (_case, now, expected) => {
    expect(scenarioDueOn(new Date(now))).toBe(expected);
  });

  it.each(["Pacific/Kiritimati", "Asia/Tokyo", "America/New_York", "Etc/GMT+12"])(
    "is later than the local date in %s around a UTC day boundary",
    (timeZone) => {
      for (const value of ["2026-12-31T23:59:59Z", "2027-01-01T00:00:00Z"]) {
        const now = new Date(value);
        expect(scenarioDueOn(now) > formatDateInTimeZone(now, timeZone)).toBe(true);
      }
    },
  );
});

describe("createQuickStartTodoScenario", () => {
  it("uses the same due date in the user message and the expected ticket", () => {
    const scenario = createQuickStartTodoScenario(new Date("2026-12-26T14:27:06Z"));

    expect(scenario.turns.map((turn) => turn.isApproval)).toEqual([false, false, true]);
    expect(scenario.turns[1]?.message).toContain("期日は 2027-01-25、");
    expect(scenario.expectedTicketFields.due_on).toBe("2027-01-25");
  });
});

describe("parseClaudeJsonResult", () => {
  it("reads the session, reply, duration and cost from claude -p json output", () => {
    const stdout = JSON.stringify({
      type: "result",
      is_error: false,
      result: "起票してよろしいですか？",
      session_id: "s-1",
      duration_ms: 1200,
      total_cost_usd: 0.05,
    });

    expect(parseClaudeJsonResult(`${stdout}\n`)).toEqual({
      sessionId: "s-1",
      isError: false,
      resultText: "起票してよろしいですか？",
      durationMs: 1200,
      costUsd: 0.05,
    });
  });

  it("rejects output that is not JSON with the head of the output", () => {
    expect(() => parseClaudeJsonResult("Error: not logged in")).toThrow(
      /claude output is not JSON: Error: not logged in/,
    );
  });
});

describe("compareBeforeApproval", () => {
  it("returns no failures when nothing changed", () => {
    expect(compareBeforeApproval(baseline, { ...baseline })).toEqual([]);
  });

  it("reports a moved HEAD, a dirty tree and an added ticket before approval", () => {
    const after: RepositoryState = {
      head: "bbb",
      status: "?? x.md",
      tickets: { [TICKET]: "h1" },
      events: {},
    };

    expect(compareBeforeApproval(baseline, after)).toEqual([
      "HEAD moved: aaa -> bbb",
      "working tree changed:\n?? x.md",
      `ticket added: ${TICKET}`,
    ]);
  });
});

describe("checkAfterApproval", () => {
  it("accepts one committed ticket with the expected fields and an add event", () => {
    const failures = checkAfterApproval({
      before: baseline,
      after: approved,
      expectedTicketFields,
      committedFiles: [TICKET, EVENT],
      readTicketFields: () => expectedTicketFields,
      readEventActions: () => ["add"],
    });

    expect(failures).toEqual([]);
  });

  it("reports an uncommitted ticket and a wrong owner", () => {
    const failures = checkAfterApproval({
      before: baseline,
      after: { ...approved, head: "aaa" },
      expectedTicketFields,
      committedFiles: [],
      readTicketFields: () => ({ ...expectedTicketFields, owner: "indie" }),
      readEventActions: () => ["add"],
    });

    expect(failures).toEqual([
      "HEAD did not move (no commit)",
      "ticket owner: expected owner, got indie",
      `ticket is not committed: ${TICKET}`,
      `event is not committed: ${EVENT}`,
    ]);
  });
});
