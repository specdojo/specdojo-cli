// Standard strategy profiles: the single place that maps a deterministically derived approach
// to the phase sequence a deliverable runs through. Profiles are
// code constants rather than free-form YAML so every generated sch-strategy-<track>.yaml uses
// the same phase ids, task suffixes, durations, modes and execution kinds.

import type { Approach, Proficiency } from "../shared/agent-types.js";
import {
  scheduleTranslator,
  type PhaseNameKey,
  type PhaseTextKey,
  type ScheduleTranslator,
} from "./messages/index.js";

export type PhaseExecution = "agent" | "human";
export type PhaseMode = "edit" | "review";

export type StrategyPhaseDefinition = {
  id: string;
  /** Key of the display name in the message tables. */
  nameKey: PhaseNameKey;
  task_suffix: string;
  duration_days: number;
  execution: PhaseExecution;
  mode: PhaseMode;
  approach: Approach;
  /** Omitted for human phases; agent phases always run the executor/reporter pipeline. */
  pipeline?: { executor: Proficiency; reporter: Proficiency };
  /** Key of the instructions for the agent (or the person) of the phase. */
  descriptionKey: PhaseTextKey;
  /** Append the authoring policy shared by the phases that create or revise kata. */
  withKataPolicy?: true;
};

export type StrategyProfile = {
  /** Recommended approach this profile is selected by. */
  approach: Approach;
  /** Ordered phase set names applied to the deliverable. */
  phase_sets: string[];
  /** Approach used for the human confirmation phase. */
  finalize_approach: Extract<Approach, "finalize" | "bootstrap-finalize">;
};

type StrategyProfileApproach = Exclude<
  Approach,
  | "catalog-planning"
  | "strategy-planning"
  // Runs once per document set as a cross_deliverable_passes entry, never as a deliverable profile.
  | "cross-deliverable-check"
  | "rulebook-authoring"
  | "recipe-authoring"
  | "sample-authoring"
  | "template-authoring"
>;

const EXPERT_PIPELINE = { executor: "expert", reporter: "normal" } as const;
const NORMAL_PIPELINE = { executor: "normal", reporter: "normal" } as const;

function maintenancePhase(
  kind: "rulebook" | "recipe" | "sample" | "template",
): StrategyPhaseDefinition {
  return {
    id: `${kind}-maintenance`,
    nameKey: `phase.${kind}Maintenance`,
    task_suffix: { rulebook: "040", recipe: "045", sample: "050", template: "060" }[kind],
    duration_days: 0.5,
    execution: "agent",
    mode: "edit",
    approach: `${kind}-maintenance` as Approach,
    pipeline: EXPERT_PIPELINE,
    descriptionKey: `phaseText.${kind}Maintenance`,
    withKataPolicy: true,
  };
}

