import type { Command } from "commander";
import { PROJECT_SIZES } from "../catalog/scaffold.js";
import { PROVIDERS, runInit, type InitOptions } from "../init/init.js";
import { KATA_LOCALES } from "../shared/kata-locale.js";
import { OUTPUT_LOCALES } from "../shared/output-locale.js";

export function registerInitCommand(program: Command): void {
  program
    .command("init")
    .description(
      "Choose the language, orchestrator providers, and your nickname; use --yes or --project for full setup",
    )
    .option("--yes", "Use defaults without prompting", false)
    .option("--project <id>", "Project ID (default: the current project, or prj-0001)")
    .option("--name <name>", "Project display name")
    .option(
      "--kata-locale <locale>",
      `Language of the kata and of the text the CLI writes (${KATA_LOCALES.join("|")}; asked first when prompting; default: ja)`,
    )
    .option(
      "--output-locale <locale>",
      `Language of the text the CLI writes, when it differs from the kata (${OUTPUT_LOCALES.join("|")}; default: same as --kata-locale)`,
    )
    .option("--no-register", "Do not create the project register")
    .option("--nickname <nickname>", "Human member nickname")
    .option("--display-name <name>", "Human member display name")
    .option("--provider <names>", `Comma-separated providers (${PROVIDERS.join("|")})`)
    .option(
      "--exec",
      "Add executor and reporter agents to a repository that already has a config (a new one gets them without this)",
      false,
    )
    .option("--catalog <size>", `Create a deliverables catalog (${PROJECT_SIZES.join("|")})`)
    .option("--devcontainer", "Create a Dev Container for the selected providers", false)
    .option("--lefthook", "Create pre-commit and pre-push hooks for SpecDojo repositories", false)
    .option(
      "--protect-main",
      "With lefthook, also reject pushes to refs/heads/main in the pre-push hook",
      false,
    )
    .option(
      "--github-actions",
      "Create a GitHub Actions workflow for the credential scan and run record layout check",
      false,
    )
    .option("--slidev", "Deprecated; set up Slidev and formatting for kata (see the Kata Guide)")
    .option("--no-slidev", "Skip the Slidev setup (default)")
    .option(
      "--devcontainer-preset <name>",
      "Apply a Dev Container preset when creating it (minimal|recommended|full; none and - are deprecated aliases of minimal)",
    )
    .option(
      "--devcontainer-port <port>",
      "Fixed host port of the docs site in the Dev Container (default: chosen when the container is created)",
    )
    .option("--tmux", "Keep agent sessions with tmux (default with the recommended or full preset)")
    .option("--no-tmux", "Do not set up tmux, including with the recommended or full preset")
    .option(
      "--workspace-name <name>",
      "Override the Dev Container workspace parent name used under /workspaces",
    )
    .option("--dry-run", "Show planned files and changes without writing", false)
    .action(async (options: InitOptions) => {
      try {
        await runInit(options);
      } catch (error) {
        process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
        process.exitCode = 1;
      }
    });
}
