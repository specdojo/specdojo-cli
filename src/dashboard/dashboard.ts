import { mkdirSync, existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import type { Command } from "commander";
import type { ReadyTaskView, StateSnapshot } from "../exec/types.js";
import { toArtifactPath, toPortablePath } from "../shared/artifact-path.js";
import { listFilesRecursive, readJson } from "../shared/fs.js";
import {
  getProjectExecutionPath,
  getProjectCatalogPath,
  getProjectRegisterPath,
  getProjectRoutinesPath,
  getProjectSchedulePath,
  getProjectTimelinePath,
  getOutputLocale,
  loadConfig,
  selectConfigProjectId,
  specdojoRootDir,
} from "../shared/specdojo-config.js";
import type { SpecDojoProjectConfig } from "../shared/specdojo-config.js";
import { TERMINAL_STATUSES_SET, type RegisterItemView } from "../register/register.js";
import { withRegisterItemDocsSnapshot } from "../register/item.js";
import {
  buildTimeline,
  renderCatalogScaffoldMarkdown,
  renderUnreadableCatalogScaffoldMarkdown,
} from "./timeline-build.js";
import { loadEpicSchedules, type EpicSchedule } from "./epic-plan.js";
import { resolveRegisterDateTimeZone } from "../register/date.js";
import { resolveDashboardCalendar } from "./dashboard-timeline.js";
import {
  aggregateRoutines,
  buildDailyRoutineRows,
  formatZonedDateTime,
  zonedDateKey,
} from "./routines.js";
import { buildExecRecordsMarkdown, collectExecRecords, EXEC_RECORDS_FILE } from "./exec-records.js";
import { dashboardTranslator, type DashboardTranslator } from "./messages/index.js";
import {
  loadDashboardRegister,
  unreadableRegisterNotice,
  type DashboardRegister,
} from "./register-source.js";
import {
  dashboardErrorText,
  dashboardTableRow,
  sanitizeDashboardCell,
  unreadableRecordLines,
  type UnreadableRecord,
} from "./shared.js";
import type { OutputLocale } from "../shared/output-locale.js";
import {
  gradeContentMatches,
  gradeFindingCount,
  gradeRecheckCommand,
  gradeRecheckSummary,
  parseGradeResult,
  type GradeResult,
} from "../grade/result.js";
import { isDeprecatedDocument } from "../grade/target-discovery.js";
import { gradeKataDirectory, locateRecordedDocument } from "../grade/targets.js";
import { taskBelongsToTrack } from "../shared/schedule-task-id.js";
import { buildScheduleIndex } from "../exec/schedule/schedule.js";
import { type ScheduleNode } from "../shared/schedule-index.js";
import { readReadySnapshot } from "../exec/schedule/ready.js";
import { RunRecordIndex } from "../shared/run-records.js";
import { renderTraceStaleLines } from "./trace-stale.js";
import {
  aggregateActionRequired,
  buildCatalogDocMap,
  buildRegisterCandidates,
  dateOnlyMs,
  formatTaskLink,
  formatTicketLink,
  rankRegisterCandidates,
  type DashboardRegisterCandidate,
} from "./action-required.js";

// ================================
// Types
// ================================

export type DashboardPaths = {
  projectId: string;
  /** Language of the fixed text (`output_locale`); `ja` when omitted. */
  locale?: OutputLocale;
  projectPath: string;
  schedulePath?: string;
  timelinePath: string;
  catalogPath?: string | null;
  repoRoot?: string;
  registerPath?: string;
  registerDateTimeZone?: string;
  executionGeneratedPath: string;
  routinesPath?: string;
  gradeResultsPath?: string;
  /** Per-generation snapshot of run records; set only by buildDashboardMarkdown. */
  runRecordIndex?: RunRecordIndex;
};

// ================================
// Path resolution
// ================================

function resolveProjectConfig(opts: { project?: string }): {
  projectId: string;
  project: SpecDojoProjectConfig;
} {
  const { config, configPath } = loadConfig();
  const resolvedId = selectConfigProjectId(config, opts.project, specdojoRootDir());

  if (!config) {
    throw new Error(`dashboard commands require specdojo.config.json.\nRun: specdojo config init`);
  }
  if (!resolvedId) {
    throw new Error("No project specified. Use --project <id> or SPECDOJO_PROJECT.");
  }
  const project = config.projects[resolvedId];
  if (!project) {
    throw new Error(`Unknown project: ${resolvedId} (check ${configPath})`);
  }

  return { projectId: resolvedId, project };
}

export function resolveDashboardPaths(opts: { project?: string }): DashboardPaths {
  const { projectId, project } = resolveProjectConfig(opts);
  const { config } = loadConfig();
  const baseDir = specdojoRootDir();

  return {
    projectId,
    locale: getOutputLocale(config),
    projectPath: join(baseDir, project.base_path ?? ""),
    catalogPath: getProjectCatalogPath(project)
      ? join(baseDir, getProjectCatalogPath(project)!)
      : null,
    repoRoot: baseDir,
    registerPath: getProjectRegisterPath(project)
      ? join(baseDir, getProjectRegisterPath(project)!)
      : undefined,
    registerDateTimeZone: resolveRegisterDateTimeZone(config, projectId),
    schedulePath: join(baseDir, getProjectSchedulePath(project)),
    executionGeneratedPath: join(join(baseDir, getProjectExecutionPath(project)), "generated"),
    timelinePath: join(baseDir, getProjectTimelinePath(project)),
    routinesPath: (() => {
      const p = getProjectRoutinesPath(project);
      return p ? join(baseDir, p) : undefined;
    })(),
    gradeResultsPath: join(baseDir, getProjectExecutionPath(project), "grade", "results"),
  };
}

export { resolveDashboardCalendar };
export type { TimelineTrackSchedule } from "./dashboard-timeline.js";

// The action-required rows, register candidates, and their links live in action-required.ts.
export {
  aggregateActionRequired,
  buildCatalogDocMap,
  buildRegisterCandidates,
  formatTaskLink,
  formatTicketLink,
  latestExecBlockReasons,
  latestRegisterWaitReason,
  rankRegisterCandidates,
} from "./action-required.js";
export type { DashboardActionRequiredRow, DashboardRegisterCandidate } from "./action-required.js";

export {
  buildDailyRoutineRows,
  collapseFrequentRoutineRows,
  computeRoutineDue,
  formatZonedDateTime,
  readRoutineRunHistory,
} from "./routines.js";
export type {
  DashboardDailyRoutineRow,
  DashboardRoutineRow,
  DashboardRoutineStateEntry,
} from "./routines.js";

// ================================
// Markdown rendering
// ================================

export { sanitizeDashboardCell };

const STATUS_ORDER = [
  "open",
  "in-progress",
  "waiting",
  "review",
  "decided",
  "done",
  "deferred",
  "rejected",
];
const PRIORITY_ORDER = ["high", "medium", "low"];

function countTable(
  t: DashboardTranslator,
  keyLabel: string,
  counts: Record<string, number>,
  order: readonly string[],
): string {
  const orderedKeys = Object.keys(counts)
    .sort((a, b) => {
      const ai = order.indexOf(a);
      const bi = order.indexOf(b);
      const rankA = ai === -1 ? order.length : ai;
      const rankB = bi === -1 ? order.length : bi;
      return rankA !== rankB ? rankA - rankB : a.localeCompare(b);
    })
    .filter((key) => counts[key] > 0);

  if (orderedKeys.length === 0) return t("summary.noMatchingItems");

  const lines: string[] = [];
  lines.push(dashboardTableRow([keyLabel, t("common.count")]));
  lines.push("| --- | ---: |");
  for (const key of orderedKeys) lines.push(`| \`${key}\` | ${counts[key]} |`);

  return lines.join("\n");
}

function dashboardEpicPlan(paths: DashboardPaths) {
  try {
    return loadEpicSchedules({
      registerPath: paths.registerPath ?? join(paths.projectPath, "controls", "project-register"),
      projectId: paths.projectId,
      calendar: resolveDashboardCalendar(paths.schedulePath ?? paths.projectPath),
      timeZone: paths.registerDateTimeZone ?? "UTC",
    });
  } catch {
    return { schedule: [], plannedStartDate: undefined };
  }
}

type DashboardGradeResults = {
  results: GradeResult[];
  /** Result files that cannot be read, relative to the results directory. */
  unreadable: Array<{ file: string; error: unknown }>;
};

function collectDashboardGradeResults(resultsPath: string): DashboardGradeResults {
  const collected: DashboardGradeResults = { results: [], unreadable: [] };
  if (!existsSync(resultsPath)) return collected;
  const paths = listFilesRecursive(resultsPath)
    .filter((path) => path.endsWith(".yaml") || path.endsWith(".yml"))
    .sort();
  for (const path of paths) {
    try {
      collected.results.push(parseGradeResult(readFileSync(path, "utf8"), path));
    } catch (error) {
      collected.unreadable.push({ file: toPortablePath(relative(resultsPath, path)), error });
    }
  }
  return collected;
}

export function readDashboardGradeResults(resultsPath: string): GradeResult[] {
  return collectDashboardGradeResults(resultsPath).results;
}

/** Whether the document changed after its grade. False when it is not in this checkout. */
function isChangedAfterGrade(result: GradeResult, paths: DashboardPaths): boolean {
  if (!paths.repoRoot) return false;
  try {
    const { path } = locateRecordedDocument(result.path, paths.projectId, paths.repoRoot);
    return !gradeContentMatches(readFileSync(path, "utf8"), result.content_hash);
  } catch {
    return false;
  }
}

/**
 * Whether the result is of a kata that is deprecated now. False when it is not in this checkout.
 * The directory decides, since kata listed in the catalog are also graded as `deliverable`.
 */
function isDeprecatedKataResult(result: GradeResult, paths: DashboardPaths): boolean {
  if (!paths.repoRoot) return false;
  try {
    const { path } = locateRecordedDocument(result.path, paths.projectId, paths.repoRoot);
    return (
      gradeKataDirectory(path, paths.projectId, paths.repoRoot) !== undefined &&
      isDeprecatedDocument(path, paths.repoRoot)
    );
  } catch {
    return false;
  }
}

// ================================
// Section renderers (Action-first layout)
// ================================

function renderActionRequiredSection(
  t: DashboardTranslator,
  paths: DashboardPaths,
  views: RegisterItemView[],
  catalogDocMap: Map<string, string>,
  registerNotice: string | undefined,
  sourceUnreadable: readonly UnreadableRecord[],
): string[] {
  const lines = [`## 1. ${t("actionRequired.heading")}`, ""];
  const unreadable = [...sourceUnreadable];
  const rows = aggregateActionRequired(paths, views, catalogDocMap, unreadable);
  const notices = [
    ...(registerNotice ? [registerNotice] : []),
    ...unreadableRecordLines(t, unreadable, paths.repoRoot),
  ];
  if (notices.length > 0) lines.push(...notices, "");
  if (rows.length === 0) {
    if (notices.length === 0) lines.push(`- ${t("common.none")}`, "");
    return lines;
  }

  lines.push(
    dashboardTableRow([
      t("column.kind"),
      t("column.item"),
      t("column.content"),
      t("column.nextAction"),
    ]),
  );
  lines.push("| --- | --- | --- | --- |");
  for (const row of rows) {
    lines.push(
      `| \`${row.kind}\` | ${row.link} | ${sanitizeDashboardCell(row.content)} | ${sanitizeDashboardCell(row.nextAction)} |`,
    );
  }
  lines.push("");
  return lines;
}

function renderRecommendedRegisterSection(
  t: DashboardTranslator,
  paths: DashboardPaths,
  register: DashboardRegister,
): string[] {
  const lines = [`## 2. ${t("recommended.heading")}`, ""];
  let rows: DashboardRegisterCandidate[] = [];
  let notice = register.notice;
  const today = zonedDateKey(new Date(), paths.registerDateTimeZone ?? "UTC");
  try {
    if (register.registerPaths) {
      const candidates = buildRegisterCandidates(register.registerPaths);
      rows = rankRegisterCandidates(candidates, today).slice(0, 10);
    }
  } catch (error) {
    notice = unreadableRegisterNotice(t, error, paths.repoRoot);
  }
  if (rows.length === 0) {
    lines.push(notice ?? `- ${t("common.none")}`, "");
    return lines;
  }
  if (notice) lines.push(notice, "");
  lines.push(
    dashboardTableRow([
      t("column.rank"),
      "id",
      "type",
      "title",
      t("column.dueDate"),
      t("column.priority"),
      t("column.relatedOpenItems"),
      t("column.registeredAt"),
      t("column.reason"),
    ]),
  );
  lines.push("| ---: | --- | --- | --- | --- | --- | ---: | --- | --- |");
  const todayMs = dateOnlyMs(today) ?? 0;
  rows.forEach((row, index) => {
    const dueMs = dateOnlyMs(row.due);
    const dueReason =
      dueMs === undefined
        ? t("recommended.noDueDate")
        : dueMs < todayMs
          ? t("recommended.overdue", { count: Math.ceil((todayMs - dueMs) / 86_400_000) })
          : t("recommended.dueIn", { count: Math.ceil((dueMs - todayMs) / 86_400_000) });
    const link = formatTicketLink(
      { id: row.id, ticketPath: row.ticketPath },
      paths.executionGeneratedPath,
    );
    const reason = t("recommended.reason", {
      due: dueReason,
      priority: row.priority,
      count: row.relatedOpenPjrCount,
    });
    lines.push(
      `| ${index + 1} | ${link} | \`${row.type}\` | ${sanitizeDashboardCell(row.title)} | ${row.due} | \`${row.priority}\` | ${row.relatedOpenPjrCount} | ${row.registeredAt} | ${reason} |`,
    );
  });
  lines.push("");
  return lines;
}

function renderActiveEpicsSection(
  t: DashboardTranslator,
  paths: DashboardPaths,
  views: RegisterItemView[],
  catalogDocMap: Map<string, string>,
  epicScheduleMap: Map<string, EpicSchedule>,
  registerNotice: string | undefined,
): string[] {
  const lines = [`## 3. ${t("activeEpics.heading")}`, ""];
  const activeEpics = views.filter(
    (v) => v.item.type === "epic" && (v.item.status === "open" || v.item.status === "in-progress"),
  );

  if (activeEpics.length === 0) {
    lines.push(registerNotice ?? `- ${t("common.none")}`, "");
    return lines;
  }

  let scheduleNodes: Map<string, ScheduleNode> = new Map();
  if (paths.schedulePath && existsSync(paths.schedulePath)) {
    try {
      const schedule = buildScheduleIndex(paths.schedulePath);
      scheduleNodes = schedule.nodes;
    } catch {
      // ignore
    }
  }

  let readyTasks: ReadyTaskView[] = [];
  if (existsSync(join(paths.executionGeneratedPath, "ready.json"))) {
    try {
      const ready = readReadySnapshot(join(paths.executionGeneratedPath, "ready.json"));
      readyTasks = ready.tasks;
    } catch {
      // ignore
    }
  }

  // 中身は検査していないため、`tasks` の無い state.json もある。
  let state: Partial<StateSnapshot> | undefined;
  if (existsSync(join(paths.executionGeneratedPath, "state.json"))) {
    try {
      state = readJson(join(paths.executionGeneratedPath, "state.json")) as StateSnapshot;
    } catch {
      // ignore
    }
  }

  for (const epic of activeEpics) {
    const epicLink = formatTicketLink(epic, paths.executionGeneratedPath);
    lines.push(`### ${epicLink} ${sanitizeDashboardCell(epic.item.title)}`, "");
    const track = epic.item.track;
    lines.push(`- track: \`${track ?? "-"}\``);

    const scheduleRow = epicScheduleMap.get(epic.id);
    const startDate = scheduleRow?.startDate ?? t("common.undetermined");
    const endDate = scheduleRow?.endDate ?? t("common.undetermined");
    const estimateDays =
      scheduleRow?.estimateDays !== undefined ? `${scheduleRow.estimateDays}` : "-";
    lines.push(`- ${t("column.startDate")}: ${startDate}`);
    lines.push(`- ${t("column.endDate")}: ${endDate}`);
    lines.push(`- ${t("column.workingDays")}: ${estimateDays}`);

    if (track && scheduleNodes.size > 0) {
      const trackTasks = [...scheduleNodes.values()].filter(
        (node) =>
          node.kind === "task" &&
          (node.schedule_file.includes(`sch-track-${track}.yaml`) ||
            taskBelongsToTrack(node.id, track)),
      );
      if (trackTasks.length > 0) {
        const stages: Array<{ name: string; total: number; done: number }> = [];
        const stageIndex = new Map<string, number>();

        for (const task of trackTasks) {
          const stageName =
            task.name || task.phase_id || task.phase_set || t("activeEpics.unnamedPhase");
          let idx = stageIndex.get(stageName);
          if (idx === undefined) {
            idx = stages.length;
            stageIndex.set(stageName, idx);
            stages.push({ name: stageName, total: 0, done: 0 });
          }
          stages[idx].total++;
          if (state?.tasks?.[task.id]?.state === "done") {
            stages[idx].done++;
          }
        }

        const stageStr = stages.map((s) => `${s.name} ${s.done}/${s.total}`).join(", ");
        lines.push(`- ${t("activeEpics.progress")}: ${stageStr}`);
      } else {
        lines.push(`- ${t("activeEpics.progress")}: ${t("activeEpics.noSchedule")}`);
      }
    } else {
      lines.push(`- ${t("activeEpics.progress")}: ${t("activeEpics.noSchedule")}`);
    }

    if (track && readyTasks.length > 0) {
      const nextForTrack = readyTasks
        .filter(
          (task) =>
            task.schedule_file?.includes(`sch-track-${track}.yaml`) ||
            taskBelongsToTrack(task.id, track),
        )
        .slice(0, 3);
      if (nextForTrack.length > 0) {
        lines.push(`- ${t("activeEpics.nextTasks")}:`);
        for (const task of nextForTrack) {
          lines.push(`  - ${formatTaskLink(task.id, paths, catalogDocMap, task.local_id)}`);
        }
      } else {
        lines.push(`- ${t("activeEpics.nextTasks")}: ${t("activeEpics.noNextTasks")}`);
      }
    } else {
      lines.push(`- ${t("activeEpics.nextTasks")}: ${t("activeEpics.noNextTasks")}`);
    }

    const children = views.filter((v) => v.item.derivedFrom?.includes(epic.id));
    const openChildren = children.filter((v) => !TERMINAL_STATUSES_SET.has(v.item.status));
    const doneChildren = children.filter((v) => TERMINAL_STATUSES_SET.has(v.item.status));

    if (children.length === 0) {
      lines.push(`- ${t("activeEpics.children")}: ${t("activeEpics.noChildren")}`);
    } else {
      lines.push(`- ${t("activeEpics.children")}:`);
      if (openChildren.length > 0) {
        for (const child of openChildren) {
          const childLink = formatTicketLink(child, paths.executionGeneratedPath);
          lines.push(
            `  - ${childLink} (\`${child.item.status}\`): ${sanitizeDashboardCell(child.item.title)}`,
          );
        }
      } else {
        lines.push(`  - ${t("activeEpics.noOpenChildren")}`);
      }

      if (doneChildren.length > 0) {
        lines.push("");
        lines.push(
          `::: details ${t("activeEpics.closedChildren", { count: doneChildren.length })}`,
        );
        lines.push("");
        for (const child of doneChildren) {
          const childLink = formatTicketLink(child, paths.executionGeneratedPath);
          lines.push(
            `- ${childLink} (\`${child.item.status}\`): ${sanitizeDashboardCell(child.item.title)}`,
          );
        }
        lines.push("");
        lines.push(":::");
      }
    }

    lines.push("");
  }

  return lines;
}

function renderCompletedEpicsSection(
  t: DashboardTranslator,
  paths: DashboardPaths,
  views: RegisterItemView[],
  epicScheduleMap: Map<string, EpicSchedule>,
  registerNotice: string | undefined,
): string[] {
  const lines = [`## 4. ${t("completedEpics.heading")}`, ""];
  const completedEpics = views.filter(
    (v) => v.item.type === "epic" && TERMINAL_STATUSES_SET.has(v.item.status),
  );

  if (completedEpics.length === 0) {
    lines.push(registerNotice ?? `- ${t("common.none")}`, "");
    return lines;
  }

  lines.push(`::: details ${t("completedEpics.list", { count: completedEpics.length })}`);
  lines.push("");
  lines.push(
    dashboardTableRow([
      "id",
      "title",
      "track",
      t("column.startDate"),
      t("column.endDate"),
      t("column.workingDays"),
    ]),
  );
  lines.push("| --- | --- | --- | --- | --- | ---: |");
  for (const epic of completedEpics) {
    const epicLink = formatTicketLink(epic, paths.executionGeneratedPath);
    const scheduleRow = epicScheduleMap.get(epic.id);
    const startDate = scheduleRow?.startDate ?? t("common.undetermined");
    const endDate = scheduleRow
      ? (scheduleRow.endDate ?? t("common.undetermined"))
      : epic.item.completedAt
        ? epic.item.completedAt.slice(0, 10)
        : t("common.undetermined");
    const estimateDays =
      scheduleRow?.estimateDays !== undefined ? `${scheduleRow.estimateDays}` : "-";
    lines.push(
      `| ${epicLink} | ${sanitizeDashboardCell(epic.item.title)} | \`${epic.item.track ?? "-"}\` | ${startDate} | ${endDate} | ${estimateDays} |`,
    );
  }
  lines.push("");
  lines.push(":::");
  lines.push("");
  return lines;
}

function renderRoutineSection(t: DashboardTranslator, paths: DashboardPaths): string[] {
  const lines = ["## 5. routine", ""];
  const agg = aggregateRoutines(paths.routinesPath, paths.repoRoot);

  if (agg.error) lines.push(`- ${t("routine.aggregationFailed", { error: agg.error })}`);
  if (agg.rows.length === 0) {
    lines.push(`- ${t("common.none")}`, "");
    return lines;
  }

  const now = new Date();
  const cutoff24h = now.getTime() - 24 * 60 * 60 * 1000;
  const recentFailures = agg.history.filter((h) => {
    const finishedMs = Date.parse(h.completed_at || h.started_at);
    return !Number.isNaN(finishedMs) && finishedMs >= cutoff24h && h.result === "failure";
  });

  if (recentFailures.length === 0) {
    lines.push(`- ${t("routine.noRecentFailures")}`);
  } else {
    lines.push(`### ${t("routine.recentFailures")}`);
    lines.push("");
    lines.push(
      dashboardTableRow(["routine", t("column.executedAt"), t("column.result"), "job run"]),
    );
    lines.push("| --- | --- | --- | --- |");
    for (const f of recentFailures) {
      lines.push(
        `| \`${f.routine_id}\` | ${f.completed_at || f.started_at} | \`${f.result}\` | ${f.job_run_ids.map((id) => `\`${id}\``).join(", ") || "-"} |`,
      );
    }
    lines.push("");
  }

  // 次に動くもの
  const dailyRows = buildDailyRoutineRows(agg.docs, agg.history, now);
  const futureRuns = dailyRows.filter(
    (r) =>
      r.day === "today" && r.result === "scheduled" && Date.parse(r.scheduledFor) >= now.getTime(),
  );
  if (futureRuns.length > 0) {
    const next = futureRuns[0];
    const nextRun = t("routine.nextScheduled", {
      routine: `\`${next.routineId}\``,
      time: formatZonedDateTime(next.scheduledFor, "Asia/Tokyo"),
    });
    lines.push(`- ${t("routine.next")}: ${nextRun}`);
  } else {
    lines.push(`- ${t("routine.next")}: ${t("routine.nothingScheduled")}`);
  }
  lines.push("");

  lines.push(`::: details ${t("routine.definitions", { count: agg.rows.length })}`);
  lines.push("");
  lines.push(
    dashboardTableRow([
      "id",
      "name",
      "enabled",
      t("column.schedule"),
      "kind",
      t("column.lastRun"),
      "due",
    ]),
  );
  lines.push("| --- | --- | --- | --- | --- | --- | :---: |");
  for (const row of agg.rows) {
    lines.push(
      `| \`${row.id}\` | ${sanitizeDashboardCell(row.name ?? "-")} | ${row.enabled ? "enabled" : "disabled"} | \`${sanitizeDashboardCell(row.schedule)}\` | \`${row.kind}\` | ${sanitizeDashboardCell(row.lastRun)} | ${row.due} |`,
    );
  }
  lines.push("");
  lines.push(":::");
  lines.push("");

  return lines;
}

