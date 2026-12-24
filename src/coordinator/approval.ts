// 承認つきの autopilot の検査（PJR-4H83）。相手の側（項目のある project の `register update
// --approval-ref`）と統括の側（`coordinator grant`）が同じ関数で計画を読み、承認・要約値・期限・
// 計画の表を確かめる。計画は作業ツリーではなく統括の登録簿の Git の refs から読み、同じリポジトリでも
// 別のリポジトリでも同じ形にする。設計は specdojo:coordinator-orchestrator-guide の「付与のときの検査」。
import { resolveRegisterDateTimeZone } from "../register/date.js";
import type { RegisterEventV1 } from "../register/events.js";
import { realRepositoryRoot } from "../register/external-project.js";
import type { PjrItem } from "../register/item.js";
import {
  existingRegisterRefs,
  readRegisterSnapshotFromRefs,
  type RegisterSnapshotItem,
} from "../register/ref-snapshot.js";
import type { OutputLocale } from "../shared/output-locale.js";
import {
  getOutputLocale,
  getProjectRegisterPath,
  loadConfig,
  requireExternalProjectRoot,
  type SpecDojoConfig,
} from "../shared/specdojo-config.js";
import { loadMemberRoster, RESERVED_REGISTER_ACTORS } from "../shared/specdojo-members.js";
import { resolveManagedProjects } from "./collect.js";
import {
  extractPlanSection,
  isPlanValid,
  parsePlanTable,
  planDateFromTitle,
  planTitleFormat,
  planValidUntil,
  verifyPlanDigest,
  type PlanRow,
} from "./plan.js";

const APPROVAL_REF_RE = /^([a-z0-9][a-z0-9-]*):(PJR-[0-9ABCDEFGHJKMNPQRSTVWXYZ]{4})$/;

/** `--approval-ref <project>:PJR-XXXX` を分ける。形が違えば投げる。 */
export function parseApprovalRef(value: string): { project: string; id: string } {
  const match = APPROVAL_REF_RE.exec(value.trim());
  if (!match) {
    throw new Error(`Invalid --approval-ref: "${value}". Use <project>:PJR-XXXX`);
  }
  return { project: match[1], id: match[2] };
}

/** 統括の project の置き場（同じリポジトリか別のリポジトリか）を解決したもの。 */
export type CoordinatorLocation = {
  repoRoot: string;
  config: SpecDojoConfig;
  projectId: string;
};

/**
 * `coordinated_by.project` の値（同じリポジトリの project ID か `external_projects` の別名）から、
 * 統括の project のリポジトリと設定を引く。
 */
export function resolveCoordinatorLocation(
  rootDir: string,
  config: SpecDojoConfig,
  value: string,
): CoordinatorLocation {
  if (config.projects[value]) return { repoRoot: rootDir, config, projectId: value };
  const external = config.external_projects?.[value];
  if (!external) {
    throw new Error(
      `coordinated_by.project "${value}" is neither a project id in projects nor an alias in external_projects`,
    );
  }
  const repoRoot = requireExternalProjectRoot(rootDir, value, external);
  const loaded = loadConfig(repoRoot);
  if (!loaded.config) throw new Error(`${loaded.configPath} does not exist`);
  return { repoRoot, config: loaded.config, projectId: external.project_id };
}

/** 統括の登録簿の refs から 1 件の項目を読む。 */
export function readCoordinatorItem(
  location: CoordinatorLocation,
  id: string,
): RegisterSnapshotItem | undefined {
  const project = location.config.projects[location.projectId];
  if (!project) {
    throw new Error(`project ${location.projectId} is not configured in ${location.repoRoot}`);
  }
  const registerPath = getProjectRegisterPath(project);
  if (!registerPath) throw new Error(`project_register_path is not set for ${location.projectId}`);
  const found = existingRegisterRefs(location.repoRoot, location.projectId, project);
  if ("unreadable" in found) throw new Error(found.unreadable);
  return readRegisterSnapshotFromRefs(location.repoRoot, found.refs, registerPath).items.find(
    (entry) => entry.id === id,
  );
}

export type ApprovedPlan = { date: string; rows: PlanRow[]; approver: string; digest: string };

export type ApprovedPlanCheck = ({ ok: true } & ApprovedPlan) | { ok: false; reason: string };

/** decided にした close の event（状態が decided の今の close）。 */
function closeEvent(events: readonly RegisterEventV1[]): RegisterEventV1 | undefined {
  for (let index = events.length - 1; index >= 0; index -= 1) {
    const event = events[index];
    if (event.from_status !== event.to_status) {
      return event.action === "close" && event.to_status === "decided" ? event : undefined;
    }
  }
  return undefined;
}

/**
 * 計画が付与に使えるかを確かめる: 計画の decision で `decided`、close の主体が名簿の人、
 * 要約値が decided の後の表と一致、題の日付の終わりまでの期限内。
 */
