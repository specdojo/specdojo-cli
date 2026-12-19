import type { Command } from "commander";
import { runUpdateCommand } from "../update/command.js";

export function registerUpdateCommand(program: Command): void {
  program
    .command("update")
    .description("Run @specdojo/update (use --files-only to review distributed files locally)")
    .helpOption(false)
    .allowUnknownOption()
    .argument("[args...]", "Arguments passed unchanged to @specdojo/update")
    .action(async (args: string[]) => {
      await runUpdateCommand(args);
    });
}
