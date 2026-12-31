import { describe, expect, it } from "vitest";
import {
  orchestratorGreetingAllowed,
  orchestratorGreetingArguments,
  orchestratorGreetingText,
} from "../../../src/orchestrator/greeting.js";
import { buildOrchestratorLaunch } from "../../../src/orchestrator/launch.js";
import { platformSpawn } from "../../../src/shared/platform-spawn.js";

const GREETING = "greeting";

describe("orchestratorGreetingText", () => {
  it.each(["ja", "en"] as const)("is one line that a Windows shim accepts (%s)", (locale) => {
    const text = orchestratorGreetingText(locale);
    expect(text.startsWith("[specdojo] ")).toBe(true);
    expect(text).not.toMatch(/[\r\n]/);
    expect(() => platformSpawn("claude.cmd", [text], { platform: "win32" })).not.toThrow();
  });

  it("says that the user did not write it and asks for reading only", () => {
    expect(orchestratorGreetingText("en")).toContain("The user did not write this");
    expect(orchestratorGreetingText("en")).toContain("read-only");
    expect(orchestratorGreetingText("ja")).toContain("利用者の発言ではない");
    expect(orchestratorGreetingText("ja")).toContain("読み取りだけ");
    const clock = { now: new Date("2026-12-31T00:00:00Z") };
    expect(orchestratorGreetingText(undefined, clock)).toBe(orchestratorGreetingText("ja", clock));
  });

  it.each([
    ["ja", "時刻に合うものを選び", "時刻に依らない挨拶"],
    ["en", "fits this time", "does not depend on the time"],
  ] as const)("asks for a greeting that fits the time (%s)", (locale, fits, fallback) => {
    const text = orchestratorGreetingText(locale);
    expect(text).toContain(fits);
    expect(text).toContain(fallback);
  });

  // 2026-12-31 は木曜日。
  it.each([
    ["04:59", "夜", "night"],
    ["05:00", "朝", "morning"],
    ["10:59", "朝", "morning"],
    ["11:00", "昼", "daytime"],
    ["16:59", "昼", "daytime"],
    ["17:00", "夕方", "evening"],
    ["18:59", "夕方", "evening"],
    ["19:00", "夜", "night"],
    ["00:00", "夜", "night"],
  ])("names the time of day at %s", (time, ja, en) => {
    const clock = { now: new Date(`2026-12-31T${time}:00Z`), timeZone: "UTC" };
    expect(orchestratorGreetingText("ja", clock)).toContain(
      `2026-12-31（木）${time} UTC、時間帯の区分は${ja}です`,
    );
    expect(orchestratorGreetingText("en", clock)).toContain(
      `2026-12-31 (Thu) ${time} UTC, and the time of day is ${en}.`,
    );
  });

  it("gives the date, weekday and time of day in the time zone", () => {
    const now = new Date("2026-12-31T22:30:00Z");
    expect(orchestratorGreetingText("ja", { now, timeZone: "Asia/Tokyo" })).toContain(
      "2027-01-01（金）07:30 Asia/Tokyo、時間帯の区分は朝です",
    );
    expect(orchestratorGreetingText("ja", { now, timeZone: "America/New_York" })).toContain(
      "2026-12-31（木）17:30 America/New_York、時間帯の区分は夕方です",
    );
  });

  it.each([undefined, "", "+09:00", "Not/AZone"])(
    "uses the time zone of the environment when the configured one is %j",
    (timeZone) => {
      const now = new Date("2026-12-31T00:00:00Z");
      expect(orchestratorGreetingText("ja", { now, timeZone })).toBe(
        orchestratorGreetingText("ja", { now }),
      );
    },
  );
});

