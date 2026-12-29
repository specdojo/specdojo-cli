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
  siteGradeContentMatches,
  type GradeSummaryReader,
} from "../../../packages/docs-site/.vitepress/grade-records.js";
import type { StagedProductRepo } from "../../../packages/docs-site/.vitepress/product-repos.js";
import {
  decodeGradeSummary,
  encodeGradeSummary,
  type GradeSummary,
} from "../../../packages/docs-site/.vitepress/theme/grade-summary-view.js";
import {
  gradeContentHash,
  gradeContentMatches,
  gradeRecheckCommand,
} from "../../../src/shared/grade-result.js";
import { dump, load } from "../../../src/shared/yaml.js";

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

  it("shows the viewpoints to recheck with the command of the CLI", () => {
    const finding = { severity: "major", reason: "no-quote", message: "A" };
    const recheck = [{ viewpoint: "vp-a", level: 2, findings: [finding] }];
    write(`mono/${DOC_PATH}`, DOC_CONTENT);
    write(`mono/${RESULTS}/cdfd-a.yaml`, gradeYaml({ recheck }));
    expect(reader("mono").read("cdfd-a", JA_PAGE)?.recheck).toEqual({
      viewpoints: ["vp-a"],
      command: gradeRecheckCommand({ target: "deliverable", path: DOC_PATH }),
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

  describe("projects outside docs/ja/projects", () => {
    const EN_BASE = "docs/en/projects/prj-0002";
    const EN_PATH = `${EN_BASE}/prj-overview.md`;
    const EN_ID = "prj-0002:prj-overview";
    const EN_PAGE = { filePath: EN_PATH, locale: "en" } as const;

    function writeWorkspace(config: string, executionPath = "execution"): void {
      write("mono/.specdojo/specdojo.config.json", config);
      write(`mono/${DOC_PATH}`, DOC_CONTENT);
      write(`mono/${RESULTS}/cdfd-a.yaml`, gradeYaml());
      write(`mono/${EN_PATH}`, DOC_CONTENT);
      write(
        `mono/${EN_BASE}/${executionPath}/grade/results/prj-0002.prj-overview.yaml`,
        gradeYaml({ document: EN_ID, path: EN_PATH, score: 82 }),
      );
    }

    it("finds the results of projects in docs/ja and docs/en of one config", () => {
      const projects = {
        "prj-0001": { base_path: "docs/ja/projects/prj-0001" },
        "prj-0002": { base_path: EN_BASE },
      };
      writeWorkspace(JSON.stringify({ version: 1, projects }));
      const grades = reader("mono");
      expect(grades.read(EN_ID, EN_PAGE)).toMatchObject({ locale: "en", score: 82 });
      expect(grades.read("cdfd-a", JA_PAGE)?.score).toBe(97);
      expect(warnings).toEqual([]);
    });

    it("reads execution_path relative to base_path", () => {
      const project = { base_path: EN_BASE, execution_path: "run-records" };
      writeWorkspace(JSON.stringify({ projects: { "prj-0002": project } }), "run-records");
      expect(reader("mono").read(EN_ID, EN_PAGE)?.score).toBe(82);
    });

    it.each(["{", "{}"])("looks only in docs/ja/projects when the config is %s", (config) => {
      writeWorkspace(config);
      const grades = reader("mono");
      expect(grades.read("cdfd-a", JA_PAGE)?.score).toBe(97);
      expect(grades.read(EN_ID, EN_PAGE)).toBeUndefined();
    });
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
        {
          severity: "minor",
          message: "m1",
          message_ja: "軽1",
          line: 1,
          rule: "vp-a",
          anchor: "# A",
        },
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
      line: 6,
      section: "A",
      message: "軽1",
    });
    expect(ja?.findings[1]).toEqual({ severity: "major", message: "j1" });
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

  it.each([
    "---\nspecdojo: {status: draft}\n---\nbody\n",
    "status: 'draft' # comment\nitems: [{status: draft}]\n",
    'x-spec-meta: {status: "draft"}\nstatus: business\n',
    "status: &state draft\nother: *state\n",
    "status: draft\nstatus: draft\n",
  ])("uses the CLI status comparison in the standalone site", (before) => {
    for (const after of [
      before.replace("draft", "ready"),
      before.replace(/draft/g, "ready"),
      before + "changed\n",
    ]) {
      expect(siteGradeContentMatches(after, gradeContentHash(before), load)).toBe(
        gradeContentMatches(after, gradeContentHash(before)),
      );
    }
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

  it("preserves the displayed grade when only the metadata status changes", () => {
    const before = DOC_CONTENT.replace("specdojo:\n", "specdojo:\n  status: draft\n");
    write(`mono/${DOC_PATH}`, before);
    write(`mono/${RESULTS}/cdfd-a.yaml`, gradeYaml({ content_hash: gradeContentHash(before) }));
    const summary = reader("mono").read("cdfd-a", JA_PAGE);
    write(`mono/${DOC_PATH}`, before.replace("status: draft", "status: ready"));
    expect(reader("mono").read("cdfd-a", JA_PAGE)).toEqual(summary);
    write(`mono/${DOC_PATH}`, before.replace("status: draft", "status: ready") + "changed\n");
    expect(reader("mono").read("cdfd-a", JA_PAGE)?.changedAfterGrading).toBe(true);
  });
});

// opd-incident-management-sample の抜粋。採点した版と同じ行の位置（本文の 1 始まり）に置く。
const INCIDENT_FRONTMATTER = [
  "---",
  "specdojo:",
  "  id: cdfd-a",
  "  type: operations",
  "  status: draft",
  "  rulebook: specdojo:opd-rulebook",
  "  based_on: []",
  "  supersedes: []",
  "---",
  "",
].join("\n");
const PRIORITY_HEADER =
  "| 守る業務               | 障害の例                                             | 優先度 |";
const CUTOVER_RULE = "| ------ | ------------------------------------ | -------- | ---------- |";
const CUTOVER_ROW = "| P1     | 販売の記録を紙の販売控えへ切り替える | `PO`     | 期限の経過 |";

function incidentLines(): string[] {
  const placed: Record<number, string> = {
    1: "# 駄菓子屋きぬや 販売管理システム 運用方針・設計（障害対応）",
    17: "### 2.1. 優先度の判定",
    19: "次の表は、優先度を決める対応を示す（具体化）。",
    21: PRIORITY_HEADER,
    22: "| ---------------------- | ---------------------------------------------------- | ------ |",
    23: "| 店頭販売の記録         | 会計の画面が開かない、販売を保存できない             | P1     |",
    34: "### 2.2. 停止・切替の判断",
    36: "次の表は、止める・切り替える対象と判断者へ具体化する。",
    38: "| 優先度 | 止める・切り替える対象               | 判断者   | 判断の時機 |",
    39: CUTOVER_RULE,
    40: CUTOVER_ROW,
    42: "以上。",
    44: "以上。",
  };
  return Array.from({ length: 44 }, (_, index) => placed[index + 1] ?? "");
}

describe("finding location in the current document", () => {
  const content = (lines: string[]): string => `${INCIDENT_FRONTMATTER}\n${lines.join("\n")}\n`;

  // incidentLines() を採点した版、current を今の版として、指摘 1 件の表示を返す。
  function locate(
    recorded: { line: number; anchor: string; quote?: string },
    current: string[] = incidentLines(),
  ) {
    write(`mono/${DOC_PATH}`, content(current));
    write(
      `mono/${RESULTS}/cdfd-a.yaml`,
      gradeYaml({ content_hash: gradeContentHash(content(incidentLines())) }, [
        { severity: "minor", message: "m", ...recorded },
      ]),
    );
    const { severity, message, ...location } = reader("mono").read("cdfd-a", JA_PAGE)!.findings[0];
    expect([severity, message]).toEqual(["minor", "m"]);
    return location;
  }

  it("shows the section instead of the table rule recorded for the example (line 39)", () => {
    expect(locate({ line: 39, anchor: CUTOVER_RULE })).toEqual({
      line: 44,
      section: "2.2. 停止・切替の判断",
    });
  });

  it("shows the header row recorded for the example (line 21) with its section and file line", () => {
    expect(locate({ line: 21, anchor: PRIORITY_HEADER })).toEqual({
      line: 31,
      section: "2.1. 優先度の判定",
      anchor: PRIORITY_HEADER,
    });
  });

  it("follows a line that moved, ignoring the table padding", () => {
    const current = ["# 題", "", "足した文。", ...incidentLines().slice(1)].map((line) =>
      line.replace(/ +\|/g, " |"),
    );
    expect(locate({ line: 40, anchor: CUTOVER_ROW }, current)).toEqual({
      line: 52,
      section: "2.2. 停止・切替の判断",
      anchor: "| P1 | 販売の記録を紙の販売控えへ切り替える | `PO` | 期限の経過 |",
    });
  });

  it("marks a line that is gone and shows no line number", () => {
    const current = incidentLines().filter((line) => line !== CUTOVER_ROW);
    expect(locate({ line: 40, anchor: CUTOVER_ROW }, current)).toEqual({
      isGone: true,
      anchor: CUTOVER_ROW,
    });
    // 罫線の記録は、位置がずれると手がかりが無い。罫線そのものは見せない。
    expect(locate({ line: 39, anchor: CUTOVER_RULE }, current.slice(3))).toEqual({ isGone: true });
  });

  it("takes the nearest of the same lines", () => {
    expect(locate({ line: 42, anchor: "以上。" }).line).toBe(52);
    expect(locate({ line: 44, anchor: "以上。" }).line).toBe(54);
  });

  it("uses the quote when the rest of the line was edited", () => {
    const current = incidentLines().map((line) => line.replace("期限の経過", "期限の前"));
    expect(
      locate({ line: 40, anchor: CUTOVER_ROW, quote: "紙の販売控えへ切り替える" }, current).line,
    ).toBe(50);
  });

  it("counts lines of a YAML document from the top of the file", () => {
    const yaml = "# comment\nid: cdfd-a\nname: 甲\n";
    write("mono/docs/ja/product/data/cdfd-a.yaml", yaml);
    write("mono/docs/ja/product/data/generated/cdfd-a.md", "# generated\n");
    write(
      `mono/${RESULTS}/cdfd-a.yaml`,
      gradeYaml({ path: "docs/ja/product/data/cdfd-a.yaml" }, [
        { severity: "minor", message: "m", line: 3, anchor: "name: 甲" },
      ]),
    );
    const page = { ...JA_PAGE, filePath: "docs/ja/product/data/generated/cdfd-a.md" };
    expect(reader("mono").read("cdfd-a", page)?.findings).toEqual([
      { severity: "minor", message: "m", line: 3, anchor: "name: 甲" },
    ]);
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

    it("shows the section with the text, or the section alone", async () => {
      const finding = { severity: "minor", line: 44, section: "2.2. 判断", message: "m" } as const;
      const withText = { ...finding, anchor: "| P1 |" };
      const html = await render({ ...SUMMARY, findings: [withText, finding] });
      expect(html).toContain("該当箇所: 2.2. 判断 › | P1 |");
      expect(html).toMatch(/該当箇所: 2\.2\. 判断\s*<\/div>/);
    });

    it.each([
      ["ja", "採点の後に変わった箇所", "採点時の文: 元の文", "行 "],
      ["en", "This passage changed after grading", "Text when graded: 元の文", "Line "],
    ] as const)("marks a passage that is gone in %s", async (locale, gone, text, line) => {
      const html = await render({
        ...SUMMARY,
        locale,
        findings: [{ severity: "minor", isGone: true, anchor: "元の文", message: "m" }],
      });
      expect(html).toContain(gone);
      expect(html).toContain(text);
      expect(html).not.toContain(line);
      expect(html).not.toContain(locale === "ja" ? "該当箇所" : "Location");
    });

    it("renders nothing without a summary", async () => {
      expect(await render(undefined)).not.toContain("grade-summary");
    });
  },
);
