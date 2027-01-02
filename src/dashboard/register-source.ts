// Register items for the dashboard, with a notice that names what could not be read.
import { join } from "node:path";
import { loadRegisterItemDocs } from "../register/item.js";
import {
  loadRegisterItems,
  resolveRegisterPaths,
  type RegisterItemView,
  type RegisterPaths,
} from "../register/register.js";
import type { DashboardPaths } from "./dashboard.js";
import type { DashboardTranslator } from "./messages/index.js";
import {
  dashboardErrorText,
  dashboardRecordPath,
  unreadableRecordLines,
  type UnreadableRecord,
} from "./shared.js";

export type DashboardRegister = {
  /** Where the items were read from. Null when there is no register or none of it can be read. */
  registerPaths: RegisterPaths | null;
  views: RegisterItemView[];
  notice?: string;
};

function getRegisterPathsForDashboard(paths: DashboardPaths): RegisterPaths | null {
  if (paths.registerPath) {
    return {
      projectId: paths.projectId,
      projectRegisterPath: paths.registerPath,
      pjrIndexPath: join(paths.registerPath, "pjr-index.md"),
      generatedPath: join(paths.registerPath, "generated"),
      controlsGeneratedPath: join(paths.registerPath, "generated"),
      registerDateTimeZone: paths.registerDateTimeZone ?? "UTC",
    };
  }
  try {
    return resolveRegisterPaths({ project: paths.projectId });
  } catch {
    return null;
  }
}

// 登録簿から作る章には、読めないものがあることを出す。「ありません」と書くと、項目がないと読める。
export function unreadableRegisterNotice(
  t: DashboardTranslator,
  error: unknown,
  rootDir: string | undefined,
): string {
  return `- ${t("register.unreadable", { reason: dashboardErrorText(error, rootDir) })}`;
}

/** Call it where unreadable tickets are allowed (withRegisterItemDocsSnapshot). */
export function loadDashboardRegister(
  t: DashboardTranslator,
  paths: DashboardPaths,
): DashboardRegister {
  let registerPaths = getRegisterPathsForDashboard(paths);
  if (!registerPaths) return { registerPaths, views: [] };
  try {
    const docs = loadRegisterItemDocs(registerPaths.projectRegisterPath);
    const unreadable: UnreadableRecord[] = [];
    let views: RegisterItemView[];
    try {
      views = loadRegisterItems(registerPaths);
    } catch (error) {
      // 個票は読めているので、読めない一覧（pjr-index.md）を外して続ける。
      unreadable.push({ path: registerPaths.pjrIndexPath, error });
      registerPaths = { ...registerPaths, pjrIndexPath: "" };
      views = loadRegisterItems(registerPaths);
    }
    // 空の個票のように、YAML の誤りはなくても項目として読み取れないものも数える。
    const ids = new Set(views.map((view) => view.id));
    const tickets = docs.filter((doc) => doc.isUnreadable || !ids.has(doc.id));
    const lines = unreadableRecordLines(t, unreadable, paths.repoRoot);
    if (tickets.length > 0) {
      const files = tickets
        .map((doc) => `\`${dashboardRecordPath(doc.path, paths.repoRoot)}\``)
        .join(", ");
      lines.unshift(`- ${t("register.unreadableTickets", { count: tickets.length, files })}`);
    }
    return { registerPaths, views, ...(lines.length > 0 ? { notice: lines.join("\n") } : {}) };
  } catch (error) {
    return {
      registerPaths: null,
      views: [],
      notice: unreadableRegisterNotice(t, error, paths.repoRoot),
    };
  }
}
