// Member roster: human members (members_path), protected agent members (agent_members_path),
// agent aliases, and the actor checks of register and exec events.
import { existsSync, readFileSync } from "node:fs";
import { isAbsolute, join, resolve } from "node:path";
import Ajv2020Module from "ajv/dist/2020.js";
import type { ValidateFunction } from "ajv";
import type { AgentStageRole, Proficiency, SchedulerStrategy, TaskMode } from "./agent-types.js";
import { specdojoPackageRootDir } from "./provider-scaffold.js";
import type { SpecDojoConfig, SpecDojoProjectConfig } from "./specdojo-config.js";
import { getProjectMembersPath } from "./specdojo-project-paths.js";
import { load } from "./yaml.js";

// Agent runtime provider family. Selects which providers.<name> override in
// exec-defaults.yaml applies to a member's failure handling.
export type AgentProvider = "opencode" | "claude" | "codex" | "copilot" | "antigravity" | "custom";

// Member launch profiles include the task-facing executor modes plus the reporter-only
// profile. `report` never becomes a TaskMode: reporter eligibility is resolved by stage_role.
export type AgentMode = TaskMode | "report";

export type ProjectMember = {
  nickname: string;
  display_name: string;
  email: string | null;
  roles: string[];
  type: "human" | "agent";
  provider?: AgentProvider; // agent only: runtime CLI that executes the command
  model?: string; // agent only: provider model identifier, including its version
  effort?: string; // agent only: provider-specific reasoning effort
  persona?: string;
  focus?: string[];
  capabilities?: string[]; // agent only: tool access (e.g. web_search)
  proficiency?: Proficiency; // agent only: quality tier
  priority?: number; // agent only: tiebreaker within same profile (lower = tried first)
  command?: string; // agent only: shell command executed by exec run
  mode?: AgentMode; // agent only: launch profile; report is reserved for stage_role: reporter
  stage_role?: AgentStageRole; // agent only: pipeline stage; omit for legacy flow
  disabled?: boolean; // agent only: when true, excluded from exec run --auto candidate selection
  scheduler_strategy?: SchedulerStrategy;
  note?: string;
};

export type AgentAlias = {
  nickname: string;
  alias_of: string;
};

export type MemberRoster = {
  version: number;
  project_id?: string;
  members: ProjectMember[];
  aliases?: AgentAlias[];
};

// Register events also have a small set of product-owned actors that do not represent a
// roster member. Keep this list closed: accepting arbitrary strings would make the audit log
// impossible to trace back to either a person, an agent, or a known SpecDojo component.
export const RESERVED_REGISTER_ACTORS = [
  "SpecDojo",
  "specdojo-orchestrator",
  "night-orchestrator",
  "coordinator-orchestrator",
] as const;

export type ReservedRegisterActor = (typeof RESERVED_REGISTER_ACTORS)[number];

export const COORDINATOR_REGISTER_ACTOR = "coordinator-orchestrator";

// 登録簿のコマンドが予約名に渡す操作の記述。command は操作の名前、itemType は add / update の対象の種別、
// autopilotOnly は update が autopilot だけを変えるか、inCoordinatorProject は対象が統括の project か。
export type RegisterActorOperation = {
  command: string;
  itemType?: string;
  autopilotOnly?: boolean;
  inCoordinatorProject?: boolean;
};

// 予約名ごとに許す操作の表。表に無い・判定が false の操作は記帳の前に拒否する。
export const RESERVED_ACTOR_PERMISSIONS: Record<
  ReservedRegisterActor,
  (operation: RegisterActorOperation) => boolean
> = {
  SpecDojo: () => true,
  "specdojo-orchestrator": () => true,
  "night-orchestrator": () => true,
  "coordinator-orchestrator": (operation) => {
    const type = operation.itemType;
    if (operation.command === "add") {
      if (!type) return false;
      return operation.inCoordinatorProject
        ? ["epic", "decision", "todo", "question", "note"].includes(type)
        : ["todo", "question", "note"].includes(type);
    }
    if (operation.command === "update") {
      if (operation.autopilotOnly === true) return true;
      return (
        operation.inCoordinatorProject === true &&
        !!type &&
        ["epic", "decision", "todo"].includes(type)
      );
    }
    return false;
  },
};

