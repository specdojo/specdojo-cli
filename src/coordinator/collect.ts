// 統括の collect（PJR-QYGZ）。統括の project の `coordinator.manages` が挙げる project の項目を、
// 同じリポジトリのものも別のリポジトリのものも Git の refs から同じ形で読み、1 つの一覧にする。
// 依存の止まりは `dependencyBlockReason`、受信箱は `registerInboxOrigins` で判定し、判定を二重に
// 持たない。設計は specdojo:coordinator-orchestrator-guide の「全 project の open な項目をまとめて読む」。
import {
  getProjectRegisterPath,
  loadConfig,
  requireExternalProjectRoot,
  resolveExternalProjectRoot,
  type SpecDojoConfig,
  type SpecDojoProjectConfig,
} from "../shared/specdojo-config.js";
import {
  dependencyBlockReason,
  integrationBranchItemsLoader,
  type RegisterProjectItemsLoader,
} from "../register/dependency.js";
import { parseRegisterItemRef } from "../register/derivation.js";
import type { RegisterEventV1 } from "../register/events.js";
import { COORDINATOR_REGISTER_ACTOR } from "../shared/specdojo-members.js";
import { realRepositoryRoot, repositoryName } from "../register/external-project.js";
import { registerInboxOrigins, registerOriginLabelFromConfig } from "../register/inbox.js";
import { isPlaceholderCell, VALID_STATUSES, type PjrItem } from "../register/item.js";
import {
  existingRegisterRefs,
  readRegisterSnapshotFromRefs,
  type RegisterSnapshot,
} from "../register/ref-snapshot.js";

export const DEFAULT_COLLECT_STATUSES = ["open", "in-progress", "waiting", "review"] as const;

/** `coordinator.manages` の 1 つの値を解決したもの。 */
export type ManagedProject = {
  /** manages に書いた値。表示の ID の `<label>:` にも使う。 */
  label: string;
  kind: "local" | "external";
  projectId: string;
  /** リポジトリの名前（主の作業ツリーのディレクトリ名）。 */
  repository: string;
  /** 同じリポジトリかを比べる鍵（主の作業ツリーの実パス）。 */
  repositoryKey: string;
  /** refs を読むリポジトリの場所。 */
  repoRoot: string;
};

/**
 * 統括の project の `coordinator.manages` を `(project_id, repository)` へ解決する。解決できない値と、
 * 2 つの値が同じ鍵に解決される設定は、何も読まずに理由をまとめて拒否する。
 */
export function resolveManagedProjects(
  rootDir: string,
  config: SpecDojoConfig,
  coordinatorProjectId: string,
): ManagedProject[] {
  const coordinator = config.projects[coordinatorProjectId];
  if (!coordinator) {
    throw new Error(`Unknown coordinator project: ${coordinatorProjectId} is not in projects`);
  }
  const manages = coordinator.coordinator?.manages;
  if (!manages?.length) {
    throw new Error(
      `projects.${coordinatorProjectId}.coordinator.manages is not set; ` +
        `declare the projects the coordinator manages`,
    );
  }
  const localKey = realRepositoryRoot(rootDir);
  const localName = repositoryName(rootDir);
  const errors: string[] = [];
  const managed: ManagedProject[] = [];
  for (const value of manages) {
    const at = `projects.${coordinatorProjectId}.coordinator.manages`;
    if (value === coordinatorProjectId) {
      errors.push(`${at} must not list the coordinator project itself ("${value}")`);
    } else if (config.projects[value]) {
      managed.push({
        label: value,
        kind: "local",
        projectId: value,
        repository: localName,
        repositoryKey: localKey,
        repoRoot: rootDir,
      });
    } else if (config.external_projects?.[value]) {
      const external = config.external_projects[value];
      const repoRoot = resolveExternalProjectRoot(rootDir, external);
      managed.push({
        label: value,
        kind: "external",
        projectId: external.project_id,
        repository: repositoryName(repoRoot),
        repositoryKey: realRepositoryRoot(repoRoot),
        repoRoot,
      });
    } else {
      errors.push(
        `${at} "${value}" is neither a project id in projects nor an alias in external_projects`,
      );
    }
  }
  const seen = new Map<string, ManagedProject>();
  for (const project of managed) {
    const key = `${project.projectId}\n${project.repositoryKey}`;
    const first = seen.get(key);
    if (first) {
      errors.push(
        `projects.${coordinatorProjectId}.coordinator.manages: "${first.label}" and ` +
          `"${project.label}" both resolve to project ${project.projectId} in repository ` +
          `${project.repository} (${project.repositoryKey})`,
      );
    } else {
      seen.set(key, project);
    }
  }
  if (errors.length > 0) {
    throw new Error(
      `Invalid coordinator declaration:\n${errors.map((message) => `  - ${message}`).join("\n")}`,
    );
  }
  return managed;
}

