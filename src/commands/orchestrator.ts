import { type Command } from "commander";
import {
  runOrchestratorAttachCommand,
  type OrchestratorAttachCommandOptions,
} from "../orchestrator/attach.js";
import { runOrchestratorLaunchCommand } from "../orchestrator/launch.js";
import { registerNightOrchestratorCommand } from "./night-orchestrator.js";
import { registerOrchestratorHandoffCommand } from "./orchestrator-handoff.js";
import { registerNightlyIntegrationTestsCommand } from "./nightly-integration-tests.js";
import { registerWatchScanCommand } from "./watch-scan.js";
import { registerInboxTriageCommand } from "./orchestrator-inbox-triage.js";
import { registerOrchestratorBriefCommand } from "./orchestrator-brief.js";
import { registerOrchestratorMessageCommands } from "./orchestrator-message.js";

const GREETING_OPTION_HELP =
  "Do not pass the opening instruction that asks the agent for a short greeting and one next step";

export function registerOrchestratorCommands(program: Command): void {
  const orchestrator = program
    .command("orchestrator")
    .description("Launch an interactive orchestrator with declared repository access");

  registerNightOrchestratorCommand(orchestrator);
  registerOrchestratorHandoffCommand(orchestrator);
  registerNightlyIntegrationTestsCommand(orchestrator);
  registerWatchScanCommand(orchestrator);
  registerInboxTriageCommand(orchestrator);
  registerOrchestratorBriefCommand(orchestrator);
  registerOrchestratorMessageCommands(orchestrator);

  orchestrator
    .command("launch")
    .description("Launch a provider CLI and allow only repositories declared by the project")
    .requiredOption("--provider <name>", "Provider CLI (claude|codex|antigravity|copilot|opencode)")
    .option("--project <projectId>", "Project id in specdojo.config.json")
    .option(
      "--prompt-file <path>",
      "File whose content is the first instruction (codex|antigravity); on Windows the provider is told to read it",
    )
    .option("--no-greeting", GREETING_OPTION_HELP)
    .argument("[providerArgs...]", "Provider arguments; put them after --")
    .action(
      async (
        providerArgs: string[],
        opts: { provider: string; project?: string; promptFile?: string; greeting?: boolean },
      ) => {
        await runOrchestratorLaunchCommand(providerArgs, opts);
      },
    );

  // commander は `--notify <値>` と `--no-notify` を同じ値に入れ、後の指定で上書きするため、両方を
  // 渡したことを別に覚える。
  const notifyGiven = { mode: false, off: false };
  orchestrator
    .command("attach")
    .on("option:notify", () => {
      notifyGiven.mode = true;
    })
    .on("option:no-notify", () => {
      notifyGiven.off = true;
    })
    .description(
      "Launch a provider CLI like launch inside a PTY and inject a one-line notice when the register changes",
    )
    .requiredOption("--provider <name>", "Provider CLI (claude|codex|antigravity|copilot|opencode)")
    .option("--project <projectId>", "Project id in specdojo.config.json")
    .option("--interval <duration>", "How often to check the register (e.g. 30s)", "30s")
    .option("--coalesce <duration>", "How long to gather changes into one notice (e.g. 60s)", "60s")
    .option(
      "--notify <kind>",
      "What to notify: requests (new inbox items and items added by other people) or all " +
        "(default: all for a coordinator project, requests otherwise)",
    )
    .option(
      "--fetch-interval <duration>",
      "How often to fetch the register sync branch from the remote (0 disables it)",
      "5m",
    )
    .option(
      "--restart-on-update",
      "Restart the idle agent with --continue after a specdojo update (claude|opencode)",
    )
    .option("--no-greeting", GREETING_OPTION_HELP)
    .option("--no-notify", "Wrap the TUI in a PTY, inject nothing and fetch nothing")
    .option(
      "--no-resume-after-limit",
      "Do not inject the one-line resume message after a usage limit resets (claude only)",
    )
    .argument("[providerArgs...]", "Provider arguments; put them after --")
    .action(async (providerArgs: string[], opts: OrchestratorAttachCommandOptions) => {
      await runOrchestratorAttachCommand(providerArgs, {
        ...opts,
        notifyConflict: notifyGiven.mode && notifyGiven.off,
      });
    });
}
