// `specdojo register log`（PJR-TWKF）。記帳の commit を除き、項目ごとに 1 行で変更を示す読み取り専用の
// コマンド。終了コード: 0 はすべて読めた、2 は読めないプロダクトリポジトリがあった、1 は引数や設定の誤り。
import type { Command } from "commander";
import { gitOutput } from "../shared/git.js";
import {
  getProjectExecutionPath,
  getProjectRegisterPath,
  getProjectRepos,
  loadConfig,
  requireRepoRoot,
  specdojoRootDir,
  type SpecDojoConfig,
} from "../shared/specdojo-config.js";
import type { RegisterCommandDependencies } from "./command-types.js";
import { resolveProjectIntegrationBranch } from "./cross-project.js";
import { todayInTimeZone } from "./date.js";
import { assertHistoryDate } from "./history.js";
import { VALID_STATUSES } from "./item.js";
import {
  collectRegisterLog,
  formatRegisterLog,
  normalizeRepoPath,
  PROJECT_REPO_NAME,
  type RegisterLogRepository,
  type RegisterLogRepoSource,
} from "./log.js";
import { existingRegisterRefs, refExists } from "./ref-snapshot.js";

export const REGISTER_LOG_DEFAULT_DAYS = 30;
export const REGISTER_LOG_DEFAULT_LIMIT = 50;

export type RegisterLogOptions = {
  project?: string;
  since?: string;
  until?: string;
  status?: string[];
  limit?: string;
  json?: boolean;
};

function parseDate(value: string | undefined, option: string): string | undefined {
  const date = value?.trim();
  if (!date) return undefined;
  assertHistoryDate(date, option);
  const parsed = new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) {
    throw new Error(`Invalid ${option} date: "${value}". Not a calendar date`);
  }
  return date;
}

function parseStatuses(values: string[] | undefined): string[] | undefined {
  if (values === undefined) return undefined;
  const statuses = [
    ...new Set(
      values
        .flatMap((value) => value.split(","))
        .map((value) => value.trim())
        .filter(Boolean),
    ),
  ];
  const invalid = statuses.filter(
    (status) => !(VALID_STATUSES as readonly string[]).includes(status),
  );
  if (statuses.length === 0 || invalid.length > 0) {
    throw new Error(
      `Invalid --status: "${values.join(",")}". Must be among: ${VALID_STATUSES.join(", ")}`,
    );
  }
  return statuses;
}

function parseLimit(value: string | undefined): number {
  if (value === undefined) return REGISTER_LOG_DEFAULT_LIMIT;
  if (!/^[1-9]\d*$/.test(value.trim())) {
    throw new Error(`Invalid --limit: "${value}". Must be a positive integer`);
  }
  return Number(value);
}

function daysBefore(date: string, days: number): string {
  const shifted = new Date(`${date}T00:00:00Z`);
  shifted.setUTCDate(shifted.getUTCDate() - days);
  return shifted.toISOString().slice(0, 10);
}

/** ブランチが手元に無ければ今の HEAD を読む。 */
function branchOrHead(repoRoot: string, branch: string | undefined): string {
  const ref = branch ? `refs/heads/${branch}` : undefined;
  return ref && refExists(repoRoot, ref) ? ref : "HEAD";
}

/** 同じリポジトリにある全 project の登録簿と実行記録。 */
export function bookkeepingPaths(config: SpecDojoConfig): string[] {
  return Object.values(config.projects)
    .flatMap((project) => [getProjectRegisterPath(project), getProjectExecutionPath(project)])
    .flatMap((path) => (path ? [normalizeRepoPath(path)] : []));
}

