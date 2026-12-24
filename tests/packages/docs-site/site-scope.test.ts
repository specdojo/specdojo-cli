import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  DEFAULT_GITHUB_SOURCE,
  resolveExecRecordWikilink,
  resolveGitHubSource,
} from "../../../packages/docs-site/.vitepress/exec-record-links.js";
import {
  KATA_STAGING_DIR_NAME,
  stageBundledKata,
} from "../../../packages/docs-site/.vitepress/kata-staging.js";
import { loadProjectRepoNames } from "../../../packages/docs-site/.vitepress/product-repos.js";
import {
  DEFAULT_PRODUCT_SITE_URL,
  DEFAULT_SPECDOJO_SOURCE_URL,
  collectProductScopeDocLinks,
  createProductScopeLinkResolver,
  readDocFileId,
  isProjectsScopeStagedFile,
  productSitePageUrl,
  resolveSiteScope,
  rewriteProductScopeMarkdownHref,
  selectProjectsScopeDocIndex,
} from "../../../packages/docs-site/.vitepress/site-scope.js";

function writeFile(root: string, relativePath: string, content: string): void {
  const absolutePath = join(root, relativePath);
  mkdirSync(dirname(absolutePath), { recursive: true });
  writeFileSync(absolutePath, content, "utf8");
}

const markdown = (id: string): string => `---\nspecdojo:\n  id: ${id}\n---\n\n# ${id}\n`;

describe("resolveSiteScope", () => {
  it("keeps the whole site (docs.specdojo.org) when nothing is set", () => {
    expect(resolveSiteScope({})).toEqual({
      scope: "all",
      productSiteUrl: DEFAULT_PRODUCT_SITE_URL,
      productLinks: {},
      specdojoSourceUrl: DEFAULT_SPECDOJO_SOURCE_URL,
    });
  });

  it("reads the projects scope, the product site and the repository links", () => {
    expect(
      resolveSiteScope({
        SPECDOJO_DOCS_SCOPE: "projects",
        SPECDOJO_DOCS_PRODUCT_SITE_URL: "https://example.com/docs",
        SPECDOJO_DOCS_PRODUCT_LINKS: JSON.stringify({
          cli: "site",
          vscode: "https://github.com/example/vscode/blob/develop/",
        }),
        SPECDOJO_DOCS_SPECDOJO_SOURCE_URL: "https://github.com/example/cli/blob/develop/",
      }),
    ).toEqual({
      scope: "projects",
      productSiteUrl: "https://example.com/docs/",
      productLinks: {
        cli: { kind: "site" },
        vscode: { kind: "source", url: "https://github.com/example/vscode/blob/develop" },
      },
      specdojoSourceUrl: "https://github.com/example/cli/blob/develop",
    });
  });

  it("rejects an unknown scope and malformed links", () => {
    expect(() => resolveSiteScope({ SPECDOJO_DOCS_SCOPE: "product" })).toThrow(
      /SPECDOJO_DOCS_SCOPE must be "all" or "projects": product/,
    );
    expect(() => resolveSiteScope({ SPECDOJO_DOCS_PRODUCT_LINKS: "[]" })).toThrow(
      /must be a JSON object/,
    );
    expect(() =>
      resolveSiteScope({ SPECDOJO_DOCS_PRODUCT_LINKS: JSON.stringify({ cli: "docs" }) }),
    ).toThrow(/must start with http/);
  });
});

