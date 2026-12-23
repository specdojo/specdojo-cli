// Standard strategy profiles: the single place that maps a deterministically derived approach
// to the phase sequence a deliverable runs through. Profiles are
// code constants rather than free-form YAML so every generated sch-strategy-<track>.yaml uses
// the same phase ids, task suffixes, durations, modes and execution kinds.

import type { Approach, Proficiency } from "../shared/agent-types.js";
import {
  scheduleTranslator,
  type PhaseNameKey,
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
  /** Instructions for the agent (or the person) of the phase; written in Japanese (PJR-BRCG). */
  description: string;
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

// Shared authoring policy from the hand-maintained Kata strategies (T88P / kata-wave-1).
// i18n-exempt: agent への指示の文（PJR-BRCG）。
const KATA_AUTHORING_POLICY =
  "[[specdojo:rulebook-authoring-standard|Rulebook 記述標準]]の章立てに合わせ、" +
  "rulebook に完成例の章を置かず sample へ外出しする。Markdown の第2〜第4階層の見出しに階層ごとの連番を付け、" +
  "記述ガイドには章ごとの判断基準と良い例・悪い例を書く。sample は " +
  "[[specdojo:clis-sample|CLI仕様の完成例]]程度の厚さとし、YAML は対象形式に合わせて内容を充実させる。" +
  "recipe と template の要否を判断し、rulebook frontmatter に対応する ID または not-needed を宣言して理由を result に残す。" +
  "実装・schema・リファレンスの値・構文・構造の詳細を再掲せず、正本を参照する。";

// i18n-exempt: agent への指示の文（PJR-BRCG）。
const MAINTENANCE_DETAILS = {
  rulebook:
    "代表成果物の実績から rulebook の規則・判断基準を見直す。後続の段で recipe・sample・template を同期する。",
  recipe:
    "改訂した rulebook に沿って recipe を同期する。問いと作成手順に責務を絞り、rulebook の規則を再定義しない。",
  sample:
    "改訂した rulebook に沿って sample を完成例として手入れする。共通サンプル文脈を用い、" +
    "代表成果物を単純に複写せず、判断に要る場面・例外を拾う。",
  template:
    "改訂した rulebook に沿って template を同期する。骨組みに責務を絞り、" +
    "必須の章・項目・表の列名を整合させ、説明や完成例を転載しない。",
} as const;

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
    // i18n-exempt: agent への指示の文（PJR-BRCG）。
    description:
      MAINTENANCE_DETAILS[kind] +
      "成果物本体はこの段で変更しない。実行時に対象が not-needed なら変更せず、その旨を result に記録して完了する。\n\n" +
      KATA_AUTHORING_POLICY,
  };
}

// Named phase sets. Keys are the phase_set names written into the generated strategy.
// i18n-exempt: 日本語は `description`（agent への指示の文、PJR-BRCG）だけ。名前は `nameKey` で表から引く。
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
      description:
        "型の作成条件から要否を判断し、代表成果物と必要な rulebook / recipe / sample / template を" +
        "同じタスクで初期整備する。不要な3種は rulebook frontmatter へ not-needed と宣言し、必要な一式の構造・" +
        "用語・粒度を整合させる。代表が既存なら型との整合に必要な範囲だけ直し、業務判断は確定しない。" +
        "判断できない前提は推測せず result に残す。\n\n" +
        KATA_AUTHORING_POLICY,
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
      description:
        "成果物カタログの evidence_refs から現在動作を調査し、既存成果物・決定記録・プロジェクト文脈が示す" +
        "意図された仕様、および done_criteria と照合する。一致する内容は成果物へ反映し、乖離は実装へ" +
        "無条件に合わせず result に記録する。",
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
      description:
        "人が exec claim で着手を記録し、deliverable scaffold --project <project-id> --target <doc-id> で" +
        "雛形を作成する。既存成果物は上書きせず、本文に `_CONTEXT_:` を付けて固定前提、制約、調査・選定を" +
        "任せる範囲を記入する。result に対象と記入内容を記録し、exec complete で draft へ渡す。",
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
      description:
        "必要と宣言され、整備済みの rulebook / recipe / sample / template に沿って草案を作成する。" +
        "利用可能な型を正本とし、根拠を確認できない内容は書かずに result へ確認事項として残す。",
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
      description:
        "利用可能な recipe を主基準にして草案を作成する。sample / template が無い、または利用できない前提で、" +
        "recipe の手順と成果物カタログの done_criteria を突き合わせながら構成を決める。",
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
      description:
        "基準にできる型が無い状態で草案を作成する。成果物カタログの done_criteria、対応 schema、" +
        "既存の類似成果物を根拠にし、参考にした文書と決めきれなかった論点を result に明示する。",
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
      description:
        "整備済みの型と先行・隣接成果物を参照し、既存の草案を保守的に磨き込む。責務境界と depends_on に" +
        "沿った情報の受け渡しを確認し、不足や不整合だけを最小限修正して done_criteria を満たす状態へ整える。",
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
      description:
        "1 文書の冗長さを削る・まとめる・参照に置き換える。判断に要る背景・制約・例外・完了条件と意味を保ち、" +
        "新しい内容を足さず、修正・保持した箇所と原因を result に記録する。",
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
      description:
        "完成版を変更せず、型と done_criteria、先行成果物との整合を照合する。判定結果と修正対象候補を" +
        "根拠付きで review result に記録する。",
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
      description:
        "完成版を変更せず、evidence_refs が示す現在動作、意図された仕様、done_criteria を照合する。" +
        "実装との一致・乖離・未確認範囲を判定し、根拠と修正対象候補を review result に記録する。",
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
      description:
        "担当ロールがレビュー結果と done_criteria を最終確認し、成果物を完成版として確定する。" +
        "bootstrap 対象では、同じタスクで整備した rulebook / recipe / sample / template もあわせて確認する。",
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
    description: `${phase.description}\n`,
  };
}
