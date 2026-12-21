// `coordinator grant` の本体（PJR-4H83）。承認された計画の各項目に、相手の project の
// `register update --autopilot approved --approval-ref` を 1 件ずつ委ねる。統括の側の検査は無駄な委譲を
// 避けるための先回りで、正は相手の側の検査（`checkAutopilotApproval`）。1 日の上限は管理する全 project
// の event を数える統括の側だけが確かめられるため、ここで止める。
import { resolveRegisterDateTimeZone, timestampFromDateInTimeZone } from "../register/date.js";
import { VALID_STATUSES } from "../register/item.js";
import { resolveCoordinatorLimits } from "../shared/coordinator-config.js";
import { getOutputLocale, loadConfig, specdojoRootDir } from "../shared/specdojo-config.js";
import { COORDINATOR_REGISTER_ACTOR } from "../shared/specdojo-members.js";
import { checkApprovedPlan, readCoordinatorItem } from "./approval.js";
import {
  collectCoordinatorItems,
  countCoordinatorGrants,
  isUnreadableRow,
  type CoordinatorItemRow,
} from "./collect.js";
import { planValidUntil, type PlanRow } from "./plan.js";
import { runRegister } from "./plan-runner.js";

export type CoordinatorGrantOptions = {
  project: string;
  plan: string;
  dryRun?: boolean;
  now?: Date;
};

export type GrantStatus = "granted" | "skipped" | "refused";

export type GrantOutcome = {
  order: number;
  ref: string;
  repository: string;
  status: GrantStatus;
  reason: string;
};

export type CoordinatorGrantResult = {
  plan: string;
  date: string;
  limit: number;
  granted_before: number;
  outcomes: GrantOutcome[];
};

/** 関数の間に stderr へ書かれた文字を集める（そのまま流しもする）。 */
async function captureStderr<T>(operation: () => Promise<T>): Promise<{ value: T; text: string }> {
  const original = process.stderr.write;
  let text = "";
  process.stderr.write = function (this: unknown, chunk: unknown, ...rest: unknown[]): boolean {
    text += typeof chunk === "string" ? chunk : Buffer.from(chunk as Uint8Array).toString("utf8");
    return (original as (...args: unknown[]) => boolean).call(process.stderr, chunk, ...rest);
  } as typeof process.stderr.write;
  try {
    return { value: await operation(), text };
  } finally {
    process.stderr.write = original;
  }
}

function summarize(text: string): string {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  return lines.slice(-6).join(" ") || "register update failed";
}

/** 計画の 1 行を、collect の結果に照らして先回りで確かめる。委ねてよければ undefined。 */
export function precheckGrantRow(
  row: PlanRow,
  item: CoordinatorItemRow | undefined,
): { status: Exclude<GrantStatus, "granted">; reason: string } | undefined {
  if (!item) return { status: "refused", reason: "not found in the managed projects" };
  if (item.repository !== row.repository) {
    return {
      status: "refused",
      reason: `repository is ${item.repository}, not ${row.repository}`,
    };
  }
  if (item.autopilot.value === "approved") {
    return {
      status: "skipped",
      reason:
        `already approved` +
        (item.autopilot.by ? ` by ${item.autopilot.by}` : "") +
        (item.autopilot.approval_ref ? ` (${item.autopilot.approval_ref})` : ""),
    };
  }
  if (item.type !== "todo" && item.type !== "issue") {
    return {
      status: "refused",
      reason: `type is ${item.type}; only todo and issue can be granted`,
    };
  }
  if (item.status !== "open") return { status: "refused", reason: `status is ${item.status}` };
  if (item.depends_on.blocked) {
    return {
      status: "refused",
      reason: `blocked by dependency (${item.depends_on.reason ?? "unresolved"})`,
    };
  }
  return undefined;
}

/**
 * 計画の各項目に付与を委ね、結果を返す。計画が付与に使えない（承認が無い・要約値の不一致・期限切れ・
 * 人でない close）ときは何も委ねずに投げる。
 */
