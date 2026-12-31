import type { Command } from "commander";
import { runCoordinatorScaffold } from "../coordinator/scaffold.js";
import {
  addParentValidationsToConfig,
  addProviderToConfig,
} from "../init/exec-settings-command.js";
import { runInit } from "../init/init.js";
import { registerConfigCommands as registerSharedConfigCommands } from "../shared/specdojo-config-commands.js";

/**
 * Connect project initialization, the coordinator scaffold, and the exec settings in the command
 * layer, keeping shared free of feature imports.
 */
export function registerConfigCommands(program: Command): void {
  registerSharedConfigCommands(
    program,
    async (options) => {
      await runInit({ ...options, yes: true, provider: "none" }, { completeBootstrap: true });
    },
    (options) => runCoordinatorScaffold(options),
    { addProvider: addProviderToConfig, addParentValidations: addParentValidationsToConfig },
  );
}