export type CoordinatorItemRow = {
  ref: string;
  project_id: string;
  repository: string;
  id: string;
  title: string;
  type: string;
  status: string;
  priority: string;
  difficulty: string | null;
  due_on: string | null;
  start_on: string | null;
  depends_on: { refs: string[]; blocked: boolean; reason: string | null };
  epic: string[];
  autopilot: { value: "approved" | null; by: string | null; approval_ref: string | null };
  inbox: { listed: boolean; origins: string[] };
  last_event: { ts: string; action: string; actor: string } | null;
};

export type CoordinatorUnreadableRow = {
  ref: string;
  project_id: string;
  repository: string;
  status: "unreadable";
  reason: string;
};

export type CoordinatorRow = CoordinatorItemRow | CoordinatorUnreadableRow;

export type CoordinatorProjectSummary = {
  label: string;
  project_id: string;
  repository: string;
  status: "read" | "unreadable";
  refs: { ref: string; commit: string }[];
  reason?: string;
};

export type CoordinatorCollectResult = {
  coordinator: string;
  collected_at: string;
  statuses: string[];
  projects: CoordinatorProjectSummary[];
  rows: CoordinatorRow[];
};

export function isUnreadableRow(row: CoordinatorRow): row is CoordinatorUnreadableRow {
  return row.status === "unreadable";
}

export function parseCollectStatuses(value: string | undefined): string[] {
  if (value === undefined) return [...DEFAULT_COLLECT_STATUSES];
  const statuses = [
    ...new Set(
      value
        .split(",")
        .map((status) => status.trim())
        .filter(Boolean),
    ),
  ];
  if (statuses.length === 0) throw new Error("--status must list at least one status");
  const invalid = statuses.filter(
    (status) => !(VALID_STATUSES as readonly string[]).includes(status),
  );
  if (invalid.length > 0) {
    throw new Error(
      `Invalid --status: ${invalid.join(", ")}. Must be among: ${VALID_STATUSES.join(", ")}`,
    );
  }
  return statuses;
}

type ReadProject = {
  repoRoot: string;
  repoConfig: SpecDojoConfig;
  snapshot: RegisterSnapshot;
};

/** 管理する project の register を載せた refs と、読むのに要る設定。 */
export type ManagedProjectRefs = {
  repoRoot: string;
  repoConfig: SpecDojoConfig;
  registerPath: string;
  refs: string[];
};

/**
 * 管理する project の register の refs を選ぶ（読むのは呼び出し側）。`register changes` も
 * 同じ選び方で、ref の commit だけを先に比べる。
 */
export function resolveManagedProjectRefs(
  rootDir: string,
  config: SpecDojoConfig,
  managed: ManagedProject,
): ManagedProjectRefs | { unreadable: string } {
  try {
    let repoRoot = rootDir;
    let repoConfig: SpecDojoConfig = config;
    if (managed.kind === "external") {
      const external = config.external_projects![managed.label];
      repoRoot = requireExternalProjectRoot(rootDir, managed.label, external);
      const loaded = loadConfig(repoRoot);
      if (!loaded.config) return { unreadable: `${loaded.configPath} does not exist` };
      repoConfig = loaded.config;
    }
    const project: SpecDojoProjectConfig | undefined = repoConfig.projects[managed.projectId];
    if (!project) {
      return { unreadable: `project ${managed.projectId} is not configured in ${repoRoot}` };
    }
    const registerPath = getProjectRegisterPath(project);
    if (!registerPath) {
      return { unreadable: `project_register_path is not set for ${managed.projectId}` };
    }
    const found = existingRegisterRefs(repoRoot, managed.projectId, project);
    if ("unreadable" in found) return found;
    return { repoRoot, repoConfig, registerPath, refs: found.refs };
  } catch (error) {
    return { unreadable: error instanceof Error ? error.message : String(error) };
  }
}