function renderGradeSection(t: DashboardTranslator, paths: DashboardPaths): string[] {
  const lines = ["## 6. Grade", ""];
  const tableHeader = dashboardTableRow([
    t("column.deliverable"),
    t("column.target"),
    "verdict",
    "score",
    "findings",
  ]);
  const { results: saved, unreadable } = paths.gradeResultsPath
    ? collectDashboardGradeResults(paths.gradeResultsPath)
    : { results: [], unreadable: [] };
  // 非推奨の型は直さないため、要修正の件数や最低スコアに残さない。
  const results = saved.filter((result) => !isDeprecatedKataResult(result, paths));
  const deprecatedCount = saved.length - results.length;
  const deprecatedLines =
    deprecatedCount === 0 ? [] : [`- ${t("grade.deprecated", { count: deprecatedCount })}`];
  const unreadableLines =
    unreadable.length === 0
      ? []
      : [
          `- ${t("grade.unreadable", { count: unreadable.length })}`,
          ...unreadable.map(
            ({ file, error }) => `  - \`${file}\`: ${dashboardErrorText(error, paths.repoRoot)}`,
          ),
        ];
  if (results.length === 0) {
    const notes = [...deprecatedLines, ...unreadableLines];
    lines.push(...(notes.length > 0 ? notes : [`- ${t("common.none")}`]), "");
    return lines;
  }

  // 本文が変わった文書の verdict は今の本文の評価ではないため、件数に入れない。
  const changed = new Set(results.filter((result) => isChangedAfterGrade(result, paths)));
  const verdictCounts: Record<string, number> = {};
  for (const r of results) {
    if (!changed.has(r)) verdictCounts[r.verdict] = (verdictCounts[r.verdict] ?? 0) + 1;
  }
  const verdictSummary = Object.entries(verdictCounts)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([v, count]) => `${v}=${count}`)
    .join(", ");
  lines.push(
    `- ${t("grade.verdictCounts")}: ${verdictSummary ? `\`${verdictSummary}\`` : t("common.none")}`,
  );
  if (changed.size > 0) lines.push(`- ${t("grade.changed", { count: changed.size })}`);
  // 判断待ちの印だけが残る文書は直す所がないため、要修正の件数と分けて示す。
  const awaitingCount = results.filter(
    (r) => !changed.has(r) && r.verdict === "pass" && r.pending_decisions?.length,
  ).length;
  if (awaitingCount > 0) lines.push(`- ${t("grade.pending", { count: awaitingCount })}`);
  lines.push(...deprecatedLines, ...unreadableLines);
  lines.push("");
  const pendingMark = (r: GradeResult): string =>
    r.pending_decisions?.length
      ? t("grade.pendingMark", { count: r.pending_decisions.length })
      : "";
  const resultRow = (r: GradeResult): string =>
    `| \`${sanitizeDashboardCell(r.document)}\` | \`${r.target}\` | \`${r.verdict}\`${changed.has(r) ? t("grade.changedMark") : ""}${pendingMark(r)} | ${r.score} | ${gradeFindingCount(r)} |`;
  lines.push(
    ...renderTraceStaleLines({
      rootDir: paths.repoRoot,
      projectId: paths.projectId,
      locale: paths.locale,
    }),
  );

  const rechecks = results.filter((result) => result.recheck?.length);
  if (rechecks.length > 0) {
    lines.push(`### ${t("grade.recheck", { count: rechecks.length })}`, "");
    lines.push(t("grade.recheckHeader"), "| --- | --- | --- |");
    for (const r of rechecks) {
      lines.push(
        `| \`${sanitizeDashboardCell(r.document)}\` | ${gradeRecheckSummary(r)} | \`${gradeRecheckCommand(r, paths.projectId)}\` |`,
      );
    }
    lines.push("");
  }

  const lowest5 = [...results]
    .sort((a, b) => a.score - b.score || a.document.localeCompare(b.document))
    .slice(0, 5);

  lines.push(`### ${t("grade.lowestScores")}`);
  lines.push("");
  lines.push(tableHeader);
  lines.push("| --- | --- | --- | ---: | ---: |");
  lines.push(...lowest5.map(resultRow), "");

  lines.push(`::: details ${t("grade.all", { count: results.length })}`);
  lines.push("");
  lines.push(tableHeader);
  lines.push("| --- | --- | --- | ---: | ---: |");
  lines.push(...results.map(resultRow), "");
  lines.push(":::");
  lines.push("");

  return lines;
}

