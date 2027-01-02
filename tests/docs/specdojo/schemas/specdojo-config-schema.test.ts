import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { load } from "js-yaml";
import Ajv2020Module from "ajv/dist/2020.js";
import type { ValidateFunction } from "ajv";
import { PARENT_VALIDATION_IDS } from "../../../../src/exec/parent-validation.js";

// ajv は CJS のため、NodeNext 解決では default import がモジュール名前空間になる。
const Ajv2020 = Ajv2020Module.default;

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "..");
const schemaPath = join(
  repoRoot,
  "docs",
  "specdojo",
  "schemas",
  "v1",
  "specdojo-config.schema.yaml",
);
const proposedConfigDir = join(repoRoot, "tests", "fixtures", "project-docs");

function compileConfigSchema(): ValidateFunction {
  const schema = load(readFileSync(schemaPath, "utf8")) as Record<string, unknown>;
  const ajv = new Ajv2020({ allErrors: true, strict: false });
  return ajv.compile(schema);
}

function configWithRepos(repos: unknown): Record<string, unknown> {
  return {
    version: 1,
    current_project: "prj-0001",
    projects: { "prj-0001": { base_path: "docs/ja/projects/prj-0001", repos } },
  };
}

describe("specdojo-config.schema.yaml", () => {
  const validate = compileConfigSchema();

  it("accepts read-only references alongside product repositories", () => {
    expect(
      validate({
        ...configWithRepos([{ name: "app1", path: "../app1" }]),
        references: { library: { path: "../library" } },
      }),
    ).toBe(true);
  });

  it.each([
    null,
    [],
    { Bad_Name: { path: "../library" } },
    { library: {} },
    { library: { path: "/absolute" } },
    { library: { path: " " } },
    { library: { path: "../library", write: true } },
  ])("rejects invalid reference shape %j", (references) => {
    expect(validate({ ...configWithRepos([]), references })).toBe(false);
  });

  it.each([
    [undefined, true],
    [{}, true],
    [{ enabled: true }, true],
    [{ enabled: "yes" }, false],
    [{ enabled: true, poll: 5 }, false],
    [true, false],
  ])("checks coordinator.messages %j (PJR-8WQ9)", (messages, valid) => {
    const coordinator = { manages: ["prj-0001"], ...(messages === undefined ? {} : { messages }) };
    expect(
      validate({ version: 1, projects: { "prj-0000": { coordinator }, "prj-0001": {} } }),
    ).toBe(valid);
  });

  // PJR-WW5X: the project config moves to the project repository (PJR-DK3Q), so check the
  // proposed configs of both repositories instead of this repository's own one.
  it.each(["specdojo-specdojo.config.json", "specdojo-cli.config.json"])(
    "accepts the proposed split repository config %s",
    (name) => {
      const config = JSON.parse(readFileSync(join(proposedConfigDir, name), "utf8")) as unknown;

      const valid = validate(config);

      expect(validate.errors ?? []).toEqual([]);
      expect(valid).toBe(true);
    },
  );

  it("accepts a fully specified repository declaration", () => {
    const valid = validate(
      configWithRepos([
        {
          name: "app1",
          path: "../app1",
          integration_branch: "main",
          commit_subject_template: "{type}({scope}): {title}",
          merge_message_template: "Merge branch '{branch}' into {target}\n\n{project}:{id} {topic}",
          setup: { install: true, build: true },
        },
      ]),
    );

    expect(validate.errors ?? []).toEqual([]);
    expect(valid).toBe(true);
  });

  it.each(["commit_subject_template", "merge_message_template"])("rejects invalid %s", (key) => {
    for (const value of [
      "{unknown}",
      "{title",
      "title}",
      "{{title}}",
      "{}",
      " ",
      false,
      1,
      null,
      "a\0b",
    ]) {
      expect(validate(configWithRepos([{ name: "app1", path: "../app1", [key]: value }]))).toBe(
        false,
      );
    }
  });

  // PJR-3KWM
  it("accepts product commit body settings", () => {
    for (const settings of [
      { commit_body: true },
      { commit_body: false },
      { commit_body: true, commit_body_instructions: "Write the body in English." },
      // PJR-7VTQ: commit_body の既定が true のため、指示だけでも書ける。
      { commit_body_instructions: "English." },
    ]) {
      expect(validate(configWithRepos([{ name: "app1", path: "../app1", ...settings }]))).toBe(
        true,
      );
    }
  });

  it("rejects invalid product commit body settings", () => {
    for (const settings of [
      { commit_body: "yes" },
      { commit_body: true, commit_body_instructions: " " },
      { commit_body: true, commit_body_instructions: "a\0b" },
      { commit_body: true, commit_body_instructions: "x".repeat(4_001) },
      { commit_body: false, commit_body_instructions: "English." },
    ]) {
      expect(validate(configWithRepos([{ name: "app1", path: "../app1", ...settings }]))).toBe(
        false,
      );
    }
  });

  // PJR-5VSS
  it.each([
    ["change", true],
    ["item", true],
    ["title", false],
    [true, false],
  ])("validates commit_subject_source %j", (value, valid) => {
    expect(
      validate(configWithRepos([{ name: "app1", path: "../app1", commit_subject_source: value }])),
    ).toBe(valid);
  });

  // PJR-AHZK
  it.each(["numbered", "fixup"])("accepts rerun_commit %s", (value) => {
    expect(
      validate(configWithRepos([{ name: "app1", path: "../app1", rerun_commit: value }])),
    ).toBe(true);
  });

  it.each(["amend", "", true, 1])("rejects rerun_commit %j", (value) => {
    expect(
      validate(configWithRepos([{ name: "app1", path: "../app1", rerun_commit: value }])),
    ).toBe(false);
  });

  it.each(["merge", "branch-only", "ff"])("accepts product integration_strategy %s", (strategy) => {
    expect(
      validate(
        configWithRepos([{ name: "app1", path: "../app1", integration_strategy: strategy }]),
      ),
    ).toBe(true);
  });

  it.each(["exec/{project}-{id}", "feature/{topic}", "{type}/{topic}"])(
    "accepts branch_template %s",
    (template) => {
      expect(
        validate(configWithRepos([{ name: "app1", path: "../app1", branch_template: template }])),
      ).toBe(true);
    },
  );

  it.each([
    "feature/static",
    "{branch}/{id}",
    "{target}/{topic}",
    "{unknown}/{id}",
    "{id",
    "bad name/{id}",
    "a..b/{topic}",
    "a.lock/{id}",
    "-{id}",
    "{topic}/",
    "a//{id}",
    "{id}\\x",
    "",
    null,
    1,
  ])("rejects invalid branch_template %j", (template) => {
    expect(
      validate(configWithRepos([{ name: "app1", path: "../app1", branch_template: template }])),
    ).toBe(false);
  });

  it.each(["squash", "", null, false, 1, {}])(
    "rejects product integration_strategy %j",
    (strategy) => {
      expect(
        validate(
          configWithRepos([{ name: "app1", path: "../app1", integration_strategy: strategy }]),
        ),
      ).toBe(false);
    },
  );

  it("accepts a repository-wide kata authority and rejects invalid or reserved values", () => {
    expect(validate({ version: 1, kata_authority: "customer-docs", projects: {} })).toBe(true);
    for (const kataAuthority of ["Customer_Docs", "prj-example", "specdojo"]) {
      expect(validate({ version: 1, kata_authority: kataAuthority, projects: {} })).toBe(false);
    }
  });

  it("accepts only names usable as origin_repository for repository_name", () => {
    for (const name of ["partner-a", "Partner_A.docs", "a".repeat(100)]) {
      expect(validate({ version: 1, repository_name: name, projects: {} })).toBe(true);
    }
    for (const name of ["", "a b", "-a", "org/repo", "a".repeat(101), 1]) {
      expect(validate({ version: 1, repository_name: name, projects: {} })).toBe(false);
    }
  });

  it("accepts the supported output languages only", () => {
    for (const outputLocale of ["ja", "en"]) {
      expect(validate({ version: 1, output_locale: outputLocale, projects: {} })).toBe(true);
    }
    expect(validate({ version: 1, output_locale: "fr", projects: {} })).toBe(false);
  });

  it("accepts a project integration branch and rejects a blank value", () => {
    expect(
      validate({
        version: 1,
        projects: { "prj-0001": { integration_branch: "project/custom/develop" } },
      }),
    ).toBe(true);
    expect(validate({ version: 1, projects: { "prj-0001": { integration_branch: " " } } })).toBe(
      false,
    );
  });

  // PJR-APTB
  it("accepts sync.fetch_timeout_seconds as an integer from 1 to 86400 only", () => {
    const accepts = (value: unknown): boolean =>
      validate({
        version: 1,
        projects: { "prj-0001": { sync: { enabled: true, fetch_timeout_seconds: value } } },
      });
    for (const value of [1, 600, 86400]) expect(accepts(value)).toBe(true);
    for (const value of [0, 1.5, 86401, "600", null]) expect(accepts(value)).toBe(false);
  });

  // PJR-10A1
  it("accepts evidence.exclude paths", () => {
    for (const evidence of [{}, { exclude: [] }, { exclude: ["dist", "app1:packages/ui/dist/"] }]) {
      expect(validate({ version: 1, projects: { "prj-0001": { evidence } } })).toBe(true);
    }
  });

  it.each([
    { evidence: ["dist"] },
    { evidence: { excludes: ["dist"] } },
    { evidence: { exclude: "dist" } },
    { evidence: { exclude: [1] } },
    { evidence: { exclude: [" "] } },
    { evidence: { exclude: ["**/dist"] } },
    { evidence: { exclude: ["/dist"] } },
    { evidence: { exclude: ["dist", "dist"] } },
  ])("rejects invalid evidence settings %j", (project) => {
    expect(validate({ version: 1, projects: { "prj-0001": project } })).toBe(false);
  });

  it("accepts finalize.require_approval as a boolean only", () => {
    for (const finalize of [{}, { require_approval: true }, { require_approval: false }]) {
      expect(validate({ version: 1, projects: { "prj-0001": { finalize } } })).toBe(true);
    }
    for (const finalize of [true, { require_approval: "true" }, { strict: true }]) {
      expect(validate({ version: 1, projects: { "prj-0001": { finalize } } })).toBe(false);
    }
  });

  it("accepts project-specific parent validations with product repository assignments", () => {
    const valid = validate({
      version: 1,
      projects: {
        "prj-0002": {
          repos: [{ name: "specdojo-lp", path: "../specdojo-lp" }],
          run: {
            exec_defaults: ".specdojo/exec-defaults.yaml",
            parent_validations: [
              { id: "typecheck", repo: "specdojo-lp" },
              { id: "lint-ts", repo: "specdojo-lp" },
            ],
          },
        },
      },
    });

    expect(validate.errors ?? []).toEqual([]);
    expect(valid).toBe(true);
  });

  // PJR-YFVA
  it("lists the same parent validation IDs as the shared list and the runner", () => {
    const listedIds = (path: string): string[] => {
      const schema = load(readFileSync(path, "utf8")) as {
        $defs: { ParentValidationId: { enum: string[] } };
      };
      return schema.$defs.ParentValidationId.enum;
    };
    const ids = listedIds(schemaPath);

    expect(ids).toEqual(listedIds(join(dirname(schemaPath), "exec-defaults.schema.yaml")));
    expect([...ids].sort()).toEqual([...PARENT_VALIDATION_IDS].sort());
    for (const key of ["parent_validations", "parent_validations_exclude"]) {
      validate({ version: 1, projects: { "prj-0001": { run: { [key]: ids } } } });
      expect(validate.errors ?? []).toEqual([]);
    }
  });

  it("rejects unknown project-specific parent validation IDs and command injection keys", () => {
    expect(
      validate({
        version: 1,
        projects: {
          "prj-0001": { run: { parent_validations: ["arbitrary-command"] } },
        },
      }),
    ).toBe(false);
    expect(
      validate({
        version: 1,
        projects: {
          "prj-0001": {
            run: {
              parent_validations: [{ id: "typecheck", repo: "app1", command: "npm run evil" }],
            },
          },
        },
      }),
    ).toBe(false);
  });

  it("accepts exclusions alongside additions and accepts an empty exclusion list", () => {
    for (const exclusions of [
      [],
      ["test-unit", "test-integration", { id: "typecheck", repo: "project" }],
      [{ id: "typecheck", repo: "specdojo-lp" }],
    ]) {
      expect(
        validate({
          version: 1,
          projects: {
            "prj-0002": {
              run: {
                parent_validations_exclude: exclusions,
                parent_validations: [{ id: "typecheck", repo: "specdojo-lp" }],
              },
            },
          },
        }),
      ).toBe(true);
    }
  });

  it.each(
    [
      null,
      "test-unit",
      ["arbitrary-command"],
      ["test-unit", "test-unit"],
      [{ id: "test-unit" }],
      [{ id: "typecheck", repo: "App1" }],
      [{ id: "typecheck", repo: "project", command: "npm run evil" }],
    ].map((exclusions) => ({ exclusions })),
  )("rejects invalid exclusion entries: %j", ({ exclusions }) => {
    expect(
      validate({
        version: 1,
        projects: { "prj-0002": { run: { parent_validations_exclude: exclusions } } },
      }),
    ).toBe(false);
  });

  it("accepts only protected repository-relative agent member paths", () => {
    expect(
      validate({
        version: 1,
        agent_members_path: ".specdojo/custom-agents.yaml",
        projects: { "prj-0001": {} },
      }),
    ).toBe(true);
    expect(
      validate({
        version: 1,
        agent_members_path: "docs/agent-members.yaml",
        projects: { "prj-0001": {} },
      }),
    ).toBe(false);
    expect(
      validate({
        version: 1,
        agent_members_path: ".specdojo/../agent-members.yaml",
        projects: { "prj-0001": {} },
      }),
    ).toBe(false);
  });

  it("rejects a repository name outside [a-z0-9-]", () => {
    expect(validate(configWithRepos([{ name: "App1", path: "../app1" }]))).toBe(false);
    expect(validate.errors?.map((error) => error.instancePath)).toContain(
      "/projects/prj-0001/repos/0/name",
    );
  });

  it("rejects the reserved repository name project", () => {
    expect(validate(configWithRepos([{ name: "project", path: "../app1" }]))).toBe(false);
    expect(validate.errors?.map((error) => error.instancePath)).toContain(
      "/projects/prj-0001/repos/0/name",
    );
  });

  it("rejects a repository without path and an absolute path", () => {
    expect(validate(configWithRepos([{ name: "app1" }]))).toBe(false);
    expect(validate(configWithRepos([{ name: "app1", path: "/srv/app1" }]))).toBe(false);
  });

  it("rejects unknown repository keys and non-boolean setup flags", () => {
    expect(validate(configWithRepos([{ name: "app1", path: "../app1", branch: "main" }]))).toBe(
      false,
    );
    expect(
      validate(configWithRepos([{ name: "app1", path: "../app1", setup: { install: "yes" } }])),
    ).toBe(false);
  });
});
