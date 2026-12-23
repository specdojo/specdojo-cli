import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { listFilesRecursive, readYaml } from "./shared.js";
import { taskBelongsToTrack, type ScheduleTaskIdentity } from "../shared/schedule-task-id.js";
import { isProficiency } from "../shared/agent-types.js";
import type {
  AgentAssignment,
  AgentPipeline,
  AgentPipelineStage,
  AgentStageRole,
  Approach,
  Proficiency,
  TaskMode,
} from "./types.js";
import {
  extractPhaseSuffix,
  normalizePhaseSetSelection,
  phaseSetNames,
  type PhaseSetSelection,
} from "../schedule/phase-sets.js";

type StrategyPhaseMinimal = {
  id: string;
  task_suffix: string;
  execution?: "agent" | "human";
  mode?: unknown;
  approach?: unknown;
  capabilities?: unknown;
  proficiency?: unknown;
  agent_pipeline?: unknown;
  agent?: unknown;
};

type StrategyPhaseOverrideMinimal = {
  phase: string;
  execution?: "agent" | "human";
  mode?: unknown;
  approach?: unknown;
  capabilities?: unknown;
  proficiency?: unknown;
  agent?: unknown;
};

type StrategyMinimal = {
  track?: string;
  phase_sets?: Record<string, StrategyPhaseMinimal[]>;
  default_phase_sets?: PhaseSetSelection;
  default_phase_set?: string;
  owner_rules?: Array<{
    local_ids: string[];
    owner?: string;
    phase_sets?: PhaseSetSelection;
    phase_set?: string;
    phase_overrides?: StrategyPhaseOverrideMinimal[];
  }>;
  cross_deliverable_passes?: Array<{
    id: string;
    task_suffix: string;
    execution?: "agent" | "human";
    mode?: unknown;
    approach?: unknown;
    capabilities?: unknown;
    proficiency?: unknown;
    agent_pipeline?: unknown;
    agent?: unknown;
  }>;
};

export type PhaseModeIndex = {
  tracks: string[];
  localIdToPhaseSets: Map<string, string[]>;
  phaseSetSuffixToMode: Map<string, TaskMode>;
  phaseSetSuffixToExecution: Map<string, "agent" | "human">;
  suffixToExecution: Map<string, "agent" | "human">;
  phaseSetSuffixToApproach: Map<string, Approach>;
  phaseSetSuffixToCapabilities: Map<string, string[]>;
  phaseSetSuffixToProficiency: Map<string, Proficiency>;
  phaseSetSuffixToAgentPipeline: Map<string, AgentPipeline>;
  phaseSetSuffixToAgent: Map<string, AgentAssignment>;
  localIdSuffixToExecution: Map<string, "agent" | "human">;
  localIdSuffixToMode: Map<string, TaskMode>;
  localIdSuffixToApproach: Map<string, Approach>;
  localIdSuffixToCapabilities: Map<string, string[]>;
  localIdSuffixToProficiency: Map<string, Proficiency>;
  localIdSuffixToAgent: Map<string, AgentAssignment>;
  taskIdToMode: Map<string, TaskMode>;
  taskIdToExecution: Map<string, "agent" | "human">;
  taskIdToApproach: Map<string, Approach>;
  taskIdToCapabilities: Map<string, string[]>;
  taskIdToProficiency: Map<string, Proficiency>;
  taskIdToAgentPipeline: Map<string, AgentPipeline>;
  taskIdToAgent: Map<string, AgentAssignment>;
  defaultMode: TaskMode;
};

function isTaskMode(value: unknown): value is TaskMode {
  return value === "edit" || value === "review";
}

function isApproach(value: unknown): value is Approach {
  return (
    value === "draft" ||
    value === "fully-guided" ||
    value === "condense" ||
    value === "recipe-guided" ||
    value === "freeform" ||
    value === "bootstrap" ||
    value === "catalog-planning" ||
    value === "strategy-planning" ||
    value === "rulebook-authoring" ||
    value === "recipe-authoring" ||
    value === "sample-authoring" ||
    value === "template-authoring" ||
    value === "retrofit" ||
    value === "cross-deliverable-dedup" ||
    value === "cross-deliverable-check" ||
    value === "rulebook-maintenance" ||
    value === "recipe-maintenance" ||
    value === "sample-maintenance" ||
    value === "template-maintenance" ||
    value === "finalize" ||
    value === "bootstrap-finalize"
  );
}

