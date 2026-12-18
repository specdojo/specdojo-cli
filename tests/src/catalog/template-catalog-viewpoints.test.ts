import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { load } from "../../../src/shared/yaml.js";
import { validateDctDoc } from "../../../src/catalog/build.js";
import { loadCatalogViewpoints } from "../../../src/catalog/viewpoints-check.js";
import type { DctDoc } from "../../../src/catalog/types.js";

// 雛形のカタログ（dct-*-template.yaml）の done_criteria が、共通の観点定義で成果物の採点に
// 使える観点だけを指していることを確かめる（PJR-CW4R）。雛形から作るカタログが
// catalog validate の観点の検査で止まらないようにする。
describe("雛形のカタログの done_criteria 観点", () => {
  it("共通の観点定義に存在し、成果物の採点に使える観点だけを指す", () => {
    const templatesDir = join(process.cwd(), "docs/ja/specdojo/templates");
    const { viewpoints } = loadCatalogViewpoints(undefined, process.cwd());
    const problems = readdirSync(templatesDir)
      .filter((name) => /^dct-.*-template\.yaml$/.test(name))
      .flatMap((name) =>
        validateDctDoc(
          load(readFileSync(join(templatesDir, name), "utf8")) as DctDoc,
          name,
          undefined,
          undefined,
          undefined,
          viewpoints,
        ).errors.filter((error) => error.includes("done_criteria viewpoint")),
      );

    expect(viewpoints).toBeDefined();
    expect(problems).toEqual([]);
  });
});
