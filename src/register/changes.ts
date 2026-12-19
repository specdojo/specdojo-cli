// register の変化を数える監視の部品（PJR-R9MT）。Git の ref から、カーソルより後の変化（新しい項目・
// 状態の遷移・受信箱の項目）を数える。作業ツリーは読まず、`git fetch` もしない。ref の commit が
// カーソルと同じ project は event を読まず、動いた project もカーソルの commit から変わった項目だけを読む
// （差分で読めないときは全部）。統括の project（`coordinator.manages` を持つ）では、管理する全 project を `coordinator collect` と同じ鍵（`(project_id, repository)`）とラベルで読む。
// `register changes` と `orchestrator attach` の監視が同じ部品を使う。設計は
// specdojo:coordinator-orchestrator-guide の「register の変化の通知」。
import {
  resolveManagedProjectRefs,
  resolveManagedProjects,
  type ManagedProject,
} from "../coordinator/collect.js";
import { gitOutput } from "../shared/git.js";
import type { SpecDojoConfig } from "../shared/specdojo-config.js";
import type { RegisterChangesCursor, RegisterChangesCursorProject } from "./changes-cursor.js";
import type { RegisterEventV1 } from "./events.js";
import { realRepositoryRoot, repositoryName } from "./external-project.js";
import { registerInboxOrigins, registerOriginLabelFromConfig } from "./inbox.js";
import { diffRegisterSnapshotRefs, readRegisterSnapshotFromRefs } from "./ref-snapshot.js";

/** 状態の遷移として数える event の action。 */
export const REGISTER_TRANSITION_ACTIONS: ReadonlySet<string> = new Set([
  "start",
  "wait",
  "review",
  "close",
  "reject",
  "defer",
  "reopen",
]);

export type RegisterChangeKind = "new" | "transition" | "inbox";

export type RegisterChangeCounts = {
  total: number;
  new: number;
  transition: number;
  inbox: number;
};

export type RegisterChange = {
  /** `<label>:PJR-XXXX`（`coordinator collect` の `ref` と同じ）。 */
  ref: string;
  project_id: string;
  repository: string;
  id: string;
  kind: RegisterChangeKind;
  title: string;
  /** 読んだときの項目の状態。 */
  status: string;
  /** 数えた event。受信箱の変化は null。 */
  event: {
    id: string;
    ts: string;
    action: string;
    actor: string;
    from_status: string | null;
    to_status: string;
  } | null;
  /** 受信箱の変化の起票元。ほかの変化は空。 */
  origins: string[];
};

export type RegisterChangesProjectStatus = "read" | "unchanged" | "initialized" | "unreadable";

export type RegisterChangesProject = {
  label: string;
  project_id: string;
  repository: string;
  /**
   * `read` は ref が動いて event を読み比べた、`unchanged` は ref の commit がカーソルと同じで
   * event を読まなかった、`initialized` はカーソルに位置が無く今の位置を覚えただけ（変化は数えない）。
   */
  status: RegisterChangesProjectStatus;
  refs: { ref: string; commit: string }[];
  counts: RegisterChangeCounts;
  reason?: string;
};

export type RegisterChangesResult = {
  project: string;
  checked_at: string;
  /** カーソルが無く、全 project の今の位置を覚えただけのとき true。 */
  initialized: boolean;
  /** カーソルを進めたか（`--no-ack` なら false）。 */
  acked: boolean;
  counts: RegisterChangeCounts;
  projects: RegisterChangesProject[];
  changes: RegisterChange[];
};

/** 1 つの項目の、比べるのに要るもの。 */
export type RegisterChangesItem = {
  id: string;
  title: string;
  status: string;
  events: readonly RegisterEventV1[];
  /** 受信箱に載っているなら起票元。載っていなければ undefined。 */
  inboxOrigins: string[] | undefined;
};

/** カーソルの位置から個票も event も変わっていない項目。中身は読まず、カーソルの値を引き継ぐ。 */
export type RegisterChangesUnchangedItem = { id: string; unchanged: true };

/**
 * 1 つの project の読み方。ref の commit を先に返し、項目は要るときだけ読む。`items` にカーソルの位置を
 * 渡すと、変わっていない項目を読まずに `unchanged` で返してよい。渡さなければ全部を読む。
 */
