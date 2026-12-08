import type { Command } from "commander";
import { runNightOrchestrator, type NightOrchestratorOptions } from "../orchestrator/night.js";

export function registerNightOrchestratorCommand(orchestrator: Command): void {
  orchestrator
    .command("night")
    .description("Run only human-approved register todo/issue items and write a morning report")
    .option("--project <projectId>", "Project id in specdojo.config.json")
    .option("--max-items <n>", "Maximum items in one night", "10")
    .option("--parallel <n>", "Maximum parallel item runs", "2")
    .option("--max-consecutive-failures <n>", "Stop after this many consecutive failures", "2")
    .option(
      "--on-rate-limit <action>",
      "Override the difficulty route's pinned-agent action: stop|wait|fallback",
    )
    .option(
      "--fallback-executor-by <nickname>",
      "Fallback executor for rate limits or configured connection errors",
    )
    .option("--scheduled-at <dateTime>", "Scheduled occurrence time used in the report")
    .option("--dry-run", "Print the approved queue without executing", false)
    .action(async (opts: NightOrchestratorOptions) => {
      await runNightOrchestrator(opts);
    });
}
