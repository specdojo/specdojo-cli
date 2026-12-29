// 標準の 8 つのほかに、pm-roles.yaml に書いた独自のロールを使えること。
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import Ajv2020Module from "ajv/dist/2020.js";
import addFormatsModule from "ajv-formats";
import type { ValidateFunction } from "ajv";
import { load } from "js-yaml";
import { afterEach, describe, expect, it } from "vitest";
import { validateDctDoc } from "../../../src/catalog/build.js";
import type { DctDoc } from "../../../src/catalog/types.js";
import { resolveClaimOwner } from "../../../src/exec/exec.js";
import { loadRoles, ownerRoleFields } from "../../../src/exec/plans-core.js";
import { resolveDeliverableOwners } from "../../../src/schedule/strategy-generate-scope.js";
import {
  loadProjectRoles,
  requireProjectRoles,
  roleCodeProblem,
  STANDARD_ROLE_CODES,
} from "../../../src/shared/project-roles.js";
import type { MemberRoster } from "../../../src/shared/specdojo-config.js";

const STANDARD = ["PO", "PM", "BA", "ARC", "DEV", "QE", "UX", "OPS"];
const schemaDir = join(
  dirname(fileURLToPath(import.meta.url)),
  "../../../docs/specdojo/schemas/v1",
);
const dirs: string[] = [];

afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function rolesFile(codes: string[]): string {
  const dir = mkdtempSync(join(tmpdir(), "specdojo-roles-"));
  dirs.push(dir);
  const path = join(dir, "pm-roles.yaml");
  const lines = codes.flatMap((code) => [`  - code: ${code}`, `    name: Role ${code}`]);
  writeFileSync(path, ["roles:", ...lines, ""].join("\n"));
  return path;
}

function compileSchema(name: string): ValidateFunction {
  const ajv = new Ajv2020Module.default({ allErrors: true, strict: false });
  addFormatsModule.default(ajv);
  for (const entry of readdirSync(schemaDir)) {
    if (!entry.endsWith(".schema.yaml") || entry === name) continue;
    ajv.addSchema(load(readFileSync(join(schemaDir, entry), "utf8")) as object, entry);
  }
  return ajv.compile(load(readFileSync(join(schemaDir, name), "utf8")) as object);
}

function roster(roles: string[]): MemberRoster {
  return {
    version: 1,
    project_id: "prj-test",
    members: [{ nickname: "sam", display_name: "Sam", email: null, roles, type: "human" }],
  };
}

describe("Role code の形", () => {
  it.each(["PO", "SEC", "DATA2", "ABCDEFGH"])("%s は通す", (code) => {
    expect(roleCodeProblem(code)).toBeUndefined();
  });

  it.each([
    ["sec", "write 'SEC'"],
    ["Dev", "write 'DEV' (the standard role DEV)"],
    [" SEC", "write 'SEC'"],
    ["S", "2 to 8 characters"],
    ["ABCDEFGHI", "2 to 8 characters"],
    ["2ND", "starting with a letter"],
    ["SEC-OPS", "upper-case ASCII letters and digits"],
    ["SEC_OPS", "upper-case ASCII letters and digits"],
    ["開発", "upper-case ASCII letters and digits"],
    ["", "non-empty string"],
  ])("%j は、何が悪いかと直し方を示す", (code, expected) => {
    expect(roleCodeProblem(code)).toContain(expected);
  });
});

