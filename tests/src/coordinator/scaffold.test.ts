import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  coordinatorBasePath,
  coordinatorCodexRulesPath,
  coordinatorLaunchScript,
} from "../../../src/coordinator/scaffold-files.js";
import {
  planCoordinatorScaffold,
  runCoordinatorScaffold,
  type CoordinatorScaffoldOptions,
} from "../../../src/coordinator/scaffold.js";
import { orchestratorGreetingAllowed } from "../../../src/orchestrator/greeting.js";
import { readDistributedFiles } from "../../../src/shared/distributed-files.js";
import { specdojoPackageRootDir } from "../../../src/shared/package-paths.js";
import { loadConfig } from "../../../src/shared/specdojo-config.js";
import { distributedFilesStatus } from "../../../src/update/distributed-status.js";
import { runUpdate } from "../../../src/update/run.js";
import { buildValidator, formatErrors } from "../../helpers/schema.js";

const SKILL = ".agents/skills/coordinator-orchestrator/SKILL.md";
const SETTINGS = ".specdojo/claude/settings.coordinator.json";
const CONFIG = ".specdojo/specdojo.config.json";
const BASE = "docs/ja/projects/prj-0000";
const PLAYBOOK = `${BASE}/030-project-management/pm-orchestrator-playbook.md`;
const packageRoot = specdojoPackageRootDir();

type Settings = { permissions: { allow: string[]; deny: string[] } };

let base: string;
let root: string;
let output: string;

function read(relPath: string, from = root): string {
  return readFileSync(join(from, relPath), "utf8");
}

function write(relPath: string, content: string, to = root): void {
  mkdirSync(dirname(join(to, relPath)), { recursive: true });
  writeFileSync(join(to, relPath), content);
}

function writeConfig(config: Record<string, unknown>, to = root): void {
  write(CONFIG, `${JSON.stringify({ version: 1, ...config }, null, 2)}\n`, to);
}

function projects(extra: Record<string, Record<string, unknown>> = {}): Record<string, unknown> {
  return Object.fromEntries(
    ["prj-0000", "prj-0001", "prj-0002"].map((id) => [
      id,
      { base_path: `docs/ja/projects/${id}`, ...extra[id] },
    ]),
  );
}

