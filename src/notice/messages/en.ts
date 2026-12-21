import type { TranslatedMessages } from "../../shared/messages.js";
import type { ja } from "./ja.js";

export const en = {
  "common.listSeparator": ", ",

  "phase.before": "Before installing, current version",
  "phase.after": "After installing, new version",

  "operation.copy": "copy `{from}` to `{to}`",
  "operation.delete": "delete `{key}`",
  "operation.requireMissing": "stop if `{key}` exists",

  "step.run": "[{phase}] {description}Run `{command}`.",
  "step.editConfig":
    "[Config change] {description}(project settings in `.specdojo/specdojo.config.json`: {operations})",
  "step.manualBefore": "[Before installing, done by a person] {action}",
  "step.manualAfter": "[After installing, done by a person] {action}",

  "ticket.input":
    "Filed from the specdojo {version} migration notice `{marker}` (this marker keeps the same notice from being filed twice)",
  "ticket.completion": "Completion criteria",
  "ticket.workItems": "Work items",
  "ticket.workHeader": "| No  | Work | Owner | State | Notes |",
} as const satisfies TranslatedMessages<typeof ja>;