describe("loadProjectRoles", () => {
  it("pm-roles.yaml が無いプロジェクトは標準の 8 つだけを知る", () => {
    for (const path of [undefined, join(tmpdir(), "specdojo-no-such-dir", "pm-roles.yaml")]) {
      const roles = loadProjectRoles(path);
      expect([...roles.known]).toEqual(STANDARD);
      expect(roles.declared).toEqual([]);
      expect(roles.errors).toEqual([]);
    }
    expect(STANDARD_ROLE_CODES).toEqual(STANDARD);
  });

  it("8 つだけの pm-roles.yaml は今までどおり通る", () => {
    const roles = loadProjectRoles(rolesFile(STANDARD));
    expect([...roles.known]).toEqual(STANDARD);
    expect(roles.errors).toEqual([]);
  });

  it("一部の標準ロールだけを採用していても、標準の 8 つは知っている", () => {
    const roles = loadProjectRoles(rolesFile(["PO", "DEV"]));
    expect(roles.declared).toEqual(["PO", "DEV"]);
    expect([...roles.known]).toEqual(STANDARD);
  });

  it("独自のロールを足せる", () => {
    const roles = requireProjectRoles(rolesFile([...STANDARD, "SEC", "DATA2"]));
    expect([...roles.known]).toEqual([...STANDARD, "SEC", "DATA2"]);
  });

  it("形に合わない code と重複は、場所・理由・直し方を示して止まる", () => {
    const path = rolesFile(["DEV", "Sec", "SEC-OPS", "DEV"]);
    const roles = loadProjectRoles(path);

    expect(roles.errors).toEqual([
      `${path}: roles[1]: Role code 'Sec' must be upper case without spaces; write 'SEC'`,
      expect.stringContaining(`${path}: roles[2]: Role code 'SEC-OPS' must be 2 to 8 characters`),
      expect.stringContaining(`${path}: roles[3]: Role code 'DEV' is defined more than once`),
    ]);
    expect(roles.known.has("SEC")).toBe(false);
    expect(() => requireProjectRoles(path)).toThrow(/Invalid role definition:[\s\S]*roles\[1\]/);
  });

  it("roles が一覧でない、または YAML として読めないときも止まる", () => {
    const path = rolesFile([]);
    writeFileSync(path, "roles: SEC\n");
    expect(loadProjectRoles(path).errors).toEqual([
      `${path}: roles must be a list of { code, name }`,
    ]);
    writeFileSync(path, "roles: [\n");
    expect(loadProjectRoles(path).errors[0]).toContain("invalid YAML");
  });
});

describe("--owner・SPECDOJO_OWNER・名簿の roles", () => {
  const custom = () => loadProjectRoles(rolesFile([...STANDARD, "SEC"]));

  it("独自のロールを --owner と名簿で使える。小文字の指定は大文字にそろえる", () => {
    expect(resolveClaimOwner({ owner: "sec" }, "sam", roster(["DEV"]), undefined, custom())).toBe(
      "SEC",
    );
    expect(resolveClaimOwner({}, "sam", roster(["SEC"]), undefined, custom())).toBe("SEC");
    expect(resolveClaimOwner({}, "sam", roster(["DEV", "SEC"]), "SEC", custom())).toBe("SEC");
  });

  it("pm-roles.yaml に無い code は、使える code と直し方を示して止まる", () => {
    expect(() =>
      resolveClaimOwner({ owner: "SCE" }, "sam", roster([]), undefined, custom()),
    ).toThrow(
      "Invalid --owner value: SCE. Use one of: PO|PM|BA|ARC|DEV|QE|UX|OPS|SEC. " +
        "To use another role, add it to the roles of pm-roles.yaml (roles_path).",
    );
    expect(() => resolveClaimOwner({}, "sam", roster(["SCE"]), undefined, custom())).toThrow(
      "Invalid roster owner for actor sam: SCE.",
    );
  });

  it("pm-roles.yaml が無いプロジェクトでは、独自の code を今までどおり断る", () => {
    const standardOnly = loadProjectRoles(undefined);
    expect(resolveClaimOwner({ owner: "qe" }, "sam", roster([]), undefined, standardOnly)).toBe(
      "QE",
    );
    expect(() =>
      resolveClaimOwner({ owner: "SEC" }, "sam", roster([]), undefined, standardOnly),
    ).toThrow("Invalid --owner value: SEC. Use one of: PO|PM|BA|ARC|DEV|QE|UX|OPS.");
  });
});

describe("成果物カタログの done_criteria.roles", () => {
  const doc = (roles: string[]): DctDoc => ({
    id: "dct-test",
    type: "project",
    status: "draft",
    project_id: "prj-test",
    domain: "test",
    groups: [
      {
        name: "A",
        deliverables: [
          {
            local_id: "guide-1",
            name: "Guide",
            kind: "work",
            overview: "o",
            path: "docs/guide-1.md",
            done_criteria: [
              { text: "c1", roles, viewpoint: "vp-a" },
              { text: "c2", roles, viewpoint: "vp-a" },
            ],
          },
        ],
      },
    ],
  });
  const validate = (roles: string[], known?: ReadonlySet<string>) =>
    validateDctDoc(
      doc(roles),
      "/d/dct.yaml",
      undefined,
      undefined,
      undefined,
      undefined,
      "ja",
      known,
    );

  it("独自のロールを通し、pm-roles.yaml に無い code は 1 回だけ示す", () => {
    const known = loadProjectRoles(rolesFile([...STANDARD, "SEC"])).known;

    expect(validate(["DEV", "SEC"], known).errors).toEqual([]);
    const errors = validate(["DEV", "SCE"], known).errors;
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain("/d/dct.yaml: guide-1: done_criteria role 'SCE' is not");
    expect(errors[0]).toContain("add the role to pm-roles.yaml");
  });

  it("標準だけのプロジェクトでは独自の code を断り、known を渡さなければ検査しない", () => {
    expect(validate(["SEC"], loadProjectRoles(undefined).known).ok).toBe(false);
    expect(validate(["SEC"]).errors).toEqual([]);
  });
});

