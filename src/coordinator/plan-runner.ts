// `coordinator plan draft` と `coordinator plan approve` の本体（PJR-QP49）。計画の decision の起票と承認の記録は、
// 登録簿の `register add` と `register close` を同じプロセスで呼び、検査（予約名の許す操作・個票の書式・
// commit）を二重に持たない。計画の検査と要約値は `coordinator/plan.ts` の純関数に置く。
import { Command } from "commander";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { resolveRegisterPaths } from "../register/core.js";
import { resolveRegisterDateTimeZone } from "../register/date.js";
import { ALLOW_OWNER_MISMATCH_FLAG } from "../register/owner-mismatch.js";
import { registerRegisterCommands } from "../register/register.js";
import { loadRegisterItems } from "../register/views.js";
import { resolveCoordinatorLimits } from "../shared/coordinator-config.js";
import {
  getOutputLocale,
  loadConfig,
  specdojoRootDir,
  type SpecDojoConfig,
} from "../shared/specdojo-config.js";
import {
  COORDINATOR_REGISTER_ACTOR,
  loadMemberRoster,
  RESERVED_REGISTER_ACTORS,
} from "../shared/specdojo-members.js";
import { collectCoordinatorItems } from "./collect.js";
import {
  buildPlanRows,
  computePlanDigest,
  extractPlanSection,
  isCalendarDate,
  isPlanValid,
  parsePlanInput,
  parsePlanTable,
  planDateFromTitle,
  planDescription,
  planDigestReason,
  planInputLines,
  planSection,
  planTitle,
  planTitleFormat,
  planValidUntil,
  renderPlanTable,
} from "./plan.js";

export type CoordinatorPlanDraftOptions = {
  project: string;
  date: string;
  input: string;
  epic?: string;
  dryRun?: boolean;
  commit?: boolean;
};

export type CoordinatorPlanApproveOptions = {
  project: string;
  id: string;
  by: string;
  reason: string;
  allowOwnerMismatch?: boolean;
  dryRun?: boolean;
  commit?: boolean;
};

/** 登録簿のコマンドを同じプロセスで呼ぶ。失敗は終了コードで返す（`process.exitCode` は呼ぶ前に戻す）。 */
export async function runRegister(args: string[]): Promise<number> {
  const program = new Command().exitOverride();
  registerRegisterCommands(program);
  const before = process.exitCode;
  process.exitCode = undefined;
  await program.parseAsync(["register", ...args], { from: "user" });
  const code = typeof process.exitCode === "number" ? process.exitCode : 0;
  process.exitCode = before;
  return code;
}

function requireConfig(): { rootDir: string; config: SpecDojoConfig } {
  const rootDir = specdojoRootDir();
  const { config, configPath } = loadConfig(rootDir);
  if (!config) throw new Error(`coordinator plan requires ${configPath}`);
  return { rootDir, config };
}

/** 統括の epic を決める。`--epic` があればそれ、無ければ open の epic がちょうど 1 つのときだけその epic。 */
function resolveEpic(project: string, explicit: string | undefined): string {
  const views = loadRegisterItems(resolveRegisterPaths({ project }));
  if (explicit) {
    const view = views.find((entry) => entry.id === explicit);
    if (!view) throw new Error(`--epic ${explicit} is not in project ${project}`);
    if (view.item.type !== "epic") throw new Error(`--epic ${explicit} is not an epic`);
    return explicit;
  }
  const epics = views.filter((view) => view.item.type === "epic" && view.item.status === "open");
  if (epics.length !== 1) {
    throw new Error(
      `Cannot choose the coordinator epic: ${project} has ${epics.length} open epics; pass --epic <PJR-ID>`,
    );
  }
  return epics[0].id;
}

