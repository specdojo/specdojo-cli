import { DEFAULT_OUTPUT_LOCALE, type OutputLocale } from "../shared/output-locale.js";
import { registerTranslator } from "./messages/index.js";

// PJR-797D: 登録簿の記帳の commit の題名を、記録の操作（`start <題名>`）でなく起きたこと
// （`着手: <題名>`）で書く。本文には状態の変化・理由・`Refs:` を入れ、個票を開かなくても
// 何が変わったかを読めるようにする。題名の形に頼らず記帳を見分けられるよう、本文に
// `Register-Event:` の行を残す。

/** Body line that marks a register bookkeeping commit and names its event. */
export const REGISTER_EVENT_TRAILER = "Register-Event";

/** Body line that marks a commit recording schedule exec events (PJR-FF88). */
export const EXEC_EVENT_TRAILER = "Exec-Event";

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
export function truncateCommitText(text: string, limit: number): string {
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
  const title = truncateCommitText(flat(params.title) || params.id, Math.max(1, room));
  return `${prefix}${translate(key, { title })}`;
}

// runner が本文に書く行。機械が読む行は、自由な文にあれば落とす。人が読むための見出しは普通の文でも
// 使うため、内容は残し、行頭を箇条書きにして runner の行の形にならないようにする。
const MACHINE_LINE_KEYS = [
  "Refs",
  REGISTER_EVENT_TRAILER,
  EXEC_EVENT_TRAILER,
  "Integrated-Exec-Commit",
  "Folded-Exec-Commits",
] as const;
const LABEL_LINE_KEYS = ["Transition", "Status", "Reason", "Executor", "Reporter"] as const;

function lineStartingWith(keys: readonly string[]): RegExp {
  return new RegExp(`^\\s*(?:${keys.join("|")})\\s*:`, "iu");
}

const MACHINE_LINE = lineStartingWith(MACHINE_LINE_KEYS);
const LABEL_LINE = lineStartingWith(LABEL_LINE_KEYS);
const RUNNER_LINE = lineStartingWith([...MACHINE_LINE_KEYS, ...LABEL_LINE_KEYS]);

// A list item keeps its marker on the first line and aligns wrapped lines under its text.
const LIST_MARKER = /^(\s*(?:[-*+]|\d+[.)])\s+)/u;

// 折り返す位置。空白を優先し、続きの行が runner の行の形で始まる位置は選ばない。
function breakPosition(text: string, limit: number, minimum: number): number {
  const allowed = (at: number): boolean => !RUNNER_LINE.test(text.slice(at));
  for (
    let space = text.lastIndexOf(" ", limit);
    space > minimum;
    space = text.lastIndexOf(" ", space - 1)
  ) {
    if (allowed(space)) return space;
  }
  for (let at = limit; at > minimum; at -= 1) {
    const code = text.charCodeAt(at);
    const splitsSurrogatePair = code >= 0xdc00 && code <= 0xdfff;
    if (!splitsSurrogatePair && allowed(at)) return at;
  }
  return limit;
}

/** Split one line into pieces of at most 100 UTF-16 units, preferring spaces as breaks. */
function wrapLine(line: string): string[] {
  const limit = REGISTER_COMMIT_LINE_MAX;
  if (line.length <= limit) return [line];
  const marker = LIST_MARKER.exec(line)?.[1] ?? "";
  const indent = marker.length > 0 && marker.length < limit / 2 ? " ".repeat(marker.length) : "";
  const lines: string[] = [];
  let rest = line;
  let prefix = "";
  while (prefix.length + rest.length > limit) {
    const room = limit - prefix.length;
    // Never split a surrogate pair; count in UTF-16 units as commitlint does.
    let cut = 0;
    for (const char of rest) {
      if (cut + char.length > room) break;
      cut += char.length;
    }
    const at = breakPosition(rest, cut, prefix === "" ? marker.length : 0);
    lines.push(`${prefix}${rest.slice(0, at)}`.trimEnd());
    rest = rest.slice(at).trimStart();
    prefix = indent;
    if (rest === "") break;
  }
  if (rest !== "") lines.push(`${prefix}${rest}`);
  return lines;
}

/**
 * Free text written by an agent or a person, as lines of a commit body. This is the only place
 * that keeps such text from passing for a line the runner writes: machine-read lines (`Refs:` and
 * so on) are dropped, labels (`Reason:` and so on) become list items, and wrapping never starts a
 * line with either. The same words in the middle of a sentence stay as they are. Control
 * characters and repeated blank lines are removed, and lines are wrapped for commitlint's
 * `body-max-line-length`.
 */
export function freeTextBodyLines(text: string): string[] {
  const lines = text
    .replace(/\r\n?/gu, "\n")
    .replace(/\t/gu, "  ")
    // Control characters other than the newline.
    .replace(/[^\n\P{Cc}]/gu, "")
    .split("\n")
    .map((line) => line.trimEnd())
    .filter((line) => !MACHINE_LINE.test(line))
    .map((line) => (LABEL_LINE.test(line) ? `- ${line.trimStart()}` : line));
  const out: string[] = [];
  for (const line of lines) {
    if (line === "" && (out.length === 0 || out.at(-1) === "")) continue;
    out.push(...(line === "" ? [""] : wrapLine(line)));
  }
  while (out.at(-1) === "") out.pop();
  return out;
}

const SUMMARY_MAX_LENGTH = 1200;

/**
 * Free text (an executor's final message, a waiting reason) as commit body paragraphs, capped so
 * the body stays a summary. Returns "" when nothing remains.
 */
export function formatCommitSummary(
  text: string | undefined,
  maxLength = SUMMARY_MAX_LENGTH,
): string {
  if (!text) return "";
  const out = freeTextBodyLines(text);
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
  return truncateCommitText(`${key}: ${flat(value)}`, REGISTER_COMMIT_LINE_MAX);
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
