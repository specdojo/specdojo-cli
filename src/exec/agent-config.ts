import { existsSync } from "node:fs";
import { isAbsolute, join, relative, resolve } from "node:path";
import { listFilesRecursive, readYaml } from "./shared.js";
import { acquirePoolSlot, releaseLock } from "./slot-lock.js";
import {
  getProjectExecutionPath,
  loadConfig,
  specdojoRootDir,
  type AgentMode,
  type AgentProvider,
  type ProjectMember,
} from "../shared/specdojo-config.js";
import type { AgentLimitKind } from "./limit.js";
import type { Proficiency } from "./types.js";
import {
  resolveParentValidationConcurrency,
  resolveParentValidationAssignments,
  resolveParentValidationDefinitions,
  type ParentValidationEntry,
} from "./parent-validation.js";
import { resolveCommitHookSkips, type CommitHookSkip } from "./commit-hook-skips.js";
import type { GradeSameAgentPolicy } from "../shared/agent-plan.js";
import { configureIndexLockWait, DEFAULT_INDEX_LOCK_WAIT_MS } from "../shared/git.js";
import {
  OPENCODE_CONFIG_CONTENT_ENV,
  opencodeAgentNameFromCommand,
  opencodeAllowCommandsConfig,
} from "./opencode-permissions.js";
import { resolvePostIntegrationEntries, type PostIntegrationEntry } from "./post-integration.js";
import { resolveTestCodeScanConfig, type TestCodeScanConfig } from "./test-code-scan-gate.js";
import { resolveWatchRemedies, type WatchRemedyConfig } from "./watch-remedy.js";

// ── Types for .specdojo/exec-defaults.yaml (global + per-provider) ─────────────

export type AgentErrorDetection = {
  exit_codes?: number[];
  stderr_patterns?: string[];
  // When true (the default), stderr_patterns only count as an error signal if the agent process
  // also exited non-zero. This avoids false positives where a successful run merely echoes a
  // configured phrase. Set to false to match patterns regardless of exit code.
  stderr_requires_nonzero_exit?: boolean;
};

export type RateLimitDetection = AgentErrorDetection;

// Connection failures use the same provider-scoped, exit-code/pattern matching mechanism as
// rate limits, but have a different recovery policy: a configured pinned fallback is tried once
// without applying --on-rate-limit wait/stop semantics.
export type ConnectionErrorDetection = AgentErrorDetection;

export type RateLimitRetry = {
  max_attempts: number;
  initial_wait_seconds: number;
  backoff_multiplier: number;
  max_wait_seconds: number;
};

export type RateLimitPolicy = {
  // Used only when the provider output has no explicit reset time or retry-after. Omitted kinds
  // stay blocked without an estimated resume time.
  cooldown_seconds?: Partial<Record<AgentLimitKind, number>>;
  // Compatibility-only field, still required by the schema. Ignored at runtime;
  // automatic selection uses on_critical.retry for both critical and non-critical tasks.
  on_non_critical: {
    action: "skip";
  };
  on_critical: {
    action: "try_next";
    retry: RateLimitRetry;
    on_exhausted: "block";
  };
  /** Behaviour after a rate limit when a concrete agent was selected by name. */
  pinned?: {
    action?: "stop" | "wait" | "fallback";
    /** Maximum time a single in-process wait may hold the run (default: 8 hours). */
    max_wait_seconds?: number;
    fallback_executor_by?: string;
    fallback_reporter_by?: string;
  };
};

// Placeholder name -> value pairs inserted into command_template as-is.
export type CommandVariableSet = Record<string, string>;

// Extra command_template variables resolved by member attributes. Lower-priority layers are
// applied first, so a nickname-specific value can intentionally override a proficiency- or
// mode-specific default.
export type CommandParams = {
  by_mode?: Partial<Record<AgentMode, CommandVariableSet>>;
  by_proficiency?: Partial<Record<Proficiency, CommandVariableSet>>;
  by_nickname?: Record<string, CommandVariableSet>;
};