export type RegisterChangesProjectRead =
  | { unreadable: string }
  | {
      refs: { ref: string; commit: string }[];
      items: (
        previous?: RegisterChangesCursorProject,
      ) => (RegisterChangesItem | RegisterChangesUnchangedItem)[];
    };

export type RegisterChangesComputation = {
  result: RegisterChangesResult;
  /** 読んだ位置まで進めたカーソル。 */
  cursor: RegisterChangesCursor;
  /** 数えた範囲に入り、既読の記録から外してよい event の ID。 */
  consumedAckIds: string[];
};

function zeroCounts(): RegisterChangeCounts {
  return { total: 0, new: 0, transition: 0, inbox: 0 };
}

function addCount(counts: RegisterChangeCounts, kind: RegisterChangeKind): void {
  counts[kind] += 1;
  counts.total += 1;
}

function sameRefs(
  left: readonly { ref: string; commit: string }[],
  right: readonly { ref: string; commit: string }[],
): boolean {
  return (
    left.length === right.length &&
    left.every(
      (entry, index) => entry.ref === right[index].ref && entry.commit === right[index].commit,
    )
  );
}

/** event を変化の種類へ分ける。`update` のうち状態を変えないもの（欄の書き換え）は数えない。 */
export function registerChangeKindOfEvent(event: RegisterEventV1): RegisterChangeKind | undefined {
  if (event.action === "add") return "new";
  if (REGISTER_TRANSITION_ACTIONS.has(event.action)) return "transition";
  if (event.action === "update" && event.from_status !== null) {
    return event.from_status !== event.to_status ? "transition" : undefined;
  }
  return undefined;
}

function projectKey(projectId: string, repositoryKey: string): string {
  return `${projectId}\n${repositoryKey}`;
}

/**
 * カーソルと各 project の読みを比べ、変化を数える。書き込みはしない（カーソルを書くかは呼び出し側が
 * 決める）。カーソルに位置の無い project は、今の位置を覚えるだけで変化を数えない。読めない project は
 * カーソルの位置を残したまま `unreadable` にする。
 */
