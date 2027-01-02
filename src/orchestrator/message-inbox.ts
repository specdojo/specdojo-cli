// 統括と個別のオーケストレーターの伝言の受信箱（PJR-8WQ9）。統括のリポジトリの Git の共通ディレクトリに
// 1 つだけ置き、送る側も受ける側も同じ場所を読み書きする。設計は PJR-EYM2 の「受信箱の置き場と形式」。
//
//   <共通ディレクトリ>/specdojo/messages/v1/<統括の project-id>/
//     threads/<件の ID>/0001.json        伝言。書いた後は変えない（書き換える関数を作らない）
//     threads/<件の ID>/0001.read.json   既読の印
//     threads/<件の ID>/closed.json      閉じた印
//     seen/<ラベル>.json                 最後に受信箱を見た時刻
//
// ホストとコンテナで値が変わる実パスとプロセスの番号は、伝言にも、ロックや生死の判定にも使わない。
// 往復の上限・期限・根拠・本文の長さの検査は、`appendMessage` に渡す関数（コマンドの側）が行う。
import { randomInt, randomUUID } from "node:crypto";
import {
  chmodSync,
  closeSync,
  linkSync,
  mkdirSync,
  openSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { join, resolve } from "node:path";
import { replaceFile } from "../shared/fs.js";
import { gitOutput } from "../shared/git.js";
import { SHORT_ID_ALPHABET } from "../shared/id-alphabet.js";

export const MESSAGE_FORMAT_VERSION = 1;

/** 伝言の `from`・`to` で統括を表す値。個別は統括の `manages` に書いたラベルで表す。 */
export const COORDINATOR_PARTICIPANT = "coordinator";

const DIRECTORY_MODE = 0o700;
const FILE_MODE = 0o600;
const THREAD_ID_RE = /^msg-[0-9a-hjkmnp-tv-z]{8}$/;
const MESSAGE_FILE_RE = /^(\d{4,})\.json$/;
const MAX_APPEND_ATTEMPTS = 50;
const INCOMPLETE_RETRIES = 5;
const INCOMPLETE_RETRY_MS = 20;

export type MessageKind = "tell" | "ask" | "reply";
export type MessageOutcome = "answered" | "needs-user" | "user-decided";

/** 伝言の中身のうち、送る側が決めるもの。ID・通し番号・版・送った時刻は受信箱が付ける。 */
export type MessageDraft = {
  kind: MessageKind;
  from: string;
  to: string;
  /** `reply` だけが持つ、返す問いの伝言の ID。 */
  reply_to?: string;
  outcome?: MessageOutcome;
  refs?: string[];
  basis?: string[];
  user_record?: string;
  /** 期限（UTC）。`tell` と `ask` には必須。 */
  expires_at?: string;
  body: string;
};

export type OrchestratorMessage = Readonly<
  MessageDraft & {
    v: typeof MESSAGE_FORMAT_VERSION;
    id: string;
    thread_id: string;
    seq: number;
    sent_at: string;
  }
>;

export type MessageReadMark = { v: typeof MESSAGE_FORMAT_VERSION; read_at: string };
export type MessageClosure = {
  v: typeof MESSAGE_FORMAT_VERSION;
  closed_at: string;
  closed_by: string;
  reason: string;
};
export type InboxSeenMark = {
  v: typeof MESSAGE_FORMAT_VERSION;
  label: string;
  seen_at: string;
};

/**
 * 受信箱のファイルを読んだ結果。`unreadable` は書きかけか壊れたもので、次に読むときに回す。
 * `unknown-version` は新しい版が書いたもので、更新を案内する。
 */
export type InboxRecord<T> =
  | { state: "ok"; value: T }
  | { state: "missing" }
  | { state: "unreadable" }
  | { state: "unknown-version"; version: unknown };

export type ThreadEntry = {
  seq: number;
  id: string;
  message: Exclude<InboxRecord<OrchestratorMessage>, { state: "missing" }>;
  read: InboxRecord<MessageReadMark>;
};

export type MessageThread = {
  id: string;
  /** 通し番号の順。 */
  entries: ThreadEntry[];
  closed: InboxRecord<MessageClosure>;
};

export type MessageInboxErrorCode =
  | "invalid-id"
  | "invalid-message"
  | "unknown-thread"
  | "thread-closed"
  /** 書きかけか壊れた伝言があり、件の状態を確かめられない。 */
  | "incomplete"
  /** この版が知らない形式の伝言がある。specdojo を更新する。 */
  | "unknown-version"
  | "busy";

export class MessageInboxError extends Error {
  constructor(
    readonly code: MessageInboxErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "MessageInboxError";
  }
}

/** 受信箱の場所。`coordinatorRoot` は統括のリポジトリの作業ツリーのどれでもよい。作りはしない。 */
export function messageInboxDirectory(
  coordinatorRoot: string,
  coordinatorProjectId: string,
): string {
  const common = gitOutput(coordinatorRoot, ["rev-parse", "--git-common-dir"]).trim();
  return join(
    resolve(coordinatorRoot, common),
    "specdojo",
    "messages",
    `v${MESSAGE_FORMAT_VERSION}`,
    coordinatorProjectId,
  );
}

/** `<件の ID>-<通し番号>`。 */
export function messageId(threadId: string, seq: number): string {
  return `${threadId}-${String(seq).padStart(4, "0")}`;
}

/** 伝言の ID を件の ID と通し番号に分ける。形が違えば投げる。 */
export function parseMessageId(id: string): { threadId: string; seq: number } {
  const match = /^(.+)-(\d{4,})$/.exec(id);
  const seq = Number(match?.[2]);
  if (!match || !THREAD_ID_RE.test(match[1]) || seq < 1 || messageId(match[1], seq) !== id) {
    throw new MessageInboxError("invalid-id", `Invalid message id: "${id}"`);
  }
  return { threadId: match[1], seq };
}

function threadDirectory(inbox: string, threadId: string): string {
  // 件の ID は引数で渡されるため、パスに使う前に形を確かめる。
  if (!THREAD_ID_RE.test(threadId)) {
    throw new MessageInboxError("invalid-id", `Invalid message thread id: "${threadId}"`);
  }
  return join(inbox, "threads", threadId);
}

function seqFile(seq: number, suffix = ""): string {
  return `${String(seq).padStart(4, "0")}${suffix}.json`;
}

function errorCode(error: unknown): string | undefined {
  return (error as NodeJS.ErrnoException).code;
}

/** `messages` から下のディレクトリを持ち主だけのものにする。ほかの状態と共有する親の権限は変えない。 */
function ensureInboxDirectory(inbox: string, ...children: string[]): string {
  const version = resolve(inbox, "..");
  const messages = resolve(version, "..");
  mkdirSync(resolve(messages, ".."), { recursive: true });
  let current = inbox;
  const directories = [messages, version, inbox];
  for (const child of children) directories.push((current = join(current, child)));
  for (const directory of directories) {
    mkdirSync(directory, { recursive: true, mode: DIRECTORY_MODE });
    if ((statSync(directory).mode & 0o077) !== 0) chmodSync(directory, DIRECTORY_MODE);
  }
  return current;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readRecord<T>(
  path: string,
  parse: (value: Record<string, unknown>) => T | undefined,
): InboxRecord<T> {
  let content: string;
  try {
    content = readFileSync(path, "utf8");
  } catch (error) {
    if (errorCode(error) === "ENOENT") return { state: "missing" };
    throw error;
  }
  let value: unknown;
  try {
    value = JSON.parse(content);
  } catch {
    return { state: "unreadable" };
  }
  if (!isRecord(value) || value.v === undefined) return { state: "unreadable" };
  if (value.v !== MESSAGE_FORMAT_VERSION) return { state: "unknown-version", version: value.v };
  const parsed = parse(value);
  return parsed === undefined ? { state: "unreadable" } : { state: "ok", value: parsed };
}

function temporaryPath(path: string): string {
  return `${path}.${randomUUID()}.tmp`;
}

function serialize(value: unknown): string {
  return `${JSON.stringify(value, null, 2)}\n`;
}

/**
 * 書き切った内容を `path` に置く。既にあれば書かずに false を返す。hard link の使えない場所では排他の
 * 新規作成に替えるため、読む側が書きかけの JSON を見ることがある（`unreadable` として次に回す）。
 */
function publishExclusive(path: string, value: unknown): boolean {
  const content = serialize(value);
  const temporary = temporaryPath(path);
  try {
    writeFileSync(temporary, content, { flag: "wx", mode: FILE_MODE, flush: true });
    try {
      linkSync(temporary, path);
      return true;
    } catch (error) {
      if (errorCode(error) === "EEXIST") return false;
    }
    let descriptor: number;
    try {
      descriptor = openSync(path, "wx", FILE_MODE);
    } catch (error) {
      if (errorCode(error) === "EEXIST") return false;
      throw error;
    }
    let written = false;
    try {
      writeFileSync(descriptor, content, { flush: true });
      written = true;
    } finally {
      closeSync(descriptor);
      // 容量不足などで書き切れなかった自分のファイルが、通し番号を塞がないようにする。
      if (!written) rmSync(path, { force: true });
    }
    return true;
  } finally {
    rmSync(temporary, { force: true });
  }
}

/** 印のファイルを置き換える。伝言には使わない。 */
function replaceMark(path: string, value: unknown): void {
  const temporary = temporaryPath(path);
  try {
    writeFileSync(temporary, serialize(value), { flag: "wx", mode: FILE_MODE, flush: true });
    replaceFile(temporary, path);
  } finally {
    rmSync(temporary, { force: true });
  }
}

/** 印を 1 回だけ付ける。書きかけのまま残った印は置き換える。先に付いていれば false。 */
function placeMark(path: string, current: InboxRecord<unknown>, value: unknown): boolean {
  if (current.state === "missing") return publishExclusive(path, value);
  if (current.state !== "unreadable") return false;
  replaceMark(path, value);
  return true;
}

function isText(value: unknown): value is string {
  return typeof value === "string" && value.trim() !== "";
}

function isUtcTime(value: unknown): value is string {
  return typeof value === "string" && value.endsWith("Z") && !Number.isNaN(Date.parse(value));
}

function isOptionalTextList(value: unknown): value is string[] | undefined {
  return value === undefined || (Array.isArray(value) && value.every(isText));
}

/** 伝言の形の誤り。無ければ undefined。 */
function messageShapeError(value: Record<string, unknown>): string | undefined {
  const { thread_id: threadId, seq, kind, reply_to: replyTo, outcome } = value;
  if (typeof threadId !== "string" || !THREAD_ID_RE.test(threadId)) return "thread_id is invalid";
  if (!Number.isInteger(seq) || (seq as number) < 1) return "seq must be a positive integer";
  if (value.id !== messageId(threadId, seq as number)) return "id does not match thread_id and seq";
  if (kind !== "tell" && kind !== "ask" && kind !== "reply") return "kind is invalid";
  if (!isText(value.from) || !isText(value.to)) return "from and to are required";
  // 個別どうしには送れない。片方は必ず統括になる。
  if ((value.from === COORDINATOR_PARTICIPANT) === (value.to === COORDINATOR_PARTICIPANT)) {
    return `exactly one of from and to must be "${COORDINATOR_PARTICIPANT}"`;
  }
  if (kind === "reply") {
    const target = typeof replyTo === "string" ? Number(replyTo.slice(threadId.length + 1)) : 0;
    if (!(target >= 1 && target < (seq as number)) || replyTo !== messageId(threadId, target)) {
      return "reply_to must be the id of an earlier message in the same thread";
    }
    if (outcome !== "answered" && outcome !== "needs-user" && outcome !== "user-decided") {
      return "a reply requires an outcome";
    }
  } else if (replyTo !== undefined || outcome !== undefined) {
    return "only a reply has reply_to and outcome";
  }
  if (!isOptionalTextList(value.refs) || !isOptionalTextList(value.basis)) {
    return "refs and basis must be arrays of strings";
  }
  if (value.user_record !== undefined && !isText(value.user_record)) return "user_record is empty";
  if (!isUtcTime(value.sent_at)) return "sent_at must be a UTC time";
  if (value.expires_at === undefined ? kind !== "reply" : !isUtcTime(value.expires_at)) {
    return "expires_at must be a UTC time";
  }
  if (typeof value.body !== "string") return "body must be a string";
  return undefined;
}

function readMessage(
  directory: string,
  threadId: string,
  seq: number,
): InboxRecord<OrchestratorMessage> {
  return readRecord(join(directory, seqFile(seq)), (value) =>
    value.id === messageId(threadId, seq) && messageShapeError(value) === undefined
      ? (value as OrchestratorMessage)
      : undefined,
  );
}

function readReadMark(directory: string, seq: number): InboxRecord<MessageReadMark> {
  return readRecord(join(directory, seqFile(seq, ".read")), (value) =>
    isUtcTime(value.read_at) ? (value as MessageReadMark) : undefined,
  );
}

function readClosure(directory: string): InboxRecord<MessageClosure> {
  return readRecord(join(directory, "closed.json"), (value) =>
    isUtcTime(value.closed_at) && isText(value.closed_by) && isText(value.reason)
      ? (value as MessageClosure)
      : undefined,
  );
}

function listDirectory(directory: string): string[] {
  try {
    return readdirSync(directory);
  } catch (error) {
    if (errorCode(error) === "ENOENT") return [];
    throw error;
  }
}

/** 件の今の状態を読む。伝言が 1 つも無い件は undefined。 */
export function readThread(inbox: string, threadId: string): MessageThread | undefined {
  const directory = threadDirectory(inbox, threadId);
  const entries: ThreadEntry[] = [];
  for (const name of listDirectory(directory)) {
    const match = MESSAGE_FILE_RE.exec(name);
    if (!match) continue;
    const seq = Number(match[1]);
    const message = readMessage(directory, threadId, seq);
    if (message.state === "missing") continue;
    entries.push({
      seq,
      id: messageId(threadId, seq),
      message,
      read: readReadMark(directory, seq),
    });
  }
  if (entries.length === 0) return undefined;
  entries.sort((left, right) => left.seq - right.seq);
  return { id: threadId, entries, closed: readClosure(directory) };
}

/** 受信箱のすべての件を ID の順に読む。受信箱がまだ無ければ空。 */
export function readInbox(inbox: string): MessageThread[] {
  return listDirectory(join(inbox, "threads"))
    .filter((name) => THREAD_ID_RE.test(name))
    .sort()
    .flatMap((threadId) => readThread(inbox, threadId) ?? []);
}

/** 新しい版の specdojo が付けた印も既読とみなす。書きかけの印は未読のままにする。 */
export function isReadEntry(entry: ThreadEntry): boolean {
  return entry.read.state === "ok" || entry.read.state === "unknown-version";
}

/** 件の個別の側のラベル。 */
export function managedParticipant(message: Pick<MessageDraft, "from" | "to">): string {
  return message.from === COORDINATOR_PARTICIPANT ? message.to : message.from;
}

function buildMessage(
  threadId: string,
  seq: number,
  draft: MessageDraft,
  now: Date,
): OrchestratorMessage {
  // 値を 1 つずつ写し、決めた項目のほか（実パスなど）が伝言に入らないようにする。
  const message: OrchestratorMessage = {
    v: MESSAGE_FORMAT_VERSION,
    id: messageId(threadId, seq),
    thread_id: threadId,
    seq,
    kind: draft.kind,
    from: draft.from,
    to: draft.to,
    ...(draft.reply_to === undefined ? {} : { reply_to: draft.reply_to }),
    ...(draft.outcome === undefined ? {} : { outcome: draft.outcome }),
    ...(draft.refs === undefined ? {} : { refs: [...draft.refs] }),
    ...(draft.basis === undefined ? {} : { basis: [...draft.basis] }),
    ...(draft.user_record === undefined ? {} : { user_record: draft.user_record }),
    sent_at: now.toISOString(),
    ...(draft.expires_at === undefined ? {} : { expires_at: draft.expires_at }),
    body: draft.body,
  };
  const error = messageShapeError(message);
  if (error) throw new MessageInboxError("invalid-message", `Invalid message: ${error}`);
  return message;
}

/** 新しい件を始め、最初の伝言を置く。件の ID は乱数で作り、project 名を含めない。 */
export function startThread(
  inbox: string,
  draft: MessageDraft,
  now: Date = new Date(),
): OrchestratorMessage {
  for (let attempt = 0; attempt < MAX_APPEND_ATTEMPTS; attempt += 1) {
    const suffix = Array.from(
      { length: 8 },
      () => SHORT_ID_ALPHABET[randomInt(SHORT_ID_ALPHABET.length)],
    ).join("");
    const threadId = `msg-${suffix.toLowerCase()}`;
    const message = buildMessage(threadId, 1, draft, now);
    const directory = ensureInboxDirectory(inbox, "threads", threadId);
    if (publishExclusive(join(directory, seqFile(1)), message)) return message;
  }
  throw new MessageInboxError("busy", "Could not create a new message thread");
}

/** 追記できる状態かを確かめる。`incomplete` だけは、書き終わるのを待てば変わりうる。 */
function appendBlocker(thread: MessageThread): MessageInboxError | undefined {
  const states = [...thread.entries.map(({ message }) => message.state), thread.closed.state];
  if (states.includes("unknown-version")) {
    return new MessageInboxError(
      "unknown-version",
      `Message thread ${thread.id} was written by a newer SpecDojo; update specdojo`,
    );
  }
  if (thread.closed.state === "ok") {
    return new MessageInboxError("thread-closed", `Message thread ${thread.id} is closed`);
  }
  if (states.includes("unreadable")) {
    return new MessageInboxError(
      "incomplete",
      `Message thread ${thread.id} has an incomplete file; retry later, or start a new thread`,
    );
  }
  return undefined;
}

/**
 * 件に伝言を足す。`build` は今の件を見て、上限・期限・二重の返事などを検査してから下書きを返す（送らない
 * ときは投げる）。ほかの側が同じ通し番号を先に取ったら、件を読み直して `build` からやり直す。
 */
export function appendMessage(
  inbox: string,
  threadId: string,
  build: (thread: MessageThread) => MessageDraft,
  now: () => Date = () => new Date(),
): OrchestratorMessage {
  let incomplete = 0;
  for (let attempt = 0; attempt < MAX_APPEND_ATTEMPTS; attempt += 1) {
    const thread = readThread(inbox, threadId);
    if (!thread) {
      throw new MessageInboxError("unknown-thread", `Message thread ${threadId} does not exist`);
    }
    const blocker = appendBlocker(thread);
    if (blocker) {
      if (blocker.code !== "incomplete" || incomplete >= INCOMPLETE_RETRIES) throw blocker;
      incomplete += 1;
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, INCOMPLETE_RETRY_MS);
      continue;
    }
    const draft = build(thread);
    const first = thread.entries[0].message;
    if (first.state === "ok" && managedParticipant(first.value) !== managedParticipant(draft)) {
      throw new MessageInboxError(
        "invalid-message",
        `Message thread ${threadId} belongs to another project`,
      );
    }
    const seq = thread.entries[thread.entries.length - 1].seq + 1;
    const message = buildMessage(threadId, seq, draft, now());
    const directory = ensureInboxDirectory(inbox, "threads", threadId);
    if (publishExclusive(join(directory, seqFile(seq)), message)) return message;
  }
  throw new MessageInboxError("busy", `Message thread ${threadId} is busy; retry later`);
}

/**
 * 既読の印を付ける。付けたら true、先に付いていれば false。読めない伝言と知らない版の伝言は、次に
 * 読めるよう既読にせずに投げる。
 */
export function markMessageRead(inbox: string, id: string, now: Date = new Date()): boolean {
  const { threadId, seq } = parseMessageId(id);
  const directory = threadDirectory(inbox, threadId);
  const message = readMessage(directory, threadId, seq);
  if (message.state === "missing") {
    throw new MessageInboxError("unknown-thread", `Message ${id} does not exist`);
  }
  if (message.state === "unreadable") {
    throw new MessageInboxError("incomplete", `Message ${id} is incomplete; retry later`);
  }
  if (message.state === "unknown-version") {
    throw new MessageInboxError(
      "unknown-version",
      `Message ${id} was written by a newer SpecDojo; update specdojo`,
    );
  }
  const mark: MessageReadMark = { v: MESSAGE_FORMAT_VERSION, read_at: now.toISOString() };
  return placeMark(join(directory, seqFile(seq, ".read")), readReadMark(directory, seq), mark);
}

/** 件を閉じる。閉じたら true、先に閉じられていれば false（先の理由を残す）。 */
export function closeThread(
  inbox: string,
  threadId: string,
  closure: { closedBy: string; reason: string },
  now: Date = new Date(),
): boolean {
  if (!isText(closure.closedBy) || !isText(closure.reason)) {
    throw new MessageInboxError("invalid-message", "Closing a thread requires who and why");
  }
  const directory = threadDirectory(inbox, threadId);
  if (!readThread(inbox, threadId)) {
    throw new MessageInboxError("unknown-thread", `Message thread ${threadId} does not exist`);
  }
  const mark: MessageClosure = {
    v: MESSAGE_FORMAT_VERSION,
    closed_at: now.toISOString(),
    closed_by: closure.closedBy,
    reason: closure.reason,
  };
  return placeMark(join(directory, "closed.json"), readClosure(directory), mark);
}

/**
 * 件が終わった時刻（ミリ秒）。閉じた時刻か、閉じていなければ最後の期限（期限の無い返事は送った時刻）。
 * 書きかけのまま残った伝言は、ファイルの更新の時刻で数える。知らない版の件は決められず undefined。
 */
function threadEndedAt(directory: string, thread: MessageThread): number | undefined {
  const states = [...thread.entries.map(({ message }) => message.state), thread.closed.state];
  if (states.includes("unknown-version")) return undefined;
  if (thread.closed.state === "ok") return Date.parse(thread.closed.value.closed_at);
  return Math.max(
    ...thread.entries.map(({ seq, message }) =>
      message.state === "ok"
        ? Math.max(
            Date.parse(message.value.sent_at),
            Date.parse(message.value.expires_at ?? message.value.sent_at),
          )
        : statSync(join(directory, seqFile(seq))).mtimeMs,
    ),
  );
}

/** `before` より前に終わった件のうち、`include` が true を返すものを消し、その ID を返す。 */
export function pruneThreads(
  inbox: string,
  before: Date,
  include: (thread: MessageThread) => boolean,
  dryRun = false,
): string[] {
  return readInbox(inbox).flatMap((thread) => {
    const directory = threadDirectory(inbox, thread.id);
    const endedAt = threadEndedAt(directory, thread);
    if (endedAt === undefined || endedAt >= before.getTime() || !include(thread)) return [];
    if (!dryRun) rmSync(directory, { recursive: true, force: true });
    return [thread.id];
  });
}

function seenPath(inbox: string, label: string): string {
  return join(inbox, "seen", `${encodeURIComponent(label)}.json`);
}

/** 受信箱を見た時刻を残す。`label` は統括なら `coordinator`、個別なら `manages` のラベル。 */
export function recordInboxSeen(inbox: string, label: string, now: Date = new Date()): void {
  ensureInboxDirectory(inbox, "seen");
  const mark: InboxSeenMark = { v: MESSAGE_FORMAT_VERSION, label, seen_at: now.toISOString() };
  replaceMark(seenPath(inbox, label), mark);
}

export function readInboxSeen(inbox: string, label: string): InboxRecord<InboxSeenMark> {
  return readRecord(seenPath(inbox, label), (value) =>
    value.label === label && isUtcTime(value.seen_at) ? (value as InboxSeenMark) : undefined,
  );
}
