import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ExecDefaultsConfig } from "../../../../src/exec/agent-config.js";
import { runWithRetry } from "../../../../src/exec/run/agent.js";
import { applyRegisterDifficultyRouting } from "../../../../src/exec/run/register-core.js";
import { resolvePinnedRateLimitRunOptions, type RunOpts } from "../../../../src/exec/run/shared.js";
import type { MemberRoster } from "../../../../src/shared/specdojo-config.js";

const temporaryDirectories: string[] = [];

afterEach(() => {
  vi.restoreAllMocks();
  for (const directory of temporaryDirectories.splice(0)) {
    rmSync(directory, { recursive: true, force: true });
  }
});

function fixture(): string {
  const directory = mkdtempSync(join(tmpdir(), "specdojo-pinned-rate-limit-"));
  temporaryDirectories.push(directory);
  return directory;
}

const defaults: ExecDefaultsConfig = {
  rate_limit_detection: { stderr_patterns: ["rate limit"] },
  connection_error_detection: {
    stderr_patterns: ["Cannot connect to API", "ECONNREFUSED"],
  },
  rate_limit_policy: {
    cooldown_seconds: { rate_limit: 60 },
    on_non_critical: { action: "skip" },
    on_critical: {
      action: "try_next",
      retry: {
        max_attempts: 1,
        initial_wait_seconds: 1,
        backoff_multiplier: 1,
        max_wait_seconds: 1,
      },
      on_exhausted: "block",
    },
  },
};