function renderScheduleSectionContent(t: DashboardTranslator, paths: DashboardPaths): string[] {
  const lines: string[] = [];

  if (!existsSync(paths.executionGeneratedPath)) {
    lines.push(`- ${t("summary.scheduleNotGenerated")}`);
    lines.push("");
    return lines;
  }

  try {
    const state = existsSync(join(paths.executionGeneratedPath, "state.json"))
      ? (readJson(join(paths.executionGeneratedPath, "state.json")) as StateSnapshot)
      : undefined;

    if (state) {
      const counts: Record<string, number> = {
        todo: 0,
        doing: 0,
        blocked: 0,
        done: 0,
        cancelled: 0,
      };
      for (const taskState of Object.values(state.tasks)) {
        const s = taskState.state;
        if (s in counts) counts[s] += 1;
      }
      const total = Object.values(counts).reduce((sum, n) => sum + n, 0);
      const doneEquivalent = counts.done + counts.doing * 0.5;
      const percent = total > 0 ? ((doneEquivalent / total) * 100).toFixed(1) : "0.0";
      lines.push(`- ${t("summary.scheduleProgress")}: \`${percent}%\``);
      lines.push(
        `- ${t("summary.taskStates")}: \`todo=${counts.todo}, doing=${counts.doing}, blocked=${counts.blocked}, done=${counts.done}, cancelled=${counts.cancelled}\``,
      );
      lines.push("");
    }
  } catch {
    lines.push(`- ${t("summary.scheduleFailed")}`);
    lines.push("");
  }

  lines.push(
    `- ${t("summary.ganttChart")}: [\`execution/generated/gantt-chart.md\`](./gantt-chart.md)`,
  );
  lines.push(`![${t("summary.ganttChartAlt")}](./gantt-chart.svg)`);
  lines.push("");
  return lines;
}

