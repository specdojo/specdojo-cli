import type { Command } from "commander";
import { PROVIDERS, runInit, type InitOptions } from "../init/init.js";
import { KATA_LOCALES } from "../shared/kata-locale.js";

export function registerInitCommand(program: Command): void {
  program
    .command("init")
    .description(
      "Interactively configure a project, orchestrator providers, and optional agent execution",
    )
    .option("--yes", "Use defaults without prompting", false)
    .option("--project <id>", "Project ID (default: prj-0001)")
    .option("--name <name>", "Project display name")
    .option("--kata-locale <locale>", `Kata language (${KATA_LOCALES.join("|")}; default: ja)`)
    .option("--no-register", "Do not create the project register")
    .option("--nickname <nickname>", "Human member nickname")
    .option("--display-name <name>", "Human member display name")
    .option("--provider <names>", `Comma-separated providers (${PROVIDERS.join("|")})`)
    .option("--exec", "Configure executor and reporter agents", false)
    .option("--catalog <size>", "Create a deliverables catalog (small|medium|large)")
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
    .option("--slidev", "Set up Slidev and formatting for kata (default with full preset)")
    .option("--no-slidev", "Skip Slidev setup, including with the full preset")
    .option(
      "--devcontainer-preset <name>",
      "Apply a Dev Container preset when creating it (minimal|recommended|full; none and - are deprecated aliases of minimal)",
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