export function runRegisterLog(
  opts: RegisterLogOptions,
  paths: { projectId: string; registerDateTimeZone: string },
): number {
  const statuses = parseStatuses(opts.status);
  const limit = parseLimit(opts.limit);
  const until = parseDate(opts.until, "--until");
  const timeZone = paths.registerDateTimeZone;
  const since =
    parseDate(opts.since, "--since") ??
    daysBefore(until ?? todayInTimeZone(timeZone), REGISTER_LOG_DEFAULT_DAYS);
  if (until !== undefined && until < since) {
    throw new Error(`--until ${until} is before --since ${since}`);
  }

  const rootDir = specdojoRootDir();
  const { config, configPath } = loadConfig(rootDir);
  const project = config?.projects[paths.projectId];
  if (!config || !project) {
    throw new Error(`register log requires project ${paths.projectId} in ${configPath}`);
  }
  const registerPath = getProjectRegisterPath(project);
  if (!registerPath) throw new Error(`project_register_path is not set for ${paths.projectId}`);
  const executionPath = getProjectExecutionPath(project);
  const registerRefs = existingRegisterRefs(rootDir, paths.projectId, project);

  const unreadable: RegisterLogRepository[] = [];
  const products: RegisterLogRepoSource[] = [];
  for (const repo of getProjectRepos(project)) {
    try {
      const repoRoot = requireRepoRoot(rootDir, repo);
      const ref = branchOrHead(repoRoot, repo.integration_branch?.trim());
      gitOutput(repoRoot, ["rev-parse", "--verify", `${ref}^{commit}`]);
      products.push({ repo: repo.name, repoRoot, ref });
    } catch (error) {
      unreadable.push({
        repo: repo.name,
        status: "unreadable",
        reason: error instanceof Error ? error.message : String(error),
      });
    }
  }

  const result = collectRegisterLog({
    projectId: paths.projectId,
    repoRoot: rootDir,
    registerRefs: "unreadable" in registerRefs ? ["HEAD"] : registerRefs.refs,
    registerPath: normalizeRepoPath(registerPath),
    bookkeepingPaths: bookkeepingPaths(config),
    executionPath: executionPath ? normalizeRepoPath(executionPath) : undefined,
    project: {
      repo: PROJECT_REPO_NAME,
      repoRoot: rootDir,
      ref: branchOrHead(rootDir, resolveProjectIntegrationBranch(paths.projectId, project)),
    },
    products,
    since,
    until,
    statuses,
    limit,
    timeZone,
  });
  result.repositories.push(...unreadable);

  process.stdout.write(
    opts.json ? `${JSON.stringify(result, null, 2)}\n` : formatRegisterLog(result, timeZone),
  );
  const failed = result.repositories.filter((repo) => repo.status === "unreadable");
  for (const repo of failed) {
    process.stderr.write(`WARN: repository ${repo.repo} is unreadable: ${repo.reason}\n`);
  }
  return failed.length > 0 ? 2 : 0;
}

export function registerLogCommand(reg: Command, dependencies: RegisterCommandDependencies): void {
  const { addProjectOption, printCommandError, resolveRegisterPaths } = dependencies;
  const command = reg
    .command("log")
    .description(
      "Show one line per changed register item with its product and project commits, without bookkeeping commits",
    );
  addProjectOption(command);
  command
    .option(
      "--since <date>",
      `Include changes on or after this date (YYYY-MM-DD; default: ${REGISTER_LOG_DEFAULT_DAYS} days before --until or today)`,
    )
    .option("--until <date>", "Include changes on or before this date (YYYY-MM-DD)")
    .option("--status <status...>", "Limit items to these current statuses (space/comma separated)")
    .option(
      "--limit <count>",
      `Maximum number of items, and of commits without an item (default: ${REGISTER_LOG_DEFAULT_LIMIT})`,
    )
    .option("--json", "Print the result as JSON", false)
    .action((opts: RegisterLogOptions) => {
      try {
        const code = runRegisterLog(opts, resolveRegisterPaths(opts));
        if (code !== 0) process.exitCode = code;
      } catch (error) {
        printCommandError(error);
      }
    });
}
