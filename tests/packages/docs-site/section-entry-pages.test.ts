import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import * as path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  collapseSectionItems,
  writeSectionEntryPages,
} from "../../../packages/docs-site/.vitepress/section-entry-pages.js";
import type { SidebarItem } from "../../../packages/docs-site/.vitepress/sidebar-config.js";

const exec = "/ja/projects/prj-0001/execution";
const tree = (): SidebarItem[] => [
  {
    text: "実行",
    items: [
      { text: "ダッシュボード", link: `${exec}/generated/dashboard` },
      {
        text: "grade",
        collapsed: true,
        items: [
          {
            text: "results",
            items: [
              { text: "A", link: `${exec}/grade/results/a` },
              { text: "B", link: `${exec}/grade/results/b` },
            ],
          },
        ],
      },
      {
        text: "reports",
        items: [
          {
            text: "night-orchestrator",
            items: [{ text: "N", link: `${exec}/reports/night-orchestrator/n` }],
          },
        ],
      },
    ],
  },
];

describe("collapseSectionItems", () => {
  it("projects: collapses grade and reports to one entry each", () => {
    const [root] = collapseSectionItems(tree(), true);
    const [dashboard, grade, reports] = root.items as SidebarItem[];
    expect(dashboard.link).toBe(`${exec}/generated/dashboard`);
    expect(grade.items).toEqual([{ text: "一覧", link: `${exec}/grade/index` }]);
    expect(reports.items).toEqual([{ text: "一覧", link: `${exec}/reports/index` }]);
  });

  it("projects: collapses generated sections to one entry", () => {
    const [root] = collapseSectionItems(
      [
        {
          text: "schedule",
          items: [
            { text: "G", link: "/ja/projects/prj-0001/schedule/generated/gantt" },
            { text: "H", link: "/ja/projects/prj-0001/schedule/generated/x/h" },
          ],
        },
      ],
      true,
    );
    expect(root.items).toEqual([
      { text: "一覧", link: "/ja/projects/prj-0001/schedule/generated/index" },
    ]);
  });

  it("default scope: unchanged", () => {
    const original = tree();
    expect(collapseSectionItems(original, false)).toBe(original);
  });
});

describe("writeSectionEntryPages", () => {
  const dirs: string[] = [];
  afterEach(() => {
    for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
  });

  it("writes an index listing every page under the section", () => {
    const root = mkdtempSync(path.join(tmpdir(), "section-entry-"));
    dirs.push(root);
    const staging = path.join(root, "staging");
    const reportDir = path.join(staging, "docs/ja/projects/p/execution/reports/night");
    mkdirSync(reportDir, { recursive: true });
    writeFileSync(path.join(reportDir, "n1.md"), "# 夜の報告 1\n", "utf8");
    const generated = writeSectionEntryPages(root, staging, ["docs/ja/projects/p"]);
    const index = path.join(staging, "docs/ja/projects/p/execution/reports/index.md");
    // 鍵は OS の区切りの相対パス（開発中の復元で path.relative の値と突き合わせるため）。
    expect([...generated.keys()]).toEqual([
      path.join("docs/ja/projects/p/execution/reports/index.md"),
    ]);
    expect(readFileSync(index, "utf8")).toContain("[夜の報告 1](./night/n1)");
  });

  it("writes an index for every generated section", () => {
    const root = mkdtempSync(path.join(tmpdir(), "section-entry-"));
    dirs.push(root);
    const staging = path.join(root, "staging");
    const sections = [
      "execution/generated",
      "schedule/generated",
      "010-deliverables-catalog/generated",
      "routines/generated",
      "jobs/generated",
    ];
    for (const s of sections) {
      const d = path.join(staging, "docs/ja/projects/p", s);
      mkdirSync(d, { recursive: true });
      writeFileSync(path.join(d, "a.md"), "# A\n", "utf8");
    }
    const generated = writeSectionEntryPages(root, staging, ["docs/ja/projects/p"]);
    expect([...generated.keys()].sort()).toEqual(
      sections.map((s) => path.join(`docs/ja/projects/p/${s}/index.md`)).sort(),
    );
    for (const content of generated.values()) expect(content).toContain("[A](./a)");
  });
});
