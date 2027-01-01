// `config` and `project` commands, and the .gitignore layout they write for a config.
import { type Command, Option } from "commander";
import { tmpdir } from "node:os";
import { isSamePlace } from "./comparable-path.js";
import { reportProvidersMissingFromContainer } from "./container-providers.js";
import {
  decidedTimeZone,
  detectHostTimeZone,
  formatTimeZoneReport,
  hasDevcontainer,
} from "./host-time-zone.js";
import { formatConfigShow } from "./local-config.js";
import { setLocalUserNickname } from "./local-user-config.js";
import { ensureMarkdownlintConfig } from "./markdownlint-config.js";
import { DEFAULT_SCAFFOLD_LOCALE, sharedTranslator } from "./messages/index.js";
import {
  GLOBAL_SCAFFOLD_UNSUPPORTED_MESSAGE,
  runProviderScaffold,
  specdojoPackageRootDir,
} from "./provider-scaffold.js";
import { runGithubActionsScaffold } from "./github-actions-scaffold.js";
import { runLefthookScaffold } from "./lefthook-scaffold.js";
import { runSlidevScaffold, SLIDEV_KATA_PATTERNS } from "./slidev-scaffold.js";
import {
  defaultWorktreeBase,
  getOutputLocale,
  loadConfig,
  readConfigUnvalidated,
  SPECDOJO_CONFIG_REFERENCE_URL,
  specdojoRootDir,
  writeConfig,
  type SpecDojoConfig,
  type SpecDojoProjectConfig,
} from "./specdojo-config.js";
import { ensureGitattributes, formatGitattributesReport } from "./specdojo-gitattributes.js";
import {
  ensureGitignore,
  formatGitignoreReport,
  gitignorePatternsForLayouts,
  type ProjectGitignoreLayout,
} from "./specdojo-gitignore.js";
import {
  getProjectCatalogPath,
  getProjectExecutionPath,
  getProjectJobsPath,
  getProjectRegisterPath,
  getProjectRoutinesPath,
  getProjectSchedulePath,
  getProjectTimelinePath,
} from "./specdojo-project-paths.js";
import { runViewpointsScaffold } from "./viewpoints-scaffold.js";
import { runWorkspaceScaffold } from "./workspace-scaffold.js";

// Resolve the repo-root-relative paths whose generated/ outputs must stay untracked.
// members/roles/viewpoints are single files, so they never hold a generated/ directory.
export function projectGitignoreLayout(project: SpecDojoProjectConfig): ProjectGitignoreLayout {
  const projectPaths = [
    getProjectCatalogPath(project),
    getProjectSchedulePath(project),
    getProjectExecutionPath(project),
    getProjectTimelinePath(project),
    getProjectRegisterPath(project),
    getProjectRoutinesPath(project),
    getProjectJobsPath(project),
  ].filter((path): path is string => path !== undefined);
  return {
    basePath: project.base_path,
    projectPaths,
    executionPath: getProjectExecutionPath(project),
  };
}

function writeGitignoreForConfig(config: SpecDojoConfig, dryRun: boolean): void {
  const locale = getOutputLocale(config);
  const layouts = Object.keys(config.projects)
    .sort()
    .map((id) => projectGitignoreLayout(config.projects[id]));
  const result = ensureGitignore(specdojoRootDir(), gitignorePatternsForLayouts(layouts), {
    dryRun,
    locale,
  });
  process.stdout.write(formatGitignoreReport(result, dryRun));
  const attributes = ensureGitattributes(specdojoRootDir(), { dryRun, locale });
  process.stdout.write(formatGitattributesReport(attributes, dryRun));
}

// `config set-user`（PJR-EW25）: 手元の設定に使う人のニックネームを書く。
function registerConfigSetUserCommand(cfg: Command): void {
  cfg
    .command("set-user")
    .description(
      "Record who uses this checkout (user.nickname) in the main working tree's .specdojo/specdojo.local.config.json",
    )
    .requiredOption(
      "--nickname <name>",
      "Nickname or alias of a human member in the member roster (members_path)",
    )
    .option("--dry-run", "Show the file to change without writing", false)
    .action((opts: { nickname: string; dryRun?: boolean }) => {
      try {
        const result = setLocalUserNickname(specdojoRootDir(), opts.nickname, {
          dryRun: !!opts.dryRun,
        });
        const verb = opts.dryRun ? "Would set (dry-run)" : "Set";
        process.stdout.write(
          `${verb}: user.nickname = ${result.nickname} in ${result.path}` +
            `${result.created ? " (new file)" : ""}\n`,
        );
      } catch (error) {
        process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
        process.exitCode = 1;
      }
    });
}

