import type { TranslatedMessages } from "../../shared/messages.js";
import type { ja } from "./ja.js";

export const en = {
  "common.none": "None",
  "common.listSeparator": ", ",

  "handoff.title": "Orchestrator handoff ({date} {time} UTC)",
  "handoff.section.inProgress": "In progress",
  "handoff.section.pending": "Awaiting decisions",
  "handoff.group.queues": "Queues (`exec queue`)",
  "handoff.group.runs": "Active runs (exec run locks)",
  "handoff.group.items": "{status} items",
  "handoff.group.questions": "Open questions",
  "handoff.queue": "`{id}` ({details})",
  "handoff.queue.current": "current: `{step}`",
  "handoff.queue.stoppedStep": "stopped at step {step}",
  "handoff.queue.reason": "reason: {reason}",
  "handoff.queue.olderStopped": {
    one: "{count} queue stopped before that (see `exec queue status`)",
    other: "{count} queues stopped before that (see `exec queue status`)",
  },
  "handoff.run": "`{actor}` ({details})",
  "handoff.run.joined": "`{actor}` (`--join` {slot}) ({details})",
  "handoff.run.since": "since {time}",

  "report.started": "Started",
  "report.completed": "Completed",
  "report.summary": "Summary",

  "night.title": "Night orchestrator morning report {date}",
  "night.stopReason": "Stop reason: {reason}",
  "night.approvals": "New items awaiting approval: {items}",
  "night.approval": "{created} (from {source})",
  "night.results": "Results",
  "night.column.item": "Item",
  "night.column.outcome": "Outcome",
  "night.column.transition": "Transition",
  "night.column.reason": "Reason",
  "night.empty": "No approved open todo/issue",
  "night.failureLimit": {
    one: "reached the limit of {count} consecutive failure",
    other: "reached the limit of {count} consecutive failures",
  },
  "night.approvalTitle": "{id} approval needed, found in the night run",
  "night.approvalDescription":
    "The night orchestrator found work outside the approved scope. Source item: {id}. Reason: {reason}",

  "integration.title": "Nightly full integration tests morning report {date}",
  "integration.result": "Result: {result} (exit code {exitCode})",
  "integration.command": "Command: `{command}`",
  "integration.repo": "Repository: `{repo}`",
  "integration.counts":
    "Counts: total {total}, passed {passed}, failed {failed}, skipped {skipped}",
  "integration.noCounts": "Counts: not available (no Vitest JSON report)",
  "integration.success": "All tests passed.",
  "integration.failure":
    "The run failed. In the morning, the orchestrator adds a register item and fixes it.",
  "integration.failedTests": "Failed tests",
  "integration.outputTail": "End of the output",
  "integration.column.file": "File",
  "integration.column.test": "Test",
  "integration.column.message": "Message",

  "triage.reserved.autopilot": "{key}: granting autopilot is reserved for people",
  "triage.reserved.transition":
    "{key}: state transitions and priority changes are reserved for people",
  "triage.reserved.change":
    "{key}: changing deliverables or src and running commands are not allowed",
} as const satisfies TranslatedMessages<typeof ja>;