describe("projects scope paths", () => {
  it("stages only project documents and the site entry pages", () => {
    expect(isProjectsScopeStagedFile("docs/ja/projects/prj-0001/prj-overview.md")).toBe(true);
    expect(isProjectsScopeStagedFile("docs/index.md")).toBe(true);
    expect(isProjectsScopeStagedFile("docs/ja/index.md")).toBe(true);
    expect(isProjectsScopeStagedFile("docs/ja/specdojo/guides/a-guide.md")).toBe(false);
    expect(isProjectsScopeStagedFile("docs/ja/product/010-x/a.md")).toBe(false);
  });

  it("keeps only project entries of the doc index", () => {
    expect(
      selectProjectsScopeDocIndex({
        "prj-0001:a": "docs/ja/projects/prj-0001/a.md",
        "prj-0001:b": "docs/ja/projects/prj-0001/b.yaml:12",
        "specdojo:r": "cli:docs/ja/specdojo/rulebooks/r.md",
        "specdojo:g": "docs/ja/specdojo/guides/g.md",
        p: "docs/ja/product/p.md",
      }),
    ).toEqual({
      "prj-0001:a": "docs/ja/projects/prj-0001/a.md",
      "prj-0001:b": "docs/ja/projects/prj-0001/b.yaml:12",
    });
  });

  it("builds product site page URLs, using the generated page for YAML", () => {
    expect(productSitePageUrl("https://docs.example/", "ja/specdojo/guides/a.md")).toBe(
      "https://docs.example/ja/specdojo/guides/a.html",
    );
    expect(productSitePageUrl("https://docs.example", "docs/ja/specdojo/defaults/v.yaml")).toBe(
      "https://docs.example/ja/specdojo/defaults/generated/v.html",
    );
  });
});

describe("collectProductScopeDocLinks", () => {
  let root: string | undefined;

  afterEach(() => {
    if (root) rmSync(root, { recursive: true, force: true });
    root = undefined;
  });

  it("links SpecDojo documents to the product site and products by the declared target", () => {
    root = mkdtempSync(join(tmpdir(), "specdojo-site-scope-"));
    const packageRoot = join(root, "package");
    writeFile(packageRoot, "docs/ja/specdojo/guides/a-guide.md", markdown("specdojo:a-guide"));
    writeFile(packageRoot, "docs/ja/specdojo/defaults/v.yaml", "id: specdojo:v\ntype: x\n");
    const cli = join(root, "cli");
    writeFile(cli, "docs/ja/product/010-x/cdfd-overview.md", markdown("cdfd-overview"));
    const vscode = join(root, "vscode");
    writeFile(vscode, "docs/ja/product/vs-a.md", markdown("vs-a"));
    const hidden = join(root, "assets");
    writeFile(hidden, "docs/ja/product/secret.md", markdown("secret"));

    const links = collectProductScopeDocLinks(
      {
        config: resolveSiteScope({
          SPECDOJO_DOCS_SCOPE: "projects",
          SPECDOJO_DOCS_PRODUCT_LINKS: JSON.stringify({
            cli: "site",
            vscode: "https://github.com/example/vscode/blob/develop",
          }),
        }),
        packageRoot,
        productRepos: [
          { name: "cli", root: cli },
          { name: "vscode", root: vscode },
          { name: "assets", root: hidden },
        ],
      },
      () => undefined,
    );

    expect(links["specdojo:a-guide"]?.href).toBe(
      "https://docs.specdojo.org/ja/specdojo/guides/a-guide.html",
    );
    expect(links["specdojo:v"]?.href).toBe(
      "https://docs.specdojo.org/ja/specdojo/defaults/generated/v.html",
    );
    expect(links["cdfd-overview"]?.href).toBe(
      "https://docs.specdojo.org/ja/product/010-x/cdfd-overview.html",
    );
    expect(links["cli:cdfd-overview"]?.href).toBe(links["cdfd-overview"]?.href);
    expect(links["vs-a"]?.href).toBe(
      "https://github.com/example/vscode/blob/develop/docs/ja/product/vs-a.md",
    );
    // 宣言していないリポジトリ（private のものなど）の文書へはリンクしない。
    expect(links.secret).toBeUndefined();
    expect(links["assets:secret"]).toBeUndefined();
  });

  it("drops an unqualified id found in two repositories", () => {
    root = mkdtempSync(join(tmpdir(), "specdojo-site-scope-"));
    const first = join(root, "a");
    const second = join(root, "b");
    writeFile(first, "docs/ja/product/x.md", markdown("same"));
    writeFile(second, "docs/ja/product/y.md", markdown("same"));
    const links = collectProductScopeDocLinks(
      {
        config: resolveSiteScope({
          SPECDOJO_DOCS_PRODUCT_LINKS: JSON.stringify({ a: "site", b: "site" }),
        }),
        packageRoot: undefined,
        productRepos: [
          { name: "a", root: first },
          { name: "b", root: second },
        ],
      },
      () => undefined,
    );
    expect(links.same).toBeUndefined();
    expect(links["a:same"]?.href).toMatch(/\/ja\/product\/x\.html$/);
    expect(links["b:same"]?.href).toMatch(/\/ja\/product\/y\.html$/);
  });
});

