// `orchestrator attach` の状態のファイル（PJR-CYD9）。attach の誤りは端末の標準エラーにしか出ず、通知を
// 注入できずに待っている理由はどこにも出ないため、オーケストレーターが端末の外から読めるよう、監視の状態と
// 注入を待っている理由を Git の共通ディレクトリの JSON に書く。読み取りの案内は
// specdojo:coordinator-orchestrator-guide の「register の変化の通知」の「注入を待つ理由の記録」。
import { mkdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import type { IdleVerdict } from "./attach-idle.js";
import type { LimitRecord } from "./attach-limit-record.js";

export const ATTACH_STATUS_VERSION = 1;

/** 中身が変わらないときに書き直す間隔（ミリ秒）。`updated_at` で attach が生きているかを見分ける。 */
export const ATTACH_STATUS_HEARTBEAT_MS = 30_000;

/**
 * 注入を待っているもの。`notice` は register の通知、`update` は版の更新の通知、`message` は伝言の知らせ、
 * `resume` は再開の合図。
 */
export type AttachWaitingKind = "notice" | "update" | "message" | "resume";

type WatchState = {
  state: "running" | "stopped";
  last_check_at: string | null;
  error: string | null;
};

/**
 * 注入できない理由。`typing`・`input-pending`・`output`・`busy`・`confirm`・`unknown` は待ち受けの
 * 見分け（`IdleDetector.check`）の結果、`limit` は利用上限の間（再開の合図の後を含む）で通知を止めている。
 * `background` は、裏の shell や agent が終わるまで agent の再起動を待っている。
 */
export type AttachWaitingReason =
  Exclude<IdleVerdict, { idle: true }>["reason"] | "limit" | "background";

/** 画面の末尾を残す理由。入力中の 2 つは利用者の下書きが映るため残さない。 */
const SCREEN_REASONS: ReadonlySet<AttachWaitingReason> = new Set([
  "output",
  "busy",
  "confirm",
  "unknown",
]);

export type AttachStatusFile = {
  version: typeof ATTACH_STATUS_VERSION;
  pid: number;
  provider: string;
  /** 待ち受けの見分けの型を確かめた版。provider の版と食い違うと見分けを外すことがある。 */
  pattern_verified_version: string | null;
  started_at: string;
  updated_at: string;
  watch: WatchState;
  /** 伝言の受信箱の確認。伝言を使う project だけが持つ。失敗で `stopped`、次に読めれば `running` に戻る。 */
  messages?: WatchState;
  /** 注入を待っているものと理由。待っていなければ null。 */
  waiting: {
    kind: AttachWaitingKind;
    since: string;
    reason: AttachWaitingReason;
    reason_since: string;
    /** 理由が画面の見分けによるときの、見分けに使った画面の末尾の行。 */
    screen: string[] | null;
  } | null;
  last_injected_at: string | null;
} & LimitRecord;

/** 状態のファイルの場所。既読のカーソル（`<共通ディレクトリ>/specdojo/register-changes/`）と並べる。 */
export function attachStatusPathFromCursor(cursorPath: string): string {
  return join(dirname(dirname(cursorPath)), "orchestrator-attach", basename(cursorPath));
}

/** 一時ファイルに書いてから置き換え、読み手が書きかけの JSON を読まないようにする。 */
function writeAtomically(path: string, content: string): void {
  mkdirSync(dirname(path), { recursive: true });
  const temporary = `${path}.${process.pid}.tmp`;
  writeFileSync(temporary, content, { mode: 0o600 });
  renameSync(temporary, path);
}

export type AttachStatusIo = {
  write(path: string, content: string): void;
  remove(path: string): void;
};

const FILE_IO: AttachStatusIo = {
  write: writeAtomically,
  remove: (path) => rmSync(path, { force: true }),
};

function iso(ms: number): string {
  return new Date(ms).toISOString();
}

/**
 * 状態を覚え、変わったときと `heartbeatMs` ごとにファイルへ書く。書けなくても attach は止めず、
 * 最初の 1 回だけ `onError` で知らせる。
 */
export class AttachStatusRecorder {
  private readonly startedAt: number;
  private watch: WatchState = { state: "running", last_check_at: null, error: null };
  private messages: WatchState | undefined;
  private waiting:
    | { kind: AttachWaitingKind; since: number; reason: AttachWaitingReason; reasonSince: number }
    | undefined;
  private screen: string[] | null = null;
  private lastInjectedAt: number | undefined;
  private limits: LimitRecord = { usage_limit: null, unread_limit_screens: [] };
  private lastKey: string | undefined;
  private lastWrittenAt: number | undefined;
  private failed = false;

  constructor(
    private readonly path: string,
    private readonly base: {
      pid: number;
      provider: string;
      patternVerifiedVersion: string | undefined;
    },
    now: number,
    private readonly onError: (message: string) => void = () => undefined,
    private readonly io: AttachStatusIo = FILE_IO,
    private readonly heartbeatMs: number = ATTACH_STATUS_HEARTBEAT_MS,
  ) {
    this.startedAt = now;
    this.flush(now);
  }

  /** 監視の確認が 1 回終わった。 */
  checked(now: number): void {
    this.watch = { ...this.watch, last_check_at: iso(now) };
    this.flush(now);
  }

  /** 監視が失敗して通知を止めた。 */
  watchStopped(now: number, error: string): void {
    this.watch = { ...this.watch, state: "stopped", error };
    this.flush(now);
  }

  /** 伝言の受信箱の確認を始める。 */
  messagesStarted(now: number): void {
    this.messages = { state: "running", last_check_at: null, error: null };
    this.flush(now);
  }

  /** 伝言の受信箱の確認が 1 回終わった。失敗したら `error` を渡す。 */
  messagesChecked(now: number, error?: string): void {
    this.messages =
      error === undefined
        ? { state: "running", last_check_at: iso(now), error: null }
        : { state: "stopped", last_check_at: this.messages?.last_check_at ?? null, error };
    this.flush(now);
  }

  /**
   * 確かめの結果を渡す。注入を待っていなければ `undefined`。`screen` は見分けに使った画面の末尾で、
   * 理由が画面によるときだけ残す。
   */
  observe(
    now: number,
    waiting: { kind: AttachWaitingKind; reason: AttachWaitingReason; screen?: string } | undefined,
  ): void {
    if (!waiting) {
      this.waiting = undefined;
      this.screen = null;
    } else {
      const previous = this.waiting;
      const since = previous?.kind === waiting.kind ? previous.since : now;
      const reasonSince =
        previous?.kind === waiting.kind && previous.reason === waiting.reason
          ? previous.reasonSince
          : now;
      this.waiting = { kind: waiting.kind, since, reason: waiting.reason, reasonSince };
      this.screen =
        SCREEN_REASONS.has(waiting.reason) && waiting.screen !== undefined
          ? waiting.screen.split("\n")
          : null;
    }
    this.flush(now);
  }

  /** 利用上限の記録を渡す。次の `observe` か `injected` で書く。 */
  setLimits(limits: LimitRecord): void {
    this.limits = limits;
  }

  /** 注入した。 */
  injected(now: number): void {
    this.lastInjectedAt = now;
    this.waiting = undefined;
    this.screen = null;
    this.flush(now);
  }

  /** attach が終わる。残ったファイルを古い状態と読み違えないよう消す。 */
  close(): void {
    try {
      this.io.remove(this.path);
    } catch {
      // 消せなくても、`pid` と `updated_at` で古いことが分かる。
    }
  }

  snapshot(now: number): AttachStatusFile {
    const waiting = this.waiting;
    return {
      version: ATTACH_STATUS_VERSION,
      pid: this.base.pid,
      provider: this.base.provider,
      pattern_verified_version: this.base.patternVerifiedVersion ?? null,
      started_at: iso(this.startedAt),
      updated_at: iso(now),
      watch: { ...this.watch },
      ...(this.messages ? { messages: { ...this.messages } } : {}),
      waiting: waiting
        ? {
            kind: waiting.kind,
            since: iso(waiting.since),
            reason: waiting.reason,
            reason_since: iso(waiting.reasonSince),
            screen: this.screen,
          }
        : null,
      last_injected_at: this.lastInjectedAt === undefined ? null : iso(this.lastInjectedAt),
      ...this.limits,
    };
  }

  /**
   * 画面・`updated_at`・上限の記録の最後の時刻・伝言の確認の時刻を除いた中身が変わったとき（監視の確認の終わりを含む）と、
   * 前に書いてから `heartbeatMs` たったときに書く。
   */
  private flush(now: number): void {
    const { usage_limit: limit, unread_limit_screens: unread } = this.limits;
    const key = JSON.stringify([
      this.watch,
      this.messages && [this.messages.state, this.messages.error],
      this.waiting?.kind,
      this.waiting?.reason,
      this.lastInjectedAt,
      limit && [limit.detected_at, limit.ended_at, limit.not_resumed.map(({ reason }) => reason)],
      unread.map((entry) => entry.first_seen_at),
    ]);
    if (
      key === this.lastKey &&
      this.lastWrittenAt !== undefined &&
      now - this.lastWrittenAt < this.heartbeatMs
    ) {
      return;
    }
    this.lastKey = key;
    this.lastWrittenAt = now;
    try {
      this.io.write(this.path, `${JSON.stringify(this.snapshot(now), null, 2)}\n`);
    } catch (error) {
      if (this.failed) return;
      this.failed = true;
      this.onError(error instanceof Error ? error.message : String(error));
    }
  }
}