function isExecution(value: unknown): value is "agent" | "human" {
  return value === "agent" || value === "human";
}

function asCapabilityList(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const caps = value.filter((item): item is string => typeof item === "string" && item.length > 0);
  return caps.length === value.length ? caps : undefined;
}

function asAgentPipeline(value: unknown): AgentPipeline | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  const stages = (value as Record<string, unknown>).stages;
  if (!Array.isArray(stages) || stages.length !== 2) return undefined;
  const parsed = stages.map((stage): AgentPipelineStage | undefined => {
    if (!stage || typeof stage !== "object" || Array.isArray(stage)) return undefined;
    const item = stage as Record<string, unknown>;
    if (item.stage_role !== "executor" && item.stage_role !== "reporter") return undefined;
    const stageRole = item.stage_role as AgentStageRole;
    const capabilities = asCapabilityList(item.capabilities);
    const proficiency = isProficiency(item.proficiency) ? item.proficiency : undefined;
    return {
      stage_role: stageRole,
      ...(capabilities !== undefined ? { capabilities } : {}),
      ...(proficiency !== undefined ? { proficiency } : {}),
    };
  });
  if (!parsed[0] || !parsed[1]) return undefined;
  if (parsed[0].stage_role !== "executor" || parsed[1].stage_role !== "reporter") return undefined;
  return { stages: [parsed[0], parsed[1]] };
}

function asAgentAssignment(value: unknown): AgentAssignment | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  const item = value as Record<string, unknown>;
  if (typeof item.executor !== "string" || item.executor.length === 0) return undefined;
  if (
    item.reporter !== undefined &&
    (typeof item.reporter !== "string" || item.reporter.length === 0)
  ) {
    return undefined;
  }
  return {
    executor: item.executor,
    ...(typeof item.reporter === "string" ? { reporter: item.reporter } : {}),
  };
}

function taskTrack(taskId: string, index: PhaseModeIndex): string | undefined {
  return index.tracks.find((track) => taskBelongsToTrack(taskId, track));
}

function phaseKey(track: string, phaseSet: string, suffix: string): string {
  return `${track}:${phaseSet}:${suffix}`;
}

function localKey(track: string, localId: string, suffix?: string): string {
  return suffix === undefined ? `${track}:${localId}` : `${track}:${localId}:${suffix}`;
}

/**
 * Builds a phase metadata index from sch-strategy files.
 * sch-strategy maps localId → phaseSet and phaseSet+phaseId → suffix, and phase
 * definitions carry runtime task metadata such as mode, execution, approach,
 * capabilities, and proficiency.
 */
