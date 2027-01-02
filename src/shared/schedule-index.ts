import { existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { type DctSection } from "./catalog-render.js";
import { listFilesRecursive, readYaml } from "./fs.js";
import { isSchYamlFilename, toScheduleFilePath } from "./schedule-paths.js";
import { specdojoRootDir } from "./specdojo-config.js";
import { normalizeDateOnly } from "./time.js";
import type { AgentAssignment } from "./agent-types.js";

export type ScheduleNode = {
  id: string;
  local_id?: string;
  target_local_ids?: string[];
  phase_suffix?: string;
  phase_set?: string;
  phase_id?: string;
  cycle?: number;
  iteration?: number;
  artifact_name?: string;
  name?: string;
  owner?: string;
  depends_on: string[];
  duration_days: number;
  kind: "task" | "milestone" | "gate";
  schedule_file: string;
  tags?: string[];
  description?: string;
  agent?: AgentAssignment;
};

export type ScheduleCalendar = {
  timezone: string;
  workdays: Set<number>;
  holidays: Set<string>;
  work_hours_per_day: number;
};

export type ScheduleIndex = {
  nodes: Map<string, ScheduleNode>;
  files: string[];
  start_date: string | null;
  calendar: ScheduleCalendar;
  section_labels: Record<string, string>;
  file_start_dates: Map<string, string>;
};

export function defaultScheduleCalendar(): ScheduleCalendar {
  return {
    timezone: "UTC",
    workdays: new Set([1, 2, 3, 4, 5]),
    holidays: new Set<string>(),
    work_hours_per_day: 24,
  };
}

function parseWorkdayToken(value: string): number | null {
  const key = value.trim().slice(0, 3).toLowerCase();
  const map: Record<string, number> = {
    sun: 0,
    mon: 1,
    tue: 2,
    wed: 3,
    thu: 4,
    fri: 5,
    sat: 6,
  };
  return key in map ? map[key] : null;
}

function cloneScheduleCalendar(calendar: ScheduleCalendar): ScheduleCalendar {
  return {
    timezone: calendar.timezone,
    workdays: new Set(calendar.workdays),
    holidays: new Set(calendar.holidays),
    work_hours_per_day: calendar.work_hours_per_day,
  };
}

export function applyScheduleCalendar(
  base: ScheduleCalendar,
  calendar: unknown,
): ScheduleCalendar | null {
  if (!calendar || typeof calendar !== "object") return null;

  const cal = calendar as Record<string, unknown>;
  const parsed = cloneScheduleCalendar(base);
  if (typeof cal.timezone === "string" && cal.timezone.trim()) {
    parsed.timezone = cal.timezone.trim();
  }
  if (Array.isArray(cal.workdays) && cal.workdays.length) {
    const workdays = new Set<number>();
    for (const token of cal.workdays) {
      if (typeof token !== "string") continue;
      const day = parseWorkdayToken(token);
      if (day !== null) workdays.add(day);
    }
    if (workdays.size) parsed.workdays = workdays;
  }

  if (Array.isArray(cal.holidays) && cal.holidays.length) {
    for (const holiday of cal.holidays
      .map((value: unknown) => normalizeDateOnly(value))
      .filter(Boolean) as string[]) {
      parsed.holidays.add(holiday);
    }
  }

  if (
    typeof cal.work_hours_per_day === "number" &&
    Number.isFinite(cal.work_hours_per_day) &&
    cal.work_hours_per_day > 0 &&
    cal.work_hours_per_day <= 24
  ) {
    parsed.work_hours_per_day = cal.work_hours_per_day;
  }

  return parsed;
}

function mergeScheduleCalendar(base: ScheduleCalendar, extra: ScheduleCalendar): ScheduleCalendar {
  const merged = cloneScheduleCalendar(base);
  merged.timezone = extra.timezone;
  merged.workdays = new Set(extra.workdays);
  merged.work_hours_per_day = extra.work_hours_per_day;
  for (const holiday of extra.holidays) merged.holidays.add(holiday);
  return merged;
}

function extractScheduleStartDate(doc: unknown): string | null {
  if (!doc || typeof doc !== "object") return null;
  const d = doc as Record<string, unknown>;
  const settings = d["settings"];
  const settingsDate =
    settings && typeof settings === "object"
      ? ((settings as Record<string, unknown>)["start_date"] ??
        (settings as Record<string, unknown>)["default_start_date"])
      : undefined;
  return normalizeDateOnly(settingsDate ?? d["start_date"]);
}

function minDateOnly(a: string | null, b: string | null): string | null {
  if (!a) return b;
  if (!b) return a;
  return a <= b ? a : b;
}

function nonEmptyString(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function scheduleSectionLabelForDoc(doc: unknown, fallback: string): string {
  const d = doc && typeof doc === "object" ? (doc as Record<string, unknown>) : null;
  const docKind = nonEmptyString(d?.["kind"]);
  if (docKind === "milestones") return "milestones";

  const track = nonEmptyString(d?.["track"]);
  return track ?? fallback;
}

function collectCatalogNames(sections: DctSection[], out: Map<string, string>): void {
  for (const section of sections) {
    if (section.groups) collectCatalogNames(section.groups, out);
    if (!section.deliverables) continue;
    for (const item of section.deliverables) {
      if (item.local_id && item.name) out.set(item.local_id, item.name);
    }
  }
}

function buildArtifactNameMap(projectPath: string, baseDir: string): Map<string, string> {
  const map = new Map<string, string>();
  const all = listFilesRecursive(projectPath);
  for (const f of all) {
    let doc: unknown;
    try {
      doc = readYaml(f);
    } catch {
      continue;
    }
    if (!doc || typeof doc !== "object") continue;
    const d = doc as Record<string, unknown>;
    if (nonEmptyString(d["kind"]) !== "strategy") continue;

    const scope = d["scope"];
    if (!scope || typeof scope !== "object") continue;
    const catalogs = (scope as Record<string, unknown>)["catalogs"];
    if (!Array.isArray(catalogs)) continue;

    for (const ref of catalogs) {
      if (!ref || typeof ref !== "object") continue;
      const path = (ref as Record<string, unknown>)["path"];
      if (typeof path !== "string") continue;
      const catalogPath = resolve(baseDir, path.replace(/^\//, ""));
      let catDoc: unknown;
      try {
        catDoc = readYaml(catalogPath);
      } catch {
        continue;
      }
      if (!catDoc || typeof catDoc !== "object") continue;
      const groups = (catDoc as Record<string, unknown>)["groups"];
      if (Array.isArray(groups)) collectCatalogNames(groups as DctSection[], map);
    }
  }
  return map;
}

/**
 * `onUnreadable` receives each schedule file that cannot be read or interpreted, and the rest is
 * still indexed. Without it, unreadable files are skipped and an unknown kind throws.
 */
export function buildScheduleIndex(
  projectPath: string,
  onUnreadable?: (path: string, error: unknown) => void,
): ScheduleIndex {
  const all = listFilesRecursive(projectPath);
  const candidateFiles = all.filter(
    (path) => dirname(path) === projectPath && isSchYamlFilename(path),
  );
  const files: string[] = [];
  const defaultsPath = join(projectPath, "sch-defaults.yaml");

  const nodes = new Map<string, ScheduleNode>();
  const sectionLabels: Record<string, string> = {};
  const fileStartDates = new Map<string, string>();
  let startDate: string | null = null;
  // sch-defaults.yaml の default_start_date は、track/milestones が明示の
  // start_date を持たない場合にのみ使うフォールバック。明示値とは min で競わせない。
  let defaultsStartDate: string | null = null;
  let calendar = defaultScheduleCalendar();
  let hasCalendar = false;

  // Build local_id → artifact_name map from catalogs referenced in strategy files
  let artifactNameMap: Map<string, string>;
  try {
    artifactNameMap = buildArtifactNameMap(projectPath, specdojoRootDir());
  } catch {
    artifactNameMap = new Map();
  }

  if (existsSync(defaultsPath)) {
    try {
      const defaultsDoc = readYaml(defaultsPath);
      if (defaultsDoc && typeof defaultsDoc === "object") {
        const dd = defaultsDoc as Record<string, unknown>;
        defaultsStartDate = extractScheduleStartDate(dd);
        const defaultCalendar = applyScheduleCalendar(defaultScheduleCalendar(), dd["calendar"]);
        if (defaultCalendar) {
          calendar = defaultCalendar;
          hasCalendar = true;
        }
      }
    } catch {
      // Ignore malformed defaults here; schema/editor validation should catch it.
    }
  }

  for (const f of candidateFiles) {
    let doc: unknown;
    try {
      doc = readYaml(f);
    } catch (error) {
      onUnreadable?.(f, error);
      continue;
    }
    if (!doc || typeof doc !== "object") {
      onUnreadable?.(f, new Error("the schedule must be a mapping"));
      continue;
    }
    const d = doc as Record<string, unknown>;

    const docKind = nonEmptyString(d["kind"]);
    if (docKind === "defaults" || docKind === "strategy") {
      continue;
    }
    if (docKind !== "milestones" && docKind !== "track") {
      const error = new Error(`${f}: kind must be 'milestones' or 'track'`);
      if (!onUnreadable) throw error;
      onUnreadable(f, error);
      continue;
    }

    files.push(f);
    const scheduleFile = toScheduleFilePath(projectPath, f);
    sectionLabels[scheduleFile] = scheduleSectionLabelForDoc(d, scheduleFile);

    const docStartDate = extractScheduleStartDate(d);
    if (docStartDate) fileStartDates.set(f, docStartDate);
    startDate = minDateOnly(startDate, docStartDate);

    const docCalendar = applyScheduleCalendar(calendar, d["calendar"]);
    if (docCalendar && d["calendar"] && typeof d["calendar"] === "object") {
      if (!hasCalendar) {
        calendar = cloneScheduleCalendar(docCalendar);
        hasCalendar = true;
      } else {
        calendar = mergeScheduleCalendar(calendar, docCalendar);
      }
    }

    const docTrackName = nonEmptyString(d["track"]);

    const tasks = Array.isArray(d["tasks"]) ? d["tasks"] : [];
    const milestones = Array.isArray(d["milestones"]) ? d["milestones"] : [];

    for (const t of tasks) {
      if (!t || typeof t !== "object") continue;
      const tv = t as Record<string, unknown>;
      const taskLocalId = typeof tv["local_id"] === "string" ? tv["local_id"] : undefined;
      const taskTargetLocalIds = Array.isArray(tv["target_local_ids"])
        ? tv["target_local_ids"].filter(
            (value): value is string => typeof value === "string" && value.length > 0,
          )
        : undefined;
      const taskPhaseSuffix =
        typeof tv["phase_suffix"] === "string" ? tv["phase_suffix"] : undefined;
      const taskPhaseSet = typeof tv["phase_set"] === "string" ? tv["phase_set"] : undefined;
      const taskPhaseId = typeof tv["phase_id"] === "string" ? tv["phase_id"] : undefined;
      const taskCycle = typeof tv["cycle"] === "number" ? tv["cycle"] : undefined;
      const taskIteration = typeof tv["iteration"] === "number" ? tv["iteration"] : undefined;
      let id = String(tv["id"] ?? "").trim();
      if (!id && taskLocalId && taskPhaseSuffix && docTrackName) {
        const cycleSuffix =
          taskCycle !== undefined ? `-C${String(taskCycle).padStart(2, "0")}` : "";
        const iterationSuffix =
          taskIteration !== undefined ? `-I${String(taskIteration).padStart(2, "0")}` : "";
        id = `T-${docTrackName.toUpperCase()}-${taskLocalId}-${taskPhaseSuffix}${cycleSuffix}${iterationSuffix}`;
      }
      if (!id) continue;
      const taskTags = Array.isArray(tv["tags"]) ? tv["tags"].map(String) : undefined;
      // 通常タスクはカタログの local_id から artifact_name を解決する。
      // cross-deliverable-pass タスク（target_local_ids のみで単一の local_id を
      // 持たない）は、strategy が明示した artifact_name をそのまま使う。
      const taskArtifactName = taskLocalId
        ? artifactNameMap.get(taskLocalId)
        : typeof tv["artifact_name"] === "string"
          ? tv["artifact_name"]
          : undefined;
      const taskDescription = typeof tv["description"] === "string" ? tv["description"] : undefined;
      const rawAgent = tv["agent"];
      const taskAgent =
        rawAgent && typeof rawAgent === "object" && !Array.isArray(rawAgent)
          ? (rawAgent as { executor?: unknown; reporter?: unknown })
          : undefined;
      const agent =
        typeof taskAgent?.executor === "string"
          ? {
              executor: taskAgent.executor,
              ...(typeof taskAgent.reporter === "string" ? { reporter: taskAgent.reporter } : {}),
            }
          : undefined;
      if (nodes.has(id)) throw new Error(`${f}: Duplicate task ID '${id}'.`);
      const retired = Array.isArray(d["retired_task_ids"]) ? d["retired_task_ids"] : [];
      if (retired.includes(id)) throw new Error(`${f}: Duplicate task ID '${id}' is retired.`);
      nodes.set(id, {
        id,
        ...(taskLocalId ? { local_id: taskLocalId } : {}),
        ...(taskTargetLocalIds && taskTargetLocalIds.length > 0
          ? { target_local_ids: taskTargetLocalIds }
          : {}),
        ...(taskPhaseSuffix ? { phase_suffix: taskPhaseSuffix } : {}),
        ...(taskPhaseSet ? { phase_set: taskPhaseSet } : {}),
        ...(taskPhaseId ? { phase_id: taskPhaseId } : {}),
        ...(taskCycle !== undefined ? { cycle: taskCycle } : {}),
        ...(taskIteration !== undefined ? { iteration: taskIteration } : {}),
        ...(taskArtifactName ? { artifact_name: taskArtifactName } : {}),
        name: typeof tv["name"] === "string" ? tv["name"] : undefined,
        owner: typeof tv["owner"] === "string" ? tv["owner"] : undefined,
        depends_on: Array.isArray(tv["depends_on"]) ? tv["depends_on"].map(String) : [],
        duration_days: typeof tv["duration_days"] === "number" ? tv["duration_days"] : 0,
        kind: "task",
        schedule_file: f,
        ...(taskTags ? { tags: taskTags } : {}),
        ...(taskDescription ? { description: taskDescription } : {}),
        ...(agent ? { agent } : {}),
      });
    }

    for (const m of milestones) {
      if (!m || typeof m !== "object") continue;
      const mv = m as Record<string, unknown>;
      const id = String(mv["id"] ?? "").trim();
      if (!id) continue;
      nodes.set(id, {
        id,
        name: typeof mv["name"] === "string" ? mv["name"] : undefined,
        artifact_name: typeof mv["artifact_name"] === "string" ? mv["artifact_name"] : undefined,
        owner: typeof mv["owner"] === "string" ? mv["owner"] : undefined,
        depends_on: Array.isArray(mv["depends_on"]) ? mv["depends_on"].map(String) : [],
        duration_days: 0,
        kind: id.startsWith("G-") ? "gate" : "milestone",
        schedule_file: f,
      });
    }
  }

  return {
    nodes,
    files,
    start_date: startDate ?? defaultsStartDate,
    calendar,
    section_labels: sectionLabels,
    file_start_dates: fileStartDates,
  };
}
