// `orchestrator message` の本体（PJR-92JY）。統括と個別のオーケストレーターが、送る・聞く・返す・読む・
// 一覧・閉じる・消すを行う。書くのは受信箱だけで、登録簿・Git・実行には何も書かない。伝言は承認ではなく、
// どの承認の検査も伝言を見ない。設計は PJR-EYM2。
import { readFileSync } from "node:fs";
import { loadConfig, getOutputLocale, specdojoRootDir } from "../shared/specdojo-config.js";
import { resolveOrchestratorProjectId } from "./launch.js";
import {
  canonicalItemRef,
  MessageAddressError,
  participantLocation,
  resolveMessageRecipient,
  resolveMessageSelf,
  type MessageSelf,
} from "./message-address.js";
import { readBasis, resolveBasis } from "./message-basis.js";
import {
  appendMessage,
  closeThread,
  COORDINATOR_PARTICIPANT,
  isReadEntry,
  managedParticipant,
  markMessageRead,
  parseMessageId,
  pruneThreads,
  readInbox,
  readThread,
  recordInboxSeen,
  startThread,
  type MessageDraft,
  type MessageThread,
  type OrchestratorMessage,
} from "./message-inbox.js";
import { recipientState, type RecipientState } from "./message-presence.js";
import {
  ASK_EXPIRY_MS,
  findLimitedThread,
  isAtRoundLimit,
  isParticipantThread,
  MAX_BODY_LENGTH,
  MAX_ROUNDS,
  MessageNotSentError,
  NEEDS_USER_EXPIRY_MS,
  parseExpiry,
  readableMessages,
  RETENTION_MS,
  TELL_EXPIRY_MS,
  threadQuestions,
} from "./message-rules.js";
import { formatMessage, formatMessageList, formatTime } from "./message-view.js";
import { orchestratorTranslator, type OrchestratorTranslator } from "./messages/index.js";

const MAX_REASON_LENGTH = 500;
const RETENTION_DAYS = RETENTION_MS / 86_400_000;

type ProjectOption = { project?: string };
type BodyOptions = { body?: string; bodyFile?: string };

type Context = {
  self: MessageSelf;
  projectId: string;
  t: OrchestratorTranslator;
};

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function resolveContext(
  opts: ProjectOption,
): Omit<Context, "self"> & { resolve: () => MessageSelf } {
  const rootDir = specdojoRootDir();
  const { config, configPath } = loadConfig(rootDir);
  if (!config) throw new Error(`orchestrator message requires ${configPath}`);
  const projectId = resolveOrchestratorProjectId(config, opts.project, process.env, rootDir);
  if (!projectId) throw new Error(`No project in ${configPath}`);
  return {
    projectId,
    t: orchestratorTranslator(getOutputLocale(config)),
    resolve: () => {
      try {
        return resolveMessageSelf(rootDir, config, projectId);
      } catch (error) {
        if (error instanceof MessageAddressError && error.code === "unreachable") {
          throw new MessageAddressError(
            error.code,
            `${error.message}\nMessages need the coordinator's repository to be visible from here. ` +
              `Use a register item instead`,
          );
        }
        throw error;
      }
    },
  };
}

function requireContext(opts: ProjectOption): Context {
  const { projectId, t, resolve } = resolveContext(opts);
  return { projectId, t, self: resolve() };
}

/** 伝言を使わない project（宣言が無いか、設定が切れている）では `self` が undefined になる。 */
function optionalContext(
  opts: ProjectOption,
): Omit<Context, "self"> & { self: MessageSelf | undefined } {
  const { projectId, t, resolve } = resolveContext(opts);
  try {
    return { projectId, t, self: resolve() };
  } catch (error) {
    if (
      error instanceof MessageAddressError &&
      (error.code === "not-declared" || error.code === "disabled")
    ) {
      return { projectId, t, self: undefined };
    }
    throw error;
  }
}

function readBody(opts: BodyOptions, required: boolean): string {
  if (opts.body !== undefined && opts.bodyFile !== undefined) {
    throw new Error("--body and --body-file cannot be used together");
  }
  let body = opts.body ?? "";
  if (opts.bodyFile !== undefined) {
    try {
      body = new TextDecoder("utf-8", { fatal: true }).decode(readFileSync(opts.bodyFile));
    } catch (error) {
      throw new Error(`Cannot read --body-file ${opts.bodyFile}: ${errorText(error)}`, {
        cause: error,
      });
    }
  }
  body = body.replace(/\s+$/u, "");
  if (required && body === "") throw new Error("A message needs a body: use --body or --body-file");
  const length = [...body].length;
  if (length > MAX_BODY_LENGTH) {
    throw new Error(`The body has ${length} characters; the limit is ${MAX_BODY_LENGTH}`);
  }
  return body;
}

