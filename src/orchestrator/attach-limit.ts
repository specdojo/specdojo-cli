// `orchestrator attach` の、利用上限のリセットの後の再開の合図（PJR-265F）。画面に出た上限の表示から
// リセットの時刻を読み（時刻の読み取りは `exec/limit.ts`）、上限の間は register の変化の通知を止め、
// リセットの後も止まったままのときだけ、決まった 1 行の合図を 1 回入れる。設計は
// specdojo:coordinator-orchestrator-guide の「利用上限のリセットの後の再開」。
import { normalizeAgentLimit } from "../exec/limit.js";
import type { DetectorView } from "./attach-idle.js";
import {
  LimitLog,
  type LimitEnd,
  type LimitHoldReason,
  type LimitRecord,
} from "./attach-limit-record.js";
import { NOTICE_MARKER } from "./attach-notify.js";
import type { OutputLocale } from "../shared/output-locale.js";
import type { OrchestratorProvider } from "./launch.js";
import { orchestratorTranslator } from "./messages/index.js";

/** 合図の文面（1 行）。新しい承認を与える文言を足さない。 */
export function resumeMessage(locale?: OutputLocale): string {
  return `${NOTICE_MARKER} ${orchestratorTranslator(locale)("notify.resume")}`;
}

/** 画面に出ている上限の表示。 */
export type LimitNotice = {
  /** 時刻の読み取りに渡す行。 */
  line: string;
  /** 同じ上限の表示かを比べる値（時刻の部分。読めない表示では行の全体）。 */
  key: string;
  /** 利用者が標準の自動継続を取り消した表示がある。 */
  cancelled: boolean;
  /** 標準の自動継続が待っている表示がある。記録の理由だけに使う。 */
  waiting: boolean;
};

/**
 * 画面の読み取りの結果。`undefined` は入力欄が無くて読めない画面（選択の画面や描き直しの途中）、
 * `null` は入力欄があり、上限の表示が無い画面。
 */
export type LimitScreenReader = (screen: string) => LimitNotice | null | undefined;

const RULE_TOP = /^\s*─{8,}(?:\s+[^\s─].*─)?\s*$/;
const RULE_BOTTOM = /^\s*─{8,}\s*$/;
const PROMPT_LINE = /^\s*❯/;

