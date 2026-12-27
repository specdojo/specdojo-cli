import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { describe, expect, it, vi } from "vitest";
import {
  createProviderCapacityTracker,
  DEFAULT_GIT_INDEX_LOCK_WAIT_SECONDS,
  DEFAULT_REGISTER_EXECUTION,
  DEFAULT_MAX_CONCURRENT_RUNS,
  loadExecDefaultsConfig,
  ProviderConcurrencyGate,
  providerSlotPoolPath,
  resolveConnectionErrorDetection,
  resolveMaxConcurrency,
  resolveGitIndexLockWaitSeconds,
  resolveMaxConcurrentRuns,
  resolvePinnedRateLimitPolicy,
  resolveGradeExecution,
  resolveGradeSameAgentPolicy,
  resolveRegisterExecution,
  resolveRegisterPostReview,
  resolveRateLimitDetection,
  resolveRateLimitPolicy,
  type ExecDefaultsConfig,
  type RateLimitPolicy,
} from "../../../src/exec/agent-config.js";
import { runParentValidations } from "../../../src/exec/parent-validation.js";

function withProjectParentValidationOverrides(
  run: Record<string, unknown>,
  check: (paths: { defaults: string; project1: string; project2: string; root: string }) => void,
  shared: unknown[] = [
    "lint-fm",
    "lint-md",
    "lint-ts",
    "typecheck",
    "test-unit",
    "test-integration",
    "validate-schema",
  ],
): void {
  const root = mkdtempSync(join(tmpdir(), "specdojo-project-parent-validation-exclude-"));
  const originalCwd = process.cwd();
  try {
    const configDir = join(root, ".specdojo");
    const defaults = join(configDir, "exec-defaults.yaml");
    mkdirSync(configDir, { recursive: true });
    mkdirSync(join(root, "specdojo-lp"));
    writeFileSync(
      defaults,
      JSON.stringify({
        pipeline: { parent_validations: shared, parent_validation_concurrency: 2 },
      }),
    );
    writeFileSync(
      join(configDir, "specdojo.config.json"),
      JSON.stringify({
        version: 1,
        current_project: "prj-0001",
        projects: {
          "prj-0001": {
            base_path: "docs/prj-0001",
            execution_path: "execution",
            run: { exec_defaults: ".specdojo/exec-defaults.yaml" },
          },
          "prj-0002": {
            base_path: "docs/prj-0002",
            execution_path: "execution",
            repos: [{ name: "specdojo-lp", path: "specdojo-lp" }],
            run: { exec_defaults: ".specdojo/exec-defaults.yaml", ...run },
          },
        },
      }),
    );
    process.chdir(root);
    check({
      defaults,
      project1: join(root, "docs/prj-0001/execution"),
      project2: join(root, "docs/prj-0002/execution"),
      root,
    });
  } finally {
    process.chdir(originalCwd);
    rmSync(root, { recursive: true, force: true });
  }
}