export type ConfigInitProjectOptions = {
  dryRun?: boolean;
  project?: string;
  name?: string;
  nickname?: string;
};

export type ConfigScaffoldCoordinatorOptions = {
  project?: string;
  provider?: string;
  manages?: string[];
  force?: boolean;
  dryRun?: boolean;
};

/** Changes to the agent roster and launch settings, wired from the init feature. */
export type ConfigExecSettingsHooks = {
  /** Adds the provider to existing settings. Returns false when the repository has none. */
  addProvider: (provider: string, options: { dryRun: boolean }) => boolean;
  addParentValidations: (options: { dryRun: boolean }) => void;
};

/** `--coordinator` と同時に使えないオプション（Commander の `opts()` のキーと、画面の名前）。 */
const NON_COORDINATOR_OPTIONS = [
  ["viewpoints", "--viewpoints"],
  ["workspace", "--workspace"],
  ["lefthook", "--lefthook"],
  ["protectMain", "--protect-main"],
  ["githubActions", "--github-actions"],
  ["slidev", "--slidev"],
  ["filesOnly", "--files-only"],
  ["parentValidations", "--parent-validations"],
] as const;

/** 失敗を stack trace でなく 1 行で示し、終了コードを 1 にする。 */
function reportingErrors<Args extends unknown[]>(
  action: (...args: Args) => void | Promise<void>,
): (...args: Args) => Promise<void> {
  return async (...args) => {
    try {
      await action(...args);
    } catch (error) {
      process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
      process.exitCode = 1;
    }
  };
}

