// 人の確定（human finalize）と完了の記録の関係（PJR-7TJR、決定 PJR-715Z の案 B）。
// - review の verdict が incomplete のとき、同じ対象の後ろに人の確定のタスクが無ければ完了を止める。
// - 確定用の result の確定判断が差し戻しのとき、確定のタスクの完了を記録させない。
// - project の設定 `finalize.require_approval` が true のときは、承認と読み取れなければ記録させない。
//   既定では止めず、読み取れない語・未記入・result なしに警告を出す。
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { readYaml } from "../shared/fs.js";
import type { OutputLocale } from "../shared/output-locale.js";
import { isSchYamlFilename } from "../shared/schedule-paths.js";
import { foldEventsToState, readAllEventFiles } from "./events.js";
import { execTranslator } from "./messages/index.js";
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
 * Throws when a schedule file cannot be read. `buildScheduleIndex` skips a missing directory and
 * a broken file, which would make the task of that file look as if it were outside the schedule.
 */
function assertScheduleReadable(schedulePath: string): void {
  for (const name of readdirSync(schedulePath).filter(isSchYamlFilename)) {
    const doc = readYaml(join(schedulePath, name));
    if (!doc || typeof doc !== "object") throw new Error(`${name}: not a schedule document`);
  }
}

/**
 * `laterHumanFinalizeTaskIds` for the schedule and the recorded task states under `schedulePath`.
 * A schedule or state that cannot be read yields no task: without proof that a person confirms
 * the subject later, the caller stops the completion.
 *
 * Returns undefined for a task that is not in a readable schedule (PJR-4C46), such as a plan given
 * to `exec run --plan`. No finalize task can ever follow it, so an empty list would stop every
 * `incomplete` verdict of such a review, and the next action of that stop (release the claim)
 * does not exist for it. The verdict and the unmet items stay in the result for the person who
 * started the review.
 */
