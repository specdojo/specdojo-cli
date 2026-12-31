import { describe, expect, it } from "vitest";
import {
  isValidNotApplicableValidation,
  mechanicallyNotApplicableReason,
} from "../../../src/exec/reporter-validation-applicability.js";
import { buildExecutorPrompt } from "../../../src/exec/run/agent.js";
import type { SpecDojoConfig } from "../../../src/shared/specdojo-config.js";

const CATALOG = "npm run validate:catalog";
const HISTORY = "npm run validate:history-links";
const JA_BASE = "docs/ja/projects/prj-0001";
const EN_BASE = "docs/en/projects/prj-0002";

const config: SpecDojoConfig = {
  version: 1,
  current_project: "prj-0001",
  projects: {
    "prj-0001": { base_path: JA_BASE, catalog_path: "catalog" },
    "prj-0002": { base_path: `${EN_BASE}/`, catalog_path: "catalog" },
  },
};

function options(
  projectId: string,
  changedPath: string,
  specdojoConfig: SpecDojoConfig | null = config,
) {
  return {
    specdojoConfig,
    projectId,
    changedPaths: [changedPath],
    packageScripts: {
      "validate:catalog": "specdojo catalog validate",
      "validate:history-links": "specdojo-docs-lint history-links",
    },
    packageDependencies: new Set<string>(),
    locale: "en" as const,
  };
}

/** Accepting `not_applicable` and deriving the reason must agree. */
function isApplicable(command: string, given: ReturnType<typeof options>): boolean {
  const reason = mechanicallyNotApplicableReason(command, given);
  const isAccepted = isValidNotApplicableValidation(command, "not changed", given);
  expect(isAccepted).toBe(reason !== undefined);
  return !isAccepted;
}

describe("validation applicability with base_path", () => {
  it.each([
    ["prj-0001", `${JA_BASE}/design/a.md`, true],
    ["prj-0001", `${EN_BASE}/design/a.md`, false],
    ["prj-0002", `${EN_BASE}/design/a.md`, true],
    ["prj-0002", "docs/en/product/a.md", false],
  ])("judges catalog validate of %s for %s as %s", (projectId, path, expected) => {
    expect(isApplicable(CATALOG, options(projectId, path))).toBe(expected);
  });

  it("applies the targeted history command to changed tickets", () => {
    const command =
      "npm run validate:history-links -- --allow-empty --data docs/ja/projects/prj-0001/controls/project-register/pjr-ab12-a.md";
    expect(
      isApplicable(
        command,
        options("prj-0001", `${JA_BASE}/controls/project-register/pjr-ab12-a.md`),
      ),
    ).toBe(true);
    expect(isApplicable(command, options("prj-0001", `${JA_BASE}/design/a.md`))).toBe(false);
  });

  it("names the location of the project in the derived reason", () => {
    expect(mechanicallyNotApplicableReason(CATALOG, options("prj-0001", "src/a.ts"))).toContain(
      "docs/ja/projects/",
    );
    expect(mechanicallyNotApplicableReason(CATALOG, options("prj-0002", "src/a.ts"))).toContain(
      `${EN_BASE}/`,
    );
  });

  it.each([
    `${JA_BASE}/controls/project-register/pjr-ab12-a.md`,
    `${EN_BASE}/controls/project-register/pjr-ab12-a.md`,
    // `docs/ja/projects/` covers projects that are not in the configuration.
    "docs/ja/projects/prj-0009/controls/project-register/pjr-ab12-a.md",
  ])("requires history-links for %s", (path) => {
    expect(isApplicable(HISTORY, options("prj-0002", path))).toBe(true);
  });

  it.each([
    `${EN_BASE}/controls/project-register/pjr-index.md`,
    `${EN_BASE}/design/a.md`,
    "docs/en/projects/prj-0009/controls/project-register/pjr-ab12-a.md",
  ])("does not require history-links for %s", (path) => {
    expect(isApplicable(HISTORY, options("prj-0002", path))).toBe(false);
  });

  it("uses docs/ja/projects/ when base_path is missing or outside the repository", () => {
    for (const base_path of [undefined, ".", "../other"]) {
      const given = options("prj-0001", `${JA_BASE}/a.md`, {
        version: 1,
        projects: { "prj-0001": { base_path, catalog_path: "catalog" } },
      });
      expect(isApplicable(CATALOG, given)).toBe(true);
    }
    const ticket = `${JA_BASE}/controls/project-register/pjr-ab12-a.md`;
    expect(isApplicable(HISTORY, options("prj-0001", ticket, null))).toBe(true);
  });
});

describe("executor prompt with base_path", () => {
  const plan = (projectId: string): string =>
    `---\nspecdojo:\n  task_id: PJR-AB12\n  project_id: ${projectId}\n---\n\n# Plan\n`;

  it("names the location of the project of the plan", () => {
    const prompt = buildExecutorPrompt(plan("prj-0002"), [], { specdojoConfig: config });

    expect(prompt).toContain(`your deliverable changes reach \`${EN_BASE}/\``);
    expect(prompt).toContain(`outside \`${EN_BASE}/\`, is a valid reason`);
    expect(prompt).toContain(`\`${EN_BASE}/**/controls/project-register/pjr-*.md\``);
  });

  it("keeps the wording for docs/ja/projects/ projects and without a configuration", () => {
    const jaOnly: SpecDojoConfig = {
      version: 1,
      projects: { "prj-0001": { base_path: JA_BASE, catalog_path: "catalog" } },
    };
    const actual = buildExecutorPrompt(plan("prj-0001"), [], { specdojoConfig: jaOnly });

    expect(actual).toBe(buildExecutorPrompt(plan("prj-0001"), [], { specdojoConfig: null }));
    expect(actual).toContain(
      "changed history file (`docs/ja/projects/**/controls/project-register/pjr-*.md` excluding",
    );
    expect(actual).toContain("your deliverable changes reach `docs/ja/projects/`.");
  });
});