export function buildPhaseModeIndex(schedulePath: string): PhaseModeIndex {
  const tracks = new Set<string>();
  const localIdToPhaseSets = new Map<string, string[]>();
  // phaseSet:phaseId → suffix (used to cross-reference phase_overrides)
  const phaseSetPhaseIdToSuffix = new Map<string, string>();
  const phaseSetSuffixToMode = new Map<string, TaskMode>();
  const phaseSetSuffixToExecution = new Map<string, "agent" | "human">();
  // Global suffix → execution: suffixes are unique within a track across all phase sets.
  const suffixToExecution = new Map<string, "agent" | "human">();
  // phaseSet:suffix → approach declared on the phase definition (phase_sets[phaseSet][phase])
  const phaseSetSuffixToApproach = new Map<string, Approach>();
  const phaseSetSuffixToCapabilities = new Map<string, string[]>();
  const phaseSetSuffixToProficiency = new Map<string, Proficiency>();
  const phaseSetSuffixToAgentPipeline = new Map<string, AgentPipeline>();
  const phaseSetSuffixToAgent = new Map<string, AgentAssignment>();
  // localId:suffix → metadata declared on owner_rules[].phase_overrides (takes precedence)
  const localIdSuffixToExecution = new Map<string, "agent" | "human">();
  const localIdSuffixToMode = new Map<string, TaskMode>();
  const localIdSuffixToApproach = new Map<string, Approach>();
  const localIdSuffixToCapabilities = new Map<string, string[]>();
  const localIdSuffixToProficiency = new Map<string, Proficiency>();
  const localIdSuffixToAgent = new Map<string, AgentAssignment>();
  const taskIdToMode = new Map<string, TaskMode>();
  const taskIdToExecution = new Map<string, "agent" | "human">();
  const taskIdToApproach = new Map<string, Approach>();
  const taskIdToCapabilities = new Map<string, string[]>();
  const taskIdToProficiency = new Map<string, Proficiency>();
  const taskIdToAgentPipeline = new Map<string, AgentPipeline>();
  const taskIdToAgent = new Map<string, AgentAssignment>();

  const defaultMode: TaskMode = "edit";

  // Step 1: Read sch-strategy files to build phase maps and phase metadata.
  const strategyFiles = listFilesRecursive(schedulePath).filter((f) =>
    /sch-strategy-.*\.(yaml|yml)$/.test(f),
  );

  for (const filePath of strategyFiles) {
    let strategy: StrategyMinimal;
    try {
      strategy = readYaml(filePath) as StrategyMinimal;
    } catch {
      continue;
    }
    if (!strategy?.phase_sets) continue;
    const track = typeof strategy.track === "string" ? strategy.track : "";
    if (!track) continue;
    tracks.add(track);

    let defaultPhaseSetNames: string[];
    try {
      defaultPhaseSetNames = phaseSetNames(
        normalizePhaseSetSelection(
          strategy.default_phase_sets,
          strategy.default_phase_set
            ? [strategy.default_phase_set]
            : Object.keys(strategy.phase_sets),
        ),
      );
    } catch {
      continue;
    }

    for (const [phaseSetName, phases] of Object.entries(strategy.phase_sets)) {
      if (!Array.isArray(phases)) continue;
      for (const phase of phases) {
        if (!phase || typeof phase !== "object") continue;
        const p = phase as Record<string, unknown>;
        const suffix = String(p.task_suffix ?? "");
        const phaseId = String(p.id ?? "");
        if (suffix && phaseId) {
          phaseSetPhaseIdToSuffix.set(`${track}:${phaseSetName}:${phaseId}`, suffix);
          phaseSetSuffixToMode.set(
            phaseKey(track, phaseSetName, suffix),
            isTaskMode(p.mode) ? p.mode : defaultMode,
          );
          // execution: human or agent (default: agent)
          const execution = p.execution === "human" ? "human" : "agent";
          phaseSetSuffixToExecution.set(phaseKey(track, phaseSetName, suffix), execution);
          // Global map: suffix is unique within a track across all phase sets
          suffixToExecution.set(`${track}:${suffix}`, execution);
          if (isApproach(p.approach)) {
            phaseSetSuffixToApproach.set(phaseKey(track, phaseSetName, suffix), p.approach);
          }
          const capabilities = asCapabilityList(p.capabilities);
          if (capabilities !== undefined) {
            phaseSetSuffixToCapabilities.set(phaseKey(track, phaseSetName, suffix), capabilities);
          }
          if (isProficiency(p.proficiency)) {
            phaseSetSuffixToProficiency.set(phaseKey(track, phaseSetName, suffix), p.proficiency);
          }
          const agentPipeline = asAgentPipeline(p.agent_pipeline);
          if (agentPipeline !== undefined) {
            phaseSetSuffixToAgentPipeline.set(phaseKey(track, phaseSetName, suffix), agentPipeline);
          }
          const agent = asAgentAssignment(p.agent);
          if (agent !== undefined) {
            phaseSetSuffixToAgent.set(phaseKey(track, phaseSetName, suffix), agent);
          }
        }
      }
    }

    if (Array.isArray(strategy.owner_rules)) {
      for (const rule of strategy.owner_rules) {
        let rulePhaseSetNames: string[];
        try {
          rulePhaseSetNames = rule.phase_sets
            ? phaseSetNames(normalizePhaseSetSelection(rule.phase_sets, []))
            : rule.phase_set
              ? [rule.phase_set]
              : defaultPhaseSetNames;
        } catch {
          continue;
        }
        const localIds = rule.local_ids ?? [];
        for (const localId of localIds) {
          localIdToPhaseSets.set(localKey(track, localId), rulePhaseSetNames);
        }

        for (const override of rule.phase_overrides ?? []) {
          if (!override || typeof override !== "object") continue;
          const overrideExecution = isExecution(override.execution)
            ? override.execution
            : undefined;
          const overrideMode = isTaskMode(override.mode) ? override.mode : undefined;
          const overrideApproach = isApproach(override.approach) ? override.approach : undefined;
          const overrideCapabilities = asCapabilityList(override.capabilities);
          const overrideProficiency = isProficiency(override.proficiency)
            ? override.proficiency
            : undefined;
          const overrideAgent = asAgentAssignment(override.agent);
          if (
            overrideExecution === undefined &&
            overrideMode === undefined &&
            overrideApproach === undefined &&
            overrideCapabilities === undefined &&
            overrideProficiency === undefined &&
            overrideAgent === undefined
          )
            continue;

          for (const phaseSetName of rulePhaseSetNames) {
            const suffix = phaseSetPhaseIdToSuffix.get(
              `${track}:${phaseSetName}:${override.phase}`,
            );
            if (!suffix) continue;
            for (const localId of localIds) {
              if (overrideExecution !== undefined) {
                localIdSuffixToExecution.set(localKey(track, localId, suffix), overrideExecution);
              }
              if (overrideMode !== undefined) {
                localIdSuffixToMode.set(localKey(track, localId, suffix), overrideMode);
              }
              if (overrideApproach !== undefined) {
                localIdSuffixToApproach.set(localKey(track, localId, suffix), overrideApproach);
              }
              if (overrideCapabilities !== undefined) {
                localIdSuffixToCapabilities.set(
                  localKey(track, localId, suffix),
                  overrideCapabilities,
                );
              }
              if (overrideProficiency !== undefined) {
                localIdSuffixToProficiency.set(
                  localKey(track, localId, suffix),
                  overrideProficiency,
                );
              }
              if (overrideAgent !== undefined) {
                localIdSuffixToAgent.set(localKey(track, localId, suffix), overrideAgent);
              }
            }
          }
        }
      }
    }

    if (strategy.track && Array.isArray(strategy.cross_deliverable_passes)) {
      // Phase metadata also works before tracks exist. Only persisted pass IDs need
      // the corresponding track; do not validate unrelated schedule documents here.
      const trackPath = join(dirname(filePath), `sch-track-${strategy.track}.yaml`);
      const savedTrack = existsSync(trackPath)
        ? (readYaml(trackPath) as { tasks?: ScheduleTaskIdentity[] } | null)
        : undefined;
      const savedTasks = Array.isArray(savedTrack?.tasks) ? savedTrack.tasks : [];
      for (const pass of strategy.cross_deliverable_passes) {
        if (!pass?.id || !pass.task_suffix) continue;
        const legacyId = `T-${strategy.track.toUpperCase()}-${pass.id}-${pass.task_suffix}`;
        // Both previously saved tracks and newly built tracks resolve the same metadata.
        const savedIds = savedTasks
          .filter(
            (task) =>
              task &&
              task.phase_set === "cross-deliverable-pass" &&
              task.phase_id === pass.id &&
              task.phase_suffix === pass.task_suffix,
          )
          .map((task) => task.id)
          .filter((id): id is string => typeof id === "string");
        for (const taskId of new Set([legacyId, ...savedIds])) {
          taskIdToMode.set(taskId, isTaskMode(pass.mode) ? pass.mode : defaultMode);
          taskIdToExecution.set(taskId, isExecution(pass.execution) ? pass.execution : "agent");
          if (isApproach(pass.approach)) taskIdToApproach.set(taskId, pass.approach);
          const capabilities = asCapabilityList(pass.capabilities);
          if (capabilities !== undefined) taskIdToCapabilities.set(taskId, capabilities);
          if (isProficiency(pass.proficiency)) {
            taskIdToProficiency.set(taskId, pass.proficiency);
          }
          const agentPipeline = asAgentPipeline(pass.agent_pipeline);
          if (agentPipeline !== undefined) {
            taskIdToAgentPipeline.set(taskId, agentPipeline);
          }
          const agent = asAgentAssignment(pass.agent);
          if (agent !== undefined) taskIdToAgent.set(taskId, agent);
        }
      }
    }
  }

  return {
    tracks: [...tracks].sort((a, b) => b.length - a.length || a.localeCompare(b)),
    localIdToPhaseSets,
    phaseSetSuffixToMode,
    phaseSetSuffixToExecution,
    suffixToExecution,
    phaseSetSuffixToApproach,
    phaseSetSuffixToCapabilities,
    phaseSetSuffixToProficiency,
    phaseSetSuffixToAgentPipeline,
    phaseSetSuffixToAgent,
    localIdSuffixToExecution,
    localIdSuffixToMode,
    localIdSuffixToApproach,
    localIdSuffixToCapabilities,
    localIdSuffixToProficiency,
    localIdSuffixToAgent,
    taskIdToMode,
    taskIdToExecution,
    taskIdToApproach,
    taskIdToCapabilities,
    taskIdToProficiency,
    taskIdToAgentPipeline,
    taskIdToAgent,
    defaultMode,
  };
}

