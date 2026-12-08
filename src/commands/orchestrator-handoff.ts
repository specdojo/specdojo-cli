import type { Command } from "commander";
import {
  runOrchestratorHandoff,
  type OrchestratorHandoffOptions,
} from "../orchestrator/handoff.js";

function collectRepeatable(value: string, previous: string[] = []): string[] {
  return [...previous, value];
}

export function registerOrchestratorHandoffCommand(orchestrator: Command): void {
  orchestrator
    .command("handoff")
    .description(
      "Open a handoff item whose in-progress and pending sections are built from the register and exec state",
    )
    .option("--project <projectId>", "Project id in specdojo.config.json")
    .option("--id <id>", "Handoff ID (for example, the ID shown by a previous --dry-run)")
    .option("--title <title>", "Handoff title (defaults to the current UTC time)")
    .option("--topic <topic>", "Topic slug for the ticket filename")
    .option("--owner <owner>", "Owner or role")
    .option("--priority <priority>", "Priority: high | medium | low")
    .option("--by <actor>", "Actor recorded in the register event")
    .option("--reason <text>", "Reason recorded in the register event")
    .option("--dry-run", "Print the generated handoff without writing", false)
    .option("--commit", "Commit the new handoff through register add --commit", false)
    .option("-m, --message <message>", "Override the register commit message", collectRepeatable)
    .action((opts: OrchestratorHandoffOptions) => {
      try {
        const exitCode = runOrchestratorHandoff(opts);
        if (exitCode !== 0) process.exitCode = exitCode;
      } catch (error) {
        process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
        process.exitCode = 1;
      }
    });
}
