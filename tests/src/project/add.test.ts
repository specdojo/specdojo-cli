import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Command } from "commander";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { defaultProjectEntry } from "../../../src/init/project-files.js";
import { planProjectAdd, runProjectAdd, type ProjectAddOptions } from "../../../src/project/add.js";
import { registerProjectAddCommand } from "../../../src/project/command.js";
import { loadConfig } from "../../../src/shared/specdojo-config.js";
import { buildValidator, formatErrors } from "../../helpers/schema.js";

// 設定だけで決まる検査と書き方。リポジトリとブランチの検査は project-setup.integration.test.ts で確かめる。

let base: string;
let root: string;
let configPath: string;

function writeConfig(config: unknown): void {
  writeFileSync(configPath, `${JSON.stringify(config, null, 2)}\n`);
}

function existing(extra: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    version: 1,
    current_project: "prj-0001",
    output_locale: "en",
    projects: { "prj-0001": { base_path: "docs/ja/projects/prj-0001" } },
    ...extra,
  };
}

beforeEach(() => {
  base = realpathSync(mkdtempSync(join(tmpdir(), "specdojo-project-add-")));
  root = join(base, "app-specdojo");
  configPath = join(root, ".specdojo/specdojo.config.json");
  mkdirSync(join(root, ".specdojo"), { recursive: true });
  writeConfig(existing());
});

afterEach(() => {
  vi.restoreAllMocks();
  rmSync(base, { recursive: true, force: true });
});