/** リポジトリのすべてのファイルと中身。何も書いていないことを比べる。 */
function snapshot(): Record<string, string> {
  return Object.fromEntries(
    readdirSync(root, { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => join(entry.parentPath, entry.name))
      .sort()
      .map((path) => [path, readFileSync(path, "utf8")]),
  );
}

const scaffold = (options: CoordinatorScaffoldOptions = {}): Promise<void> =>
  runCoordinatorScaffold(
    { project: "prj-0000", provider: "claude", manages: ["prj-0001", "prj-0002"], ...options },
    { rootDir: root, packageRoot },
  );

beforeEach(() => {
  base = realpathSync(mkdtempSync(join(tmpdir(), "specdojo-coordinator-scaffold-")));
  root = join(base, "hub");
  writeConfig({ output_locale: "en", current_project: "prj-0001", projects: projects() });
  write("package.json", '{\n  "name": "hub",\n  "scripts": { "test": "true" }\n}\n');
  output = "";
  vi.spyOn(process.stdout, "write").mockImplementation((chunk) => {
    output += String(chunk);
    return true;
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  process.exitCode = undefined;
  rmSync(base, { recursive: true, force: true });
});

describe("config scaffold --coordinator", () => {
  it("writes both declarations and files that need no edit by hand", async () => {
    await scaffold();

    const config = loadConfig(root).config!;
    expect(config.projects["prj-0000"].coordinator).toEqual({ manages: ["prj-0001", "prj-0002"] });
    expect(config.projects["prj-0001"].coordinated_by).toEqual({ project: "prj-0000" });
    expect(config.projects["prj-0002"].coordinated_by).toEqual({ project: "prj-0000" });
    const validate = buildValidator("docs/specdojo/schemas/v1/specdojo-config.schema.yaml");
    expect(validate(JSON.parse(read(CONFIG))), formatErrors(validate.errors)).toBe(true);

    const files = [
      SKILL,
      SETTINGS,
      ".claude/agents/coordinator-orchestrator.md",
      ".claude/skills/coordinator-orchestrator/SKILL.md",
      PLAYBOOK,
    ];
    for (const file of files) {
      expect(read(file), file).not.toMatch(/_[A-Z]+(?:_[A-Z]+)*_|<統括の project>/u);
    }
    expect(read(SKILL)).toContain("coordinator collect --project prj-0000 --format json");
    expect(read(PLAYBOOK)).toContain("id: prj-0000:pm-orchestrator-playbook");
    expect(read(PLAYBOOK)).toContain("# Coordinator Orchestrator Playbook for prj-0000");
    expect(existsSync(join(root, ".specdojo/codex"))).toBe(false);

    const { scripts } = JSON.parse(read("package.json")) as { scripts: Record<string, string> };
    expect(scripts).toEqual({
      test: "true",
      "orch:coordinator:claude":
        "specdojo orchestrator launch --provider claude --project prj-0000 -- --agent coordinator-orchestrator --model opus --settings .specdojo/claude/settings.coordinator.json",
    });
    // 運用メモは利用者が育てる文書のため、配った写しとしては記録しない。
    expect(Object.keys(readDistributedFiles(root).files).sort()).toEqual(
      files.filter((file) => file !== PLAYBOOK).sort(),
    );
  });

  describe("docs:dev", () => {
    const scripts = (): Record<string, string> =>
      (JSON.parse(read("package.json")) as { scripts: Record<string, string> }).scripts;
    const withDocsSite = (own: Record<string, string> = {}): void =>
      write(
        "package.json",
        JSON.stringify({ scripts: own, devDependencies: { "@specdojo/docs-site": "^0.14.0" } }),
      );

    it("is added when the documentation site package is declared or installed", async () => {
      withDocsSite();
      await scaffold();
      expect(scripts()["docs:dev"]).toBe("specdojo-docs-site dev .");
      expect(output).toContain("npm run docs:dev");

      write("package.json", "{}\n");
      write("node_modules/@specdojo/docs-site/package.json", "{}\n");
      await scaffold();
      expect(scripts()["docs:dev"]).toBe("specdojo-docs-site dev .");
    });

    it("is not added without the package, and the output shows how to add it", async () => {
      await scaffold();
      expect(scripts()["docs:dev"]).toBeUndefined();
      expect(output).toContain("npm install --save-dev @specdojo/docs-site");
    });

    it("keeps the existing script even with force", async () => {
      withDocsSite({ "docs:dev": "vitepress dev docs" });
      await scaffold({ force: true });
      expect(scripts()["docs:dev"]).toBe("vitepress dev docs");
    });

    it("writes nothing with dryRun", async () => {
      withDocsSite();
      await scaffold({ dryRun: true });
      expect(scripts()["docs:dev"]).toBeUndefined();
      expect(output).toContain("docs:dev");
    });
  });

  it("limits writing to the base_path and refuses the same commands as the template", async () => {
    writeConfig({ projects: projects({ "prj-0000": { base_path: "./docs/hub/" } }) });

    await scaffold();

    const { permissions } = JSON.parse(read(SETTINGS)) as Settings;
    expect(permissions.allow.filter((rule) => !rule.startsWith("Bash("))).toEqual([
      "Edit(docs/hub/**)",
      "Write(docs/hub/**)",
      "Edit(tmp/**)",
      "Write(tmp/**)",
    ]);
    const template = JSON.parse(
      read("templates/coordinator/claude/settings.coordinator.json", packageRoot),
    ) as Settings;
    expect(permissions.deny).toEqual(template.permissions.deny);
    expect(permissions.deny).toContain("Bash(npx specdojo register close:*)");
    expect(read("docs/hub/030-project-management/pm-orchestrator-playbook.md")).toContain(
      "# prj-0000 の統括オーケストレーター運用メモ",
    );
  });

  it("keeps the Codex rules out of the sessions of other projects", async () => {
    await scaffold({ provider: "codex" });

    // 最上位の `.codex/` に置くと、ほかの project のオーケストレーターの close と push まで拒む。
    expect(existsSync(join(root, ".codex"))).toBe(false);
    expect(read(coordinatorCodexRulesPath(BASE))).toContain(
      'match = ["npx specdojo register close --project prj-0000 --id PJR-AAAA"]',
    );
    expect(read(".specdojo/codex/coordinator.md")).toContain(BASE);
    expect(existsSync(join(root, SETTINGS))).toBe(false);
    const { scripts } = JSON.parse(read("package.json")) as { scripts: Record<string, string> };
    expect(scripts["orch:coordinator:codex"]).toContain(
      `--prompt-file .specdojo/codex/coordinator.md -- -C ${BASE} `,
    );
    expect(scripts["orch:coordinator:codex"]).toContain("-c sandbox_mode=workspace-write");
  });

  it("changes nothing with dryRun and shows the files and the config diff", async () => {
    const before = snapshot();

    await scaffold({ dryRun: true });

    expect(snapshot()).toEqual(before);
    expect(output).toContain(SETTINGS);
    expect(output).toContain(PLAYBOOK);
    expect(output).toContain("orch:coordinator:claude");
    expect(output).toContain(`+++ ${CONFIG}`);
    expect(output).toMatch(/^\+\s+"coordinated_by": \{$/mu);
    expect(output).toMatch(/^\+\s+"manages": \[$/mu);
  });

  it("overwrites existing files only with force, and never the playbook", async () => {
    write(SKILL, "mine\n");
    write(PLAYBOOK, "notes\n");

    await scaffold();
    expect(read(SKILL)).toBe("mine\n");
    expect(readDistributedFiles(root).files[SKILL]).toBeUndefined();

    const after = snapshot();
    await scaffold();
    expect(snapshot()).toEqual(after);

    await scaffold({ force: true });
    expect(read(SKILL)).toContain("name: coordinator-orchestrator");
    expect(read(PLAYBOOK)).toBe("notes\n");
  });

  it("adds a project to the declared coordinator and completes one-sided declarations", async () => {
    writeConfig({
      projects: {
        ...projects({
          "prj-0000": { coordinator: { manages: ["prj-0001"], limits: { daily_autopilot: 3 } } },
          "prj-0002": { coordinated_by: { project: "prj-0000" } },
        }),
        "prj-0003": { base_path: "docs/ja/projects/prj-0003" },
      },
    });

    // 統括が 1 つだけ宣言されていれば、--project を省ける。
    await scaffold({ project: undefined, manages: ["prj-0003"] });

    const config = loadConfig(root).config!;
    expect(config.projects["prj-0000"].coordinator).toEqual({
      manages: ["prj-0001", "prj-0003", "prj-0002"],
      limits: { daily_autopilot: 3 },
    });
    for (const id of ["prj-0001", "prj-0002", "prj-0003"]) {
      expect(config.projects[id].coordinated_by).toEqual({ project: "prj-0000" });
    }
  });

  const rejected: Array<[string, CoordinatorScaffoldOptions, RegExp]> = [
    ["no provider", { provider: undefined }, /--provider \(claude, codex\)/],
    ["an unsupported provider", { provider: "opencode" }, /opencode cannot run the coordinator/],
    ["no project", { project: undefined }, /--project/],
    ["an unknown project", { project: "prj-0009" }, /project add --project prj-0009/],
    ["no managed project", { manages: [] }, /--manages/],
    ["an unknown managed project", { manages: ["prj-0009"] }, /"prj-0009" is neither/],
    ["the coordinator itself", { manages: ["prj-0000"] }, /must not list the coordinator/],
  ];
  it.each(rejected)("stops before writing for %s", async (_name, options, message) => {
    const before = snapshot();

    await expect(scaffold(options)).rejects.toThrow(message);

    expect(snapshot()).toEqual(before);
  });

  it("stops before writing when another coordinator is declared", async () => {
    writeConfig({
      output_locale: "en",
      projects: projects({ "prj-0002": { coordinator: { manages: ["prj-0001"] } } }),
    });
    const before = snapshot();

    await expect(scaffold({ manages: ["prj-0001"] })).rejects.toThrow(
      /prj-0002 is already the coordinator/,
    );

    expect(snapshot()).toEqual(before);
  });

  it("stops before writing when package.json cannot take the script", async () => {
    write("package.json", '{ "scripts": [] }\n');
    const before = snapshot();

    await expect(scaffold()).rejects.toThrow(/"scripts" is not an object/);

    expect(snapshot()).toEqual(before);
  });

  it("requires a project in another repository to point back first", async () => {
    const other = join(base, "other");
    const external = { other: { path: "../other", project_id: "prj-0001" } };
    writeConfig({ output_locale: "en", projects: projects(), external_projects: external });
    const plan = () =>
      planCoordinatorScaffold(root, {
        project: "prj-0000",
        provider: "claude",
        manages: ["prj-0001", "other"],
      });
    mkdirSync(other);
    expect(plan).toThrow(/cannot read the config of external_projects\.other/);

    writeConfig({ projects: { "prj-0001": { base_path: "docs/prj-0001" } } }, other);
    expect(plan).toThrow(/"path": "\.\.\/hub",\s+"project_id": "prj-0000"/);

    writeConfig(
      {
        projects: {
          "prj-0001": { base_path: "docs/prj-0001", coordinated_by: { project: "center" } },
        },
        external_projects: { center: { path: "../hub", project_id: "prj-0000" } },
      },
      other,
    );
    const { config } = plan();
    expect(config.projects["prj-0000"].coordinator?.manages).toEqual(["prj-0001", "other"]);
  });
});

describe("coordinatorBasePath", () => {
  it.each([
    ["docs/ja/projects/prj-0000", "docs/ja/projects/prj-0000"],
    ["./docs/my hub/", "docs/my hub"],
    ["docs\\hub", "docs/hub"],
    // 最上位や外を許すと、統括がリポジトリの全体や外へ書ける。
    [".", undefined],
    ["", undefined],
    ["..", undefined],
    ["docs/../..", undefined],
    ["/docs", undefined],
    ["docs/**", undefined],
    ["docs/$(id)", undefined],
    ["-docs", undefined],
  ])("reads %j as %j", (value, expected) => {
    expect(coordinatorBasePath(value)).toBe(expected);
  });
});

describe("coordinatorLaunchScript", () => {
  it.each(["claude", "codex"] as const)("lets launch pass the greeting to %s", (provider) => {
    const { command } = coordinatorLaunchScript(provider, {
      projectId: "prj-0000",
      basePath: BASE,
    });
    const providerArgs = command.split(" -- ")[1].split(" ");

    expect(orchestratorGreetingAllowed(provider, providerArgs)).toBe(true);
  });

  it("quotes a base_path with spaces", () => {
    const { command } = coordinatorLaunchScript("codex", {
      projectId: "prj-0000",
      basePath: "docs/my hub",
    });

    expect(command).toContain(' -C "docs/my hub" ');
  });
});

describe("coordinator files in update and orchestrator brief", () => {
  const candidates = async (): Promise<string[][]> =>
    (await distributedFilesStatus(root, packageRoot)).candidates.map((candidate) => [
      candidate.provider,
      candidate.entry.destinationRelPath,
      candidate.origin,
    ]);

  it("reports edited copies and follows a changed base_path", async () => {
    await scaffold();
    expect(await candidates()).toEqual([]);

    write(SKILL, `${read(SKILL)}edited\n`);
    const config = JSON.parse(read(CONFIG)) as { projects: Record<string, { base_path: string }> };
    config.projects["prj-0000"].base_path = "docs/hub";
    writeConfig(config);

    expect(await candidates()).toEqual([
      ["coordinator", SKILL, "modified"],
      ["coordinator", ".claude/agents/coordinator-orchestrator.md", "stale"],
      ["coordinator", SETTINGS, "stale"],
    ]);
  });

  it("does not report missing files to users without a coordinator", async () => {
    expect(await candidates()).toEqual([]);

    // 手で写した前からの写しも、配った記録が無ければ比べない。
    write(SKILL, "copied by hand\n");
    expect(await candidates()).toEqual([]);
  });

  it("updates an unchanged copy with --apply-unmodified", async () => {
    await scaffold();
    const installed = join(root, "node_modules/specdojo");
    write("node_modules/specdojo/package.json", '{"name":"specdojo","version":"9.9.9"}\n');
    write("package.json", '{"devDependencies":{"specdojo":"9.9.9"}}\n');
    for (const file of [
      "skills/coordinator-orchestrator/SKILL.md",
      "claude/agents/coordinator-orchestrator.md",
      "claude/skills/coordinator-orchestrator/SKILL.md",
      "claude/settings.coordinator.json",
    ]) {
      const source = `templates/coordinator/${file}`;
      write(source, read(source, packageRoot), installed);
    }
    const next = "templates/coordinator/skills/coordinator-orchestrator/SKILL.md";
    write(next, `${read(next, packageRoot)}\nnext _PROJECT_ID_\n`, installed);
    let report = "";

    const outcome = await runUpdate(
      { repoRoot: root, dryRun: false, interactive: false, filesOnly: true, applyUnmodified: true },
      {
        write: (text) => {
          report += text;
        },
        ask: () => Promise.resolve(""),
        isInteractiveTerminal: false,
      },
    );

    expect(outcome.applied, report).toEqual([SKILL]);
    expect(read(SKILL)).toContain("next prj-0000");
    expect(readDistributedFiles(root).files[SKILL].specdojo_version).toBe("9.9.9");
  });
});
