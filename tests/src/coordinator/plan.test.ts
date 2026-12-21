import { describe, expect, it } from "vitest";
import markdownIt from "markdown-it";
import type {
  CoordinatorCollectResult,
  CoordinatorItemRow,
} from "../../../src/coordinator/collect.js";
import {
  buildPlanRows,
  computePlanDigest,
  extractPlanSection,
  isPlanValid,
  parsePlanDigestFromReason,
  parsePlanInput,
  parsePlanTable,
  planDateFromTitle,
  planDigestReason,
  planInputLines,
  planTitle,
  planValidUntil,
  renderPlanTable,
  verifyPlanDigest,
} from "../../../src/coordinator/plan.js";

function row(id: string, fields: Partial<CoordinatorItemRow> = {}): CoordinatorItemRow {
  return {
    ref: `prj-0001:${id}`,
    project_id: "prj-0001",
    repository: "hub",
    id,
    title: id,
    type: "todo",
    status: "open",
    priority: "medium",
    difficulty: "medium",
    due_on: null,
    start_on: null,
    depends_on: { refs: [], blocked: false, reason: null },
    epic: [],
    autopilot: { value: null, by: null, approval_ref: null },
    inbox: { listed: false, origins: [] },
    last_event: null,
    ...fields,
  };
}

function collected(rows: CoordinatorCollectResult["rows"]): CoordinatorCollectResult {
  return {
    coordinator: "prj-0000",
    collected_at: "2026-12-13T07:00:00Z",
    statuses: ["open"],
    projects: [
      {
        label: "prj-0001",
        project_id: "prj-0001",
        repository: "hub",
        status: "read",
        refs: [{ ref: "refs/heads/main", commit: "abc1234" }],
      },
    ],
    rows,
  };
}

describe("buildPlanRows (PJR-QP49)", () => {
  const result = collected([
    row("PJR-AAAA", { difficulty: "hard" }),
    row("PJR-BBBB", { difficulty: null }),
    row("PJR-CCCC", { status: "waiting" }),
    row("PJR-DDDD", {
      depends_on: { refs: ["PJR-AAAA"], blocked: true, reason: "PJR-AAAA is open" },
    }),
    row("PJR-EEEE", { type: "decision" }),
  ]);

  it("builds rows in input order with the collect repository and difficulty", () => {
    const rows = buildPlanRows(
      [
        { ref: "prj-0001:PJR-BBBB", reason: "締切が近い" },
        { ref: "prj-0001:PJR-AAAA", reason: "他の前提" },
      ],
      result,
    );
    expect(rows).toEqual([
      {
        order: 1,
        ref: "prj-0001:PJR-BBBB",
        repository: "hub",
        reason: "締切が近い",
        difficulty: "-",
      },
      {
        order: 2,
        ref: "prj-0001:PJR-AAAA",
        repository: "hub",
        reason: "他の前提",
        difficulty: "hard",
      },
    ]);
  });

  it("rejects items missing from collect, not open, blocked, wrong type or duplicated", () => {
    expect(() =>
      buildPlanRows(
        [
          { ref: "prj-0001:PJR-ZZZZ", reason: "x" },
          { ref: "prj-0001:PJR-CCCC", reason: "x" },
          { ref: "prj-0001:PJR-DDDD", reason: "x" },
          { ref: "prj-0001:PJR-EEEE", reason: "x" },
          { ref: "prj-0001:PJR-AAAA", reason: "x" },
          { ref: "prj-0001:PJR-AAAA", reason: "x" },
        ],
        result,
      ),
    ).toThrowError(
      /PJR-ZZZZ: not in the coordinator collect result[\s\S]*PJR-CCCC: status is waiting, not open[\s\S]*PJR-DDDD: blocked by dependency[\s\S]*PJR-EEEE: type is decision[\s\S]*PJR-AAAA: listed more than once/,
    );
  });

  it("rejects a wrong repository and an unreadable project with its reason", () => {
    const withUnreadable = collected([
      row("PJR-AAAA"),
      {
        ref: "other:",
        project_id: "prj-0001",
        repository: "other",
        status: "unreadable",
        reason: "no refs",
      },
    ]);
    expect(() =>
      buildPlanRows(
        [{ ref: "prj-0001:PJR-AAAA", reason: "x", repository: "other" }],
        withUnreadable,
      ),
    ).toThrowError(/repository is hub, not other/);
    expect(() =>
      buildPlanRows([{ ref: "other:PJR-AAAA", reason: "x" }], withUnreadable),
    ).toThrowError(/project other is unreadable \(no refs\)/);
  });

  it("accepts ten items and rejects eleven", () => {
    const ids = Array.from({ length: 11 }, (_, index) => `PJR-${String(index).padStart(4, "0")}`);
    const many = collected(ids.map((id) => row(id)));
    const items = ids.map((id) => ({ ref: `prj-0001:${id}`, reason: "r" }));
    expect(buildPlanRows(items.slice(0, 10), many)).toHaveLength(10);
    expect(() => buildPlanRows(items, many)).toThrowError(/11 items; the daily limit is 10/);
  });

  it("rejects an empty plan", () => {
    expect(() => buildPlanRows([], result)).toThrowError(/no items/);
  });
});