describe("parent validation config", () => {
  it("loads allowlisted IDs and rejects unknown IDs", () => {
    const root = mkdtempSync(join(tmpdir(), "specdojo-parent-validation-config-"));
    try {
      const validPath = join(root, "valid.yaml");
      writeFileSync(
        validPath,
        "pipeline:\n  parent_validations:\n    - validate-schema\n    - test-unit\n    - test-integration\n",
        "utf8",
      );
      expect(loadExecDefaultsConfig(validPath).pipeline?.parent_validations).toEqual([
        "validate-schema",
        "test-unit",
        "test-integration",
      ]);

      const invalidPath = join(root, "invalid.yaml");
      writeFileSync(
        invalidPath,
        "pipeline:\n  parent_validations:\n    - npm-run-arbitrary\n",
        "utf8",
      );
      expect(() => loadExecDefaultsConfig(invalidPath)).toThrow(/Unknown parent validation id/);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("loads { id, repo } assignments beside plain IDs and rejects a missing repo", () => {
    const root = mkdtempSync(join(tmpdir(), "specdojo-parent-validation-config-"));
    try {
      const validPath = join(root, "valid.yaml");
      writeFileSync(
        validPath,
        [
          "pipeline:",
          "  parent_validations:",
          "    - lint-md",
          "    - { id: test-unit, repo: app1 }",
          "    - { id: test-unit, repo: app2 }",
          "",
        ].join("\n"),
        "utf8",
      );
      expect(loadExecDefaultsConfig(validPath).pipeline?.parent_validations).toEqual([
        "lint-md",
        { id: "test-unit", repo: "app1" },
        { id: "test-unit", repo: "app2" },
      ]);

      const invalidPath = join(root, "invalid.yaml");
      writeFileSync(
        invalidPath,
        "pipeline:\n  parent_validations:\n    - { id: test-unit }\n",
        "utf8",
      );
      expect(() => loadExecDefaultsConfig(invalidPath)).toThrow(
        /must set repo, paths, parallel or related/,
      );
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("appends only the selected project's parent validations and records product evidence", async () => {
    const root = mkdtempSync(join(tmpdir(), "specdojo-project-parent-validation-"));
    const originalCwd = process.cwd();
    try {
      const configDir = join(root, ".specdojo");
      const defaultsPath = join(configDir, "exec-defaults.yaml");
      const productPath = join(root, "specdojo-lp");
      const project1Execution = join(root, "docs/prj-0001/execution");
      const project2Execution = join(root, "docs/prj-0002/execution");
      mkdirSync(configDir, { recursive: true });
      mkdirSync(productPath, { recursive: true });
      writeFileSync(defaultsPath, "pipeline:\n  parent_validations:\n    - test-unit\n", "utf8");
      writeFileSync(
        join(configDir, "specdojo.config.json"),
        JSON.stringify({
          version: 1,
          current_project: "prj-0001",
          projects: {
            "prj-0001": {
              base_path: "docs/prj-0001",
              execution_path: "execution",
              run: { exec_defaults: ".specdojo/exec-defaults.yaml" },
            },
            "prj-0002": {
              base_path: "docs/prj-0002",
              execution_path: "execution",
              repos: [{ name: "specdojo-lp", path: "specdojo-lp" }],
              run: {
                exec_defaults: ".specdojo/exec-defaults.yaml",
                parent_validations: [
                  { id: "typecheck", repo: "specdojo-lp" },
                  { id: "lint-ts", repo: "specdojo-lp" },
                ],
              },
            },
          },
        }),
        "utf8",
      );
      process.chdir(root);

      expect(
        loadExecDefaultsConfig(defaultsPath, project1Execution).pipeline?.parent_validations,
      ).toEqual(["test-unit"]);
      const project2Validations = loadExecDefaultsConfig(defaultsPath, project2Execution).pipeline
        ?.parent_validations;
      const expectedProject2Validations = [
        "test-unit",
        { id: "typecheck", repo: "specdojo-lp" },
        { id: "lint-ts", repo: "specdojo-lp" },
      ];
      expect(project2Validations).toEqual(expectedProject2Validations);
      expect(
        loadExecDefaultsConfig(
          defaultsPath,
          join(root, "worktrees/PJR-TEST/project/docs/prj-0002/execution"),
        ).pipeline?.parent_validations,
      ).toEqual(expectedProject2Validations);

      const evidence = await runParentValidations(
        project2Validations,
        { project: root, repos: { "specdojo-lp": productPath } },
        async () => ({ exitCode: 0, stdout: "ok", stderr: "" }),
      );
      expect(evidence).toEqual([
        expect.objectContaining({ id: "test-unit", source: "runner", repo: "project" }),
        expect.objectContaining({ id: "typecheck", source: "runner", repo: "specdojo-lp" }),
        expect.objectContaining({ id: "lint-ts", source: "runner", repo: "specdojo-lp" }),
      ]);
    } finally {
      process.chdir(originalCwd);
      rmSync(resolve(root), { recursive: true, force: true });
    }
  });

  it("excludes main-product checks only for prj-0002 before appending LP checks", () => {
    withProjectParentValidationOverrides(
      {
        parent_validations_exclude: [
          "lint-ts",
          "typecheck",
          "test-unit",
          "test-integration",
          "validate-schema",
        ],
        parent_validations: [{ id: "typecheck", repo: "specdojo-lp" }],
      },
      ({ defaults, project1, project2, root }) => {
        const unchanged = loadExecDefaultsConfig(defaults, project1);
        const expected = ["lint-fm", "lint-md", { id: "typecheck", repo: "specdojo-lp" }];
        expect(loadExecDefaultsConfig(defaults, project2).pipeline).toEqual({
          parent_validations: expected,
          parent_validation_concurrency: 2,
        });
        expect(
          loadExecDefaultsConfig(
            defaults,
            join(root, "worktrees/PJR-TEST/project/docs/prj-0002/execution"),
          ).pipeline?.parent_validations,
        ).toEqual(expected);
        expect(loadExecDefaultsConfig(defaults, project1)).toEqual(unchanged);
        expect(unchanged.pipeline?.parent_validations).toEqual([
          "lint-fm",
          "lint-md",
          "lint-ts",
          "typecheck",
          "test-unit",
          "test-integration",
          "validate-schema",
        ]);
        expect(loadExecDefaultsConfig(defaults)).toEqual(unchanged);
      },
    );
  });

  it.each([{}, { parent_validations_exclude: [] }])(
    "preserves shared checks and append behavior with %j",
    (overrides) => {
      withProjectParentValidationOverrides(
        { ...overrides, parent_validations: ["lint-md"] },
        ({ defaults, project2 }) => {
          expect(loadExecDefaultsConfig(defaults, project2).pipeline?.parent_validations).toEqual([
            "test-unit",
            "lint-md",
          ]);
        },
        ["test-unit"],
      );
    },
  );

  it.each([
    { shared: ["typecheck"], exclude: [{ id: "typecheck", repo: "project" }] },
    { shared: [{ id: "typecheck", repo: "project" }], exclude: ["typecheck"] },
  ])("treats strings and explicit project assignments equally: %j", ({ shared, exclude }) => {
    withProjectParentValidationOverrides(
      { parent_validations_exclude: exclude },
      ({ defaults, project2 }) => {
        expect(loadExecDefaultsConfig(defaults, project2).pipeline?.parent_validations).toEqual([]);
      },
      shared,
    );
  });

  it("matches exclusions by repository and allows appending a removed pair again", () => {
    withProjectParentValidationOverrides(
      {
        parent_validations_exclude: [{ id: "typecheck", repo: "specdojo-lp" }],
        parent_validations: [{ id: "typecheck", repo: "specdojo-lp" }],
      },
      ({ defaults, project2 }) => {
        expect(loadExecDefaultsConfig(defaults, project2).pipeline?.parent_validations).toEqual([
          "typecheck",
          "lint-md",
          { id: "typecheck", repo: "specdojo-lp" },
        ]);
      },
      [{ id: "typecheck", repo: "specdojo-lp" }, "typecheck", "lint-md"],
    );
  });

  it("keeps product checks when excluding the same plain ID in the project repository", () => {
    withProjectParentValidationOverrides(
      { parent_validations_exclude: ["typecheck"] },
      ({ defaults, project2 }) => {
        expect(loadExecDefaultsConfig(defaults, project2).pipeline?.parent_validations).toEqual([
          { id: "typecheck", repo: "specdojo-lp" },
        ]);
      },
      ["typecheck", { id: "typecheck", repo: "specdojo-lp" }],
    );
  });

  it.each([
    { run: { parent_validations_exclude: "test-unit" }, error: /must be an array/ },
    { run: { parent_validations_exclude: null }, error: /must be an array/ },
    {
      run: { parent_validations_exclude: ["arbitrary-command"] },
      error: /Unknown parent validation id/,
    },
    {
      run: { parent_validations: ["arbitrary-command"] },
      error: /Unknown parent validation id/,
    },
    {
      run: { parent_validations_exclude: ["build"] },
      error: /run\.parent_validations_exclude: build is not present in shared/,
    },
    {
      run: { parent_validations_exclude: [{ id: "typecheck", repo: "specdojo-lp" }] },
      error: /specdojo-lp:typecheck is not present in shared/,
    },
    {
      run: { parent_validations_exclude: ["lint-md", { id: "lint-md", repo: "project" }] },
      error: /Duplicate parent validation id/,
    },
    {
      run: {
        parent_validations_exclude: [{ id: "lint-md", repo: "project", command: "evil" }],
      },
      error: /unknown key/,
    },
    {
      run: { parent_validations_exclude: ["test-unit"], parent_validations: ["lint-md"] },
      error: /Duplicate parent validation id/,
    },
    {
      run: {
        parent_validations_exclude: ["test-unit"],
        parent_validations: ["build", { id: "build", repo: "project" }],
      },
      error: /Duplicate parent validation id/,
    },
    {
      run: { parent_validations_exclude: ["build"], parent_validations: ["build"] },
      error: /build is not present in shared/,
    },
  ])("rejects invalid project overrides before returning defaults: %j", ({ run, error }) => {
    withProjectParentValidationOverrides(run, ({ defaults, project2 }) => {
      expect(() => loadExecDefaultsConfig(defaults, project2)).toThrow(error);
    });
  });

  it.each([
    { shared: ["arbitrary-command"], exclude: ["arbitrary-command"], error: /Unknown/ },
    { shared: ["lint-md", "lint-md"], exclude: ["lint-md"], error: /Duplicate/ },
  ])("does not hide invalid shared defaults with exclusions: %j", ({ shared, exclude, error }) => {
    withProjectParentValidationOverrides(
      { parent_validations_exclude: exclude },
      ({ defaults, project2 }) => {
        expect(() => loadExecDefaultsConfig(defaults, project2)).toThrow(error);
      },
      shared,
    );
  });
});

const globalPolicy: RateLimitPolicy = {
  on_non_critical: { action: "skip" },
  on_critical: {
    action: "try_next",
    retry: {
      max_attempts: 3,
      initial_wait_seconds: 60,
      backoff_multiplier: 3,
      max_wait_seconds: 600,
    },
    on_exhausted: "block",
  },
};

const config: ExecDefaultsConfig = {
  connection_error_detection: {
    stderr_patterns: ["ECONNREFUSED"],
  },
  rate_limit_detection: {
    exit_codes: [1],
    stderr_patterns: ["rate limit", "429"],
  },
  rate_limit_policy: globalPolicy,
  providers: {
    claude: {
      rate_limit_detection: {
        stderr_patterns: ["rate limit", "429", "overloaded", "session limit"],
      },
    },
    opencode: {
      max_concurrency: 1,
      connection_error_detection: {
        stderr_patterns: ["Cannot connect to API", "connection refused"],
      },
      rate_limit_detection: {
        exit_codes: [],
        stderr_patterns: ["timeout", "out of memory"],
      },
      rate_limit_policy: {
        on_non_critical: { action: "skip" },
        on_critical: {
          action: "try_next",
          retry: {
            max_attempts: 3,
            initial_wait_seconds: 120,
            backoff_multiplier: 2,
            max_wait_seconds: 600,
          },
          on_exhausted: "block",
        },
      },
    },
  },
};

describe("resolveConnectionErrorDetection", () => {
  it("returns the provider override when present", () => {
    expect(resolveConnectionErrorDetection(config, "opencode")?.stderr_patterns).toEqual([
      "Cannot connect to API",
      "connection refused",
    ]);
  });

  it("falls back to the global detection", () => {
    expect(resolveConnectionErrorDetection(config, "codex")).toBe(
      config.connection_error_detection,
    );
  });
});

describe("resolveRateLimitDetection", () => {
  it("returns the provider override when present", () => {
    const actual = resolveRateLimitDetection(config, "claude");

    expect(actual?.stderr_patterns).toEqual(["rate limit", "429", "overloaded", "session limit"]);
  });

  it("lets a provider drop generic exit_codes via its own override", () => {
    const actual = resolveRateLimitDetection(config, "opencode");

    expect(actual?.exit_codes).toEqual([]);
    expect(actual?.stderr_patterns).toEqual(["timeout", "out of memory"]);
  });

  it("falls back to the global detection for a provider without an override", () => {
    const actual = resolveRateLimitDetection(config, "codex");

    expect(actual).toBe(config.rate_limit_detection);
  });

  it("falls back to the global detection when no provider is given", () => {
    const actual = resolveRateLimitDetection(config, undefined);

    expect(actual).toBe(config.rate_limit_detection);
  });
});

describe("resolveRateLimitPolicy", () => {
  it("returns the provider override policy when present", () => {
    const actual = resolveRateLimitPolicy(config, "opencode");

    expect(actual?.on_critical.retry.initial_wait_seconds).toBe(120);
  });

  it("resolves detection and policy independently", () => {
    // claude overrides detection only, so its policy must fall back to the global one.
    const actual = resolveRateLimitPolicy(config, "claude");

    expect(actual).toBe(globalPolicy);
  });

  it("falls back to the global policy for a provider without an override", () => {
    const actual = resolveRateLimitPolicy(config, "codex");

    expect(actual).toBe(globalPolicy);
  });
});

describe("resolvePinnedRateLimitPolicy", () => {
  it("keeps stop and an eight-hour maximum as backward-compatible defaults", () => {
    expect(resolvePinnedRateLimitPolicy({})).toEqual({
      action: "stop",
      maxWaitSeconds: 28_800,
    });
  });

  it("resolves provider-specific pinned fallback defaults", () => {
    const configured: ExecDefaultsConfig = {
      providers: {
        codex: {
          rate_limit_policy: {
            ...globalPolicy,
            pinned: {
              action: "fallback",
              max_wait_seconds: 120,
              fallback_executor_by: "claude-executor",
            },
          },
        },
      },
    };

    expect(resolvePinnedRateLimitPolicy(configured, "codex")).toEqual({
      action: "fallback",
      maxWaitSeconds: 120,
      fallbackExecutorBy: "claude-executor",
    });
  });
});

describe("resolveMaxConcurrency", () => {
  it("returns the provider cap when set to a positive integer", () => {
    expect(resolveMaxConcurrency(config, "opencode")).toBe(1);
  });

  it("returns undefined for a provider without a cap", () => {
    expect(resolveMaxConcurrency(config, "claude")).toBeUndefined();
  });

  it("returns undefined when no provider is given", () => {
    expect(resolveMaxConcurrency(config, undefined)).toBeUndefined();
  });

  it("treats a non-positive or non-integer cap as no limit", () => {
    const bad: ExecDefaultsConfig = {
      providers: {
        opencode: { max_concurrency: 0 },
        codex: { max_concurrency: 2.5 },
      },
    };

    expect(resolveMaxConcurrency(bad, "opencode")).toBeUndefined();
    expect(resolveMaxConcurrency(bad, "codex")).toBeUndefined();
  });
});

describe("createProviderCapacityTracker", () => {
  it("stops granting capacity once a capped provider reaches its limit", () => {
    const tracker = createProviderCapacityTracker(config);

    expect(tracker.hasCapacity("opencode")).toBe(true);
    tracker.reserve("opencode");

    expect(tracker.hasCapacity("opencode")).toBe(false);
  });

  it("releases capacity when a capped provider's running task finishes", () => {
    const tracker = createProviderCapacityTracker(config);

    tracker.reserve("opencode");
    expect(tracker.hasCapacity("opencode")).toBe(false);

    tracker.release("opencode");
    expect(tracker.hasCapacity("opencode")).toBe(true);
  });

  it("never limits a provider that has no cap", () => {
    const tracker = createProviderCapacityTracker(config);

    tracker.reserve("claude");
    tracker.reserve("claude");

    expect(tracker.hasCapacity("claude")).toBe(true);
  });

  it("tracks each provider independently", () => {
    const tracker = createProviderCapacityTracker(config);

    tracker.reserve("opencode");

    expect(tracker.hasCapacity("opencode")).toBe(false);
    expect(tracker.hasCapacity("codex")).toBe(true);
  });

  it("grants capacity when the provider is undefined", () => {
    const tracker = createProviderCapacityTracker(config);

    expect(tracker.hasCapacity(undefined)).toBe(true);
  });
});

describe("ProviderConcurrencyGate", () => {
  it("同じ provider の処理を max_concurrency までに制限する", async () => {
    const gate = new ProviderConcurrencyGate(config);
    const events: string[] = [];
    let releaseFirst!: () => void;
    let markFirstStarted!: () => void;
    const firstStarted = new Promise<void>((resolve) => {
      markFirstStarted = resolve;
    });
    const holdFirst = new Promise<void>((resolve) => {
      releaseFirst = resolve;
    });

    const first = gate.run("opencode", async () => {
      events.push("first:start");
      markFirstStarted();
      await holdFirst;
      events.push("first:end");
    });
    await firstStarted;
    const second = gate.run("opencode", async () => {
      events.push("second:start");
    });
    await Promise.resolve();

    expect(events).toEqual(["first:start"]);
    releaseFirst();
    await Promise.all([first, second]);
    expect(events).toEqual(["first:start", "first:end", "second:start"]);
  });

  it("別 provider の処理は待たせない", async () => {
    const gate = new ProviderConcurrencyGate(config);
    let releaseOpencode!: () => void;
    let markOpencodeStarted!: () => void;
    const opencodeStarted = new Promise<void>((resolve) => {
      markOpencodeStarted = resolve;
    });
    const holdOpencode = new Promise<void>((resolve) => {
      releaseOpencode = resolve;
    });

    const capped = gate.run("opencode", async () => {
      markOpencodeStarted();
      await holdOpencode;
    });
    await opencodeStarted;
    await expect(gate.run("claude", async () => "done")).resolves.toBe("done");
    releaseOpencode();
    await capped;
  });

  it("lockRoot を共有する別の gate（別プロセス相当）とも max_concurrency を共有する", async () => {
    const lockRoot = mkdtempSync(join(tmpdir(), "specdojo-provider-gate-"));
    try {
      const waits: string[] = [];
      const primaryRun = new ProviderConcurrencyGate(config, lockRoot, () => undefined);
      const joinedRun = new ProviderConcurrencyGate(config, lockRoot, (line) => waits.push(line));
      let active = 0;
      let maxActive = 0;
      const agent = async (): Promise<void> => {
        active++;
        maxActive = Math.max(maxActive, active);
        await new Promise((resolve) => setTimeout(resolve, 30));
        active--;
      };

      await Promise.all([
        primaryRun.run("opencode", agent, "PJR-AAAA executor"),
        joinedRun.run("opencode", agent, "PJR-BBBB executor"),
      ]);

      expect(maxActive).toBe(1);
      expect(waits).toEqual([
        "  Waiting for opencode slot held by another exec run (max_concurrency: 1): PJR-BBBB executor\n",
      ]);
    } finally {
      rmSync(lockRoot, { recursive: true, force: true });
    }
  });

  it.each([
    { name: "上限を 2 に変えると 2 件まで", cap: 2, expected: 2 },
    { name: "上限を省略すると 4 件とも", cap: undefined, expected: 4 },
  ])("$name 同時に動かし、残りは枠の解放後に動かす", async ({ cap, expected }) => {
    const gate = new ProviderConcurrencyGate({
      providers: { claude: cap === undefined ? {} : { max_concurrency: cap } },
    });
    const releases: Array<() => void> = [];
    let active = 0;
    let maxActive = 0;
    const calls = Array.from({ length: 4 }, () =>
      gate.run("claude", async () => {
        active++;
        maxActive = Math.max(maxActive, active);
        await new Promise<void>((resolve) => releases.push(resolve));
        active--;
      }),
    );

    await vi.waitFor(() => expect(releases).toHaveLength(expected));
    for (let released = 0; released < calls.length; released++) {
      await vi.waitFor(() => expect(releases.length).toBeGreaterThan(released));
      releases[released]!();
    }
    await Promise.all(calls);

    expect(maxActive).toBe(expected);
  });

  it("上限の無い provider は lockRoot があっても枠を取らない", async () => {
    const lockRoot = mkdtempSync(join(tmpdir(), "specdojo-provider-gate-"));
    try {
      const gate = new ProviderConcurrencyGate(config, lockRoot);

      await expect(gate.run("claude", async () => "done")).resolves.toBe("done");

      expect(existsSync(providerSlotPoolPath(lockRoot, "claude"))).toBe(false);
    } finally {
      rmSync(lockRoot, { recursive: true, force: true });
    }
  });
});

describe("resolveMaxConcurrentRuns", () => {
  it("未指定・不正値は既定値にし、正の整数はそのまま使う", () => {
    expect(resolveMaxConcurrentRuns({})).toBe(DEFAULT_MAX_CONCURRENT_RUNS);
    expect(resolveMaxConcurrentRuns({ run: { max_concurrent_runs: 0 } })).toBe(
      DEFAULT_MAX_CONCURRENT_RUNS,
    );
    expect(resolveMaxConcurrentRuns({ run: { max_concurrent_runs: 2.5 } })).toBe(
      DEFAULT_MAX_CONCURRENT_RUNS,
    );
    expect(resolveMaxConcurrentRuns({ run: { max_concurrent_runs: 1 } })).toBe(1);
    expect(resolveMaxConcurrentRuns({ run: { max_concurrent_runs: 6 } })).toBe(6);
  });
});

describe("resolveGitIndexLockWaitSeconds", () => {
  it("未指定では 20 分、0 以上の整数はそのまま使う", () => {
    expect(resolveGitIndexLockWaitSeconds({})).toBe(DEFAULT_GIT_INDEX_LOCK_WAIT_SECONDS);
    expect(DEFAULT_GIT_INDEX_LOCK_WAIT_SECONDS).toBe(1200);
    expect(resolveGitIndexLockWaitSeconds({ run: { git_index_lock_wait_seconds: 0 } })).toBe(0);
    expect(resolveGitIndexLockWaitSeconds({ run: { git_index_lock_wait_seconds: 300 } })).toBe(300);
  });

  it("負の数・小数・数値以外を設定エラーにする", () => {
    for (const value of [-1, 2.5, "600"]) {
      const config = {
        run: { git_index_lock_wait_seconds: value },
      } as unknown as ExecDefaultsConfig;
      expect(() => resolveGitIndexLockWaitSeconds(config)).toThrow(
        /run\.git_index_lock_wait_seconds in exec-defaults must be a non-negative integer/,
      );
    }
  });
});

describe("resolveRegisterExecution", () => {
  it("未指定では互換性のため in-place、設定時は指定値を使う", () => {
    expect(resolveRegisterExecution({})).toBe(DEFAULT_REGISTER_EXECUTION);
    expect(resolveRegisterExecution({ run: { register_execution: "in-place" } })).toBe("in-place");
    expect(resolveRegisterExecution({ run: { register_execution: "worktree" } })).toBe("worktree");
  });

  it("未知の値を設定エラーにする", () => {
    const config = { run: { register_execution: "temporary" } } as unknown as ExecDefaultsConfig;
    expect(() => resolveRegisterExecution(config)).toThrow(/run\.register_execution/);
  });
});

describe("resolveGradeExecution", () => {
  it("未指定では in-place、設定時は指定値を使う", () => {
    expect(resolveGradeExecution({})).toBe("in-place");
    expect(resolveGradeExecution({ run: { grade_execution: "worktree" } })).toBe("worktree");
    expect(resolveGradeExecution({ run: { grade_execution: "in-place" } })).toBe("in-place");
  });

  it("未知の値を設定エラーにする", () => {
    const config = { run: { grade_execution: "nested" } } as unknown as ExecDefaultsConfig;
    expect(() => resolveGradeExecution(config)).toThrow(/run\.grade_execution/);
  });
});

describe("resolveGradeSameAgentPolicy", () => {
  it("未指定では warn、設定時は指定値を使う", () => {
    expect(resolveGradeSameAgentPolicy({})).toBe("warn");
    expect(resolveGradeSameAgentPolicy({ run: { grade_same_agent: "stop" } })).toBe("stop");
    expect(resolveGradeSameAgentPolicy({ run: { grade_same_agent: "warn" } })).toBe("warn");
  });

  it("未知の値を設定エラーにする", () => {
    const config = { run: { grade_same_agent: "block" } } as unknown as ExecDefaultsConfig;
    expect(() => resolveGradeSameAgentPolicy(config)).toThrow(/run\.grade_same_agent/);
  });
});

describe("resolveRegisterPostReview", () => {
  it("既定では無効で、boolean の明示値を使う", () => {
    expect(resolveRegisterPostReview({})).toBe(false);
    expect(resolveRegisterPostReview({ run: { register_post_review: true } })).toBe(true);
    expect(resolveRegisterPostReview({ run: { register_post_review: false } })).toBe(false);
  });

  it("boolean 以外を設定エラーにする", () => {
    const config = { run: { register_post_review: "yes" } } as unknown as ExecDefaultsConfig;
    expect(() => resolveRegisterPostReview(config)).toThrow(/run\.register_post_review/);
  });
});
