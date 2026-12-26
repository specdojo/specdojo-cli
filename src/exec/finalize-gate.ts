// 人の確定（human finalize）と完了の記録の関係（PJR-7TJR、決定 PJR-715Z の案 B）。
// - review の verdict が incomplete のとき、同じ対象の後ろに人の確定のタスクが無ければ完了を止める。
// - 確定用の result の確定判断が差し戻しのとき、確定のタスクの完了を記録させない。
import { existsSync, readFileSync } from "node:fs";
import { foldEventsToState, readAllEventFiles } from "./events.js";
import { recordPathForRead } from "./run-records.js";
import { buildInitialStateFromStrategy } from "./schedule/initial.js";
import { buildScheduleIndex } from "./schedule/schedule.js";
import { buildPhaseModeIndex, resolveApproach, resolveTaskExecution } from "./strategy.js";
import type { Approach, ScheduleIndex, ScheduleNode, StateSnapshot } from "./types.js";

export type FinalizeTaskKind = {
  execution: "agent" | "human";
  approach?: Approach | undefined;
};

/** A task where a person confirms the deliverable: `execution: human` with a finalize approach. */
export function isHumanFinalize(kind: FinalizeTaskKind): boolean {
  return (
    kind.execution === "human" &&
    (kind.approach === "finalize" || kind.approach === "bootstrap-finalize")
  );
}

function subjectIds(node: ScheduleNode): string[] {
  return [node.local_id, ...(node.target_local_ids ?? [])].filter(
    (id): id is string => typeof id === "string" && id.length > 0,
  );
}

/**
 * Human finalize tasks that come after `taskId` for the same subject, sorted by ID.
 * "After" means the task depends on `taskId` directly or through other nodes. "Same subject"
 * means the two tasks share a deliverable (`local_id` or `target_local_ids`). A cancelled or
 * already completed finalize task cannot judge the subject any more and does not count.
 */
export function laterHumanFinalizeTaskIds(params: {
  schedule: ScheduleIndex;
  taskId: string;
  kindOf: (node: ScheduleNode) => FinalizeTaskKind;
  snapshot?: StateSnapshot | undefined;
}): string[] {
  const { schedule, taskId, kindOf, snapshot } = params;
  const origin = schedule.nodes.get(taskId);
  if (!origin) return [];
  const subjects = new Set(subjectIds(origin));
  if (subjects.size === 0) return [];

  const reaches = new Map<string, boolean>();
  const dependsOnOrigin = (nodeId: string, visiting: Set<string>): boolean => {
    const known = reaches.get(nodeId);
    if (known !== undefined) return known;
    if (visiting.has(nodeId)) return false;
    visiting.add(nodeId);
    const node = schedule.nodes.get(nodeId);
    const found =
      !!node && node.depends_on.some((dep) => dep === taskId || dependsOnOrigin(dep, visiting));
    visiting.delete(nodeId);
    reaches.set(nodeId, found);
    return found;
  };

  const later: string[] = [];
  for (const node of schedule.nodes.values()) {
    if (node.kind !== "task" || node.id === taskId) continue;
    if (!subjectIds(node).some((id) => subjects.has(id))) continue;
    const state = snapshot?.tasks[node.id]?.state ?? "todo";
    if (state === "cancelled" || state === "done") continue;
    if (!isHumanFinalize(kindOf(node))) continue;
    if (dependsOnOrigin(node.id, new Set())) later.push(node.id);
  }
  return later.sort();
}

function scheduleTaskKinds(schedulePath: string): (node: ScheduleNode) => FinalizeTaskKind {
  const phaseIndex = buildPhaseModeIndex(schedulePath);
  return (node) => ({
    execution: resolveTaskExecution(
      node.local_id,
      node.id,
      phaseIndex,
      node.phase_suffix,
      node.phase_set,
    ),
    approach: resolveApproach(
      node.local_id,
      node.id,
      phaseIndex,
      node.phase_suffix,
      node.phase_set,
    ),
  });
}

/**
 * `laterHumanFinalizeTaskIds` for the schedule and the recorded task states under `schedulePath`.
 * A schedule or state that cannot be read yields no task: without proof that a person confirms
 * the subject later, the caller stops the completion.
 */
export function readLaterHumanFinalizeTaskIds(schedulePath: string, taskId: string): string[] {
  try {
    const schedule = buildScheduleIndex(schedulePath);
    const snapshot = foldEventsToState(
      readAllEventFiles(schedulePath),
      schedule,
      schedulePath,
      buildInitialStateFromStrategy(schedulePath, schedule),
    );
    return laterHumanFinalizeTaskIds({
      schedule,
      taskId,
      kindOf: scheduleTaskKinds(schedulePath),
      snapshot,
    });
  } catch {
    return [];
  }
}

export type FinalizeJudgement = "approved" | "sent-back";

// i18n-exempt: 確定用の result に人が書く確定判断の語を、どちらの言語でも読み取る形。
const SENT_BACK = /^(?:差し戻し|send(?:ing)?[ -]back|sent[ -]back)/iu;
// i18n-exempt: 同じく、確定判断の承認の語をどちらの言語でも読み取る形。
const APPROVED = /^(?:承認|approved?\b)/iu;

/**
 * Judgement written in a finalize result (`- judgement: ...`). Returns undefined when the line
 * is missing, still holds the scaffold placeholder, or uses another word.
 */
export function finalizeJudgement(content: string): FinalizeJudgement | undefined {
  const value = content.match(/^- judgement:[ \t]*(.*?)[ \t]*$/mu)?.[1] ?? "";
  if (SENT_BACK.test(value)) return "sent-back";
  if (APPROVED.test(value)) return "approved";
  return undefined;
}

/**
 * Reason why a human finalize task may not be completed, or undefined when it may. Only a
 * result that says the subject was sent back stops the completion; a missing result or an
 * unfilled judgement is left to the existing flow.
 */
export function finalizeCompletionBlockReason(params: {
  taskId: string;
  kind: FinalizeTaskKind;
  resultPath: string;
}): string | undefined {
  if (!isHumanFinalize(params.kind)) return undefined;
  if (!existsSync(params.resultPath)) return undefined;
  if (finalizeJudgement(readFileSync(params.resultPath, "utf8")) !== "sent-back") return undefined;
  return (
    `finalize result records the judgement as sent back: ${params.resultPath}` +
    `; fix=the reasons and next actions written in the notes of that result` +
    `; need=record the stop with \`specdojo exec block --task ${params.taskId}\`, fix the unmet items, ` +
    `then claim the task again and change the judgement to approved before completing` +
    `; when the fix does not fit this task, register it yourself with \`specdojo register add\` ` +
    `(no register item is created automatically)`
  );
}

/** `finalizeCompletionBlockReason` for a scheduled task, resolving its kind and result path. */
export function scheduledFinalizeCompletionBlockReason(params: {
  schedulePath: string;
  executionPath: string;
  schedule: ScheduleIndex;
  taskId: string;
}): string | undefined {
  const node = params.schedule.nodes.get(params.taskId);
  if (!node || node.kind !== "task") return undefined;
  return finalizeCompletionBlockReason({
    taskId: params.taskId,
    kind: scheduleTaskKinds(params.schedulePath)(node),
    resultPath: recordPathForRead(params.executionPath, "result", params.taskId),
  });
}