// Per-provider override. Each present key fully replaces the matching global
// value for members of this provider; absent keys fall back to the global value.
// command_template / command_params have no global counterpart.
export type ProviderOverride = {
  // Non-interactive launch command template for this provider's agents. Built-in
  // placeholders {nickname}, {model}, {effort}, {mode}, {proficiency} expand to the member's
  // attributes; model and effort fall back to command_params when omitted on the member; other
  // additional placeholders come from command_params.
  command_template?: string;
  command_params?: CommandParams;
  // claude / opencode: extra `Bash(...)` permission rules for edit-mode launch commands (claude:
  // `--allowedTools`; opencode: the agent's `permission.bash` via `OPENCODE_CONFIG_CONTENT`). They survive `config scaffold --force`.
  allow_commands?: string[];
  rate_limit_detection?: RateLimitDetection;
  connection_error_detection?: ConnectionErrorDetection;
  rate_limit_policy?: RateLimitPolicy;
  // Maximum number of this provider's agents allowed to run concurrently within a single
  // `exec run` round. Caps a provider that shares a constrained resource (e.g. opencode's
  // local single-model Ollama host) without lowering the global `--parallel` for other
  // providers. Absent or non-positive means no per-provider limit.
  max_concurrency?: number;
  // Seconds an agent CLI of this provider may run before the runner stops its process group and
  // blocks the run (PJR-K8F1). Absent means no limit: the runner waits for the CLI to exit.
  agent_timeout_seconds?: number;
};

export type RegisterDifficulty = "hard" | "medium" | "easy";

export type DifficultyAgentRoute = {
  executor_by: string;
  reporter_by: string;
  on_rate_limit: "stop" | "wait" | "fallback";
  fallback_executor_by?: string;
  fallback_reporter_by?: string;
};

export type ExecDefaultsConfig = {
  run?: {
    // Default execution location for register items. Omitted keeps the historical in-place
    // behavior so existing repositories do not start creating worktrees after an upgrade.
    register_execution?: "in-place" | "worktree";
    // Default execution location for `grade run` (PJR-SG6X). Named after register_execution and
    // takes the same values; omitted keeps grading in the current working tree.
    grade_execution?: "in-place" | "worktree";
    // What `grade run` does when the grader is the roster agent that wrote the document
    // (PJR-K609). Omitted warns, records the match in the result, and grades.
    grade_same_agent?: "warn" | "stop";
    // Run a read-only completion review after a register worktree has been integrated. Disabled by
    // default because it can invoke additional agents and automatically close todo/issue items.
    register_post_review?: boolean;
    // Maximum number of `exec run` processes that may run at once for one project, counting the
    // primary run and every `--join` run (default 4). 1 disables `--join`.
    max_concurrent_runs?: number;
    // Seconds the runner's Git operations wait for index.lock to be released (default 1200).
    git_index_lock_wait_seconds?: number;
  };
  pipeline?: {
    // A string runs in the project repository; `{ id, repo }` runs in the named repository.
    parent_validations?: ParentValidationEntry[];
    post_integration?: PostIntegrationEntry[];
    parent_validation_concurrency?: number;
    // Hook commands the runner's integration commit skips once the covering parent validations
    // passed (PJR-T01P). Manual commits keep every hook.
    commit_hook_skips?: CommitHookSkip[];
    // Write the edit result from executor evidence without the reporter agent when the facts are
    // complete (PJR-T01P). Review results and blocked runs still use the reporter.
    mechanical_result?: boolean;
    // Scan of the test code a run changed, before the parent validations execute it, and the
    // human approvals that let a flagged file run.
    test_code_scan?: TestCodeScanConfig;
  };
  rate_limit_detection?: RateLimitDetection;
  connection_error_detection?: ConnectionErrorDetection;
  rate_limit_policy?: RateLimitPolicy;
  // Register pipeline selection by the difficulty declared on an item. CLI stage and recovery
  // options override the matching route; an absent route preserves priority-based selection.
  routing?: Partial<Record<RegisterDifficulty, DifficultyAgentRoute>>;
  // Providers whose agents automatic selection may use. Omitted means every provider in the roster;
  // an agent selected by name runs regardless of this list.
  auto_select_providers?: AgentProvider[];
  providers?: Partial<Record<AgentProvider, ProviderOverride>>;
  // 見張り（orchestrator watch-scan）が種類ごとに打つ手当て（PJR-3M4M）。省略時は手を打たない。
  watch?: WatchRemedyConfig;
};

const AGENT_PROVIDERS: readonly unknown[] = [
  "opencode",
  "claude",
  "codex",
  "copilot",
  "antigravity",
  "custom",
] satisfies AgentProvider[];

/** Validate `auto_select_providers`. A typo must not silently exclude or include a provider. */
export function resolveAutoSelectProviders(
  config: ExecDefaultsConfig,
): readonly AgentProvider[] | undefined {
  const raw: unknown = config.auto_select_providers;
  if (raw === undefined) return undefined;
  if (!Array.isArray(raw) || !raw.every((name) => AGENT_PROVIDERS.includes(name))) {
    throw new Error(
      `auto_select_providers in exec-defaults must be a list of ${AGENT_PROVIDERS.join(", ")}: ${JSON.stringify(raw)}`,
    );
  }
  return raw as AgentProvider[];
}

