import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

const bin = fileURLToPath(
  new URL("../../../packages/docs-lint/bin/specdojo-docs-lint.js", import.meta.url),
);
let root: string;

function run(...args: string[]) {
  return spawnSync(process.execPath, [bin, ...args], { cwd: root, encoding: "utf8" });
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "specdojo-empty-targets-"));
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

describe.each([
  { name: "yaml-schema --modeline", args: ["yaml-schema", "--modeline"] },
  { name: "history-links", args: ["history-links"] },
])("$name without target files", ({ args }) => {
  it("fails with the default patterns", () => {
    const result = run(...args);

    expect(result.status).toBe(1);
    expect(result.stderr).toContain("対象のファイルがありません: docs/");
    expect(result.stderr).toContain("--allow-empty");
  });

  it("fails and names the given pattern", () => {
    const result = run(...args, "missing/**/*.x");

    expect(result.status).toBe(1);
    expect(result.stderr).toContain("missing/**/*.x");
  });

  it("passes only with --allow-empty", () => {
    const result = run(...args, "missing/**/*.x", "--allow-empty");

    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout).toContain("missing/**/*.x");
  });

  it("writes the message in English when output_locale is en", () => {
    mkdirSync(join(root, ".specdojo"));
    writeFileSync(
      join(root, ".specdojo/specdojo.config.json"),
      JSON.stringify({ version: 1, output_locale: "en", projects: {} }),
    );

    expect(run(...args).stderr).toContain("No target files matched: docs/");
  });
});
