// `exec complete` の記録者と担当の照合（PJR-NM1Q、決定 PJR-Q6GK の案 B）。
// - 人が行うタスクを agent の名前で完了にするときは、理由（--msg）が無ければ止める。
// - 担当のロールを持たない主体の完了は警告し、記録は止めない（`register close` と同じ扱い）。
// --by は自己申告なので、権限を担保する仕組みではない。runner の自動の記録は照合しない。
import { actorRolesOnOwnerMismatch, reportOwnerMismatch } from "../register/owner-mismatch.js";
import type { OutputLocale } from "../shared/output-locale.js";
import { RESERVED_REGISTER_ACTORS, type MemberRoster } from "../shared/specdojo-members.js";
import { buildPhaseModeIndex, resolveTaskExecution } from "./strategy.js";
import type { ScheduleIndex } from "./types.js";

export const DEFAULT_COMPLETE_MESSAGE = "complete task";

/** runner が自動で完了を記録するときに付ける内部用のオプション。help には出さない。 */
export const RECORDED_BY_RUNNER_FLAG = "--recorded-by-runner";

export type CompletionOwnerInput = {
  schedulePath: string;
  schedule: ScheduleIndex;
  taskId: string;
  actor: string;
  roster: MemberRoster | null;
  message: string | undefined;
  recordedByRunner: boolean;
};

function isRosterAgent(roster: MemberRoster | null, actor: string): boolean {
  return !!roster?.members.some((member) => member.nickname === actor && member.type === "agent");
}

function isReservedActor(actor: string): boolean {
  return (RESERVED_REGISTER_ACTORS as readonly string[]).includes(actor);
}

function taskExecution(input: CompletionOwnerInput): "agent" | "human" {
  const node = input.schedule.nodes.get(input.taskId);
  return resolveTaskExecution(
    node?.local_id,
    input.taskId,
    buildPhaseModeIndex(input.schedulePath),
    node?.phase_suffix,
    node?.phase_set,
  );
}

/** 人が行うタスクを、理由なしで agent または予約 actor の名前で完了にするときに、止める理由を返す。 */
export function proxyCompletionBlockReason(input: CompletionOwnerInput): string | undefined {
  if (input.recordedByRunner) return undefined;
  if (!isRosterAgent(input.roster, input.actor) && !isReservedActor(input.actor)) return undefined;
  const message = input.message?.trim() ?? "";
  // 省略時の固定メッセージは、書いて渡しても理由にならない。
  if (message && message !== DEFAULT_COMPLETE_MESSAGE) return undefined;
  if (taskExecution(input) !== "human") return undefined;
  return (
    `this is a human task (execution: human) and ${input.actor} is not a person` +
    `; need=have the person complete it with --by <human>, or give the reason for completing it ` +
    `on their behalf with --msg "<reason>" (recorded in the event)`
  );
}

/** 完了の event の msg を返す。担当のロールと合わなければ警告するか、明示の指定を msg に残す。 */
export function checkCompletionOwner(
  input: CompletionOwnerInput & {
    message: string;
    allowOwnerMismatch: boolean;
    locale: OutputLocale;
  },
): string {
  const { taskId, actor, roster, message } = input;
  const owner = input.schedule.nodes.get(taskId)?.owner?.trim();
  if (input.recordedByRunner || !owner) return message;
  const roles = actorRolesOnOwnerMismatch(roster, owner, actor);
  if (!roles) return message;
  // agent が行うタスクの owner は責任を持つロールで、実行する agent のロールではない。
  if (isRosterAgent(roster, actor) && taskExecution(input) === "agent") return message;
  return reportOwnerMismatch({
    id: taskId,
    owner,
    actor,
    roles,
    reason: message,
    allowed: input.allowOwnerMismatch,
    locale: input.locale,
  });
}