// 最初の指示は、値をいくつでも取る引数（claude の `--disallowedTools`、copilot の `--deny-tool` など）より
// 前に置く。後ろに置くと、その値として取り込まれる。
describe("orchestratorGreetingArguments in the provider command", () => {
  const launchArgs = (
    provider: Parameters<typeof orchestratorGreetingArguments>[0],
    providerArgs: string[],
  ): string[] =>
    buildOrchestratorLaunch({
      provider,
      providerArgs: [...orchestratorGreetingArguments(provider, GREETING), ...providerArgs],
      repoRoots: ["/workspace/app"],
      referenceRoots: ["/reference/library"],
      cwd: "/workspace/project",
      env: {},
    }).args;

  it("passes a positional prompt to claude before --allowedTools and --disallowedTools", () => {
    const args = launchArgs("claude", ["--agent", "specdojo-orchestrator"]);
    expect(args.slice(0, 3)).toEqual([GREETING, "--agent", "specdojo-orchestrator"]);
    expect(args.indexOf(GREETING)).toBeLessThan(args.indexOf("--add-dir"));
    expect(args.indexOf(GREETING)).toBeLessThan(args.indexOf("--allowedTools"));
    expect(args.at(-2)).toBe("--disallowedTools");
    expect(args.filter((arg) => arg === GREETING)).toHaveLength(1);
  });

  it("passes a positional prompt to codex before the user's variadic --image", () => {
    const args = launchArgs("codex", ["-m", "model", "--image", "a.png"]);
    expect(args.slice(0, 5)).toEqual([GREETING, "-m", "model", "--image", "a.png"]);
    expect(args.indexOf(GREETING)).toBeLessThan(args.indexOf("--add-dir"));
  });

  it("passes -i to agy before the session settings", () => {
    const args = launchArgs("antigravity", ["--model", "fixture"]);
    expect(args.slice(0, 4)).toEqual(["-i", GREETING, "--model", "fixture"]);
    expect(args.at(-2)).toBe("--settings");
  });

  it("passes -i to copilot before --deny-tool", () => {
    const args = launchArgs("copilot", ["--agent", "specdojo-orchestrator"]);
    expect(args.slice(0, 4)).toEqual(["-i", GREETING, "--agent", "specdojo-orchestrator"]);
    expect(args.indexOf(GREETING)).toBeLessThan(args.indexOf("--deny-tool"));
  });

  it("passes --prompt to opencode and keeps the agent selection", () => {
    const args = launchArgs("opencode", ["--agent", "specdojo-orchestrator"]);
    expect(args).toEqual(["--prompt", GREETING, "--agent", "specdojo-orchestrator"]);
  });
});

describe("orchestratorGreetingAllowed", () => {
  it.each([
    ["claude", []],
    ["claude", ["--agent", "specdojo-orchestrator", "--model", "opus", "--settings", "s.json"]],
    ["claude", ["--model=opus", "--verbose"]],
    ["claude", ["--add-dir", "/a", "/b", "--allowedTools", "Read", "Edit", "--debug"]],
    ["claude", ["--debug", "hooks", "--worktree"]],
    ["codex", ["-m", "gpt-6.1-sol", "-c", "key=value", "--search"]],
    ["codex", ["--image", "a.png", "b.png", "--sandbox", "workspace-write"]],
    ["antigravity", ["--model", "gemini-pro-orchestrator"]],
    ["antigravity", ["-model", "gemini-pro-orchestrator"]],
    ["copilot", ["--agent", "specdojo-orchestrator", "--allow-tool", "write", "shell"]],
    ["opencode", ["--agent", "specdojo-orchestrator", "-m", "provider/model", "--print-logs"]],
  ] as const)("passes the greeting to %s with %j", (provider, args) => {
    expect(orchestratorGreetingAllowed(provider, args)).toBe(true);
  });

  it.each([
    // 利用者が最初の指示を渡した。
    ["claude", ["--agent", "specdojo-orchestrator", "fix the build"]],
    ["claude", ["fix the build", "--model", "opus"]],
    ["claude", ["--verbose", "fix the build"]],
    ["claude", ["--allowedTools", "Read", "--", "fix the build"]],
    ["claude", ["-p"]],
    ["codex", ["-m", "gpt-6.1-sol", "fix the build"]],
    ["antigravity", ["-i", "fix the build"]],
    ["antigravity", ["--prompt-interactive=fix the build"]],
    ["antigravity", ["-prompt-interactive", "fix the build"]],
    ["copilot", ["-i", "fix the build"]],
    ["copilot", ["--interactive", "fix the build"]],
    ["copilot", ["--prompt", "fix the build"]],
    ["opencode", ["--agent", "specdojo-orchestrator", "--prompt", "fix the build"]],
    ["opencode", ["--prompt=fix the build"]],
    // 前の会話を続ける。
    ["claude", ["--continue"]],
    ["claude", ["-c", "--model", "opus"]],
    ["claude", ["--resume"]],
    ["claude", ["--resume", "session-id"]],
    ["claude", ["-r"]],
    ["codex", ["resume"]],
    ["codex", ["resume", "--last"]],
    ["codex", ["-m", "gpt-6.1-sol", "fork"]],
    ["antigravity", ["--continue"]],
    ["copilot", ["--continue"]],
    ["copilot", ["--resume"]],
    ["copilot", ["--resume=session-id"]],
    ["opencode", ["--continue"]],
    ["opencode", ["-c"]],
    ["opencode", ["--session", "session-id"]],
    // 知らないオプションの後ろの引数は、利用者の指示とみなす。
    ["claude", ["--unknown-option", "value"]],
  ] as const)("does not pass the greeting to %s with %j", (provider, args) => {
    expect(orchestratorGreetingAllowed(provider, args)).toBe(false);
  });
});