describe("createProductScopeLinkResolver", () => {
  let root: string | undefined;

  afterEach(() => {
    if (root) rmSync(root, { recursive: true, force: true });
    root = undefined;
  });

  const prj0001Page = "ja/projects/prj-0001/controls/project-register/pjr-a.md";
  const prj0002Page = "ja/projects/prj-0002/controls/project-register/pjr-b.md";

  function setUp(): {
    warnings: string[];
    resolver: ReturnType<typeof createProductScopeLinkResolver>;
  } {
    root = mkdtempSync(join(tmpdir(), "specdojo-site-scope-resolver-"));
    const packageRoot = join(root, "package");
    writeFile(
      packageRoot,
      "docs/ja/specdojo/rulebooks/r-rulebook.md",
      markdown("specdojo:r-rulebook"),
    );
    // id を持たない Markdown（exec のテンプレートなど）は製品の文書のサイトにページがある。
    writeFile(packageRoot, "docs/ja/specdojo/exec-templates/xp-common.md", "## 共通\n");
    // id を持たない YAML は表示のページが作られないため、正本へ向ける。
    writeFile(packageRoot, "docs/ja/specdojo/defaults/no-id.yaml", "items: []\n");
    // OpenAPI 形式の YAML は x-spec-meta の id を読む。
    writeFile(
      packageRoot,
      "docs/ja/specdojo/samples/ifx-file-sample.yaml",
      "# comment\nopenapi: 3.1.0\nx-spec-meta:\n  id: specdojo:ifx-file-sample\n  type: api\ninfo:\n  title: x\n",
    );
    const cli = join(root, "cli");
    writeFile(cli, "docs/ja/product/010-x/cdfd-overview.md", markdown("cdfd-overview"));
    writeFile(cli, "docs/ja/product/090-tsd/tsd-index.md", markdown("tsd-index"));
    writeFile(cli, "docs/ja/product/090-tsd/tsd-common.md", markdown("tsd-common"));
    const lp = join(root, "specdojo-lp");
    writeFile(lp, "docs/ja/product/090-tsd/tsd-index.md", markdown("tsd-index"));
    writeFile(lp, "docs/ja/product/090-tsd/tsd-common.md", markdown("tsd-common"));
    const warnings: string[] = [];
    const resolver = createProductScopeLinkResolver(
      {
        config: resolveSiteScope({
          SPECDOJO_DOCS_SCOPE: "projects",
          SPECDOJO_DOCS_PRODUCT_LINKS: JSON.stringify({
            cli: "site",
            "specdojo-lp": "https://github.com/example/lp/blob/HEAD",
          }),
        }),
        packageRoot,
        productRepos: [
          { name: "cli", root: cli },
          { name: "specdojo-lp", root: lp },
        ],
        projectRepoNames: {
          "prj-0001": ["cli", "vscode"],
          "prj-0002": ["specdojo-lp", "specdojo-assets"],
          "prj-0003": ["cli", "specdojo-lp"],
        },
      },
      (message) => warnings.push(message),
    );
    return { warnings, resolver };
  }

  it("does not resolve an id named like a built-in object member", () => {
    const { resolver } = setUp();

    expect(resolver.resolve("constructor", prj0001Page)).toBeUndefined();
  });

  it("points an old project-qualified id at the product document with the same id", () => {
    const { resolver, warnings } = setUp();
    expect(resolver.resolve("prj-0001:cdfd-overview", prj0001Page)?.href).toBe(
      "https://docs.specdojo.org/ja/product/010-x/cdfd-overview.html",
    );
    // 同じ id が複数のリポジトリにあっても、project の repos で選べる。
    expect(resolver.resolve("prj-0001:tsd-index", prj0001Page)?.href).toBe(
      "https://docs.specdojo.org/ja/product/090-tsd/tsd-index.html",
    );
    // project 以外の修飾（specdojo:・宣言の無い名前）は読み替えない。
    expect(resolver.resolve("specdojo:cdfd-overview", prj0001Page)).toBeUndefined();
    expect(resolver.resolve("other:cdfd-overview", prj0001Page)).toBeUndefined();
    // どこにも無い id は解決しない（呼び出し側が今までどおり警告する）。
    expect(resolver.resolve("prj-0001:missing", prj0001Page)).toBeUndefined();
    expect(warnings).toEqual([]);
  });

  it("links SpecDojo documents without a page on the product site to the source", () => {
    const { resolver } = setUp();
    expect(resolver.links["specdojo:r-rulebook"]?.href).toBe(
      "https://docs.specdojo.org/ja/specdojo/rulebooks/r-rulebook.html",
    );
    expect(resolver.resolve("specdojo:xp-common", prj0001Page)?.href).toBe(
      "https://docs.specdojo.org/ja/specdojo/exec-templates/xp-common.html",
    );
    expect(resolver.resolve("specdojo:no-id", prj0001Page)?.href).toBe(
      `${DEFAULT_SPECDOJO_SOURCE_URL}/docs/ja/specdojo/defaults/no-id.yaml`,
    );
    expect(resolver.resolve("specdojo:ifx-file-sample", prj0001Page)?.href).toBe(
      "https://docs.specdojo.org/ja/specdojo/samples/generated/ifx-file-sample.html",
    );
    expect(resolver.resolve("specdojo:not-in-package", prj0001Page)).toBeUndefined();
  });

  it("prefers the repositories of the linking document's project for a duplicated id", () => {
    const { resolver, warnings } = setUp();
    expect(resolver.links["tsd-index"]).toBeUndefined();
    expect(resolver.resolve("tsd-index", prj0001Page)?.href).toBe(
      "https://docs.specdojo.org/ja/product/090-tsd/tsd-index.html",
    );
    expect(resolver.resolve("tsd-index", prj0002Page)?.href).toBe(
      "https://github.com/example/lp/blob/HEAD/docs/ja/product/090-tsd/tsd-index.md",
    );
    // リポジトリ名の付いた id は今までどおりそのリポジトリを指す。
    expect(resolver.resolve("specdojo-lp:tsd-index", prj0001Page)?.href).toBe(
      "https://github.com/example/lp/blob/HEAD/docs/ja/product/090-tsd/tsd-index.md",
    );
    expect(warnings).toEqual([]);

    // project の repos でも決まらないときは決め打ちせず、文書と id の組ごとに 1 回警告する。
    const prj0003Page = "ja/projects/prj-0003/a.md";
    expect(resolver.resolve("tsd-common", prj0003Page)).toBeUndefined();
    expect(resolver.resolve("tsd-common", prj0003Page)).toBeUndefined();
    expect(resolver.resolve("tsd-common", undefined)).toBeUndefined();
    expect(warnings).toEqual([
      'ambiguous wikilink "[[tsd-common]]" in ja/projects/prj-0003/a.md: found in repositories cli, specdojo-lp; write "[[<repo>:tsd-common]]" to choose one',
      'ambiguous wikilink "[[tsd-common]]" in (unknown): found in repositories cli, specdojo-lp; write "[[<repo>:tsd-common]]" to choose one',
    ]);
    // frontmatter の値など、警告しない引き方もできる。
    expect(
      resolver.resolve("tsd-common", "ja/projects/prj-0003/b.md", { warn: false }),
    ).toBeUndefined();
    expect(warnings).toHaveLength(2);
  });
});

