import { DEFAULT_OUTPUT_LOCALE, type OutputLocale } from "../shared/output-locale.js";
import { registerTranslator } from "./messages/index.js";

// PJR-797D: 登録簿の記帳の commit の題名を、記録の操作（`start <題名>`）でなく起きたこと
// （`着手: <題名>`）で書く。本文には状態の変化・理由・`Refs:` を入れ、個票を開かなくても
// 何が変わったかを読めるようにする。題名の形に頼らず記帳を見分けられるよう、本文に
// `Register-Event:` の行を残す。

/** Body line that marks a register bookkeeping commit and names its event. */
export const REGISTER_EVENT_TRAILER = "Register-Event";

/** commitlint の header-max-length・body-max-line-length（どちらも 100）に合わせる。 */
export const REGISTER_COMMIT_LINE_MAX = 100;

/** 題名を持つ記帳の出来事。`run-*` は `exec run --register` がまとめて記帳するもの。 */
export type RegisterCommitEvent =
  | "start"
  | "review"
  | "wait"
  | "close"
  | "decide"
  | "reject"
  | "defer"
  | "reopen"
  | "run-review"
  | "run-wait";

// 題名は `着手: <題名>` のように、起きたことを先頭に置く。項目の題名は文で終わることが多く、
// 後ろに述語を続けると文としてつながらないためである。文は register の文の表（日英）に置く。
const SUBJECT_KEYS = {
  start: "commit.start",
  review: "commit.review",
  wait: "commit.wait",
  close: "commit.close",
  decide: "commit.decide",
  reject: "commit.reject",
  defer: "commit.defer",
  reopen: "commit.reopen",
  "run-review": "commit.runReview",
  "run-wait": "commit.runWait",
} as const satisfies Record<RegisterCommitEvent, string>;

const TRANSITION_COMMANDS = new Set([
  "start",
  "review",
  "wait",
  "close",
  "reject",
  "defer",
  "reopen",
]);

/** The event of a `register <command>` transition, or undefined for other commands. */
export function registerCommitEventOf(
  command: string,
  toStatus?: string,
): RegisterCommitEvent | undefined {
  if (!TRANSITION_COMMANDS.has(command)) return undefined;
  if (command === "close" && toStatus === "decided") return "decide";
  return command as RegisterCommitEvent;
}

