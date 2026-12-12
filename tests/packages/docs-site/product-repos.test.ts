import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  KATA_STAGING_DIR_NAME,
  stageBundledKata,
} from "../../../packages/docs-site/.vitepress/kata-staging.js";
import {
  buildProductRepoSidebarSection,
  collectProductDocIndex,
  labelOwnProductSection,
  loadProductRepos,
  parseProductReposEnv,
  readMarkdownDocId,
  resolveOwnProductLabel,
  resolveLocalConfigPath,
  stageProductRepoDocs,
} from "../../../packages/docs-site/.vitepress/product-repos.js";

function write(filePath: string, content: string): void {
  mkdirSync(dirname(filePath), { recursive: true });
  writeFileSync(filePath, content, "utf8");
}

function writeConfig(workspace: string, projects: Record<string, unknown>): void {
  write(
    join(workspace, ".specdojo/specdojo.config.json"),
    JSON.stringify({ version: 1, projects }),
  );
}

function productDoc(id: string, title: string): string {
  return `---\nspecdojo:\n  id: ${id}\n  type: spec\n  status: draft\n---\n\n# ${title}\n`;
}

describe("docs-site product repos", () => {
  const originalPackageRoot = process.env.SPECDOJO_PACKAGE_ROOT;
  let root: string;
  let workspace: string;
  let warnings: string[];
  const warn = (message: string): void => {
    warnings.push(message);
  };

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), "specdojo-product-repos-"));
    workspace = join(root, "project");
    mkdirSync(workspace, { recursive: true });
    warnings = [];
    // kata の複製を起こさないよう、workspace 自身を package ルートに見せる。
    process.env.SPECDOJO_PACKAGE_ROOT = workspace;
  });

  afterEach(() => {
    if (originalPackageRoot === undefined) delete process.env.SPECDOJO_PACKAGE_ROOT;
    else process.env.SPECDOJO_PACKAGE_ROOT = originalPackageRoot;
    rmSync(root, { recursive: true, force: true });
  });

  describe("loadProductRepos", () => {
    it("各 project の repos を読み、ローカルの設定の path 差し替えと追加を反映する", () => {
      writeConfig(workspace, {
        "prj-b": { repos: [{ name: "shop", path: "../shop" }] },
        "prj-a": { repos: [{ name: "api", path: "../api" }] },
      });
      write(
        join(workspace, ".specdojo/specdojo.local.config.json"),
        JSON.stringify({
          version: 1,
          projects: {
            "prj-b": {
              repos: [
                { name: "shop", path: "../local-shop" },
                { name: "extra", path: "../extra" },
              ],
            },
          },
        }),
      );

      const repos = loadProductRepos(workspace, {}, warn);

      expect(repos).toEqual([
        { name: "api", root: join(root, "api") },
        { name: "shop", root: join(root, "local-shop") },
        { name: "extra", root: join(root, "extra") },
      ]);
      expect(warnings).toEqual([]);
    });

    it("repos を宣言していない project だけなら空を返す", () => {
      writeConfig(workspace, { "prj-0001": { base_path: "docs/ja/projects/prj-0001" } });

      expect(loadProductRepos(workspace, {}, warn)).toEqual([]);
    });

    it("名前の規則に合わないリポジトリは警告して飛ばす", () => {
      writeConfig(workspace, { "prj-a": { repos: [{ name: "Bad_Name", path: "../bad" }] } });

      expect(loadProductRepos(workspace, {}, warn)).toEqual([]);
      expect(warnings).toEqual([expect.stringMatching(/skip repository "Bad_Name" of prj-a/)]);
    });

    it("環境変数を設定しなければ、project の repos だけを読む（既定の組み立ては変えない）", () => {
      writeConfig(workspace, { "prj-a": { repos: [{ name: "api", path: "../api" }] } });

      expect(loadProductRepos(workspace, {}, warn)).toEqual([
        { name: "api", root: join(root, "api") },
      ]);
    });

    it("SPECDOJO_DOCS_PRODUCT_REPOS のリポジトリを project の repos の後に足す", () => {
      write(join(workspace, ".specdojo/specdojo.config.json"), '{"version":1,"projects":{}}');

      const repos = loadProductRepos(
        workspace,
        {
          SPECDOJO_DOCS_PRODUCT_REPOS: JSON.stringify({
            "specdojo-lp": { path: "../specdojo-lp", label: "lp" },
            plain: join(root, "abs/plain"),
          }),
        },
        warn,
      );

      expect(repos).toEqual([
        { name: "specdojo-lp", root: join(root, "specdojo-lp"), label: "lp" },
        { name: "plain", root: join(root, "abs/plain") },
      ]);
      expect(warnings).toEqual([]);
    });

    it("project の repos と同じ名前なら project の path を使い、見出しだけ引き継ぐ", () => {
      writeConfig(workspace, { "prj-a": { repos: [{ name: "shop", path: "../shop" }] } });

      const repos = loadProductRepos(
        workspace,
        { SPECDOJO_DOCS_PRODUCT_REPOS: '{"shop":{"path":"../other","label":"Shop"}}' },
        warn,
      );

      expect(repos).toEqual([{ name: "shop", root: join(root, "shop"), label: "Shop" }]);
      expect(warnings).toEqual([expect.stringMatching(/"shop" of SPECDOJO_DOCS_PRODUCT_REPOS/)]);
    });

    it("SPECDOJO_DOCS_PRODUCT_REPOS の名前の規則に合わないリポジトリは警告して飛ばす", () => {
      writeConfig(workspace, {});

      expect(
        loadProductRepos(workspace, { SPECDOJO_DOCS_PRODUCT_REPOS: '{"Bad_Name":"../bad"}' }, warn),
      ).toEqual([]);
      expect(warnings).toEqual([expect.stringMatching(/skip repository "Bad_Name"/)]);
    });
  });

  describe("parseProductReposEnv", () => {
    it("空なら空を返し、壊れた形は止める", () => {
      expect(parseProductReposEnv(undefined)).toEqual([]);
      expect(parseProductReposEnv(" ")).toEqual([]);
      expect(() => parseProductReposEnv("[")).toThrow(/must be a JSON object/);
      expect(() => parseProductReposEnv("[]")).toThrow(/must be a JSON object/);
      expect(() => parseProductReposEnv('{"lp":{"label":"lp"}}')).toThrow(/non-empty "path"/);
    });
  });

  describe("resolveOwnProductLabel", () => {
    it("SPECDOJO_DOCS_PRODUCT_LABEL を読み、無ければ undefined", () => {
      expect(resolveOwnProductLabel({})).toBeUndefined();
      expect(resolveOwnProductLabel({ SPECDOJO_DOCS_PRODUCT_LABEL: " cli " })).toBe("cli");
    });
  });

  describe("labelOwnProductSection", () => {
    const projectDoc = { text: "a", link: "/ja/projects/prj-0001/a" };
    const productGroup = { text: "x", items: [{ text: "b", link: "/ja/product/x/b" }] };
    const items = [
      { text: "プロジェクト", items: [projectDoc] },
      { text: "プロダクト", items: [productGroup] },
    ];

    it("label があれば workspace のプロダクトの区画の見出しだけを変える", () => {
      const labeled = labelOwnProductSection(items, "ja", "cli");
      expect(labeled.map((item) => item.text)).toEqual(["プロジェクト", "プロダクト: cli"]);
      expect(labeled[1]!.items).toBe(items[1]!.items);
    });

    it("label が無ければ何も変えない", () => {
      expect(labelOwnProductSection(items, "ja", undefined)).toEqual(items);
    });
  });

  describe("resolveLocalConfigPath", () => {
    it("linked worktree では SPECDOJO_LOCAL_CONFIG の絶対パスを使う", () => {
      write(join(workspace, ".git"), `gitdir: ${join(root, "main/.git/worktrees/task")}\n`);
      const fromEnv = join(root, "main/.specdojo/specdojo.local.config.json");

      expect(resolveLocalConfigPath(workspace, { SPECDOJO_LOCAL_CONFIG: fromEnv })).toBe(fromEnv);
    });

    it("linked worktree で環境変数が無ければ本体の作業ツリーのファイルを使う", () => {
      write(join(workspace, ".git"), `gitdir: ${join(root, "main/.git/worktrees/task")}\n`);

      expect(resolveLocalConfigPath(workspace, {})).toBe(
        join(root, "main/.specdojo/specdojo.local.config.json"),
      );
    });

    it("linked worktree に自身のローカル設定があれば本体の設定の上に重ねて読む", () => {
      write(join(workspace, ".git"), `gitdir: ${join(root, "main/.git/worktrees/prj-wt")}\n`);
      writeConfig(workspace, {
        "prj-a": {
          repos: [
            { name: "api", path: "../api" },
            { name: "shop", path: "../shop" },
          ],
        },
      });
      write(
        join(root, "main/.specdojo/specdojo.local.config.json"),
        JSON.stringify({
          version: 1,
          projects: {
            "prj-a": {
              repos: [
                { name: "api", path: "../main-api" },
                { name: "shop", path: "../main-shop" },
              ],
            },
          },
        }),
      );
      const wtLocal = join(workspace, ".specdojo/specdojo.local.config.json");
      write(
        wtLocal,
        JSON.stringify({
          version: 1,
          projects: {
            "prj-a": {
              repos: [{ name: "shop", path: "../wt-shop" }],
            },
          },
        }),
      );

      expect(resolveLocalConfigPath(workspace, {})).toBe(wtLocal);
      expect(loadProductRepos(workspace, {}, warn)).toEqual([
        { name: "api", root: join(root, "main-api") },
        { name: "shop", root: join(root, "wt-shop") },
      ]);
    });
  });

  describe("stageProductRepoDocs", () => {
    it("docs/ja/product/ を docs/ja/product/<リポジトリ名>/ へ複製し、入口のページを置く", () => {
      const staging = join(root, "staging");
      write(
        join(root, "shop/docs/ja/product/010-business-specs/bds-cart.md"),
        productDoc("bds-cart", "カート"),
      );

      const staged = stageProductRepoDocs(
        workspace,
        staging,
        [{ name: "shop", root: join(root, "shop") }],
        warn,
      );

      expect(staged).toEqual([
        {
          name: "shop",
          root: join(root, "shop"),
          docsRelativeDir: "ja/product/shop",
          files: [
            join("docs/ja/product/shop/010-business-specs/bds-cart.md"),
            join("docs/ja/product/shop/index.md"),
          ],
        },
      ]);
      expect(
        readFileSync(join(staging, "docs/ja/product/shop/010-business-specs/bds-cart.md"), "utf8"),
      ).toContain("# カート");
      expect(readFileSync(join(staging, "docs/ja/product/shop/index.md"), "utf8")).toContain(
        "# プロダクト: shop",
      );
      expect(warnings).toEqual([]);
    });

    it("label があれば入口のページの見出しに使い、本文はリポジトリ名のままにする", () => {
      const staging = join(root, "staging");
      write(
        join(root, "specdojo-lp/docs/ja/product/010-business-specs/bds-lp.md"),
        productDoc("bds-lp", "LP"),
      );

      stageProductRepoDocs(
        workspace,
        staging,
        [{ name: "specdojo-lp", root: join(root, "specdojo-lp"), label: "lp" }],
        warn,
      );

      const index = readFileSync(join(staging, "docs/ja/product/specdojo-lp/index.md"), "utf8");
      expect(index).toContain("# プロダクト: lp\n");
      expect(index).toContain("リポジトリ `specdojo-lp` の");
    });

    it("リポジトリが見つからないときは警告して飛ばし、例外にしない", () => {
      const staging = join(root, "staging");

      const staged = stageProductRepoDocs(
        workspace,
        staging,
        [{ name: "missing", root: join(root, "missing") }],
        warn,
      );

      expect(staged).toEqual([]);
      expect(warnings).toEqual([`skip repository "missing": ${join(root, "missing")} not found`]);
      expect(existsSync(join(staging, "docs/ja/product/missing"))).toBe(false);
    });

    it("リポジトリに docs/ja/product/ が無いときは警告して飛ばす", () => {
      mkdirSync(join(root, "empty"), { recursive: true });

      const staged = stageProductRepoDocs(
        workspace,
        join(root, "staging"),
        [{ name: "empty", root: join(root, "empty") }],
        warn,
      );

      expect(staged).toEqual([]);
      expect(warnings).toEqual([
        `skip repository "empty": ${join(root, "empty/docs/ja/product")} not found`,
      ]);
    });

    it("project のリポジトリに同じ名前の docs/ja/product/<名前>/ があれば project 側を残して飛ばす", () => {
      write(join(workspace, "docs/ja/product/shop/own.md"), "# own\n");
      write(join(root, "shop/docs/ja/product/a.md"), "# a\n");

      const staged = stageProductRepoDocs(
        workspace,
        join(root, "staging"),
        [{ name: "shop", root: join(root, "shop") }],
        warn,
      );

      expect(staged).toEqual([]);
      expect(warnings).toEqual([
        expect.stringMatching(
          /skip repository "shop": .* already exists in the project repository/,
        ),
      ]);
    });
  });

  describe("stageBundledKata with product repos", () => {
    it("project 自身の docs/ja/product/ と分けて取り込み、外すと次の起動で消える", () => {
      write(join(workspace, "docs/ja/product/010-business-specs/own.md"), "# own\n");
      write(join(root, "shop/docs/ja/product/010-business-specs/own.md"), "# shop\n");
      const stagingDocs = join(workspace, KATA_STAGING_DIR_NAME, "docs/ja/product");

      const first = stageBundledKata(workspace, {
        productRepos: [{ name: "shop", root: join(root, "shop") }],
        warn,
      });

      expect(first.productRepos.map((repo) => repo.name)).toEqual(["shop"]);
      expect(readFileSync(join(stagingDocs, "010-business-specs/own.md"), "utf8")).toBe("# own\n");
      expect(readFileSync(join(stagingDocs, "shop/010-business-specs/own.md"), "utf8")).toBe(
        "# shop\n",
      );

      const second = stageBundledKata(workspace, { warn });

      expect(second.productRepos).toEqual([]);
      expect(existsSync(join(stagingDocs, "shop"))).toBe(false);
      expect(existsSync(join(stagingDocs, "010-business-specs/own.md"))).toBe(true);
    });

    it("環境変数で宣言したリポジトリを見出し付きで取り込み、projects の範囲では取り込まない", () => {
      write(join(workspace, ".specdojo/specdojo.config.json"), '{"version":1,"projects":{}}');
      write(
        join(root, "specdojo-lp/docs/ja/product/030-architecture/tsd-index.md"),
        productDoc("tsd-index", "LP"),
      );
      const lp = { path: "../specdojo-lp", label: "lp" };
      const env = { SPECDOJO_DOCS_PRODUCT_REPOS: JSON.stringify({ "specdojo-lp": lp }) };
      const productRepos = loadProductRepos(workspace, env, warn);

      const all = stageBundledKata(workspace, { productRepos, warn });
      const staged = all.productRepos.map((repo) => [repo.name, repo.label, repo.docsRelativeDir]);
      expect(staged).toEqual([["specdojo-lp", "lp", "ja/product/specdojo-lp"]]);

      const projects = stageBundledKata(workspace, { productRepos, scope: "projects", warn });
      expect(projects.productRepos).toEqual([]);
      expect(warnings).toEqual([]);
    });

    it("環境変数で宣言したリポジトリが手元に無ければ警告して飛ばし、組み立てを止めない", () => {
      write(join(workspace, ".specdojo/specdojo.config.json"), '{"version":1,"projects":{}}');
      const productRepos = loadProductRepos(
        workspace,
        { SPECDOJO_DOCS_PRODUCT_REPOS: '{"specdojo-lp":"../specdojo-lp"}' },
        warn,
      );

      const result = stageBundledKata(workspace, { productRepos, warn });

      expect(result.productRepos).toEqual([]);
      const skipped = /skip repository "specdojo-lp": .* not found/;
      expect(warnings).toEqual([expect.stringMatching(skipped)]);
    });

    it("repos が無いときは今までどおり workspace の docs だけをステージする", () => {
      write(join(workspace, "docs/ja/product/010-business-specs/own.md"), "# own\n");

      const result = stageBundledKata(workspace);

      expect(result.productRepos).toEqual([]);
      expect(
        existsSync(
          join(workspace, KATA_STAGING_DIR_NAME, "docs/ja/product/010-business-specs/own.md"),
        ),
      ).toBe(true);
      expect(warnings).toEqual([]);
    });
  });

  describe("collectProductDocIndex", () => {
    it("取り込んだ文書の id とリポジトリ名で修飾した別名を引け、project の索引を優先する", () => {
      const staging = join(root, "staging");
      write(join(staging, "docs/ja/product/shop/a.md"), productDoc("bds-cart", "カート"));
      write(join(staging, "docs/ja/product/shop/b.md"), productDoc("prj-0001-overview", "重複"));
      write(join(staging, "docs/ja/product/shop/index.md"), "# 入口\n");

      const entries = collectProductDocIndex(
        staging,
        [
          {
            name: "shop",
            root: join(root, "shop"),
            docsRelativeDir: "ja/product/shop",
            files: [
              join("docs/ja/product/shop/a.md"),
              join("docs/ja/product/shop/b.md"),
              join("docs/ja/product/shop/index.md"),
            ],
          },
        ],
        new Set(["prj-0001-overview"]),
        warn,
      );

      expect(entries).toEqual({
        "bds-cart": "docs/ja/product/shop/a.md",
        "shop:bds-cart": "docs/ja/product/shop/a.md",
        "shop:prj-0001-overview": "docs/ja/product/shop/b.md",
      });
      expect(warnings).toEqual([
        expect.stringMatching(/doc id "prj-0001-overview" .* keeping the project's/),
      ]);
    });

    it("2 つのリポジトリにある修飾しない id は曖昧として引かず、修飾した別名だけを引ける", () => {
      const staging = join(root, "staging");
      write(join(staging, "docs/ja/product/shop/a.md"), productDoc("bds-cart", "カート"));
      write(join(staging, "docs/ja/product/admin/a.md"), productDoc("bds-cart", "管理"));
      write(join(staging, "docs/ja/product/admin/b.md"), productDoc("bds-user", "利用者"));
      const staged = (name: string, files: string[]) => ({
        name,
        root: join(root, name),
        docsRelativeDir: `ja/product/${name}`,
        files: files.map((file) => join(`docs/ja/product/${name}`, file)),
      });

      const entries = collectProductDocIndex(
        staging,
        [staged("shop", ["a.md"]), staged("admin", ["a.md", "b.md"])],
        new Set(),
        warn,
      );

      expect(entries).toEqual({
        "shop:bds-cart": "docs/ja/product/shop/a.md",
        "admin:bds-cart": "docs/ja/product/admin/a.md",
        "bds-user": "docs/ja/product/admin/b.md",
        "admin:bds-user": "docs/ja/product/admin/b.md",
      });
      expect(warnings).toEqual([
        expect.stringMatching(/doc id "bds-cart" is ambiguous: found in repositories admin, shop/),
      ]);
    });
  });

  describe("readMarkdownDocId", () => {
    it("specdojo 名前空間の id を優先し、無ければトップレベルの id を読む", () => {
      expect(readMarkdownDocId(productDoc("bds-cart", "カート"))).toBe("bds-cart");
      expect(readMarkdownDocId('---\nid: "legacy-id"\n---\n\n# x\n')).toBe("legacy-id");
      expect(readMarkdownDocId("# no frontmatter\n")).toBeUndefined();
    });
  });

  describe("buildProductRepoSidebarSection", () => {
    it("走査起点からの相対リンクを公開 URL へ付け替え、リポジトリごとの節に包む", () => {
      const section = buildProductRepoSidebarSection(
        { name: "shop", docsRelativeDir: "ja/product/shop" },
        [
          { text: "index", link: "index" },
          {
            text: "010-business-specs",
            collapsed: true,
            items: [{ text: "bds-cart", link: "010-business-specs/bds-cart" }],
          },
        ],
      );

      expect(section).toEqual({
        text: "プロダクト: shop",
        link: "/ja/product/shop/",
        collapsed: false,
        items: [
          {
            text: "010-business-specs",
            collapsed: true,
            items: [{ text: "bds-cart", link: "/ja/product/shop/010-business-specs/bds-cart" }],
          },
        ],
      });
    });

    it("label があれば区画の見出しに使う", () => {
      const section = buildProductRepoSidebarSection(
        { name: "specdojo-lp", docsRelativeDir: "ja/product/specdojo-lp", label: "lp" },
        [],
      );
      expect(section.text).toBe("プロダクト: lp");
      expect(section.link).toBe("/ja/product/specdojo-lp/");
    });
  });
});
