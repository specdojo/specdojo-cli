import {
  EXEC_EVENT_TRAILER,
  REGISTER_COMMIT_LINE_MAX,
  registerRefsLine,
  truncateCommitText,
} from "../register/commit-message.js";
import type { OutputLocale } from "../shared/output-locale.js";
import { buildScheduleIndex, type ScheduleNode } from "../shared/schedule-index.js";
import { execTranslator } from "./messages/index.js";
import type { ExecEventType } from "./types.js";

// PJR-FF88: schedule のイベントの commit の題名を、タスクの名前と起きたこと（`着手: <名前>`）で書く。
// 形・言語・切り詰めは登録簿の記帳の題名（register/commit-message.ts）にそろえる。

const EVENT_KEYS = {
  claim: "commit.claim",
  note: "commit.note",
  block: "commit.block",
  unblock: "commit.unblock",
  complete: "commit.complete",
  reopen: "commit.reopen",
  release: "commit.release",
  cancel: "commit.cancel",
  link: "commit.link",
  estimate: "commit.estimate",
} as const satisfies Record<ExecEventType, string>;

export type TaskLabelSource = Pick<
  ScheduleNode,
  "id" | "name" | "artifact_name" | "local_id" | "target_local_ids"
>;

/**
 * Name of a task for a commit subject. Task names such as "Review and grade" repeat across
 * deliverables, so the deliverable is added unless the name already says it. A task without a name
 * falls back to its deliverable, then to its ID.
 */
export function taskCommitLabel(task: TaskLabelSource, locale?: OutputLocale): string {
  const name = task.name?.replace(/\s+/g, " ").trim() ?? "";
  const target = (
    task.artifact_name?.trim() ||
    task.local_id?.trim() ||
    (task.target_local_ids ?? []).join(", ")
  )
    .replace(/\s+/g, " ")
    .trim();
  if (!name) return target || task.id;
  if (!target || name.includes(target)) return name;
  return execTranslator(locale)("commit.taskLabel", { name, target });
}

/** Labels tasks of a schedule; a schedule that cannot be read must not stop the record. */
export function scheduleTaskLabeler(
  schedulePath: string,
  locale?: OutputLocale,
): (taskId: string) => string {
  let nodes: Map<string, ScheduleNode> | undefined;
  return (taskId) => {
    if (!nodes) {
      try {
        nodes = buildScheduleIndex(schedulePath).nodes;
      } catch {
        nodes = new Map();
      }
    }
    return taskCommitLabel(nodes.get(taskId) ?? { id: taskId }, locale);
  };
}

/** `<prefix><text>` on one line, with the text cut at its end to fit the subject limit. */
export function taskCommitSubject(prefix: string, text: string): string {
  const flat = text.replace(/\s+/g, " ").trim();
  return `${prefix}${truncateCommitText(flat, Math.max(1, REGISTER_COMMIT_LINE_MAX - prefix.length))}`;
}

function eventText(event: ExecEventType, label: string, locale?: OutputLocale): string {
  return execTranslator(locale)(EVENT_KEYS[event], { task: label });
}

export type TaskEventRecord = { taskId: string; type: ExecEventType; label: string };

/**
 * Message of a commit that records exec events, in the order they happened. The subject says where
 * each task ended up; with several tasks the body lists every task, so a cut subject loses nothing.
 */
export function execEventsCommitMessage(params: {
  events: readonly TaskEventRecord[];
  projectId?: string;
  locale?: OutputLocale;
}): string {
  const { events, projectId, locale } = params;
  if (events.length === 0) throw new Error("no exec event to record");
  // 同じタスクのイベントが続くときは、最後に起きたことを題名にする。
  const latest = new Map<string, TaskEventRecord>();
  for (const event of events) latest.set(event.taskId, event);
  const tasks = [...latest.values()];
  const markers = [
    ...[...new Set(events.map(({ type }) => type))].map((type) => `${EXEC_EVENT_TRAILER}: ${type}`),
    ...tasks.map(({ taskId }) => registerRefsLine(projectId, taskId)),
  ];
  if (tasks.length === 1) {
    const { taskId, type, label } = tasks[0]!;
    const subject = taskCommitSubject(`docs(exec ${taskId}): `, eventText(type, label, locale));
    return `${subject}\n\n${markers.join("\n")}`;
  }
  const t = execTranslator(locale);
  const groups = [...new Set(tasks.map(({ type }) => type))].map((type) => {
    const labels = tasks.filter((task) => task.type === type).map(({ label }) => label);
    return eventText(type, labels.join(t("commit.taskSeparator")), locale);
  });
  const list = tasks.map(({ taskId, type, label }) => {
    const suffix = ` (${taskId})`;
    const room = REGISTER_COMMIT_LINE_MAX - suffix.length;
    return `${truncateCommitText(`- ${eventText(type, label, locale)}`, Math.max(1, room))}${suffix}`;
  });
  const subject = taskCommitSubject("docs(exec): ", groups.join(" / "));
  return `${subject}\n\n${list.join("\n")}\n\n${markers.join("\n")}`;
}