export function assertRegisterActorMayPerform(
  actor: string,
  operation: RegisterActorOperation,
): void {
  const rule = (
    RESERVED_ACTOR_PERMISSIONS as Record<
      string,
      ((o: RegisterActorOperation) => boolean) | undefined
    >
  )[actor];
  if (!rule || rule(operation)) return;
  throw new Error(
    `Register actor "${actor}" is not allowed to run "${operation.command}"` +
      `${operation.itemType ? ` for type "${operation.itemType}"` : ""}` +
      `${operation.inCoordinatorProject === false ? " in a non-coordinator project" : ""}.`,
  );
}

// exec の記帳の --by では受け付けない予約名（統括は実行の主体にならない）。
const EXEC_REJECTED_ACTORS: readonly string[] = [COORDINATOR_REGISTER_ACTOR];
const EXEC_RESERVED_ACTORS = RESERVED_REGISTER_ACTORS.filter(
  (name) => !EXEC_REJECTED_ACTORS.includes(name),
);

// Resolve either a concrete agent nickname or a backward-compatible alias to the concrete
// member. Alias validity is checked while loading the roster, but keep the traversal guarded so
// callers and tests that construct a roster directly cannot loop forever on malformed input.
export function resolveAgentMember(
  roster: MemberRoster | null,
  nickname: string,
): ProjectMember | undefined {
  if (!roster) return undefined;

  const members = new Map(
    roster.members
      .filter((member) => member.type === "agent")
      .map((member) => [member.nickname, member] as const),
  );
  const direct = members.get(nickname);
  if (direct) return direct;

  const aliases = new Map(
    (roster.aliases ?? []).map((alias) => [alias.nickname, alias.alias_of] as const),
  );
  const seen = new Set<string>();
  let current = nickname;
  while (!seen.has(current)) {
    seen.add(current);
    const target = aliases.get(current);
    if (!target) return undefined;
    const member = members.get(target);
    if (member) return member.disabled ? undefined : member;
    current = target;
  }
  return undefined;
}

export function resolveRegisterActor(actor: string, roster: MemberRoster | null): string {
  const normalized = actor.trim();
  if (!normalized) {
    throw new Error("Register event actor must not be empty");
  }
  if ((RESERVED_REGISTER_ACTORS as readonly string[]).includes(normalized)) return normalized;

  const agent = resolveAgentMember(roster, normalized);
  if (agent) return agent.nickname;

  const humans =
    roster?.members.filter((member) => member.type === "human" && member.nickname === normalized) ??
    [];
  if (humans.length === 1) return humans[0].nickname;
  if (humans.length > 1) {
    throw new Error(`Duplicate human actor nickname in members_path: ${normalized}`);
  }

  const rosterNames = [
    ...(roster?.members.map((member) => member.nickname) ?? []),
    ...(roster?.aliases?.map((alias) => alias.nickname) ?? []),
  ];
  const accepted = [...new Set([...rosterNames, ...RESERVED_REGISTER_ACTORS])].sort();
  throw new Error(
    `Unknown register actor: "${normalized}". Use a human nickname from members_path, ` +
      `an agent nickname or alias from agent_members_path, or a reserved actor: ` +
      accepted.join(", "),
  );
}

export const DEFAULT_AGENT_MEMBERS_PATH = ".specdojo/agent-members.yaml";

type AgentMemberRoster = {
  version: number;
  members: ProjectMember[];
  aliases?: AgentAlias[];
};

