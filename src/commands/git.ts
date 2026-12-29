import { type Command, Option } from "commander";
import { runGitCommand, type GitCommandOptions } from "../git/git.js";
import { runGitIntegrate, type GitIntegrateOptions } from "../git/integrate.js";

export function registerGitCommand(program: Command): void {
  const git = program
    .command("git")
    .description("Run Git writes under the runner lifecycle lock; pass Git arguments after --")
    .option("--project <id>", "Project whose lifecycle lock is used")
    .addOption(new Option("--all-projects", "Warn for every local project").conflicts("project"))
    .option("--warn-unlocked", "Pre-commit check: warn about unlocked commits during exec run")
    .argument("[gitArgs...]", "Git arguments after --")
    .action(async (args: string[], options: GitCommandOptions) => {
      await runGitCommand(args, options);
    });
  git
    .command("integrate")
    .description(
      "Merge a local branch into the checked-out integration branch with --no-ff and a fixed subject; undo a failed merge; never push",
    )
    .argument("<branch>", "Local branch to integrate")
    // `git` declares --project too and Commander gives the value to it: read both levels below.
    .option("--project <id>", "Project whose repositories and lifecycle lock are used")
    .option("--repo <name>", "Product repository declared in the project's repos")
    .addOption(
      new Option("--body <text>", "Body of the merge commit, below the fixed subject").conflicts(
        "bodyFile",
      ),
    )
    .option("--body-file <path>", "Read the body of the merge commit from a file")
    .option(
      "--build",
      "Run npm run build after the merge (needs --repo with repos[].setup.build enabled)",
    )
    .action(async (branch: string, _options: unknown, command: Command) => {
      const { allProjects, warnUnlocked, ...options } = command.optsWithGlobals<
        GitIntegrateOptions & GitCommandOptions
      >();
      try {
        if (allProjects || warnUnlocked) {
          throw new Error("git integrate does not accept --all-projects or --warn-unlocked");
        }
        process.exitCode = await runGitIntegrate(branch, options);
      } catch (error) {
        process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
        process.exitCode = 1;
      }
    });
}