/** Resolves optional executor/reporter nicknames pinned on a phase or pass. */
export function resolveAgentAssignment(
  localId: string | undefined,
  taskId: string,
  index: PhaseModeIndex,
  phaseSuffix?: string,
  phaseSet?: string,
): AgentAssignment | undefined {
  const taskAgent = index.taskIdToAgent.get(taskId);
  if (taskAgent !== undefined) return taskAgent;
  if (!localId) return undefined;
  const track = taskTrack(taskId, index);
  if (!track) return undefined;
  const suffix = phaseSuffix ?? extractPhaseSuffix(taskId);
  if (!suffix) return undefined;
  const overridden = index.localIdSuffixToAgent.get(localKey(track, localId, suffix));
  if (overridden !== undefined) return overridden;
  const phaseSets = phaseSet ? [phaseSet] : index.localIdToPhaseSets.get(localKey(track, localId));
  if (!phaseSets) return undefined;
  for (const name of phaseSets) {
    const agent = index.phaseSetSuffixToAgent.get(phaseKey(track, name, suffix));
    if (agent !== undefined) return agent;
  }
  return undefined;
}

/**
 * Resolves the agent pinned on a scheduled task for ready.json, task views and runs alike.
 * A track generated from a strategy takes the strategy as the source of truth, so the agent copied
 * into the track (or a cached ready.json) is ignored there: a pass agent, then
 * `owner_rules[].phase_overrides[].agent`, then the phase agent. Only a task whose track has no
 * strategy keeps the agent written on the task itself. CLI overrides and auto-selection apply later.
 */