function readManagedProject(
  rootDir: string,
  config: SpecDojoConfig,
  managed: ManagedProject,
): ReadProject | { unreadable: string } {
  const resolved = resolveManagedProjectRefs(rootDir, config, managed);
  if ("unreadable" in resolved) return resolved;
  try {
    return {
      repoRoot: resolved.repoRoot,
      repoConfig: resolved.repoConfig,
      snapshot: readRegisterSnapshotFromRefs(
        resolved.repoRoot,
        resolved.refs,
        resolved.registerPath,
      ),
    };
  } catch (error) {
    return { unreadable: error instanceof Error ? error.message : String(error) };
  }
}

function memoizedLoader(loader: RegisterProjectItemsLoader): RegisterProjectItemsLoader {
  const cache = new Map<string, Map<string, PjrItem> | Error>();
  return (projectId) => {
    let entry = cache.get(projectId);
    if (!entry) {
      try {
        entry = loader(projectId);
      } catch (error) {
        entry = error instanceof Error ? error : new Error(String(error));
      }
      cache.set(projectId, entry);
    }
    if (entry instanceof Error) throw entry;
    return entry;
  };
}

function cellValue(value: string | undefined): string | null {
  return value === undefined || isPlaceholderCell(value) ? null : value;
}

/** autopilot を今の approved にした event（最後に autopilot を変えた event が approved のとき）。 */
function autopilotEvent(events: readonly RegisterEventV1[]): RegisterEventV1 | null {
  for (let index = events.length - 1; index >= 0; index -= 1) {
    const change = events[index].changes.find((entry) => entry.field === "autopilot");
    if (change) return change.to === "approved" ? events[index] : null;
  }
  return null;
}

/** 統括が autopilot を approved にした event か（1 日の上限で数える対象）。 */
export function isCoordinatorGrantEvent(event: RegisterEventV1): boolean {
  return (
    event.actor === COORDINATOR_REGISTER_ACTOR &&
    event.changes.some((change) => change.field === "autopilot" && change.to === "approved")
  );
}

function epicRefs(
  item: PjrItem,
  projectId: string,
  local: ReadonlyMap<string, PjrItem>,
  loadOther: RegisterProjectItemsLoader,
): string[] {
  return (item.derivedFrom ?? []).filter((ref) => {
    const parsed = parseRegisterItemRef(ref, projectId);
    if (!parsed) return false;
    let parent: PjrItem | undefined;
    if (parsed.projectId === projectId) {
      parent = local.get(parsed.itemId);
    } else {
      try {
        parent = loadOther(parsed.projectId).get(parsed.itemId);
      } catch {
        parent = undefined;
      }
    }
    return parent?.type === "epic";
  });
}

function itemRows(
  managed: ManagedProject,
  read: ReadProject,
  statuses: ReadonlySet<string>,
): CoordinatorItemRow[] {
  const local = new Map(read.snapshot.items.map((entry) => [entry.id, entry.item]));
  const loadOther = memoizedLoader(
    integrationBranchItemsLoader(read.repoRoot, () => read.repoConfig),
  );
  const originLabel = registerOriginLabelFromConfig(read.repoRoot, read.repoConfig);
  return read.snapshot.items
    .filter((entry) => statuses.has(entry.item.status))
    .map(({ id, item, events }) => {
      const granted = item.autopilot ? autopilotEvent(events) : null;
      const blockReason = dependencyBlockReason(managed.projectId, item, local, loadOther);
      const origins = registerInboxOrigins(item, events, managed.projectId, originLabel);
      const last = events.at(-1);
      return {
        ref: `${managed.label}:${id}`,
        project_id: managed.projectId,
        repository: managed.repository,
        id,
        title: item.title,
        type: item.type,
        status: item.status,
        priority: item.priority,
        difficulty: item.difficulty ?? null,
        due_on: cellValue(item.due),
        start_on: cellValue(item.startOn),
        depends_on: {
          refs: item.dependsOn ?? [],
          blocked: blockReason !== undefined,
          reason: blockReason ?? null,
        },
        epic: epicRefs(item, managed.projectId, local, loadOther),
        autopilot: {
          value: item.autopilot ?? null,
          by: granted?.actor ?? null,
          approval_ref: granted?.approval_ref ?? null,
        },
        inbox: { listed: origins !== undefined, origins: origins ?? [] },
        last_event: last ? { ts: last.ts, action: last.action, actor: last.actor } : null,
      };
    });
}

/**
 * `coordinator.manages` の各 project を refs から読み、状態で絞った行を返す。読めない project は
 * `unreadable` の行と理由を出し、他の project は読み続ける。宣言の誤りは何も読まずに投げる。
 */
