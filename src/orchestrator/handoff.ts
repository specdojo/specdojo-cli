import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { spawnSelf } from "../exec/run/mode-shared.js";
import {
  isQueueFinished,
  listQueueRecords,
  queueLockPath,
  queueStepDisplay,
  type QueueRecord,
} from "../exec/queue.js";
import { execRunJoinPoolPath, execRunLockPath } from "../exec/run/lock.js";
import { generatePjrId, loadRegisterItems, resolveRegisterPaths } from "../register/register.js";
import {
  isLiveLock,
  livePoolHolders,
  readLockOwner,
  type LockOwner,
} from "../shared/cross-process-lock.js";
import type { OutputLocale } from "../shared/output-locale.js";
import { getOutputLocale, loadConfig, specdojoRootDir } from "../shared/specdojo-config.js";
import { orchestratorTranslator, type OrchestratorTranslator } from "./messages/index.js";

/**
 * `specdojo orchestrator handoff`（PJR-5N1Q）。登録簿と exec の状態から、handoff の個票の
 * 「進行中」と「判断待ち」を組み立てて `register add --type handoff` で起票する。
 * register は exec を import しない決まりのため、組み立ては register の外に置く（PJR-5RY7）。
 */

export type HandoffQueue = {
  queueId: string;
  state: string;
  done: number;
  total: number;
  current?: string;
  stoppedStep?: number;
  reason?: string;
  // 列の記録の最終更新時刻。止まった列では止まった時刻にあたる。
  updatedAt?: string;
};

export type HandoffRun = {
  // 主の exec run ロックは "primary"、`--join` の枠は slot 名。
  slot: string;
  actor: string;
  pid: number;
  acquiredAt: string;
  label?: string;
};

export type HandoffItem = {
  id: string;
  title: string;
  type: string;
  status: string;
  // 個票の project 修飾 doc id。個票の無い項目は undefined（ID だけを出す）。
  docId?: string;
  registeredAt?: string;
};

export type HandoffSnapshot = {
  queues: HandoffQueue[];
  runs: HandoffRun[];
  items: HandoffItem[];
  // 境目より前に止まり、件数だけを出す列の数。
  olderStoppedQueues?: number;
};

const DEFAULT_STOPPED_QUEUE_WINDOW_MS = 24 * 60 * 60 * 1000;

function parseTime(value: string | undefined): number | undefined {
  if (!value) return undefined;
  const time = Date.parse(value);
  return Number.isNaN(time) ? undefined : time;
}

/** 止まった列を出す境目。前回の handoff の起票時刻、なければ直近 24 時間。 */
export function stoppedQueueCutoff(items: readonly HandoffItem[], now: Date): number {
  const handoffTimes = items
    .filter((item) => item.type === "handoff")
    .flatMap((item) => {
      const time = parseTime(item.registeredAt);
      return time === undefined ? [] : [time];
    });
  return handoffTimes.length > 0
    ? Math.max(...handoffTimes)
    : now.getTime() - DEFAULT_STOPPED_QUEUE_WINDOW_MS;
}

/**
 * 終わっていない列のうち、流している列（stopped 以外）と境目より後に止まった列を残す。
 * 境目より前に止まった列は件数だけを返す。
 */
export function selectHandoffQueues(
  queues: readonly HandoffQueue[],
  cutoff: number,
): { queues: HandoffQueue[]; olderStoppedQueues: number } {
  const shown: HandoffQueue[] = [];
  let olderStoppedQueues = 0;
  for (const queue of queues) {
    const updatedAt = parseTime(queue.updatedAt);
    if (queue.state === "stopped" && updatedAt !== undefined && updatedAt <= cutoff) {
      olderStoppedQueues += 1;
    } else {
      shown.push(queue);
    }
  }
  return { queues: shown, olderStoppedQueues };
}

function itemReference(item: HandoffItem): string {
  const link = item.docId ? `[[${item.docId}|${item.id}]]` : item.id;
  return `${link} ${item.title}`;
}

function queueLine(queue: HandoffQueue, t: OrchestratorTranslator): string {
  const parts = [queue.state, `${queue.done}/${queue.total}`];
  if (queue.current) parts.push(t("handoff.queue.current", { step: queue.current }));
  if (queue.stoppedStep !== undefined) {
    parts.push(t("handoff.queue.stoppedStep", { step: queue.stoppedStep }));
  }
  if (queue.reason) parts.push(t("handoff.queue.reason", { reason: queue.reason }));
  return t("handoff.queue", { id: queue.queueId, details: parts.join(t("common.listSeparator")) });
}

function runLine(run: HandoffRun, t: OrchestratorTranslator): string {
  const parts = [`pid ${run.pid}`];
  if (run.acquiredAt) parts.push(t("handoff.run.since", { time: run.acquiredAt }));
  if (run.label) parts.push(run.label);
  const details = parts.join(t("common.listSeparator"));
  return run.slot === "primary"
    ? t("handoff.run", { actor: run.actor, details })
    : t("handoff.run.joined", { actor: run.actor, slot: run.slot, details });
}

