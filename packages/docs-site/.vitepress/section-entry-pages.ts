import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import * as path from "node:path";
import type { SidebarItem } from "./sidebar-config.js";

// grade の結果（execution/grade/）と報告（execution/reports/）をサイドバーに 1 件ずつ並べるか（PJR-KTGQ）。
//
// YYHB で個票を外した後も、projects.specdojo.org の個票のページは約 200 KB で、サイドバーが
// 約 134 KB を占める。そのうち grade の結果 139 件・夜の報告 26 件などへのリンクが大半のため、
// `SPECDOJO_DOCS_SCOPE=projects` の組み立てでは、これらの区画を一覧のページへの入口 1 件にまとめる。
// 各ページ自体は組み立てて公開し、一覧のページ・wikilink・検索から開ける。
// 既定の組み立て（docs.specdojo.org・`/next/`）と docs:dev は今までどおり並べる。
// register-item-paths.ts と同じく、サイドバーの項目だけを減らす。

// 生成物の区画も、grade・報告だけでは個票のページが 100 KB 未満に届かなかったため同様にまとめる（PJR-KTGQ 2 回目）。
export const SECTION_ENTRY_DIRS = [
  "execution/grade",
  "execution/reports",
  "execution/generated",
  "schedule/generated",
  "010-deliverables-catalog/generated",
  "routines/generated",
  "jobs/generated",
] as const;

const SECTION_ENTRY_TITLES: Record<string, string> = {
  "execution/grade": "grade の結果",
  "execution/reports": "報告",
  "execution/generated": "実行の生成物",
  "schedule/generated": "schedule の生成物",
  "010-deliverables-catalog/generated": "成果物カタログの生成物",
  "routines/generated": "routines の生成物",
  "jobs/generated": "jobs の生成物",
};

const SECTION_ENTRY_TEXT = "一覧";
const SECTION_ENTRY_FILE = "index";

const sectionRoot = (link: string | undefined): string | undefined => {
  if (link === undefined) return undefined;
  const normalized = link.replace(/\\/g, "/");
  for (const dir of SECTION_ENTRY_DIRS) {
    const marker = `/${dir}/`;
    const at = normalized.indexOf(marker);
    if (at >= 0) return normalized.slice(0, at + marker.length);
    // 先頭に付かない相対表記（execution/grade/...）にも対応する。
    if (normalized.startsWith(`${dir}/`)) return `${dir}/`;
  }
  return undefined;
};

const leafLinks = (item: SidebarItem): (string | undefined)[] => {
  const own = item.link ? [item.link] : [];
  const children = (item.items ?? []).flatMap(leafLinks);
  return item.items ? [...own, ...children] : own;
};

const isEntryLink = (link: string | undefined): boolean =>
  link !== undefined && /\/index(?:\.md|\.html)?$/.test(link.replace(/[?#].*$/, ""));

/**
 * projects の範囲で、grade / reports の区画の項目を一覧のページへの入口 1 件にまとめる。
 * それ以外の範囲では items をそのまま返す。
 */
export function collapseSectionItems(items: SidebarItem[], projectsOnly: boolean): SidebarItem[] {
  if (!projectsOnly) return items;
  return items.map((item) => {
    if (!item.items || item.items.length === 0) return item;
    const links = leafLinks(item).filter((l): l is string => l !== undefined);
    const roots = new Set(links.map(sectionRoot));
    const [root] = [...roots];
    // 子孫のリンクがすべて同じ区画の下にある、いちばん上のグループをまとめる。
    if (links.length > 0 && roots.size === 1 && root !== undefined) {
      const entryLink = `${root}${SECTION_ENTRY_FILE}`;
      return {
        ...item,
        collapsed: false,
        items: [{ text: SECTION_ENTRY_TEXT, link: entryLink }],
      };
    }
    return { ...item, items: collapseSectionItems(item.items, projectsOnly) };
  });
}

export { isEntryLink as isSectionEntryLink };

const LISTED_EXTENSIONS = new Set([".md"]);

function listPages(dir: string, base: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...listPages(full, base));
    } else if (
      LISTED_EXTENSIONS.has(path.extname(entry.name)) &&
      entry.name !== `${SECTION_ENTRY_FILE}.md`
    ) {
      out.push(path.relative(base, full).split(path.sep).join("/"));
    }
  }
  return out.sort();
}

function heading(file: string, fallback: string): string {
  try {
    return /^# (.+)$/m.exec(readFileSync(file, "utf8"))?.[1].trim() ?? fallback;
  } catch {
    return fallback;
  }
}

/**
 * projects の範囲のステージングに、まとめた区画の一覧のページ（index.md）を作る。
 * 利用リポジトリに同じ index.md があるときは作らない。戻り値は workspace からの相対パスと内容。
 */
export function writeSectionEntryPages(
  workspaceRoot: string,
  stagingRoot: string,
  projectDirs: string[],
): Map<string, string> {
  const generated = new Map<string, string>();
  for (const projectDir of projectDirs) {
    for (const section of SECTION_ENTRY_DIRS) {
      const relativeDir = path.join(projectDir, ...section.split("/"));
      const stagedDir = path.join(stagingRoot, relativeDir);
      if (!existsSync(stagedDir)) continue;
      const relativeIndex = path.join(relativeDir, `${SECTION_ENTRY_FILE}.md`);
      if (existsSync(path.join(workspaceRoot, relativeIndex))) continue;
      const pages = listPages(stagedDir, stagedDir);
      const lines = [
        `# ${SECTION_ENTRY_TITLES[section]}の一覧`,
        "",
        "サイドバーには 1 件ずつ並べていません。@specdojo/docs-site が用意した一覧のページです。",
        "",
        "## 1. ページ",
        "",
        ...(pages.length === 0
          ? ["- （ページはありません）"]
          : pages.map(
              (page) =>
                `- [${heading(path.join(stagedDir, page), page)}](./${page.replace(/\.md$/, "")})`,
            )),
        "",
      ];
      const content = lines.join("\n");
      generated.set(relativeIndex, content);
      mkdirSync(path.dirname(path.join(stagingRoot, relativeIndex)), { recursive: true });
      writeFileSync(path.join(stagingRoot, relativeIndex), content, "utf8");
    }
  }
  return generated;
}