describe("parsePlanInput (PJR-QP49)", () => {
  it("reads items with ref and reason", () => {
    expect(
      parsePlanInput(
        "items:\n  - ref: prj-0001:PJR-AAAA\n    reason: |\n      一行目\n      二行目\n",
      ),
    ).toEqual([{ ref: "prj-0001:PJR-AAAA", reason: "一行目 二行目" }]);
  });

  it("rejects a missing ref or reason", () => {
    expect(() => parsePlanInput("items:\n  - reason: x\n")).toThrowError(/items\[0\]\.ref/);
    expect(() => parsePlanInput("items:\n  - ref: a\n")).toThrowError(/items\[0\]\.reason/);
    expect(() => parsePlanInput("foo: 1\n")).toThrowError(/items:/);
  });
});

describe("plan table, digest and validity (PJR-QP49)", () => {
  const rows = [
    { order: 1, ref: "prj-0001:PJR-AAAA", repository: "hub", reason: "a | b", difficulty: "hard" },
    { order: 2, ref: "prj-0001:PJR-BBBB", repository: "hub", reason: "c", difficulty: "-" },
  ];

  it("renders the table with the documented columns and round-trips", () => {
    const table = renderPlanTable(rows);
    expect(table.split("\n")[0]).toBe("| 順 | ref | repository | 理由 | 難しさ |");
    expect(table).toContain("a \\| b");
    expect(parsePlanTable(table)).toEqual(rows);
  });

  it("preserves backslashes before pipes in the displayed and parsed plan", () => {
    const renderer = markdownIt();
    for (let count = 0; count <= 4; count++) {
      const reason = `a${"\\".repeat(count)}|b C:\\work\\`;
      const input = [{ ...rows[0], reason }];
      const table = renderPlanTable(input);
      expect(parsePlanTable(table)).toEqual(input);
      const tokens = renderer.parse(table, {});
      expect(tokens.filter((token) => token.type === "td_open")).toHaveLength(5);
      expect(renderer.render(table)).toContain(`<td>${renderer.utils.escapeHtml(reason)}</td>`);
      expect(computePlanDigest(parsePlanTable(table))).toBe(computePlanDigest(input));
    }
  });

  it("keeps the digest through table reformatting and changes it with any value", () => {
    const digest = computePlanDigest(rows);
    expect(digest).toMatch(/^[0-9a-f]{64}$/);
    const padded = renderPlanTable(rows).replace(/ \| /g, "   |   ");
    expect(computePlanDigest(parsePlanTable(padded))).toBe(digest);
    expect(computePlanDigest([{ ...rows[0], reason: "changed" }, rows[1]])).not.toBe(digest);
    expect(computePlanDigest([rows[1], { ...rows[0], order: 1 }])).not.toBe(digest);
  });

  it("puts the digest first in the reason and reads it back", () => {
    const reason = planDigestReason("a".repeat(64), "承認します");
    expect(reason).toBe(`plan-digest=sha256:${"a".repeat(64)} 承認します`);
    expect(parsePlanDigestFromReason(reason)).toBe("a".repeat(64));
    expect(parsePlanDigestFromReason("承認 plan-digest=sha256:" + "a".repeat(64))).toBeUndefined();
  });

  const ticket = (table: string): string =>
    `---\nspecdojo:\n  id: x\n---\n\n# PJR-1 t\n\n## 1. 背景\n\nb\n\n## 3. 決定内容\n\n${table}\n## 4. 採択理由\n\n- r\n`;

  it("verifies the digest against the ticket table and detects a rewrite", () => {
    const reason = planDigestReason(computePlanDigest(rows), "ok");
    const table = renderPlanTable(rows);
    expect(extractPlanSection(ticket(table))).toContain("PJR-AAAA");
    expect(verifyPlanDigest(ticket(table), reason)).toEqual({
      ok: true,
      digest: computePlanDigest(rows),
    });
    const rewritten = renderPlanTable([{ ...rows[0], ref: "prj-0001:PJR-ZZZZ" }, rows[1]]);
    const mismatch = verifyPlanDigest(ticket(rewritten), reason);
    expect(mismatch.ok).toBe(false);
    expect(mismatch.ok ? "" : mismatch.reason).toMatch(/digest mismatch/);
    const missing = verifyPlanDigest(ticket(table), "ok without digest");
    expect(missing.ok).toBe(false);
  });

  it("is valid through the end of the title date in the register time zone", () => {
    expect(planDateFromTitle(planTitle("2026-12-13"))).toBe("2026-12-13");
    expect(planDateFromTitle("2026-13-40 の実行計画")).toBeUndefined();
    expect(planDateFromTitle("別の題")).toBeUndefined();
    expect(planValidUntil("2026-12-13", "UTC")).toBe("2026-12-14T00:00:00Z");
    expect(planValidUntil("2026-12-13", "Asia/Tokyo")).toBe("2026-12-13T15:00:00Z");
    expect(isPlanValid("2026-12-13", "UTC", new Date("2026-12-13T23:59:59Z"))).toBe(true);
    expect(isPlanValid("2026-12-13", "UTC", new Date("2026-12-14T00:00:00Z"))).toBe(false);
    expect(isPlanValid("2026-12-13", "Asia/Tokyo", new Date("2026-12-13T14:59:59Z"))).toBe(true);
  });

  it("writes the collect time and each project's commits as input lines", () => {
    const lines = planInputLines(collected([]));
    expect(lines[0]).toContain("2026-12-13T07:00:00Z");
    expect(lines[1]).toContain("refs/heads/main");
    expect(lines[1]).toContain("abc1234");
  });
});
