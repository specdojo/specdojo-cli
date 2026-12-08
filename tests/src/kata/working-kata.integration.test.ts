import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  realpathSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { createHash } from "node:crypto";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { dump } from "js-yaml";
import {
  type runAgentPlan,
  resolveGradingPlanActor as resolveGradeRunActor,
} from "../../../src/exec/agent-plan.js";
import { generateSinglePlan } from "../../../src/exec/plans.js";
import { gitOutput } from "../../../src/exec/worktree.js";
import { runGrade } from "../../../src/grade/run.js";
import { discoverGradeTargets } from "../../../src/grade/target-discovery.js";
import { ejectKata, findKataResource } from "../../../src/kata/command.js";
import { resolveKataRefs } from "../../../src/kata/kata.js";
import { planConventionsFiles, readPlanFile } from "../../../src/shared/plan-conventions.js";
import { writeGradeRunFixture } from "../../helpers/grade-run-fixture.js";

// PJR-2H8W: a project that declares the SpecDojo repository in `repos` resolves the unpublished
// working kata of that repository before the npm bundle, plans and grades against it, and never
// treats the bundled copy under node_modules as something to edit.

const PROJECT_ID = "test";
const KATA_BASE = "docs/ja/specdojo";

function kataDocument(id: string, type: string, extra: Record<string, string>, body: string) {
  const fields = Object.entries({ id, type, status: "draft", ...extra })
    .map(([key, value]) => `  ${key}: ${value}`)
    .join("\n");
  return `---\nspecdojo:\n${fields}\n---\n\n# ${body}\n\n${body} の本文。\n`;
}

// The working version declares a recipe that has not been published to npm yet.
const WORKING_KATA: Record<string, string> = {
  "rulebooks/widget-rulebook.md": kataDocument(
    "specdojo:widget-rulebook",
    "rulebook",
    {
      recipe: "specdojo:widget-recipe",
      sample: "specdojo:widget-sample",
      template: "specdojo:widget-template",
    },
    "Widget Rulebook (working)",
  ),
  "recipes/widget-recipe.md": kataDocument(
    "specdojo:widget-recipe",
    "recipe",
    { rulebook: "specdojo:widget-rulebook" },
    "Widget Recipe (working)",
  ),
  "samples/widget-sample.md": kataDocument(
    "specdojo:widget-sample",
    "project",
    { rulebook: "specdojo:widget-rulebook" },
    "Widget Sample (working)",
  ),
  "templates/widget-template.md": kataDocument(
    "specdojo:widget-template",
    "template",
    { rulebook: "specdojo:widget-rulebook" },
    "Widget Template (working)",
  ),
};

const BUNDLED_KATA: Record<string, string> = {
  "rulebooks/widget-rulebook.md": kataDocument(
    "specdojo:widget-rulebook",
    "rulebook",
    { sample: "specdojo:widget-sample", template: "specdojo:widget-template" },
    "Widget Rulebook (bundled)",
  ),
  "samples/widget-sample.md": kataDocument(
    "specdojo:widget-sample",
    "project",
    { rulebook: "specdojo:widget-rulebook" },
    "Widget Sample (bundled)",
  ),
  "templates/widget-template.md": kataDocument(
    "specdojo:widget-template",
    "template",
    { rulebook: "specdojo:widget-rulebook" },
    "Widget Template (bundled)",
  ),
};

const GRADE_OUTPUT = [
  "[VIEWPOINT vp-content]",
  "LEVEL: 4",
  "Content verified.",
  "[END VIEWPOINT]",
  "[DONE_CRITERIA]",
  "DC-001: satisfied: Widget を説明している。",
  "[END DONE_CRITERIA]",
  "",
].join("\n");

const executePlan = vi.fn<typeof runAgentPlan>();
const originalCwd = process.cwd();
const ENV_KEYS = [
  "SPECDOJO_PACKAGE_ROOT",
  "SPECDOJO_PROJECT",
  "SPECDOJO_SCHEDULE_PATH",
  "SPECDOJO_EXECUTION_PATH",
];
const originalEnv = Object.fromEntries(ENV_KEYS.map((key) => [key, process.env[key]]));
let parent: string;
let project: string;
let core: string;
let bundle: string;

