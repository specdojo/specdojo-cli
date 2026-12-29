import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { gradeContentHash } from "../../src/shared/grade-result.js";

/**
 * A project repository and the SpecDojo repository it declares in `repos`, for `kata confirm`.
 * The kata are named after what they show: `widget` can be confirmed, the others cannot.
 */
export type KataConfirmFixture = { project: string; core: string };

const KATA = "docs/ja/specdojo";
export const EXECUTION = "docs/ja/projects/test/execution";

export function writeFixtureFile(root: string, path: string, content: string): void {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), content, "utf8");
}

export function kataMarkdown(
  id: string,
  type: string,
  opts: { status?: string; fields?: string[]; body?: string } = {},
): string {
  const lines = [`id: ${id}`, `type: ${type}`, `status: ${opts.status ?? "draft"}`];
  return [
    "---",
    "specdojo:",
    ...[...lines, ...(opts.fields ?? [])].map((line) => `  ${line}`),
    "---",
    "",
    `# ${id}`,
    "",
    opts.body ?? "本文。",
    "",
  ].join("\n");
}

function rulebook(name: string, fields: string[], opts: { status?: string; body?: string } = {}) {
  return kataMarkdown(`specdojo:${name}-rulebook`, "rulebook", { ...opts, fields });
}

export function gradeResultYaml(
  id: string,
  content: string,
  opts: { verdict?: string; score?: number } = {},
): string {
  return [
    "version: 1",
    `document: ${id}`,
    "path: ignored.md",
    "target: kata",
    "rubric: test-rubric",
    `verdict: ${opts.verdict ?? "pass"}`,
    `score: ${opts.score ?? 90}`,
    'graded_at: "2026-12-01T00:00:00.000Z"',
    "graded_by: grader",
    `content_hash: ${gradeContentHash(content)}`,
    "categories: {}",
    "viewpoints: {}",
    "finding_counts: { blocker: 0, major: 0, minor: 0, note: 0 }",
    "findings: []",
    "",
  ].join("\n");
}

function ticket(id: string, status: string): string {
  return [
    "---",
    "specdojo:",
    `  id: test:${id.toLowerCase()}-confirm-kata`,
    "  type: project",
    "  status: draft",
    "  item_type: decision",
    `  item_status: ${status}`,
    "  priority: medium",
    "  owner: PO",
    '  registered_at: "2026-12-01T00:00:00Z"',
    "---",
    "",
    `# ${id} 型を確定する`,
    "",
    "## 1. 概要",
    "",
    "型を確定する。",
    "",
  ].join("\n");
}

const NONE = ["recipe: not-needed", "sample: not-needed", "template: not-needed"];

/** Kata of the declared repository by path under `docs/ja/specdojo`. */
export const FIXTURE_KATA: Readonly<Record<string, string>> = {
  "rulebooks/widget-rulebook.md": rulebook(
    "widget",
    [
      "recipe: specdojo:widget-recipe",
      "sample:",
      "  - specdojo:widget-sample",
      "  - specdojo:widget-extra-sample",
      "template: specdojo:widget-template",
    ],
    {
      body: "- 未確定の項目は _UNDECIDED_: で始め、`_TODO_:` と分ける。\n- `_UNDECIDED_:` 書き方の例。\n\n```markdown\n_CONTEXT_: 例。\n```",
    },
  ),
  "recipes/widget-recipe.md": kataMarkdown("specdojo:widget-recipe", "recipe", {
    body: "- _UNDECIDED_: 決まっていない論点の書き方の例。",
  }),
  "samples/widget-sample.yaml":
    "# comment\nid: specdojo:widget-sample\ntype: data\nstatus: draft\nrulebook: specdojo:widget-rulebook\nitems:\n  # _UNDECIDED_: 例の内容。\n  - name: a\n    status: draft\n",
  "samples/widget-extra-sample.md": kataMarkdown("specdojo:widget-extra-sample", "data", {
    status: "ready",
  }),
  "templates/widget-template.md": kataMarkdown("specdojo:widget-template", "template", {
    fields: ["frontmatter_template:", "  specdojo:", "    id: _LOCAL_ID_", "    status: draft"],
    body: "_TODO_: 目的を書く。",
  }),
  "rulebooks/marked-rulebook.md": rulebook(
    "marked",
    ["sample: specdojo:marked-sample", "template: specdojo:marked-template"],
    { body: "_TODO_: 後で書く。\n\n- _UNDECIDED_: recipe の要否は未判断である。" },
  ),
  "samples/marked-sample.md": kataMarkdown("specdojo:marked-sample", "data", {
    body: "_CONTEXT_: 調べて書く。\n\n_UNDECIDED_: 保管先。",
  }),
  "templates/marked-template.yaml":
    "id: specdojo:marked-template\ntype: template\nstatus: draft\n# _CONTEXT_: 調べて書く。\nname: _TODO_\n",
  "rulebooks/old-rulebook.md": rulebook("old", NONE, { status: "deprecated" }),
  "rulebooks/missing-rulebook.md": rulebook("missing", ["recipe: specdojo:missing-recipe"]),
  "rulebooks/hidden-rulebook.md": rulebook("hidden", NONE),
  "recipes/hidden-recipe.md": kataMarkdown("specdojo:hidden-recipe", "recipe"),
  "rulebooks/misnamed-rulebook.md": rulebook("misnamed", ["recipe: specdojo:misnamed-recipe"]),
  "recipes/misnamed-recipe.md": kataMarkdown("specdojo:another-recipe", "recipe"),
  "rulebooks/graded-rulebook.md": rulebook("graded", ["recipe: undecided"]),
};

