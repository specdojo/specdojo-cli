import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import ts from "typescript";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { loadExternalProjects } from "../../../packages/docs-site/.vitepress/external-links.js";
import {
  createGradeSummaryReader,
  createSiteDocumentSourceResolver,
  siteGradeContentHash,
  type GradeSummaryReader,
} from "../../../packages/docs-site/.vitepress/grade-records.js";
import type { StagedProductRepo } from "../../../packages/docs-site/.vitepress/product-repos.js";
import {
  decodeGradeSummary,
  encodeGradeSummary,
  type GradeSummary,
} from "../../../packages/docs-site/.vitepress/theme/grade-summary-view.js";
import { gradeContentHash } from "../../../src/shared/grade-result.js";
import { dump } from "../../../src/shared/yaml.js";

const DOC_PATH = "docs/ja/product/cdfd-a.md";
const DOC_CONTENT = "---\nspecdojo:\n  id: cdfd-a\n---\n\n# A\n";
const RESULTS = "docs/ja/projects/prj-0001/execution/grade/results";

let parent: string;
let warnings: string[];
const warn = (message: string): void => {
  warnings.push(message);
};

beforeEach(() => {
  parent = mkdtempSync(join(tmpdir(), "specdojo-grade-records-"));
  warnings = [];
});

afterEach(() => {
  rmSync(parent, { recursive: true, force: true });
});

function write(relativePath: string, content: string): void {
  const file = join(parent, relativePath);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, content, "utf8");
}

type Finding = { severity: string; message: string; [key: string]: unknown };

function gradeYaml(overrides: Record<string, unknown> = {}, findings: Finding[] = []): string {
  const count = (severity: string): number =>
    findings.filter((finding) => finding.severity === severity).length;
  return dump({
    version: 1,
    document: "cdfd-a",
    path: DOC_PATH,
    target: "deliverable",
    verdict: "pass",
    score: 97,
    graded_at: "2026-12-05T00:10:16.727Z",
    graded_by: "review-executor",
    content_hash: gradeContentHash(DOC_CONTENT),
    finding_counts: {
      blocker: count("blocker"),
      major: count("major"),
      minor: count("minor"),
      note: count("note"),
    },
    findings,
    ...overrides,
  });
}

// 製品のリポジトリ（shop-cli）と、隣の project のリポジトリ（shop-project）の構成。
function writeSplitRepositories(): void {
  write(`shop-cli/${DOC_PATH}`, DOC_CONTENT);
  write(
    "shop-cli/.specdojo/specdojo.config.json",
    JSON.stringify({
      version: 1,
      projects: {},
      external_projects: { "prj-0001": { path: "../shop-project", project_id: "prj-0001" } },
    }),
  );
  write(
    "shop-project/.specdojo/specdojo.config.json",
    JSON.stringify({
      version: 1,
      projects: { "prj-0001": { base_path: "docs/ja/projects/prj-0001" } },
    }),
  );
}

function reader(
  workspace: string,
  options: { packageRoot?: string; productRepos?: StagedProductRepo[] } = {},
): GradeSummaryReader {
  const workspaceRoot = join(parent, workspace);
  return createGradeSummaryReader({
    workspaceRoot,
    resolveSource: createSiteDocumentSourceResolver({ workspaceRoot, ...options }),
    externalProjects: loadExternalProjects(workspaceRoot, {}, warn),
    warn,
  });
}

const JA_PAGE = { filePath: DOC_PATH, locale: "ja" } as const;