export function resolveScheduledTaskAgent(
  task: {
    id: string;
    local_id?: string;
    phase_suffix?: string;
    phase_set?: string;
    agent?: string | AgentAssignment;
  },
  index: PhaseModeIndex,
): string | AgentAssignment | undefined {
  if (taskTrack(task.id, index) === undefined) return task.agent;
  return resolveAgentAssignment(task.local_id, task.id, index, task.phase_suffix, task.phase_set);
}

/** Resolves the optional executor/reporter pipeline declared on a phase. */
export function resolveAgentPipeline(
  localId: string | undefined,
  taskId: string,
  index: PhaseModeIndex,
  phaseSuffix?: string,
  phaseSet?: string,
): AgentPipeline | undefined {
  // Cross-deliverable-pass tasks (target_local_ids, no single local_id) declare
  // agent_pipeline directly on the pass, indexed by the generated task ID.
  if (!localId) return index.taskIdToAgentPipeline.get(taskId);
  const track = taskTrack(taskId, index);
  if (!track) return undefined;
  const suffix = phaseSuffix ?? extractPhaseSuffix(taskId);
  if (!suffix) return undefined;
  const phaseSets = phaseSet ? [phaseSet] : index.localIdToPhaseSets.get(localKey(track, localId));
  if (!phaseSets) return undefined;
  for (const name of phaseSets) {
    const pipeline = index.phaseSetSuffixToAgentPipeline.get(phaseKey(track, name, suffix));
    if (pipeline !== undefined) return pipeline;
  }
  return undefined;
}

