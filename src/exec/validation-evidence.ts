import { performance } from "node:perf_hooks";
import type { EvidenceValidation } from "./evidence.js";
import { validationGateWaitMs } from "./validation-metrics.js";
import { redactRecordText } from "../shared/record-paths.js";
import { stripTerminalControlSequences } from "../shared/text.js";

/** Upper bound (UTF-8 bytes) of each stream excerpt in a failed validation. */
export const MAX_OUTPUT_TAIL_BYTES = 4 * 1024;
const OMITTED_MARKER = "…";
// 時間切れで途中まで出た秘密鍵は END の行が無く、通常の伏せ字の規則に当たらない。
const UNTERMINATED_PRIVATE_KEY = /-----BEGIN (?:[A-Z0-9]+ )*PRIVATE KEY-----[\s\S]*$/u;

export type ValidationTiming = {
  startedAt: string;
  elapsedMs: () => number;
  /** Timing fields of the evidence. The gate wait is that of the whole batch. */
  fields: (
    durationMs?: number,
  ) => Pick<EvidenceValidation, "started_at" | "duration_ms" | "gate_wait_ms">;
};

export function startValidationTiming(): ValidationTiming {
  const startedAt = new Date().toISOString();
  const started = performance.now();
  const elapsedMs = (): number => performance.now() - started;
  return {
    startedAt,
    elapsedMs,
    fields: (durationMs = elapsedMs()) => {
      const gateWaitMs = validationGateWaitMs();
      return {
        started_at: startedAt,
        duration_ms: Math.round(durationMs),
        ...(gateWaitMs === undefined ? {} : { gate_wait_ms: Math.round(gateWaitMs) }),
      };
    },
  };
}

// 伏せ字は切り詰めより先に行う。先に切ると、鍵の名前や前半だけが落ちて残りが伏せられない。
// 端末の制御コードも、値の直前にあると伏せ字の規則から外れるため先に除く。
function streamTail(stream: string): string {
  const text = redactRecordText(stripTerminalControlSequences(stream))
    .replace(UNTERMINATED_PRIVATE_KEY, "[REDACTED]")
    .trim();
  const buffer = Buffer.from(text, "utf8");
  if (buffer.length <= MAX_OUTPUT_TAIL_BYTES) return text;
  let start = buffer.length - MAX_OUTPUT_TAIL_BYTES + Buffer.byteLength(OMITTED_MARKER, "utf8");
  while (start < buffer.length && (buffer[start] & 0xc0) === 0x80) start++;
  return `${OMITTED_MARKER}${buffer.subarray(start).toString("utf8")}`;
}

/** Redacted, bounded end of each non-empty stream of a failed validation. */
export function failedOutputTail(output: {
  stdout: string;
  stderr: string;
}): Pick<EvidenceValidation, "output_tail"> {
  const stdout = streamTail(output.stdout);
  const stderr = streamTail(output.stderr);
  if (!stdout && !stderr) return {};
  return { output_tail: { ...(stdout ? { stdout } : {}), ...(stderr ? { stderr } : {}) } };
}