/** Whether automatic selection may use the member. Members without a provider are not limited. */
export function isAutoSelectable(
  config: ExecDefaultsConfig,
  member: Pick<ProjectMember, "provider">,
): boolean {
  const providers = resolveAutoSelectProviders(config);
  return !providers || !member.provider || providers.includes(member.provider);
}

/** Suffix for "no agent" messages, so an excluded provider is not mistaken for a missing one. */
export function autoSelectHint(config: ExecDefaultsConfig): string {
  const providers = resolveAutoSelectProviders(config);
  return providers ? ` (auto_select_providers: [${providers.join(", ")}])` : "";
}

// ── Launch command resolution ───────────────────────────────────────────────
// A member's launch command comes from its provider's command_template expanded with
// member attributes. The member-level `command` is an escape hatch for template-less
// setups (e.g. provider: custom) and always wins when present.

type CommandMemberAttributes = Pick<
  ProjectMember,
  "nickname" | "provider" | "model" | "effort" | "mode" | "proficiency" | "command" | "disabled"
>;

const PLACEHOLDER_PATTERN = /\{([a-z][a-z0-9_]*)\}/g;
const BUILTIN_VARIABLE_NAMES = new Set(["nickname", "mode", "proficiency"]);

// Mirror of the nickname pattern in docs/specdojo/schemas/v1/agent-members.schema.yaml.
// The runtime loader validates the registry; this remains defense in depth immediately before
// command_template interpolation and shell execution.
const NICKNAME_PATTERN = /^[a-z0-9][a-z0-9_-]{0,62}$/;

// True when the member has any command source: an explicit override or a provider
// command_template. Used to filter selectable agents without expanding the template.
export function hasMemberCommandSource(
  config: ExecDefaultsConfig,
  member: CommandMemberAttributes,
): boolean {
  if (member.command?.trim()) return true;
  if (!member.provider) return false;
  return Boolean(config.providers?.[member.provider]?.command_template);
}

function buildCommandVariables(
  provider: AgentProvider,
  member: CommandMemberAttributes,
  params: CommandParams | undefined,
): Map<string, string> {
  const variables = new Map<string, string>();
  if (!NICKNAME_PATTERN.test(member.nickname)) {
    throw new Error(
      `Invalid nickname ${JSON.stringify(member.nickname)} for provider ${provider}: ` +
        `must match ${NICKNAME_PATTERN.source} (agent-members.schema.yaml). ` +
        `nickname is expanded into command_template and executed with shell: true; ` +
        `refusing to build a command.`,
    );
  }
  variables.set("nickname", member.nickname);
  if (member.mode) variables.set("mode", member.mode);
  if (member.proficiency) variables.set("proficiency", member.proficiency);

  const byMode = member.mode ? params?.by_mode?.[member.mode] : undefined;
  const byProficiency = member.proficiency
    ? params?.by_proficiency?.[member.proficiency]
    : undefined;
  const byNickname = params?.by_nickname?.[member.nickname];
  // Built-in collision checks look at the full tables (not just the member's rows) so a
  // broken definition fails for every member of the provider, not only for some attributes.
  const modeKeys = Object.values(params?.by_mode ?? {}).flatMap((set) => Object.keys(set ?? {}));
  const proficiencyKeys = Object.values(params?.by_proficiency ?? {}).flatMap((set) =>
    Object.keys(set ?? {}),
  );
  const nicknameKeys = Object.values(params?.by_nickname ?? {}).flatMap((set) =>
    Object.keys(set ?? {}),
  );
  for (const key of [...modeKeys, ...proficiencyKeys, ...nicknameKeys]) {
    if (BUILTIN_VARIABLE_NAMES.has(key)) {
      throw new Error(
        `exec-defaults providers.${provider}.command_params must not redefine built-in variable {${key}}`,
      );
    }
  }

  for (const [key, value] of Object.entries(byMode ?? {})) variables.set(key, value);
  for (const [key, value] of Object.entries(byProficiency ?? {})) variables.set(key, value);
  for (const [key, value] of Object.entries(byNickname ?? {})) variables.set(key, value);
  // A concrete member's model and effort are the source of truth. Members without them keep
  // using command_params, so existing rosters and templates remain compatible.
  if (member.model) variables.set("model", member.model);
  if (member.effort) variables.set("effort", member.effort);
  return variables;
}