export function checkApprovedPlan(
  location: CoordinatorLocation,
  plan: RegisterSnapshotItem | undefined,
  planRef: string,
  now: Date = new Date(),
  locale?: OutputLocale,
): ApprovedPlanCheck {
  if (!plan) return { ok: false, reason: `${planRef} is not in the coordinator register` };
  const date = planDateFromTitle(plan.item.title);
  if (plan.item.type !== "decision" || !date) {
    return {
      ok: false,
      reason: `${planRef} is not a plan decision ("${planTitleFormat(locale)}")`,
    };
  }
  if (plan.item.status !== "decided") {
    return { ok: false, reason: `${planRef} is ${plan.item.status}, not decided (not approved)` };
  }
  const close = closeEvent(plan.events);
  if (!close) return { ok: false, reason: `${planRef} has no close event that decided it` };
  const project = location.config.projects[location.projectId];
  const roster = project ? loadMemberRoster(location.repoRoot, project) : null;
  const member = roster?.members.find((entry) => entry.nickname === close.actor);
  if (
    (RESERVED_REGISTER_ACTORS as readonly string[]).includes(close.actor) ||
    member?.type !== "human"
  ) {
    return {
      ok: false,
      reason: `${planRef} was closed by "${close.actor}", not by a human in the members roster`,
    };
  }
  const digest = verifyPlanDigest(plan.content, close.reason, locale);
  if (!digest.ok) return { ok: false, reason: `${planRef}: ${digest.reason}` };
  const timeZone = resolveRegisterDateTimeZone(location.config, location.projectId);
  if (!isPlanValid(date, timeZone, now)) {
    return {
      ok: false,
      reason: `${planRef} expired at ${planValidUntil(date, timeZone)} (valid through ${date})`,
    };
  }
  return {
    ok: true,
    date,
    rows: parsePlanTable(extractPlanSection(plan.content)),
    approver: close.actor,
    digest: digest.digest,
  };
}

/**
 * 相手の側の検査（`register update --approval-ref`）。どれかに当たれば理由を返し、記帳の前に止める。
 * `blockReason` は依存の止まり（`registerDependencyBlockReason`）で、呼ぶ側が渡す。
 */
export function checkAutopilotApproval(opts: {
  rootDir: string;
  config: SpecDojoConfig;
  projectId: string;
  item: PjrItem;
  approvalRef: string;
  blockReason?: string;
  now?: Date;
}): string[] {
  const { project: label, id: planId } = parseApprovalRef(opts.approvalRef);
  const errors: string[] = [];
  if (opts.item.type !== "todo" && opts.item.type !== "issue") {
    errors.push(`${opts.item.id} is a ${opts.item.type}; only todo and issue can be granted`);
  }
  if (opts.item.status !== "open") {
    errors.push(`${opts.item.id} is ${opts.item.status}, not open`);
  }
  if (opts.blockReason) errors.push(`${opts.item.id} is blocked: ${opts.blockReason}`);

  const coordinatedBy = opts.config.projects[opts.projectId]?.coordinated_by?.project;
  if (!coordinatedBy) {
    return [
      ...errors,
      `project ${opts.projectId} has no coordinated_by declaration; it does not accept coordinator grants`,
    ];
  }
  if (label !== coordinatedBy) {
    return [
      ...errors,
      `--approval-ref ${opts.approvalRef} does not point to the coordinator of ${opts.projectId} ` +
        `(coordinated_by.project is "${coordinatedBy}")`,
    ];
  }

  let location: CoordinatorLocation;
  let plan: ApprovedPlanCheck;
  try {
    location = resolveCoordinatorLocation(opts.rootDir, opts.config, coordinatedBy);
    plan = checkApprovedPlan(
      location,
      readCoordinatorItem(location, planId),
      opts.approvalRef,
      opts.now,
      getOutputLocale(opts.config),
    );
  } catch (error) {
    return [
      ...errors,
      `cannot read ${opts.approvalRef}: ${error instanceof Error ? error.message : String(error)}`,
    ];
  }
  if (!plan.ok) return [...errors, plan.reason];

  // 計画の表の `ref` と `repository` は統括から見た値。統括の manages のうちこの project
  // （同じ ID でもリポジトリまで一致するもの）を引き、その値で表を探す。
  let expected: { ref: string; repository: string } | undefined;
  try {
    const self = realRepositoryRoot(opts.rootDir);
    const managed = resolveManagedProjects(location.repoRoot, location.config, location.projectId);
    const entry = managed.find(
      (candidate) => candidate.projectId === opts.projectId && candidate.repositoryKey === self,
    );
    if (entry) {
      expected = { ref: `${entry.label}:${opts.item.id}`, repository: entry.repository };
    }
  } catch (error) {
    return [
      ...errors,
      `cannot resolve the coordinator's manages: ${error instanceof Error ? error.message : String(error)}`,
    ];
  }
  if (!expected) {
    errors.push(
      `the coordinator ${location.projectId} does not manage project ${opts.projectId} in this repository`,
    );
  } else if (
    !plan.rows.some((row) => row.ref === expected.ref && row.repository === expected.repository)
  ) {
    errors.push(
      `${opts.approvalRef} does not list ${expected.ref} in repository ${expected.repository}`,
    );
  }
  return errors;
}
