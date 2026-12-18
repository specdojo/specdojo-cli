import type { Command } from "commander";
import { runUpdateCommand, type UpdateCommandOptions } from "../update/command.js";

export function registerUpdateCommand(program: Command): void {
  program
    .command("update")
    .description(
      "Update specdojo: compare versions, show the CHANGELOG, update with the package manager, and review distributed files",
    )
    .option("--to <spec>", "Version, range, tag, or tarball path to update to (default: latest)")
    .option("--dry-run", "Show what would be done without changing any file", false)
    .option("--no-interactive", "List distributed files to update without asking or rewriting")
    .option(
      "--files-only",
      "Keep the installed version and only check the distributed files against it (no npm query)",
      false,
    )
    .option(
      "--apply-unmodified",
      "Update the distributed files left unchanged since they were distributed without asking",
      false,
    )
    .action(async (opts: UpdateCommandOptions) => {
      await runUpdateCommand(opts);
    });
}
