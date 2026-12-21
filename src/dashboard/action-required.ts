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
import { sanitizeDashboardCell } from "./shared.js";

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

export function buildCatalogDocMap(catalogPath?: string | null): Map<string, string> {
  const map = new Map<string, string>();
  if (!catalogPath || !existsSync(catalogPath)) return map;
  try {
    const files = readdirSync(catalogPath).filter(isDctCatalogFileName).sort();
    for (const f of files) {
      const filePath = join(catalogPath, f);
      try {
        const doc = load(readFileSync(filePath, "utf8")) as DctDoc;
        if (!doc || !Array.isArray(doc.groups)) continue;
        const deliverables: ResolvedDeliverable[] = [];
        collectResolvedDeliverables(doc.groups, resolveBasePath("", doc.base_path), deliverables);
        for (const { item, resolvedPath } of deliverables) {
          if (item.path) {
            map.set(item.local_id, resolvedPath);
          }
        }
      } catch {
        // ignore malformed catalog
      }
    }
  } catch {
    // ignore directory read error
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
      // ignore run record lookup error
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

function readRegisterEvents(view: RegisterItemView, registerPath: string): RegisterEventV1[] {
  const path = registerEventFilePath(registerPath, view.id);
  if (!existsSync(path)) return [];
  return readRegisterEventsFromContent(readFileSync(path, "utf8"), path);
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

function readScheduleNodes(schedulePath: string): Map<string, ScheduleNode> {
  try {
    return buildScheduleIndex(schedulePath).nodes;
  } catch {
    return new Map();
  }
}

export function aggregateActionRequired(
  paths: DashboardPaths,
  views: RegisterItemView[],
  catalogDocMap: Map<string, string>,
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
    const waitReason = latestRegisterWaitReason(readRegisterEvents(view, registerPath));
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
  if (paths.schedulePath && existsSync(paths.executionGeneratedPath)) {
    const readyPath = join(paths.executionGeneratedPath, "ready.json");
    const statePath = join(paths.executionGeneratedPath, "state.json");
    const humanTaskIds = new Set<string>();
    const taskNames = new Map<string, string>();
    const scheduleNodes = readScheduleNodes(paths.schedulePath);

    if (existsSync(readyPath)) {
      try {
        const ready = readReadySnapshot(readyPath);
        for (const task of ready.tasks) {
          if (task.name) taskNames.set(task.id, task.name);
          if (task.execution === "human") {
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
        }
      } catch {
        // ignore ready.json read error
      }
    }

    if (existsSync(statePath)) {
      try {
        const state = readJson(statePath) as StateSnapshot;
        for (const [taskId, taskState] of Object.entries(state.tasks)) {
          if (
            (taskState.state === "doing" || taskState.state === "blocked") &&
            !humanTaskIds.has(taskId)
          ) {
            const nextAction =
              taskState.state === "blocked"
                ? t("actionRequired.resolveBlocker", {
                    reason: sanitizeDashboardCell(taskState.last_msg ?? "-"),
                  })
                : t("actionRequired.continueWork");
            rows.push({
              kind: taskState.state === "blocked" ? "blocked" : "human",
              id: taskId,
              link: formatTaskLink(
                taskId,
                paths,
                catalogDocMap,
                scheduleNodes.get(taskId)?.local_id,
              ),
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
        }
      } catch {
        // ignore state.json read error
      }
    }
  }

  return rows;
}
