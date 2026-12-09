import type { Command } from "commander";
import { runGuardedPush, type GuardedPushOptions } from "../git/guarded-push.js";

export function registerGuardedPushCommand(program: Command): void {
  program
    .command("guarded-push")
    .allowExcessArguments(false)
    .description("Push one develop/feature/hotfix branch without rewriting remote history")
    .requiredOption("--project <id>", "Project whose branch scope and lifecycle lock are used")
    .option(
      "--repo <name>",
      "Push a product repository declared in the project's repos (also allows feature/<topic> and hotfix/<topic>)",
    )
    .option("--branch <branch>", "Local and remote branch (defaults to current branch)")
    .option("--remote <name>", "Configured remote with exactly one push URL", "origin")
    .option("--expect <sha>", "Refuse to push unless the local tip equals this full commit SHA")
    .option("--dry-run", "Check and display the range without pushing")
    .action(async (options: GuardedPushOptions) => {
      try {
        process.exitCode = await runGuardedPush(options);
      } catch (error) {
        process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
        process.exitCode = 1;
      }
    });
}