describe("readDocFileId", () => {
  let root: string | undefined;

  afterEach(() => {
    if (root) rmSync(root, { recursive: true, force: true });
    root = undefined;
  });

  it("reads the top-level id first, then the id in x-spec-meta", () => {
    root = mkdtempSync(join(tmpdir(), "specdojo-site-scope-id-"));
    writeFile(root, "a.yaml", "id: specdojo:a\nx-spec-meta:\n  id: specdojo:other\n");
    writeFile(
      root,
      "b.yaml",
      "openapi: 3.1.0\nx-spec-meta:\n\n  id: 'specdojo:b'\ninfo:\n  id: no\n",
    );
    writeFile(root, "c.yaml", "info:\n  id: specdojo:c\n");
    expect(readDocFileId(join(root, "a.yaml"))).toBe("specdojo:a");
    expect(readDocFileId(join(root, "b.yaml"))).toBe("specdojo:b");
    expect(readDocFileId(join(root, "c.yaml"))).toBeUndefined();
  });
});

describe("loadProjectRepoNames", () => {
  let root: string | undefined;

  afterEach(() => {
    if (root) rmSync(root, { recursive: true, force: true });
    root = undefined;
  });

  it("returns the repository names each project declares, with local additions", () => {
    root = mkdtempSync(join(tmpdir(), "specdojo-site-scope-repos-"));
    writeFile(
      root,
      ".specdojo/specdojo.config.json",
      JSON.stringify({
        projects: {
          "prj-0002": { repos: [{ name: "specdojo-lp", path: "../lp" }] },
          "prj-0001": {
            repos: [
              { name: "cli", path: "../cli" },
              { name: "Bad Name", path: "../bad" },
            ],
          },
        },
      }),
    );
    writeFile(
      root,
      ".specdojo/specdojo.local.config.json",
      JSON.stringify({ projects: { "prj-0001": { repos: [{ name: "vscode", path: "../vs" }] } } }),
    );
    expect(loadProjectRepoNames(root, {}, () => undefined)).toEqual({
      "prj-0001": ["cli", "vscode"],
      "prj-0002": ["specdojo-lp"],
    });
  });
});

