// `orchestrator attach` の利用上限の記録（PJR-F1WQ）。再開の合図を入れなかった原因を後から特定できるよう、
// 読めた上限と合図を入れなかった理由、型で読めなかった上限らしい画面を覚える。合図の動きは決めない
// （決めるのは `attach-limit.ts`）。状態のファイルへ書くのは `attach-status.ts`。
import type { IdleVerdict } from "./attach-idle.js";

/**
 * 合図を入れなかった理由。後半の `IdleVerdict` の理由は、合図を入れる時期に画面が待ち受けでなかったもの。
 */
export type LimitHoldReason =
  /** `--resume` した会話に残る、依頼を送る前からの表示。 */
  | "old-notice"
  | "reset-unreadable"
  | "cancelled"
  /** `--no-resume-after-limit`。 */
  | "disabled"
  | "max-resumes"
  /** 標準の自動継続が待っている。 */
  | "auto-continue"
  | "reset-beyond-24h"
  /** リセットと余裕の時間を待っている。 */
  | "before-reset"
  /** リセットの後、入力欄が無くて上限の表示を読めない（選択の画面など）。 */
  | "prompt-hidden"
  | Exclude<IdleVerdict, { idle: true }>["reason"];

/** 上限を数え終えたきっかけ。`not-resumable` は、合図を入れない設定・取り消し・回数の限度。 */
export type LimitEnd = "resumed" | "running" | "notice-gone" | "user-input" | "not-resumable";

export type UsageLimitRecord = {
  /** 上限の表示の行。 */
  line: string;
  detected_at: string;
  /** 読み取ったリセットの時刻。読めなければ null。 */
  reset_at: string | null;
  /** 合図を入れなかった理由。理由ごとに 1 件で、最後が最新。 */
  not_resumed: Array<{ reason: LimitHoldReason; first_at: string; last_at: string }>;
  resumed_at: string | null;
  ended_at: string | null;
  ended_by: LimitEnd | null;
};

export type UnreadLimitScreen = {
  first_seen_at: string;
  last_seen_at: string;
  /** 画面の末尾の行。入力欄の中身は除く。 */
  screen: string[];
};

export type LimitRecord = {
  /** 最後に見つけた上限。解けた後も、次の上限まで残す。 */
  usage_limit: UsageLimitRecord | null;
  unread_limit_screens: UnreadLimitScreen[];
};

export const MAX_UNREAD_SCREENS = 10;
export const MAX_SCREEN_LINES = 12;
export const MAX_LINE_LENGTH = 160;

/** 上限らしい文言。広めに拾い、上限かどうかは人が画面の行で確かめる。 */
// i18n-exempt: 画面の読み取りだけに使い、出力しない語（PJR-F1WQ）。
const LIMIT_WORDS = /\b(?:limits?|usage|quota)\b|上限/i;

function iso(ms: number): string {
  return new Date(ms).toISOString();
}

function clip(line: string): string {
  const chars = [...line];
  return chars.length > MAX_LINE_LENGTH ? `${chars.slice(0, MAX_LINE_LENGTH).join("")}…` : line;
}

export class LimitLog {
  private limit: UsageLimitRecord | null = null;
  /** 上限らしい行から記録への表。古い順。 */
  private readonly unread = new Map<string, UnreadLimitScreen>();
  private lastUnreadKey: string | undefined;

  detected(line: string, resetAt: number | undefined, now: number): void {
    this.limit = {
      line: clip(line),
      detected_at: iso(now),
      reset_at: resetAt === undefined ? null : iso(resetAt),
      not_resumed: [],
      resumed_at: null,
      ended_at: null,
      ended_by: null,
    };
  }

  /** 合図を入れないと判断した。前の理由も残し、利用者の入力などで原因が上書きされないようにする。 */
  held(reason: LimitHoldReason, now: number): void {
    if (!this.limit || this.limit.ended_at) return;
    const { not_resumed: reasons } = this.limit;
    const index = reasons.findIndex((entry) => entry.reason === reason);
    const [entry] = index < 0 ? [] : reasons.splice(index, 1);
    reasons.push({ reason, first_at: entry?.first_at ?? iso(now), last_at: iso(now) });
  }

  ended(by: LimitEnd, now: number): void {
    if (!this.limit || this.limit.ended_at) return;
    this.limit.ended_at = iso(now);
    this.limit.ended_by = by;
    if (by === "resumed") this.limit.resumed_at = iso(now);
  }

  /**
   * 上限と読めなかった画面を渡す。上限らしい行があれば残す。描き直しの途中を拾わないよう、同じ行が
   * 2 回続いたときだけ残す。
   */
  unreadable(lines: string[], now: number): void {
    const key = lines.filter((line) => LIMIT_WORDS.test(line)).join("\n");
    const repeated = key === this.lastUnreadKey;
    this.lastUnreadKey = key;
    if (key === "" || !repeated) return;
    const first = this.unread.get(key)?.first_seen_at ?? iso(now);
    this.unread.delete(key);
    this.unread.set(key, {
      first_seen_at: first,
      last_seen_at: iso(now),
      screen: lines.slice(-MAX_SCREEN_LINES).map(clip),
    });
    if (this.unread.size > MAX_UNREAD_SCREENS) {
      this.unread.delete(this.unread.keys().next().value!);
    }
  }

  snapshot(): LimitRecord {
    return structuredClone({
      usage_limit: this.limit,
      unread_limit_screens: [...this.unread.values()],
    });
  }
}
