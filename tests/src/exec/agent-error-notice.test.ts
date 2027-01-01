import { readFileSync } from "node:fs";
import { load } from "js-yaml";
import { describe, expect, it } from "vitest";
import type { AgentErrorDetection } from "../../../src/exec/agent-config.js";
import { isConnectionError, isRateLimitError } from "../../../src/exec/run/shared.js";

type Detections = {
  rate_limit_detection?: AgentErrorDetection;
  connection_error_detection?: AgentErrorDetection;
};

// The phrases are read from the distributed settings so that the cases follow a change of them.
const distributed = load(
  readFileSync(new URL("../../../templates/init-exec-defaults.yaml", import.meta.url), "utf8"),
) as { providers: Record<string, Detections> };

function classify(
  provider: string,
  streams: { stdout?: string; stderr?: string },
  exitCode: number | null = 1,
): "rate_limit" | "connection_error" | "other" {
  const both = [streams.stdout ?? "", streams.stderr ?? ""];
  const settings = distributed.providers[provider]!;
  if (isRateLimitError(exitCode, both, settings.rate_limit_detection)) return "rate_limit";
  if (isConnectionError(exitCode, both, settings.connection_error_detection)) {
    return "connection_error";
  }
  return "other";
}

const CODEX_NOTICE =
  "ERROR: You’ve hit your usage limit. Upgrade to Pro (https://chatgpt.com/explore/pro), " +
  "visit https://chatgpt.com/settings/usage to purchase more credits or try again at 11:17 PM.";
const CLAUDE_NOTICE = "You've hit your 5-hour limit · resets 2:20pm (Asia/Tokyo)";
const CLAUDE_OVERLOADED =
  "API Error: 529 Overloaded. This is a server-side issue, usually temporary — try again in a " +
  "moment. If it persists, check https://status.claude.com.";
const AGY_NOTICE =
  'AGY_ERROR: {"short_error":"RESOURCE_EXHAUSTED (code 429): Individual quota reached. Please ' +
  'upgrade your subscription to increase your limits. Resets in 2h9m48s.","status":' +
  '"RESOURCE_EXHAUSTED","error_code":429,"code_kind":"http","retryable":true}';
const OPENCODE_NOTICE =
  "Error: Cannot connect to API: Unable to connect. Is the computer able to access the url?";

const LONG_TRANSCRIPT = Array.from({ length: 200 }, (_, i) => `working on step ${i}`).join("\n");

describe("notices recorded from real runs", () => {
  it.each([
    ["claude", { stdout: `${CLAUDE_NOTICE}\n` }, "rate_limit"],
    ["claude", { stdout: "You've hit your session limit · resets 4:10am (UTC)\n" }, "rate_limit"],
    ["claude", { stdout: `${CLAUDE_OVERLOADED}\n` }, "rate_limit"],
    ["codex", { stderr: `${CODEX_NOTICE}\n` }, "rate_limit"],
    ["antigravity", { stderr: `${AGY_NOTICE}\n` }, "rate_limit"],
    ["opencode", { stderr: `${OPENCODE_NOTICE}\n` }, "connection_error"],
  ])("detects the %s notice %j", (provider, streams, expected) => {
    expect(classify(provider, streams)).toBe(expected);
  });

  it("detects codex's repeated notice before its token count", () => {
    const stderr = [LONG_TRANSCRIPT, CODEX_NOTICE, CODEX_NOTICE, "tokens used", "240,441"];

    expect(classify("codex", { stderr: stderr.join("\n") })).toBe("rate_limit");
  });

  it("detects codex's notice right after the echoed prompt", () => {
    const stderr = ["OpenAI Codex v0.90.0", "--------", "user", "# Edit Plan", CODEX_NOTICE];

    expect(classify("codex", { stderr: stderr.join("\n") })).toBe("rate_limit");
  });

  it("detects a stdout notice even when stderr is long", () => {
    expect(classify("claude", { stdout: CLAUDE_NOTICE, stderr: LONG_TRANSCRIPT })).toBe(
      "rate_limit",
    );
  });

  it("detects a colored notice", () => {
    const stderr = "\u001b[91m\u001b[1mError: \u001b[0mCannot connect to API: ECONNREFUSED\n";

    expect(classify("opencode", { stderr })).toBe("connection_error");
  });
});

