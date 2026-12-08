import { type Command, Option } from "commander";
import { runGitCommand, type GitCommandOptions } from "../git/git.js";

export function registerGitCommand(program: Command): void {
  program
    .command("git")
    .description("Run Git writes under the runner lifecycle lock; pass Git arguments after --")
    .option("--project <id>", "Project whose lifecycle lock is used")
    .addOption(new Option("--all-projects", "Warn for every local project").conflicts("project"))
    .option("--warn-unlocked", "Pre-commit check: warn about unlocked commits during exec run")
    .argument("[gitArgs...]", "Git arguments after --")
    .action(async (args: string[], options: GitCommandOptions) => {
      await runGitCommand(args, options);
    });
}
