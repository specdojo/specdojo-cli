// Dashboard rows that need a person (review, decisions, waiting items, human and blocked tasks),
// the ranked register candidates to start next, and the links to their tickets and documents.
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { basename, join, relative } from "node:path";
import {
  collectResolvedDeliverables,
  type ResolvedDeliverable,
} from "../catalog/build-references.js";
import { resolveBasePath } from "../catalog/paths.js";
import { isDctCatalogFileName, type DctDoc } from "../catalog/types.js";
import { readReadySnapshot } from "../exec/schedule/ready.js";
import { buildScheduleIndex } from "../exec/schedule/schedule.js";
import type { ExecEventV1, StateSnapshot } from "../exec/types.js";
import {
  readRegisterEventsFromContent,
  registerEventFilePath,
  type RegisterEventV1,
} from "../register/events.js";
import {
  loadRegisterItems,
  TERMINAL_STATUSES_SET,
  type PjrItem,
  type RegisterItemView,
  type resolveRegisterPaths,
} from "../register/register.js";
import { extractLocalId } from "../schedule/phase-sets.js";
import { isRepoQualifiedPath } from "../shared/catalog-paths.js";
import { readJson } from "../shared/fs.js";
import { findRunRecord } from "../shared/run-records.js";
import { type ScheduleNode } from "../shared/schedule-index.js";
import { specdojoRootDir } from "../shared/specdojo-config.js";
import { load } from "../shared/yaml.js";
import type { DashboardPaths } from "./dashboard.js";
import { dashboardTranslator } from "./messages/index.js";
import { isMissingRecordError, sanitizeDashboardCell, type UnreadableRecord } from "./shared.js";

const EXECUTABLE_REGISTER_TYPES = new Set(["todo", "issue", "change-request", "question", "risk"]);
const PRIORITY_RANK: Record<string, number> = { high: 0, medium: 1, low: 2 };

export type DashboardRegisterCandidate = {
  id: string;
  title: string;
  type: string;
  priority: string;
  due: string;
  registeredAt: string;
  relatedOpenPjrCount: number;
  ticketPath?: string;
  dependsOn?: string[];
};

export type DashboardActionRequiredRow = {
  kind: string;
  id: string;
  link: string;
  content: string;
  nextAction: string;
};

/** Catalogs that exist but cannot be read are added to `unreadable`. */
export function buildCatalogDocMap(
  catalogPath?: string | null,
  unreadable: UnreadableRecord[] = [],
): Map<string, string> {
  const map = new Map<string, string>();
  if (!catalogPath || !existsSync(catalogPath)) return map;
  try {
    const files = readdirSync(catalogPath).filter(isDctCatalogFileName).sort();
    for (const f of files) {
      const filePath = join(catalogPath, f);
      try {
        const doc = load(readFileSync(filePath, "utf8")) as DctDoc;
        if (!doc || !Array.isArray(doc.groups)) throw new Error("the catalog must have groups");
        const deliverables: ResolvedDeliverable[] = [];
        collectResolvedDeliverables(doc.groups, resolveBasePath("", doc.base_path), deliverables);
        for (const { item, resolvedPath } of deliverables) {
          if (item.path) {
            map.set(item.local_id, resolvedPath);
          }
        }
      } catch (error) {
        unreadable.push({ path: filePath, error });
      }
    }
  } catch (error) {
    unreadable.push({ path: catalogPath, error });
  }
  return map;
}

export function formatTicketLink(
  view: { id: string; ticketPath?: string },
  generatedDir: string,
): string {
  if (view.ticketPath && existsSync(view.ticketPath)) {
    const rel = relative(generatedDir, view.ticketPath).replaceAll("\\", "/");
    return `[${view.id}](${rel})`;
  }
  return `\`${view.id}\``;
}