/**
 * Resolves the owner role for a deliverable's local_id from sch-strategy owner_rules.
 * When `track` is given, only strategy files whose `track` field matches are consulted;
 * otherwise all sch-strategy files are searched and the first matching rule wins.
 * Returns undefined when no rule covers the local_id (callers fall back to MISSING).
 */
export function resolveOwnerForLocalId(
  schedulePath: string,
  localId: string,
  track?: string,
): string | undefined {
  const strategyFiles = listFilesRecursive(schedulePath)
    .filter((f) => /sch-strategy-.*\.(yaml|yml)$/.test(f))
    .sort();

  for (const filePath of strategyFiles) {
    let strategy: StrategyMinimal;
    try {
      strategy = readYaml(filePath) as StrategyMinimal;
    } catch {
      continue;
    }
    if (track && strategy.track !== track) continue;
    if (!Array.isArray(strategy.owner_rules)) continue;
    for (const rule of strategy.owner_rules) {
      const owner = typeof rule.owner === "string" ? rule.owner.trim() : "";
      if (!owner) continue;
      if ((rule.local_ids ?? []).includes(localId)) return owner;
    }
  }
  return undefined;
}

/**
 * Resolves the approach for a given task.
 * Resolution order:
 *   1. owner_rules[].phase_overrides[].approach (per-deliverable, takes precedence)
 *   2. Phase-level approach from phase_sets[phase_set][phase], checked across all
 *      phase sets assigned to the deliverable's local_id
 *   3. undefined when not declared at either level
 */
export function resolveApproach(
  localId: string | undefined,
  taskId: string,
  index: PhaseModeIndex,
  phaseSuffix?: string,
  phaseSet?: string,
): Approach | undefined {
  const taskApproach = index.taskIdToApproach.get(taskId);
  if (taskApproach !== undefined) return taskApproach;
  if (!localId) return undefined;
  const track = taskTrack(taskId, index);
  if (!track) return undefined;
  const suffix = phaseSuffix ?? extractPhaseSuffix(taskId);
  if (!suffix) return undefined;

  const overridden = index.localIdSuffixToApproach.get(localKey(track, localId, suffix));
  if (overridden !== undefined) return overridden;

  const phaseSets = phaseSet ? [phaseSet] : index.localIdToPhaseSets.get(localKey(track, localId));
  if (phaseSets) {
    for (const phaseSet of phaseSets) {
      const approach = index.phaseSetSuffixToApproach.get(phaseKey(track, phaseSet, suffix));
      if (approach !== undefined) return approach;
    }
  }
  return undefined;
}

/**
 * Resolves the task mode for a given task.
 * Resolution order:
 *   1. owner_rules[].phase_overrides[].mode (per-deliverable, takes precedence)
 *   2. Phase-level mode from phase_sets[phase_set][phase]
 *   3. 'edit' when not declared at either level
 */
export function resolveTaskMode(
  localId: string | undefined,
  taskId: string,
  index: PhaseModeIndex,
  phaseSuffix?: string,
  phaseSet?: string,
): TaskMode {
  const taskMode = index.taskIdToMode.get(taskId);
  if (taskMode !== undefined) return taskMode;
  if (localId) {
    const track = taskTrack(taskId, index);
    if (!track) return index.defaultMode;
    const suffix = phaseSuffix ?? extractPhaseSuffix(taskId);
    if (suffix) {
      const overridden = index.localIdSuffixToMode.get(localKey(track, localId, suffix));
      if (overridden !== undefined) return overridden;
    }

    const phaseSets = phaseSet
      ? [phaseSet]
      : index.localIdToPhaseSets.get(localKey(track, localId));
    if (phaseSets) {
      if (suffix) {
        for (const phaseSet of phaseSets) {
          const mode = index.phaseSetSuffixToMode.get(phaseKey(track, phaseSet, suffix));
          if (mode !== undefined) return mode;
        }
      }
    }
  }
  return index.defaultMode;
}

