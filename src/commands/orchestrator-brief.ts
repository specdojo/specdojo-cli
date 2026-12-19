import type { Command } from "commander";
import { runOrchestratorBrief, type OrchestratorBriefOptions } from "../orchestrator/brief.js";

export function registerOrchestratorBriefCommand(orchestrator: Command): void {
  orchestrator
    .command("brief")
    .description(
      "Show the project's stage, cautions and the recommended next step (read-only; for the orchestrator's startup)",
    )
    .option("--project <projectId>", "Project id in specdojo.config.json")
    .option("--format <format>", "Output format: text | json", "text")
    .action(async (opts: OrchestratorBriefOptions) => {
      try {
        process.stdout.write(await runOrchestratorBrief(opts));
      } catch (error) {
        process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
        process.exitCode = 1;
      }
    });
}
