// `specdojo register show`（PJR-453M）。1 つの登録項目の最新の個票と、対応する commit をまとめて示す
// 読み取り専用のコマンド。終了コード: 0 はすべて読めた、2 は読めないリポジトリがあった、1 は無い ID・
// 引数・設定の誤り。
import type { Command } from "commander";
import { ownRepositoryCheck } from "../shared/commit-refs.js";
import {
  getProjectRepos,
  loadConfig,
  requireRepoRoot,
  specdojoRootDir,
} from "../shared/specdojo-config.js";
import { collectTarget } from "./command-options.js";
import type { RegisterCommandDependencies, RegisterPaths } from "./command-types.js";
import { resolveProjectIntegrationBranch } from "./cross-project.js";
import { bookkeepingPaths } from "./log-command.js";
import { PROJECT_REPO_NAME } from "./log.js";
import {
  buildRegisterShowResult,
  formatRegisterShow,
  readRegisterShowRepository,
  readRegisterShowTicket,
  registerShowRefIds,
  selectTicketSections,
  type RegisterShowRepository,
  type RegisterShowRepoSource,
} from "./show.js";

export type RegisterShowOptions = {
  project?: string;
  id: string;
  section?: string[];
  diff?: boolean;
  json?: boolean;
};

export function runRegisterShow(opts: RegisterShowOptions, paths: RegisterPaths): number {
  const rootDir = specdojoRootDir();
  const { config, configPath } = loadConfig(rootDir);
  const project = config?.projects[paths.projectId];
  if (!config || !project) {
    throw new Error(`register show requires project ${paths.projectId} in ${configPath}`);
  }
  const warn = (message: string): void => {
    process.stderr.write(`WARN: ${message}\n`);
  };
  const query = {
    id: opts.id.trim().toUpperCase(),
    rootDir,
    projectId: paths.projectId,
    project,
    registerDir: paths.projectRegisterPath,
  };
  const ticket = readRegisterShowTicket(query, warn);
  const sections = selectTicketSections(ticket.content, opts.section);

  const refIds = registerShowRefIds(ticket);
  const isOwnRepository = ownRepositoryCheck(rootDir);
  const readRepository = (
    repo: string,
    source: () => Omit<RegisterShowRepoSource, "repo">,
  ): RegisterShowRepository => {
    try {
      const resolved = { repo, ...source() };
      return readRegisterShowRepository(
        resolved,
        paths.projectId,
        refIds,
        opts.diff === true,
        isOwnRepository,
      );
    } catch (error) {
      return {
        repo,
        status: "unreadable",
        reason: error instanceof Error ? error.message : String(error),
        integration_branch: null,
        commits: [],
        excluded: { bookkeeping: 0, merges: 0 },
      };
    }
  };
  const repositories = [
    ...getProjectRepos(project).map((repo) =>
      readRepository(repo.name, () => ({
        repoRoot: requireRepoRoot(rootDir, repo),
        integrationBranch: repo.integration_branch?.trim(),
        bookkeepingPaths: [],
      })),
    ),
    readRepository(PROJECT_REPO_NAME, () => ({
      repoRoot: rootDir,
      integrationBranch: resolveProjectIntegrationBranch(paths.projectId, project),
      bookkeepingPaths: bookkeepingPaths(config),
    })),
  ];

  const result = buildRegisterShowResult(paths.projectId, ticket, sections, repositories);
  process.stdout.write(
    opts.json
      ? `${JSON.stringify(result, null, 2)}\n`
      : formatRegisterShow(result, paths.registerDateTimeZone),
  );
  const failed = repositories.filter((repo) => repo.status === "unreadable");
  for (const repo of failed) warn(`repository ${repo.repo} is unreadable: ${repo.reason}`);
  return failed.length > 0 ? 2 : 0;
}

export function registerShowCommand(reg: Command, dependencies: RegisterCommandDependencies): void {
  const { addProjectOption, printCommandError, resolveRegisterPaths } = dependencies;
  const command = reg
    .command("show")
    .description(
      "Show one register item: its latest ticket and the commits that refer to it, merged or not (read-only)",
    )
    .requiredOption("--id <PJR-ID>", "Item ID (PJR-XXXX)");
  addProjectOption(command);
  command
    .option(
      "--section <name>",
      "Show only this ticket section, without its number (repeatable; default: every section)",
      collectTarget,
    )
    .option("--diff", "Also show the full diff of each commit", false)
    .option("--json", "Print the result as JSON", false)
    .action((opts: RegisterShowOptions) => {
      try {
        const code = runRegisterShow(opts, resolveRegisterPaths(opts));
        if (code !== 0) process.exitCode = code;
      } catch (error) {
        printCommandError(error);
      }
    });
}