function group(heading: string, lines: readonly string[]): string[] {
  if (lines.length === 0) return [];
  return [`- ${heading}:`, ...lines.map((line) => `  - ${line}`)];
}

function itemsWithStatus(snapshot: HandoffSnapshot, status: string): HandoffItem[] {
  return snapshot.items.filter((item) => item.status === status);
}

/** 「進行中」の章の本文。流している列・実行中の run・in-progress / review / waiting の項目。 */
export function buildInProgressSection(snapshot: HandoffSnapshot, locale?: OutputLocale): string {
  const t = orchestratorTranslator(locale);
  const queueLines = snapshot.queues.map((queue) => queueLine(queue, t));
  if (snapshot.olderStoppedQueues) {
    queueLines.push(t("handoff.queue.olderStopped", { count: snapshot.olderStoppedQueues }));
  }
  const runLines = snapshot.runs.map((run) => runLine(run, t));
  const lines = [
    ...group(t("handoff.group.queues"), queueLines),
    ...group(t("handoff.group.runs"), runLines),
    ...["in-progress", "review", "waiting"].flatMap((status) =>
      group(
        t("handoff.group.items", { status }),
        itemsWithStatus(snapshot, status).map(itemReference),
      ),
    ),
  ];
  return lines.length === 0 ? "-\n" : `${lines.join("\n")}\n`;
}

const OPEN_QUESTION_STATUSES = new Set(["open", "in-progress", "waiting", "review"]);

/** 「判断待ち」の章の本文。開いている question と waiting の項目への参照だけを置く。 */
export function buildPendingDecisionsSection(
  snapshot: HandoffSnapshot,
  locale?: OutputLocale,
): string {
  const t = orchestratorTranslator(locale);
  const questions = snapshot.items.filter(
    (item) => item.type === "question" && OPEN_QUESTION_STATUSES.has(item.status),
  );
  const waiting = itemsWithStatus(snapshot, "waiting").filter((item) => item.type !== "question");
  const lines = [
    ...group(t("handoff.group.questions"), questions.map(itemReference)),
    ...group(t("handoff.group.items", { status: "waiting" }), waiting.map(itemReference)),
  ];
  return lines.length === 0 ? "-\n" : `${lines.join("\n")}\n`;
}

/** まだ受け取られていない（open の）handoff。 */
export function findOpenHandoffs(items: readonly HandoffItem[]): HandoffItem[] {
  return items.filter((item) => item.type === "handoff" && item.status === "open");
}

export function formatOpenHandoffNotice(openHandoffs: readonly HandoffItem[]): string {
  if (openHandoffs.length === 0) return "";
  const lines = openHandoffs.map((item) => `  ${item.id} ${item.title}`);
  return (
    `Open handoff already exists (read it and close it with register close --by <actor>):\n` +
    `${lines.join("\n")}\n`
  );
}

function toHandoffQueue(record: QueueRecord, lockDir: string): HandoffQueue {
  const done = record.steps.filter(
    (step) => step.status === "succeeded" || step.status === "failed",
  ).length;
  const running = record.steps.find((step) => step.status === "running");
  const state =
    record.state === "running" && !isLiveLock(lockDir)
      ? "running (runner not alive)"
      : record.state;
  return {
    queueId: record.queue_id,
    state,
    done,
    total: record.steps.length,
    ...(running ? { current: queueStepDisplay(running) } : {}),
    ...(record.stopped_step !== undefined ? { stoppedStep: record.stopped_step } : {}),
    ...(record.reason ? { reason: record.reason } : {}),
    updatedAt: record.updated_at,
  };
}

function toHandoffRun(slot: string, owner: LockOwner): HandoffRun {
  return {
    slot,
    actor: owner.actor,
    pid: owner.pid,
    acquiredAt: owner.acquired_at_utc,
    ...(owner.label ? { label: owner.label } : {}),
  };
}

