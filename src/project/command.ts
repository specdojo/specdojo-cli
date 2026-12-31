import type { Command } from "commander";
import { loadConfig, specdojoRootDir } from "../shared/specdojo-config.js";
import { runProjectAdd, type ProjectAddOptions } from "./add.js";
import { formatMoveCheckReport, moveCheckHasBlockers, runMoveCheck } from "./move-check.js";
import { runProjectPrepare, type ProjectPrepareOptions } from "./prepare.js";

type ProjectMoveOptions = {
  check?: boolean;
  json?: boolean;
};

function collect(value: string, previous: string[] = []): string[] {
  return [...previous, value];
}

/** Report a failure as text with exit code 1 instead of a stack trace. */
function reportingErrors<T>(action: (options: T) => void): (options: T) => void {
  return (options) => {
    try {
      action(options);
    } catch (error) {
      process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
      process.exitCode = 1;
    }
  };
}

/** `specdojo project add`: add a project to the existing config, without committing. */
export function registerProjectAddCommand(projectCommand: Command): void {
  projectCommand
    .command("add")
    .description(
      "Add a project to the existing .specdojo/specdojo.config.json (does not commit or push)",
    )
    .requiredOption("--project <id>", "ID of the new project (for example prj-0002)")
    .requiredOption("--name <name>", "Project name")
    .option(
      "--repo <name=path>",
      "Product repository that tasks may change; path is relative to the SpecDojo root (repeatable)",
      collect,
    )
    .option(
      "--repo-branch <name=branch>",
      "Existing local branch that --repo <name> integrates into (repeatable)",
      collect,
    )
    .option(
      "--sync [remote]",
      "Publish the register to this remote (default: origin); written as sync.enabled: true",
    )
    .option("--no-sync", "Keep the register local; written as sync.enabled: false")
    .option("--dry-run", "Show the planned changes without writing", false)
    .action(
      reportingErrors((options: ProjectAddOptions) => runProjectAdd(specdojoRootDir(), options)),
    );
}

/** `specdojo project prepare`: create what a configured project still needs before its first item. */
export function registerProjectPrepareCommand(projectCommand: Command): void {
  projectCommand
    .command("prepare")
    .description(
      "Create the missing integration branch, working tree, member roster and register of a project (does not commit or push)",
    )
    .requiredOption("--project <id>", "Project id in .specdojo/specdojo.config.json")
    .option("--no-worktree", "Do not create a working tree for the integration branch")
    .option(
      "--worktree-path <path>",
      "Place of the new working tree (default: <repo>-<project-id> beside the main working tree)",
    )
    .option(
      "--start-point <ref>",
      "Start of a new integration branch (default: main, or the current commit without main)",
    )
    .option(
      "--nickname <nickname>",
      "Human nickname for the member roster (defaults to local user.nickname)",
    )
    .option("--dry-run", "Show the planned branch, working tree and files without writing", false)
    .action(
      reportingErrors((options: ProjectPrepareOptions) =>
        runProjectPrepare(specdojoRootDir(), options),
      ),
    );
}

/**
 * `specdojo project move <project-id> --check` lists what must be cleaned up or carried over
 * before a project is moved to another repository. Only the read-only check exists; the move
 * itself is not automated yet, so `--check` is required.
 */
export function registerProjectMoveCommand(projectCommand: Command): void {
  projectCommand
    .command("move")
    .description(
      "Check, without changing anything, whether a project can move to another repository",
    )
    .argument("<project-id>", "Project id in .specdojo/specdojo.config.json")
    .option("--check", "Run the read-only check (required; the move itself is not automated)")
    .option("--json", "Print the report as JSON")
    .action((projectId: string, options: ProjectMoveOptions) => {
      if (!options.check) {
        process.stderr.write(
          "specdojo project move only supports --check; move the project by hand after the check passes\n",
        );
        process.exitCode = 1;
        return;
      }
      const rootDir = specdojoRootDir();
      const { config, configPath } = loadConfig(rootDir);
      if (!config) {
        process.stderr.write(`No config found: ${configPath}\n`);
        process.exitCode = 1;
        return;
      }
      const project = config.projects[projectId];
      if (!project) {
        process.stderr.write(`Unknown project: ${projectId} (check ${configPath})\n`);
        process.exitCode = 1;
        return;
      }
      const report = runMoveCheck({ rootDir, config, projectId, project });
      process.stdout.write(
        options.json ? `${JSON.stringify(report, null, 2)}\n` : formatMoveCheckReport(report),
      );
      if (moveCheckHasBlockers(report)) process.exitCode = 1;
    });
}