export function formatTaskLink(
  taskId: string,
  paths: DashboardPaths,
  catalogDocMap: Map<string, string>,
  taskLocalId?: string,
): string {
  const execDir = join(paths.executionGeneratedPath, "..");
  if (paths.schedulePath && existsSync(execDir)) {
    try {
      const plan = findRunRecord(execDir, "plan", taskId, paths.runRecordIndex);
      if (plan && existsSync(plan)) {
        const rel = relative(paths.executionGeneratedPath, plan).replaceAll("\\", "/");
        return `[${taskId}](${rel})`;
      }
      const result = findRunRecord(execDir, "result", taskId, paths.runRecordIndex);
      if (result && existsSync(result)) {
        const rel = relative(paths.executionGeneratedPath, result).replaceAll("\\", "/");
        return `[${taskId}](${rel})`;
      }
    } catch {
      // The link falls back to the document. Unreadable run records are reported by the caller,
      // which builds runRecordIndex.
    }
  }
  const localId = taskLocalId ?? extractLocalId(taskId);
  if (localId && catalogDocMap.has(localId)) {
    const docRel = catalogDocMap.get(localId)!;
    // A `<repo>:<path>` document lives in another checkout; a relative link from the generated
    // dashboard would point outside the project repository, so it is shown as code instead.
    if (isRepoQualifiedPath(docRel)) return `\`${taskId}\``;
    const docFull = join(paths.repoRoot ?? specdojoRootDir(), docRel);
    if (existsSync(docFull)) {
      const rel = relative(paths.executionGeneratedPath, docFull).replaceAll("\\", "/");
      return `[${taskId}](${rel})`;
    }
  }
  return `\`${taskId}\``;
}

export function dateOnlyMs(value: string): number | undefined {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined;
  const time = Date.parse(`${value}T00:00:00Z`);
  return Number.isNaN(time) ? undefined : time;
}

export function rankRegisterCandidates(
  candidates: DashboardRegisterCandidate[],
  today: string,
): DashboardRegisterCandidate[] {
  const todayMs = dateOnlyMs(today) ?? 0;
  const dueRank = (item: DashboardRegisterCandidate): number => dateOnlyMs(item.due) ?? Infinity;
  const registeredRank = (item: DashboardRegisterCandidate): number =>
    Date.parse(item.registeredAt) || Infinity;

  return [...candidates].sort((a, b) => {
    const aDue = dueRank(a);
    const bDue = dueRank(b);
    const aOverdue = aDue < todayMs ? 0 : 1;
    const bOverdue = bDue < todayMs ? 0 : 1;
    return (
      aOverdue - bOverdue ||
      aDue - bDue ||
      (PRIORITY_RANK[a.priority] ?? 99) - (PRIORITY_RANK[b.priority] ?? 99) ||
      Number(a.relatedOpenPjrCount > 0) - Number(b.relatedOpenPjrCount > 0) ||
      registeredRank(a) - registeredRank(b) ||
      a.id.localeCompare(b.id)
    );
  });
}

function pjrLinks(content: string): string[] {
  return [
    ...content.matchAll(/\[\[[^\]\n|]*:pjr-([0-9a-z]{4})(?:-[^\]\n|]*)?(?:\|[^\]\n]*)?\]\]/gi),
  ].map((match) => `PJR-${match[1].toUpperCase()}`);
}

export function buildRegisterCandidates(
  paths: ReturnType<typeof resolveRegisterPaths>,
): DashboardRegisterCandidate[] {
  const views = loadRegisterItems(paths);
  const itemMap = new Map<string, PjrItem>(views.map((v) => [v.id, v.item]));
  const openIds = new Set(
    views.filter((view) => view.item.status === "open").map((view) => view.id),
  );
  return views
    .filter((view) => {
      const status: string = view.item.status;
      // 1. deferred, rejected, 終端（done, decided）の除外
      if (status === "deferred" || TERMINAL_STATUSES_SET.has(status)) {
        return false;
      }
      // 2. open かつ着手可能タイプ
      if (status !== "open" || !EXECUTABLE_REGISTER_TYPES.has(view.item.type)) {
        return false;
      }
      // 3. 先行の項目（depends_on）がすべて終わり（done または decided）
      const deps = view.item.dependsOn ?? [];
      for (const depId of deps) {
        const depItem = itemMap.get(depId);
        if (!depItem || (depItem.status !== "done" && depItem.status !== "decided")) {
          return false;
        }
      }
      return true;
    })
    .map((view) => {
      const links = view.ticketPath
        ? pjrLinks(readFileSync(view.ticketPath, "utf8")).filter(
            (id) => id !== view.id && openIds.has(id),
          )
        : [];
      return {
        id: view.id,
        title: view.item.title,
        type: view.item.type,
        priority: view.item.priority,
        due: view.item.due,
        registeredAt: view.item.registeredAt,
        relatedOpenPjrCount: new Set(links).size,
        ticketPath: view.ticketPath,
        dependsOn: view.item.dependsOn,
      };
    });
}

