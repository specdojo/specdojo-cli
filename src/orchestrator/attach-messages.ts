// `orchestrator attach` の伝言の知らせ（PJR-K1J6）。受信箱の確認は `attach-messages-process.ts` が別のプロセスで
// 行い、ここでは何をいつ知らせるかを決める。文面は件数と読むコマンドだけで、伝言の本文や送り主が書いた値は
// 入れない。設計は PJR-EYM2 の「知らせと、知らせが届かないとき」。
import type { OutputLocale } from "../shared/output-locale.js";
import { NOTICE_MARKER, safeLabel } from "./attach-notify.js";
import { createWatchProcess, siblingModulePath, type WatchProcess } from "./attach-watch.js";
import type { MessageThread } from "./message-inbox.js";
import { pendingMessages } from "./message-rules.js";
import { orchestratorTranslator } from "./messages/index.js";

export const MESSAGE_CHECK_INTERVAL_MS = 5_000;
export const MESSAGE_COALESCE_MS = 5_000;
/** 知らせた伝言が読まれないまま、もう 1 回だけ知らせるまでの時間。 */
export const MESSAGE_REMIND_MS = 30 * 60_000;
const MAX_NOTICES = 2;

/** 受信箱の 1 回の確認の結果。伝言の ID と区分だけを持ち、本文は中継のプロセスに渡さない。 */
export type MessageSnapshot = {
  unread: Array<{ id: string; needsReply: boolean }>;
  /** 自分が送り、最終の返事が無いまま期限を過ぎた問い。 */
  expired: string[];
};

export interface AttachMessageMonitor {
  /** 知らせの文に書く project。 */
  projectId: string;
  /** `attach` の状態のファイル。登録簿の監視を作れなかったときも書けるよう、ここでも渡す。 */
  statusPath?: string;
  check(): MessageSnapshot | Promise<MessageSnapshot>;
  /** 次の確認から、更新された `specdojo` で読む。 */
  reload?(): void;
  close?(): void;
}

export function messageSnapshot(
  threads: readonly MessageThread[],
  label: string,
  now: Date,
): MessageSnapshot {
  const { unread, awaitingReply, expired } = pendingMessages(threads, label, now);
  const awaiting = new Set(awaitingReply.map(({ id }) => id));
  return {
    unread: unread.map(({ id }) => ({ id, needsReply: awaiting.has(id) })),
    expired: expired.map(({ id }) => id),
  };
}

/** 受信箱の確認を別のプロセスで動かす。プロセスが途中で終わっても、次の確認で起動し直す。 */
export function createMessageWatchProcess(
  inbox: string,
  label: string,
  execArgv?: string[],
): Pick<AttachMessageMonitor, "check" | "reload" | "close"> {
  const create = (): WatchProcess<MessageSnapshot> =>
    createWatchProcess<MessageSnapshot>({
      args: [inbox, label],
      modulePath: siblingModulePath("attach-messages-process"),
      execArgv,
    });
  let watch = create();
  let stale = false;
  return {
    check: () => {
      if (stale) {
        stale = false;
        watch.close();
        watch = create();
      }
      return watch.check();
    },
    reload: () => {
      stale = true;
    },
    close: () => watch.close(),
  };
}

export type MessageNotice = {
  text: string;
  /** 注入したら呼ぶ。この文で数えた伝言だけを、知らせたものとして覚える。 */
  markSent(now: number): void;
};

/**
 * 伝言ごとに、知らせた回数と時刻を覚える。1 回知らせ、読まれないまま 30 分たったらもう 1 回だけ知らせる。
 * 覚えるのは自分の中だけなので、`attach` を起動し直すと未読を知らせ直す。期限切れは、最初の確認より後に
 * 切れたものだけを 1 回知らせる（前に切れたものは `orchestrator brief` に出る）。
 */
export class MessageNoticeScheduler {
  private readonly sent = new Map<string, { times: number; at: number }>();
  private knownExpired: Set<string> | undefined;
  private firstSeenAt: number | undefined;
  private latest: MessageSnapshot = { unread: [], expired: [] };

  constructor(
    private readonly projectId: string,
    private readonly locale?: OutputLocale,
  ) {}

  observe(snapshot: MessageSnapshot, now: number): void {
    const unread = new Set(snapshot.unread.map(({ id }) => id));
    for (const id of [...this.sent.keys()]) if (!unread.has(id)) this.sent.delete(id);
    this.knownExpired ??= new Set(snapshot.expired);
    this.latest = snapshot;
    if ([...unread].some((id) => !this.sent.has(id))) this.firstSeenAt ??= now;
    else this.firstSeenAt = undefined;
  }

  due(now: number): MessageNotice | undefined {
    const t = orchestratorTranslator(this.locale);
    const project = safeLabel(this.projectId);
    const unread = this.latest.unread.filter(({ id }) => this.isDue(id, now));
    if (unread.length > 0) {
      const needsReply = unread.filter((message) => message.needsReply).length;
      return {
        text: `${NOTICE_MARKER} ${t("notify.messages", { count: unread.length, needsReply, project })}`,
        markSent: (at) => {
          for (const { id } of unread) {
            this.sent.set(id, { times: (this.sent.get(id)?.times ?? 0) + 1, at });
          }
          // まだ知らせていない伝言がまとめる時間の途中なら、その時間は数え続ける。
          if (this.latest.unread.every(({ id }) => this.sent.has(id))) this.firstSeenAt = undefined;
        },
      };
    }
    const expired = this.latest.expired.filter((id) => !this.knownExpired?.has(id));
    if (expired.length === 0) return undefined;
    return {
      text: `${NOTICE_MARKER} ${t("notify.messagesExpired", { count: expired.length, project })}`,
      markSent: () => {
        for (const id of expired) this.knownExpired?.add(id);
      },
    };
  }

  private isDue(id: string, now: number): boolean {
    const sent = this.sent.get(id);
    if (sent) return sent.times < MAX_NOTICES && now - sent.at >= MESSAGE_REMIND_MS;
    return this.firstSeenAt !== undefined && now - this.firstSeenAt >= MESSAGE_COALESCE_MS;
  }
}
