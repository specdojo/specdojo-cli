import type { ExternalDocLink } from "./external-links.js";
import type { Warn } from "./product-repos.js";

// 上のメニューの project の入口（PJR-W008）。
// 手元の docs/ja/projects/<id>/ にある project は、その概要（`<id>:prj-overview`）のページへ、
// 概要が無ければ project のトップ（/ja/projects/<id>/）へ向ける。手元に無く external_projects に
// 宣言した project は、相手のリポジトリの概要の URL（source_url から引いたもの）へ向ける。
// project の文書を持たないプロダクトリポジトリ（specdojo-cli）のサイトでは、手元の固定リンクを
// 出さず、相手の概要へのリンクだけを出す。どちらも無ければ入口を出さない。

export const PROJECT_NAV_TEXT = "プロジェクト";
const PROJECT_OVERVIEW_LOCAL_ID = "prj-overview";

export type ProjectNavLink = { text: string; link: string };
export type ProjectNavItem = ProjectNavLink | { text: string; items: ProjectNavLink[] };

export interface ProjectNavInput {
  /** 手元の docs/ja/projects/ 直下のディレクトリ名。 */
  localProjectIds: readonly string[];
  /** 手元の doc index（id → リポジトリ相対のパス）。 */
  localDocIndex: Readonly<Record<string, string>>;
  /** external_projects に source_url 付きで宣言した project の ID。 */
  externalProjectIds: readonly string[];
  /** 外部の project の doc id から URL への表。 */
  externalDocLinks: Readonly<Record<string, ExternalDocLink>>;
}

const defaultWarn: Warn = (message) => console.warn(`[project-nav] ${message}`);

function localProjectLink(id: string, localDocIndex: Readonly<Record<string, string>>): string {
  const entry = localDocIndex[`${id}:${PROJECT_OVERVIEW_LOCAL_ID}`];
  const match = entry?.match(/^docs(\/.+)\.md$/);
  return match ? match[1]! : `/ja/projects/${id}/`;
}

export function buildProjectNavItem(
  input: ProjectNavInput,
  warn: Warn = defaultWarn,
): ProjectNavItem | undefined {
  const links = new Map<string, string>();
  for (const id of input.localProjectIds) {
    links.set(id, localProjectLink(id, input.localDocIndex));
  }
  for (const id of input.externalProjectIds) {
    if (links.has(id)) continue;
    const external = input.externalDocLinks[`${id}:${PROJECT_OVERVIEW_LOCAL_ID}`];
    if (!external) {
      warn(
        `skip external project ${id} in the navigation: ${id}:${PROJECT_OVERVIEW_LOCAL_ID} is not found in its repository`,
      );
      continue;
    }
    links.set(id, external.href);
  }

  const items = [...links.keys()].sort().map((id) => ({ text: id, link: links.get(id)! }));
  if (items.length === 0) return undefined;
  if (items.length === 1) return { text: PROJECT_NAV_TEXT, link: items[0]!.link };
  return { text: PROJECT_NAV_TEXT, items };
}
