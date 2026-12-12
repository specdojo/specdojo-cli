import type { Command } from "commander";
import { runInboxTriage, type InboxTriageOptions } from "../orchestrator/inbox-triage.js";

export function registerInboxTriageCommand(orchestrator: Command): void {
  orchestrator
    .command("inbox-triage")
    .description(
      "Launch a read-only agent for inbox items (open items from another project) and record only allowed triage: question/handoff items and a priority proposal",
    )
    .option("--project <projectId>", "Project id in specdojo.config.json")
    .option("--by <nickname>", "Read-only agent (mode: review) that proposes the triage")
    .option("--max-items <n>", "Maximum inbox items triaged in one run (1-20)", "3")
    .option("--timeout-seconds <n>", "Time limit for one agent run (1-3600)", "600")
    .option(
      "--exec-defaults <path>",
      "Path to exec-defaults.yaml (default: .specdojo/exec-defaults.yaml)",
    )
    .option("--dry-run", "Print the inbox items this run would triage without launching", false)
    .action(async (opts: InboxTriageOptions) => {
      await runInboxTriage(opts);
    });
}