function renderRegisterSectionContent(t: DashboardTranslator, views: RegisterItemView[]): string[] {
  const lines: string[] = [];
  const statusCounts: Record<string, number> = {};
  const priorityCounts: Record<string, number> = {};
  for (const view of views) {
    statusCounts[view.item.status] = (statusCounts[view.item.status] ?? 0) + 1;
    priorityCounts[view.item.priority] = (priorityCounts[view.item.priority] ?? 0) + 1;
  }

  lines.push(`- ${t("summary.registerTotal")}: \`${views.length}\``);
  lines.push("");
  lines.push(`#### ${t("summary.byStatus")}`);
  lines.push("");
  lines.push(countTable(t, t("column.status"), statusCounts, STATUS_ORDER));
  lines.push("");
  lines.push(`#### ${t("summary.byPriority")}`);
  lines.push("");
  lines.push(countTable(t, t("column.priority"), priorityCounts, PRIORITY_ORDER));
  lines.push("");
  return lines;
}

function renderAggregationSection(
  t: DashboardTranslator,
  paths: DashboardPaths,
  views: RegisterItemView[],
  registerNotice: string | undefined,
): string[] {
  const lines = [`## 7. ${t("summary.heading")}`, ""];

  const hasSchedule =
    existsSync(paths.executionGeneratedPath) &&
    existsSync(join(paths.executionGeneratedPath, "state.json"));
  const hasRegister = views.length > 0;

  if (!hasSchedule && !hasRegister) {
    lines.push(registerNotice ?? `- ${t("common.none")}`, "");
    return lines;
  }

  lines.push(`::: details ${t("summary.heading")}`);
  lines.push("");

  lines.push(`### ${t("summary.schedule")}`);
  lines.push("");
  lines.push(...renderScheduleSectionContent(t, paths));

  lines.push(`### ${t("summary.register")}`);
  lines.push("");
  if (registerNotice) lines.push(registerNotice, "");
  if (hasRegister || !registerNotice) lines.push(...renderRegisterSectionContent(t, views));

  lines.push(":::");
  lines.push("");
  return lines;
}