/** 登録簿・列・exec run のロックから引き継ぎの材料を集める。 */
export function collectHandoffSnapshot(
  opts: { project?: string },
  now: Date = new Date(),
): {
  projectId: string;
  snapshot: HandoffSnapshot;
} {
  const paths = resolveRegisterPaths(opts);
  const executionPath = paths.executionPath;
  if (!executionPath) {
    throw new Error(`Execution path is not configured for project ${paths.projectId}`);
  }

  const { records } = listQueueRecords(executionPath);
  const unfinishedQueues = records
    .filter((record) => !isQueueFinished(record))
    .map((record) => toHandoffQueue(record, queueLockPath(executionPath, record.queue_id)));

  const runs: HandoffRun[] = [];
  const primary = execRunLockPath(executionPath);
  const primaryOwner = isLiveLock(primary) ? readLockOwner(primary) : null;
  if (primaryOwner) runs.push(toHandoffRun("primary", primaryOwner));
  for (const slot of livePoolHolders(execRunJoinPoolPath(executionPath))) {
    if (slot.owner) runs.push(toHandoffRun(slot.name, slot.owner));
  }

  const items = loadRegisterItems(paths).map((view) => ({
    id: view.id,
    title: view.item.title,
    type: view.item.type,
    status: view.item.status,
    ...(view.ticketFilename
      ? { docId: `${paths.projectId}:${basename(view.ticketFilename, ".md")}` }
      : {}),
    registeredAt: view.item.registeredAt,
  }));

  const { queues, olderStoppedQueues } = selectHandoffQueues(
    unfinishedQueues,
    stoppedQueueCutoff(items, now),
  );
  return { projectId: paths.projectId, snapshot: { queues, runs, items, olderStoppedQueues } };
}

export type OrchestratorHandoffOptions = {
  project?: string;
  id?: string;
  title?: string;
  topic?: string;
  owner?: string;
  priority?: string;
  by?: string;
  reason?: string;
  dryRun?: boolean;
  commit?: boolean;
  message?: string[];
};

function defaultTimestamp(now: Date, t: OrchestratorTranslator): { title: string; topic: string } {
  const iso = now.toISOString();
  const date = iso.slice(0, 10);
  const time = iso.slice(11, 16);
  return {
    title: t("handoff.title", { date, time }),
    topic: `orchestrator-handoff-${date.replaceAll("-", "")}-${time.replace(":", "")}`,
  };
}

/**
 * `register add --type handoff` に渡す引数。章の本文は sectionFiles のパスで渡す。
 * 一覧の説明は第 1 章（引き継ぎ元と先）の段落から読まれるため `--description` は渡さず、
 * 手で書く章を `_TODO_` のまま残す。章の名前は設定の言語で渡し、個票がもう片方の言語でも register が
 * 同じ章を見つける（`register/ticket-headings.ts`）。
 */
export function buildHandoffRegisterAddArgs(
  opts: OrchestratorHandoffOptions,
  sectionFiles: { inProgress: string; pending: string },
  now: Date = new Date(),
  locale?: OutputLocale,
): string[] {
  const t = orchestratorTranslator(locale);
  const defaults = defaultTimestamp(now, t);
  const args = [
    "register",
    "add",
    ...(opts.id?.trim() ? ["--id", opts.id.trim()] : []),
    "--type",
    "handoff",
    "--title",
    opts.title?.trim() || defaults.title,
    "--topic",
    opts.topic?.trim() || defaults.topic,
    "--priority",
    opts.priority?.trim() || "medium",
    "--due",
    "-",
    "--section",
    t("handoff.section.inProgress"),
    "--section-file",
    sectionFiles.inProgress,
    "--section",
    t("handoff.section.pending"),
    "--section-file",
    sectionFiles.pending,
  ];
  if (opts.owner?.trim()) args.push("--owner", opts.owner.trim());
  if (opts.by?.trim()) args.push("--by", opts.by.trim());
  if (opts.reason?.trim()) args.push("--reason", opts.reason.trim());
  if (opts.project?.trim()) args.push("--project", opts.project.trim());
  if (opts.dryRun) args.push("--dry-run");
  if (opts.commit) args.push("--commit");
  for (const paragraph of opts.message ?? []) args.push("-m", paragraph);
  return args;
}

export function runOrchestratorHandoff(
  opts: OrchestratorHandoffOptions,
  spawn: (args: string[], cwd: string) => boolean = spawnSelf,
): number {
  const now = new Date();
  const { snapshot } = collectHandoffSnapshot(opts, now);
  const locale = getOutputLocale(loadConfig().config);
  const notice = formatOpenHandoffNotice(findOpenHandoffs(snapshot.items));
  if (notice) process.stderr.write(notice);
  // ID はここで 1 回だけ決めて `--id` で渡す。dry-run でも個票と event のファイル名が同じ ID になり、
  // dry-run で示した ID を `--id` で本番の起票へ引き継げる。
  const id = opts.id?.trim() || generatePjrId(snapshot.items.map((item) => item.id));

  const directory = mkdtempSync(join(tmpdir(), "specdojo-handoff-"));
  try {
    const sectionFiles = {
      inProgress: join(directory, "in-progress.md"),
      pending: join(directory, "pending.md"),
    };
    writeFileSync(sectionFiles.inProgress, buildInProgressSection(snapshot, locale), "utf8");
    writeFileSync(sectionFiles.pending, buildPendingDecisionsSection(snapshot, locale), "utf8");
    const args = buildHandoffRegisterAddArgs({ ...opts, id }, sectionFiles, now, locale);
    const ok = spawn(args, specdojoRootDir());
    return ok ? 0 : 1;
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}