export function computeRegisterChanges(opts: {
  projectId: string;
  projects: readonly ManagedProject[];
  cursor: RegisterChangesCursor | null;
  read: (project: ManagedProject) => RegisterChangesProjectRead;
  now?: Date;
}): RegisterChangesComputation {
  const checkedAt = (opts.now ?? new Date()).toISOString().replace(/\.\d{3}Z$/, "Z");
  const previousByKey = new Map(
    (opts.cursor?.projects ?? []).map((entry) => [
      projectKey(entry.project_id, entry.repository_key),
      entry,
    ]),
  );
  const acked = new Set(opts.cursor?.acked_event_ids ?? []);
  const consumed = new Set<string>();
  const totals = zeroCounts();
  const projects: RegisterChangesProject[] = [];
  const changes: RegisterChange[] = [];
  const nextProjects: RegisterChangesCursorProject[] = [];

  for (const managed of opts.projects) {
    const previous = previousByKey.get(projectKey(managed.projectId, managed.repositoryKey));
    const summary = {
      label: managed.label,
      project_id: managed.projectId,
      repository: managed.repository,
    };
    const read = opts.read(managed);
    if ("unreadable" in read) {
      projects.push({
        ...summary,
        status: "unreadable",
        refs: [],
        counts: zeroCounts(),
        reason: read.unreadable,
      });
      if (previous) nextProjects.push(previous);
      continue;
    }
    const base = { ...summary, repository_key: managed.repositoryKey, refs: read.refs };
    if (previous && sameRefs(previous.refs, read.refs)) {
      projects.push({ ...summary, status: "unchanged", refs: read.refs, counts: zeroCounts() });
      nextProjects.push({ ...previous, ...base });
      continue;
    }

    let items: (RegisterChangesItem | RegisterChangesUnchangedItem)[];
    try {
      items = read.items(previous);
    } catch (error) {
      projects.push({
        ...summary,
        status: "unreadable",
        refs: read.refs,
        counts: zeroCounts(),
        reason: error instanceof Error ? error.message : String(error),
      });
      if (previous) nextProjects.push(previous);
      continue;
    }
    const counts = zeroCounts();
    const nextItems: Record<string, number> = {};
    const nextInbox: string[] = [];
    const previousInbox = new Set(previous?.inbox ?? []);
    for (const item of items) {
      if ("unchanged" in item) {
        nextItems[item.id] = previous?.items[item.id] ?? 0;
        if (previousInbox.has(item.id)) nextInbox.push(item.id);
        continue;
      }
      nextItems[item.id] = item.events.length;
      if (item.inboxOrigins) nextInbox.push(item.id);
      if (!previous) continue;
      const fresh = item.events.slice(previous.items[item.id] ?? 0);
      const change = (
        kind: RegisterChangeKind,
        event: RegisterEventV1 | null,
        origins: string[] = [],
      ): void => {
        addCount(counts, kind);
        changes.push({
          ref: `${managed.label}:${item.id}`,
          project_id: managed.projectId,
          repository: managed.repository,
          id: item.id,
          kind,
          title: item.title,
          status: item.status,
          event: event && {
            id: event.id,
            ts: event.ts,
            action: event.action,
            actor: event.actor,
            from_status: event.from_status,
            to_status: event.to_status,
          },
          origins,
        });
      };
      for (const event of fresh) {
        if (acked.has(event.id)) {
          consumed.add(event.id);
          continue;
        }
        const kind = registerChangeKindOfEvent(event);
        if (kind) change(kind, event);
      }
      if (item.inboxOrigins && !previousInbox.has(item.id)) {
        // 自分が起票した項目は、相手の受信箱に載っても自分の変化として数えない。
        const add = item.events.find((event) => event.action === "add");
        if (!add || !acked.has(add.id)) change("inbox", null, item.inboxOrigins);
      }
    }
    for (const kind of ["new", "transition", "inbox"] as const) {
      totals[kind] += counts[kind];
    }
    totals.total += counts.total;
    projects.push({
      ...summary,
      status: previous ? "read" : "initialized",
      refs: read.refs,
      counts,
    });
    nextProjects.push({ ...base, items: nextItems, inbox: nextInbox });
  }

  const initialized = opts.cursor === null;
  return {
    result: {
      project: opts.projectId,
      checked_at: checkedAt,
      initialized,
      acked: false,
      counts: totals,
      projects,
      changes,
    },
    cursor: {
      v: 1,
      project_id: opts.projectId,
      updated_at: checkedAt,
      projects: nextProjects,
      acked_event_ids: [...acked].filter((id) => !consumed.has(id)),
    },
    consumedAckIds: [...consumed],
  };
}

/**
 * `--project` が監視する project。`coordinator.manages` を持つ統括なら管理する全 project を
 * `coordinator collect` と同じく解決し、そうでなければ自分の 1 つ。宣言の誤りは投げる。
 */
export function registerChangesTargets(
  rootDir: string,
  config: SpecDojoConfig,
  projectId: string,
): ManagedProject[] {
  const project = config.projects[projectId];
  if (!project) throw new Error(`Unknown project: ${projectId} is not in projects`);
  if (project.coordinator?.manages?.length) {
    return resolveManagedProjects(rootDir, config, projectId);
  }
  return [
    {
      label: projectId,
      kind: "local",
      projectId,
      repository: repositoryName(rootDir),
      repositoryKey: realRepositoryRoot(rootDir),
      repoRoot: rootDir,
    },
  ];
}

/** Git の ref から 1 つの project を読む。ref の commit だけを先に読み、項目は要るときに読む。 */
export function readRegisterChangesProject(
  rootDir: string,
  config: SpecDojoConfig,
  managed: ManagedProject,
): RegisterChangesProjectRead {
  const resolved = resolveManagedProjectRefs(rootDir, config, managed);
  if ("unreadable" in resolved) return resolved;
  try {
    const refs = resolved.refs.map((ref) => ({
      ref,
      commit: gitOutput(resolved.repoRoot, ["rev-parse", "--verify", `${ref}^{commit}`]).trim(),
    }));
    return {
      refs,
      items: (previous) => {
        const { repoRoot, registerPath } = resolved;
        const diff =
          previous && diffRegisterSnapshotRefs(repoRoot, previous.refs, refs, registerPath);
        // カーソルに event の数が無い項目は、引き継ぐ値が無いため読む。
        const toRead =
          diff && new Set(diff.ids.filter((id) => diff.changed.has(id) || !(id in previous.items)));
        // 比べた commit と同じ内容を読むため、ref ではなく読んだ commit から読む。同じ commit は 1 度だけ。
        const snapshot = readRegisterSnapshotFromRefs(
          repoRoot,
          [...new Set(refs.map((entry) => entry.commit))],
          registerPath,
          toRead,
        );
        const originLabel = registerOriginLabelFromConfig(repoRoot, resolved.repoConfig);
        const items = snapshot.items.map(({ id, item, events }) => ({
          id,
          title: item.title,
          status: item.status,
          events,
          inboxOrigins: registerInboxOrigins(item, events, managed.projectId, originLabel),
        }));
        if (!diff || !toRead) return items;
        const readById = new Map(items.map((item) => [item.id, item]));
        return diff.ids.flatMap((id) =>
          toRead.has(id) ? (readById.get(id) ?? []) : { id, unchanged: true as const },
        );
      },
    };
  } catch (error) {
    return { unreadable: error instanceof Error ? error.message : String(error) };
  }
}