describe("grade records location", () => {
  it("finds the result of a project in the same repository", () => {
    write(`mono/${DOC_PATH}`, DOC_CONTENT);
    write(`mono/${RESULTS}/cdfd-a.yaml`, gradeYaml());
    expect(reader("mono").read("cdfd-a", JA_PAGE)).toEqual({
      locale: "ja",
      verdict: "pass",
      score: 97,
      findingCount: 0,
      gradedAt: "2026-12-05T00:10:16.727Z",
      gradedBy: "review-executor",
      changedAfterGrading: false,
      findings: [],
    });
  });

  it("replaces the namespace separator in the file name", () => {
    write(`mono/${DOC_PATH}`, DOC_CONTENT);
    write(`mono/${RESULTS}/prj-0001.pm-plan.yaml`, gradeYaml({ document: "prj-0001:pm-plan" }));
    expect(reader("mono").read("prj-0001:pm-plan", JA_PAGE)?.score).toBe(97);
  });

  it("finds the result under the repository folder of an external project", () => {
    writeSplitRepositories();
    write(
      `shop-project/${RESULTS}/cli/cdfd-a.yaml`,
      gradeYaml({ path: `../shop-cli/${DOC_PATH}`, score: 88 }),
    );
    const grades = reader("shop-cli");
    expect(grades.read("cdfd-a", JA_PAGE)?.score).toBe(88);
    grades.warnIfNothingFound();
    expect(warnings).toEqual([]);
  });

  it("prefers the result of the own repository", () => {
    writeSplitRepositories();
    write(`shop-cli/${RESULTS}/cdfd-a.yaml`, gradeYaml({ score: 91 }));
    write(
      `shop-project/${RESULTS}/cli/cdfd-a.yaml`,
      gradeYaml({ path: `../shop-cli/${DOC_PATH}`, score: 88 }),
    );
    expect(reader("shop-cli").read("cdfd-a", JA_PAGE)?.score).toBe(91);
  });

  it("ignores a result of the same id in another repository or with another document", () => {
    writeSplitRepositories();
    // project のリポジトリ自身の文書、別の製品の文書、document の違う記録。
    write(`shop-project/${RESULTS}/cdfd-a.yaml`, gradeYaml());
    write(
      `shop-project/${RESULTS}/app/cdfd-a.yaml`,
      gradeYaml({ path: `../shop-app/${DOC_PATH}` }),
    );
    write(
      `shop-project/${RESULTS}/cli/cdfd-a.yaml`,
      gradeYaml({ path: `../shop-cli/${DOC_PATH}`, document: "cdfd-b" }),
    );
    expect(reader("shop-cli").read("cdfd-a", JA_PAGE)).toBeUndefined();
  });

  it("matches by the main working tree when the site is built in a linked worktree", () => {
    writeSplitRepositories();
    write(
      `shop-project/${RESULTS}/cli/cdfd-a.yaml`,
      gradeYaml({ path: `../shop-cli/${DOC_PATH}` }),
    );
    write(`temp/next/${DOC_PATH}`, DOC_CONTENT);
    write("temp/next/.git", `gitdir: ${join(parent, "shop-cli/.git/worktrees/next")}\n`);
    write(
      "temp/next/.specdojo/specdojo.config.json",
      readFileSync(join(parent, "shop-cli/.specdojo/specdojo.config.json"), "utf8"),
    );
    expect(reader("temp/next").read("cdfd-a", JA_PAGE)?.score).toBe(97);
  });

  it("resolves the original file of staged product documents, package documents and YAML pages", () => {
    write("shop-app/docs/ja/product/x/app.md", "# App\n");
    write("mono/docs/ja/product/data/bdd-a.yaml", "id: bdd-a\n");
    write("mono/docs/ja/product/data/generated/bdd-a.md", "# generated\n");
    write("package/docs/ja/specdojo/guides/a.md", "# A\n");
    const resolve = createSiteDocumentSourceResolver({
      workspaceRoot: join(parent, "mono"),
      packageRoot: join(parent, "package"),
      productRepos: [
        {
          name: "app",
          root: join(parent, "shop-app"),
          docsRelativeDir: "ja/product/app",
          files: [],
        },
      ],
    });
    expect(resolve("docs/ja/product/app/x/app.md")?.file).toBe(
      join(parent, "shop-app/docs/ja/product/x/app.md"),
    );
    expect(resolve("docs/ja/product/data/generated/bdd-a.md")?.file).toBe(
      join(parent, "mono/docs/ja/product/data/bdd-a.yaml"),
    );
    expect(resolve("docs/ja/specdojo/guides/a.md")?.file).toBe(
      join(parent, "package/docs/ja/specdojo/guides/a.md"),
    );
    expect(resolve("docs/ja/product/app/index.md")).toBeUndefined();
  });

  it("looks for result directories only once", () => {
    write(`mono/${DOC_PATH}`, DOC_CONTENT);
    const grades = reader("mono");
    expect(grades.read("cdfd-a", JA_PAGE)).toBeUndefined();
    write(`mono/${RESULTS}/cdfd-a.yaml`, gradeYaml());
    expect(grades.read("cdfd-a", JA_PAGE)).toBeUndefined();
    expect(reader("mono").read("cdfd-a", JA_PAGE)).toBeDefined();
  });
});