export function latestRegisterWaitReason(events: RegisterEventV1[]): string | undefined {
  return [...events].reverse().find((event) => event.action === "wait")?.reason;
}

export function latestExecBlockReasons(
  blockedIds: Iterable<string>,
  events: ExecEventV1[],
): Map<string, string> {
  const blocked = new Set(blockedIds);
  const reasons = new Map<string, string>();
  for (const event of events) {
    if (blocked.has(event.task_id) && event.type === "block") reasons.set(event.task_id, event.msg);
  }
  return reasons;
}

/** Reads a record. One that does not exist is undefined; one that cannot be read is reported. */
function readRecord<T>(
  path: string,
  read: (path: string) => T,
  unreadable: UnreadableRecord[],
): T | undefined {
  try {
    return read(path);
  } catch (error) {
    if (!isMissingRecordError(error)) unreadable.push({ path, error });
    return undefined;
  }
}

function readRegisterEvents(
  view: RegisterItemView,
  registerPath: string,
  unreadable: UnreadableRecord[],
): RegisterEventV1[] {
  const path = registerEventFilePath(registerPath, view.id);
  const read = (): RegisterEventV1[] =>
    readRegisterEventsFromContent(readFileSync(path, "utf8"), path);
  return readRecord(path, read, unreadable) ?? [];
}

function readTaskStates(path: string): [string, StateSnapshot["tasks"][string]][] {
  const state = readJson(path) as StateSnapshot | null;
  const tasks: unknown = state?.tasks;
  if (!tasks || typeof tasks !== "object" || Array.isArray(tasks)) {
    throw new Error("state.json must have tasks");
  }
  return Object.entries(tasks as StateSnapshot["tasks"]);
}

// schedule の task の内容は、対象の文書の名前を出す。task 定義の成果物名、成果物カタログの
// ファイル名、`local_id` の順に選び、どれもなければ task 名、`-` の順に選ぶ。task 名は
// 「次にすること」に含まれるとき重複するため出さない。長いタイトルは情報の欠落を避けるため切らない。
function taskContent(
  taskId: string,
  taskName: string | undefined,
  nextAction: string,
  catalogDocMap: Map<string, string>,
  node: ScheduleNode | undefined,
  readyLocalId?: string,
): string {
  if (node?.artifact_name) return node.artifact_name;
  const localId = readyLocalId ?? node?.local_id ?? extractLocalId(taskId);
  const docPath = localId ? catalogDocMap.get(localId) : undefined;
  const docName = docPath ? basename(docPath).replace(/\.[^.]+$/, "") : "";
  if (docName || localId) return docName || localId || "-";
  if (taskName && !nextAction.includes(taskName)) return taskName;
  return "-";
}

function readScheduleNodes(
  schedulePath: string,
  unreadable: UnreadableRecord[],
): Map<string, ScheduleNode> {
  const report = (path: string, error: unknown): void => {
    unreadable.push({ path, error });
  };
  try {
    return buildScheduleIndex(schedulePath, report).nodes;
  } catch (error) {
    report(schedulePath, error);
    return new Map();
  }
}

