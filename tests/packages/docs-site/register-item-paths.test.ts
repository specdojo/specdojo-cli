import { describe, expect, it } from "vitest";
import {
  filterRegisterItems,
  isRegisterItemLink,
} from "../../../packages/docs-site/.vitepress/register-item-paths.js";
import type { SidebarItem } from "../../../packages/docs-site/.vitepress/sidebar-config.js";

const base = "/ja/projects/prj-0001/controls/project-register";
const tree = (): SidebarItem[] => [
  {
    text: "プロジェクト登録簿",
    collapsed: true,
    items: [
      { text: "登録簿", link: `${base}/pjr-index` },
      { text: "集計", link: `${base}/generated/pjr-views-by-status` },
      { text: "PJR-AAAA", link: `${base}/pjr-aaaa-topic` },
      { text: "PJR-BBBB", link: `${base}/pjr-bbbb-topic.html` },
    ],
  },
];

describe("register item links", () => {
  it.each([
    [`${base}/pjr-aaaa-topic`, true],
    [`${base}/pjr-aaaa-topic.md`, true],
    [`${base}/pjr-aaaa-topic.html#x`, true],
    [`${base}/pjr-index`, false],
    [`${base}/pjr-index.md`, false],
    [`${base}/generated/pjr-views-by-status`, false],
    ["/ja/projects/prj-0001/prj-overview", false],
  ])("classifies %s", (link, expected) => {
    expect(isRegisterItemLink(link)).toBe(expected);
  });

  it("projects: drops items, keeps index and views, keeps the group open", () => {
    const [group] = filterRegisterItems(tree(), true);
    expect(group.collapsed).toBe(false);
    expect(group.items?.map((i: SidebarItem) => i.link)).toEqual([
      `${base}/pjr-index`,
      `${base}/generated/pjr-views-by-status`,
    ]);
  });

  it("default scope: keeps every item", () => {
    const [group] = filterRegisterItems(tree(), false);
    expect(group.collapsed).toBe(true);
    expect(group.items).toHaveLength(4);
  });
});