describe("rewriteProductScopeMarkdownHref", () => {
  const projects = resolveSiteScope({ SPECDOJO_DOCS_SCOPE: "projects" });
  const page = "ja/projects/prj-0001/controls/project-register/pjr-a.md";

  it("points links to SpecDojo and product documents at the product site", () => {
    expect(
      rewriteProductScopeMarkdownHref("../../../../product/010-x/a.md#top", page, projects),
    ).toBe("https://docs.specdojo.org/ja/product/010-x/a.html#top");
    expect(rewriteProductScopeMarkdownHref("/ja/specdojo/guides/g.md", page, projects)).toBe(
      "https://docs.specdojo.org/ja/specdojo/guides/g.html",
    );
  });

  it("keeps project links, external URLs and the whole site unchanged", () => {
    expect(rewriteProductScopeMarkdownHref("./pjr-b.md", page, projects)).toBe("./pjr-b.md");
    expect(rewriteProductScopeMarkdownHref("https://example.com/a", page, projects)).toBe(
      "https://example.com/a",
    );
    expect(
      rewriteProductScopeMarkdownHref("/ja/specdojo/guides/g.md", page, resolveSiteScope({})),
    ).toBe("/ja/specdojo/guides/g.md");
  });
});

describe("resolveGitHubSource", () => {
  it("keeps the docs.specdojo.org source when nothing is set", () => {
    expect(resolveGitHubSource({})).toEqual(DEFAULT_GITHUB_SOURCE);
  });

  it("points each project's records at its branch", () => {
    const source = resolveGitHubSource({
      SPECDOJO_DOCS_SOURCE_REPOSITORY_URL: "https://github.com/example/project",
      SPECDOJO_DOCS_SOURCE_BRANCH: "project/prj-0001/develop",
      SPECDOJO_DOCS_SOURCE_PROJECT_BRANCHES: JSON.stringify({
        "prj-0002": "project/prj-0002/develop",
      }),
    });
    const plan = (project: string): string =>
      `docs/ja/projects/${project}/execution/runs/register/ITEM/run/plan.md`;
    expect(
      resolveExecRecordWikilink("prj-0002:p", { "prj-0002:p": plan("prj-0002") }, source)?.href,
    ).toBe(`https://github.com/example/project/blob/project/prj-0002/develop/${plan("prj-0002")}`);
    expect(
      resolveExecRecordWikilink("prj-0001:p", { "prj-0001:p": plan("prj-0001") }, source)?.href,
    ).toBe(`https://github.com/example/project/blob/project/prj-0001/develop/${plan("prj-0001")}`);
  });

  it("rejects malformed project branches", () => {
    expect(() => resolveGitHubSource({ SPECDOJO_DOCS_SOURCE_PROJECT_BRANCHES: "[1]" })).toThrow(
      /SPECDOJO_DOCS_SOURCE_PROJECT_BRANCHES/,
    );
  });
});