describe("grade record content", () => {
  it("sorts findings by severity, keeps the order within one, and picks the message by locale", () => {
    write(`mono/${DOC_PATH}`, DOC_CONTENT);
    write(
      `mono/${RESULTS}/cdfd-a.yaml`,
      gradeYaml({}, [
        { severity: "note", message: "n1" },
        { severity: "minor", message: "m1", message_ja: "軽1", line: 5, rule: "vp-a", anchor: "x" },
        { severity: "blocker", message: "b1" },
        { severity: "minor", message: "m2" },
        { severity: "major", message: "j1", line: 0 },
      ]),
    );
    const grades = reader("mono");
    const ja = grades.read("cdfd-a", JA_PAGE);
    expect(ja?.findingCount).toBe(5);
    expect(ja?.findings.map((finding) => finding.message)).toEqual(["b1", "j1", "軽1", "m2", "n1"]);
    expect(ja?.findings[2]).toEqual({
      severity: "minor",
      rule: "vp-a",
      line: 5,
      anchor: "x",
      message: "軽1",
    });
    expect(ja?.findings[1]?.line).toBeUndefined();
    const en = grades.read("cdfd-a", { ...JA_PAGE, locale: "en" });
    expect(en?.findings[2]?.message).toBe("m1");
  });

  it("warns about an unreadable result once and continues", () => {
    write(`mono/${DOC_PATH}`, DOC_CONTENT);
    write(`mono/${RESULTS}/cdfd-a.yaml`, "verdict: [pass\n");
    write(`mono/${RESULTS}/cdfd-b.yaml`, gradeYaml({ document: "cdfd-b", score: "high" }));
    const grades = reader("mono");
    expect(grades.read("cdfd-a", JA_PAGE)).toBeUndefined();
    expect(grades.read("cdfd-a", JA_PAGE)).toBeUndefined();
    expect(grades.read("cdfd-b", JA_PAGE)).toBeUndefined();
    expect(warnings).toHaveLength(2);
    expect(warnings[0]).toContain("cdfd-a.yaml");
    expect(warnings[1]).toContain("score must be a number");
  });

  it("hashes the same way as gradeContentHash", () => {
    for (const content of [DOC_CONTENT, "a\r\nb\rc\n", "", "日本語\r\n"]) {
      expect(siteGradeContentHash(content)).toBe(gradeContentHash(content));
    }
    expect(siteGradeContentHash("a\r\n")).toBe(createHash("sha256").update("a\n").digest("hex"));
  });

  it("marks a document changed after grading", () => {
    write(`mono/${DOC_PATH}`, `${DOC_CONTENT}\nchanged\n`);
    write(`mono/${RESULTS}/cdfd-a.yaml`, gradeYaml());
    expect(reader("mono").read("cdfd-a", JA_PAGE)?.changedAfterGrading).toBe(true);
    write(`mono/${DOC_PATH}`, DOC_CONTENT.replace(/\n/g, "\r\n"));
    expect(reader("mono").read("cdfd-a", JA_PAGE)?.changedAfterGrading).toBe(false);
    write(`mono/${RESULTS}/cdfd-a.yaml`, gradeYaml({ content_hash: undefined }));
    expect(reader("mono").read("cdfd-a", JA_PAGE)?.changedAfterGrading).toBe(false);
  });
});

describe("warnIfNothingFound", () => {
  it("warns when an external result directory exists but nothing matched", () => {
    writeSplitRepositories();
    write(`shop-project/${RESULTS}/cdfd-a.yaml`, gradeYaml());
    const grades = reader("shop-cli");
    grades.read("cdfd-a", JA_PAGE);
    grades.warnIfNothingFound();
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toContain("no grade result matched");
  });

  it("stays quiet when the external project is not checked out or none is declared", () => {
    writeSplitRepositories();
    rmSync(join(parent, "shop-project"), { recursive: true });
    reader("shop-cli").warnIfNothingFound();
    write(`mono/${DOC_PATH}`, DOC_CONTENT);
    reader("mono").warnIfNothingFound();
    expect(warnings).toEqual([]);
  });
});

const SUMMARY: GradeSummary = {
  locale: "ja",
  verdict: "needs-work",
  score: 70,
  findingCount: 1,
  gradedAt: "2026-12-05T00:10:16.727Z",
  gradedBy: "review-executor",
  changedAfterGrading: false,
  findings: [
    {
      severity: "major",
      rule: "vp-a",
      line: 12,
      anchor: "{{ 1 + 1 }}",
      message: "`code` {{ 2 + 2 }} <script>alert(1)</script> <b>x</b>",
    },
  ],
};

describe("encodeGradeSummary", () => {
  it("round-trips without a `<` that would end the SFC script block", () => {
    const encoded = encodeGradeSummary(SUMMARY);
    expect(encoded).not.toContain("<");
    expect(decodeGradeSummary(encoded)).toEqual(SUMMARY);
    expect(decodeGradeSummary(undefined)).toBeUndefined();
  });
});

