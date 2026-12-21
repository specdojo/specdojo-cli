import { describe, expect, it } from "vitest";
import markdownIt from "markdown-it";
import type {
  CoordinatorCollectResult,
  CoordinatorItemRow,
} from "../../../src/coordinator/collect.js";
import {
  buildCoordinatorDashboard,
  formatCoordinatorDashboard,
} from "../../../src/coordinator/dashboard.js";

function row(
  label: string,
  repository: string,
  id: string,
  fields: Partial<CoordinatorItemRow> = {},
): CoordinatorItemRow {
  return {
    ref: `${label}:${id}`,
    project_id: "prj-0001",
    repository,
    id,
    title: id,
    type: "todo",
    status: "open",
    priority: "medium",
    difficulty: null,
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

const collected: CoordinatorCollectResult = {
  coordinator: "prj-0000",
  collected_at: "2026-12-13T00:00:00Z",
  statuses: ["open", "in-progress", "waiting", "review"],
  projects: [
    { label: "prj-0001", project_id: "prj-0001", repository: "hub", status: "read", refs: [] },
    { label: "other", project_id: "prj-0001", repository: "other", status: "read", refs: [] },
    {
      label: "gone",
      project_id: "prj-0009",
      repository: "gone",
      status: "unreadable",
      refs: [],
      reason: "missing | repo",
    },
  ],
  rows: [
    row("prj-0001", "hub", "PJR-0001", { status: "in-progress", due_on: "2026-12-01" }),
    row("prj-0001", "hub", "PJR-0002", {
      status: "waiting",
      due_on: "2026-12-20",
      depends_on: { refs: ["PJR-0001"], blocked: true, reason: "x" },
    }),
    row("prj-0001", "hub", "PJR-0003", {
      status: "review",
      autopilot: { value: "approved", by: "coordinator-orchestrator", approval_ref: null },
    }),
    row("prj-0001", "hub", "PJR-0004", { inbox: { listed: true, origins: ["prj-0002"] } }),
    row("other", "other", "PJR-0001"),
    {
      ref: "gone:",
      project_id: "prj-0009",
      repository: "gone",
      status: "unreadable",
      reason: "missing | repo",
    },
  ],
};

describe("coordinator dashboard (PJR-J38E)", () => {
  const dashboard = buildCoordinatorDashboard(collected, "2026-12-13");

  it("counts statuses, overdue, blocked, autopilot and inbox per project", () => {
    const hub = dashboard.projects[0];
    expect(hub.counts).toEqual({ open: 1, "in-progress": 1, waiting: 1, review: 1 });
    expect(hub.overdue).toEqual(["prj-0001:PJR-0001"]);
    expect(hub.blocked).toEqual(["prj-0001:PJR-0002"]);
    expect(hub.autopilot).toEqual(["prj-0001:PJR-0003"]);
    expect(hub.inbox).toBe(1);
  });

  it("shows a project with the same ID in another repository as a separate row", () => {
    expect(dashboard.projects.map((p) => [p.label, p.repository])).toEqual([
      ["prj-0001", "hub"],
      ["other", "other"],
      ["gone", "gone"],
    ]);
    expect(dashboard.projects[1].counts.open).toBe(1);
    expect(dashboard.projects[1].overdue).toEqual([]);
  });

  it("renders a Markdown table with the unreadable reason escaped", () => {
    const text = formatCoordinatorDashboard(dashboard);
    const lines = text.trimEnd().split("\n");
    expect(lines[0]).toContain("prj-0000");
    expect(lines[2]).toBe(
      "| project | repository | open | in-progress | waiting | review | 期限超過 | 依存で停止 | autopilot | 受信箱 |",
    );
    expect(lines[4]).toBe(
      "| prj-0001 | hub | 1 | 1 | 1 | 1 | 1（prj-0001:PJR-0001） | 1（prj-0001:PJR-0002） | 1（prj-0001:PJR-0003） | 1 |",
    );
    expect(lines[5]).toBe("| other | other | 1 | 0 | 0 | 0 | - | - | - | 0 |");
    expect(lines[6]).toContain("unreadable: missing \\| repo");
    expect(lines[6].split(/(?<!\\)\|/).length).toBe(lines[2].split("|").length);
  });

  it("preserves backslashes before pipes in unreadable reasons", () => {
    const renderer = markdownIt();
    for (let count = 0; count <= 4; count++) {
      const reason = `missing ${"\\".repeat(count)}| repo C:\\work\\`;
      const changed = {
        ...dashboard,
        projects: dashboard.projects.map((project) =>
          project.label === "gone" ? { ...project, reason } : project,
        ),
      };
      const markdown = formatCoordinatorDashboard(changed);
      expect(renderer.render(markdown)).toContain(renderer.utils.escapeHtml(reason));
      expect(renderer.parse(markdown, {}).filter((token) => token.type === "td_open")).toHaveLength(
        30,
      );
    }
  });
});