/**
 * Resolves required capabilities for a given task.
 * Resolution order:
 *   1. owner_rules[].phase_overrides[].capabilities (per-deliverable, takes precedence)
 *   2. Phase-level capabilities from phase_sets[phase_set][phase]
 *   3. [] when not declared at either level
 */
export function resolveTaskCapabilities(
  localId: string | undefined,
  taskId: string,
  index: PhaseModeIndex,
  phaseSuffix?: string,
  phaseSet?: string,
): string[] {
  const taskCapabilities = index.taskIdToCapabilities.get(taskId);
  if (taskCapabilities !== undefined) return taskCapabilities;
  if (!localId) return [];
  const track = taskTrack(taskId, index);
  if (!track) return [];
  const suffix = phaseSuffix ?? extractPhaseSuffix(taskId);
  if (!suffix) return [];

  const overridden = index.localIdSuffixToCapabilities.get(localKey(track, localId, suffix));
  if (overridden !== undefined) return overridden;

  const phaseSets = phaseSet ? [phaseSet] : index.localIdToPhaseSets.get(localKey(track, localId));
  if (phaseSets) {
    for (const phaseSet of phaseSets) {
      const capabilities = index.phaseSetSuffixToCapabilities.get(
        phaseKey(track, phaseSet, suffix),
      );
      if (capabilities !== undefined) return capabilities;
    }
  }
  return [];
}

/**
 * Resolves required proficiency for a given task.
 * Resolution order:
 *   1. owner_rules[].phase_overrides[].proficiency (per-deliverable, takes precedence)
 *   2. Phase-level proficiency from phase_sets[phase_set][phase]
 *   3. undefined when not declared at either level
 */
export function resolveTaskProficiency(
  localId: string | undefined,
  taskId: string,
  index: PhaseModeIndex,
  phaseSuffix?: string,
  phaseSet?: string,
): Proficiency | undefined {
  const taskProficiency = index.taskIdToProficiency.get(taskId);
  if (taskProficiency !== undefined) return taskProficiency;
  if (!localId) return undefined;
  const track = taskTrack(taskId, index);
  if (!track) return undefined;
  const suffix = phaseSuffix ?? extractPhaseSuffix(taskId);
  if (!suffix) return undefined;

  const overridden = index.localIdSuffixToProficiency.get(localKey(track, localId, suffix));
  if (overridden !== undefined) return overridden;

  const phaseSets = phaseSet ? [phaseSet] : index.localIdToPhaseSets.get(localKey(track, localId));
  if (phaseSets) {
    for (const phaseSet of phaseSets) {
      const proficiency = index.phaseSetSuffixToProficiency.get(phaseKey(track, phaseSet, suffix));
      if (proficiency !== undefined) return proficiency;
    }
  }
  return undefined;
}

/**
 * Resolves whether the task should be executed by an agent or a human.
 * Reads from sch-strategy phase execution field via the index.
 * Default: 'agent'.
 */
export function resolveTaskExecution(
  localId: string | undefined,
  taskId: string,
  index: PhaseModeIndex,
  phaseSuffix?: string,
  phaseSet?: string,
): "agent" | "human" {
  const taskExecution = index.taskIdToExecution.get(taskId);
  if (taskExecution !== undefined) return taskExecution;
  const suffix = phaseSuffix ?? extractPhaseSuffix(taskId);
  if (!suffix) return "agent";
  const track = taskTrack(taskId, index);
  if (!track) return "agent";

  if (localId) {
    const overridden = index.localIdSuffixToExecution.get(localKey(track, localId, suffix));
    if (overridden !== undefined) return overridden;
  }

  // First try phaseSet-specific lookup (works when owner_rule has explicit phase_set(s))
  if (localId) {
    const phaseSets = phaseSet
      ? [phaseSet]
      : index.localIdToPhaseSets.get(localKey(track, localId));
    if (phaseSets) {
      for (const phaseSet of phaseSets) {
        const execution = index.phaseSetSuffixToExecution.get(phaseKey(track, phaseSet, suffix));
        if (execution !== undefined) return execution;
      }
    }
  }
  // Fallback: global suffix map (covers default_phase_sets case)
  return index.suffixToExecution.get(`${track}:${suffix}`) ?? "agent";
}
