// 統括の dashboard（PJR-J38E）。`coordinator collect` の結果を project（label）ごとに数え直し、
// project をまたぐ進み具合を 1 つの表にする。読み方・判定は collect が持ち、ここでは数えるだけ。
// 同じ ID の別のリポジトリの project は label が違うので、別の行になる。
import {
  collectCoordinatorItems,
  isUnreadableRow,
  type CoordinatorCollectResult,
  type CoordinatorItemRow,
} from "./collect.js";
import type { OutputLocale } from "../shared/output-locale.js";
import type { SpecDojoConfig } from "../shared/specdojo-config.js";
import { coordinatorTranslator } from "./messages/index.js";

export const DASHBOARD_STATUSES = ["open", "in-progress", "waiting", "review"] as const;

export type DashboardProjectRow = {
  label: string;
  project_id: string;
  repository: string;
  status: "read" | "unreadable";
  reason?: string;
  counts: { open: number; "in-progress": number; waiting: number; review: number };
  /** 期限（`due_on`）が今日より前の項目の ref。 */
  overdue: string[];
  /** 依存で止まっている項目の ref。 */
  blocked: string[];
  /** autopilot が approved の項目の ref。 */
  autopilot: string[];
  /** 受信箱に載っている未仕分けの件数。 */
  inbox: number;
};

export type CoordinatorDashboard = {
  coordinator: string;
  collected_at: string;
  today: string;
  projects: DashboardProjectRow[];
};

function emptyCounts(): DashboardProjectRow["counts"] {
  return { open: 0, "in-progress": 0, waiting: 0, review: 0 };
}

/** collect の結果から dashboard の行を作る。`today` は `YYYY-MM-DD`（期限の比較に使う）。 */
export function buildCoordinatorDashboard(
  result: CoordinatorCollectResult,
  today: string,
): CoordinatorDashboard {
  const projects: DashboardProjectRow[] = result.projects.map((project) => ({
    label: project.label,
    project_id: project.project_id,
    repository: project.repository,
    status: project.status,
    ...(project.reason === undefined ? {} : { reason: project.reason }),
    counts: emptyCounts(),
    overdue: [],
    blocked: [],
    autopilot: [],
    inbox: 0,
  }));
  const byLabel = new Map(projects.map((row) => [row.label, row]));
  for (const row of result.rows) {
    if (isUnreadableRow(row)) continue;
    const target = byLabel.get(row.ref.slice(0, row.ref.length - row.id.length - 1));
    if (!target) continue;
    addItem(target, row, today);
  }
  return {
    coordinator: result.coordinator,
    collected_at: result.collected_at,
    today,
    projects,
  };
}

function addItem(target: DashboardProjectRow, row: CoordinatorItemRow, today: string): void {
  if ((DASHBOARD_STATUSES as readonly string[]).includes(row.status)) {
    target.counts[row.status as keyof DashboardProjectRow["counts"]] += 1;
  }
  if (row.due_on !== null && row.due_on < today) target.overdue.push(row.ref);
  if (row.depends_on.blocked) target.blocked.push(row.ref);
  if (row.autopilot.value === "approved") target.autopilot.push(row.ref);
  if (row.inbox.listed) target.inbox += 1;
}

export function collectCoordinatorDashboard(opts: {
  rootDir: string;
  config: SpecDojoConfig;
  coordinatorProjectId: string;
  today?: string;
  now?: Date;
}): CoordinatorDashboard {
  const now = opts.now ?? new Date();
  const result = collectCoordinatorItems({
    rootDir: opts.rootDir,
    config: opts.config,
    coordinatorProjectId: opts.coordinatorProjectId,
    statuses: DASHBOARD_STATUSES,
    now,
  });
  return buildCoordinatorDashboard(result, opts.today ?? now.toISOString().slice(0, 10));
}

function cell(value: string): string {
  return value.replace(/[\\|]/g, "\\$&").replace(/\s+/g, " ").trim() || "-";
}

/** Markdown の表。読めない project は理由を行に出す。 */
export function formatCoordinatorDashboard(
  dashboard: CoordinatorDashboard,
  locale?: OutputLocale,
): string {
  const t = coordinatorTranslator(locale);
  const refs = (list: readonly string[]): string =>
    list.length === 0 ? "-" : t("dashboard.refs", { count: list.length, refs: list.join(", ") });
  const header = [
    "project",
    "repository",
    "open",
    "in-progress",
    "waiting",
    "review",
    t("dashboard.column.overdue"),
    t("dashboard.column.blocked"),
    "autopilot",
    t("dashboard.column.inbox"),
  ];
  const lines = dashboard.projects.map((project) => {
    if (project.status === "unreadable") {
      return [
        project.label,
        project.repository,
        ...Array<string>(7).fill("-"),
        `unreadable: ${project.reason ?? ""}`,
      ];
    }
    return [
      project.label,
      project.repository,
      String(project.counts.open),
      String(project.counts["in-progress"]),
      String(project.counts.waiting),
      String(project.counts.review),
      refs(project.overdue),
      refs(project.blocked),
      refs(project.autopilot),
      String(project.inbox),
    ];
  });
  const rows = [header, ...lines].map((cells) => `| ${cells.map(cell).join(" | ")} |`);
  const separator = `| ${header.map(() => "---").join(" | ")} |`;
  return [
    t("dashboard.heading", {
      coordinator: dashboard.coordinator,
      collectedAt: dashboard.collected_at,
      today: dashboard.today,
    }),
    "",
    rows[0],
    separator,
    ...rows.slice(1),
    "",
  ].join("\n");
}
