import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const REMARKRC = `plugins:
  - remark-parse
  - - remark-frontmatter
    - type: yaml
      marker: "-"
  - remark-gfm
  - remark-lint
  - "@specdojo/docs-lint/remark/no-unescaped-angle-placeholder"
  - "@specdojo/docs-lint/remark/md-content"
  - - "@specdojo/docs-lint/remark/frontmatter-ajv2020"
    - strict: true
      schemaRules:
        - glob: docs/ja/projects/**/*.md
          schema: docs/specdojo/schemas/v1/deliverable-frontmatter.schema.yaml
`;

const VALID_MD = `---
specdojo:
  id: prj-0009:prj-overview
  type: project
  status: draft
  rulebook: specdojo:prj-overview-rulebook
---

# プロジェクト概要

プロジェクトの目的と範囲を示す。
`;

const VALID_BDD = `id: bdd-order
type: data
title: 業務データ辞書（注文）
status: draft
rulebook: specdojo:bdd-rulebook
entities:
  - logical_name: 注文
    physical_name: order
    key_fields: [order_id]
    fields:
      - logical_name: 注文ID
        physical_name: order_id
        type: string
`;

const VALID_PM_MEMBERS = `# yaml-language-server: $schema=https://docs.specdojo.org/schemas/v1/pm-members.schema.yaml
id: prj-0009:pm-members
type: project
status: draft
title: "メンバー定義: サンプル"
rulebook: specdojo:pm-members-rulebook
version: 1
project_id: prj-0009
members:
  - nickname: owner
    display_name: Owner
    roles: [PO]
    type: human
`;

const VALID_PM_ROLES = `# yaml-language-server: $schema=https://docs.specdojo.org/schemas/v1/pm-roles.schema.yaml
id: prj-0009:pm-roles
type: project
status: draft
title: "ロール定義: サンプル"
rulebook: specdojo:pm-roles-rulebook
version: 1
project_id: prj-0009
roles:
  - code: PO
    name: Project Owner
`;

const VALID_IFX_FILE = `# specdojo-schema: none reason=no-ifx-file-schema
x-spec-meta:
  id: ifx-file-orders
  type: api
  status: draft
  title: 外部ファイル連携仕様（注文）
  rulebook: specdojo:ifx-file-rulebook
source: order-app
target: warehouse-app
direction: source_to_target
format: CSV
timing: 毎日 21:00
`;

const CUSTOM_IFX_SCHEMA = `$schema: "https://json-schema.org/draft/2020-12/schema"
type: object
required: [x-spec-meta, source, target, direction, format, timing]
`;

let consumer = "";