describe("stageBundledKata with the projects scope", () => {
  const originalPackageRoot = process.env.SPECDOJO_PACKAGE_ROOT;
  let root: string | undefined;

  afterEach(() => {
    if (originalPackageRoot === undefined) delete process.env.SPECDOJO_PACKAGE_ROOT;
    else process.env.SPECDOJO_PACKAGE_ROOT = originalPackageRoot;
    if (root) rmSync(root, { recursive: true, force: true });
    root = undefined;
  });

  function setUp(): { workspace: string; product: string } {
    root = mkdtempSync(join(tmpdir(), "specdojo-site-scope-staging-"));
    const workspace = join(root, "workspace");
    const packageRoot = join(root, "package");
    const product = join(root, "product");
    writeFile(packageRoot, "docs/ja/specdojo/rulebooks/core-rulebook.md", "# core\n");
    writeFile(workspace, "docs/ja/projects/prj-0001/prj-overview.md", "# overview\n");
    writeFile(workspace, "docs/ja/product/local.md", "# local product\n");
    writeFile(product, "docs/ja/product/a.md", "# a\n");
    mkdirSync(join(workspace, ".specdojo"), { recursive: true });
    process.env.SPECDOJO_PACKAGE_ROOT = packageRoot;
    return { workspace, product };
  }

  it("stages only the project documents and still resolves the package root", () => {
    const { workspace, product } = setUp();
    const staging = join(workspace, KATA_STAGING_DIR_NAME);

    const result = stageBundledKata(workspace, {
      productRepos: [{ name: "shop", root: product }],
      scope: "projects",
    });

    expect(result.staged).toBe(0);
    expect(result.productRepos).toEqual([]);
    expect(result.packageRoot).toBe(join(root!, "package"));
    expect(existsSync(join(staging, "docs/ja/projects/prj-0001/prj-overview.md"))).toBe(true);
    expect(existsSync(join(staging, "docs/ja/specdojo/rulebooks/core-rulebook.md"))).toBe(false);
    expect(existsSync(join(staging, "docs/ja/product/local.md"))).toBe(false);
    expect(existsSync(join(staging, "docs/ja/product/shop/a.md"))).toBe(false);

    // dev の同期でも範囲の外のファイルは写さない。
    writeFile(workspace, "docs/ja/product/new.md", "# new\n");
    result.syncFile(join(workspace, "docs/ja/product/new.md"));
    expect(existsSync(join(staging, "docs/ja/product/new.md"))).toBe(false);
  });

  it("keeps staging everything by default (docs.specdojo.org) and prunes on scope change", () => {
    const { workspace, product } = setUp();
    const staging = join(workspace, KATA_STAGING_DIR_NAME);

    const all = stageBundledKata(workspace, { productRepos: [{ name: "shop", root: product }] });
    expect(all.staged).toBe(1);
    expect(existsSync(join(staging, "docs/ja/specdojo/rulebooks/core-rulebook.md"))).toBe(true);
    expect(existsSync(join(staging, "docs/ja/product/local.md"))).toBe(true);
    expect(existsSync(join(staging, "docs/ja/product/shop/a.md"))).toBe(true);

    stageBundledKata(workspace, {
      productRepos: [{ name: "shop", root: product }],
      scope: "projects",
    });
    expect(existsSync(join(staging, "docs/ja/specdojo/rulebooks/core-rulebook.md"))).toBe(false);
    expect(existsSync(join(staging, "docs/ja/product/shop/a.md"))).toBe(false);
    expect(existsSync(join(staging, "docs/ja/projects/prj-0001/prj-overview.md"))).toBe(true);
  });
});