// ================================
// 8. Exec records (plan / result 一覧)
// ================================

export { buildExecRecordsMarkdown, collectExecRecords, EXEC_RECORDS_FILE };
export type { ExecRecordRow } from "./exec-records.js";

function execRecordsPath(paths: DashboardPaths): string {
  return join(paths.executionGeneratedPath, "..", "exec");
}

function renderExecRecordsSection(t: DashboardTranslator, paths: DashboardPaths): string[] {
  const lines = [`## 8. ${t("execRecords.heading")}`, ""];
  const unreadable: UnreadableRecord[] = [];
  const rows = collectExecRecords(execRecordsPath(paths), (path, error) =>
    unreadable.push({ path, error }),
  );
  const plans = rows.filter((row) => row.planFile).length;
  const results = rows.filter((row) => row.resultFile).length;
  lines.push(
    `- [${t("execRecords.title")}](./${EXEC_RECORDS_FILE})${t("execRecords.counts", { plans, results })}`,
    ...unreadableRecordLines(t, unreadable, paths.repoRoot),
    "",
  );
  return lines;
}

// ================================
// Build entry
// ================================

export type DashboardBuildResult = {
  projectId: string;
  generatedFiles: string[];
  errors: string[];
  warnings: string[];
};

// 読めない個票は renderDashboardMarkdown が示すので、読める個票だけで生成を続ける。
function withReadableTickets<T>(operation: () => T): T {
  return withRegisterItemDocsSnapshot(operation, { allowUnreadable: true });
}