function git(cwd: string, ...args: string[]): string {
  return gitOutput(cwd, args).trim();
}

function writeFile(path: string, content: string): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content, "utf8");
}

function initRepository(path: string): void {
  git(path, "init");
  git(path, "add", "-A");
  git(path, "commit", "-m", "initial");
}

// Content digest of every file under a directory, keyed by relative path.
function treeDigest(root: string): Record<string, string> {
  const digest: Record<string, string> = {};
  const walk = (dir: string): void => {
    for (const name of readdirSync(dir).sort()) {
      const path = join(dir, name);
      if (statSync(path).isDirectory()) walk(path);
      else
        digest[relative(root, path)] = createHash("sha256")
          .update(readFileSync(path))
          .digest("hex");
    }
  };
  walk(root);
  return digest;
}

function setRepos(repos: { name: string; path: string }[] | undefined): void {
  const configPath = join(project, ".specdojo/specdojo.config.json");
  const config = JSON.parse(readFileSync(configPath, "utf8"));
  if (repos) config.projects[PROJECT_ID].repos = repos;
  else delete config.projects[PROJECT_ID].repos;
  writeFileSync(configPath, JSON.stringify(config), "utf8");
}

function task(approach: "draft" | "rulebook-maintenance") {
  return {
    id: `T-TEST-widget-${approach}`,
    mode: "edit" as const,
    local_id: "widget",
    approach,
    schedule_file: "",
    fifo_rank: 0,
    critical_first_rank: 0,
  };
}

async function planFor(approach: "draft" | "rulebook-maintenance"): Promise<string> {
  const planPath = await generateSinglePlan({
    executionPath: join(project, "execution"),
    projectId: PROJECT_ID,
    catalogPath: join(project, "catalog"),
    task: task(approach),
  });
  return readFileSync(planPath, "utf8");
}

beforeEach(() => {
  parent = realpathSync(mkdtempSync(join(tmpdir(), "specdojo-working-kata-")));
  project = join(parent, "project");
  core = join(parent, "core");
  bundle = join(project, "node_modules/specdojo");

  for (const [path, content] of Object.entries(WORKING_KATA)) {
    writeFile(join(core, KATA_BASE, path), content);
  }
  writeFile(
    join(core, KATA_BASE, "standards/guide-authoring-standard.md"),
    kataDocument("specdojo:guide-authoring-standard", "standard", {}, "Guide Standard (working)"),
  );
  initRepository(core);

  // The npm bundle carries the published (older) kata and the resources plans depend on.
  for (const resource of ["docs/ja/specdojo/exec-templates", "docs/ja/specdojo/defaults"]) {
    cpSync(join(originalCwd, resource), join(bundle, resource), { recursive: true });
  }
  cpSync(join(originalCwd, "docs/specdojo/schemas"), join(bundle, "docs/specdojo/schemas"), {
    recursive: true,
  });
  for (const [path, content] of Object.entries(BUNDLED_KATA)) {
    writeFile(join(bundle, KATA_BASE, path), content);
  }
  writeFile(join(bundle, "package.json"), '{"name":"specdojo","version":"0.14.0"}\n');

  writeGradeRunFixture(project);
  setRepos([{ name: "core", path: "../core" }]);
  writeFile(
    join(project, "catalog/dct-widget.yaml"),
    dump({
      id: `${PROJECT_ID}:dct-widget`,
      type: "project",
      status: "draft",
      rulebook: "none",
      base_path: "/docs/ja/product",
      groups: [
        {
          title: "Widget",
          deliverables: [
            {
              local_id: "widget",
              name: "Widget",
              kind: "work",
              path: "widget.md",
              rulebook: "specdojo:widget-rulebook",
              done_criteria: [
                { text: "Widget is described", roles: ["QE"], viewpoint: "vp-content" },
              ],
            },
          ],
        },
      ],
    }),
  );
  writeFile(
    join(project, "docs/ja/product/widget.md"),
    "---\nspecdojo:\n  id: widget\n  type: project\n  status: draft\n  rulebook: specdojo:widget-rulebook\n---\n\n# Widget\n\nWidget の説明。\n",
  );
  writeFile(join(project, ".gitignore"), "node_modules/\nexecution/grade/generated/\n");
  initRepository(project);

  process.chdir(project);
  process.env.SPECDOJO_PACKAGE_ROOT = bundle;
  process.env.SPECDOJO_SCHEDULE_PATH = join(project, "schedule");
  process.env.SPECDOJO_EXECUTION_PATH = join(project, "execution");
  delete process.env.SPECDOJO_PROJECT;
  executePlan.mockReset();
});

