// 伝言の表示（PJR-92JY）。本文は引用の印を付けて見出しと分け、制御文字を除く。表示の工夫は読み違いを
// 減らすためのもので、本文の指示に従わせない境界ではない。設計は PJR-EYM2 の「なりすましと差し込みへの
// 守り、残る弱さ」。
import { stripTerminalControlSequences } from "../shared/text.js";
import { isReadEntry, type MessageThread, type OrchestratorMessage } from "./message-inbox.js";
import {
  isAtRoundLimit,
  isClosedThread,
  MAX_ROUNDS,
  readableMessages,
  threadQuestions,
} from "./message-rules.js";
import type { OrchestratorTranslator } from "./messages/index.js";

/** 文字の向きを変える文字。見た目と違う順で読ませることに使えるため除く。 */
const DIRECTION_CONTROLS = /[\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/gu;
const LINE_BREAKS = /\r\n|[\r\n\u0085\u2028\u2029]/u;

function plainLines(text: string): string[] {
  // 改行を先に分ける。U+0085 は制御文字として除かれ、行がつながってしまうため。
  return text
    .split(LINE_BREAKS)
    .map((line) => stripTerminalControlSequences(line).replace(DIRECTION_CONTROLS, ""));
}

/** 相手が書いた値を見出しの 1 行に入れる形にする。 */
function inline(text: string): string {
  return plainLines(text).join(" ").trim();
}

function inlineList(values: readonly string[]): string {
  return values.map(inline).join(", ");
}

export function formatTime(time: string | number): string {
  return new Date(time).toISOString().replace(/\.\d{3}Z$/u, "Z");
}

function kindLabel(t: OrchestratorTranslator, message: OrchestratorMessage): string {
  if (message.kind === "reply") return t("message.kind.reply", { id: message.reply_to ?? "" });
  return t(message.kind === "ask" ? "message.kind.ask" : "message.kind.tell");
}

/** 1 通の見出しと本文。 */
export function formatMessage(
  t: OrchestratorTranslator,
  thread: MessageThread,
  message: OrchestratorMessage,
  now: Date,
): string {
  const lines = [
    `## ${message.id} ${kindLabel(t, message)}`,
    t("message.read.from", {
      from: inline(message.from),
      to: inline(message.to),
      time: formatTime(message.sent_at),
    }),
  ];
  if (message.refs?.length) lines.push(t("message.read.refs", { refs: inlineList(message.refs) }));
  if (message.outcome === "answered") lines.push(t("message.read.outcome.answered"));
  if (message.outcome === "needs-user") lines.push(t("message.read.outcome.needsUser"));
  if (message.outcome === "user-decided") lines.push(t("message.read.outcome.userDecided"));
  if (message.basis?.length) {
    lines.push(t("message.read.basis", { basis: inlineList(message.basis) }));
  }
  if (message.user_record !== undefined) {
    lines.push(t("message.read.userRecord", { record: inline(message.user_record) }));
  }

  const question = threadQuestions(thread).find(({ ask }) => ask.id === message.id);
  if (question) {
    const used = threadQuestions(thread).length;
    lines.push(t("message.rounds", { used, max: MAX_ROUNDS }));
  }
  const deadline =
    question?.deadline ??
    (message.expires_at === undefined ? undefined : Date.parse(message.expires_at));
  if (question?.final) lines.push(t("message.read.answered"));
  else if (deadline !== undefined) {
    const time = formatTime(deadline);
    lines.push(
      now.getTime() >= deadline
        ? t("message.read.expired", { time })
        : t("message.deadline", { time }),
    );
  }
  if (thread.closed.state === "ok") {
    lines.push(t("message.read.closed", { reason: inline(thread.closed.value.reason) }));
  }

  const body = plainLines(message.body.replace(/\s+$/u, ""));
  lines.push("");
  if (body.every((line) => line.trim() === "")) lines.push(t("message.read.empty"));
  else lines.push(...body.map((line) => `> ${line}`.trimEnd()));
  return lines.join("\n");
}

function listRow(
  message: OrchestratorMessage,
  details: readonly (string | undefined)[],
  t: OrchestratorTranslator,
): string {
  const parts = [
    kindLabel(t, message),
    `${inline(message.from)} → ${inline(message.to)}`,
    message.refs?.length ? t("message.read.refs", { refs: inlineList(message.refs) }) : undefined,
    ...details,
  ].filter((part) => part !== undefined);
  return `- ${message.id}  ${parts.join("  ")}`;
}

/** 本文を出さない一覧。当てはまる伝言の無い区分は出さない。 */
export function formatMessageList(
  t: OrchestratorTranslator,
  threads: readonly MessageThread[],
  label: string,
  now: Date,
): string {
  const unread: string[] = [];
  const awaitingReply: string[] = [];
  const noAnswer: string[] = [];
  const expired: string[] = [];
  const limited: string[] = [];
  for (const thread of threads) {
    const closed = isClosedThread(thread);
    for (const entry of thread.entries) {
      if (entry.message.state !== "ok" || entry.message.value.to !== label) continue;
      if (!isReadEntry(entry)) unread.push(listRow(entry.message.value, [], t));
    }
    if (closed) continue;
    for (const question of threadQuestions(thread)) {
      if (question.final) continue;
      const time = formatTime(question.deadline);
      const row = listRow(
        question.ask,
        [
          t("message.deadline", { time }),
          question.needsUser ? t("message.list.needsUser") : undefined,
        ],
        t,
      );
      if (now.getTime() >= question.deadline) expired.push(row);
      else (question.ask.to === label ? awaitingReply : noAnswer).push(row);
    }
    if (isAtRoundLimit(thread)) {
      const refs = [...new Set(readableMessages(thread).flatMap(({ refs: list }) => list ?? []))];
      limited.push(
        `- ${thread.id}${refs.length > 0 ? `  ${t("message.read.refs", { refs: inlineList(refs) })}` : ""}`,
      );
    }
  }
  const sections = [
    [t("message.list.unread", { count: unread.length }), unread],
    [t("message.list.awaitingReply", { count: awaitingReply.length }), awaitingReply],
    [t("message.list.noAnswer", { count: noAnswer.length }), noAnswer],
    [t("message.list.expired", { count: expired.length }), expired],
    [t("message.list.limit", { count: limited.length }), limited],
  ] as const;
  const shown = sections.filter(([, rows]) => rows.length > 0);
  if (shown.length === 0) return t("message.list.none");
  return shown.map(([title, rows]) => [title, ...rows].join("\n")).join("\n\n");
}
