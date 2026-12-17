import type { AgentProvider } from "../shared/specdojo-config.js";
import type { CurrentState, StateSnapshot } from "./types.js";
import {
  registeredRecordPathRoots,
  resolveRecordPath,
  type RecordPathRoots,
} from "../shared/record-paths.js";

export type AgentLimitKind =
  "rate_limit" | "session_limit" | "quota_exhausted" | "overloaded" | "timeout" | "oom";

export type AgentLimitSignal = {
  availability_state: "limited" | "transient_failure";
  retryable: boolean;
  auto_resume: boolean;
  provider?: AgentProvider;
  kind: AgentLimitKind;
  raw_message: string;
  observed_at: string;
  resume_at?: string;
  resume_source?: "provider_reset" | "retry_after" | "cooldown_policy";
};

export type DeferredLimitTask = {
  taskId: string;
  actor: string;
  provider?: AgentProvider;
  kind: AgentLimitKind;
  resumeAt: string;
  attempts: number;
  worktree?: string;
};

const RAW_MESSAGE_MAX_LENGTH = 500;

function limitKind(output: string): AgentLimitKind {
  const lower = output.toLowerCase();
  if (
    /\b(weekly|monthly|usage)\s+limit\b/.test(lower) ||
    lower.includes("quota exhausted") ||
    lower.includes("quota exceeded") ||
    lower.includes("premium request")
  ) {
    return "quota_exhausted";
  }
  if (lower.includes("session limit") || lower.includes("5-hour limit")) return "session_limit";
  if (lower.includes("overloaded") || lower.includes("over capacity")) return "overloaded";
  if (lower.includes("timeout") || lower.includes("timed out")) return "timeout";
  if (lower.includes("out of memory") || /\boom\b/.test(lower)) return "oom";
  return "rate_limit";
}