function resolveRefs(self: MessageSelf, values: readonly string[] | undefined): string[] {
  const refs = (values ?? []).map((value) => {
    const ref = canonicalItemRef(self, value);
    if (ref === undefined) {
      throw new Error(`Invalid --ref: "${value}". Use PJR-XXXX or <project>:PJR-XXXX`);
    }
    return ref;
  });
  return [...new Set(refs)];
}

/** 自分の件を読む。無い件とほかの project の件は、同じ誤りにして区別を伝えない。 */
function requireOwnThread(self: MessageSelf, threadId: string): MessageThread {
  const thread = readThread(self.inbox, threadId);
  if (!thread || !isParticipantThread(thread, self.label)) {
    throw new Error(`Message thread ${threadId} does not exist for ${self.label}`);
  }
  return thread;
}

/** 件の相手。統括にとっては件の個別、個別にとっては統括。 */
function threadPeer(self: MessageSelf, thread: MessageThread): string {
  if (self.role === "managed") return COORDINATOR_PARTICIPANT;
  const first = readableMessages(thread)[0];
  if (!first) throw new Error(`Message thread ${thread.id} cannot be read; start a new thread`);
  return managedParticipant(first);
}

function peerState(self: MessageSelf, to: string, now: Date): RecipientState {
  return recipientState(self.inbox, to, participantLocation(self, to)!, now);
}

function formatSent(
  { self, t }: Context,
  message: OrchestratorMessage,
  now: Date,
  rounds?: number,
): string {
  const state = peerState(self, message.to, now);
  const lines = [t("message.sent", { id: message.id, to: message.to })];
  if (message.expires_at !== undefined) {
    lines.push(t("message.deadline", { time: formatTime(message.expires_at) }));
  }
  if (rounds !== undefined) lines.push(t("message.rounds", { used: rounds, max: MAX_ROUNDS }));
  if (state === "attached") lines.push(t("message.recipient.attached"));
  else if (state === "recent") lines.push(t("message.recipient.recent"));
  else lines.push(t("message.recipient.absent"));
  return `${lines.join("\n")}\n`;
}

export type MessageTellOptions = ProjectOption &
  BodyOptions & { to?: string; ref?: string[]; expires?: string };

export function tellMessage(opts: MessageTellOptions): string {
  const expiry = opts.expires === undefined ? TELL_EXPIRY_MS : parseExpiry(opts.expires);
  const body = readBody(opts, true);
  const context = requireContext(opts);
  const { self } = context;
  const to = resolveMessageRecipient(self, opts.to);
  const refs = resolveRefs(self, opts.ref);
  const now = new Date();
  const message = startThread(
    self.inbox,
    {
      kind: "tell",
      from: self.label,
      to,
      ...(refs.length > 0 ? { refs } : {}),
      expires_at: new Date(now.getTime() + expiry).toISOString(),
      body,
    },
    now,
  );
  return formatSent(context, message, now);
}

export type MessageAskOptions = MessageTellOptions & { thread?: string; leave?: boolean };

export function askMessage(opts: MessageAskOptions): string {
  const expiry = opts.expires === undefined ? ASK_EXPIRY_MS : parseExpiry(opts.expires);
  const body = readBody(opts, true);
  const context = requireContext(opts);
  const { self, t } = context;
  const previous = opts.thread === undefined ? undefined : requireOwnThread(self, opts.thread);
  const to = resolveMessageRecipient(
    self,
    opts.to ?? (previous === undefined ? undefined : threadPeer(self, previous)),
  );
  const refs = resolveRefs(self, opts.ref);
  const managedLabel = managedParticipant({ from: self.label, to });

  /** 上限と相手の不在を確かめてから下書きを作る。`thread` は続きを足す件の今の状態。 */
  const build = (thread: MessageThread | undefined, now: Date): MessageDraft => {
    const limited =
      thread && isAtRoundLimit(thread)
        ? thread
        : findLimitedThread(readInbox(self.inbox), managedLabel, refs, thread?.id);
    if (limited) {
      throw new MessageNotSentError(
        t("message.refused.rounds", { id: limited.id, max: MAX_ROUNDS }),
      );
    }
    if (!opts.leave && peerState(self, to, now) === "absent") {
      throw new MessageNotSentError(
        self.role === "managed"
          ? t("message.refused.absentCoordinator")
          : t("message.refused.absentManaged", { to }),
      );
    }
    return {
      kind: "ask",
      from: self.label,
      to,
      ...(refs.length > 0 ? { refs } : {}),
      expires_at: new Date(now.getTime() + expiry).toISOString(),
      body,
    };
  };

  const now = new Date();
  const message =
    previous === undefined
      ? startThread(self.inbox, build(undefined, now), now)
      : appendMessage(
          self.inbox,
          previous.id,
          (thread) => build(thread, now),
          () => now,
        );
  const sent = readThread(self.inbox, message.thread_id);
  return formatSent(context, message, now, sent ? threadQuestions(sent).length : 1);
}

