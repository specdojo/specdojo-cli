import { type Command } from "commander";
import { runOrchestratorLaunchCommand } from "../orchestrator/launch.js";
import { registerNightOrchestratorCommand } from "./night-orchestrator.js";
import { registerOrchestratorHandoffCommand } from "./orchestrator-handoff.js";
import { registerNightlyIntegrationTestsCommand } from "./nightly-integration-tests.js";
import { registerWatchScanCommand } from "./watch-scan.js";
import { registerInboxTriageCommand } from "./orchestrator-inbox-triage.js";

export function registerOrchestratorCommands(program: Command): void {
  const orchestrator = program
    .command("orchestrator")
    .description("Launch an interactive orchestrator with declared repository access");

  registerNightOrchestratorCommand(orchestrator);
  registerOrchestratorHandoffCommand(orchestrator);
  registerNightlyIntegrationTestsCommand(orchestrator);
  registerWatchScanCommand(orchestrator);
  registerInboxTriageCommand(orchestrator);

  orchestrator
    .command("launch")
    .description("Launch a provider CLI and allow only repositories declared by the project")
    .requiredOption("--provider <name>", "Provider CLI (claude|codex|antigravity|copilot|opencode)")
    .option("--project <projectId>", "Project id in specdojo.config.json")
    .argument("[providerArgs...]", "Provider arguments; put them after --")
    .action(async (providerArgs: string[], opts: { provider: string; project?: string }) => {
      await runOrchestratorLaunchCommand(providerArgs, opts);
    });
}