/** 会話の欄の上限の表示。`⎿` は Claude Code が応答の代わりに出す行の印で、本文の行には付かない。 */
const CLAUDE_NOTICE = /^\s*⎿\s+You['’]ve hit your (?:[\w-]+ ){0,3}limit\b(.*)$/;

/** 標準の自動継続が待っている間の、入力欄の下の行。 */
const CLAUDE_WAITING = /^\s*Usage limit reached\s+·\s+limit resets\b.*$/;

/** 標準の自動継続が、リセットの後に続けると示す行。 */
const CLAUDE_CONTINUING = /^\s*(?:⎿\s+)?Continuing (?:automatically|shortly)\b/;

const CLAUDE_CANCELLED = /^\s*(?:⎿\s+)?Automatic continue cancelled\b/;

/** 上限の表示と入力欄の間にあってよい行（案内のコマンド・自動継続の表示・かかった時間）。 */
const CLAUDE_AFTER_NOTICE: readonly RegExp[] = [
  /^\s+\/[a-z][a-z-]*(?:\s|$)/,
  /^\s*(?:⎿\s+)?(?:Usage limit reached\s+·|Continuing (?:automatically|shortly)\b|Your usage limit has reset\b|Automatic continue\b)/,
  /^\s*[✻✽✶✳✢*·]\s+\S+ for \d+[smhd]\b/,
];
const MAX_AFTER_NOTICE = 4;

/** ツールの呼び出しの見出し（`● Bash(cat log.txt)`）。次の `⎿` の行はツールの出力で、上限ではない。 */
const CLAUDE_TOOL_CALL = /^\s*[●⏺]\s+[\w.:-]+(?: [\w.:-]+)*\(/;

function noticeOf(
  line: string,
  rest: string,
  cancelled: boolean,
  continuing: boolean,
): LimitNotice {
  const when = /\bresets?\s+(.+)$/i.exec(rest)?.[1];
  const key = when?.replace(/\s*[(·].*$/, "").trim();
  return {
    line: line.trim(),
    key: key || line.trim(),
    cancelled,
    waiting: continuing && !cancelled,
  };
}

/** 入力欄の `❯` の行の位置。入力欄が無ければ undefined。 */
function promptIndex(lines: string[]): number | undefined {
  let prompt = lines.length - 2;
  while (
    prompt > 0 &&
    !(
      PROMPT_LINE.test(lines[prompt]!) &&
      RULE_TOP.test(lines[prompt - 1]!) &&
      RULE_BOTTOM.test(lines[prompt + 1]!)
    )
  ) {
    prompt -= 1;
  }
  return prompt > 0 ? prompt : undefined;
}

/** 記録に残す画面の行。入力欄の中身は、呼び戻した下書きが映ることがあるため除く。 */
function recordableLines(screen: string): string[] {
  const lines = screen.split("\n");
  const prompt = promptIndex(lines);
  if (prompt !== undefined) lines[prompt] = "❯";
  return lines;
}

/**
 * claude の画面から上限の表示を読む。会話の引用と見分けるため、置かれた場所で決める。会話の欄では
 * 入力欄のすぐ上にある `⎿` の行だけ、入力欄の下では標準の自動継続の行だけを上限とみなす。
 *
 * 文言は公式の文書（errors・interactive-mode）と、exec で観測した 5-hour limit による。
 * _ASSUMPTION_: 上限の画面の録りは無く、`⎿` が付くことは実機で確かめる。付かない版では検出されず、
 * 合図を入れない側に倒れる。
 */
export const readClaudeLimitScreen: LimitScreenReader = (screen) => {
  const lines = screen.split("\n");
  const prompt = promptIndex(lines);
  if (prompt === undefined) return undefined;

  const below = lines.slice(prompt + 2);
  const waiting = below.find((line) => CLAUDE_WAITING.test(line));
  let cancelled = below.some((line) => CLAUDE_CANCELLED.test(line));
  let continuing = waiting !== undefined || below.some((line) => CLAUDE_CONTINUING.test(line));
  for (
    let skipped = 0, i = prompt - 2;
    i > 0 && skipped <= MAX_AFTER_NOTICE;
    skipped += 1, i -= 1
  ) {
    const line = lines[i]!;
    const notice = CLAUDE_NOTICE.exec(line);
    if (notice) {
      if (CLAUDE_TOOL_CALL.test(lines[i - 1]!)) break;
      return noticeOf(line, notice[1]!, cancelled, continuing);
    }
    if (!CLAUDE_AFTER_NOTICE.some((re) => re.test(line))) break;
    cancelled ||= CLAUDE_CANCELLED.test(line);
    continuing ||= CLAUDE_CONTINUING.test(line);
  }
  return waiting ? noticeOf(waiting, waiting, cancelled, continuing) : null;
};

/**
 * 上限の画面を読めるプロバイダー。TUI の上限の表示を確かめたものだけを置く。codex は exec の出力の文言
 * だけが分かっていて、TUI での出方が分からないため置かない。
 */
export const LIMIT_SCREEN_READERS: Readonly<
  Partial<Record<OrchestratorProvider, LimitScreenReader>>
> = { claude: readClaudeLimitScreen };

export type LimitResumeOptions = {
  /** 合図を入れるか。false でも上限の間は通知を止める。 */
  resume: boolean;
  /** リセットの時刻に足す余裕（ミリ秒）。標準の自動継続が先に動く時間を残す。 */
  marginMs: number;
  /** 利用者の入力なしに続けて入れる合図の限度。 */
  maxResumes: number;
};

export const DEFAULT_LIMIT_RESUME: LimitResumeOptions = {
  resume: true,
  marginMs: 120_000,
  maxResumes: 3,
};

/** 確かめの間がこれより空いたら、PC のスリープから戻ったとみなす。 */
const WAKE_GAP_MS = 30_000;

/**
 * リセットの後、同じ時刻の表示をこの時間のあいだは前の上限の残りとみなす。描き直しで再び見えた行を、
 * 翌日の同じ時刻の上限と読まないため。5 時間の枠で同じ時刻になるのは、早くても 19 時間後。
 */
const STALE_NOTICE_MS = 12 * 3_600_000;

/** 標準の自動継続が待たない長さ。記録の理由を分けるだけで、合図の時期には使わない。 */
const LONG_RESET_MS = 24 * 3_600_000;

type ActiveLimit = { key: string; resetAt: number | undefined };

/** 上限の状態と、合図を入れる時期を持つ。`observe` を短い間隔で呼ぶ。時刻はすべて引数で受ける。 */
export class LimitResumer {
  private limit: ActiveLimit | undefined;
  private previous: ActiveLimit | undefined;
  private notice: LimitNotice | null | undefined;
  private cancelled = false;
  /** 入力欄があるのに上限の表示が無い確かめが続いた回数。描き直しの途中の 1 回では決めない。 */
  private absent = 0;
  /** この起動の中で依頼を送ったか。 */
  private active = false;
  /** 依頼を送る前から見えていた表示（`--resume` した会話の古い表示）。画面から消えるまで数えない。 */
  private inherited: string | undefined;
  private resumes = 0;
  /** 合図を入れた時刻。処理中になるか、余裕の時間が過ぎたら消す。 */
  private resumedAt: number | undefined;
  private keys = 0;
  private submits = 0;
  private lastObservedAt: number | undefined;
  private wokeAt = 0;
  private readonly log = new LimitLog();

  constructor(
    private readonly read: LimitScreenReader,
    private readonly options: LimitResumeOptions = DEFAULT_LIMIT_RESUME,
    private readonly locale?: OutputLocale,
  ) {}

  observe(view: DetectorView, now: number): void {
    if (this.lastObservedAt !== undefined && now - this.lastObservedAt > WAKE_GAP_MS) {
      this.wokeAt = now;
    }
    this.lastObservedAt = now;
    const typed = view.keys !== this.keys;
    this.keys = view.keys;
    if (typed) this.resumes = 0;
    if (view.submits !== this.submits) this.markSent();
    this.submits = view.submits;
    if (this.resumedAt !== undefined && now - this.resumedAt >= this.options.marginMs) {
      this.resumedAt = undefined;
    }

    // 処理中なら、標準の自動継続か利用者の依頼ですでに動いている。
    if (view.state === "busy") {
      this.resumedAt = undefined;
      this.notice = undefined;
      this.inherited = undefined;
      this.release("running", now);
      this.markSent();
      return;
    }
    this.notice = this.read(view.screen);
    if (!this.notice && !view.drafting) this.log.unreadable(recordableLines(view.screen), now);
    if (this.notice === undefined) {
      this.recordHold(now);
      return;
    }
    this.absent = this.notice === null ? this.absent + 1 : 0;
    if (this.notice === null) this.inherited = undefined;
    else if (!this.active) this.inherit(this.notice, now);
    else if (this.notice.key !== this.inherited) this.detect(this.notice, now);
    if (!this.limit) return;
    if (this.notice?.cancelled) this.cancelled = true;
    this.recordHold(now);

    const gone = this.absent >= 2;
    if (this.limit.resetAt === undefined) {
      if (gone || typed) this.release(gone ? "notice-gone" : "user-input", now);
    } else if (this.afterReset(now) && (gone || (this.notice && !this.mayResume()))) {
      this.release(gone ? "notice-gone" : "not-resumable", now);
    }
  }

  /** 上限の間と、合図を入れてから動き出すまでは true。通知を入れない。 */
  holding(): boolean {
    return this.limit !== undefined || this.resumedAt !== undefined;
  }

  /** 合図を入れる時期なら文面を返す。画面が待ち受けかは呼び出し側が確かめる。 */
  due(now: number): string | undefined {
    if (!this.limit || !this.notice || !this.afterReset(now) || !this.mayResume()) return undefined;
    return resumeMessage(this.locale);
  }

  /** 合図を入れたら呼ぶ。同じ上限には 2 回入れない。 */
  markResumed(now: number): void {
    this.resumes += 1;
    this.resumedAt = now;
    this.release("resumed", now);
    this.active = true;
  }

  /** `due` の合図を、画面が待ち受けでないため入れなかったら呼ぶ。記録だけに使う。 */
  markBlocked(reason: LimitHoldReason, now: number): void {
    // 標準の自動継続の表示は `esc to cancel` を含むため、画面の見分けでは `confirm` になる。
    this.log.held(this.notice?.waiting && reason === "confirm" ? "auto-continue" : reason, now);
  }

  /** 状態のファイルに書く記録。 */
  record(): LimitRecord {
    return this.log.snapshot();
  }

  /** 利用者かラッパーが依頼を送ったら呼ぶ。時刻の読めない同じ表示も、次は新しい上限として扱う。 */
  markSent(): void {
    this.active = true;
    if (this.previous?.resetAt === undefined) this.previous = undefined;
  }

  private mayResume(): boolean {
    return this.options.resume && !this.cancelled && this.resumes < this.options.maxResumes;
  }

  private afterReset(now: number): boolean {
    const resetAt = this.limit?.resetAt;
    return resetAt !== undefined && now >= Math.max(resetAt, this.wokeAt) + this.options.marginMs;
  }

  private detect(notice: LimitNotice, now: number): void {
    if (this.limit?.key === notice.key) return;
    const { previous } = this;
    if (previous?.key === notice.key) {
      const { resetAt } = previous;
      if (resetAt === undefined || (now >= resetAt && now < resetAt + STALE_NOTICE_MS)) return;
    }
    this.limit = { key: notice.key, resetAt: this.resetTime(notice, now) };
    this.log.detected(notice.line, this.limit.resetAt, now);
    this.cancelled = false;
  }

  private inherit(notice: LimitNotice, now: number): void {
    if (this.inherited !== notice.key) {
      this.log.detected(notice.line, this.resetTime(notice, now), now);
    }
    this.inherited = notice.key;
    this.log.held("old-notice", now);
  }

  private resetTime(notice: LimitNotice, now: number): number | undefined {
    const { resume_at: resumeAt } = normalizeAgentLimit({
      provider: "claude",
      output: notice.line,
      observedAt: new Date(now),
    });
    return resumeAt === undefined ? undefined : Date.parse(resumeAt);
  }

  /** 上限の間に、合図を入れない理由を記録する。入れる時期なら、理由は `markBlocked` で受ける。 */
  private recordHold(now: number): void {
    if (!this.limit) return;
    const { resetAt } = this.limit;
    let reason: LimitHoldReason | undefined;
    if (resetAt === undefined) reason = "reset-unreadable";
    else if (this.cancelled) reason = "cancelled";
    else if (!this.options.resume) reason = "disabled";
    else if (this.resumes >= this.options.maxResumes) reason = "max-resumes";
    else if (!this.afterReset(now)) {
      if (this.notice?.waiting) reason = "auto-continue";
      else reason = resetAt - now > LONG_RESET_MS ? "reset-beyond-24h" : "before-reset";
    } else if (this.notice === undefined) reason = "prompt-hidden";
    if (reason) this.log.held(reason, now);
  }

  private release(by: LimitEnd, now: number): void {
    if (this.limit) {
      this.previous = this.limit;
      this.log.ended(by, now);
    }
    this.limit = undefined;
    this.cancelled = false;
  }
}
