// question / decision を decided にする記帳で、--by の主体が担当のロールを持たないときの警告（PJR-S3ZM）。
// --by は自己申告なので記帳は止めない。権限を担保する仕組みではなく、うっかりの記帳を防ぐ。
import type { Command } from "commander";
import { loadConfig, loadMemberRoster, specdojoRootDir } from "../shared/specdojo-config.js";
import type { MemberRoster } from "../shared/specdojo-members.js";
import type { RegisterPaths } from "./command-types.js";
import type { PjrItem } from "./item.js";
import { registerTranslator } from "./messages/index.js";

export const ALLOW_OWNER_MISMATCH_FLAG = "--allow-owner-mismatch";

const DECISION_TYPES: readonly string[] = ["question", "decision"];

export function addOwnerMismatchOption(cmd: Command): Command {
  return cmd.option(
    ALLOW_OWNER_MISMATCH_FLAG,
    "Record a question/decision as decided by an actor without the owner's role on purpose: no warning, noted in the event reason",
    false,
  );
}

/**
 * 担当がロールで、主体がそのロールを持たないときに主体のロールを返す。照合しない・持っているときは
 * undefined。名簿の人が誰も持たない担当（人や agent の名前、未定、名簿に無いロール）は照合しない。
 */
export function actorRolesOnOwnerMismatch(
  roster: MemberRoster | null,
  owner: string,
  actor: string,
): string[] | undefined {
  const role = owner.trim();
  const known = roster?.members.some(
    (member) => member.type === "human" && member.roles.includes(role),
  );
  if (!known) return undefined;
  const roles = roster?.members.find((member) => member.nickname === actor)?.roles ?? [];
  return roles.includes(role) ? undefined : roles;
}

/**
 * 記帳の event の理由を返す。食い違いがあれば、警告を標準エラーに出すか、明示の指定があるときは
 * 警告の代わりに理由の末尾へ残す。actor は `registerEventActor` で解決した名前。
 */
export function checkDecisionOwner(input: {
  paths: RegisterPaths;
  item: Pick<PjrItem, "id" | "type" | "owner" | "status">;
  opts: { by?: string; allowOwnerMismatch?: boolean };
  actor: string;
  reason: string;
}): string {
  const { paths, item, opts, actor, reason } = input;
  if (!opts.by?.trim() || item.status !== "decided" || !DECISION_TYPES.includes(item.type)) {
    return reason;
  }
  // 記帳先の作業場所と project の名簿を読む（同期や別 project の記帳では cwd が移っている）。
  const project = loadConfig().config?.projects[paths.projectId];
  if (!project) return reason;
  const owner = item.owner.trim();
  const roles = actorRolesOnOwnerMismatch(
    loadMemberRoster(specdojoRootDir(), project),
    owner,
    actor,
  );
  if (!roles) return reason;
  return reportOwnerMismatch({
    id: item.id,
    owner,
    actor,
    roles,
    reason,
    allowed: !!opts.allowOwnerMismatch,
    locale: paths.locale,
  });
}

/**
 * 食い違いを知らせ、event の理由を返す。明示の指定があれば警告の代わりに理由の末尾へ残す。
 * 登録簿の記帳と `exec complete` が同じ文を使う。
 */
export function reportOwnerMismatch(input: {
  id: string;
  owner: string;
  actor: string;
  roles: readonly string[];
  reason: string;
  allowed: boolean;
  locale: RegisterPaths["locale"];
}): string {
  const { id, owner, actor, roles, reason } = input;
  if (input.allowed) return `${reason} (${ALLOW_OWNER_MISMATCH_FLAG}: owner ${owner})`;

  const t = registerTranslator(input.locale);
  const message = t("owner.mismatch", {
    id,
    owner,
    actor,
    roles: roles.length > 0 ? roles.join(t("common.listSeparator")) : t("owner.noRoles"),
    flag: ALLOW_OWNER_MISMATCH_FLAG,
  });
  process.stderr.write(`WARN: ${message}\n`);
  return reason;
}
