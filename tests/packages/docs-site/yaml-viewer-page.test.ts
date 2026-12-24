import { describe, expect, it } from "vitest";
import { isYamlViewerPage } from "../../../packages/docs-site/.vitepress/yaml-viewer-page.js";
import { renderYamlPage } from "../../../src/docs/yaml-pages.js";
import { OUTPUT_LOCALES } from "../../../src/shared/output-locale.js";

describe("isYamlViewerPage", () => {
  it.each(OUTPUT_LOCALES)("recognizes a display page written in %s", (locale) => {
    const page = renderYamlPage("docs/ja/dct-shop-sales.yaml", "id: dct-shop-sales\n", locale);

    expect(isYamlViewerPage(page)).toBe(true);
  });

  it("does not match a page made by catalog build", () => {
    expect(isYamlViewerPage("# 成果物カタログ: shop\n")).toBe(false);
  });
});