export function loadMemberRoster(
  baseDir: string,
  project: SpecDojoProjectConfig,
): MemberRoster | null {
  const membersPath = getProjectMembersPath(project);
  let humanRoster: MemberRoster | undefined;
  let humanFullPath: string | undefined;
  if (membersPath) {
    humanFullPath = resolve(baseDir, membersPath);
    if (!existsSync(humanFullPath)) {
      throw new Error(`members_path not found: ${humanFullPath}`);
    }

    const parsed = readYamlFile(humanFullPath) as MemberRoster;
    if (!parsed || !Array.isArray(parsed.members)) {
      throw new Error(`Invalid members file: ${humanFullPath} (expected { members: [...] })`);
    }

    const legacyAgent = parsed.members.find((member) => member?.type === "agent");
    if (legacyAgent) {
      throw new Error(
        `Invalid members file: ${humanFullPath}: agent '${legacyAgent.nickname ?? "<unknown>"}' ` +
          `must be moved to ${resolve(baseDir, configuredAgentMembersPath(baseDir))}. ` +
          `Edit the files by hand to move agent members.`,
      );
    }
    validateMemberFile("pm-members.schema.yaml", humanFullPath, parsed);
    humanRoster = parsed;
  }

  const agentMembersPath = configuredAgentMembersPath(baseDir);
  const agentFullPath = resolve(baseDir, agentMembersPath);
  let agentRoster: AgentMemberRoster | undefined;
  if (existsSync(agentFullPath)) {
    agentRoster = readYamlFile(agentFullPath) as AgentMemberRoster;
    if (!agentRoster || !Array.isArray(agentRoster.members)) {
      throw new Error(`Invalid agent members file: ${agentFullPath} (expected { members: [...] })`);
    }
    const human = agentRoster.members.find((member) => member?.type === "human");
    if (human) {
      throw new Error(
        `Invalid agent members file: ${agentFullPath}: human '${human.nickname ?? "<unknown>"}' is not allowed`,
      );
    }
    validateMemberFile("agent-members.schema.yaml", agentFullPath, agentRoster);
    validateAgentAliases(agentFullPath, agentRoster);
  }

  if (!humanRoster && !agentRoster) return null;

  const membersWithSources = [
    ...(humanRoster?.members.map((member) => ({ member, source: humanFullPath as string })) ?? []),
    ...(agentRoster?.members.map((member) => ({ member, source: agentFullPath })) ?? []),
  ];
  const seen = new Map<string, string>();
  for (const { member, source } of membersWithSources) {
    const previousSource = seen.get(member.nickname);
    if (previousSource) {
      throw new Error(
        `Duplicate member nickname '${member.nickname}' across ${previousSource} and ${source}`,
      );
    }
    seen.set(member.nickname, source);
  }
  for (const alias of agentRoster?.aliases ?? []) {
    const previousSource = seen.get(alias.nickname);
    if (previousSource) {
      throw new Error(
        `Duplicate member or alias nickname '${alias.nickname}' across ${previousSource} and ${agentFullPath}`,
      );
    }
  }

  const members = membersWithSources.map(({ member }) => member);
  const aliases = agentRoster?.aliases;
  if (humanRoster) return { ...humanRoster, members, ...(aliases ? { aliases } : {}) };
  return { version: agentRoster?.version ?? 1, members, ...(aliases ? { aliases } : {}) };
}

function validateAgentAliases(path: string, roster: AgentMemberRoster): void {
  const members = new Map<string, ProjectMember>();
  for (const member of roster.members) {
    if (members.has(member.nickname)) {
      throw new Error(`Invalid agent members file: ${path}: duplicate member '${member.nickname}'`);
    }
    members.set(member.nickname, member);
  }

  const aliases = new Map<string, string>();
  for (const alias of roster.aliases ?? []) {
    if (members.has(alias.nickname)) {
      throw new Error(
        `Invalid agent alias '${alias.nickname}' in ${path}: name conflicts with a member`,
      );
    }
    if (aliases.has(alias.nickname)) {
      throw new Error(`Invalid agent alias '${alias.nickname}' in ${path}: duplicate alias name`);
    }
    aliases.set(alias.nickname, alias.alias_of);
  }

  const resolved = new Set<string>();
  const resolveAlias = (nickname: string, chain: string[]): void => {
    if (resolved.has(nickname)) return;
    const cycleStart = chain.indexOf(nickname);
    if (cycleStart >= 0) {
      const cycle = [...chain.slice(cycleStart), nickname].join(" -> ");
      throw new Error(`Invalid agent alias '${nickname}' in ${path}: alias cycle ${cycle}`);
    }

    const target = aliases.get(nickname);
    if (!target) return;
    const member = members.get(target);
    if (member) {
      if (member.disabled) {
        throw new Error(
          `Invalid agent alias '${nickname}' in ${path}: alias_of '${target}' resolves to a disabled member`,
        );
      }
      resolved.add(nickname);
      return;
    }
    if (!aliases.has(target)) {
      throw new Error(
        `Invalid agent alias '${nickname}' in ${path}: alias_of '${target}' does not resolve to a member`,
      );
    }
    resolveAlias(target, [...chain, nickname]);
    resolved.add(nickname);
  };

  for (const nickname of aliases.keys()) resolveAlias(nickname, []);
}