export async function runCoordinatorGrant(
  opts: CoordinatorGrantOptions,
): Promise<CoordinatorGrantResult> {
  const rootDir = specdojoRootDir();
  const { config, configPath } = loadConfig(rootDir);
  if (!config) throw new Error(`coordinator grant requires ${configPath}`);
  const coordinator = config.projects[opts.project];
  if (!coordinator) throw new Error(`Unknown coordinator project: ${opts.project}`);
  const now = opts.now ?? new Date();
  const planRef = `${opts.project}:${opts.plan}`;
  const location = { repoRoot: rootDir, config, projectId: opts.project };
  const plan = checkApprovedPlan(
    location,
    readCoordinatorItem(location, opts.plan),
    planRef,
    now,
    getOutputLocale(config),
  );
  if (!plan.ok) throw new Error(`Cannot grant from ${planRef}: ${plan.reason}`);

  const limit = resolveCoordinatorLimits(coordinator.coordinator).daily_autopilot;
  const timeZone = resolveRegisterDateTimeZone(config, opts.project);
  const counted = countCoordinatorGrants({
    rootDir,
    config,
    coordinatorProjectId: opts.project,
    from: timestampFromDateInTimeZone(plan.date, timeZone, "00:00:00"),
    until: planValidUntil(plan.date, timeZone),
  });
  const collected = collectCoordinatorItems({
    rootDir,
    config,
    coordinatorProjectId: opts.project,
    statuses: [...VALID_STATUSES],
    now,
  });
  const byRef = new Map(
    collected.rows
      .filter((row): row is CoordinatorItemRow => !isUnreadableRow(row))
      .map((row) => [row.ref, row]),
  );

  let granted = counted.count;
  const outcomes: GrantOutcome[] = [];
  for (const row of plan.rows) {
    const base = { order: row.order, ref: row.ref, repository: row.repository };
    const pre = precheckGrantRow(row, byRef.get(row.ref));
    if (pre) {
      outcomes.push({ ...base, ...pre });
      continue;
    }
    if (!counted.ok) {
      outcomes.push({ ...base, status: "refused", reason: counted.reason });
      continue;
    }
    if (granted >= limit) {
      outcomes.push({
        ...base,
        status: "refused",
        reason: `daily autopilot limit reached (${granted} of ${limit} granted on ${plan.date})`,
      });
      continue;
    }
    if (opts.dryRun) {
      granted += 1;
      outcomes.push({ ...base, status: "granted", reason: "dry-run (not written)" });
      continue;
    }
    const separator = row.ref.lastIndexOf(":");
    const label = row.ref.slice(0, separator);
    const id = row.ref.slice(separator + 1);
    const { value: code, text } = await captureStderr(() =>
      runRegister([
        "update",
        "--project",
        label,
        "--id",
        id,
        "--autopilot",
        "approved",
        "--approval-ref",
        planRef,
        "--by",
        COORDINATOR_REGISTER_ACTOR,
        "--reason",
        `plan ${planRef}`,
        "--commit",
      ]),
    );
    if (code === 0) {
      granted += 1;
      outcomes.push({ ...base, status: "granted", reason: `approval_ref ${planRef}` });
    } else {
      outcomes.push({ ...base, status: "refused", reason: summarize(text) });
    }
  }
  return {
    plan: planRef,
    date: plan.date,
    limit,
    granted_before: counted.count,
    outcomes,
  };
}

/** 結果の表。1 行 1 項目で `順・ref・repository・status・理由`。 */
export function formatGrantResult(result: CoordinatorGrantResult): string {
  const header = ["order", "ref", "repository", "status", "reason"];
  const lines = result.outcomes.map((entry) => [
    String(entry.order),
    entry.ref,
    entry.repository,
    entry.status,
    entry.reason.replace(/\s+/g, " ").trim(),
  ]);
  const widths = header.map((name, column) =>
    Math.max(name.length, ...lines.map((line) => line[column].length)),
  );
  const render = (cells: string[]): string =>
    cells
      .map((cell, column) => (column === cells.length - 1 ? cell : cell.padEnd(widths[column])))
      .join("  ")
      .trimEnd();
  const counts = (["granted", "skipped", "refused"] as const)
    .map((status) => `${status} ${result.outcomes.filter((e) => e.status === status).length}`)
    .join(", ");
  return (
    [render(header), ...lines.map(render)].join("\n") +
    `\n${result.plan} (${result.date}): ${counts}; limit ${result.limit} per day, ` +
    `${result.granted_before} granted before this run\n`
  );
}
