import Ajv2020Module from "ajv/dist/2020.js";
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { load } from "../../../src/shared/yaml.js";
import { parseRepoPathMapping, rewriteRepoPath } from "../../../src/catalog/rewrite-repo-paths.js";
import { resolveBasePath, resolveDeliverablePath } from "../../../src/catalog/paths.js";

const schema = load(readFileSync("docs/specdojo/schemas/v1/dct.schema.yaml", "utf8")) as object;
const validate = new Ajv2020Module.default({ strict: false }).compile(schema);
function catalog(base: string, group = "nested", path = "sample.md") {
  return {
    id: "prj-0001:dct-test",
    type: "project",
    status: "draft",
    title: "Test",
    rulebook: "none",
    project_id: "prj-0001",
    domain: "test",
    base_path: base,
    groups: [
      {
        name: "Test",
        base_path: group,
        deliverables: [
          {
            local_id: "sample",
            name: "Sample",
            kind: "control",
            overview: "Sample",
            path,
          },
        ],
      },
    ],
  };
}
it.each(["cli", "app1", "my-repo", "123"])(
  "accepts paths written by the CLI for repository %s",
  (repo) => {
    const result = rewriteRepoPath("/docs/ja/product/030-architecture", [
      parseRepoPathMapping(`docs/ja/product=${repo}`),
    ]);
    expect(result.kind).toBe("rewritten");
    if (result.kind !== "rewritten") throw new Error("Expected a rewritten path");
    expect(validate(catalog(result.value)), JSON.stringify(validate.errors)).toBe(true);
    const qualified = `${repo}:docs/spec.md`;
    expect(
      validate(catalog("/docs", `${repo}:docs`, qualified)),
      JSON.stringify(validate.errors),
    ).toBe(true);
    expect(resolveBasePath("/docs", `${repo}:docs`)).toBe(`${repo}:docs`);
    expect(resolveDeliverablePath("/docs", qualified)).toBe(qualified);
    expect(resolveDeliverablePath(resolveBasePath(result.value, "nested"), "sample.md")).toBe(
      `${result.value}/nested/sample.md`,
    );
  },
);
it.each(["/docs/ja/projects/prj-0001", "cli:."])("preserves existing root paths: %s", (base) => {
  expect(validate(catalog(base)), JSON.stringify(validate.errors)).toBe(true);
});
it.each(["docs/relative", "Bad:docs", "bad_name:docs", "cli:docs with space", "cli:", ""])(
  "rejects invalid catalog roots: %s",
  (base) => {
    expect(validate(catalog(base))).toBe(false);
  },
);