export function buildDashboardMarkdown(paths: DashboardPaths): string {
  return withReadableTickets(() => renderDashboardMarkdown(paths));
}

function renderDashboardMarkdown(basePaths: DashboardPaths): string {
  const unreadable: UnreadableRecord[] = [];
  const execDir = join(basePaths.executionGeneratedPath, "..");
  const paths: DashboardPaths = {
    ...basePaths,
    runRecordIndex: existsSync(execDir)
      ? new RunRecordIndex(execDir, (path, error) => unreadable.push({ path, error }))
      : undefined,
  };
  const t = dashboardTranslator(paths.locale);
  const lines: string[] = [];
  const nowLabel = new Date().toISOString().replace(/\.\d{3}Z$/, "");

  lines.push(`# ${t("dashboard.title")}`);
  lines.push("");
  lines.push(`- project_id: \`${paths.projectId}\``);
  lines.push(`- generated_at: \`${nowLabel}\``);
  lines.push(
    `- ${t("common.regenerate")}: \`specdojo dashboard build --project ${paths.projectId}\``,
  );
  lines.push("");
  lines.push(`> ${t("dashboard.banner", { command: "specdojo dashboard build" })}`);
  lines.push("");

  const register = loadDashboardRegister(t, paths);
  const { views, notice: registerNotice } = register;
  const catalogDocMap = buildCatalogDocMap(paths.catalogPath, unreadable);
  const { schedule: epicSchedule } = dashboardEpicPlan(paths);
  const epicScheduleMap = new Map<string, EpicSchedule>(epicSchedule.map((s) => [s.id, s]));

  lines.push(
    ...renderActionRequiredSection(t, paths, views, catalogDocMap, registerNotice, unreadable),
  );
  lines.push(...renderRecommendedRegisterSection(t, paths, register));
  lines.push(
    ...renderActiveEpicsSection(t, paths, views, catalogDocMap, epicScheduleMap, registerNotice),
  );
  lines.push(...renderCompletedEpicsSection(t, paths, views, epicScheduleMap, registerNotice));
  lines.push(...renderRoutineSection(t, paths));
  lines.push(...renderGradeSection(t, paths));
  lines.push(...renderAggregationSection(t, paths, views, registerNotice));
  lines.push(...renderExecRecordsSection(t, paths));

  // 各セクションは次のセクションとの区切りとして空行で終わる。最後のセクションの空行を
  // そのまま残すと、書き出し時に付ける改行と合わさって末尾が空行2行になり markdownlint の
  // MD012 に触れるため、ここで末尾の空行を落とす。
  return lines.join("\n").replace(/\n+$/, "");
}