beforeAll(() => {
  consumer = mkdtempSync(join(tmpdir(), "specdojo-doc-lint-commands-"));
  writeFileSync(join(consumer, "package.json"), '{"private":true}\n');
  writeFileSync(join(consumer, ".remarkrc.yaml"), REMARKRC);
  mkdirSync(join(consumer, "node_modules/@specdojo"), { recursive: true });
  mkdirSync(join(consumer, "node_modules/.bin"));
  symlinkSync(resolve("."), join(consumer, "node_modules/specdojo"), "junction");
  symlinkSync(
    resolve("packages/docs-lint"),
    join(consumer, "node_modules/@specdojo/docs-lint"),
    "junction",
  );
  // Simulate npm hoisting @specdojo/docs-lint's direct remark dependencies to top-level node_modules.
  for (const dep of ["remark-parse", "remark-frontmatter", "remark-gfm", "remark-lint"]) {
    symlinkSync(
      resolve("packages/docs-lint/node_modules", dep),
      join(consumer, "node_modules", dep),
      "junction",
    );
  }
  if (process.platform !== "win32") {
    symlinkSync(
      "../@specdojo/docs-lint/bin/specdojo-docs-lint.js",
      join(consumer, "node_modules/.bin/specdojo-docs-lint"),
    );
  }
  mkdirSync(join(consumer, "docs/ja/projects/prj-0009/030-project-management"), {
    recursive: true,
  });
  mkdirSync(join(consumer, "docs/ja/product/020-external-interface-specs"), { recursive: true });
  mkdirSync(join(consumer, "schemas"), { recursive: true });

  writeFileSync(join(consumer, "docs/ja/projects/prj-0009/prj-overview.md"), VALID_MD);
  writeFileSync(
    join(consumer, "docs/ja/projects/prj-0009/030-project-management/pm-members.yaml"),
    VALID_PM_MEMBERS,
  );
  writeFileSync(
    join(consumer, "docs/ja/product/020-external-interface-specs/ifx-file-orders.yaml"),
    VALID_IFX_FILE,
  );
  writeFileSync(join(consumer, "bdd-valid.yaml"), VALID_BDD);
  writeFileSync(
    join(consumer, "bdd-invalid.yaml"),
    VALID_BDD.slice(0, VALID_BDD.indexOf("entities:")),
  );
  writeFileSync(join(consumer, "pm-members-valid.yaml"), VALID_PM_MEMBERS);
  writeFileSync(
    join(consumer, "pm-members-invalid.yaml"),
    VALID_PM_MEMBERS.slice(0, VALID_PM_MEMBERS.indexOf("members:")),
  );
  writeFileSync(join(consumer, "pm-roles-valid.yaml"), VALID_PM_ROLES);
  writeFileSync(
    join(consumer, "pm-roles-invalid.yaml"),
    VALID_PM_ROLES.slice(0, VALID_PM_ROLES.indexOf("roles:")),
  );
  writeFileSync(join(consumer, "schemas/ifx-file.schema.yaml"), CUSTOM_IFX_SCHEMA);
  writeFileSync(join(consumer, "ifx-file-valid.yaml"), VALID_IFX_FILE);
  writeFileSync(
    join(consumer, "ifx-file-invalid.yaml"),
    VALID_IFX_FILE.replace("source: order-app\n", ""),
  );
});

afterAll(() => {
  if (consumer) rmSync(consumer, { recursive: true, force: true });
});

