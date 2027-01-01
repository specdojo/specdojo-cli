import { stripTerminalControlSequences } from "../shared/text.js";
import {
  matchesOutsideInlineCode,
  quotedLineIndices,
  REPORT_BLOCK_PATTERN,
} from "./executor-outcome-checks.js";

// A failed agent run leaves its whole transcript in the output, so a configured phrase such as
// "rate limit" also appears in files, test output and prose that the agent only quoted. A phrase
// counts as the CLI's own notice only when both hold:
// - place: the line is near the end of stdout or stderr. The CLI stops right after the notice, and
//   at most a repeat of it and a short trailer follow (codex prints "tokens used" and a number).
// - form: the line reads as a notice, not as a sentence that mentions the phrase. Observed forms:
//     You've hit your 5-hour limit · resets 2:20pm (Asia/Tokyo)
//     API Error: 529 Overloaded. This is a server-side issue, ...
//     ERROR: You’ve hit your usage limit. Upgrade to Pro (...) ... try again at 11:17 PM.
//     AGY_ERROR: {"short_error":"RESOURCE_EXHAUSTED (code 429): Individual quota reached. ..."}
//     Error: Cannot connect to API: Unable to connect. Is the computer able to access the url?

const NOTICE_TAIL_LINES = 10;
// Long enough for every observed notice; keeps the matching cheap on huge single-line output.
const MAX_NOTICE_LINE_LENGTH = 2_000;

// "Error:", "API Error:", "API Error 429:", "AGY_ERROR:", "AI_APICallError:", "stream error:",
// "FATAL ERROR:", and a timestamped log line such as "2026-10-18T10:03:45Z ERROR codex_core::x:".
// Labels of other tools ("AssertionError:") are left out.
const ERROR_LABEL =
  /^(?:\[?\d{4}-\d{2}-\d{2}[T ][\d:.,+Z-]+\]?\s+)?(?:fatal\s+)?(?:\w*(?:api|agy|http|provider|rate_?limit|connection|stream|network|server)\w*[ _]?)?error(?:\s+\d{3}|\s*\([^)]*\)|\s+\w+(?:::\w+)+)?:/iu;

const ADDRESSED_TO_USER =
  /^(?:sorry,?\s+)?you(?:['’]ve|\s+have|\s+are|\s+were)?\s+(?:been\s+|already\s+)?(?:hit|reached|exceeded|used|rate|out of|run out)\b/iu;

function phraseSource(phrase: string): string {
  const escaped = phrase.trim().replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");
  // A bare status code must not match inside a longer number.
  return /^\d+$/u.test(escaped) ? `(?<!\\d|\\d\\.)${escaped}(?!\\d|\\.\\d)` : escaped;
}

/** Whether the line itself is a CLI notice that carries the phrase. */
function isNoticeLine(line: string, phrase: string): boolean {
  const source = phraseSource(phrase);
  if (!source) return false;
  if (ERROR_LABEL.test(line) || ADDRESSED_TO_USER.test(line)) {
    return matchesOutsideInlineCode(line, new RegExp(source, "iu"));
  }
  // "rate limit; retry-after: 60 seconds", "ECONNREFUSED 127.0.0.1:11434"
  if (new RegExp(`^${source}(?:ed|s)?\\s*(?:$|[:;.,·(—–-]|\\d)`, "iu").test(line)) return true;
  // "rate limit reached", "429 Too Many Requests", "Individual quota reached."
  return new RegExp(
    `^(?!(?:a|after|an|if|no|on|once|the|until|when|with)\\s)(?:[\\w'’.-]+\\s+){0,2}${source}\\w*\\s+` +
      "(?:has\\s+been\\s+)?(?:reached|exceeded|exhausted|hit|error|too\\s+many\\s+requests)\\b",
    "iu",
  ).test(line);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function parseJsonObject(line: string): Record<string, unknown> | undefined {
  if (!line.startsWith("{") || !line.endsWith("}")) return undefined;
  try {
    const parsed: unknown = JSON.parse(line);
    return isRecord(parsed) ? parsed : undefined;
  } catch {
    return undefined;
  }
}

/** A failure reported through the CLI's JSON output. Ordinary messages and tool results do not count. */
function isStructuredNotice(event: Record<string, unknown>, phrase: string): boolean {
  if (event.is_error === true && typeof event.result === "string") {
    return event.result.split("\n").some((line) => isNoticeLine(line.trim(), phrase));
  }
  if (event.type !== "error" && event.type !== "turn.failed") return false;
  const detail = JSON.stringify([event.error, event.message]);
  return new RegExp(phraseSource(phrase), "iu").test(detail);
}

/**
 * Whether the agent CLI itself reported one of the phrases. Pass stdout and stderr separately:
 * each stream has its own end, and the notice can be on either one.
 */
export function hasAgentErrorNotice(
  streams: readonly string[],
  phrases: readonly string[],
): boolean {
  const usable = phrases.filter((phrase) => phrase.trim());
  if (usable.length === 0) return false;
  return streams.some((stream) => {
    const lines = stripTerminalControlSequences(stream.replace(REPORT_BLOCK_PATTERN, ""))
      .split(/\r?\n/u)
      .map((line) => line.trimEnd());
    const quoted = quotedLineIndices(lines);
    return lines
      .map((line, index) => ({ line: line.trim(), index }))
      .filter(({ line }) => line)
      .slice(-NOTICE_TAIL_LINES)
      .some(({ line, index }) => {
        const event = parseJsonObject(line);
        if (event) return usable.some((phrase) => isStructuredNotice(event, phrase));
        if (quoted.has(index)) return false;
        const head = line.slice(0, MAX_NOTICE_LINE_LENGTH);
        return usable.some((phrase) => isNoticeLine(head, phrase));
      });
  });
}