/** 監視の部品の入口。`register changes` と `orchestrator attach` が使う。書き込みはしない。 */
export function checkRegisterChanges(opts: {
  rootDir: string;
  config: SpecDojoConfig;
  projectId: string;
  cursor: RegisterChangesCursor | null;
  now?: Date;
}): RegisterChangesComputation {
  return computeRegisterChanges({
    projectId: opts.projectId,
    projects: registerChangesTargets(opts.rootDir, opts.config, opts.projectId),
    cursor: opts.cursor,
    now: opts.now,
    read: (managed) => readRegisterChangesProject(opts.rootDir, opts.config, managed),
  });
}

function tableCell(value: string): string {
  return value.replace(/\s+/g, " ").trim() || "-";
}

/** 列の幅をそろえた表の行（1 行目が見出し）。 */
export function renderRegisterTable(header: string[], cells: string[][]): string[] {
  const rows = cells.map((row) => row.map(tableCell));
  const widths = header.map((name, column) =>
    Math.max(name.length, ...rows.map((row) => row[column].length)),
  );
  const render = (row: string[]): string =>
    row
      .map((cell, column) => (column === row.length - 1 ? cell : cell.padEnd(widths[column])))
      .join("  ")
      .trimEnd();
  return [render(header), ...rows.map(render)];
}

/** 表の後に続く行。読めない project の理由と、カーソルを進めなかったこと。 */
export function registerTableFooter(result: {
  acked: boolean;
  projects: readonly Pick<RegisterChangesProject, "label" | "repository" | "status" | "reason">[];
}): string[] {
  const lines: string[] = [];
  const unreadable = result.projects.filter((project) => project.status === "unreadable");
  if (unreadable.length > 0) {
    lines.push("");
    for (const project of unreadable) {
      lines.push(`unreadable: ${project.label} (${project.repository}): ${project.reason ?? ""}`);
    }
  }
  if (!result.acked) lines.push("", "The cursor was not advanced (--no-ack).");
  return lines;
}

const KIND_LABELS: Record<RegisterChangeKind, string> = {
  new: "new",
  transition: "transition",
  inbox: "inbox",
};

/** 表の形。1 行目に件数、続けて変化の一覧、読めない project の理由。 */
export function formatRegisterChangesTable(result: RegisterChangesResult): string {
  const lines: string[] = [];
  const { counts } = result;
  if (result.initialized) {
    lines.push(
      `Initialized the register changes cursor for ${result.project}; changes are counted from the next run.`,
    );
  } else {
    lines.push(
      `Register changes for ${result.project}: ${counts.total} ` +
        `(new ${counts.new}, transition ${counts.transition}, inbox ${counts.inbox})`,
    );
  }
  if (result.changes.length > 0) {
    const header = ["ref", "repository", "kind", "change", "status", "actor", "ts", "title"];
    const rows = result.changes.map((change) => [
      change.ref,
      change.repository,
      KIND_LABELS[change.kind],
      change.event
        ? `${change.event.action} ${change.event.from_status ?? "-"}->${change.event.to_status}`
        : `from ${change.origins.join(",")}`,
      change.status,
      change.event?.actor ?? "-",
      change.event?.ts ?? "-",
      change.title,
    ]);
    lines.push("", ...renderRegisterTable(header, rows));
  }
  lines.push(...registerTableFooter(result));
  return `${lines.join("\n")}\n`;
}