// Named phase sets. Keys are the phase_set names written into the generated strategy.
export const STRATEGY_PHASE_SETS: Record<string, StrategyPhaseDefinition[]> = {
  "bootstrap-pass": [
    {
      id: "bootstrap",
      nameKey: "phase.bootstrap",
      task_suffix: "005",
      duration_days: 0.5,
      execution: "agent",
      mode: "edit",
      approach: "bootstrap",
      pipeline: EXPERT_PIPELINE,
      descriptionKey: "phaseText.bootstrap",
      withKataPolicy: true,
    },
  ],
  "retrofit-pass": [
    {
      id: "retrofit",
      nameKey: "phase.retrofit",
      task_suffix: "010",
      duration_days: 0.5,
      execution: "agent",
      mode: "edit",
      approach: "retrofit",
      pipeline: EXPERT_PIPELINE,
      descriptionKey: "phaseText.retrofit",
    },
  ],
  "context-pass": [
    {
      id: "context",
      nameKey: "phase.context",
      task_suffix: "010",
      duration_days: 0.25,
      execution: "human",
      mode: "edit",
      approach: "draft",
      descriptionKey: "phaseText.context",
    },
  ],
  "guided-pass": [
    {
      id: "draft",
      nameKey: "phase.draftGuided",
      task_suffix: "020",
      duration_days: 0.5,
      execution: "agent",
      mode: "edit",
      approach: "draft",
      pipeline: NORMAL_PIPELINE,
      descriptionKey: "phaseText.draftGuided",
    },
  ],
  "recipe-guided-pass": [
    {
      id: "draft",
      nameKey: "phase.draftRecipe",
      task_suffix: "020",
      duration_days: 0.5,
      execution: "agent",
      mode: "edit",
      approach: "recipe-guided",
      pipeline: NORMAL_PIPELINE,
      descriptionKey: "phaseText.draftRecipe",
    },
  ],
  "freeform-pass": [
    {
      id: "draft",
      nameKey: "phase.draftFreeform",
      task_suffix: "020",
      duration_days: 0.5,
      execution: "agent",
      mode: "edit",
      approach: "freeform",
      pipeline: EXPERT_PIPELINE,
      descriptionKey: "phaseText.draftFreeform",
    },
  ],
  "rulebook-maintenance-pass": [maintenancePhase("rulebook")],
  "recipe-maintenance-pass": [maintenancePhase("recipe")],
  "sample-maintenance-pass": [maintenancePhase("sample")],
  "template-maintenance-pass": [maintenancePhase("template")],
  "refine-pass": [
    {
      id: "refine",
      nameKey: "phase.refine",
      task_suffix: "070",
      duration_days: 0.25,
      execution: "agent",
      mode: "edit",
      approach: "fully-guided",
      pipeline: NORMAL_PIPELINE,
      descriptionKey: "phaseText.refine",
    },
  ],
  "condense-pass": [
    {
      id: "condense",
      nameKey: "phase.condense",
      task_suffix: "080",
      duration_days: 0.25,
      execution: "agent",
      mode: "edit",
      approach: "condense",
      pipeline: NORMAL_PIPELINE,
      descriptionKey: "phaseText.condense",
    },
  ],
  "review-pass": [
    {
      id: "review",
      nameKey: "phase.review",
      task_suffix: "090",
      duration_days: 0.25,
      execution: "agent",
      mode: "review",
      approach: "fully-guided",
      pipeline: NORMAL_PIPELINE,
      descriptionKey: "phaseText.review",
    },
  ],
  "retrofit-review-pass": [
    {
      id: "review",
      nameKey: "phase.reviewRetrofit",
      task_suffix: "090",
      duration_days: 0.25,
      execution: "agent",
      mode: "review",
      approach: "retrofit",
      pipeline: NORMAL_PIPELINE,
      descriptionKey: "phaseText.reviewRetrofit",
    },
  ],
  "finalize-pass": [
    {
      id: "finalize",
      nameKey: "phase.finalize",
      task_suffix: "140",
      duration_days: 0.125,
      execution: "human",
      mode: "edit",
      approach: "finalize",
      descriptionKey: "phaseText.finalize",
    },
  ],
};

// Presentation order of phase_sets in the generated strategy. Keeps regenerated files stable
// regardless of which approach happens to appear first in the assessment.
export const PHASE_SET_ORDER: string[] = [
  "bootstrap-pass",
  "retrofit-pass",
  "context-pass",
  "guided-pass",
  "recipe-guided-pass",
  "freeform-pass",
  "rulebook-maintenance-pass",
  "recipe-maintenance-pass",
  "sample-maintenance-pass",
  "template-maintenance-pass",
  "refine-pass",
  "condense-pass",
  "review-pass",
  "retrofit-review-pass",
  "finalize-pass",
];

// Phase sets that author or revise the deliverable itself. A phase gate is placed after these,
// and a cross-deliverable pass is inserted between them and refine-pass.
export const AUTHOR_PHASE_SETS: string[] = [
  "bootstrap-pass",
  "retrofit-pass",
  "guided-pass",
  "recipe-guided-pass",
  "freeform-pass",
  "rulebook-maintenance-pass",
  "recipe-maintenance-pass",
  "sample-maintenance-pass",
  "template-maintenance-pass",
];

