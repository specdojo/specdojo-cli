// init が作るロール定義と、最初の人に割り当てるロール。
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
import { fileURLToPath } from "node:url";
import Ajv2020Module from "ajv/dist/2020.js";
import addFormatsModule from "ajv-formats";
import { Command } from "commander";
import { load } from "js-yaml";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { registerConfigCommands } from "../../../src/commands/config.js";
import { runInit } from "../../../src/init/init.js";
import type { SpecDojoConfig } from "../../../src/shared/specdojo-config.js";
import { STANDARD_ROLES } from "../../../src/shared/standard-roles.js";

const packageRoot = join(dirname(fileURLToPath(import.meta.url)), "../../..");
const CONFIG = ".specdojo/specdojo.config.json";
const BASE = "docs/ja/projects/prj-0001";
const ROLES = `${BASE}/030-project-management/pm-roles.yaml`;
const MEMBERS = `${BASE}/030-project-management/pm-members.yaml`;
const ALL_CODES = ["PO", "PM", "BA", "ARC", "DEV", "QE", "UX", "OPS"];
const originalCwd = process.cwd();

type Roles = { title: string; roles: Record<string, string>[] };
type Members = { title: string; members: { nickname: string; roles: string[] }[] };

let repo: string;
let shown: string[];

beforeEach(() => {
  repo = realpathSync(mkdtempSync(join(tmpdir(), "specdojo-init-roles-")));
  process.chdir(repo);
  shown = [];
  const capture = (chunk: string | Uint8Array): boolean => {
    shown.push(String(chunk));
    return true;
  };
  vi.spyOn(process.stdout, "write").mockImplementation(capture);
  vi.spyOn(process.stderr, "write").mockImplementation(capture);
  vi.stubEnv("SPECDOJO_PROJECT", undefined);
});

afterEach(() => {
  process.chdir(originalCwd);
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  rmSync(repo, { recursive: true, force: true });
});

function read(path: string): string {
  return readFileSync(join(repo, path), "utf8");
}

function write(path: string, content: string): void {
  mkdirSync(dirname(join(repo, path)), { recursive: true });
  writeFileSync(join(repo, path), content);
}

function schemaErrors(name: string, data: unknown): unknown {
  const schemaDir = join(packageRoot, "docs/specdojo/schemas/v1");
  const file = `${name}.schema.yaml`;
  const ajv = new Ajv2020Module.default({ allErrors: true, strict: false });
  addFormatsModule.default(ajv);
  for (const entry of readdirSync(schemaDir)) {
    if (!entry.endsWith(".schema.yaml") || entry === file) continue;
    ajv.addSchema(load(readFileSync(join(schemaDir, entry), "utf8")) as object, entry);
  }
  const validate = ajv.compile(load(readFileSync(join(schemaDir, file), "utf8")) as object);
  return validate(data) ? [] : validate.errors;
}

async function configInit(): Promise<void> {
  const program = new Command().exitOverride();
  registerConfigCommands(program);
  await program.parseAsync(["config", "init", "--project", "prj-0001", "--name", "Example"], {
    from: "user",
  });
}

async function init(): Promise<void> {
  await runInit({ yes: true, project: "prj-0001", name: "Example", provider: "none" });
}

it("keeps the standard roles in step with the schema and the template", () => {
  const readYaml = (path: string): unknown => load(readFileSync(join(packageRoot, path), "utf8"));
  const schema = readYaml("docs/specdojo/schemas/v1/pm-roles.schema.yaml") as {
    $defs: { Role: { properties: { code: { examples: string[] } } } };
  };
  const template = readYaml("docs/ja/specdojo/templates/pm-roles-template.yaml") as Roles;

  expect(STANDARD_ROLES.map(({ code }) => code)).toEqual(
    schema.$defs.Role.properties.code.examples,
  );
  expect(STANDARD_ROLES).toEqual(template.roles.map(({ code, name }) => ({ code, name })));
});

describe("a new project", () => {
  it.each([
    { command: "init", run: init },
    { command: "config init", run: configInit },
  ])("gets every standard role, held by the first person, from $command", async ({ run }) => {
    await run();

    const config = JSON.parse(read(CONFIG)) as SpecDojoConfig;
    expect(config.projects["prj-0001"].roles_path).toBe("030-project-management/pm-roles.yaml");
    const roles = load(read(ROLES)) as Roles;
    const members = load(read(MEMBERS)) as Members;
    expect(roles.roles).toEqual(STANDARD_ROLES);
    expect(read(ROLES)).not.toContain("_TODO_");
    expect(members.members.map((member) => member.roles)).toEqual([ALL_CODES]);
    expect([roles.title, members.title]).toEqual(["ロール定義: Example", "メンバー定義: Example"]);
    expect(schemaErrors("pm-roles", roles)).toEqual([]);
    expect(schemaErrors("pm-members", members)).toEqual([]);
  });

  it("is only announced by a dry run", async () => {
    await runInit({ yes: true, project: "prj-0001", provider: "none", dryRun: true });

    expect(shown.join("")).toContain(ROLES);
    expect(existsSync(join(repo, ROLES))).toBe(false);
  });

  it("keeps an existing pm-roles.yaml and assigns only the roles in it", async () => {
    const existing = [
      "roles:",
      "  - code: PO",
      "    name: Project Owner",
      "  - code: BA",
      "    name: Business Analyst",
      "",
    ].join("\n");
    write(ROLES, existing);

    await init();

    expect(read(ROLES)).toBe(existing);
    expect((load(read(MEMBERS)) as Members).members[0].roles).toEqual(["PO", "BA"]);
  });
});

describe("an existing project", () => {
  const roster = "members:\n  - nickname: owner\n    roles: []\n    type: human\n";

  function writeProject(extra: object): string {
    const project = {
      base_path: BASE,
      members_path: "030-project-management/pm-members.yaml",
      ...extra,
    };
    write(CONFIG, JSON.stringify({ version: 1, projects: { "prj-0001": project } }));
    write(MEMBERS, roster);
    return read(CONFIG);
  }

  it("keeps its config and roster, and is told that roles_path is missing", async () => {
    const config = writeProject({});

    await init();

    expect(read(CONFIG)).toBe(config);
    expect(read(MEMBERS)).toBe(roster);
    expect(existsSync(join(repo, ROLES))).toBe(false);
    expect(shown.join("")).toContain("roles_path");
  });

  it("gets only the missing pm-roles.yaml when roles_path is configured", async () => {
    const config = writeProject({ roles_path: "030-project-management/pm-roles.yaml" });

    await init();

    expect(read(CONFIG)).toBe(config);
    expect(read(MEMBERS)).toBe(roster);
    expect((load(read(ROLES)) as Roles).roles).toEqual(STANDARD_ROLES);
  });
});