function flat(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

// UTF-16 の長さ（commitlint と同じ数え方）で切る。サロゲートの組は割らない。
function truncate(text: string, limit: number): string {
  if (text.length <= limit) return text;
  if (limit <= 1) return "…".slice(0, Math.max(0, limit));
  let kept = "";
  for (const char of text) {
    if (kept.length + char.length > limit - 1) break;
    kept += char;
  }
  return `${kept.trimEnd()}…`;
}

/** Subject that leads with what happened to the item; a long title is cut at its end. */
export function registerEventSubject(params: {
  id: string;
  title: string;
  event: RegisterCommitEvent;
  locale?: OutputLocale;
  /** Conventional Commits type (`docs` for register transitions, `exec` for runner commits). */
  type?: string;
}): string {
  const translate = registerTranslator(params.locale ?? DEFAULT_OUTPUT_LOCALE);
  const key = SUBJECT_KEYS[params.event];
  const prefix = `${params.type ?? "docs"}(register ${params.id}): `;
  const room = REGISTER_COMMIT_LINE_MAX - prefix.length - translate(key, { title: "" }).length;
  // 題名の無い項目でも、ID で何の項目かが分かる題名にする。
  const title = truncate(flat(params.title) || params.id, Math.max(1, room));
  return `${prefix}${translate(key, { title })}`;
}

function wrapLine(line: string): string[] {
  const lines: string[] = [];
  let rest = line;
  while (rest.length > REGISTER_COMMIT_LINE_MAX) {
    let cut = 0;
    for (const char of rest) {
      if (cut + char.length > REGISTER_COMMIT_LINE_MAX) break;
      cut += char.length;
    }
    const space = rest.lastIndexOf(" ", cut);
    const at = space > 0 ? space : cut;
    lines.push(rest.slice(0, at).trimEnd());
    rest = rest.slice(at).trimStart();
  }
  if (rest !== "") lines.push(rest);
  return lines;
}

const SUMMARY_MAX_LENGTH = 1200;

/**
 * Free text (an executor's final message, a waiting reason) as commit body paragraphs: control
 * characters and `Refs:` / `Register-Event:` lines are dropped, long lines are wrapped, and the
 * whole is capped so the body stays a summary. Returns "" when nothing remains.
 */
export function formatCommitSummary(
  text: string | undefined,
  maxLength = SUMMARY_MAX_LENGTH,
): string {
  if (!text) return "";
  const lines = text
    .replace(/\r\n?/gu, "\n")
    .replace(/\t/gu, "  ")
    .replace(/[^\n\P{Cc}]/gu, "")
    .split("\n")
    .map((line) => line.trimEnd())
    .filter((line) => !/^\s*(?:Refs|Register-Event):/iu.test(line));
  const out: string[] = [];
  for (const line of lines) {
    if (line === "" && (out.length === 0 || out.at(-1) === "")) continue;
    out.push(...(line === "" ? [""] : wrapLine(line)));
  }
  while (out.at(-1) === "") out.pop();
  const joined = out.join("\n");
  if (joined.length <= maxLength) return joined;
  const kept: string[] = [];
  let length = 0;
  for (const line of out) {
    if (length + line.length + 1 > maxLength - 1) break;
    kept.push(line);
    length += line.length + 1;
  }
  while (kept.at(-1) === "") kept.pop();
  return [...kept, "…"].join("\n");
}

function trailerLine(key: string, value: string): string {
  return truncate(`${key}: ${flat(value)}`, REGISTER_COMMIT_LINE_MAX);
}

/** `Refs: <project-id>:<item-id>`; without a project id the item id alone. */
export function registerRefsLine(projectId: string | undefined, id: string): string {
  return `Refs: ${projectId ? `${projectId}:` : ""}${id}`;
}

/**
 * Body of a register bookkeeping commit: an optional summary, then the status change, the reason,
 * the event marker, and `Refs:`.
 */
export function registerEventBody(params: {
  projectId?: string;
  id: string;
  /** Recorded register event (`start`, `review`, `wait`, `close`, ...). */
  event: string;
  from?: string;
  to?: string;
  reason?: string;
  summary?: string;
}): string {
  const summary = formatCommitSummary(params.summary);
  const trailers = [
    ...(params.from && params.to ? [trailerLine("Status", `${params.from} → ${params.to}`)] : []),
    ...(params.reason && flat(params.reason) ? [trailerLine("Reason", params.reason)] : []),
    `${REGISTER_EVENT_TRAILER}: ${params.event}`,
    registerRefsLine(params.projectId, params.id),
  ];
  return [...(summary ? [summary, ""] : []), ...trailers].join("\n");
}

/** Full message (subject, blank line, body) of a single-item register bookkeeping commit. */
export function registerEventMessage(params: {
  projectId?: string;
  id: string;
  title: string;
  event: RegisterCommitEvent;
  /** Recorded register event; defaults to the event with any `run-` prefix removed. */
  recordedEvent?: string;
  locale?: OutputLocale;
  type?: string;
  from?: string;
  to?: string;
  reason?: string;
  summary?: string;
}): string {
  const recorded = params.recordedEvent ?? params.event.replace(/^run-/, "");
  const subject = registerEventSubject(params);
  const body = registerEventBody({ ...params, event: recorded === "decide" ? "close" : recorded });
  return `${subject}\n\n${body}`;
}

/** True when a commit body carries the marker of a register bookkeeping commit. */
export function hasRegisterEventTrailer(body: string): boolean {
  return body.split(/\r?\n/).some((line) => line.startsWith(`${REGISTER_EVENT_TRAILER}: `));
}
