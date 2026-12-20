import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";
import { publishSchemaAssets } from "../../../packages/docs-site/.vitepress/schema-assets.js";
it("publishes stable schemas including relative refs and excludes next", () => {
  const root = mkdtempSync(join(tmpdir(), "schema-assets-"));
  try {
    const source = join(root, "docs/specdojo/schemas/v1");
    const out = join(root, "dist");
    mkdirSync(source, { recursive: true });
    writeFileSync(join(source, "job.schema.yaml"), "$ref: common.schema.yaml\n");
    writeFileSync(join(source, "common.schema.yaml"), "type: object\n");
    publishSchemaAssets(root, out, "stable");
    expect(readFileSync(join(out, "schemas/v1/common.schema.yaml"), "utf8")).toBe("type: object\n");
    publishSchemaAssets(root, out, "next");
    expect(existsSync(join(out, "schemas"))).toBe(false);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
