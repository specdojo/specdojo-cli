import { type Command, Option } from "commander";
import { runBuildCommand, VALID_SCOPES, type BuildCommandOptions } from "../build/build.js";

export function registerBuildCommand(program: Command): void {
  program
    .command("build")
    .description(
      "Run default build steps (exec → catalog → register → yaml-pages → dashboard → index); select one with --only",
    )
    .option("--project <id>", "Project ID (specdojo.config.json)")
    .addOption(
      new Option("--only <category>", "Build only this category")
        .choices(VALID_SCOPES.filter((scope) => scope !== "all"))
        .conflicts("scope"),
    )
    .addOption(
      new Option("--scope <scope>", "Deprecated alias for --only (all runs every default step)")
        .choices(VALID_SCOPES)
        .hideHelp(),
    )
    .option("--track <track>", "Track name (required for --only schedule)")
    .option("--force", "Overwrite existing track YAML (only with --only schedule)")
    .option("--root <path>", "Root directory to scan (only with --only index or yaml-pages)")
    .option("--output <path>", "Index output path (only with --only index)")
    .addOption(
      new Option(
        "--register-scope <scope>",
        "Views to generate (only with --only register)",
      ).choices(["register", "controls", "all"]),
    )
    .option(
      "--skip-fresh",
      "Rerun only the default steps whose inputs changed since their last --skip-fresh success",
    )
    .option("--dry-run", "Print commands without executing", false)
    .action((opts: BuildCommandOptions) => {
      runBuildCommand(opts);
    });
}