// Resolve the shell command that launches a member's agent. Returns undefined when the
// member has neither a command override nor a provider command_template (such a member is
// not runnable by exec run). Throws when a template exists but cannot be fully expanded,
// so a broken definition surfaces as an error instead of launching a malformed command.
export function resolveMemberCommand(
  config: ExecDefaultsConfig,
  member: CommandMemberAttributes,
): string | undefined {
  // Auto-selection already skips disabled members; this covers every named path (--by,
  // --executor-by, --reporter-by, routing, strategy agent, fallback_executor) in one place.
  if (member.disabled === true) {
    throw new Error(
      `Cannot launch member ${member.nickname}: disabled in .specdojo/agent-members.yaml`,
    );
  }
  // Require provider opt-in even for an explicit member command: otherwise a frontier
  // member could silently inherit ordinary defaults or bypass the missing-tier error.
  if (
    member.proficiency === "frontier" &&
    (!member.provider ||
      !config.providers?.[member.provider]?.command_params?.by_proficiency?.frontier)
  ) {
    throw new Error(
      `Cannot launch frontier member ${member.nickname}: configure providers.${member.provider ?? "<provider>"}.command_params.by_proficiency.frontier in exec-defaults.yaml (use {} if no extra variables are needed)`,
    );
  }
  const override = member.command?.trim();
  if (override) return override;

  const provider = member.provider;
  const template = provider ? config.providers?.[provider]?.command_template : undefined;
  if (!provider || !template) return undefined;

  const variables = buildCommandVariables(
    provider,
    member,
    config.providers?.[provider]?.command_params,
  );
  const expanded = template.replace(PLACEHOLDER_PATTERN, (match, name: string) => {
    return variables.get(name) ?? match;
  });

  const unresolved = [...expanded.matchAll(PLACEHOLDER_PATTERN)].map((m) => m[0]);
  if (unresolved.length > 0) {
    throw new Error(
      `Cannot resolve ${[...new Set(unresolved)].join(", ")} in providers.${provider}.command_template for member ${member.nickname} (mode: ${member.mode ?? "-"}, proficiency: ${member.proficiency ?? "-"})`,
    );
  }
  return appendAllowedCommands(expanded, provider, member, config.providers?.[provider]);
}

