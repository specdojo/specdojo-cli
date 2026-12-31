import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

const LINK = "[ordinary](./file.md)\n";
let root: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "history-links-targets-"));
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

function write(path: string, content: string): void {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), content);
}

function writeConfig(config: unknown): void {
  write(".specdojo/specdojo.config.json", JSON.stringify(config));
}

function check(...args: string[]) {
  return spawnSync(
    process.execPath,
    [resolve("packages/docs-lint/bin/specdojo-docs-lint.js"), "history-links", ...args],
    { cwd: root, encoding: "utf8" },
  );
}

const ticket = (projectDir: string): string => `${projectDir}/controls/project-register/pjr-a.md`;

describe("history-links default targets", () => {
  it("checks every kind of history file under a base_path in docs/en", () => {
    const base = "docs/en/projects/prj-0002";
    writeConfig({ version: 1, projects: { "prj-0002": { base_path: base } } });
    const files = [
      ticket(base),
      `${base}/exec/plans/a.md`,
      `${base}/exec/results/a.md`,
      `${base}/execution/runs/register/PJR-A/run-1/plan.md`,
      `${base}/execution/runs/register/PJR-A/run-1/result.md`,
    ];
    for (const file of files) write(file, LINK);
    write(`${base}/controls/project-register/pjr-index.md`, LINK);

    const result = check();

    expect(result.status).toBe(1);
    for (const file of files) expect(result.stderr).toContain(`${file}:1:1`);
    expect(result.stderr).not.toContain("pjr-index.md");
  });

  it("checks projects in docs/ja and docs/en of one config, and undeclared ones in docs/ja", () => {
    writeConfig({
      version: 1,
      projects: {
        "prj-0001": { base_path: "docs/ja/projects/prj-0001" },
        "prj-0002": { base_path: "./docs/en/projects/prj-0002/" },
      },
    });
    const checked = [
      ticket("docs/ja/projects/prj-0001"),
      ticket("docs/en/projects/prj-0002"),
      ticket("docs/ja/projects/prj-0009"),
    ];
    const undeclaredInEnglish = ticket("docs/en/projects/prj-0009");
    for (const file of [...checked, undeclaredInEnglish]) write(file, LINK);

    const { stderr } = check();

    // Each file is reported once.
    for (const file of checked) expect(stderr.split(`${file}: invalid`)).toHaveLength(2);
    expect(stderr).not.toContain(undeclaredInEnglish);
  });

  it.each([
    { name: "missing", config: undefined },
    { name: "broken", config: "{" },
    { name: "without projects", config: "{}" },
    {
      name: "without a usable base_path",
      config: JSON.stringify({
        projects: { a: { base_path: "." }, b: { base_path: "../x" }, c: { base_path: 1 }, d: null },
      }),
    },
  ])("checks only docs/ja/projects when the config is $name", ({ config }) => {
    if (config !== undefined) write(".specdojo/specdojo.config.json", config);
    write(ticket("docs/ja/projects/prj-0001"), LINK);
    write(ticket("docs/en/projects/prj-0002"), LINK);

    const { stderr } = check();

    expect(stderr).toContain("docs/ja/projects/prj-0001");
    expect(stderr).not.toContain("docs/en/projects/prj-0002");
  });

  it("checks changed files without inspecting unrelated invalid tickets", () => {
    const changed = ticket("docs/ja/projects/prj-0001");
    const unrelated = ticket("docs/ja/projects/prj-0002");
    write(changed, "# Valid\n");
    write(unrelated, LINK);

    expect(check("--allow-empty", "--data", changed).status).toBe(0);
    expect(check("--allow-empty", "--data", "deleted.md").status).toBe(0);
    write(changed, LINK);
    const result = check("--allow-empty", "--data", changed);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain(changed);
    expect(result.stderr).not.toContain(unrelated);
  });

  it("checks only the given patterns", () => {
    writeConfig({ version: 1, projects: { "prj-0002": { base_path: "docs/en/projects/x" } } });
    write(ticket("docs/en/projects/x"), LINK);
    write("docs/other.md", "# Other\n");

    const result = check("docs/other.md");

    expect(result.status).toBe(0);
    expect(result.stdout).toBe("docs/other.md: valid\n");
  });
});
