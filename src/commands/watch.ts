import { type Command } from "commander";
import { runWatchCommand, VALID_SCOPES, type WatchCommandOptions } from "../watch/watch.js";

export function registerWatchCommand(program: Command): void {
  program
    .command("watch")
    .description("Watch project files and run builds automatically on change")
    .option("--project <id>", "Project ID (specdojo.config.json)")
    .option("--scope <scope>", `Watch scope: ${VALID_SCOPES.join(" | ")}`, "all")
    .option("--debounce <ms>", "Milliseconds to wait before triggering a build", "300")
    .action((opts: WatchCommandOptions) => {
      runWatchCommand(opts);
    });
}