describe("pinned-agent rate-limit recovery", () => {
  describe.each(["executor", "reporter"] as const)("%s fallback validation", (stageRole) => {
    const basePolicy = defaults.rate_limit_policy!;
    const actor = `primary-${stageRole}`;
    const alias = `alias-${stageRole}`;
    const option = stageRole === "executor" ? "fallbackExecutorBy" : "fallbackReporterBy";
    const field = stageRole === "executor" ? "fallback_executor_by" : "fallback_reporter_by";
    const primary = { command: "primary", actor, provider: "opencode" as const };
    const roster: MemberRoster = {
      version: 1,
      members: [
        {
          nickname: actor,
          display_name: actor,
          email: null,
          roles: [],
          type: "agent",
          command: "primary",
          stage_role: stageRole,
        },
        {
          nickname: "backup",
          display_name: "Backup",
          email: null,
          roles: [],
          type: "agent",
          command: "backup",
          stage_role: stageRole,
        },
      ],
      aliases: [{ nickname: alias, alias_of: actor }],
    };

    it.each([actor, alias])("rejects the explicit CLI fallback %s even with a default", (name) => {
      expect(() =>
        resolvePinnedRateLimitRunOptions(
          { [option]: name },
          { rate_limit_policy: { ...basePolicy, pinned: { [field]: "backup" } } },
          roster,
          stageRole,
          primary,
        ),
      ).toThrow(`Fallback ${stageRole} must differ from the pinned agent: ${name}`);
    });

    it.each([actor, alias])("ignores the explicit CLI fallback %s on exec resume", (name) => {
      const stdout = vi.spyOn(process.stdout, "write").mockImplementation(() => true);
      const opts: RunOpts = { onRateLimit: "fallback", ignoreFallbackToSameAgent: true };
      opts[option] = name;

      const actual = resolvePinnedRateLimitRunOptions(opts, defaults, roster, stageRole, primary);

      expect(actual).toMatchObject({ action: "stop" });
      expect(actual.fallbackCandidate).toBeUndefined();
      expect(stdout.mock.calls.flat().join("")).toBe(
        `  [fallback] Ignoring requested ${stageRole} fallback ${name}: ` +
          `same as pinned agent ${actor}; continuing without a fallback\n`,
      );
    });

    it.each([
      ["global", "stop", actor],
      ["global", "wait", alias],
      ["global", "fallback", alias],
      ["provider", "fallback", actor],
      ["routing", "fallback", alias],
    ] as const)(
      "ignores the %s default (%s, %s) with one diagnostic line",
      (source, action, name) => {
        const stdout = vi.spyOn(process.stdout, "write").mockImplementation(() => true);
        const pinned = { action, max_wait_seconds: 90, [field]: name };
        const config: ExecDefaultsConfig =
          source === "provider"
            ? { providers: { opencode: { rate_limit_policy: { ...basePolicy, pinned } } } }
            : { rate_limit_policy: { ...basePolicy, pinned } };
        if (source === "routing") {
          config.routing = {
            medium: {
              executor_by: "primary-executor",
              reporter_by: "primary-reporter",
              on_rate_limit: action,
              [field]: name,
            },
          };
        }
        const opts = applyRegisterDifficultyRouting({ difficulty: "medium" }, {}, config);

        expect(resolvePinnedRateLimitRunOptions(opts, config, roster, stageRole, primary)).toEqual({
          action: action === "fallback" ? "stop" : action,
          maxWaitSeconds: 90,
        });
        expect(stdout).toHaveBeenCalledTimes(1);
        expect(stdout.mock.calls[0]![0]).toBe(
          `  [fallback] Ignoring configured ${stageRole} fallback ${name}: ` +
            `same as pinned agent ${actor}; continuing without a fallback\n`,
        );
      },
    );

    it("keeps CLI precedence over routing when the explicit fallback matches the primary", () => {
      const config: ExecDefaultsConfig = {
        routing: {
          medium: {
            executor_by: "primary-executor",
            reporter_by: "primary-reporter",
            on_rate_limit: "fallback",
            [field]: "backup",
          },
        },
      };
      const opts = applyRegisterDifficultyRouting(
        { difficulty: "medium" },
        { [option]: alias },
        config,
      );
      expect(() =>
        resolvePinnedRateLimitRunOptions(opts, config, roster, stageRole, primary),
      ).toThrow(`Fallback ${stageRole} must differ from the pinned agent: ${alias}`);
    });

    it("preserves distinct defaults and CLI overrides", () => {
      const config: ExecDefaultsConfig = {
        rate_limit_policy: { ...basePolicy, pinned: { [field]: alias } },
      };
      for (const [opts, execDefaults] of [
        [{ [option]: "backup" }, config],
        [{}, { rate_limit_policy: { ...basePolicy, pinned: { [field]: "backup" } } }],
      ] satisfies [RunOpts, ExecDefaultsConfig][]) {
        expect(
          resolvePinnedRateLimitRunOptions(opts, execDefaults, roster, stageRole, primary),
        ).toMatchObject({ fallbackCandidate: { actor: "backup", command: "backup" } });
      }
    });

    it("still rejects unknown configured fallbacks", () => {
      expect(() =>
        resolvePinnedRateLimitRunOptions(
          {},
          { rate_limit_policy: { ...basePolicy, pinned: { [field]: "missing" } } },
          roster,
          stageRole,
          primary,
        ),
      ).toThrow(`--fallback-${stageRole}-by`);
    });
  });

  it("resolves a reporter fallback even when --on-rate-limit is stop", () => {
    const roster: MemberRoster = {
      version: 1,
      project_id: "test",
      members: [
        {
          nickname: "fallback-reporter",
          display_name: "Fallback Reporter",
          email: null,
          roles: [],
          type: "agent",
          command: "fallback-report",
          stage_role: "reporter",
          proficiency: "normal",
          priority: 1,
        },
      ],
    };

    expect(
      resolvePinnedRateLimitRunOptions(
        { onRateLimit: "stop", fallbackReporterBy: "fallback-reporter" },
        defaults,
        roster,
        "reporter",
        { command: "primary-report", actor: "primary-reporter", provider: "opencode" },
      ),
    ).toMatchObject({
      action: "stop",
      fallbackCandidate: {
        command: "fallback-report",
        actor: "fallback-reporter",
      },
    });
  });

  it("reads retry-after and resumes the same agent without a real wait", async () => {
    const directory = fixture();
    const marker = join(directory, "attempted");
    const script = join(directory, "wait-agent.cjs");
    writeFileSync(
      script,
      `const fs = require("node:fs");\n` +
        `const marker = ${JSON.stringify(marker)};\n` +
        `if (!fs.existsSync(marker)) {\n` +
        `  fs.writeFileSync(marker, "1");\n` +
        `  console.error("rate limit; retry-after: 60 seconds");\n` +
        `  process.exit(1);\n` +
        `}\n` +
        `console.log("resumed");\n`,
      "utf8",
    );
    const sleeps: number[] = [];

    const outcome = await runWithRetry(
      [{ command: `node ${JSON.stringify(script)}`, actor: "pinned", provider: "custom" }],
      "prompt",
      defaults,
      process.cwd(),
      process.env,
      undefined,
      {
        action: "wait",
        maxWaitSeconds: 120,
        sleep: async (milliseconds) => {
          sleeps.push(milliseconds);
        },
      },
    );

    expect(outcome.result).toBe("success");
    expect(outcome.attempts).toBe(2);
    expect(sleeps).toHaveLength(1);
    expect(sleeps[0]).toBeGreaterThan(50_000);
    expect(outcome.rateLimitEvents).toMatchObject([
      { action: "wait", from_actor: "pinned", to_actor: "pinned" },
    ]);
  });

  it("switches once to the configured fallback agent", async () => {
    const directory = fixture();
    const limited = join(directory, "limited.cjs");
    const fallback = join(directory, "fallback.cjs");
    writeFileSync(limited, `console.error("rate limit"); process.exit(1);\n`, "utf8");
    writeFileSync(fallback, `console.log("fallback complete");\n`, "utf8");

    const outcome = await runWithRetry(
      [{ command: `node ${JSON.stringify(limited)}`, actor: "primary", provider: "custom" }],
      "prompt",
      defaults,
      process.cwd(),
      process.env,
      undefined,
      {
        action: "fallback",
        maxWaitSeconds: 0,
        fallbackCandidate: {
          command: `node ${JSON.stringify(fallback)}`,
          actor: "fallback",
          provider: "custom",
        },
      },
    );

    expect(outcome.result).toBe("success");
    expect(outcome.actor).toBe("fallback");
    expect(outcome.rateLimitEvents).toMatchObject([
      {
        action: "fallback",
        trigger: "rate_limit",
        from_actor: "primary",
        to_actor: "fallback",
      },
    ]);
  });

  it("switches a pinned reporter to its fallback on a configured connection error", async () => {
    const directory = fixture();
    const disconnected = join(directory, "disconnected-reporter.cjs");
    const fallback = join(directory, "fallback-reporter.cjs");
    writeFileSync(
      disconnected,
      `console.error("Cannot connect to API: ECONNREFUSED"); process.exit(1);\n`,
      "utf8",
    );
    writeFileSync(fallback, `console.log("fallback reporter complete");\n`, "utf8");

    const outcome = await runWithRetry(
      [
        {
          command: `node ${JSON.stringify(disconnected)}`,
          actor: "primary-reporter",
          provider: "opencode",
        },
      ],
      "prompt",
      defaults,
      process.cwd(),
      process.env,
      undefined,
      {
        action: "stop",
        maxWaitSeconds: 0,
        fallbackCandidate: {
          command: `node ${JSON.stringify(fallback)}`,
          actor: "fallback-reporter",
          provider: "custom",
        },
      },
    );

    expect(outcome.result).toBe("success");
    expect(outcome.actor).toBe("fallback-reporter");
    expect(outcome.attempts).toBe(2);
    expect(outcome.rateLimitEvents).toMatchObject([
      {
        action: "fallback",
        trigger: "connection_error",
        from_actor: "primary-reporter",
        to_actor: "fallback-reporter",
      },
    ]);
  });

  it("keeps a connection error as a failure when no fallback is configured", async () => {
    const directory = fixture();
    const disconnected = join(directory, "disconnected-reporter.cjs");
    writeFileSync(disconnected, `console.error("ECONNREFUSED"); process.exit(1);\n`, "utf8");

    const outcome = await runWithRetry(
      [
        {
          command: `node ${JSON.stringify(disconnected)}`,
          actor: "primary-reporter",
          provider: "opencode",
        },
      ],
      "prompt",
      defaults,
      process.cwd(),
      process.env,
      undefined,
      { action: "stop", maxWaitSeconds: 0 },
    );

    expect(outcome.result).toBe("failure");
    expect(outcome.actor).toBe("primary-reporter");
    expect(outcome.attempts).toBe(1);
    expect(outcome.rateLimitEvents).toEqual([]);
  });
});
