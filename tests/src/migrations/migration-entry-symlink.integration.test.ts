import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { pathToFileURL } from "node:url";
import { join, resolve } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { gitEnvironment } from "../../../src/shared/git-environment.js";
import { isMainModule } from "../../../src/shared/is-main-module.js";

const sourceRoot = resolve(import.meta.dirname, "../../..");
const tsxUrl = pathToFileURL(createRequire(join(sourceRoot, "package.json")).resolve("tsx")).href;
const ENTRIES = [
  "migrate-records",
  "migrate-run-records",
  "migrate-record-layout",
  "migrate-trial-records",
];

const roots: string[] = [];
afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

function repository(): string {
  const root = realpathSync(mkdtempSync(join(tmpdir(), "specdojo-migrate-symlink-")));
  roots.push(root);
  spawnSync("git", ["init", "-q"], { cwd: root, env: gitEnvironment() });
  mkdirSync(join(root, ".specdojo"), { recursive: true });
  writeFileSync(
    join(root, ".specdojo/specdojo.config.json"),
    JSON.stringify({
      version: 1,
      current_project: "sample",
      projects: {
        sample: {
          base_path: "docs/sample",
          project_register_path: "controls/project-register",
          schedule_path: "schedule",
          execution_path: "execution",
        },
      },
    }),
  );
  mkdirSync(join(root, "docs/sample/execution"), { recursive: true });
  return root;
}

function run(script: string, cwd: string) {
  const result = spawnSync(
    process.execPath,
    ["--import", tsxUrl, script, "--project", "sample", "--dry-run"],
    { cwd, encoding: "utf8", env: gitEnvironment() },
  );
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}

function describeRun(label: string, r: { status: number | null; stderr: string }): string {
  return `${label}: status=${r.status} stderr=${r.stderr}`;
}

describe("migration entries started through a symlink", () => {
  it.each(ENTRIES)("%s reports the same through a symlink as from the real path", (name) => {
    const root = repository();
    const real = join(sourceRoot, "src/migrations", `${name}.ts`);
    const link = join(root, `${name}-link.ts`);
    symlinkSync(real, link);
    const direct = run(real, root);
    const viaLink = run(link, root);
    expect(direct.status, describeRun("direct", direct)).toBe(0);
    expect(direct.stdout.trim()).not.toBe("");
    expect(viaLink.status, describeRun("viaLink", viaLink)).toBe(0);
    expect(viaLink.stdout.trim()).not.toBe("");
    const normalize = (text: string) =>
      text.split(real).join("<ENTRY>").split(link).join("<ENTRY>");
    expect(normalize(viaLink.stdout)).toBe(normalize(direct.stdout));
  });

  it("does not report as the main module when the module is only imported", () => {
    const other = join(sourceRoot, "src/migrations/migrate-records.ts");
    expect(isMainModule(import.meta.url, other)).toBe(false);
    expect(isMainModule(import.meta.url, undefined)).toBe(false);
    expect(isMainModule(import.meta.url, import.meta.filename)).toBe(true);
  });
});