function tokenizeCommand(raw: string): string[] {
  return [...raw.matchAll(/<[^>]+>|"[^"]+"|'[^']+'|\S+/g)].map((match) =>
    match[0].replace(/^["']|["']$/g, ""),
  );
}

function documentedNpxCommands(docPath: string): string[][] {
  const markdown = readFileSync(docPath, "utf8");
  return [...markdown.matchAll(/(?:`|^\s*)npx (specdojo-docs-lint [^\n`]+)/gm)].map((match) =>
    tokenizeCommand(match[1].trim()),
  );
}

function run(command: string[], placeholders: Record<string, string> = {}) {
  const args = command.map((arg) => {
    if (!/^<[^>]+>$/.test(arg)) return arg;
    if (arg.includes("schema")) return placeholders.schema ?? arg;
    return placeholders.data ?? arg;
  });
  return spawnSync("npx", ["--no-install", ...args], { cwd: consumer, encoding: "utf8" });
}

describe.skipIf(process.platform === "win32")(
  "commands in bdd, pm-members, pm-roles, ifx-file rulebooks and document-metadata-standard",
  () => {
    it.each(["ja", "en"])("run in a consumer repository (%s)", (locale) => {
      const [bddCommand] = documentedNpxCommands(
        `docs/${locale}/specdojo/rulebooks/bdd-rulebook.md`,
      );
      expect(bddCommand?.[1]).toBe("yaml-schema");
      expect(run(bddCommand, { data: "bdd-valid.yaml" }).status).toBe(0);
      const invalidBdd = run(bddCommand, { data: "bdd-invalid.yaml" });
      expect(invalidBdd.status).toBe(1);
      expect(invalidBdd.stdout + invalidBdd.stderr).toContain("entities");

      const [membersCommand] = documentedNpxCommands(
        `docs/${locale}/specdojo/rulebooks/pm-members-rulebook.md`,
      );
      expect(membersCommand?.[1]).toBe("yaml-schema");
      expect(run(membersCommand, { data: "pm-members-valid.yaml" }).status).toBe(0);
      const invalidMembers = run(membersCommand, { data: "pm-members-invalid.yaml" });
      expect(invalidMembers.status).toBe(1);
      expect(invalidMembers.stdout + invalidMembers.stderr).toContain("members");

      const [rolesCommand] = documentedNpxCommands(
        `docs/${locale}/specdojo/rulebooks/pm-roles-rulebook.md`,
      );
      expect(rolesCommand?.[1]).toBe("yaml-schema");
      expect(run(rolesCommand, { data: "pm-roles-valid.yaml" }).status).toBe(0);
      const invalidRoles = run(rolesCommand, { data: "pm-roles-invalid.yaml" });
      expect(invalidRoles.status).toBe(1);
      expect(invalidRoles.stdout + invalidRoles.stderr).toContain("roles");

      const ifxCommands = documentedNpxCommands(
        `docs/${locale}/specdojo/rulebooks/ifx-file-rulebook.md`,
      );
      expect(ifxCommands.map((cmd) => cmd.slice(1, 3))).toEqual([
        ["yaml-schema", "--schema"],
        ["yaml-schema", "--modeline"],
      ]);
      expect(
        run(ifxCommands[0], {
          schema: "schemas/ifx-file.schema.yaml",
          data: "ifx-file-valid.yaml",
        }).status,
      ).toBe(0);
      const invalidIfxSchema = run(ifxCommands[0], {
        schema: "schemas/ifx-file.schema.yaml",
        data: "ifx-file-invalid.yaml",
      });
      expect(invalidIfxSchema.status).toBe(1);
      expect(invalidIfxSchema.stdout + invalidIfxSchema.stderr).toContain("source");

      const ifxDocPath = join(
        consumer,
        "docs/ja/product/020-external-interface-specs/ifx-file-orders.yaml",
      );
      expect(run(ifxCommands[1]).status).toBe(0);
      try {
        writeFileSync(ifxDocPath, VALID_IFX_FILE.replace("type: api", "type: file"));
        const invalidIfxType = run(ifxCommands[1]);
        expect(invalidIfxType.status).toBe(1);
        expect(invalidIfxType.stdout + invalidIfxType.stderr).toContain("api");
      } finally {
        writeFileSync(ifxDocPath, VALID_IFX_FILE);
      }

      const standardCommands = documentedNpxCommands(
        `docs/${locale}/specdojo/standards/document-metadata-standard.md`,
      );
      expect(standardCommands.map((cmd) => cmd.slice(1, 3))).toEqual([
        ["markdownlint", "docs/**/*.md"],
        ["remark", "docs/**/*.{md,mdx}"],
        ["yaml-schema", "--modeline"],
        ["yaml-schema", "--schema"],
      ]);

      const mdPath = join(consumer, "docs/ja/projects/prj-0009/prj-overview.md");
      expect(run(standardCommands[0]).status).toBe(0);
      expect(run(standardCommands[1]).status).toBe(0);
      try {
        writeFileSync(mdPath, `${VALID_MD}\n未閉じの <unclosed> タグ。\n`);
        const invalidMd = run(standardCommands[0]);
        expect(invalidMd.status).toBe(1);
        expect(invalidMd.stdout + invalidMd.stderr).toContain("MD063");

        writeFileSync(mdPath, VALID_MD.replace("type: project", "type: flow"));
        const invalidFm = run(standardCommands[1]);
        expect(invalidFm.status).toBe(1);
        expect(invalidFm.stdout + invalidFm.stderr).toContain("project");
      } finally {
        writeFileSync(mdPath, VALID_MD);
      }

      expect(run(standardCommands[2]).status).toBe(0);
      expect(
        run(standardCommands[3], {
          schema: "docs/specdojo/schemas/v1/pm-members.schema.yaml",
          data: "pm-members-valid.yaml",
        }).status,
      ).toBe(0);
      expect(
        run(standardCommands[3], {
          schema: "docs/specdojo/schemas/v1/pm-members.schema.yaml",
          data: "pm-members-invalid.yaml",
        }).status,
      ).toBe(1);
    });
  },
);
