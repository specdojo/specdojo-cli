import { type Command } from "commander";
import {
  collectCoordinatorItems,
  formatCoordinatorTable,
  isUnreadableRow,
  parseCollectStatuses,
} from "../coordinator/collect.js";
import {
  collectCoordinatorDashboard,
  formatCoordinatorDashboard,
} from "../coordinator/dashboard.js";
import {
  formatGrantResult,
  runCoordinatorGrant,
  type CoordinatorGrantOptions,
} from "../coordinator/grant.js";
import { getOutputLocale, loadConfig, specdojoRootDir } from "../shared/specdojo-config.js";
import { registerCoordinatorPlanCommands } from "./coordinator-plan.js";

export type CoordinatorCollectOptions = {
  project: string;
  status?: string;
  format?: string;
};

/** 終了コード: 0 は全 project を読めた、2 は読めない project があった、1 はコマンドの誤り。 */
export function runCoordinatorCollect(opts: CoordinatorCollectOptions): number {
  const format = opts.format ?? "table";
  if (format !== "table" && format !== "json") {
    throw new Error(`Invalid --format: ${format}. Use table or json`);
  }
  const statuses = parseCollectStatuses(opts.status);
  const rootDir = specdojoRootDir();
  const { config, configPath } = loadConfig(rootDir);
  if (!config) throw new Error(`coordinator collect requires ${configPath}`);
  const result = collectCoordinatorItems({
    rootDir,
    config,
    coordinatorProjectId: opts.project,
    statuses,
  });
  process.stdout.write(
    format === "json" ? `${JSON.stringify(result, null, 2)}\n` : formatCoordinatorTable(result),
  );
  const unreadable = result.rows.filter(isUnreadableRow);
  for (const row of unreadable) {
    process.stderr.write(`WARN: ${row.ref} (${row.repository}) is unreadable: ${row.reason}\n`);
  }
  return unreadable.length > 0 ? 2 : 0;
}

export type CoordinatorDashboardOptions = {
  project: string;
  today?: string;
  format?: string;
};

/** 終了コード: 0 は全 project を読めた、2 は読めない project があった、1 はコマンドの誤り。 */
export function runCoordinatorDashboard(opts: CoordinatorDashboardOptions): number {
  const format = opts.format ?? "table";
  if (format !== "table" && format !== "json") {
    throw new Error(`Invalid --format: ${format}. Use table or json`);
  }
  if (opts.today !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(opts.today)) {
    throw new Error(`Invalid --today: ${opts.today}. Use YYYY-MM-DD`);
  }
  const rootDir = specdojoRootDir();
  const { config, configPath } = loadConfig(rootDir);
  if (!config) throw new Error(`coordinator dashboard requires ${configPath}`);
  const dashboard = collectCoordinatorDashboard({
    rootDir,
    config,
    coordinatorProjectId: opts.project,
    today: opts.today,
  });
  process.stdout.write(
    format === "json"
      ? `${JSON.stringify(dashboard, null, 2)}\n`
      : formatCoordinatorDashboard(dashboard, getOutputLocale(config)),
  );
  const unreadable = dashboard.projects.filter((project) => project.status === "unreadable");
  for (const project of unreadable) {
    process.stderr.write(
      `WARN: ${project.label} (${project.repository}) is unreadable: ${project.reason}\n`,
    );
  }
  return unreadable.length > 0 ? 2 : 0;
}

export function registerCoordinatorCommands(program: Command): void {
  const coordinator = program
    .command("coordinator")
    .description("Read and plan across the projects a coordinator project manages");

  coordinator
    .command("collect")
    .description("List the items of every managed project, read from Git refs")
    .requiredOption(
      "--project <projectId>",
      "Coordinator project that declares coordinator.manages",
    )
    .option(
      "--status <statuses>",
      "Comma-separated item statuses to list (default: open,in-progress,waiting,review)",
    )
    .option("--format <format>", "Output format: table or json", "table")
    .action((opts: CoordinatorCollectOptions) => {
      try {
        process.exitCode = runCoordinatorCollect(opts);
      } catch (error) {
        process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
        process.exitCode = 1;
      }
    });

  coordinator
    .command("dashboard")
    .description("Show progress per managed project (counts, overdue, blocked, autopilot, inbox)")
    .requiredOption(
      "--project <projectId>",
      "Coordinator project that declares coordinator.manages",
    )
    .option("--today <date>", "Base date for overdue items, YYYY-MM-DD (default: today in UTC)")
    .option("--format <format>", "Output format: table (Markdown) or json", "table")
    .action((opts: CoordinatorDashboardOptions) => {
      try {
        process.exitCode = runCoordinatorDashboard(opts);
      } catch (error) {
        process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
        process.exitCode = 1;
      }
    });

  registerCoordinatorPlanCommands(coordinator);

  coordinator
    .command("grant")
    .description(
      "Set autopilot approved on each item of an approved plan, one register update per item",
    )
    .requiredOption("--project <projectId>", "Coordinator project")
    .requiredOption("--plan <id>", "Approved plan decision ID (PJR-XXXX)")
    .option("--dry-run", "Check every item and print the outcome without writing", false)
    .action(async (opts: CoordinatorGrantOptions) => {
      try {
        const result = await runCoordinatorGrant(opts);
        process.stdout.write(formatGrantResult(result));
        // 0 は拒否なし、2 は拒否した項目がある、1 は計画を使えない・コマンドの誤り。
        if (result.outcomes.some((entry) => entry.status === "refused")) process.exitCode = 2;
      } catch (error) {
        process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
        process.exitCode = 1;
      }
    });
}