export function collectCoordinatorItems(opts: {
  rootDir: string;
  config: SpecDojoConfig;
  coordinatorProjectId: string;
  statuses?: readonly string[];
  now?: Date;
}): CoordinatorCollectResult {
  const statuses = [...(opts.statuses ?? DEFAULT_COLLECT_STATUSES)];
  const managed = resolveManagedProjects(opts.rootDir, opts.config, opts.coordinatorProjectId);
  const statusSet = new Set(statuses);
  const projects: CoordinatorProjectSummary[] = [];
  const rows: CoordinatorRow[] = [];
  for (const project of managed) {
    const summary = {
      label: project.label,
      project_id: project.projectId,
      repository: project.repository,
    };
    const read = readManagedProject(opts.rootDir, opts.config, project);
    if ("unreadable" in read) {
      projects.push({ ...summary, status: "unreadable", refs: [], reason: read.unreadable });
      rows.push({
        ref: `${project.label}:`,
        project_id: project.projectId,
        repository: project.repository,
        status: "unreadable",
        reason: read.unreadable,
      });
      continue;
    }
    projects.push({ ...summary, status: "read", refs: read.snapshot.commits });
    rows.push(...itemRows(project, read, statusSet));
  }
  return {
    coordinator: opts.coordinatorProjectId,
    collected_at: (opts.now ?? new Date()).toISOString().replace(/\.\d{3}Z$/, "Z"),
    statuses,
    projects,
    rows,
  };
}

export type CoordinatorGrantCount =
  { ok: true; count: number } | { ok: false; reason: string; count: number };

/**
 * 管理する全 project の event のうち、`[from, until)`（UTC の `YYYY-MM-DDTHH:MM:SSZ`）に統括が
 * autopilot を approved にした数を数える。読めない project があれば数え切れないため `ok: false`。
 */
export function countCoordinatorGrants(opts: {
  rootDir: string;
  config: SpecDojoConfig;
  coordinatorProjectId: string;
  from: string;
  until: string;
}): CoordinatorGrantCount {
  const managed = resolveManagedProjects(opts.rootDir, opts.config, opts.coordinatorProjectId);
  let count = 0;
  const unreadable: string[] = [];
  for (const project of managed) {
    const read = readManagedProject(opts.rootDir, opts.config, project);
    if ("unreadable" in read) {
      unreadable.push(`${project.label} (${read.unreadable})`);
      continue;
    }
    for (const entry of read.snapshot.items) {
      count += entry.events.filter(
        (event) => event.ts >= opts.from && event.ts < opts.until && isCoordinatorGrantEvent(event),
      ).length;
    }
  }
  return unreadable.length > 0
    ? {
        ok: false,
        count,
        reason: `cannot count today's grants: unreadable ${unreadable.join(", ")}`,
      }
    : { ok: true, count };
}

function tableCell(value: string): string {
  return value.replace(/\s+/g, " ").trim() || "-";
}

/** 表の形。1 行 1 項目で、読めない project は `unreadable` と理由を出す。 */
export function formatCoordinatorTable(result: CoordinatorCollectResult): string {
  const header = [
    "ref",
    "repository",
    "type",
    "status",
    "priority",
    "due_on",
    "depends_on",
    "epic",
    "autopilot",
    "inbox",
    "last_event",
    "title",
  ];
  const lines = result.rows.map((row) => {
    if (isUnreadableRow(row)) {
      return [
        row.ref,
        row.repository,
        "-",
        "unreadable",
        "-",
        "-",
        "-",
        "-",
        "-",
        "-",
        "-",
        row.reason,
      ];
    }
    const depends = row.depends_on.refs.length
      ? `${row.depends_on.refs.join(",")}${row.depends_on.blocked ? " (blocked)" : ""}`
      : "-";
    return [
      row.ref,
      row.repository,
      row.type,
      row.status,
      row.priority,
      row.due_on ?? "-",
      depends,
      row.epic.join(",") || "-",
      row.autopilot.value
        ? `${row.autopilot.value}${row.autopilot.by ? ` (${row.autopilot.by})` : ""}`
        : "-",
      row.inbox.listed ? "yes" : "-",
      row.last_event ? `${row.last_event.ts} ${row.last_event.action}` : "-",
      row.title,
    ].map(tableCell);
  });
  const widths = header.map((name, column) =>
    Math.max(name.length, ...lines.map((line) => line[column].length)),
  );
  const render = (cells: string[]): string =>
    cells
      .map((cell, column) => (column === cells.length - 1 ? cell : cell.padEnd(widths[column])))
      .join("  ")
      .trimEnd();
  return [render(header), ...lines.map(render)].join("\n") + "\n";
}