export function writeDashboard(paths: DashboardPaths): {
  markdown: string;
  generatedFiles: string[];
} {
  return withReadableTickets(() => writeDashboardFiles(paths));
}

function writeDashboardFiles(paths: DashboardPaths): {
  markdown: string;
  generatedFiles: string[];
} {
  mkdirSync(paths.executionGeneratedPath, { recursive: true });

  const markdown = buildDashboardMarkdown(paths);
  const generatedFiles: string[] = [];

  const mdPath = join(paths.executionGeneratedPath, "dashboard.md");
  writeFileSync(mdPath, markdown + "\n", "utf8");
  generatedFiles.push(toArtifactPath(mdPath));

  // 実行記録はサイドバーに載せないため、ダッシュボードから辿る一覧ページを並置する。
  const recordsPath = join(paths.executionGeneratedPath, EXEC_RECORDS_FILE);
  const unreadableRuns: UnreadableRecord[] = [];
  const records = collectExecRecords(execRecordsPath(paths), (path, error) =>
    unreadableRuns.push({ path, error }),
  );
  const recordsMarkdown = buildExecRecordsMarkdown(
    paths.projectId,
    records,
    paths.locale,
    unreadableRecordLines(dashboardTranslator(paths.locale), unreadableRuns, paths.repoRoot),
  );
  writeFileSync(recordsPath, recordsMarkdown + "\n", "utf8");
  generatedFiles.push(toArtifactPath(recordsPath));

  // 前の版が作った全体計画ガントチャートの図は、文書サイトに残さないよう消す。
  rmSync(join(paths.executionGeneratedPath, "dashboard-timeline-gantt.svg"), { force: true });

  const scaffoldPath = join(paths.executionGeneratedPath, "catalog-scaffold.md");
  writeFileSync(scaffoldPath, buildCatalogScaffoldMarkdown(paths), "utf8");
  generatedFiles.push(toArtifactPath(scaffoldPath));

  return { markdown, generatedFiles };
}