export function registerConfigCommands(
  program: Command,
  initializeProject?: (options: ConfigInitProjectOptions) => Promise<void>,
  scaffoldCoordinator?: (options: ConfigScaffoldCoordinatorOptions) => Promise<void>,
  execSettings?: ConfigExecSettingsHooks,
): void {
  const cfg = program
    .command("config")
    .description("Config helpers (.specdojo/specdojo.config.json)");

  cfg
    .command("init")
    .description(
      "Create .specdojo/specdojo.config.json template (does not overwrite existing) " +
        "and initialize .gitignore, .gitattributes and markdownlint settings",
    )
    .option(
      "--dry-run",
      "Show the planned config, .gitignore, .gitattributes and markdownlint settings without writing",
      false,
    )
    .option("--project <id>", "Create the first project after orchestrator-only init")
    .option("--name <name>", "Project name")
    .option("--nickname <nickname>", "Human nickname (defaults to local user.nickname)")
    .action(
      reportingErrors(async (opts: ConfigInitProjectOptions) => {
        if (opts.project) {
          if (!initializeProject)
            throw new Error("Project initialization requires CLI command wiring");
          await initializeProject(opts);
          return;
        }
        const rootDir = specdojoRootDir();
        if (isSamePlace(rootDir, tmpdir())) {
          throw new Error(
            "Refusing to initialize specdojo configuration directly under temporary directory root.",
          );
        }
        const dryRun = !!opts.dryRun;
        const { configPath, config } = loadConfig(rootDir);
        ensureMarkdownlintConfig(rootDir, dryRun);
        if (config) {
          process.stdout.write(`Already exists: ${configPath}\n`);
          writeGitignoreForConfig(config, dryRun);
          return;
        }
        const worktreeBase = defaultWorktreeBase();
        const timeZoneDecision = detectHostTimeZone();
        const timeZone = decidedTimeZone(timeZoneDecision);
        const template: SpecDojoConfig = {
          version: 1,
          current_project: "prj-0001",
          projects: {
            "prj-0001": {
              base_path: "docs/ja/projects/prj-0001",
              project_register_path: "controls/project-register",
              project_context: ["prj-overview"],
              run: {
                worktree_base: worktreeBase,
                ...(timeZone ? { register_date_timezone: timeZone } : {}),
              },
            },
          },
        };
        if (dryRun) {
          process.stdout.write(`Would create (dry-run): ${configPath}\n`);
        } else {
          writeConfig(template);
          process.stdout.write(`Created: ${configPath}\n`);
        }
        writeGitignoreForConfig(template, dryRun);
        process.stdout.write(
          formatTimeZoneReport({
            decision: timeZoneDecision,
            project: "prj-0001",
            devcontainer: hasDevcontainer(rootDir) ? "kept" : undefined,
            locale: "en",
          }),
        );
        if (dryRun) return;
        process.stdout.write(
          "Next steps:\n" +
            "  1. Keep this repository beside the product repository as app1-specdojo/.\n" +
            `  2. Review the project ID and paths; worktrees default to ${worktreeBase}.\n` +
            "  3. Optional agent setup: npx specdojo config scaffold --provider <name>\n" +
            "  4. Create a register: npx specdojo register scaffold --project prj-0001\n" +
            `  5. Before using catalog or schedule, add the required paths: ${SPECDOJO_CONFIG_REFERENCE_URL}\n` +
            '  6. To let tasks change the product repository, declare it under "repos" ' +
            '(e.g. { "name": "app1", "path": "../app1" }) and write targets/paths as app1:<path>.\n',
        );
      }),
    );

  cfg
    .command("show")
    .description(
      "Show the effective repos and which values come from .specdojo/specdojo.local.config.json",
    )
    .option("--project <projectId>", "Show only one project")
    .action((opts: { project?: string }) => {
      try {
        process.stdout.write(formatConfigShow(loadConfig(), opts.project));
      } catch (error) {
        process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
        process.exitCode = 1;
      }
    });

  registerConfigSetUserCommand(cfg);

  cfg
    .command("scaffold")
    .description(
      "Scaffold provider settings, a coordinator project, review viewpoints, a VS Code multi-root workspace, Git hooks, a GitHub Actions workflow, or Slidev",
    )
    .option(
      "--provider <name>",
      "Provider template to copy (claude|codex|copilot|opencode|antigravity); with --coordinator, the provider that runs the coordinator (claude|codex)",
    )
    .option(
      "--files-only",
      "With --provider, copy only the files; do not select the provider for work or add launch scripts",
      false,
    )
    .option(
      "--parent-validations",
      "Add the checks that package.json has scripts for to pipeline.parent_validations in exec-defaults.yaml",
      false,
    )
    .option(
      "--coordinator",
      "Declare the coordinator project and place its skill, permission settings, playbook and launch script (requires --provider)",
      false,
    )
    .option(
      "--manages <id>",
      "With --coordinator, a project it manages: a project ID or an external_projects alias, added to coordinator.manages (repeatable)",
      (value: string, previous: string[] = []) => [...previous, value],
    )
    .option(
      "--viewpoints",
      "Generate the project's review viewpoints overlay at viewpoints_path (extends specdojo:pm-review-viewpoints)",
      false,
    )
    .option(
      "--workspace",
      "Generate VS Code multi-root workspace (<project-id>.code-workspace) from repos config",
      false,
    )
    .option("--lefthook", "Generate pre-commit and pre-push hooks for SpecDojo repositories", false)
    .option(
      "--protect-main",
      "With --lefthook, also reject pushes to refs/heads/main in the pre-push hook",
      false,
    )
    .option(
      "--github-actions",
      "Generate a GitHub Actions workflow for the credential scan and run record layout check",
      false,
    )
    .option(
      "--slidev",
      "Deprecated; set up Slidev and formatting for kata (see the Kata Guide)",
      false,
    )
    .option(
      "--project <id>",
      "Target project ID for --workspace and --viewpoints (defaults to SPECDOJO_PROJECT, the branch, then current_project); with --coordinator, the coordinator project",
    )
    .option("--force", "Overwrite existing files", false)
    .option("--dry-run", "Show planned files without writing", false)
    .addOption(
      new Option("--global", "Unsupported user-level settings option").default(false).hideHelp(),
    )
    .action(async (opts) => {
      try {
        if (opts.global) throw new Error(GLOBAL_SCAFFOLD_UNSUPPORTED_MESSAGE);
        if (opts.manages && !opts.coordinator) {
          throw new Error("--manages requires --coordinator");
        }
        if (opts.coordinator) {
          const conflicts = NON_COORDINATOR_OPTIONS.filter(([key]) => opts[key]);
          if (conflicts.length > 0) {
            throw new Error(
              `--coordinator cannot be combined with ${conflicts.map(([, flag]) => flag).join(", ")}`,
            );
          }
          if (!scaffoldCoordinator) {
            throw new Error("Coordinator scaffolding requires CLI command wiring");
          }
          await scaffoldCoordinator({
            project: opts.project,
            provider: opts.provider,
            manages: opts.manages,
            force: !!opts.force,
            dryRun: !!opts.dryRun,
          });
          return;
        }
        if (
          !opts.provider &&
          !opts.viewpoints &&
          !opts.workspace &&
          !opts.lefthook &&
          !opts.githubActions &&
          !opts.slidev &&
          !opts.parentValidations &&
          !opts.filesOnly
        ) {
          throw new Error(
            "Specify --provider <name>, --coordinator, --viewpoints, --workspace, --lefthook, --github-actions, --slidev, or --parent-validations to scaffold.",
          );
        }
        if (opts.filesOnly && !opts.provider) {
          throw new Error("--files-only requires --provider");
        }
        if (opts.protectMain && !opts.lefthook) {
          throw new Error("--protect-main requires --lefthook");
        }
        if (opts.provider) {
          const provider = String(opts.provider);
          const dryRun = !!opts.dryRun;
          await runProviderScaffold(provider, {
            packageRoot: specdojoPackageRootDir(),
            repoRoot: specdojoRootDir(),
            force: !!opts.force,
            dryRun,
            global: !!opts.global,
            npmScripts: !opts.filesOnly,
            showNextSteps: false,
          });
          if (!opts.filesOnly) {
            const selected = execSettings?.addProvider(provider, { dryRun }) ?? false;
            const key = selected ? "provider.nextStepsSelected" : "provider.nextSteps";
            const t = sharedTranslator(DEFAULT_SCAFFOLD_LOCALE);
            if (!dryRun) process.stdout.write(`${t(key, { provider })}\n`);
          }
          await reportProvidersMissingFromContainer(
            specdojoRootDir(),
            [String(opts.provider)],
            getOutputLocale(readConfigUnvalidated()),
          );
        }
        if (opts.parentValidations) {
          if (!execSettings) throw new Error("Parent validations require CLI command wiring");
          execSettings.addParentValidations({ dryRun: !!opts.dryRun });
        }
        if (opts.viewpoints) {
          runViewpointsScaffold({
            projectId: opts.project ? String(opts.project) : undefined,
            force: !!opts.force,
            dryRun: !!opts.dryRun,
          });
        }
        if (opts.workspace) {
          await runWorkspaceScaffold({
            repoRoot: specdojoRootDir(),
            projectId: opts.project ? String(opts.project) : undefined,
            force: !!opts.force,
            dryRun: !!opts.dryRun,
          });
        }
        if (opts.lefthook) {
          const { configPath, config } = loadConfig();
          if (!config) {
            throw new Error(`No config found: ${configPath}. Run specdojo config init first.`);
          }
          await runLefthookScaffold({
            packageRoot: specdojoPackageRootDir(),
            repoRoot: specdojoRootDir(),
            config,
            slidevKataPatterns: opts.slidev ? SLIDEV_KATA_PATTERNS : [],
            protectMain: !!opts.protectMain,
            force: !!opts.force,
            dryRun: !!opts.dryRun,
          });
        }
        if (opts.githubActions) {
          const { configPath, config } = loadConfig();
          if (!config) {
            throw new Error(`No config found: ${configPath}. Run specdojo config init first.`);
          }
          await runGithubActionsScaffold({
            packageRoot: specdojoPackageRootDir(),
            repoRoot: specdojoRootDir(),
            config,
            force: !!opts.force,
            dryRun: !!opts.dryRun,
          });
        }
        if (opts.slidev) {
          await runSlidevScaffold({ repoRoot: specdojoRootDir(), dryRun: !!opts.dryRun });
        }
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        process.stderr.write(`${message}\n`);
        process.exitCode = 1;
      }
    });
}

export function registerProjectCommands(program: Command): Command {
  const pj = program.command("project").description("Project registry commands");

  pj.command("list")
    .description("List projects from .specdojo/specdojo.config.json")
    .action(
      reportingErrors(() => {
        const { configPath, config } = loadConfig();
        if (!config) {
          process.stdout.write(`No config found: ${configPath}\n`);
          process.stdout.write(`Run: specdojo config init\n`);
          process.exitCode = 1;
          return;
        }

        const entries = Object.entries(config.projects).sort((a, b) => a[0].localeCompare(b[0]));
        if (entries.length === 0) {
          process.stdout.write(`No projects in ${configPath}\n`);
          return;
        }

        for (const [id, project] of entries) {
          const schedulePath = getProjectSchedulePath(project);
          const executionPath = getProjectExecutionPath(project);
          const suffix = executionPath ? `\t${executionPath}` : "";
          process.stdout.write(`${id}\t${schedulePath}${suffix}\n`);
        }
      }),
    );
  return pj;
}