const ALLOW_COMMAND_PATTERN = /^Bash\([^'\\\r\n]+\)$/;

// Apply providers.<claude|opencode>.allow_commands to an edit-mode command. claude gets
// `--allowedTools`; opencode gets an `OPENCODE_CONFIG_CONTENT` environment prefix.
// Rules are single-quoted for the shell, so quotes, backslashes, and newlines are rejected.
function appendAllowedCommands(
  command: string,
  provider: AgentProvider,
  member: CommandMemberAttributes,
  override: ProviderOverride | undefined,
): string {
  const rules = override?.allow_commands;
  if (
    (provider !== "claude" && provider !== "opencode") ||
    member.mode !== "edit" ||
    !rules ||
    rules.length === 0
  ) {
    return command;
  }
  for (const rule of rules) {
    if (!ALLOW_COMMAND_PATTERN.test(rule)) {
      throw new Error(
        `exec-defaults providers.${provider}.allow_commands entry must look like Bash(<command> *) without quotes or backslashes: ${JSON.stringify(rule)}`,
      );
    }
  }
  if (provider === "opencode") {
    const agentName = opencodeAgentNameFromCommand(command);
    if (!agentName) {
      throw new Error(
        `exec-defaults providers.opencode.allow_commands needs --agent <name> in command_template: ${command}`,
      );
    }
    // OPENCODE_PERMISSION sorts before the agent definition's `"*": deny` and is ignored, so the
    // rules go to the agent's own permission.bash through OPENCODE_CONFIG_CONTENT.
    const patterns = rules.map((rule) => rule.slice("Bash(".length, -1));
    const config = opencodeAllowCommandsConfig(undefined, agentName, patterns);
    return `${OPENCODE_CONFIG_CONTENT_ENV}='${config}' ${command}`;
  }
  return `${command} --allowedTools ${rules.map((rule) => `'${rule}'`).join(" ")}`;
}

// ── Provider resolution ─────────────────────────────────────────────────────
// Detection and policy are resolved independently: a provider override for one
// key does not drop the global value for the other.

export function resolveRateLimitDetection(
  config: ExecDefaultsConfig,
  provider?: AgentProvider,
): RateLimitDetection | undefined {
  const override = provider ? config.providers?.[provider]?.rate_limit_detection : undefined;
  return override ?? config.rate_limit_detection;
}

export function resolveConnectionErrorDetection(
  config: ExecDefaultsConfig,
  provider?: AgentProvider,
): ConnectionErrorDetection | undefined {
  const override = provider ? config.providers?.[provider]?.connection_error_detection : undefined;
  return override ?? config.connection_error_detection;
}

export function resolveRateLimitPolicy(
  config: ExecDefaultsConfig,
  provider?: AgentProvider,
): RateLimitPolicy | undefined {
  const override = provider ? config.providers?.[provider]?.rate_limit_policy : undefined;
  return override ?? config.rate_limit_policy;
}

// Largest limit Node's setTimeout accepts (2^31 - 1 ms), rounded down to whole seconds.
export const MAX_AGENT_TIMEOUT_SECONDS = 2_147_483;

export type AgentTimeout = {
  seconds: number;
  // The exec-defaults key the limit came from, quoted in the block reason.
  key: string;
};

// Resolve a provider's agent time limit. Absent means no limit. An invalid value throws instead
// of falling back so a typo cannot silently remove the limit.
export function resolveAgentTimeout(
  config: ExecDefaultsConfig,
  provider?: AgentProvider,
): AgentTimeout | undefined {
  if (!provider) return undefined;
  const raw = config.providers?.[provider]?.agent_timeout_seconds;
  if (raw === undefined) return undefined;
  const key = `providers.${provider}.agent_timeout_seconds`;
  if (
    typeof raw !== "number" ||
    !Number.isInteger(raw) ||
    raw < 1 ||
    raw > MAX_AGENT_TIMEOUT_SECONDS
  ) {
    throw new Error(
      `${key} in exec-defaults must be an integer from 1 to ${MAX_AGENT_TIMEOUT_SECONDS}: ${String(raw)}`,
    );
  }
  return { seconds: raw, key };
}

export const DEFAULT_PINNED_RATE_LIMIT_MAX_WAIT_SECONDS = 8 * 60 * 60;

export type PinnedRateLimitPolicy = {
  action: "stop" | "wait" | "fallback";
  maxWaitSeconds: number;
  fallbackExecutorBy?: string;
  fallbackReporterBy?: string;
};

/** Resolve and validate the policy used only for agents selected by nickname. */
export function resolvePinnedRateLimitPolicy(
  config: ExecDefaultsConfig,
  provider?: AgentProvider,
): PinnedRateLimitPolicy {
  const pinned = resolveRateLimitPolicy(config, provider)?.pinned;
  const action = pinned?.action ?? "stop";
  if (action !== "stop" && action !== "wait" && action !== "fallback") {
    throw new Error(
      `rate_limit_policy.pinned.action in exec-defaults must be "stop", "wait", or "fallback": ${String(action)}`,
    );
  }
  const maxWaitSeconds = pinned?.max_wait_seconds ?? DEFAULT_PINNED_RATE_LIMIT_MAX_WAIT_SECONDS;
  if (!Number.isFinite(maxWaitSeconds) || maxWaitSeconds < 0) {
    throw new Error(
      `rate_limit_policy.pinned.max_wait_seconds in exec-defaults must be a non-negative number: ${String(maxWaitSeconds)}`,
    );
  }
  return {
    action,
    maxWaitSeconds,
    ...(pinned?.fallback_executor_by ? { fallbackExecutorBy: pinned.fallback_executor_by } : {}),
    ...(pinned?.fallback_reporter_by ? { fallbackReporterBy: pinned.fallback_reporter_by } : {}),
  };
}

// Resolve a provider's concurrency cap, validating the YAML-sourced value. A missing,
// non-integer, or non-positive value means "no limit" (returns undefined).
export function resolveMaxConcurrency(
  config: ExecDefaultsConfig,
  provider?: AgentProvider,
): number | undefined {
  if (!provider) return undefined;
  const raw = config.providers?.[provider]?.max_concurrency;
  if (typeof raw !== "number" || !Number.isInteger(raw) || raw <= 0) return undefined;
  return raw;
}

// Tracks how many agents of each provider are currently running within one `exec run`
// invocation, so the scheduler can keep a capped provider (e.g. opencode) from launching more
// than its `max_concurrency` instances at once.
export type ProviderCapacityTracker = {
  // Whether another agent of this provider may start now (true when uncapped or below cap).
  hasCapacity: (provider?: AgentProvider) => boolean;
  // Record that one agent of this provider has started.
  reserve: (provider?: AgentProvider) => void;
  // Record that one agent of this provider has finished.
  release: (provider?: AgentProvider) => void;
};

export function createProviderCapacityTracker(config: ExecDefaultsConfig): ProviderCapacityTracker {
  const counts = new Map<AgentProvider, number>();
  return {
    hasCapacity(provider?: AgentProvider): boolean {
      const cap = resolveMaxConcurrency(config, provider);
      if (cap === undefined || !provider) return true;
      return (counts.get(provider) ?? 0) < cap;
    },
    reserve(provider?: AgentProvider): void {
      if (!provider) return;
      counts.set(provider, (counts.get(provider) ?? 0) + 1);
    },
    release(provider?: AgentProvider): void {
      if (!provider) return;
      const next = (counts.get(provider) ?? 0) - 1;
      if (next > 0) counts.set(provider, next);
      else counts.delete(provider);
    },
  };
}

export function providerSlotPoolPath(lockRoot: string, provider: AgentProvider): string {
  return join(lockRoot, `provider-${provider}`);
}

export const DEFAULT_MAX_CONCURRENT_RUNS = 4;
export const DEFAULT_REGISTER_EXECUTION = "in-place" as const;
export const DEFAULT_REGISTER_POST_REVIEW = false;

export type RegisterExecution = "in-place" | "worktree";

// Preserve the historical default for repositories that have not opted into worktree execution.
// Invalid YAML-sourced values are rejected instead of silently changing where agents write.
export function resolveRegisterExecution(config: ExecDefaultsConfig): RegisterExecution {
  const raw = config.run?.register_execution;
  if (raw === undefined) return DEFAULT_REGISTER_EXECUTION;
  if (raw !== "in-place" && raw !== "worktree") {
    throw new Error(
      `run.register_execution in exec-defaults must be "in-place" or "worktree": ${String(raw)}`,
    );
  }
  return raw;
}

// `grade run` follows the same rule as register items: omitted means in-place.
export function resolveGradeExecution(config: ExecDefaultsConfig): RegisterExecution {
  const raw = config.run?.grade_execution;
  if (raw === undefined) return DEFAULT_REGISTER_EXECUTION;
  if (raw !== "in-place" && raw !== "worktree") {
    throw new Error(
      `run.grade_execution in exec-defaults must be "in-place" or "worktree": ${String(raw)}`,
    );
  }
  return raw;
}

// Omitted keeps grading: a project with a single agent must still be able to grade (PJR-FC8T).
export function resolveGradeSameAgentPolicy(config: ExecDefaultsConfig): GradeSameAgentPolicy {
  const raw = config.run?.grade_same_agent;
  if (raw === undefined) return "warn";
  if (raw !== "warn" && raw !== "stop") {
    throw new Error(
      `run.grade_same_agent in exec-defaults must be "warn" or "stop": ${String(raw)}`,
    );
  }
  return raw;
}

export function resolveRegisterPostReview(config: ExecDefaultsConfig): boolean {
  const raw = config.run?.register_post_review;
  if (raw === undefined) return DEFAULT_REGISTER_POST_REVIEW;
  if (typeof raw !== "boolean") {
    throw new Error(
      `run.register_post_review in exec-defaults must be true or false: ${String(raw)}`,
    );
  }
  return raw;
}

export const DEFAULT_GIT_INDEX_LOCK_WAIT_SECONDS = DEFAULT_INDEX_LOCK_WAIT_MS / 1000;

// How long the runner's Git operations wait for another process to release index.lock. Invalid
// values are rejected so a typo cannot turn the wait off or make it unbounded.
export function resolveGitIndexLockWaitSeconds(config: ExecDefaultsConfig): number {
  const raw = config.run?.git_index_lock_wait_seconds;
  if (raw === undefined) return DEFAULT_GIT_INDEX_LOCK_WAIT_SECONDS;
  if (typeof raw !== "number" || !Number.isInteger(raw) || raw < 0) {
    throw new Error(
      `run.git_index_lock_wait_seconds in exec-defaults must be a non-negative integer: ${String(raw)}`,
    );
  }
  return raw;
}

// Resolve how many `exec run` processes may run at once for one project. Invalid values fall back
// to the default so a typo cannot silently disable the busy guard.
export function resolveMaxConcurrentRuns(config: ExecDefaultsConfig): number {
  const raw = config.run?.max_concurrent_runs;
  if (typeof raw !== "number" || !Number.isInteger(raw) || raw < 1) {
    return DEFAULT_MAX_CONCURRENT_RUNS;
  }
  return raw;
}

// Waits for provider capacity instead of dropping work. Register worktree runs already have a
// fixed item-to-agent assignment, so unlike auto selection they cannot switch to another provider
// when a cap is full; each pipeline stage queues until that provider has room.
//
// When `lockRoot` is given, the cap also holds across `exec run` processes: after taking an
// in-process slot, the stage takes one of the provider's slot locks under
// `<lockRoot>/provider-<name>/`. The in-process queue keeps arrival order within the process;
// between processes the slot locks are polled without ordering guarantees.
export class ProviderConcurrencyGate {
  private readonly active = new Map<AgentProvider, number>();
  private readonly waiters = new Map<AgentProvider, Array<() => void>>();

  constructor(
    private readonly config: ExecDefaultsConfig,
    private readonly lockRoot?: string,
    private readonly log: (line: string) => void = (line) => {
      process.stdout.write(line);
    },
  ) {}

  async run<T>(
    provider: AgentProvider | undefined,
    task: () => Promise<T>,
    label?: string,
  ): Promise<T> {
    const release = await this.acquire(provider);
    try {
      const cap = resolveMaxConcurrency(this.config, provider);
      if (!this.lockRoot || !provider || cap === undefined) return await task();
      const suffix = label ? `: ${label}` : "";
      const slot = await acquirePoolSlot(
        providerSlotPoolPath(this.lockRoot, provider),
        cap,
        { actor: `provider:${provider}`, ...(label ? { label } : {}) },
        {
          onWait: () =>
            this.log(
              `  Waiting for ${provider} slot held by another exec run (max_concurrency: ${cap})${suffix}\n`,
            ),
        },
      );
      try {
        return await task();
      } finally {
        releaseLock(slot);
      }
    } finally {
      release();
    }
  }

  private async acquire(provider: AgentProvider | undefined): Promise<() => void> {
    const cap = resolveMaxConcurrency(this.config, provider);
    if (!provider || cap === undefined) return () => undefined;

    if ((this.active.get(provider) ?? 0) < cap) {
      this.active.set(provider, (this.active.get(provider) ?? 0) + 1);
      return () => this.release(provider);
    }

    await new Promise<void>((resolve) => {
      const queue = this.waiters.get(provider) ?? [];
      queue.push(resolve);
      this.waiters.set(provider, queue);
    });
    return () => this.release(provider);
  }

  private release(provider: AgentProvider): void {
    const queue = this.waiters.get(provider);
    const next = queue?.shift();
    if (queue?.length === 0) this.waiters.delete(provider);
    if (next) {
      // Transfer the existing slot directly so a newly arriving task cannot overtake the queue.
      next();
      return;
    }

    const nextActive = (this.active.get(provider) ?? 1) - 1;
    if (nextActive > 0) this.active.set(provider, nextActive);
    else this.active.delete(provider);
  }
}

// ── Loaders ───────────────────────────────────────────────────────────────────

export function defaultExecDefaultsPath(): string {
  return join(specdojoRootDir(), ".specdojo", "exec-defaults.yaml");
}

/** Repo-relative path of the agent settings file read before `.specdojo/exec-defaults.yaml`. */
export const LEGACY_AGENT_CONFIG_PATH = ".specdojo/exec-agent.yaml";

/**
 * Settings left where specdojo read them before 0.19.0 (PJR-0FSB): `.specdojo/exec-agent.yaml`
 * and `rate_limit_policy` in an `exec-strategy-*.yaml` under the execution path. They are no
 * longer read; each entry names the file and where its settings go. Empty when none is left.
 */
export function legacyExecConfigProblems(rootDir: string, executionPath?: string): string[] {
  const problems: string[] = [];
  if (existsSync(join(rootDir, ...LEGACY_AGENT_CONFIG_PATH.split("/")))) {
    problems.push(
      `${LEGACY_AGENT_CONFIG_PATH} is no longer read (removed in specdojo 0.19.0). Move its ` +
        `settings into .specdojo/exec-defaults.yaml (same keys; keep the values already there ` +
        `when both set one), then delete ${LEGACY_AGENT_CONFIG_PATH}.`,
    );
  }
  if (!executionPath || !existsSync(executionPath)) return problems;
  const files = listFilesRecursive(executionPath)
    .filter((file) => /exec-strategy-.*\.(yaml|yml)$/.test(file))
    .sort();
  for (const file of files) {
    let raw: unknown;
    try {
      raw = readYaml(file);
    } catch {
      continue;
    }
    if (raw && typeof raw === "object" && "rate_limit_policy" in raw) {
      const shown = relative(rootDir, file).replaceAll("\\", "/") || file;
      problems.push(
        `${shown}: rate_limit_policy in an exec strategy is no longer read (removed in specdojo ` +
          `0.19.0). Move it to rate_limit_policy in .specdojo/exec-defaults.yaml (keep the ` +
          `value already there when both set one), then delete the key from the strategy.`,
      );
    }
  }
  return problems;
}

function assertNoLegacyExecConfig(executionPath?: string): void {
  const problems = legacyExecConfigProblems(specdojoRootDir(), executionPath);
  if (problems.length === 0) return;
  throw new Error(
    `Agent settings were found where specdojo no longer reads them:\n` +
      problems.map((problem) => `  - ${problem}`).join("\n"),
  );
}

function projectParentValidationOverrides(executionPath?: string): {
  append?: ParentValidationEntry[];
  exclude?: ParentValidationEntry[];
} {
  if (!executionPath) return {};

  const { config } = loadConfig();
  if (!config) return {};
  const rootDir = specdojoRootDir();
  const targetExecutionPath = resolve(executionPath);
  const normalizedTarget = targetExecutionPath.replaceAll("\\", "/");

  for (const [projectId, project] of Object.entries(config.projects)) {
    const configuredExecutionPath = getProjectExecutionPath(project);
    const resolvedExecutionPath = resolve(rootDir, configuredExecutionPath);
    const normalizedConfigured = configuredExecutionPath.replaceAll("\\", "/");
    // Job review loads defaults before changing cwd to its worktree. In that case loadConfig()
    // resolves the main checkout while executionPath already points into the worktree; the
    // repository-relative project path remains the same suffix in both locations.
    const isProjectWorktreePath =
      !isAbsolute(configuredExecutionPath) &&
      normalizedTarget.endsWith(`/${normalizedConfigured.replace(/^\.\//, "")}`);
    if (resolvedExecutionPath !== targetExecutionPath && !isProjectWorktreePath) continue;
    for (const key of ["parent_validations", "parent_validations_exclude"] as const) {
      const entries = project.run?.[key];
      if (entries !== undefined && !Array.isArray(entries)) {
        throw new Error(
          `Invalid .specdojo/specdojo.config.json: projects.${projectId}.run.${key} must be an array`,
        );
      }
    }
    return {
      append: project.run?.parent_validations,
      exclude: project.run?.parent_validations_exclude,
    };
  }

  return {};
}

export function loadExecDefaultsConfig(
  configPath?: string,
  executionPath?: string,
): ExecDefaultsConfig {
  const path = configPath ?? defaultExecDefaultsPath();
  // Stop rather than run on the defaults while settings sit where they are no longer read.
  assertNoLegacyExecConfig(executionPath);
  let defaults: ExecDefaultsConfig = {};

  if (existsSync(path)) {
    defaults = (readYaml(path) as ExecDefaultsConfig) ?? {};
  }

  const overrides = projectParentValidationOverrides(executionPath);
  if (overrides.exclude?.length || overrides.append?.length) {
    const sharedEntries = defaults.pipeline?.parent_validations ?? [];
    // Validate the shared list before filtering so an exclusion cannot hide invalid defaults.
    const sharedAssignments = resolveParentValidationAssignments(sharedEntries);
    const sharedLabels = new Set(sharedAssignments.map(({ label }) => label));
    const excludedLabels = new Set(
      resolveParentValidationAssignments(overrides.exclude).map(({ label }) => label),
    );
    for (const label of excludedLabels) {
      if (!sharedLabels.has(label)) {
        throw new Error(
          `Invalid run.parent_validations_exclude: ${label} is not present in shared pipeline.parent_validations`,
        );
      }
    }
    defaults = {
      ...defaults,
      pipeline: {
        ...defaults.pipeline,
        parent_validations: [
          ...sharedEntries.filter(
            (_, index) => !excludedLabels.has(sharedAssignments[index].label),
          ),
          ...(overrides.append ?? []),
        ],
      },
    };
  }

  resolveParentValidationDefinitions(defaults.pipeline?.parent_validations);
  resolvePostIntegrationEntries(defaults.pipeline?.post_integration);
  resolveParentValidationConcurrency(defaults.pipeline?.parent_validation_concurrency);
  resolveCommitHookSkips(
    defaults.pipeline?.commit_hook_skips,
    defaults.pipeline?.parent_validations,
  );
  if (
    defaults.pipeline?.mechanical_result !== undefined &&
    typeof defaults.pipeline.mechanical_result !== "boolean"
  ) {
    throw new Error("pipeline.mechanical_result in exec-defaults must be a boolean");
  }
  resolveTestCodeScanConfig(defaults.pipeline?.test_code_scan);
  resolveRegisterExecution(defaults);
  resolveAutoSelectProviders(defaults);
  resolveWatchRemedies(defaults.watch);
  // 統合・記帳の git 操作は src/shared/git.ts の gitResult を通るため、読み込んだ設定を
  // この process の index.lock の待ち時間として反映する（PJR-964D）。
  configureIndexLockWait(resolveGitIndexLockWaitSeconds(defaults) * 1000);
  resolvePinnedRateLimitPolicy(defaults);
  for (const provider of Object.keys(defaults.providers ?? {}) as AgentProvider[]) {
    if (defaults.providers?.[provider]?.rate_limit_policy) {
      resolvePinnedRateLimitPolicy(defaults, provider);
    }
  }

  return defaults;
}