export function readLaterHumanFinalizeTaskIds(
  schedulePath: string,
  taskId: string,
): string[] | undefined {
  try {
    const schedule = buildScheduleIndex(schedulePath);
    if (!schedule.nodes.has(taskId)) {
      assertScheduleReadable(schedulePath);
      return undefined;
    }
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

// 雛形の語（承認・差し戻し、approve・send back）とその活用だけを読み取る。前方一致にすると
// 「差し戻し不要、承認」のような打ち消しを差し戻しと読む（PJR-4C46）。語の後ろに許すのは、
// 「承認（留保付き）」のような括弧書きの補足と文末の句点とする。差し戻しだけは、区切りの記号に続く
// 理由も許す。読み落とすと、差し戻した対象の完了が記録されるため。
// i18n-exempt: 確定用の result に人が書く確定判断の語を、どちらの言語でも読み取る形。
const SENT_BACK_WORD = "差し?戻(?:し(?:た|ます|ました)?|す)|(?:send(?:s|ing)?|sent)[ -]back";
// i18n-exempt: 同じく、確定判断の承認の語をどちらの言語でも読み取る形。
const APPROVED_WORD = "承認(?:する|した|します|しました|済み?)?|approv(?:e|es|ed|ing|al)";
// i18n-exempt: 語の後ろの括弧書きを、両方の言語の括弧で読み取る形。
const JUDGEMENT_NOTE = "[ \\t]*(?:（([^（）]*)）|\\(([^()]*)\\))?[ \\t]*[。.]?";
const SENT_BACK = new RegExp(`^(?:${SENT_BACK_WORD})${JUDGEMENT_NOTE}$`, "iu");
const APPROVED = new RegExp(`^(?:${APPROVED_WORD})${JUDGEMENT_NOTE}$`, "iu");
// 括弧書きの全体が、前の語を打ち消すか別の判断を示すもの。「差し戻し（根拠の記載なし）」のような
// 理由は当てはめない。
// i18n-exempt: 人が書く打ち消しの語を、どちらの言語でも読み取る形。
const REVERSAL_WORD = "不要|なし|無し|しない|取り?消し|撤回|no|none|not (?:needed|required)";
const REVERSING_NOTE = new RegExp(
  `^(?:${REVERSAL_WORD}|${SENT_BACK_WORD}|${APPROVED_WORD})$`,
  "iu",
);
// i18n-exempt: 「差し戻し: 根拠が無い」のように、区切りの記号の後ろに理由が続く形。どちらの言語の
// 記号でも読み取る。
const SENT_BACK_WITH_REASON = new RegExp(
  `^(?:${SENT_BACK_WORD})\\s*(?:（([^（）]*)）|\\(([^()]*)\\))?\\s*` +
    `[。.、,，:：;；…—–―‐−-][。.、,，:：;；…—–―‐−\\s-]*(.*)$`,
  "iu",
);
// 理由の先頭の節の全体が、打ち消しか承認であるもの。節の終わりまで見るのは、「不要な章が残る」
// 「承認者が未記入」「no evidence」「No. 3 is unmet」のような理由を打ち消しと読まないため。
// i18n-exempt: 人が書く打ち消しと承認の節を、どちらの言語でも読み取る形。
const REVERSING_REASON = new RegExp(
  `^(?!no\\.?\\s*\\d)[（(]?(?:(?:${SENT_BACK_WORD})は?)?` +
    `(?:${REVERSAL_WORD}|${APPROVED_WORD}|(?:必要|該当|特に)(?:は)?(?:なし|無し|ない|ありません)` +
    `|しません|取り?消(?:す|します|した)|not necessary|n/a)` +
    `(?:です|だ|とする|とします|とした|と判断(?:し|する|します|した|しました)|する|します|した)?[）)]?` +
    `\\s*(?:（[^（）]*）|\\([^()]*\\))?\\s*(?:$|[。.、,，:：;；…—–―−]|-(?![a-z]))`,
  "iu",
);

function isReversed(note: string | undefined): boolean {
  return REVERSING_NOTE.test((note ?? "").trim());
}

function judgementValue(content: string): string {
  return content.match(/^- judgement:[ \t]*(.*?)[ \t]*$/mu)?.[1] ?? "";
}

/**
 * Judgement written in a finalize result (`- judgement: ...`). Returns undefined when the line
 * is missing, still holds the scaffold placeholder, or says anything but the scaffold words.
 * A send back may also be followed by a separator and its reason, unless the reason starts with
 * a negation or an approval.
 */
export function finalizeJudgement(content: string): FinalizeJudgement | undefined {
  const value = judgementValue(content);
  const sentBack = SENT_BACK.exec(value);
  const match = sentBack ?? APPROVED.exec(value);
  if (match) {
    if (isReversed(match[1] ?? match[2])) return undefined;
    return sentBack ? "sent-back" : "approved";
  }
  const reasoned = SENT_BACK_WITH_REASON.exec(value);
  if (!reasoned || isReversed(reasoned[1] ?? reasoned[2])) return undefined;
  return REVERSING_REASON.test(reasoned[3] ?? "") ? undefined : "sent-back";
}

/** What the finalize result at a path says about the judgement. */
type RecordedJudgement =
  | { state: FinalizeJudgement | "missing-result" | "unfilled" }
  | { state: "unreadable"; value: string };

function recordedJudgement(resultPath: string): RecordedJudgement {
  if (!existsSync(resultPath)) return { state: "missing-result" };
  const content = readFileSync(resultPath, "utf8");
  const value = judgementValue(content);
  if (!value || value.startsWith("_TODO_")) return { state: "unfilled" };
  const judgement = finalizeJudgement(content);
  return judgement ? { state: judgement } : { state: "unreadable", value };
}

/**
 * Reason why a human finalize task may not be completed, or undefined when it may. A result that
 * says the subject was sent back always stops the completion. With `requireApproval`
 * (`finalize.require_approval` of the project), everything but an approval stops it: a judgement
 * that is not read, an unfilled judgement and a missing result. Without it, those three complete
 * with `finalizeJudgementNotice`.
 */
export function finalizeCompletionBlockReason(params: {
  taskId: string;
  kind: FinalizeTaskKind;
  resultPath: string;
  requireApproval?: boolean | undefined;
}): string | undefined {
  if (!isHumanFinalize(params.kind)) return undefined;
  const recorded = recordedJudgement(params.resultPath);
  if (recorded.state === "approved") return undefined;
  if (recorded.state === "sent-back") {
    return (
      `finalize result records the judgement as sent back: ${params.resultPath}` +
      `; fix=the reasons and next actions written in the notes of that result` +
      `; need=record the stop with \`specdojo exec block --task ${params.taskId}\`, fix the unmet items, ` +
      `then claim the task again and change the judgement to approved before completing` +
      `; when the fix does not fit this task, register it yourself with \`specdojo register add\` ` +
      `(no register item is created automatically)`
    );
  }
  if (!params.requireApproval) return undefined;
  const required = "this project completes a finalize task only when the judgement is approved";
  // i18n-exempt: 直し方に、確定用の result へ人が書く承認の語を両方の言語で示す。
  const approvedWords = "`承認` or `approve`";
  if (recorded.state === "missing-result") {
    return (
      `finalize result is missing, and ${required} (finalize.require_approval): ${params.resultPath}` +
      `; fix=create the finalize result by releasing the task with ` +
      `\`specdojo exec release --task ${params.taskId}\` and claiming it again, then confirm the ` +
      `subject and write only ${approvedWords} after \`- judgement:\`` +
      `; need=run \`specdojo exec complete --task ${params.taskId}\` again after that`
    );
  }
  const found =
    recorded.state === "unreadable"
      ? `finalize result has the judgement "${recorded.value}", which is not read as approved`
      : "finalize result has no judgement";
  return (
    `${found}, and ${required} (finalize.require_approval): ${params.resultPath}` +
    `; fix=write only ${approvedWords} after \`- judgement:\` of that result, and put the reasons ` +
    `in the notes` +
    `; need=run \`specdojo exec complete --task ${params.taskId}\` again after that; when you send ` +
    `the subject back, write the send back and record the stop with ` +
    `\`specdojo exec block --task ${params.taskId}\``
  );
}

/**
 * Notice for a human finalize task that completes without a judgement that was read: the
 * judgement is not one of the scaffold words, it is not filled in, or the result is missing.
 * The completion goes on as before; the person learns that nothing was checked.
 */
export function finalizeJudgementNotice(params: {
  kind: FinalizeTaskKind;
  resultPath: string;
  locale?: OutputLocale;
}): string | undefined {
  if (!isHumanFinalize(params.kind)) return undefined;
  const recorded = recordedJudgement(params.resultPath);
  const t = execTranslator(params.locale);
  const path = params.resultPath;
  if (recorded.state === "unreadable") {
    return t("finalize.unreadableJudgement", { value: recorded.value, path });
  }
  if (recorded.state === "unfilled") return t("finalize.unfilledJudgement", { path });
  if (recorded.state === "missing-result") return t("finalize.missingResult", { path });
  return undefined;
}

type ScheduledFinalizeParams = {
  schedulePath: string;
  executionPath: string;
  schedule: ScheduleIndex;
  taskId: string;
};

function scheduledFinalize(
  params: ScheduledFinalizeParams,
): { taskId: string; kind: FinalizeTaskKind; resultPath: string } | undefined {
  const node = params.schedule.nodes.get(params.taskId);
  if (!node || node.kind !== "task") return undefined;
  return {
    taskId: params.taskId,
    kind: scheduleTaskKinds(params.schedulePath)(node),
    resultPath: recordPathForRead(params.executionPath, "result", params.taskId),
  };
}

/** `finalizeCompletionBlockReason` for a scheduled task, resolving its kind and result path. */
export function scheduledFinalizeCompletionBlockReason(
  params: ScheduledFinalizeParams & { requireApproval?: boolean | undefined },
): string | undefined {
  const target = scheduledFinalize(params);
  return (
    target && finalizeCompletionBlockReason({ ...target, requireApproval: params.requireApproval })
  );
}

/** `finalizeJudgementNotice` for a scheduled task, resolving its kind and result path. */
export function scheduledFinalizeJudgementNotice(
  params: ScheduledFinalizeParams & { locale: OutputLocale },
): string | undefined {
  const target = scheduledFinalize(params);
  return target && finalizeJudgementNotice({ ...target, locale: params.locale });
}