/** 終了コード: 0 は起票した（`--dry-run` は書かずに表示した）、1 は拒否・誤り。 */
export async function runCoordinatorPlanDraft(opts: CoordinatorPlanDraftOptions): Promise<number> {
  if (!isCalendarDate(opts.date)) {
    throw new Error(`Invalid --date: "${opts.date}". Use a real calendar date as YYYY-MM-DD`);
  }
  const { rootDir, config } = requireConfig();
  const input = parsePlanInput(readFileSync(opts.input, "utf8"));
  const collected = collectCoordinatorItems({
    rootDir,
    config,
    coordinatorProjectId: opts.project,
  });
  const limits = resolveCoordinatorLimits(config.projects[opts.project]?.coordinator);
  const rows = buildPlanRows(input, collected, limits.daily_autopilot);

  const locale = getOutputLocale(config);
  const title = planTitle(opts.date, locale);
  const views = loadRegisterItems(resolveRegisterPaths({ project: opts.project }));
  // 言語を切り替える前に起票した計画も、同じ日の計画として見つける。
  const existing = views.find(
    (view) =>
      view.item.type === "decision" &&
      planDateFromTitle(view.item.title) === opts.date &&
      ["open", "decided"].includes(view.item.status),
  );
  if (existing) {
    throw new Error(
      `A plan for ${opts.date} already exists: ${existing.id} (${existing.item.status})`,
    );
  }
  const epic = resolveEpic(opts.project, opts.epic);
  const table = renderPlanTable(rows, locale);
  const inputs = planInputLines(collected, locale);

  if (opts.dryRun) {
    process.stdout.write(
      `Would add decision "${title}" to ${opts.project} (derived from ${epic}, due ${opts.date}):\n\n` +
        `${inputs.map((line) => `- ${line}`).join("\n")}\n\n${table}`,
    );
    return 0;
  }

  const scratch = mkdtempSync(join(tmpdir(), "specdojo-coordinator-plan-"));
  try {
    const sectionFile = join(scratch, "decision.md");
    writeFileSync(sectionFile, table, "utf8");
    return await runRegister([
      "add",
      "--project",
      opts.project,
      "--type",
      "decision",
      "--title",
      title,
      "--description",
      planDescription(opts.date, rows.length, locale),
      "--priority",
      "high",
      "--owner",
      "PO",
      "--due",
      opts.date,
      "--from",
      epic,
      ...inputs.flatMap((line) => ["--input", line]),
      "--section",
      planSection(locale),
      "--section-file",
      sectionFile,
      "--by",
      COORDINATOR_REGISTER_ACTOR,
      "--reason",
      "coordinator plan draft",
      ...(opts.commit ? ["--commit"] : []),
    ]);
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}

/** 終了コード: 0 は承認を記録した、1 は拒否・誤り。 */
export async function runCoordinatorPlanApprove(
  opts: CoordinatorPlanApproveOptions,
): Promise<number> {
  const { rootDir, config } = requireConfig();
  const locale = getOutputLocale(config);
  const project = config.projects[opts.project];
  if (!project) throw new Error(`Unknown project: ${opts.project}`);
  const by = opts.by.trim();
  if ((RESERVED_REGISTER_ACTORS as readonly string[]).includes(by)) {
    throw new Error(
      `--by "${by}" is not a person: a plan must be approved by a human in the roster, ` +
        `not by ${COORDINATOR_REGISTER_ACTOR} or another reserved actor`,
    );
  }
  const roster = loadMemberRoster(rootDir, project);
  const member = roster?.members.find((entry) => entry.nickname === by);
  if (!member || member.type !== "human") {
    throw new Error(
      `--by "${by}" is not a human in the members roster; a plan must be approved by a person`,
    );
  }
  if (!opts.reason?.trim()) throw new Error("--reason is required");

  const paths = resolveRegisterPaths({ project: opts.project });
  const view = loadRegisterItems(paths).find((entry) => entry.id === opts.id);
  if (!view) throw new Error(`${opts.id} is not in project ${opts.project}`);
  const date = planDateFromTitle(view.item.title);
  if (view.item.type !== "decision" || !date) {
    throw new Error(
      `${opts.id} is not a plan decision (title must be "${planTitleFormat(locale)}")`,
    );
  }
  if (view.item.status !== "open") {
    throw new Error(
      `${opts.id} is ${view.item.status}; only an open plan can be approved (reopen it first)`,
    );
  }
  if (!view.ticketPath) throw new Error(`${opts.id} has no ticket to read the plan from`);
  const timeZone = resolveRegisterDateTimeZone(config, opts.project);
  if (!isPlanValid(date, timeZone)) {
    throw new Error(
      `${opts.id} expired at ${planValidUntil(date, timeZone)}: a plan is valid until the end of ${date}`,
    );
  }
  const ticket = readFileSync(view.ticketPath, "utf8");
  const rows = parsePlanTable(extractPlanSection(ticket, locale), locale);
  const digest = computePlanDigest(rows);

  return runRegister([
    "close",
    "--project",
    opts.project,
    "--id",
    opts.id,
    "--status",
    "decided",
    "--by",
    by,
    "--reason",
    planDigestReason(digest, opts.reason),
    ...(opts.allowOwnerMismatch ? [ALLOW_OWNER_MISMATCH_FLAG] : []),
    ...(opts.dryRun ? ["--dry-run"] : []),
    ...(opts.commit ? ["--commit"] : []),
  ]);
}
