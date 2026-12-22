// `orchestrator attach` の、利用上限のリセットの後の再開の合図（PJR-265F）。画面に出た上限の表示から
// リセットの時刻を読み（時刻の読み取りは `exec/limit.ts`）、上限の間は register の変化の通知を止め、
// リセットの後も止まったままのときだけ、決まった 1 行の合図を 1 回入れる。設計は
// specdojo:coordinator-orchestrator-guide の「利用上限のリセットの後の再開」。
import { normalizeAgentLimit } from "../exec/limit.js";
import type { DetectorView } from "./attach-idle.js";
import { NOTICE_MARKER } from "./attach-notify.js";
import type { OrchestratorProvider } from "./launch.js";

/** 合図の文面（1 行）。新しい承認を与える文言を足さない。 */
// i18n-exempt: 会話に入れる、agent への合図の文（PJR-BRCG）。
export const RESUME_MESSAGE = `${NOTICE_MARKER} 利用上限がリセットされました。承認済みの範囲の作業を続けてください。`;

/** 画面に出ている上限の表示。 */
export type LimitNotice = {
  /** 時刻の読み取りに渡す行。 */
  line: string;
  /** 同じ上限の表示かを比べる値（時刻の部分。読めない表示では行の全体）。 */
  key: string;
  /** 利用者が標準の自動継続を取り消した表示がある。 */
  cancelled: boolean;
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

function noticeOf(line: string, rest: string, cancelled: boolean): LimitNotice {
  const when = /\bresets?\s+(.+)$/i.exec(rest)?.[1];
  const key = when?.replace(/\s*[(·].*$/, "").trim();
  return { line: line.trim(), key: key || line.trim(), cancelled };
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
  if (prompt <= 0) return undefined;

  const below = lines.slice(prompt + 2);
  let cancelled = below.some((line) => CLAUDE_CANCELLED.test(line));
  for (
    let skipped = 0, i = prompt - 2;
    i > 0 && skipped <= MAX_AFTER_NOTICE;
    skipped += 1, i -= 1
  ) {
    const line = lines[i]!;
    const notice = CLAUDE_NOTICE.exec(line);
    if (notice) {
      if (CLAUDE_TOOL_CALL.test(lines[i - 1]!)) break;
      return noticeOf(line, notice[1]!, cancelled);
    }
    if (!CLAUDE_AFTER_NOTICE.some((re) => re.test(line))) break;
    cancelled ||= CLAUDE_CANCELLED.test(line);
  }
  const waiting = below.find((line) => CLAUDE_WAITING.test(line));
  return waiting ? noticeOf(waiting, waiting, cancelled) : null;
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

  constructor(
    private readonly read: LimitScreenReader,
    private readonly options: LimitResumeOptions = DEFAULT_LIMIT_RESUME,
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
      this.release();
      this.markSent();
      return;
    }
    this.notice = this.read(view.screen);
    if (this.notice === undefined) return;
    this.absent = this.notice === null ? this.absent + 1 : 0;
    if (this.notice === null) this.inherited = undefined;
    else if (!this.active) this.inherited = this.notice.key;
    else if (this.notice.key !== this.inherited) this.detect(this.notice, now);
    if (!this.limit) return;
    if (this.notice?.cancelled) this.cancelled = true;

    const gone = this.absent >= 2;
    if (this.limit.resetAt === undefined) {
      if (gone || typed) this.release();
    } else if (this.afterReset(now) && (gone || (this.notice && !this.mayResume()))) {
      this.release();
    }
  }

  /** 上限の間と、合図を入れてから動き出すまでは true。通知を入れない。 */
  holding(): boolean {
    return this.limit !== undefined || this.resumedAt !== undefined;
  }

  /** 合図を入れる時期なら文面を返す。画面が待ち受けかは呼び出し側が確かめる。 */
  due(now: number): string | undefined {
    if (!this.limit || !this.notice || !this.afterReset(now) || !this.mayResume()) return undefined;
    return RESUME_MESSAGE;
  }

  /** 合図を入れたら呼ぶ。同じ上限には 2 回入れない。 */
  markResumed(now: number): void {
    this.resumes += 1;
    this.resumedAt = now;
    this.release();
    this.active = true;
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
    const signal = normalizeAgentLimit({
      provider: "claude",
      output: notice.line,
      observedAt: new Date(now),
    });
    this.limit = {
      key: notice.key,
      resetAt: signal.resume_at === undefined ? undefined : Date.parse(signal.resume_at),
    };
    this.cancelled = false;
  }

  private release(): void {
    if (this.limit) this.previous = this.limit;
    this.limit = undefined;
    this.cancelled = false;
  }
}
