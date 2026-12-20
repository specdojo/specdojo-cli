import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  buildSpecdojoSidebarItems,
  PROJECTS_SEGMENT_TEXT,
} from "../../../packages/docs-site/.vitepress/sidebar-config.js";

describe("PROJECTS_SEGMENT_TEXT", () => {
  it.each(["050-impact-analysis", "020-impact-analysis"])("shows %s as 影響調査", (segment) => {
    expect(PROJECTS_SEGMENT_TEXT[segment]).toBe("影響調査");
  });
});

describe("specdojo sidebar guide and reference menus", () => {
  const specdojoDir = path.join(process.cwd(), "docs", "ja", "specdojo");
  const menus = buildSpecdojoSidebarItems(specdojoDir);
  const itemsOf = (text: string) => menus.find((item) => item.text === text)?.items ?? [];

  it("splits guides into 型で作る, 流を選ぶ, and 技で回す in this order", () => {
    expect(itemsOf("ガイド").map((item) => item.text)).toEqual([
      "はじめに",
      "型で作る",
      "流を選ぶ",
      "技で回す",
      "付録",
    ]);
  });

  it("places the ryu guide only in 流を選ぶ", () => {
    const groups = itemsOf("ガイド").filter((group) =>
      group.items?.some((item) => item.link === "/ja/specdojo/guides/ryu-guide"),
    );
    expect(groups.map((group) => group.text)).toEqual(["流を選ぶ"]);
  });

  it("lists the approach reference with its H1", () => {
    const item = itemsOf("リファレンス").find(
      ({ link }) => link === "/ja/specdojo/references/approach-reference",
    );
    const file = path.join(specdojoDir, "references", "approach-reference.md");
    expect(existsSync(file)).toBe(true);
    expect(item?.text).toBe(readFileSync(file, "utf8").match(/^# (.+)$/m)?.[1]);
  });

  it("lists the command reference entry and every group file with its H1", () => {
    const files = readdirSync(path.join(specdojoDir, "references"))
      .filter((name) => /^command-reference(-[a-z]+)?\.md$/.test(name))
      .map((name) => name.replace(/\.md$/, ""));
    expect(files.length).toBeGreaterThan(1);
    for (const id of files) {
      const item = itemsOf("リファレンス").find(
        ({ link }) => link === `/ja/specdojo/references/${id}`,
      );
      const file = path.join(specdojoDir, "references", `${id}.md`);
      expect(item?.text).toBe(readFileSync(file, "utf8").match(/^# (.+)$/m)?.[1]);
    }
  });
});
