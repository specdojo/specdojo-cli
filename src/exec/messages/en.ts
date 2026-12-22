// exec の英語の文の表。訳語は用語集の englishName と docs/en の文書にそろえる。
import type { TranslatedMessages } from "../../shared/messages.js";
import type { ja } from "./ja.js";

export const en = {
  "gantt.projectTitle": "Project Gantt chart",
  "gantt.milestonesTitle": "Milestone overview",
  "gantt.trackTitle": "Track Gantt chart ({track})",
  "gantt.defaultHeading": "Gantt chart",
  "gantt.caption": {
    one: "One row per task. A day is {count} hour long; holidays and weekends stay blank and work resumes on the next working day. Periods without tasks are compressed as ⋯.",
    other:
      "One row per task. A day is {count} hours long; holidays and weekends stay blank and work resumes on the next working day. Periods without tasks are compressed as ⋯.",
  },
  "gantt.milestones": "Milestones",
  "gantt.gapDays": "⋯{days}d",
  "gantt.column.code": "Code",
  "gantt.column.deliverable": "Deliverable",
  "gantt.column.phaseSet": "Phase set",
  "gantt.column.phase": "Phase",

  "progress.heading": "Progress summary",
  "progress.judgement": "Judgement: {judgement}",
  "progress.overview": "Overview: {overview}",
  "progress.cause": "Main cause: {cause}",
  "progress.actionsHeading": "Suggested next actions",

  "progress.unknown": "Needs checking",
  "progress.unknown.overview":
    "The start date or other information needed to compare progress is missing.",
  "progress.unknown.cause":
    "The difference from the plan cannot be judged because no start date is set.",
  "progress.unknown.action":
    "Set the project start date and settle the conditions for judging progress.",

  "progress.overdue": "Overdue",
  "progress.overdue.overview":
    "As of {today}, the planned completion date {plannedEnd} has passed and actual progress is {actual}%.",
  "progress.overdue.cause": {
    one: "{count} task is still not completed after the planned completion date.",
    other: "{count} tasks are still not completed after the planned completion date.",
  },
  "progress.overdue.action":
    "Finish the incomplete tasks first and make the remaining work visible right away.",
  "progress.overdue.next": "Check whether the next candidate {taskId} can be handled first.",
  "progress.overdue.noNext":
    "Check completed dependencies and completion records right away, then work through the remaining tasks.",

  "progress.early": "Ahead of schedule",
  "progress.early.overview":
    "As of {today}, the planned start date {plannedStart} has not arrived, but work has already started.",
  "progress.early.cause": {
    one: "Nothing is late before the start date, and {count} doing task is moving the preparation forward.",
    other:
      "Nothing is late before the start date, and {count} doing tasks are moving the preparation forward.",
  },
  "progress.early.action":
    "Finish the tasks in progress and clear the head of the critical path by the start date.",
  "progress.early.next":
    "Check the prerequisites of the next candidate {taskId} by the start date.",
  "progress.early.noNext": "Decide the next candidate and its assignee by the start date.",

  "progress.notStarted": "Not started",
  "progress.notStarted.overview":
    "As of {today}, the planned start date {plannedStart} has not arrived.",
  "progress.notStarted.cause":
    "Having no started task is not a delay, because it is not yet time to start.",
  "progress.notStarted.action":
    "Confirm the assignees and the execution order so that work can start on the start date.",
  "progress.notStarted.next":
    "Prepare the inputs and review viewpoints needed for the first candidate {taskId}.",
  "progress.notStarted.noNext": "Decide the first candidate to start with.",

  "progress.behind": "Slightly behind",
  "progress.behind.overview":
    "As of {today}, actual progress is about {actual}%, below the planned progress of {expected}%.",
  "progress.behind.blockedCause": {
    one: "{count} blocked task is holding progress back.",
    other: "{count} blocked tasks are holding progress back.",
  },
  "progress.behind.paceCause": "Too few tasks are done or in progress for the planned pace.",
  "progress.behind.blockedAction": "Decide right away who unblocks the blocked tasks and by when.",
  "progress.behind.paceAction": "Finish the tasks in progress on the critical path first.",
  "progress.behind.next": "Check whether the next candidate {taskId} can be started early.",
  "progress.behind.noNext":
    "Check dependencies and completion records to see whether Ready tasks are running short.",

  "progress.onTrack": "On track",
  "progress.onTrack.overview":
    "As of {today}, actual progress is about {actual}%, with no major delay against the planned progress of {expected}%.",
  "progress.onTrack.criticalCause": {
    one: "{count} task on the critical path is in progress, so the main line of work continues.",
    other:
      "{count} tasks on the critical path are in progress, so the main line of work continues.",
  },
  "progress.onTrack.readyCause": {
    one: "Nothing is blocked and {count} Ready task is available.",
    other: "Nothing is blocked and {count} Ready tasks are available.",
  },
  "progress.onTrack.action":
    "Record the completion of tasks in progress without delay and keep the state up to date.",
  "progress.onTrack.next":
    "Keep checking completed dependencies so that the next candidate {taskId} does not wait.",
  "progress.onTrack.noNext":
    "Keep checking the completion criteria of later dependencies so that Ready tasks do not run out.",
} as const satisfies TranslatedMessages<typeof ja>;
