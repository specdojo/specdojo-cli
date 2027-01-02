import { existsSync, readdirSync } from "node:fs";
import * as path from "node:path";
import { isWithinDocs, readProjectEntries } from "./default-index-pages.js";
import type { ExternalDocLink } from "./external-links.js";
import type { Warn } from "./product-repos.js";

// 上のメニューの project の入口（PJR-W008）。
// 手元の docs/ja/projects/<id>/ か設定の base_path にある project は、その概要（`<id>:prj-overview`）の
// ページへ、概要が無ければ project のトップ（/ja/projects/<id>/ など）へ向ける。手元に無く external_projects に
// 宣言した project は、相手のリポジトリの概要の URL（source_url から引いたもの）へ向ける。
// project の文書を持たないプロダクトリポジトリ（specdojo-cli）のサイトでは、手元の固定リンクを
// 出さず、相手の概要へのリンクだけを出す。どちらも無ければ入口を出さない。

export const PROJECT_NAV_TEXT = "プロジェクト";
const PROJECT_OVERVIEW_LOCAL_ID = "prj-overview";

export type ProjectNavLink = { text: string; link: string };
export type ProjectNavItem = ProjectNavLink | { text: string; items: ProjectNavLink[] };

export type LocalProject = {
  id: string;
  /** workspace からの相対パス（"docs/ja/projects/<id>" など、区切りは "/"）。 */
  directory: string;
};

export interface ProjectNavInput {
  /** 手元の project（listLocalProjects）。 */
  localProjects: readonly LocalProject[];
  /** 手元の doc index（id → リポジトリ相対のパス）。 */
  localDocIndex: Readonly<Record<string, string>>;
  /** external_projects に source_url 付きで宣言した project の ID。 */
  externalProjectIds: readonly string[];
  /** 外部の project の doc id から URL への表。 */
  externalDocLinks: Readonly<Record<string, ExternalDocLink>>;
}

const defaultWarn: Warn = (message) => console.warn(`[project-nav] ${message}`);

const DEFAULT_PROJECTS_DIRECTORY = "docs/ja/projects";

/**
 * 手元の project。docs/ja/projects/ の下は設定に無い project も含め、ほかの置き場は設定の base_path
 * から引く。サイトに載らない置き場（docs/ の外と、isOnSite が偽を返すもの）は除く。
 */
export function listLocalProjects(
  workspaceRoot: string,
  isOnSite: (directory: string) => boolean = () => true,
): LocalProject[] {
  const defaultRoot = path.join(workspaceRoot, DEFAULT_PROJECTS_DIRECTORY);
  const defaults = existsSync(defaultRoot)
    ? readdirSync(defaultRoot, { withFileTypes: true })
        .filter((entry) => entry.isDirectory())
        .map(({ name }) => ({ id: name, directory: `${DEFAULT_PROJECTS_DIRECTORY}/${name}` }))
    : [];
  // 読めない設定は default-index-pages.ts がサイトの入口を作るときに警告する。
  const configured = readProjectEntries(workspaceRoot, () => {})
    .filter(({ projectDir }) => isWithinDocs(projectDir))
    .map(({ id, projectDir }) => ({
      id,
      directory: projectDir.split(path.sep).join("/").replace(/\/+$/, ""),
    }))
    .filter(
      ({ directory }) =>
        !`${directory}/`.startsWith(`${DEFAULT_PROJECTS_DIRECTORY}/`) &&
        existsSync(path.join(workspaceRoot, directory)) &&
        isOnSite(directory),
    );
  return [...defaults, ...configured];
}

// config.mts の rewrites と同じ対応。docs/ja/ と docs/en/ だけが docs/ を除いた URL になる。
function sitePath(docsPath: string): string {
  return `/${docsPath.replace(/^docs\/(?=(?:ja|en)\/)/, "")}`;
}

function localProjectLink(
  { id, directory }: LocalProject,
  localDocIndex: Readonly<Record<string, string>>,
): string {
  const entry = localDocIndex[`${id}:${PROJECT_OVERVIEW_LOCAL_ID}`];
  const match = entry?.match(/^(docs\/.+)\.md$/);
  return match ? sitePath(match[1]!) : `${sitePath(directory)}/`;
}

export function buildProjectNavItem(
  input: ProjectNavInput,
  warn: Warn = defaultWarn,
): ProjectNavItem | undefined {
  const links = new Map<string, string>();
  for (const project of input.localProjects) {
    links.set(project.id, localProjectLink(project, input.localDocIndex));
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

// 入口にリンクを足す。1 件だけのときは名前が出ないリンクになっているため、一覧に直してから足す。
export function addNavLinks(
  text: string,
  item: ProjectNavItem | undefined,
  links: readonly ProjectNavLink[],
): ProjectNavItem | undefined {
  if (links.length === 0) return item;
  const own = !item
    ? []
    : "items" in item
      ? item.items
      : [{ text: projectIdOfLink(item.link) ?? item.text, link: item.link }];
  return { text, items: [...own, ...links] };
}

function projectIdOfLink(link: string): string | undefined {
  return /\/projects\/([^/]+)\//.exec(link)?.[1];
}