// approach -> profile. Every author profile ends with refine-pass, a review pass and the human
// finalize pass, so a cross-deliverable pass can always be placed before refine-pass.
export const STRATEGY_PROFILES: Record<StrategyProfileApproach, StrategyProfile> = {
  bootstrap: {
    approach: "bootstrap",
    phase_sets: [
      "bootstrap-pass",
      "rulebook-maintenance-pass",
      "recipe-maintenance-pass",
      "sample-maintenance-pass",
      "template-maintenance-pass",
      "refine-pass",
      "condense-pass",
      "retrofit-review-pass",
      "finalize-pass",
    ],
    finalize_approach: "bootstrap-finalize",
  },
  retrofit: {
    approach: "retrofit",
    phase_sets: [
      "retrofit-pass",
      "refine-pass",
      "condense-pass",
      "retrofit-review-pass",
      "finalize-pass",
    ],
    finalize_approach: "finalize",
  },
  "fully-guided": {
    approach: "fully-guided",
    phase_sets: ["guided-pass", "refine-pass", "condense-pass", "review-pass", "finalize-pass"],
    finalize_approach: "finalize",
  },
  draft: {
    approach: "draft",
    phase_sets: [
      "context-pass",
      "guided-pass",
      "refine-pass",
      "condense-pass",
      "review-pass",
      "finalize-pass",
    ],
    finalize_approach: "finalize",
  },
  "recipe-guided": {
    approach: "recipe-guided",
    phase_sets: [
      "recipe-guided-pass",
      "refine-pass",
      "condense-pass",
      "review-pass",
      "finalize-pass",
    ],
    finalize_approach: "finalize",
  },
  freeform: {
    approach: "freeform",
    phase_sets: ["freeform-pass", "refine-pass", "condense-pass", "review-pass", "finalize-pass"],
    finalize_approach: "finalize",
  },
  "rulebook-maintenance": {
    approach: "rulebook-maintenance",
    phase_sets: [
      "rulebook-maintenance-pass",
      "recipe-maintenance-pass",
      "sample-maintenance-pass",
      "template-maintenance-pass",
      "review-pass",
      "finalize-pass",
    ],
    finalize_approach: "finalize",
  },
  "recipe-maintenance": {
    approach: "recipe-maintenance",
    phase_sets: ["recipe-maintenance-pass", "review-pass", "finalize-pass"],
    finalize_approach: "finalize",
  },
  "sample-maintenance": {
    approach: "sample-maintenance",
    phase_sets: ["sample-maintenance-pass", "review-pass", "finalize-pass"],
    finalize_approach: "finalize",
  },
  "template-maintenance": {
    approach: "template-maintenance",
    phase_sets: ["template-maintenance-pass", "review-pass", "finalize-pass"],
    finalize_approach: "finalize",
  },
  // The deliverable itself is edited by the shared cross-deliverable pass, so its own sequence
  // starts at refine-pass; the pass is generated separately and blocks that first task.
  "cross-deliverable-dedup": {
    approach: "cross-deliverable-dedup",
    phase_sets: ["refine-pass", "condense-pass", "review-pass", "finalize-pass"],
    finalize_approach: "finalize",
  },
  condense: {
    approach: "condense",
    phase_sets: ["condense-pass", "review-pass", "finalize-pass"],
    finalize_approach: "finalize",
  },
  finalize: {
    approach: "finalize",
    phase_sets: ["finalize-pass"],
    finalize_approach: "finalize",
  },
  "bootstrap-finalize": {
    approach: "bootstrap-finalize",
    phase_sets: ["finalize-pass"],
    finalize_approach: "bootstrap-finalize",
  },
};

export function profileFor(approach: Approach): StrategyProfile {
  if (!(approach in STRATEGY_PROFILES)) {
    throw new Error(
      `Approach "${approach}" has no schedule strategy profile; declare phases explicitly or select a supported generated profile`,
    );
  }
  return STRATEGY_PROFILES[approach as StrategyProfileApproach];
}

// Serializable phase entry for sch-strategy.schema.yaml.
export function renderPhase(
  phase: StrategyPhaseDefinition,
  t: ScheduleTranslator = scheduleTranslator(),
): Record<string, unknown> {
  const description = [
    t(phase.descriptionKey),
    ...(phase.withKataPolicy ? [t("phaseText.kataPolicy")] : []),
  ].join("\n\n");
  return {
    id: phase.id,
    name: t(phase.nameKey),
    execution: phase.execution,
    mode: phase.mode,
    approach: phase.approach,
    ...(phase.pipeline
      ? {
          agent_pipeline: {
            stages: [
              { stage_role: "executor", proficiency: phase.pipeline.executor },
              { stage_role: "reporter", proficiency: phase.pipeline.reporter },
            ],
          },
        }
      : {}),
    task_suffix: phase.task_suffix,
    duration_days: phase.duration_days,
    description: `${description}\n`,
  };
}