function outputLines(output: string): string[] {
  return output
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

function diagnosticLine(output: string, kind: AgentLimitKind): string {
  const patterns: Record<AgentLimitKind, RegExp> = {
    rate_limit: /rate limit|too many requests|\b429\b|retry.after/i,
    session_limit: /session limit|5-hour limit/i,
    quota_exhausted: /weekly limit|monthly limit|usage limit|quota|premium request/i,
    overloaded: /overloaded|over capacity/i,
    timeout: /timeout|timed out/i,
    oom: /out of memory|\boom\b/i,
  };
  const lines = outputLines(output);
  // The provider prints its limit notice at the end; earlier matches can be transcript echoes.
  const matched =
    [...lines].reverse().find((line) => patterns[kind].test(line)) ??
    lines.at(-1) ??
    "limit reached";
  return matched.length > RAW_MESSAGE_MAX_LENGTH
    ? `${matched.slice(0, RAW_MESSAGE_MAX_LENGTH)}…`
    : matched;
}

// An IANA zone such as "Asia/Tokyo", read at the observed time. Without this the offset fell back
// to the process-local zone, which is only right when the host runs in that zone.
function ianaZoneOffsetMinutes(zone: string, at: Date): number | undefined {
  let name: string | undefined;
  try {
    name = new Intl.DateTimeFormat("en-US", { timeZone: zone, timeZoneName: "longOffset" })
      .formatToParts(at)
      .find((part) => part.type === "timeZoneName")?.value;
  } catch (error) {
    if (error instanceof RangeError) return undefined; // not a zone name
    throw error;
  }
  if (name === "GMT") return 0;
  const match = name?.match(/^GMT([+-])(\d{2}):(\d{2})$/);
  if (!match) return undefined;
  const sign = match[1] === "+" ? 1 : -1;
  return sign * (Number.parseInt(match[2], 10) * 60 + Number.parseInt(match[3], 10));
}

function timezoneOffsetMinutes(token: string | undefined, at: Date): number | undefined {
  if (!token) return undefined;
  const normalized = token.trim().toUpperCase();
  if (normalized === "UTC" || normalized === "GMT" || normalized === "Z") return 0;
  if (normalized === "JST") return 9 * 60;
  const match = normalized.match(/^(?:UTC|GMT)?([+-])(\d{1,2})(?::?(\d{2}))?$/);
  if (!match) return token.includes("/") ? ianaZoneOffsetMinutes(token.trim(), at) : undefined;
  const hours = Number.parseInt(match[2], 10);
  const minutes = Number.parseInt(match[3] ?? "0", 10);
  if (hours > 23 || minutes > 59) return undefined;
  const sign = match[1] === "+" ? 1 : -1;
  return sign * (hours * 60 + minutes);
}

const WEEKDAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
const MONTHS = "jan feb mar apr may jun jul aug sep oct nov dec".split(" ");
// A month and day carry no year. Anything further out than this is a past date, not a reset.
const MAX_DATED_RESET_MS = 60 * 24 * 60 * 60_000;

// "resets Mon 12:00am" or "resets Dec 22, 3pm": the first such moment after the observed time.
// The offset is read again at the candidate, because a daylight saving change can fall in between.
function nextDatedTimeUtc(
  observedAt: Date,
  day: { weekday: string } | { month: string; date: number },
  hour: number,
  minute: number,
  offsetAt: (at: Date) => number,
): Date | undefined {
  const offsetNow = offsetAt(observedAt);
  const localNow = new Date(observedAt.getTime() + offsetNow * 60_000);
  const year = localNow.getUTCFullYear();
  const at = (candidateYear: number, month: number, date: number): Date => {
    const local = Date.UTC(candidateYear, month, date, hour, minute);
    return new Date(local - offsetAt(new Date(local - offsetNow * 60_000)) * 60_000);
  };
  if ("weekday" in day) {
    const ahead = (WEEKDAYS.indexOf(day.weekday.toLowerCase()) - localNow.getUTCDay() + 7) % 7;
    const inDays = (days: number): Date =>
      at(year, localNow.getUTCMonth(), localNow.getUTCDate() + days);
    const candidate = inDays(ahead);
    return candidate > observedAt ? candidate : inDays(ahead + 7);
  }
  const month = MONTHS.indexOf(day.month.toLowerCase());
  for (const candidateYear of [year, year + 1]) {
    if (new Date(Date.UTC(candidateYear, month, day.date)).getUTCDate() !== day.date) continue;
    const candidate = at(candidateYear, month, day.date);
    if (candidate <= observedAt) continue;
    const ahead = candidate.getTime() - observedAt.getTime();
    return ahead <= MAX_DATED_RESET_MS ? candidate : undefined;
  }
  return undefined;
}

function nextTimeOfDayUtc(
  observedAt: Date,
  hour: number,
  minute: number,
  offsetMinutes: number,
): Date {
  const localNow = new Date(observedAt.getTime() + offsetMinutes * 60_000);
  let candidateMs =
    Date.UTC(
      localNow.getUTCFullYear(),
      localNow.getUTCMonth(),
      localNow.getUTCDate(),
      hour,
      minute,
    ) -
    offsetMinutes * 60_000;
  if (candidateMs <= observedAt.getTime()) candidateMs += 24 * 60 * 60_000;
  return new Date(candidateMs);
}

function parseRetryAfter(output: string, observedAt: Date): Date | undefined {
  const seconds = output.match(/retry-after\s*[:=]\s*(\d+(?:\.\d+)?)\s*(?:seconds?|secs?|s)?\b/i);
  if (seconds) {
    return new Date(observedAt.getTime() + Number.parseFloat(seconds[1]) * 1000);
  }

  const duration = output.match(
    /(?:retry|try)\s+again\s+(?:after|in)\s+(\d+(?:\.\d+)?)\s*(seconds?|secs?|s|minutes?|mins?|m|hours?|hrs?|h)\b/i,
  );
  if (duration) {
    const value = Number.parseFloat(duration[1]);
    const unit = duration[2].toLowerCase();
    const multiplier = unit.startsWith("h") ? 3_600_000 : unit.startsWith("m") ? 60_000 : 1000;
    return new Date(observedAt.getTime() + value * multiplier);
  }

  const httpDate = output.match(/retry-after\s*[:=]\s*([^\r\n]+)/i)?.[1]?.trim();
  if (httpDate) {
    const parsed = new Date(httpDate);
    if (!Number.isNaN(parsed.getTime()) && parsed > observedAt) return parsed;
  }
  return undefined;
}

function parseProviderReset(output: string, observedAt: Date): Date | undefined {
  const explicit = output.match(
    /(?:resets?|reset(?:s)?\s+at)\s+((?:20\d{2}-\d{2}-\d{2})[t\s]\d{1,2}:\d{2}(?::\d{2})?(?:\.\d+)?(?:z|[+-]\d{2}:?\d{2}|\s+(?:utc|gmt|jst)))\b/i,
  );
  if (explicit) {
    const text = explicit[1].replace(/\s+(UTC|GMT)$/i, "Z").replace(/\s+JST$/i, "+09:00");
    const parsed = new Date(text);
    if (!Number.isNaN(parsed.getTime()) && parsed > observedAt) return parsed;
  }

  // Antigravity reports a relative reset such as "Resets in 4h36m50s".
  const relative = output.match(/\bresets?\s+in\s+(\d+\s*[dhms](?:\s*\d+\s*[dhms])*)\b/i);
  if (relative) {
    const unitMilliseconds: Record<string, number> = {
      d: 86_400_000,
      h: 3_600_000,
      m: 60_000,
      s: 1000,
    };
    let totalMilliseconds = 0;
    for (const part of relative[1].matchAll(/(\d+)\s*([dhms])/gi)) {
      totalMilliseconds += Number.parseInt(part[1], 10) * unitMilliseconds[part[2].toLowerCase()];
    }
    if (totalMilliseconds > 0) return new Date(observedAt.getTime() + totalMilliseconds);
  }

  // "3:45pm", "3pm", "Mon 12:00am", "Dec 22, 3pm" or "Dec 22 at 3pm", then an optional zone.
  const time = output.match(
    /(?:\bresets?(?:\s+at)?|\b(?:retry|try)\s+again\s+at)\s+(?:(?:(?<weekday>sun|mon|tue|wed|thu|fri|sat)[a-z]*|(?<month>jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(?<date>\d{1,2})),?\s+(?:at\s+)?)?(?<hour>\d{1,2})(?::(?<minute>\d{2})\s*(?<meridiem>am|pm)?|\s*(?<hourMeridiem>am|pm)\b)(?:\s*\((?<zone>[^)]+)\)|\s+(?<offset>UTC|GMT|JST|(?:UTC|GMT)?[+-]\d{1,2}(?::?\d{2})?))?/i,
  )?.groups;
  if (!time) return undefined;
  // Provider CLIs commonly omit the timezone for a reset shown in the operator's local time
  // (for example, "try again at 1:29 AM"). In that form use the process-local offset.
  const offsetAt = (at: Date): number =>
    timezoneOffsetMinutes(time.zone ?? time.offset, at) ?? -at.getTimezoneOffset();
  let hour = Number.parseInt(time.hour, 10);
  const minute = Number.parseInt(time.minute ?? "0", 10);
  const meridiem = (time.meridiem ?? time.hourMeridiem)?.toLowerCase();
  if (minute > 59 || hour > (meridiem ? 12 : 23) || hour < (meridiem ? 1 : 0)) return undefined;
  if (meridiem) {
    if (hour === 12) hour = 0;
    if (meridiem === "pm") hour += 12;
  }
  if (time.weekday) {
    return nextDatedTimeUtc(observedAt, { weekday: time.weekday }, hour, minute, offsetAt);
  }
  if (time.month) {
    const day = { month: time.month, date: Number.parseInt(time.date, 10) };
    return nextDatedTimeUtc(observedAt, day, hour, minute, offsetAt);
  }
  return nextTimeOfDayUtc(observedAt, hour, minute, offsetAt(observedAt));
}

const RESUME_HINT_PATTERN = /reset|retry|try\s+again/i;

// The agent output is the whole transcript: codex exec echoes the prompt and every command output
// before the limit notice. A first match over the whole text can therefore pick an echoed example
// such as "resets 4:10am (UTC)" from a config file. Read the resume time per line, starting from
// the last line, so the provider's own notice at the end wins over earlier echoes.
function parseResumeTime(
  output: string,
  observedAt: Date,
): { retryAfter?: Date; providerReset?: Date } {
  const lines = outputLines(output);
  for (let index = lines.length - 1; index >= 0; index--) {
    const line = lines[index];
    if (!RESUME_HINT_PATTERN.test(line)) continue;
    const retryAfter = parseRetryAfter(line, observedAt);
    if (retryAfter) return { retryAfter };
    const providerReset = parseProviderReset(line, observedAt);
    if (providerReset) return { providerReset };
  }
  return {};
}

export function normalizeAgentLimit(input: {
  output: string;
  provider?: AgentProvider;
  observedAt?: Date;
  cooldownSeconds?: Partial<Record<AgentLimitKind, number>>;
}): AgentLimitSignal {
  const observedAt = input.observedAt ?? new Date();
  const kind = limitKind(input.output);
  const { retryAfter: parsedRetryAfter, providerReset: parsedProviderReset } = parseResumeTime(
    input.output,
    observedAt,
  );
  // A quota/usage limit is normally not safe to auto-resume, but an explicit future retry/reset
  // supplied by the provider is authoritative. Vague text such as "resets tomorrow" remains
  // non-retryable and does not pick up a configured cooldown.
  const retryableKind =
    kind !== "quota_exhausted" ||
    parsedRetryAfter !== undefined ||
    parsedProviderReset !== undefined;
  const retryAfter = retryableKind ? parsedRetryAfter : undefined;
  const providerReset = retryableKind ? parsedProviderReset : undefined;
  const configuredCooldown = input.cooldownSeconds?.[kind];
  const cooldown =
    retryableKind &&
    configuredCooldown !== undefined &&
    Number.isFinite(configuredCooldown) &&
    configuredCooldown > 0
      ? new Date(observedAt.getTime() + configuredCooldown * 1000)
      : undefined;
  const resumeAt = retryAfter ?? providerReset ?? cooldown;
  const resumeSource = retryAfter
    ? "retry_after"
    : providerReset
      ? "provider_reset"
      : cooldown
        ? "cooldown_policy"
        : undefined;

  return {
    availability_state:
      kind === "overloaded" || kind === "timeout" || kind === "oom"
        ? "transient_failure"
        : "limited",
    retryable: retryableKind,
    auto_resume: retryableKind && resumeAt !== undefined,
    ...(input.provider ? { provider: input.provider } : {}),
    kind,
    raw_message: diagnosticLine(input.output, kind),
    observed_at: observedAt.toISOString(),
    ...(resumeAt ? { resume_at: resumeAt.toISOString() } : {}),
    ...(resumeSource ? { resume_source: resumeSource } : {}),
  };
}

export type PinnedWaitDecision =
  | { action: "wait"; resumeAt: Date; waitMilliseconds: number }
  | { action: "skip"; reason: "unreadable" | "past" | "exceeds"; message: string };

// Decide whether a pinned agent waits for its limit reset. Each skip reason has its own message so
// the run log tells an unreadable reset time apart from one that is too far away.
export function decidePinnedWait(
  limit: AgentLimitSignal | undefined,
  now: Date,
  maxWaitSeconds: number,
): PinnedWaitDecision {
  const limitLine = limit?.raw_message ?? "-";
  const resumeAt = limit?.resume_at ? new Date(limit.resume_at) : undefined;
  if (!resumeAt || Number.isNaN(resumeAt.getTime())) {
    return {
      action: "skip",
      reason: "unreadable",
      message:
        "Pinned-agent wait skipped: resume time could not be read from the agent output. " +
        `Limit line: ${limitLine}`,
    };
  }
  const source = limit?.resume_source ?? "unknown";
  const waitMilliseconds = resumeAt.getTime() - now.getTime();
  if (waitMilliseconds < 0) {
    return {
      action: "skip",
      reason: "past",
      message:
        `Pinned-agent wait skipped: resume time ${resumeAt.toISOString()} (${source}) ` +
        `has already passed. Limit line: ${limitLine}`,
    };
  }
  if (waitMilliseconds > maxWaitSeconds * 1000) {
    return {
      action: "skip",
      reason: "exceeds",
      message:
        `Pinned-agent wait skipped: resume time ${resumeAt.toISOString()} (${source}) is ` +
        `${Math.ceil(waitMilliseconds / 1000)}s away and exceeds the limit of ${maxWaitSeconds}s.`,
    };
  }
  return { action: "wait", resumeAt, waitMilliseconds };
}

function metaString(meta: Record<string, unknown> | undefined, key: string): string | undefined {
  const value = meta?.[key];
  return typeof value === "string" ? value : undefined;
}

/** Roots that resolve the `limit_worktree` marker of a task back to a path of this PC. */
export type LimitWorktreeRoots = (taskId: string) => RecordPathRoots;

// `limit_worktree` は印（`<worktree>` など）のまま記録される（PJR-J6YD）。読むときに解決し、
// PJR-J6YD より前の記録の絶対パスはそのまま返す。worktree の場所はタスクごとに違うため、
// 呼び出し側が渡さないときは `<worktree>` を解決しない。
function defaultLimitWorktreeRoots(): RecordPathRoots {
  const { worktree: _ignored, ...roots } = registeredRecordPathRoots();
  return roots;
}

function deferredTask(
  taskId: string,
  state: CurrentState,
  now: Date,
  roots: LimitWorktreeRoots,
): DeferredLimitTask | undefined {
  const autoResume = metaString(state.meta, "limit_auto_resume");
  const retryable = metaString(state.meta, "limit_retryable");
  const resumeAtText = metaString(state.meta, "limit_resume_at");
  const kind = metaString(state.meta, "limit_kind") as AgentLimitKind | undefined;
  if (
    state.state !== "blocked" ||
    autoResume !== "true" ||
    retryable !== "true" ||
    !resumeAtText ||
    !kind
  ) {
    return undefined;
  }
  const resumeAt = new Date(resumeAtText);
  if (Number.isNaN(resumeAt.getTime()) || resumeAt > now) return undefined;
  const attemptsText = metaString(state.meta, "limit_attempts");
  const limitWorktree = metaString(state.meta, "limit_worktree");
  const attempts =
    attemptsText && /^\d+$/.test(attemptsText) ? Number.parseInt(attemptsText, 10) : 0;
  return {
    taskId,
    actor: state.claimed_by ?? state.last_by ?? "",
    kind,
    resumeAt: resumeAt.toISOString(),
    attempts,
    ...((metaString(state.meta, "limit_provider") as AgentProvider | undefined)
      ? { provider: metaString(state.meta, "limit_provider") as AgentProvider }
      : {}),
    ...(limitWorktree ? { worktree: resolveRecordPath(limitWorktree, roots(taskId)) } : {}),
  };
}

export function selectDueDeferredLimitTasks(
  snapshot: StateSnapshot,
  now = new Date(),
  roots: LimitWorktreeRoots = defaultLimitWorktreeRoots,
): DeferredLimitTask[] {
  return Object.entries(snapshot.tasks)
    .map(([taskId, state]) => deferredTask(taskId, state, now, roots))
    .filter((task): task is DeferredLimitTask => task !== undefined)
    .sort((a, b) => a.resumeAt.localeCompare(b.resumeAt) || a.taskId.localeCompare(b.taskId));
}

export function limitEventMeta(
  signal: AgentLimitSignal,
  input: { attempts: number; worktree: string },
): Record<string, string> {
  return {
    limit_deferred: signal.auto_resume ? "true" : "false",
    limit_availability_state: signal.availability_state,
    limit_retryable: String(signal.retryable),
    limit_auto_resume: String(signal.auto_resume),
    limit_kind: signal.kind,
    limit_provider: signal.provider ?? "unknown",
    limit_observed_at: signal.observed_at,
    limit_raw_message: signal.raw_message,
    limit_attempts: String(input.attempts),
    limit_worktree: input.worktree,
    ...(signal.resume_at ? { limit_resume_at: signal.resume_at } : {}),
    ...(signal.resume_source ? { limit_resume_source: signal.resume_source } : {}),
  };
}
