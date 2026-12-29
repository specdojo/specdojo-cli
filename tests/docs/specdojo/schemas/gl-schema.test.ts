import { readdirSync, readFileSync } from "node:fs";
import { load } from "js-yaml";
import { describe, expect, it } from "vitest";
import { buildValidator, formatErrors } from "../../../helpers/schema.js";

const validate = buildValidator("docs/specdojo/schemas/v1/gl.schema.yaml");
const PRODUCT_GLOSSARIES = "docs/ja/product/010-business-specs/060-glossary";

const bundled = [
  "docs/ja/specdojo/samples/gl-sample.yaml",
  "docs/en/specdojo/samples/gl-sample.yaml",
  ...readdirSync(PRODUCT_GLOSSARIES)
    .filter((name) => name.endsWith(".yaml"))
    .map((name) => `${PRODUCT_GLOSSARIES}/${name}`),
];

function read(path: string): Record<string, unknown> {
  return load(readFileSync(path, "utf8")) as Record<string, unknown>;
}

describe("gl.schema.yaml", () => {
  it.each(bundled)("accepts the bundled glossary %s", (path) => {
    expect(validate(read(path)), formatErrors(validate.errors)).toBe(true);
  });

  it("rejects a glossary without status and names the missing field", () => {
    const document = read("docs/en/specdojo/samples/gl-sample.yaml");
    delete document.status;

    expect(validate(document)).toBe(false);
    expect(validate.errors).toEqual([
      expect.objectContaining({ keyword: "required", params: { missingProperty: "status" } }),
    ]);
  });
});
