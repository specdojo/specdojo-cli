// 統括と個別の伝言の上限・期限と、件の状態の数え方（PJR-92JY）。受信箱に置いた伝言だけから決め、状態を
// 別に持たない。設計は PJR-EYM2 の「上限・期限・答えが無いとき」。
import {
  COORDINATOR_PARTICIPANT,
  isReadEntry,
  managedParticipant,
  type MessageThread,
  type OrchestratorMessage,
} from "./message-inbox.js";

const MINUTE_MS = 60_000;
const DAY_MS = 24 * 60 * MINUTE_MS;

/** 1 つの件で送れる問いの数。両側の問いを合わせて数える。 */
export const MAX_ROUNDS = 3;
export const MAX_BODY_LENGTH = 4000;
export const ASK_EXPIRY_MS = 30 * MINUTE_MS;
export const TELL_EXPIRY_MS = DAY_MS;
/** `needs-user` を返したときに、そこから延ばす期限。 */
export const NEEDS_USER_EXPIRY_MS = DAY_MS;
/** 閉じるか期限が切れてから残す期間。 */
export const RETENTION_MS = 30 * DAY_MS;
const MAX_EXPIRY_MS = 30 * DAY_MS;

/** 上限・期限・相手の不在のために送らなかったこと。コマンドは終了コード 3 で終える。 */
export class MessageNotSentError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "MessageNotSentError";
  }
}

/** 1 つの問いの今の状態。 */
export type QuestionState = {
  ask: OrchestratorMessage;
  /** 返事を受け付ける期限（ミリ秒）。`needs-user` が返っていれば延ばした後の値。 */
  deadline: number;
  needsUser: boolean;
  /** 最終の返事（`answered` か `user-decided`）。1 つの問いに 1 つだけ。 */
  final?: OrchestratorMessage;
};

/** 読める伝言だけを通し番号の順に返す。 */
export function readableMessages(thread: MessageThread): OrchestratorMessage[] {
  return thread.entries.flatMap(({ message }) => (message.state === "ok" ? [message.value] : []));
}

export function threadQuestions(thread: MessageThread): QuestionState[] {
  const messages = readableMessages(thread);
  return messages
    .filter(({ kind }) => kind === "ask")
    .map((ask) => {
      const replies = messages.filter(({ reply_to: replyTo }) => replyTo === ask.id);
      const interim = replies.filter(({ outcome }) => outcome === "needs-user");
      const deadlines = [ask, ...interim].flatMap(({ expires_at: at }) =>
        at === undefined ? [] : [Date.parse(at)],
      );
      return {
        ask,
        deadline: Math.max(...deadlines),
        needsUser: interim.length > 0,
        final: replies.find(({ outcome }) => outcome !== "needs-user"),
      };
    });
}

/** 新しい版の specdojo が付けた印も閉じたものとみなす。書きかけの印は閉じていないものとする。 */
export function isClosedThread(thread: MessageThread): boolean {
  return thread.closed.state === "ok" || thread.closed.state === "unknown-version";
}

/** 問いを上限まで使い、まだ閉じていない件か。続きは利用者に聞く。 */
export function isAtRoundLimit(thread: MessageThread): boolean {
  return !isClosedThread(thread) && threadQuestions(thread).length >= MAX_ROUNDS;
}

/** この側の件か。統括はすべて、個別は自分が送るか受けた件だけ。 */
export function isParticipantThread(thread: MessageThread, label: string): boolean {
  return (
    label === COORDINATOR_PARTICIPANT ||
    readableMessages(thread).some((message) => managedParticipant(message) === label)
  );
}

/** 同じ対象の項目を持ち、上限に達したまま閉じていない件。`refs` は統括から見た ID にそろえて渡す。 */
export function findLimitedThread(
  threads: readonly MessageThread[],
  managedLabel: string,
  refs: readonly string[],
  exceptThreadId?: string,
): MessageThread | undefined {
  return threads.find(
    (thread) =>
      thread.id !== exceptThreadId &&
      isParticipantThread(thread, managedLabel) &&
      isAtRoundLimit(thread) &&
      readableMessages(thread).some((message) => message.refs?.some((ref) => refs.includes(ref))),
  );
}

/** この側が手を付ける伝言の件数。 */
export type MessageCounts = {
  unread: number;
  /** 期限の前で、自分がまだ最終の返事をしていない問い。読んだ後も残る。 */
  awaitingReply: number;
  /** 自分が送り、最終の返事が無いまま期限を過ぎた問い。受けた側はもう返せないため数えない。 */
  expired: number;
};

/** この側が手を付ける伝言。区分は `MessageCounts` と同じで、1 つの問いが未読と返事待ちの両方に入る。 */
export function pendingMessages(
  threads: readonly MessageThread[],
  label: string,
  now: Date,
): Record<keyof MessageCounts, OrchestratorMessage[]> {
  const pending: Record<keyof MessageCounts, OrchestratorMessage[]> = {
    unread: [],
    awaitingReply: [],
    expired: [],
  };
  for (const thread of threads) {
    for (const entry of thread.entries) {
      const { message } = entry;
      if (message.state === "ok" && message.value.to === label && !isReadEntry(entry)) {
        pending.unread.push(message.value);
      }
    }
    if (isClosedThread(thread)) continue;
    for (const { ask, deadline, final } of threadQuestions(thread)) {
      if (final) continue;
      const isExpired = now.getTime() >= deadline;
      if (!isExpired && ask.to === label) pending.awaitingReply.push(ask);
      if (isExpired && ask.from === label) pending.expired.push(ask);
    }
  }
  return pending;
}

export function countMessages(
  threads: readonly MessageThread[],
  label: string,
  now: Date,
): MessageCounts {
  const { unread, awaitingReply, expired } = pendingMessages(threads, label, now);
  return {
    unread: unread.length,
    awaitingReply: awaitingReply.length,
    expired: expired.length,
  };
}

const DURATION_UNITS: Readonly<Record<string, number>> = {
  s: 1000,
  m: MINUTE_MS,
  h: 60 * MINUTE_MS,
  d: DAY_MS,
};

/** `--expires` の値をミリ秒にする。 */
export function parseExpiry(value: string): number {
  const match = /^([1-9]\d{0,6})([smhd])$/u.exec(value.trim());
  const duration = match ? Number(match[1]) * DURATION_UNITS[match[2]!]! : Number.NaN;
  if (!(duration <= MAX_EXPIRY_MS)) {
    throw new Error(
      `--expires must be <positive integer><s|m|h|d>, up to 30d (e.g. 30m): ${value}`,
    );
  }
  return duration;
}