const DOCS_SITE = fileURLToPath(new URL("../../../packages/docs-site/", import.meta.url));
const hasDocsSiteDependencies = existsSync(join(DOCS_SITE, "node_modules/vue"));

// docs-site の依存を入れない Windows の CI だけ外す（vitest.unit.config.ts と同じ条件）。
describe.skipIf(process.platform === "win32" && !hasDocsSiteDependencies)(
  "GradeSummary.vue",
  () => {
    // SFC を実際に変換し、useData だけを差し替えてサーバー側で描く。
    async function render(summary: GradeSummary | undefined): Promise<string> {
      const docsSiteRequire = createRequire(join(DOCS_SITE, "package.json"));
      const { parse, compileScript } = docsSiteRequire("vue/compiler-sfc") as {
        parse: (source: string) => { descriptor: unknown };
        compileScript: (descriptor: unknown, options: object) => { content: string };
      };
      const theme = join(DOCS_SITE, ".vitepress/theme");
      const { descriptor } = parse(readFileSync(join(theme, "GradeSummary.vue"), "utf8"));
      const compiled = compileScript(descriptor, { id: "grade", inlineTemplate: true });
      const toModule = (source: string): string =>
        ts.transpileModule(source, {
          compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
        }).outputText;
      const vueUrl = pathToFileURL(join(DOCS_SITE, "node_modules/vue/index.mjs")).href;
      const page = {
        relativePath: "ja/a.md",
        gradeSummary: summary ? encodeGradeSummary(summary) : undefined,
      };
      write("view.mjs", toModule(readFileSync(join(theme, "grade-summary-view.ts"), "utf8")));
      write(
        "vitepress.mjs",
        `export const useData = () => ({ page: { value: ${JSON.stringify(page)} } });\n`,
      );
      write(
        "component.mjs",
        toModule(compiled.content)
          .replace(/from (["'])vue\1/g, () => `from ${JSON.stringify(vueUrl)}`)
          .replace(/from (["'])vitepress\1/g, 'from "./vitepress.mjs"')
          .replace(/from (["'])\.\/grade-summary-view\1/g, 'from "./view.mjs"'),
      );
      const load = (file: string): Promise<Record<string, unknown>> =>
        import(/* @vite-ignore */ file) as Promise<Record<string, unknown>>;
      const component = (await load(pathToFileURL(join(parent, "component.mjs")).href)).default;
      const { createSSRApp } = docsSiteRequire("vue") as {
        createSSRApp: (root: unknown) => unknown;
      };
      const { renderToString } = docsSiteRequire("vue/server-renderer") as {
        renderToString: (app: unknown) => Promise<string>;
      };
      return renderToString(createSSRApp(component));
    }

    it("renders findings as plain text inside a collapsible block without headings", async () => {
      const html = await render(SUMMARY);
      expect(html).toMatch(/<details[^>]*class="grade-summary"/);
      expect(html).not.toMatch(/<details[^>]*\sopen/);
      const summary = html.match(/<summary[\s\S]*<\/summary>/)?.[0] ?? "";
      for (const text of ["needs-work", "70", SUMMARY.gradedAt, SUMMARY.gradedBy]) {
        expect(summary).toContain(text);
      }
      expect(html).toContain("行 12");
      expect(html).toContain("<code>vp-a</code>");
      expect(html).toContain("該当箇所: {{ 1 + 1 }}");
      expect(html).toContain("`code` {{ 2 + 2 }} &lt;script&gt;alert(1)&lt;/script&gt;");
      expect(html).not.toContain("<script>");
      expect(html).not.toContain("<b>");
      expect(html).not.toMatch(/<h[1-6]/);
      expect(html).not.toContain("採点後に変更あり");
    });

    it("shows only the summary when there is no finding", async () => {
      const html = await render({ ...SUMMARY, findingCount: 0, findings: [] });
      expect(html).toMatch(/<aside[^>]*class="grade-summary"/);
      expect(html).not.toContain("<details");
      expect(html).not.toContain("<summary");
    });

    it("shows the changed mark in the language of the page", async () => {
      expect(await render({ ...SUMMARY, changedAfterGrading: true })).toContain("採点後に変更あり");
    });

    it("uses English labels on an English page", async () => {
      const html = await render({ ...SUMMARY, locale: "en", changedAfterGrading: true });
      expect(html).toContain("Changed after grading");
      expect(html).toContain("Line 12");
      expect(html).not.toContain("採点後に変更あり");
    });

    it("renders nothing without a summary", async () => {
      expect(await render(undefined)).not.toContain("grade-summary");
    });
  },
);
