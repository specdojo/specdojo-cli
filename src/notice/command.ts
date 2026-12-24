// `specdojo notice list` / `notice apply`（PJR-XDAY）。
//
// apply は当てはまるお知らせを `register add --batch` の 1 回の記帳にまとめて起票する。
// 記帳の検査・同期ブランチ・commit は register add にそのまま任せる。

import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { Command } from "commander";
import { registerRegisterCommands } from "../register/register.js";
import { specdojoPackageRootDir, specdojoPackageVersion } from "../shared/package-paths.js";
import {
  getOutputLocale,
  loadConfig,
  readConfigUnvalidated,
  specdojoRootDir,
  type SpecDojoConfig,
} from "../shared/specdojo-config.js";
import { dump } from "../shared/yaml.js";
import {
  beforeUpdateNotices,
  evaluateNotices,
  formatBeforeUpdateNotices,
  loadNotices,
  noticeBatchItem,
  noticeProjects,
  pendingNotices,
  type NoticeEvaluation,
  type NoticeState,
} from "./notice.js";

export type NoticeSource = { packageRoot: string; version: string };

export function defaultNoticeSource(): NoticeSource {
  return { packageRoot: specdojoPackageRootDir(), version: specdojoPackageVersion() };
}

/**
 * 利用リポジトリの設定を読む。検査で止まる設定（外した `register_sync` など）でも、お知らせの
 * 評価で原因と直し方を示せるよう、検査せずに読んだ共有の設定へ切り替え、止まった理由を返す。
 */
export function loadConfigForNotices(repoRoot: string): {
  config: SpecDojoConfig | null;
  configError?: Error;
} {
  try {
    return { config: loadConfig(repoRoot).config };
  } catch (error) {
    const config = readConfigUnvalidated(repoRoot);
    if (!config) throw error;
    return {
      config,
      configError: error instanceof Error ? error : new Error(String(error)),
    };
  }
}

/**
 * 利用リポジトリの設定の project について、お知らせを評価する。設定が無ければ空。
 * 設定が検査で止まるときも評価し、止まった理由を `configError` に返す。
 */
export function evaluateRepositoryNoticesWithConfig(
  repoRoot: string,
  source: NoticeSource,
  projectId?: string,
): { evaluations: NoticeEvaluation[]; configError?: Error } {
  const notices = loadNotices(source.packageRoot);
  const { config, configError } = loadConfigForNotices(repoRoot);
  const evaluations =
    notices.length === 0 || !config
      ? []
      : evaluateNotices(notices, noticeProjects(repoRoot, config, projectId), source.version);
  return configError ? { evaluations, configError } : { evaluations };
}

/** 利用リポジトリの設定の project について、お知らせを評価する。設定が無ければ空。 */
export function evaluateRepositoryNotices(
  repoRoot: string,
  source: NoticeSource,
  projectId?: string,
): NoticeEvaluation[] {
  return evaluateRepositoryNoticesWithConfig(repoRoot, source, projectId).evaluations;
}

/**
 * 上げる先の版（packageRoot・targetVersion）のお知らせのうち、今の版のうちに済ませる移行
 * （`before_update`）で利用リポジトリの project に当てはまるものを示す文を返す。無ければ空文字
 * （PJR-YZEV）。設定が検査で止まるときも、検査せずに読んだ設定で判定する。
 */
export function describeBeforeUpdateNotices(
  repoRoot: string,
  packageRoot: string,
  currentVersion: string,
  targetVersion: string,
): string {
  const notices = loadNotices(packageRoot);
  if (!notices.some((notice) => notice.before_update)) return "";
  const { config } = loadConfigForNotices(repoRoot);
  if (!config) return "";
  return formatBeforeUpdateNotices(
    beforeUpdateNotices(notices, noticeProjects(repoRoot, config), currentVersion, targetVersion),
    currentVersion,
    targetVersion,
    getOutputLocale(config),
  );
}

function resolveProjectId(config: SpecDojoConfig, requested: string | undefined): string {
  const projectId =
    requested?.trim() ||
    process.env.SPECDOJO_PROJECT?.trim() ||
    config.current_project ||
    Object.keys(config.projects)[0];
  if (!projectId) throw new Error("No project specified. Use --project <id>.");
  if (!config.projects[projectId]) throw new Error(`Unknown project: ${projectId}`);
  return projectId;
}

const STATE_LABEL: Record<NoticeState, string> = {
  pending: "applies; not filed yet",
  filed: "already filed in the register",
  "not-applicable": "does not apply",
  "out-of-version": "outside this version's range",
};

export function formatNoticeList(evaluations: readonly NoticeEvaluation[], all: boolean): string {
  const shown = all ? evaluations : pendingNotices(evaluations);
  if (shown.length === 0) {
    return all ? "No migration notices in this version.\n" : "No migration notices apply.\n";
  }
  return `${shown
    .map(
      ({ projectId, notice, state }) =>
        `${projectId}  ${notice.id}  ${notice.title}  (${STATE_LABEL[state]})`,
    )
    .join("\n")}\n`;
}

