// `orchestrator attach` の通知のまとめと文面（PJR-481X）。監視の部品（`register/changes.ts`）の結果から、
// まだ通知していない変化を見つけ、まとめる時間のあいだの変化を 1 回の通知にする。文面は件数とラベルと
// 確かめるコマンドだけで、項目の題・本文・主体は入れない。設計は specdojo:coordinator-orchestrator-guide
// の「register の変化の通知」の「検知」「通知の文面」。
import type { RegisterChange, RegisterChangesResult } from "../register/changes.js";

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
function safeLabel(label: string): string {
  return label.replace(/[^\w.:@/-]/g, "") || "-";
}

function labelOf(change: RegisterChange): string {
  const suffix = `:${change.id}`;
  return change.ref.endsWith(suffix) ? change.ref.slice(0, -suffix.length) : change.project_id;
}

/**
 * 通知の文面（1 行）。例:
 * `[specdojo] register に変化 3 件（新規 1・遷移 1・受信箱 1、prj-0001 2・prj-0002 1）。読み取りだけ: specdojo register changes --project prj-0000`
 */
export function formatRegisterChangeNotice(result: RegisterChangesResult): string {
  const { counts } = result;
  const perLabel = new Map<string, number>();
  for (const change of result.changes) {
    const label = safeLabel(labelOf(change));
    perLabel.set(label, (perLabel.get(label) ?? 0) + 1);
  }
  const labels = [...perLabel].map(([label, count]) => `${label} ${count}`).join("・");
  return (
    `${NOTICE_MARKER} register に変化 ${counts.total} 件` +
    `（新規 ${counts.new}・遷移 ${counts.transition}・受信箱 ${counts.inbox}、${labels}）。` +
    `読み取りだけ: specdojo register changes --project ${safeLabel(result.project)}`
  );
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
  private latest: RegisterChangesResult | undefined;

  constructor(private readonly coalesceMs: number) {}

  /** 監視の結果を渡す。まだ通知していない変化があれば、まとめる時間を始める。 */
  observe(result: RegisterChangesResult, now: number): void {
    const keys = new Set(result.changes.map(changeKey));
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
    return formatRegisterChangeNotice(this.latest);
  }

  /** 注入したら呼ぶ。今の変化をすべて通知済みにする。 */
  markNotified(): void {
    for (const change of this.latest?.changes ?? []) this.notified.add(changeKey(change));
    this.firstSeenAt = undefined;
  }

  pending(): boolean {
    return this.firstSeenAt !== undefined;
  }
}
