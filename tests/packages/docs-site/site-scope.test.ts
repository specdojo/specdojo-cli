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
import {
  DEFAULT_PRODUCT_SITE_URL,
  collectProductScopeDocLinks,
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
      }),
    ).toEqual({
      scope: "projects",
      productSiteUrl: "https://example.com/docs/",
      productLinks: {
        cli: { kind: "site" },
        vscode: { kind: "source", url: "https://github.com/example/vscode/blob/develop" },
      },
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