type ListOptions = { project?: string; all?: boolean };
type ApplyOptions = {
  project?: string;
  id?: string[];
  dryRun?: boolean;
  commit?: boolean;
  by?: string;
};

function collect(value: string, previous: string[] = []): string[] {
  return [...previous, value];
}

function printError(error: unknown): void {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
}

async function runRegisterAdd(args: string[]): Promise<void> {
  const program = new Command().exitOverride();
  registerRegisterCommands(program);
  await program.parseAsync(["register", "add", ...args], { from: "user" });
}

/** 当てはまるお知らせを起票する。起票した（dry-run では起票するはずの）お知らせを返す。 */
export async function applyNotices(
  repoRoot: string,
  source: NoticeSource,
  options: ApplyOptions,
): Promise<NoticeEvaluation[]> {
  const { config } = loadConfig(repoRoot);
  if (!config) throw new Error("notice apply requires .specdojo/specdojo.config.json");
  const projectId = resolveProjectId(config, options.project);
  const evaluations = evaluateRepositoryNotices(repoRoot, source, projectId);
  const requested = options.id?.map((id) => id.trim()).filter(Boolean) ?? [];
  for (const id of requested) {
    const found = evaluations.find((evaluation) => evaluation.notice.id === id);
    if (!found) throw new Error(`Unknown notice: ${id}`);
    if (found.state !== "pending") {
      process.stdout.write(`Skip ${id}: ${STATE_LABEL[found.state]}.\n`);
    }
  }
  const targets = pendingNotices(evaluations).filter(
    (evaluation) => requested.length === 0 || requested.includes(evaluation.notice.id),
  );
  if (targets.length === 0) {
    process.stdout.write(`No migration notices to file for ${projectId}.\n`);
    return [];
  }
  process.stdout.write(
    `${options.dryRun ? "Would file" : "Filing"} ${targets.length} migration notice(s) for ${projectId}:\n`,
  );
  for (const { notice } of targets) process.stdout.write(`  - ${notice.id}: ${notice.title}\n`);

  const [project] = noticeProjects(repoRoot, config, projectId);
  if (!project) throw new Error(`Unknown project: ${projectId}`);
  const locale = getOutputLocale(config);
  const items = targets.map(({ notice }) =>
    noticeBatchItem(notice, project, source.version, locale),
  );
  const directory = mkdtempSync(path.join(tmpdir(), "specdojo-notice-"));
  try {
    const batchPath = path.join(directory, "notices.yaml");
    writeFileSync(batchPath, dump({ items }, { lineWidth: -1, noRefs: true }), "utf8");
    const args = ["--project", projectId, "--batch", batchPath];
    if (options.dryRun) args.push("--dry-run");
    if (options.commit) args.push("--commit");
    if (options.by) args.push("--by", options.by);
    const previousExitCode = process.exitCode;
    process.exitCode = undefined;
    await runRegisterAdd(args);
    const failed = process.exitCode !== undefined && process.exitCode !== 0;
    if (!failed) process.exitCode = previousExitCode;
    if (failed) throw new Error(`register add failed while filing notices for ${projectId}`);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
  return targets;
}

export function registerNoticeCommands(program: Command): void {
  const notice = program
    .command("notice")
    .description("Migration notices shipped with this version of specdojo");

  notice
    .command("list")
    .description("Show the migration notices that apply to each project and are not filed yet")
    .option("--project <projectId>", "Only this project (default: every project in the config)")
    .option("--all", "Also show notices that are filed, do not apply, or are out of range", false)
    .action((opts: ListOptions) => {
      try {
        const { evaluations, configError } = evaluateRepositoryNoticesWithConfig(
          specdojoRootDir(),
          defaultNoticeSource(),
          opts.project?.trim() || undefined,
        );
        process.stdout.write(formatNoticeList(evaluations, !!opts.all));
        // 設定が検査で止まるときは、当てはまるお知らせを示したうえで原因と直し方を出し、失敗にする。
        if (configError) printError(configError);
      } catch (error) {
        printError(error);
      }
    });

  notice
    .command("apply")
    .description(
      "File the applicable migration notices as todo items in the project's register (once per notice)",
    )
    .option("--project <projectId>", "Project id in specdojo.config.json")
    .option("--id <noticeId>", "File only this notice (repeatable)", collect)
    .option("--dry-run", "Show the items that would be filed without writing", false)
    .option(
      "--commit",
      "Commit the filed items (passed to register add; pushes when sync is enabled)",
      false,
    )
    .option("--by <actor>", "Actor recorded in the register event")
    .action(async (opts: ApplyOptions) => {
      try {
        await applyNotices(specdojoRootDir(), defaultNoticeSource(), opts);
      } catch (error) {
        printError(error);
      }
    });
}