/** `parent` receives `project/` and `core/`. Neither is a Git repository. */
export function writeKataConfirmFixture(parent: string): KataConfirmFixture {
  const project = join(parent, "project");
  const core = join(parent, "core");
  writeFixtureFile(
    project,
    ".specdojo/specdojo.config.json",
    JSON.stringify({
      version: 1,
      current_project: "test",
      projects: {
        test: {
          base_path: "docs/ja/projects/test",
          execution_path: "execution",
          project_register_path: "register",
          members_path: "pm-members.yaml",
          repos: [{ name: "core", path: "../core" }],
        },
      },
    }),
  );
  writeFixtureFile(
    project,
    "docs/ja/projects/test/pm-members.yaml",
    [
      "id: test:pm-members",
      "type: project",
      "status: draft",
      "title: Members",
      "rulebook: specdojo:pm-members-rulebook",
      "version: 1",
      "project_id: test",
      "members:",
      "  - nickname: alice",
      "    display_name: Alice",
      "    email: null",
      "    roles: [PO]",
      "    type: human",
      "",
    ].join("\n"),
  );
  writeFixtureFile(
    project,
    ".specdojo/agent-members.yaml",
    [
      "version: 1",
      "members:",
      "  - nickname: robot",
      "    display_name: Robot",
      "    email: null",
      "    roles: [DEV]",
      "    type: agent",
      "    provider: claude",
      "    mode: edit",
      "    proficiency: normal",
      "    capabilities: []",
      "    priority: 1",
      "",
    ].join("\n"),
  );
  const register = "docs/ja/projects/test/register";
  writeFixtureFile(project, `${register}/pjr-ab12-confirm-kata.md`, ticket("PJR-AB12", "open"));
  writeFixtureFile(project, `${register}/pjr-cd34-confirm-kata.md`, ticket("PJR-CD34", "rejected"));

  for (const [path, content] of Object.entries(FIXTURE_KATA)) {
    writeFixtureFile(core, `${KATA}/${path}`, content);
  }
  // 訳は、正本と一致しているもの（rulebook・YAML の sample）と、古いもの（recipe）を置く。
  writeFixtureFile(core, ".specdojo/index-config.yaml", "locales:\n  - ja\n  - en\n");
  const translation = (id: string, type: string, hash: string): string =>
    kataMarkdown(id, type, {
      fields: [
        "translated_from:",
        "  locale: ja",
        `  source_hash: ${hash}`,
        '  date: "2026-12-01"',
      ],
    });
  const hashOf = (path: string): string => gradeContentHash(FIXTURE_KATA[path]!);
  writeFixtureFile(
    core,
    "docs/en/specdojo/rulebooks/widget-rulebook.md",
    translation("specdojo:widget-rulebook", "rulebook", hashOf("rulebooks/widget-rulebook.md")),
  );
  writeFixtureFile(
    core,
    "docs/en/specdojo/recipes/widget-recipe.md",
    translation("specdojo:widget-recipe", "recipe", "0".repeat(64)),
  );
  writeFixtureFile(
    core,
    "docs/en/specdojo/samples/widget-sample.yaml",
    FIXTURE_KATA["samples/widget-sample.yaml"]!,
  );
  writeFixtureFile(
    core,
    "docs/en/translated-from.yaml",
    [
      "files:",
      "  specdojo/samples/widget-sample.yaml:",
      `    source_hash: ${hashOf("samples/widget-sample.yaml")}`,
      '    date: "2026-12-01"',
      "",
    ].join("\n"),
  );
  writeFixtureFile(
    project,
    `${EXECUTION}/grade/results/core/specdojo.widget-rulebook.yaml`,
    gradeResultYaml("specdojo:widget-rulebook", FIXTURE_KATA["rulebooks/widget-rulebook.md"]!),
  );
  writeFixtureFile(
    project,
    `${EXECUTION}/grade/results/core/specdojo.graded-rulebook.yaml`,
    gradeResultYaml("specdojo:graded-rulebook", "an earlier version", {
      verdict: "needs-work",
      score: 70,
    }),
  );
  return { project, core };
}