describe("other notice forms", () => {
  it.each([
    "rate limit; retry-after: 60 seconds",
    "API rate limit exceeded",
    "HTTP error 429: slow down",
    "AI_APICallError: Rate limit reached for requests",
    "2026-10-18T10:03:45.120Z ERROR codex_core::client: unexpected status 429",
    "Sorry, you've exceeded your rate limit.",
    '{"type":"error","error":{"message":"429 Too Many Requests"}}',
    '{"type":"result","is_error":true,"result":"You\'ve hit your session limit"}',
  ])("detects %s", (line) => {
    expect(classify("claude", { stderr: line })).toBe("rate_limit");
  });
});

describe("phrases that a failed run only quotes", () => {
  const ownFailure = "blocked: schema validation failed; need=fix the sample";

  it.each([
    ["prose", "Rate limit detection now ignores text that is only quoted, as does 429 handling."],
    ["Japanese prose", "rate limit の検出と 429 の扱いを直した。session limit も同じ。"],
    ["prose about a notice", "The rate limit exceeded case and overloaded errors are covered."],
    ["inline code", "`You've hit your 5-hour limit · resets 2:20pm` を引用した。"],
    ["inline code after a label", "Error: no test covers `rate limit`"],
    ["a configuration list", "stderr_patterns: [rate limit, 429, overloaded, session limit]"],
    ["a grep result", `docs/guide.md:12:${CLAUDE_NOTICE}`],
    ["numbered file content", `   12→${CLAUDE_NOTICE}`],
    ["a blockquote", `> ${CLAUDE_NOTICE}`],
    ["a fenced block", ["```text", CLAUDE_NOTICE, CLAUDE_OVERLOADED, "```"].join("\n")],
    ["a diff", ["@@ -1,1 +1,2 @@", " title", "+rate limit reached"].join("\n")],
    ["a longer number", "Error: 14290 items, 1.429 seconds"],
    ["a failed assertion", "AssertionError: expected 'rate limit' to be 'failure'"],
    ["an ordinary JSON message", '{"type":"assistant","message":"rate limit reached"}'],
  ])("does not count %s", (_name, quoted) => {
    expect(classify("claude", { stdout: `${quoted}\n${ownFailure}\n` })).toBe("other");
    expect(classify("claude", { stderr: `${ownFailure}\n${quoted}\n` })).toBe("other");
  });

  it.each([
    ["claude", `${CLAUDE_NOTICE}\n${CLAUDE_OVERLOADED}`],
    ["codex", CODEX_NOTICE],
    ["antigravity", AGY_NOTICE],
    ["copilot", "Error: premium request quota exceeded"],
    ["opencode", `${OPENCODE_NOTICE}\nECONNREFUSED\nError: timeout`],
  ])("does not count raw %s notices shown in the middle of the transcript", (provider, notice) => {
    // Test output that prints a sample notice as is, long before the agent stopped for its reason.
    const output = `${LONG_TRANSCRIPT}\n${notice}\n${LONG_TRANSCRIPT}\n${ownFailure}\n`;

    expect(classify(provider, { stdout: output })).toBe("other");
    expect(classify(provider, { stderr: output })).toBe("other");
  });

  it("does not count a phrase inside the executor's report", () => {
    const report = [
      "<specdojo_executor_evidence>",
      "rate limit reached",
      "</specdojo_executor_evidence>",
    ];

    expect(classify("claude", { stdout: report.join("\n") })).toBe("other");
  });

  it("does not count a real notice when the process exited zero", () => {
    expect(classify("claude", { stdout: CLAUDE_NOTICE }, 0)).toBe("other");
    expect(classify("opencode", { stderr: OPENCODE_NOTICE }, 0)).toBe("other");
  });
});