describe("planProjectAdd", () => {
  it("uses the same places as config init and keeps the rest of the file", () => {
    const original = readFileSync(configPath, "utf8");

    const plan = planProjectAdd(root, { project: "prj-0002", name: "Second" });

    const { name, ...entry } = plan.entry;
    expect(name).toBe("Second");
    expect(entry).toEqual(
      defaultProjectEntry("prj-0002", {
        register: true,
        catalog: false,
        exec: false,
        worktreeBase: "../app-specdojo-worktrees",
        timeZone: plan.entry.run?.register_date_timezone,
      }),
    );
    const written = JSON.parse(plan.content) as { projects: Record<string, unknown> };
    expect(written).toEqual({
      ...existing(),
      projects: { ...(existing().projects as object), "prj-0002": plan.entry },
    });
    // 足した project の前までは、元の文字のまま残る。
    const kept = original.slice(0, original.indexOf('"prj-0001": {') + '"prj-0001": {'.length);
    expect(plan.content.startsWith(kept)).toBe(true);
    const validate = buildValidator("docs/specdojo/schemas/v1/specdojo-config.schema.yaml");
    expect(validate(written), formatErrors(validate.errors)).toBe(true);
  });

  it("adds to an empty projects", () => {
    writeConfig(existing({ current_project: undefined, projects: {} }));

    const plan = planProjectAdd(root, { project: "prj-0001", name: "First" });

    expect(Object.keys((JSON.parse(plan.content) as { projects: object }).projects)).toEqual([
      "prj-0001",
    ]);
  });

  it.each([
    [undefined, undefined],
    [false, { enabled: false }],
    [true, { enabled: true }],
    ["origin", { enabled: true }],
    ["upstream", { enabled: true, remote: "upstream" }],
  ])("writes the answer about sync only when it is given (%s)", (sync, expected) => {
    const plan = planProjectAdd(root, { project: "prj-0002", name: "Second", sync });

    expect(plan.entry.sync).toEqual(expected);
    expect("sync" in plan.entry).toBe(sync !== undefined);
    const validate = buildValidator("docs/specdojo/schemas/v1/specdojo-config.schema.yaml");
    expect(validate(JSON.parse(plan.content)), formatErrors(validate.errors)).toBe(true);
  });

  it.each([
    [[], undefined],
    [["--no-sync"], { enabled: false }],
    [["--sync"], { enabled: true }],
    [["--sync", "upstream"], { enabled: true, remote: "upstream" }],
  ])("reads --sync and --no-sync from the command line (%j)", async (flags, expected) => {
    const output: string[] = [];
    vi.spyOn(process.stdout, "write").mockImplementation((chunk) => {
      output.push(String(chunk));
      return true;
    });
    const cwd = process.cwd();
    process.chdir(root);
    try {
      const program = new Command().exitOverride();
      registerProjectAddCommand(program);
      await program.parseAsync(
        ["add", "--project", "prj-0002", "--name", "Second", "--dry-run", ...flags],
        { from: "user" },
      );
    } finally {
      process.chdir(cwd);
    }

    const shown = /^\{\n[\s\S]*?\n\}$/mu.exec(output.join(""))![0];
    const planned = JSON.parse(shown) as { "prj-0002": { sync?: unknown } };
    expect(planned["prj-0002"].sync).toEqual(expected);
  });

  it("does not write the local overrides into the shared config", () => {
    mkdirSync(join(base, "other"));
    writeConfig(existing({ external_projects: { other: { path: "../other", project_id: "x" } } }));
    mkdirSync(join(base, "moved"));
    writeFileSync(
      join(root, ".specdojo/specdojo.local.config.json"),
      JSON.stringify({ version: 1, external_projects: { other: { path: "../moved" } } }),
    );

    const plan = planProjectAdd(root, { project: "prj-0002", name: "Second" });

    expect(plan.content).toContain('"path": "../other"');
    expect(plan.content).not.toContain("../moved");
  });

  const rejected: Array<[ProjectAddOptions, RegExp]> = [
    [{ project: "prj-0001", name: "Again" }, /already in the config/],
    [{ project: "second", name: "Second" }, /second/],
    [{ project: "prj-0002", name: " " }, /name/i],
    [{ project: "prj-0002", name: "Second", repo: ["app1"] }, /Invalid --repo: app1/],
    [
      { project: "prj-0002", name: "Second", repo: ["app1=../a", "app1=../b"] },
      /names the same repository twice: app1/,
    ],
    [{ project: "prj-0002", name: "Second", repoBranch: ["app1=develop"] }, /no --repo for it/],
    [{ project: "prj-0002", name: "Second", repo: ["app1=/abs"] }, /must be relative/],
    [{ project: "prj-0002", name: "Second", repo: ["app1=../none"] }, /does not exist: \.\.\/none/],
  ];

  it.each(rejected)("stops before writing for %o", (options, message) => {
    const original = readFileSync(configPath, "utf8");

    expect(() => runProjectAdd(root, options)).toThrow(message);

    expect(readFileSync(configPath, "utf8")).toBe(original);
  });

  it("stops when the ID is an alias of an external project", () => {
    mkdirSync(join(base, "other"));
    writeConfig(
      existing({ external_projects: { "prj-0002": { path: "../other", project_id: "prj-0009" } } }),
    );

    expect(() => planProjectAdd(root, { project: "prj-0002", name: "Second" })).toThrow(
      /alias in external_projects/,
    );
  });

  it("warns about the same ID in a declared external repository only", () => {
    mkdirSync(join(base, "other/.specdojo"), { recursive: true });
    writeFileSync(
      join(base, "other/.specdojo/specdojo.config.json"),
      JSON.stringify({ version: 1, projects: { "prj-0003": {}, "prj-0009": {} } }),
    );
    mkdirSync(join(base, "bare"));
    writeConfig(
      existing({
        external_projects: {
          other: { path: "../other", project_id: "prj-0009" },
          bare: { path: "../bare", project_id: "prj-0005" },
        },
      }),
    );
    const plan = (project: string) => planProjectAdd(root, { project, name: "New" });

    expect(plan("prj-0009").warnings).toEqual([expect.stringContaining("external_projects.other")]);
    // 宣言した project_id のほかに、先の設定にある project も比べる。
    expect(plan("prj-0003").warnings).toEqual([expect.stringContaining("Refs: prj-0003:PJR-XXXX")]);
    expect(plan("prj-0005").warnings).toEqual([expect.stringContaining("external_projects.bare")]);
    expect(plan("prj-0002").warnings).toEqual([]);
    expect(plan("prj-0002").notes).toEqual([expect.stringContaining("external_projects.bare")]);
  });
});

describe("runProjectAdd", () => {
  it("writes nothing with dryRun and shows the planned entry", () => {
    const original = readFileSync(configPath, "utf8");
    const output: string[] = [];
    vi.spyOn(process.stdout, "write").mockImplementation((chunk) => {
      output.push(String(chunk));
      return true;
    });

    runProjectAdd(root, { project: "prj-0002", name: "Second", dryRun: true });

    expect(output.join("")).toContain('"base_path": "docs/ja/projects/prj-0002"');
    expect(output.join("")).toContain("[dry-run]");
    expect(readFileSync(configPath, "utf8")).toBe(original);
    expect(() => readFileSync(join(root, ".gitignore"))).toThrow();
  });

  it("writes a config that loads", () => {
    vi.spyOn(process.stdout, "write").mockReturnValue(true);

    runProjectAdd(root, { project: "prj-0002", name: "Second" });

    expect(Object.keys(loadConfig(root).config!.projects)).toEqual(["prj-0001", "prj-0002"]);
  });
});