/** Records that exist but cannot be read are added to `unreadable`, and the rest is aggregated. */
export function aggregateActionRequired(
  paths: DashboardPaths,
  views: RegisterItemView[],
  catalogDocMap: Map<string, string>,
  unreadable: UnreadableRecord[] = [],
): DashboardActionRequiredRow[] {
  const t = dashboardTranslator(paths.locale);
  const rows: DashboardActionRequiredRow[] = [];
  const registerPath =
    paths.registerPath ?? join(paths.projectPath, "controls", "project-register");

  // 1. review の項目（close の確認待ち）
  for (const view of views.filter((v) => v.item.status === "review")) {
    rows.push({
      kind: "review",
      id: view.id,
      link: formatTicketLink(view, paths.executionGeneratedPath),
      content: view.item.title || "-",
      nextAction: t("actionRequired.confirmClose"),
    });
  }

  // 2. 人の判断を待つ open の decision・question
  for (const view of views.filter(
    (v) => v.item.status === "open" && (v.item.type === "decision" || v.item.type === "question"),
  )) {
    rows.push({
      kind: view.item.type,
      id: view.id,
      link: formatTicketLink(view, paths.executionGeneratedPath),
      content: view.item.title || "-",
      nextAction:
        view.item.type === "decision" ? t("actionRequired.decide") : t("actionRequired.answer"),
    });
  }

  // 3. waiting の項目
  for (const view of views.filter((v) => v.item.status === "waiting")) {
    const events = readRegisterEvents(view, registerPath, unreadable);
    const waitReason = latestRegisterWaitReason(events);
    rows.push({
      kind: "waiting",
      id: view.id,
      link: formatTicketLink(view, paths.executionGeneratedPath),
      content: view.item.title || "-",
      nextAction: waitReason
        ? t("actionRequired.resolveWaitReason", { reason: sanitizeDashboardCell(waitReason) })
        : t("actionRequired.resolveWait"),
    });
  }

  // 4. 人が行う schedule のタスク（execution が human のもの）
  if (paths.schedulePath) {
    const readyPath = join(paths.executionGeneratedPath, "ready.json");
    const statePath = join(paths.executionGeneratedPath, "state.json");
    const humanTaskIds = new Set<string>();
    const taskNames = new Map<string, string>();
    const scheduleNodes = readScheduleNodes(paths.schedulePath, unreadable);

    for (const task of readRecord(readyPath, readReadySnapshot, unreadable)?.tasks ?? []) {
      if (task.name) taskNames.set(task.id, task.name);
      if (task.execution !== "human") continue;
      humanTaskIds.add(task.id);
      const nextAction = task.name
        ? t("actionRequired.performTask", { task: sanitizeDashboardCell(task.name) })
        : t("actionRequired.performManualWork");
      rows.push({
        kind: "human",
        id: task.id,
        link: formatTaskLink(task.id, paths, catalogDocMap, task.local_id),
        content: taskContent(
          task.id,
          task.name,
          nextAction,
          catalogDocMap,
          scheduleNodes.get(task.id),
          task.local_id,
        ),
        nextAction,
      });
    }

    const invalidTaskIds: string[] = [];
    for (const [taskId, taskState] of readRecord(statePath, readTaskStates, unreadable) ?? []) {
      if (typeof taskState?.state !== "string") {
        invalidTaskIds.push(taskId);
        continue;
      }
      if (taskState.state !== "doing" && taskState.state !== "blocked") continue;
      if (humanTaskIds.has(taskId)) continue;
      const nextAction =
        taskState.state === "blocked"
          ? t("actionRequired.resolveBlocker", {
              reason: sanitizeDashboardCell(String(taskState.last_msg ?? "-")),
            })
          : t("actionRequired.continueWork");
      rows.push({
        kind: taskState.state === "blocked" ? "blocked" : "human",
        id: taskId,
        link: formatTaskLink(taskId, paths, catalogDocMap, scheduleNodes.get(taskId)?.local_id),
        content: taskContent(
          taskId,
          taskNames.get(taskId),
          nextAction,
          catalogDocMap,
          scheduleNodes.get(taskId),
        ),
        nextAction,
      });
    }
    if (invalidTaskIds.length > 0) {
      const error = new Error(`tasks without a state: ${invalidTaskIds.join(", ")}`);
      unreadable.push({ path: statePath, error });
    }
  }

  return rows;
}
