import { execFileSync } from "node:child_process";
import { gitEnvironment } from "../../../src/shared/git-environment.js";
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, expect, it } from "vitest";
import { rewriteSchemaModeline, schemaModelineRef } from "../../../src/shared/schema-modeline.js";
import { resolveModelineSchemaPath } from "../../../src/kata/yaml-schema-modeline.js";
import { migrateSchemaModelines } from "../../../src/migrations/migrate-schema-modelines.js";
const roots: string[] = [];
function root() {
  const dir = mkdtempSync(join(tmpdir(), "schema-modeline-"));
  roots.push(dir);
  return dir;
}
afterEach(() => {
  for (const dir of roots.splice(0)) rmSync(dir, { recursive: true, force: true });
});
it("rewrites actual templates for consumers, preserving custom refs and YAML bodies", () => {
  const dir = root();
  for (const name of ["pm-members", "pm-roles"]) {
    const template = readFileSync(`docs/ja/specdojo/templates/${name}-template.yaml`, "utf8");
    const out = rewriteSchemaModeline(template, join(dir, "nested/file.yaml"));
    expect(out.split("\n")[0]).toBe(
      `# yaml-language-server: $schema=https://docs.specdojo.org/schemas/v1/${name}.schema.yaml`,
    );
    expect(out.slice(out.indexOf("\n"))).toBe(template.slice(template.indexOf("\n")));
  }
  const custom = "# yaml-language-server: $schema=../custom.schema.yaml\nkey: value\n";
  expect(rewriteSchemaModeline(custom, join(dir, "a.yaml"))).toBe(custom);
});
it("keeps source references relative and resolves published URLs locally for CLI consumers", () => {
  const dir = root();
  mkdirSync(join(dir, "docs/specdojo/schemas/v1"), { recursive: true });
  writeFileSync(join(dir, "docs/specdojo/schemas/v1/job.schema.yaml"), "type: object\n");
  expect(schemaModelineRef(join(dir, "a.yaml"), "docs/specdojo/schemas/v1/job.schema.yaml")).toBe(
    "docs/specdojo/schemas/v1/job.schema.yaml",
  );
  expect(
    resolveModelineSchemaPath(
      dir,
      "a.yaml",
      "https://docs.specdojo.org/schemas/v1/job.schema.yaml",
    ),
  ).toBe("docs/specdojo/schemas/v1/job.schema.yaml");
});
it("migrates once, with a read-only preview and unchanged YAML data", () => {
  const dir = root();
  const path = join(dir, "a.yaml");
  const before =
    "# yaml-language-server: $schema=../../specdojo/schemas/v1/job.schema.yaml\r\nkey: value\r\n";
  writeFileSync(path, before);
  expect(migrateSchemaModelines(dir)).toEqual(["a.yaml"]);
  expect(readFileSync(path, "utf8")).toBe(before);
  expect(migrateSchemaModelines(dir, false)).toEqual(["a.yaml"]);
  expect(readFileSync(path, "utf8")).toContain(
    "https://docs.specdojo.org/schemas/v1/job.schema.yaml\r\nkey: value\r\n",
  );
  expect(migrateSchemaModelines(dir, false)).toEqual([]);
});

it("rewrites sibling CLI and worktree references, without editing embedded examples", () => {
  const dir = root();
  for (const ref of [
    "../../../specdojo-cli/docs/specdojo/schemas/v1/grade-result.schema.yaml",
    "../../../worktrees/cli-grade-parallel/docs/specdojo/schemas/v1/grade-result.schema.yaml",
  ]) {
    const body = `key: |\n  # yaml-language-server: $schema=${ref}\n`;
    const output = rewriteSchemaModeline(
      `# yaml-language-server: $schema=${ref}\n${body}`,
      join(dir, "a.yaml"),
    );
    expect(output).toBe(
      `# yaml-language-server: $schema=https://docs.specdojo.org/schemas/v1/grade-result.schema.yaml\n${body}`,
    );
  }
});

it("migrates only tracked files in a Git worktree", () => {
  const dir = root();
  const git = (...args: string[]) => execFileSync("git", args, { cwd: dir, env: gitEnvironment() });
  git("init", "-q");
  mkdirSync(join(dir, "tmp"));
  const before =
    "# yaml-language-server: $schema=../../specdojo/schemas/v1/job.schema.yaml\nkey: value\n";
  writeFileSync(join(dir, ".gitignore"), "tmp/\n");
  for (const name of ["tracked.yaml", "untracked.yaml", "tmp/ignored.yaml"])
    writeFileSync(join(dir, name), before);
  git("add", "tracked.yaml");
  expect(migrateSchemaModelines(dir)).toEqual(["tracked.yaml"]);
  expect(readFileSync(join(dir, "tracked.yaml"), "utf8")).toBe(before);
  expect(migrateSchemaModelines(dir, false)).toEqual(["tracked.yaml"]);
  expect(readFileSync(join(dir, "tracked.yaml"), "utf8")).not.toBe(before);
  for (const name of ["untracked.yaml", "tmp/ignored.yaml"])
    expect(readFileSync(join(dir, name), "utf8")).toBe(before);
});
