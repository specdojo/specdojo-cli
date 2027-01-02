// `orchestrator attach` の通知のまとめと文面（PJR-481X）。監視の部品（`register/changes.ts`）の結果から、
// まだ通知していない変化を見つけ、まとめる時間のあいだの変化を 1 回の通知にする。文面は件数とラベルと
// 確かめるコマンドだけで、項目の題・本文・主体は入れない。設計は specdojo:coordinator-orchestrator-guide
// の「register の変化の通知」の「検知」「通知の文面」。
import type { RegisterChange, RegisterChangesResult } from "../register/changes.js";
import type { RegisterRequestsResult } from "../register/requests.js";
import type { OutputLocale } from "../shared/output-locale.js";
import type { AttachWatchResult } from "./attach-watch.js";
import { orchestratorTranslator, type OrchestratorTranslator } from "./messages/index.js";

/** 通知の目印。利用者の入力と見分けるため、文面の先頭に置く。 */
export const NOTICE_MARKER = "[specdojo]";

/** bracketed paste の始まりと終わり。 */
export const BRACKETED_PASTE_START = "\x1b[200~";
export const BRACKETED_PASTE_END = "\x1b[201~";

function changeKey(change: RegisterChange): string {
  return change.event
    ? `event:${change.event.id}`
    : `inbox:${change.project_id}\n${change.repository}\n${change.id}`;
}

/** ラベルは設定から取るが、念のため 1 行に収まる文字だけにする。 */
export function safeLabel(label: string): string {
  return label.replace(/[^\w.:@/-]/g, "") || "-";
}

type LabeledEntry = { ref: string; id: string; project_id: string };

function labelOf(entry: LabeledEntry): string {
  const suffix = `:${entry.id}`;
  return entry.ref.endsWith(suffix) ? entry.ref.slice(0, -suffix.length) : entry.project_id;
}

/** ラベルごとの件数。例: `prj-0001 2・prj-0002 1` */
function labelCounts(entries: readonly LabeledEntry[], t: OrchestratorTranslator): string {
  const perLabel = new Map<string, number>();
  for (const entry of entries) {
    const label = safeLabel(labelOf(entry));
    perLabel.set(label, (perLabel.get(label) ?? 0) + 1);
  }
  return [...perLabel]
    .map(([label, count]) => `${label} ${count}`)
    .join(t("notify.labelSeparator"));
}

/**
 * 通知の文面（1 行）。例:
 * `[specdojo] register に変化 3 件（新規 1・遷移 1・受信箱 1、prj-0001 2・prj-0002 1）。読み取りだけ: specdojo register changes --project prj-0000`
 */
export function formatRegisterChangeNotice(
  result: RegisterChangesResult,
  locale?: OutputLocale,
): string {
  const t = orchestratorTranslator(locale);
  const { counts } = result;
  return `${NOTICE_MARKER} ${t("notify.changes", {
    count: counts.total,
    new: counts.new,
    transition: counts.transition,
    inbox: counts.inbox,
    labels: labelCounts(result.changes, t),
    project: safeLabel(result.project),
  })}`;
}

/**
 * `--notify requests` の通知の文面（1 行）。例:
 * `[specdojo] register に依頼 2 件（受信箱 1・ほかの人の起票 1、prj-0001 2）。読み取りだけ: specdojo register changes --project prj-0001 --only requests`
 */
export function formatRegisterRequestNotice(
  result: RegisterRequestsResult,
  locale?: OutputLocale,
): string {
  const t = orchestratorTranslator(locale);
  const { counts } = result;
  return `${NOTICE_MARKER} ${t("notify.requests", {
    count: counts.total,
    inbox: counts.inbox,
    other: counts.other_author,
    labels: labelCounts(result.requests, t),
    project: safeLabel(result.project),
  })}`;
}

/** 通知したかを覚える鍵。依頼は項目ごとに 1 つで、後から別の種類にも当たっても通知し直さない。 */
function watchKeys(result: AttachWatchResult): string[] {
  return "requests" in result
    ? result.requests.map((request) => `request:${request.ref}`)
    : result.changes.map(changeKey);
}

/** 注入する列。bracketed paste で文面を書き、Enter は別に送る。 */
export function noticePaste(notice: string): string {
  return `${BRACKETED_PASTE_START}${notice.replace(/[\r\n]/g, " ")}${BRACKETED_PASTE_END}`;
}

/**
 * まとめる時間と、通知した位置を持つ。カーソルは進めず（進めるのは `register changes`）、通知した変化を
 * 自分の中だけに覚えて 2 回通知しない。読まれないまま次の変化が来たら、まだ読まれていない変化の件数で
 * 通知し直す。
 */
export class NoticeScheduler {
  private readonly notified = new Set<string>();
  private firstSeenAt: number | undefined;
  private latest: AttachWatchResult | undefined;

  constructor(
    private readonly coalesceMs: number,
    private readonly locale?: OutputLocale,
  ) {}

  /** 監視の結果を渡す。まだ通知していない変化があれば、まとめる時間を始める。 */
  observe(result: AttachWatchResult, now: number): void {
    const keys = new Set(watchKeys(result));
    // 読まれた（カーソルが進んだ）変化は覚えておかなくてよい。
    for (const key of [...this.notified]) if (!keys.has(key)) this.notified.delete(key);
    const fresh = [...keys].some((key) => !this.notified.has(key));
    this.latest = result;
    if (!fresh) {
      this.firstSeenAt = undefined;
      return;
    }
    this.firstSeenAt ??= now;
  }

  /** まとめる時間を過ぎて、通知するものがあれば文面を返す。 */
  due(now: number): string | undefined {
    if (this.firstSeenAt === undefined || !this.latest) return undefined;
    if (now - this.firstSeenAt < this.coalesceMs) return undefined;
    return "requests" in this.latest
      ? formatRegisterRequestNotice(this.latest, this.locale)
      : formatRegisterChangeNotice(this.latest, this.locale);
  }

  /** 注入したら呼ぶ。今の変化をすべて通知済みにする。 */
  markNotified(): void {
    for (const key of this.latest ? watchKeys(this.latest) : []) this.notified.add(key);
    this.firstSeenAt = undefined;
  }

  pending(): boolean {
    return this.firstSeenAt !== undefined;
  }
}
