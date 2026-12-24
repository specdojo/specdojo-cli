import type { OutputLocale } from "../../shared/output-locale.js";
import { execTranslator } from "../messages/index.js";
import { type CpmResult, type ScheduleCalendar, type ScheduleIndex } from "../types.js";
import { formatDateOnlyUtc } from "../shared.js";
import { dateForWorkingOffset, isWorkingDateUtc } from "./calendar.js";

export type ProgressSummaryInput = {
  cpm: CpmResult;
  schedule: ScheduleIndex;
  stateCounts: Record<"todo" | "doing" | "blocked" | "done" | "cancelled", number>;
  totalTaskCount: number;
  readyCount: number;
  nextTaskId: string | null;
  criticalDoingCount: number;
};

function parseDateOnlyUtc(value: string): Date {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day, 0, 0, 0, 0));
}

function addUtcDays(base: Date, days: number): Date {
  return new Date(base.getTime() + days * 86400000);
}

function projectPlannedEndDate(input: ProgressSummaryInput): Date | null {
  if (!input.cpm.project_start_date) return null;

  let latest: Date | null = null;
  for (const node of Object.values(input.cpm.nodes)) {
    const candidate =
      node.kind === "task"
        ? dateForWorkingOffset(node.ef, input.cpm.project_start_date, input.schedule.calendar)
        : dateForWorkingOffset(node.es, input.cpm.project_start_date, input.schedule.calendar);
    if (!latest || candidate > latest) latest = candidate;
  }

  return latest;
}

function elapsedWorkingDaysUntil(
  today: Date,
  startDate: string,
  calendar: ScheduleCalendar,
): number {
  const start = parseDateOnlyUtc(startDate);
  const current = parseDateOnlyUtc(formatDateOnlyUtc(today));
  if (current <= start) return 0;

  let elapsed = 0;
  for (let cursor = new Date(start.getTime()); cursor < current; cursor = addUtcDays(cursor, 1)) {
    if (isWorkingDateUtc(cursor, calendar)) elapsed += 1;
  }
  return elapsed;
}

export function buildProgressSummaryLines(
  input: ProgressSummaryInput,
  locale?: OutputLocale,
): string[] {
  const t = execTranslator(locale);
  const lines: string[] = [];
  const today = new Date();
  const todayLabel = formatDateOnlyUtc(today);
  const doneEquivalent = input.stateCounts.done + input.stateCounts.doing * 0.5;
  const actualPercent =
    input.totalTaskCount > 0 ? (doneEquivalent / input.totalTaskCount) * 100 : 0;
  const actual = actualPercent.toFixed(1);
  const taskId = input.nextTaskId;

  let judgement = t("progress.unknown");
  let overview = t("progress.unknown.overview");
  let cause = t("progress.unknown.cause");
  let actions = [t("progress.unknown.action")];

  if (input.cpm.project_start_date) {
    const plannedStart = input.cpm.project_start_date;
    const start = parseDateOnlyUtc(plannedStart);
    const todayDate = parseDateOnlyUtc(todayLabel);
    const plannedEndDate = projectPlannedEndDate(input);

    if (plannedEndDate && todayDate > plannedEndDate && actualPercent < 100) {
      judgement = t("progress.overdue");
      overview = t("progress.overdue.overview", {
        today: todayLabel,
        plannedEnd: formatDateOnlyUtc(plannedEndDate),
        actual,
      });
      cause = t("progress.overdue.cause", {
        count: input.totalTaskCount - input.stateCounts.done,
      });
      actions = [
        t("progress.overdue.action"),
        taskId ? t("progress.overdue.next", { taskId }) : t("progress.overdue.noNext"),
      ];
    } else if (todayDate < start) {
      if (input.stateCounts.doing > 0 || input.stateCounts.done > 0) {
        judgement = t("progress.early");
        overview = t("progress.early.overview", { today: todayLabel, plannedStart });
        cause = t("progress.early.cause", { count: input.stateCounts.doing });
        actions = [
          t("progress.early.action"),
          taskId ? t("progress.early.next", { taskId }) : t("progress.early.noNext"),
        ];
      } else {
        judgement = t("progress.notStarted");
        overview = t("progress.notStarted.overview", { today: todayLabel, plannedStart });
        cause = t("progress.notStarted.cause");
        actions = [
          t("progress.notStarted.action"),
          taskId ? t("progress.notStarted.next", { taskId }) : t("progress.notStarted.noNext"),
        ];
      }
    } else {
      const expectedPercent = Math.min(
        100,
        (elapsedWorkingDaysUntil(today, plannedStart, input.schedule.calendar) /
          Math.max(1, input.cpm.project_duration_days)) *
          100,
      );
      const progress = { today: todayLabel, actual, expected: expectedPercent.toFixed(1) };

      if (input.stateCounts.blocked > 0 || actualPercent + 10 < expectedPercent) {
        judgement = t("progress.behind");
        overview = t("progress.behind.overview", progress);
        cause =
          input.stateCounts.blocked > 0
            ? t("progress.behind.blockedCause", { count: input.stateCounts.blocked })
            : t("progress.behind.paceCause");
        actions = [
          input.stateCounts.blocked > 0
            ? t("progress.behind.blockedAction")
            : t("progress.behind.paceAction"),
          taskId ? t("progress.behind.next", { taskId }) : t("progress.behind.noNext"),
        ];
      } else {
        judgement = t("progress.onTrack");
        overview = t("progress.onTrack.overview", progress);
        cause =
          input.criticalDoingCount > 0
            ? t("progress.onTrack.criticalCause", { count: input.criticalDoingCount })
            : t("progress.onTrack.readyCause", { count: input.readyCount });
        actions = [
          t("progress.onTrack.action"),
          taskId ? t("progress.onTrack.next", { taskId }) : t("progress.onTrack.noNext"),
        ];
      }
    }
  }

  lines.push(`## ${t("progress.heading")}`);
  lines.push("");
  lines.push(`- ${t("progress.judgement", { judgement })}`);
  lines.push(`- ${t("progress.overview", { overview })}`);
  lines.push(`- ${t("progress.cause", { cause })}`);
  lines.push("");
  lines.push(`## ${t("progress.actionsHeading")}`);
  lines.push("");
  actions.forEach((action, index) => lines.push(`${index + 1}. ${action}`));
  lines.push("");
  return lines;
}
