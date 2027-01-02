import type { Command } from "commander";
import { runDevcontainerScaffold } from "./scaffold.js";
import { runDevcontainerHostScript } from "./host-script.js";
import { parseHostPort } from "./host-port.js";
import { specdojoPackageRootDir } from "../shared/package-paths.js";
import {
  getOutputLocale,
  readConfigUnvalidated,
  specdojoRootDir,
} from "../shared/specdojo-config.js";

export function registerDevcontainerCommands(program: Command): void {
  const dc = program.command("devcontainer").description("Dev Container helpers");

  dc.command("scaffold")
    .description("Scaffold .devcontainer/ configuration for the repository")
    .option("--preset <name>", "Apply a bundled preset (minimal|recommended|full)")
    .option(
      "--provider <names>",
      "Comma-separated list of agent providers to install (claude,codex,copilot,opencode,antigravity)",
      "",
    )
    .option(
      "--editor <names>",
      "Comma-separated list of editors to install and configure (emacs,vim)",
      "",
    )
    .option("--ollama", "Add Ollama connection settings", false)
    .option("--cron", "Add cron support", false)
    .option("--tmux", "Add tmux", false)
    .option("--workspace-name <name>", "Override the workspace parent name used under /workspaces")
    .option(
      "--host-port <port>",
      "Fixed host port of the docs site (default: the current one, or chosen when the container is created)",
    )
    .option("--force", "Overwrite existing .devcontainer/", false)
    .option("--dry-run", "Show planned files without writing", false)
    .action(async (opts) => {
      try {
        await runDevcontainerScaffold({
          packageRoot: specdojoPackageRootDir(),
          repoRoot: specdojoRootDir(),
          workspaceName: opts.workspaceName === undefined ? undefined : String(opts.workspaceName),
          preset: opts.preset === undefined ? undefined : String(opts.preset),
          providers: opts.provider
            ? String(opts.provider)
                .split(",")
                .map((s) => s.trim())
            : [],
          editors: opts.editor
            ? String(opts.editor)
                .split(",")
                .map((s) => s.trim())
            : [],
          ollama: !!opts.ollama,
          cron: !!opts.cron,
          tmux: !!opts.tmux,
          force: !!opts.force,
          dryRun: !!opts.dryRun,
          ...(opts.hostPort === undefined
            ? {}
            : { hostPort: parseHostPort(String(opts.hostPort), "--host-port") }),
          // 設定が無い・検証に通らないリポジトリでも作れるよう、検証せずに読む。
          locale: getOutputLocale(readConfigUnvalidated()),
        });
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        process.stderr.write(`${message}\n`);
        process.exitCode = 1;
      }
    });

  dc.command("host-script")
    .description("Write the devcontainer tmux host script into .specdojo/host/")
    .option("--dry-run", "Show planned files without writing", false)
    .action(async (opts) => {
      try {
        await runDevcontainerHostScript({
          packageRoot: specdojoPackageRootDir(),
          repoRoot: specdojoRootDir(),
          dryRun: !!opts.dryRun,
          locale: getOutputLocale(readConfigUnvalidated()),
        });
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        process.stderr.write(`${message}\n`);
        process.exitCode = 1;
      }
    });
}