const Ajv2020 = Ajv2020Module.default;
const memberSchemaValidators = new Map<string, ValidateFunction>();

function readYamlFile(path: string): unknown {
  try {
    return load(readFileSync(path, "utf8"));
  } catch (error) {
    throw new Error(
      `Invalid YAML: ${path}: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}

function memberSchemaValidator(schemaName: string): ValidateFunction {
  const schemaDir = join(specdojoPackageRootDir(), "docs", "specdojo", "schemas", "v1");
  const cacheKey = `${schemaDir}/${schemaName}`;
  const cached = memberSchemaValidators.get(cacheKey);
  if (cached) return cached;
  const ajv = new Ajv2020({ allErrors: true, strict: false });
  ajv.addFormat("email", /^[^\s@]+@[^\s@]+\.[^\s@]+$/);
  for (const entry of ["exec-common.schema.yaml", "pm-members.schema.yaml"]) {
    if (entry === schemaName) continue;
    const path = join(schemaDir, entry);
    if (existsSync(path)) ajv.addSchema(readYamlFile(path) as object, entry);
  }
  const validator = ajv.compile(readYamlFile(join(schemaDir, schemaName)) as object);
  memberSchemaValidators.set(cacheKey, validator);
  return validator;
}

function validateMemberFile(schemaName: string, path: string, value: unknown): void {
  const validate = memberSchemaValidator(schemaName);
  if (validate(value)) return;
  const details = (validate.errors ?? [])
    .map((error) => `${error.instancePath || "/"} ${error.message ?? "is invalid"}`)
    .join("; ");
  throw new Error(`Schema validation failed: ${path}: ${details}`);
}

function configuredAgentMembersPath(baseDir: string): string {
  const configPath = resolve(baseDir, ".specdojo", "specdojo.config.json");
  if (!existsSync(configPath)) return DEFAULT_AGENT_MEMBERS_PATH;
  const parsed = JSON.parse(readFileSync(configPath, "utf8")) as Partial<SpecDojoConfig>;
  const configured = parsed.agent_members_path?.trim() || DEFAULT_AGENT_MEMBERS_PATH;
  assertProtectedAgentMembersPath(configured, configPath);
  return configured;
}

export function assertProtectedAgentMembersPath(path: string, source: string): void {
  const normalized = path.replaceAll("\\", "/");
  if (
    isAbsolute(path) ||
    !normalized.startsWith(".specdojo/") ||
    normalized.includes("../") ||
    !/\.ya?ml$/i.test(normalized)
  ) {
    throw new Error(
      `Invalid agent_members_path in ${source}: expected a repository-relative YAML path under .specdojo/`,
    );
  }
}

export function assertValidActor(actor: string, roster: MemberRoster | null): void {
  if (!roster) return;
  const known = roster.members.map((m) => m.nickname);
  if (!known.includes(actor)) {
    throw new Error(
      `Unknown actor: "${actor}". Must be one of: ${known.join(", ")}\n` +
        `Register a human in members_path or an agent in agent_members_path before use.`,
    );
  }
}

// exec の記帳（claim・release など）の --by 用。名簿の人・agent に加え、登録簿と同じ
// RESERVED_REGISTER_ACTORS を受け付ける。grade の --by は agent 限定のため assertValidActor のまま。
export function assertValidExecActor(actor: string, roster: MemberRoster | null): void {
  if (EXEC_REJECTED_ACTORS.includes(actor)) {
    throw new Error(
      `Actor "${actor}" cannot be used for exec records: the coordinator is not an execution actor.`,
    );
  }
  if ((EXEC_RESERVED_ACTORS as readonly string[]).includes(actor)) return;
  if (!roster) return;
  const known = roster.members.map((m) => m.nickname);
  if (known.includes(actor)) return;
  throw new Error(
    `Unknown actor: "${actor}". Must be one of: ${[...known, ...EXEC_RESERVED_ACTORS].join(", ")}\n` +
      `Register a human in members_path or an agent in agent_members_path before use, or use a reserved actor.`,
  );
}