export type MessageReplyOptions = ProjectOption &
  BodyOptions & { id: string; basis?: string[]; needsUser?: boolean };

/** 返せる問いかを確かめる。送る前に 1 回と、書く直前の件の状態でもう 1 回呼ぶ。 */
function requireOpenQuestion(
  { self, t }: Context,
  thread: MessageThread,
  id: string,
  needsUser: boolean,
  now: Date,
): void {
  const question = threadQuestions(thread).find(({ ask }) => ask.id === id);
  if (question?.ask.to !== self.label) {
    throw new Error(`Message ${id} is not a question to ${self.label}`);
  }
  if (question.final) {
    throw new Error(`Question ${id} already has a final reply: ${question.final.id}`);
  }
  if (now.getTime() >= question.deadline) {
    throw new MessageNotSentError(
      t("message.refused.expired", { id, time: formatTime(question.deadline) }),
    );
  }
  // 途中の返事を重ねて期限を延ばし続けられないよう、1 回だけにする。
  if (needsUser && question.needsUser) {
    throw new Error(`Question ${id} is already waiting for the user; send the final reply`);
  }
}

export function replyMessage(opts: MessageReplyOptions): string {
  const needsUser = opts.needsUser === true;
  const given = opts.basis ?? [];
  if (needsUser && given.length > 0) {
    throw new Error("--basis and --needs-user cannot be used together");
  }
  const body = readBody(opts, !needsUser);
  const context = requireContext(opts);
  const { self } = context;
  if (self.role === "coordinator" && !needsUser && given.length === 0) {
    throw new Error(
      "A reply from the coordinator needs --basis <item or document> that records the decision, " +
        "or --needs-user when the user has to decide",
    );
  }
  if (self.role === "managed" && given.length > 0) {
    throw new Error("--basis is only for replies from the coordinator");
  }
  const { threadId } = parseMessageId(opts.id);
  const thread = requireOwnThread(self, threadId);
  requireOpenQuestion(context, thread, opts.id, needsUser, new Date());
  const to = resolveMessageRecipient(self, threadPeer(self, thread));
  const basis = [...new Set(given.map((value) => resolveBasis(self, value)))];

  let now = new Date();
  const message = appendMessage(
    self.inbox,
    threadId,
    (current) => {
      now = new Date();
      requireOpenQuestion(context, current, opts.id, needsUser, now);
      return {
        kind: "reply",
        from: self.label,
        to,
        reply_to: opts.id,
        outcome: needsUser ? "needs-user" : "answered",
        ...(basis.length > 0 ? { basis } : {}),
        ...(needsUser
          ? { expires_at: new Date(now.getTime() + NEEDS_USER_EXPIRY_MS).toISOString() }
          : {}),
        body,
      };
    },
    () => now,
  );
  return formatSent(context, message, now);
}

/** 読めなかった伝言の警告。件の相手が分からないものも含めて知らせる。 */
function unreadableWarnings(
  t: OrchestratorTranslator,
  threads: readonly MessageThread[],
  label: string,
): string {
  return threads
    .filter((thread) => isParticipantThread(thread, label) || readableMessages(thread).length === 0)
    .flatMap((thread) =>
      thread.entries.flatMap(({ id, message }) => {
        if (message.state === "unreadable") return [`${t("message.warn.incomplete", { id })}\n`];
        if (message.state === "unknown-version") return [`${t("message.warn.version", { id })}\n`];
        return [];
      }),
    )
    .join("");
}

/**
 * 出す文と、出し終えた後に呼ぶ `finish`（印を付け、古い件を消し、警告を返す）。出す前に落ちたら未読の
 * まま残るよう、印を付けるのは呼ぶ側が `output` を出し終えてからにする。
 */
export type InboxReading = { output: string; warnings: string; finish: () => string };

/** 受信箱に書けない環境（読み取りだけの sandbox など）でも、読めたことは失敗にしない。 */
function writeMarks(t: OrchestratorTranslator, write: () => void): string {
  try {
    write();
    return "";
  } catch (error) {
    return `${t("message.warn.notMarked", { reason: errorText(error) })}\n`;
  }
}