afterEach(() => {
  process.chdir(originalCwd);
  for (const [key, value] of Object.entries(originalEnv)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  rmSync(parent, { recursive: true, force: true });
});

describe("working kata of a declared SpecDojo repository", () => {
  it("resolves kata references to the declared repository before the npm bundle", () => {
    expect(resolveKataRefs("specdojo:widget-rulebook", "work", { projectId: PROJECT_ID })).toEqual({
      rulebook: "core:docs/ja/specdojo/rulebooks/widget-rulebook.md",
      recipe: "core:docs/ja/specdojo/recipes/widget-recipe.md",
      sample: "core:docs/ja/specdojo/samples/widget-sample.md",
      template: "core:docs/ja/specdojo/templates/widget-template.md",
    });
    const resource = findKataResource("specdojo:widget-rulebook", {
      roots: { projectId: PROJECT_ID },
    });
    expect(resource).toMatchObject({
      source: "repo:core",
      resolvedPath: join(core, KATA_BASE, "rulebooks/widget-rulebook.md"),
    });
  });

  it("falls back to the npm bundle when the project does not declare the repository", () => {
    setRepos(undefined);

    const refs = resolveKataRefs("specdojo:widget-rulebook", "work", { projectId: PROJECT_ID });

    expect(refs.rulebook).toBe(
      "node_modules/specdojo/docs/ja/specdojo/rulebooks/widget-rulebook.md",
    );
    // The unpublished recipe is not declared by the bundled rulebook.
    expect(refs.recipe).toBe("_MISSING_");
  });

  it("references the working kata, including an unpublished recipe, in an exec plan", async () => {
    const plan = await planFor("draft");

    expect(plan).toContain("core:docs/ja/specdojo/rulebooks/widget-rulebook.md");
    expect(plan).toContain("core:docs/ja/specdojo/recipes/widget-recipe.md");
    expect(plan).toContain("core:docs/ja/specdojo/samples/widget-sample.md");
    expect(plan).toContain("core:docs/ja/specdojo/templates/widget-template.md");
    expect(plan).not.toContain("node_modules/specdojo/docs/ja/specdojo/rulebooks");
  });

  // PJR-C9ST: prj-0001 と同じ形（宣言したリポジトリに exec のテンプレートと schema もある）でも、
  // CLI の版と対になる資源は実行中のパッケージから読み、写しには specdojo:<path> で書く。
  it("reads exec templates from the running package and records them as specdojo:<path>", async () => {
    for (const resource of ["docs/ja/specdojo/exec-templates", "docs/specdojo/schemas"]) {
      cpSync(join(originalCwd, resource), join(core, resource), { recursive: true });
    }
    writeFile(
      join(core, "docs/ja/specdojo/exec-templates/xp-common-conventions-template.md"),
      "## 共通: 記法・成果物規約\n\n- working copy that must not be used\n",
    );

    const planPath = await generateSinglePlan({
      executionPath: join(project, "execution"),
      projectId: PROJECT_ID,
      catalogPath: join(project, "catalog"),
      task: task("draft"),
    });
    const [snapshot] = planConventionsFiles(readFileSync(planPath, "utf8"), dirname(planPath));
    const recorded = readFileSync(snapshot, "utf8");
    const template = "docs/ja/specdojo/exec-templates/xp-common-conventions-template.md";

    expect(recorded).toContain(`\`specdojo:${template}\``);
    expect(recorded).not.toContain("core:docs/ja/specdojo/exec-templates");
    expect(recorded).not.toContain("node_modules");
    expect(recorded).not.toContain("working copy that must not be used");
    const prompt = readPlanFile(planPath);
    expect(prompt).toContain(`\`node_modules/specdojo/${template}\``);
    expect(prompt).not.toContain("specdojo:docs/");
    // 型を参照する plan の `<repo>:<path>` は変えない。
    expect(prompt).toContain("core:docs/ja/specdojo/rulebooks/widget-rulebook.md");
  });

  it("targets the declared repository when a plan maintains the working rulebook", async () => {
    const plan = await planFor("rulebook-maintenance");

    expect(plan).toMatch(
      /targets:\n(?:\s+- .*\n)*\s+- core:docs\/ja\/specdojo\/rulebooks\/widget-rulebook\.md/,
    );
  });

  it("refuses to plan maintenance of the bundled kata under node_modules", async () => {
    setRepos(undefined);
    const before = treeDigest(bundle);

    await expect(planFor("rulebook-maintenance")).rejects.toThrow(
      /cannot edit bundled package kata \(node_modules\/specdojo\/docs\/ja\/specdojo\/rulebooks\/widget-rulebook\.md\)/,
    );
    expect(treeDigest(bundle)).toEqual(before);
  });

  it("ejects the working kata into the project without touching the bundle or the repository", () => {
    const before = treeDigest(bundle);

    const result = ejectKata("specdojo:widget-recipe", { roots: { projectId: PROJECT_ID } });

    expect(result).toMatchObject({
      relativePath: "docs/ja/specdojo/recipes/widget-recipe.md",
      action: "copy",
    });
    expect(readFileSync(join(project, KATA_BASE, "recipes/widget-recipe.md"), "utf8")).toBe(
      WORKING_KATA["recipes/widget-recipe.md"],
    );
    expect(treeDigest(bundle)).toEqual(before);
    expect(git(core, "status", "--porcelain")).toBe("");
  });

  it("discovers the project's and the working kata as grade targets but not the bundled kata", () => {
    const targets = discoverGradeTargets({ target: "kata", project: PROJECT_ID });

    // writeGradeRunFixture ejects example-rulebook into the project itself.
    expect(targets).toEqual(
      [
        join(project, KATA_BASE, "rulebooks/example-rulebook.md"),
        ...Object.keys(WORKING_KATA).map((path) => join(core, KATA_BASE, path)),
      ].sort(),
    );
  });

  it("grades a deliverable against the working rulebook and leaves the bundle unchanged", async () => {
    const bundleBefore = treeDigest(bundle);
    let gradePlan = "";
    executePlan.mockImplementation(async ({ planPath }) => {
      gradePlan = readFileSync(planPath, "utf8");
      return {
        actor: "actual-grader",
        command: "test",
        execution: { result: "success", exitCode: 0, stdout: GRADE_OUTPUT, stderr: "" },
      };
    });

    await runGrade(
      { target: "deliverable", project: PROJECT_ID, runId: "working-kata" },
      { executePlan, resolveActor: resolveGradeRunActor },
    );

    expect(executePlan).toHaveBeenCalledTimes(1);
    expect(gradePlan).toContain("../core/docs/ja/specdojo/rulebooks/widget-rulebook.md");
    expect(gradePlan).toContain("../core/docs/ja/specdojo/recipes/widget-recipe.md");
    expect(gradePlan).not.toContain("node_modules/specdojo");
    expect(treeDigest(bundle)).toEqual(bundleBefore);
    expect(git(core, "status", "--porcelain")).toBe("");
  });
});