function buildCatalogScaffoldMarkdown(paths: DashboardPaths): string {
  const { locale, repoRoot, projectId } = paths;
  let plan: ReturnType<typeof buildTimeline>;
  try {
    plan = buildTimeline({
      timelinePath: paths.timelinePath,
      catalogPath: paths.catalogPath ?? null,
      registerPath: paths.registerPath ?? join(paths.projectPath, "controls", "project-register"),
      schedulePath: paths.schedulePath,
      projectId,
      repoRoot: repoRoot ?? specdojoRootDir(),
    });
  } catch (error) {
    return renderUnreadableCatalogScaffoldMarkdown(projectId, error, { locale, rootDir: repoRoot });
  }
  // 読めた内容の誤り（トラックの循環など）は、今までどおり生成の失敗にする。
  if (plan.errors.length > 0) throw new Error(plan.errors.join("; "));
  return renderCatalogScaffoldMarkdown(plan, locale);
}

export function buildDashboard(opts: { project?: string }): DashboardBuildResult {
  const paths = resolveDashboardPaths(opts);
  const { generatedFiles } = writeDashboard(paths);
  return { projectId: paths.projectId, generatedFiles, errors: [], warnings: [] };
}

// build-command ステップで使う出力先の解決を公開する。
export function dashboardOutputFiles(paths: DashboardPaths): string[] {
  return ["dashboard.md", EXEC_RECORDS_FILE, "catalog-scaffold.md"].map((name) =>
    toArtifactPath(join(paths.executionGeneratedPath, name)),
  );
}

// ================================
// CLI command
// ================================

function printCommandError(error: unknown): void {
  const message = error instanceof Error ? error.message : String(error);
  process.stdout.write(message + "\n");
  process.exitCode = 1;
}

export function registerDashboardCommands(program: Command): void {
  const dash = program
    .command("dashboard", { hidden: true })
    .description("Per-project dashboard build commands");

  const bcmd = dash
    .command("build", { hidden: true })
    .description("Internal compatibility entry for build --only dashboard")
    .option("--project <id>", "Project id in specdojo.config.json")
    .option("--dry-run", "Print generated content to stdout without writing", false);

  bcmd.action((opts) => {
    try {
      if (opts.dryRun) {
        const paths = resolveDashboardPaths(opts);
        process.stdout.write(`\n# --- (dry-run) dashboard.md ---\n\n`);
        process.stdout.write(buildDashboardMarkdown(paths) + "\n");
        return;
      }

      const result = buildDashboard(opts);
      if (result.errors.length > 0) {
        for (const error of result.errors) printCommandError(new Error(error));
        return;
      }

      process.stdout.write(
        `Generated dashboard: ${result.generatedFiles.map((f) => `\n   ${f}`).join("")}\n`,
      );
    } catch (error) {
      printCommandError(error);
    }
  });
}

// build-command で使う path 解決ヘルパーを公開する。
export {
  getProjectExecutionPath,
  getProjectRegisterPath,
  getProjectRoutinesPath,
  getProjectSchedulePath,
  getProjectTimelinePath,
};