function pruneOwnThreads(self: MessageSelf, now: Date, dryRun = false): string[] {
  return pruneThreads(
    self.inbox,
    new Date(now.getTime() - RETENTION_MS),
    (thread) => isParticipantThread(thread, self.label),
    dryRun,
  );
}

export type MessageReadOptions = ProjectOption & { id?: string };

export function readMessages(opts: MessageReadOptions): InboxReading {
  const { projectId, self, t } = optionalContext(opts);
  if (!self) {
    return { output: `${t("message.read.none")}\n`, warnings: "", finish: () => "" };
  }
  const now = new Date();
  let selected: { thread: MessageThread; message: OrchestratorMessage }[];
  let warnings = "";
  if (opts.id === undefined) {
    const threads = readInbox(self.inbox);
    warnings = unreadableWarnings(t, threads, self.label);
    selected = threads
      .flatMap((thread) =>
        thread.entries.flatMap((entry) =>
          entry.message.state === "ok" &&
          entry.message.value.to === self.label &&
          !isReadEntry(entry)
            ? [{ thread, message: entry.message.value }]
            : [],
        ),
      )
      .sort((left, right) => Date.parse(left.message.sent_at) - Date.parse(right.message.sent_at));
  } else {
    const { threadId } = parseMessageId(opts.id);
    const thread = requireOwnThread(self, threadId);
    const message = readableMessages(thread).find(({ id }) => id === opts.id);
    if (!message) {
      throw new Error(
        `${unreadableWarnings(t, [thread], self.label)}Message ${opts.id} cannot be read`,
      );
    }
    selected = [{ thread, message }];
  }

  const blocks: string[] = [];
  if (selected.length === 0) blocks.push(t("message.read.none"));
  else {
    blocks.push(
      [
        t("message.read.notice", { count: selected.length }),
        ...(self.role === "managed" && self.label !== projectId
          ? [t("message.read.refNames", { label: self.label })]
          : []),
      ].join("\n"),
      ...selected.map(({ thread, message }) => {
        const basis = (message.basis ?? []).map((ref) => readBasis(self, ref, message.sent_at));
        return formatMessage(t, thread, message, basis, now);
      }),
    );
  }
  return {
    output: `${blocks.join("\n\n")}\n`,
    warnings,
    finish: () =>
      writeMarks(t, () => {
        for (const { message } of selected) {
          if (message.to === self.label) markMessageRead(self.inbox, message.id, now);
        }
        recordInboxSeen(self.inbox, self.label, now);
        pruneOwnThreads(self, now);
      }),
  };
}

export function listMessages(opts: ProjectOption): InboxReading {
  const { self, t } = optionalContext(opts);
  if (!self) return { output: `${t("message.list.none")}\n`, warnings: "", finish: () => "" };
  const now = new Date();
  const threads = readInbox(self.inbox);
  const own = threads.filter((thread) => isParticipantThread(thread, self.label));
  return {
    output: `${formatMessageList(t, own, self.label, now)}\n`,
    warnings: unreadableWarnings(t, threads, self.label),
    finish: () => writeMarks(t, () => recordInboxSeen(self.inbox, self.label, now)),
  };
}

export type MessageCloseOptions = ProjectOption & { thread: string; reason: string };

export function closeMessageThread(opts: MessageCloseOptions): string {
  const reason = opts.reason.replace(/\s+/gu, " ").trim();
  if (reason === "") throw new Error("--reason must not be empty");
  if ([...reason].length > MAX_REASON_LENGTH) {
    throw new Error(`--reason is longer than ${MAX_REASON_LENGTH} characters`);
  }
  const { self, t } = requireContext(opts);
  const thread = requireOwnThread(self, opts.thread);
  const closed = closeThread(self.inbox, thread.id, { closedBy: self.label, reason }, new Date());
  return `${t(closed ? "message.closed" : "message.alreadyClosed", { id: thread.id })}\n`;
}

export type MessagePruneOptions = ProjectOption & { dryRun?: boolean };

export function pruneMessages(opts: MessagePruneOptions): string {
  const { self, t } = optionalContext(opts);
  const dryRun = opts.dryRun === true;
  const ids = self ? pruneOwnThreads(self, new Date(), dryRun) : [];
  const values = { count: ids.length, days: RETENTION_DAYS };
  return [
    dryRun ? t("message.pruneDryRun", values) : t("message.pruned", values),
    ...ids.map((id) => `- ${id}`),
    "",
  ].join("\n");
}