describe("schedule と plan", () => {
  it("strategy の生成は、独自のロールを owner に取り、pm-roles.yaml に無い code を断る", () => {
    const knownRoles = new Set(loadProjectRoles(rolesFile([...STANDARD, "SEC"])).declared);
    const resolve = (owner: string) =>
      resolveDeliverableOwners({
        localIds: ["threat-model"],
        overrides: new Map([["threat-model", owner]]),
        previous: new Map(),
        knownRoles,
        locale: "en",
      });

    expect(resolve("SEC").owners.get("threat-model")).toBe("SEC");
    expect(resolve("SEC").errors).toEqual([]);
    expect(resolve("SCE").errors).toEqual([
      "owner 'SCE' does not exist in pm-roles.yaml (threat-model).",
    ]);
  });

  it("plan の担当ロールの説明は、独自のロールの名前と責務を載せる", () => {
    const path = rolesFile([]);
    writeFileSync(
      path,
      "roles:\n  - code: SEC\n    name: Security Engineer\n    project_note: 脅威分析を担う\n",
    );
    const fields = ownerRoleFields("SEC", loadRoles(path), new Map(), undefined, "ja");

    expect(fields.label).toContain("SEC");
    expect(fields.label).toContain("Security Engineer");
    expect(fields.note).toBe("脅威分析を担う");
    // 観点が無いロールでも、空にせず欠落の印を 1 項目として置く。
    expect(fields.viewpoints.startsWith("- ")).toBe(true);
  });
});

describe("schema", () => {
  const rolesDoc = (codes: string[]) => ({
    id: "prj-test:pm-roles",
    type: "project",
    status: "draft",
    title: "Roles",
    rulebook: "specdojo:pm-roles-rulebook",
    version: 1,
    project_id: "prj-test",
    roles: codes.map((code) => ({ code, name: `Role ${code}` })),
  });
  const membersDoc = (roles: string[]) => ({
    id: "prj-test:pm-members",
    type: "project",
    status: "draft",
    title: "Members",
    rulebook: "specdojo:pm-members-rulebook",
    version: 1,
    project_id: "prj-test",
    members: [{ nickname: "sam", display_name: "Sam", roles, type: "human" }],
  });

  it("pm-roles は独自の code を通し、形に合わない code を断る", () => {
    const validate = compileSchema("pm-roles.schema.yaml");
    expect(validate(rolesDoc([...STANDARD, "SEC", "DATA2"]))).toBe(true);
    for (const code of ["sec", "S", "ABCDEFGHI", "SEC-OPS", "2ND"]) {
      expect(validate(rolesDoc([code])), code).toBe(false);
    }
  });

  it("名簿と schedule の owner は同じ形の code を通す", () => {
    const members = compileSchema("pm-members.schema.yaml");
    expect(members(membersDoc(["DEV", "SEC", "DATA2"]))).toBe(true);
    expect(members(membersDoc(["sec"]))).toBe(false);

    const common = load(readFileSync(join(schemaDir, "sch-common.schema.yaml"), "utf8")) as {
      $defs: Record<string, { pattern: string }>;
    };
    const patterns = [
      common.$defs.Owner.pattern,
      ...["pm-members", "agent-members"].map(
        (name) =>
          (
            load(readFileSync(join(schemaDir, `${name}.schema.yaml`), "utf8")) as {
              $defs: { RoleLabel: { pattern: string } };
            }
          ).$defs.RoleLabel.pattern,
      ),
      (
        load(readFileSync(join(schemaDir, "pm-review-viewpoints.schema.yaml"), "utf8")) as {
          $defs: { RoleCode: { pattern: string } };
        }
      ).$defs.RoleCode.pattern,
    ];
    expect(new Set(patterns)).toEqual(new Set(["^[A-Z][A-Z0-9]{1,7}$"]));
  });
});
