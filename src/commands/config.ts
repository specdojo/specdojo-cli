import type { Command } from "commander";
import { runInit } from "../init/init.js";
import { registerConfigCommands as registerSharedConfigCommands } from "../shared/specdojo-config-commands.js";

/** Connect project initialization in the command layer, keeping shared free of feature imports. */
export function registerConfigCommands(program: Command): void {
  registerSharedConfigCommands(program, async (options) => {
    await runInit({ ...options, yes: true, provider: "none" }, { completeBootstrap: true });
  });
}
