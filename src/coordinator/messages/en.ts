import type { TranslatedMessages } from "../../shared/messages.js";
import type { ja } from "./ja.js";

export const en = {
  "common.none": "none",

  "dashboard.heading": "Coordinator {coordinator} ({collectedAt}, overdue as of {today})",
  "dashboard.refs": "{count} ({refs})",
  "dashboard.column.overdue": "overdue",
  "dashboard.column.blocked": "blocked by dependency",
  "dashboard.column.inbox": "inbox",

  "plan.title": "Execution plan for {date}",
  "plan.description": {
    one: "Plan of the item to grant autopilot on {date} ({count} item)",
    other: "Plan of the items to grant autopilot on {date} ({count} items)",
  },
  "plan.section": "Decision",
  "plan.column.order": "Order",
  "plan.column.reason": "Reason",
  "plan.column.difficulty": "Difficulty",
  "plan.collectedAt": "`coordinator collect` ran at: {time}",
  "plan.readCommits": "Commits read for {project} ({repository}): {commits}",
  "plan.unreadable": "Could not read {project} ({repository}): {reason}",
} as const satisfies TranslatedMessages<typeof ja>;
