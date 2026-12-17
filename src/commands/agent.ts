import { type Command } from "commander";
import {
  runAgentLaunch,
  runAgentRun,
  type AgentLaunchOptions,
  type AgentRunOptions,
} from "../agent/agent.js";

export function registerAgentCommands(program: Command): void {
  const agent = program
    .command("agent", { hidden: true })
    .description("Run a plan with a specific agent");

  agent
    .command("launch", { hidden: true })
    .description("Launch agy with role-specific session permissions and runner-declared roots")
    .requiredOption("--provider <name>", "Provider CLI (antigravity)")
    .requiredOption("--role <role>", "Pipeline role (edit|review|report)")
    .option(
      "--reference-dir <path>",
      "Declared repository the agent may read but not write (repeatable)",
      (value: string, previous: string[]) => [...previous, value],
      [] as string[],
    )
    .option("--project <projectId>", "Project whose repos bound --reference-dir")
    .argument("[providerArgs...]", "agy arguments after --")
    .action(async (providerArgs: string[], options: AgentLaunchOptions) => {
      await runAgentLaunch(providerArgs, options);
    });

  agent
    .command("run", { hidden: true })
    .description("Feed a plan to one agent and capture its stdout")
    .requiredOption("--plan <path>", "Plan file passed to the agent on stdin")
    .requiredOption("--by <nickname>", "Agent nickname defined in agent-members.yaml")
    .option("--out <path>", "Write the agent stdout to this file instead of the terminal")
    .option("--project <projectId>", "Project id in specdojo.config.json")
    .option("--exec-defaults <path>", "Override the exec-defaults.yaml path")
    .option("--dry-run", "Print the resolved command without executing", false)
    .action(async (options: AgentRunOptions) => {
      await runAgentRun(options);
    });
}
