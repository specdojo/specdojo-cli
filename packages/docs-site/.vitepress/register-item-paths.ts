import type { SidebarItem } from "./sidebar-config.js";

// 個票（controls/project-register/pjr-*.md）をサイドバーに 1 件ずつ並べるか（PJR-YYHB）。
//
// サイドバーは全ページの HTML に埋め込まれる。projects.specdojo.org では個票 1,565 件などへの
// リンク 1,891 本が個票のページの約 9 割（約 770 KB）を占め、成果物が 200 MB になって
// GitHub Pages の配置が打ち切られた。そのため `SPECDOJO_DOCS_SCOPE=projects` の組み立てでは、
// 個票を項目から外し、登録簿の一覧（pjr-index）と集計ビュー（pjr-views-by-*）への入口だけを残す。
// 個票のページ自体は組み立てて公開し、一覧・集計ビュー・wikilink・検索から開ける。
// 既定の組み立て（docs.specdojo.org・`/next/`）と docs:dev は今までどおり並べる。
// 実行記録を外す exec-record-paths.ts と同じく、サイドバーの項目だけを減らす。
const REGISTER_ITEM_LINK =
  /(^|\/)controls\/project-register\/pjr-(?!index(?:[.#?]|$))[^/]+?(?:\.md|\.html)?(?:[?#].*)?$/;

export const isRegisterItemLink = (link: string | undefined): boolean =>
  link !== undefined && REGISTER_ITEM_LINK.test(link.replace(/\\/g, "/"));

const REGISTER_GROUP_TEXT = "プロジェクト登録簿";

/**
 * projects の範囲で個票の項目を外す。それ以外の範囲では items をそのまま返す。
 * 「プロジェクト登録簿」の区画は、個票のページを開いたとき（項目に無いため自動では開かない）も
 * 一覧への入口が見えるよう開いたままにする。
 */
export function filterRegisterItems(items: SidebarItem[], projectsOnly: boolean): SidebarItem[] {
  if (!projectsOnly) return items;
  return items
    .filter((item) => !isRegisterItemLink(item.link))
    .map((item) => {
      if (!item.items) return item;
      const children = filterRegisterItems(item.items, projectsOnly);
      return item.text === REGISTER_GROUP_TEXT
        ? { ...item, items: children, collapsed: false }
        : { ...item, items: children };
    });
}
