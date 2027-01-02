import { existsSync, readFileSync, rmSync, symlinkSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  resolveCoordinatorDocs,
  type CoordinatorDocs,
} from "../../../packages/docs-site/.vitepress/coordinator-docs.js";
import { createCoordinatorLinks } from "../../../packages/docs-site/.vitepress/coordinator-links.js";
import { createMountWatchIgnore } from "../../../packages/docs-site/.vitepress/docs-mount.js";
import { listWorktrees } from "../../../packages/docs-site/.vitepress/git-worktrees.js";
import { stageBundledKata } from "../../../packages/docs-site/.vitepress/kata-staging.js";
import { addNavLinks } from "../../../packages/docs-site/.vitepress/project-nav.js";
import {
  createCoordinatorDocsFixture,
  doc,
  snapshotTree,
  writeFixtureFile,
  type CoordinatorDocsFixture,
} from "../../helpers/coordinator-docs-fixture.js";

const DEV = { SPECDOJO_DOCS_COMMAND: "dev" };

describe("docs-site coordinator docs", () => {
  const originalPackageRoot = process.env.SPECDOJO_PACKAGE_ROOT;
  let fixture: CoordinatorDocsFixture;
  let warnings: string[];

  beforeEach(() => {
    fixture = createCoordinatorDocsFixture();
    warnings = [];
    // kata の複製を起こさないよう、workspace 自身を package ルートに見せる。
    process.env.SPECDOJO_PACKAGE_ROOT = fixture.hub;
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    if (originalPackageRoot === undefined) delete process.env.SPECDOJO_PACKAGE_ROOT;
    else process.env.SPECDOJO_PACKAGE_ROOT = originalPackageRoot;
    rmSync(fixture.base, { recursive: true, force: true });
  });

  const resolveDocs = (env: NodeJS.ProcessEnv = DEV, root = fixture.hub) =>
    resolveCoordinatorDocs(root, env, (message) => warnings.push(message));
  const stage = (docs: CoordinatorDocs | undefined) =>
    stageBundledKata(fixture.hub, {
      mounts: docs?.mounts,
      excludedDirs: docs?.excludedDirs,
      excludedProjects: docs?.excludedProjects,
    });

  it("別の作業ツリーの project と別のリポジトリの project を、混ぜずに読む", () => {
    const docs = resolveDocs()!;
    const { stagingRoot } = stage(docs);
    const read = (file: string) => readFileSync(join(stagingRoot, "docs/ja", file), "utf8");

    expect(read("projects/prj-0001/020-definition/prj-overview.md")).toContain("Local overview");
    expect(read("projects/partner/prj-overview.md")).toContain("Partner overview");
    expect(read("projects/partner/index.md")).toContain("partner");
    expect(docs.projects.map((project) => project.text)).toEqual([
      "prj-0000",
      "prj-0001",
      "partner（prj-0001、other）",
    ]);
    // 統括の作業ツリーに残った古い写しは、統合ブランチの文書に置き換わる。
    expect(existsSync(join(stagingRoot, "docs/ja/projects/prj-0001/stale.md"))).toBe(false);
    const top = readFileSync(join(stagingRoot, "docs/index.md"), "utf8");
    expect(top).toContain("./ja/projects/partner/index.md");
    expect(top).toContain("./ja/product/shop-partner/index.md");
  });

  it("見つからない project だけを除き、理由を示す", () => {
    resolveDocs();
    expect(warnings).toHaveLength(2);
    expect(warnings[0]).toMatch(/"prj-0002": integration branch "project\/prj-0002\/develop"/);
    expect(warnings[1]).toMatch(/"missing": .*missing not found/);
  });

  it("同じ名前の別のプロダクトは両方、同じプロダクトは 1 つだけ表示する", () => {
    const docs = resolveDocs()!;
    expect(docs.products.map(({ siteDir, label }) => [siteDir, label])).toEqual([
      ["docs/ja/product/shop", "shop（prj-0001）"],
      ["docs/ja/product/common", "common"],
      ["docs/ja/product/shop-partner", "shop（partner）"],
    ]);
  });

  it("wikilink を、書いた文書の project から見て画面の中のページへ引く", () => {
    const docs = resolveDocs()!;
    const { stagingRoot } = stage(docs);
    const links = createCoordinatorLinks(docs, {
      stagingRoot,
      ownDocIds: new Set(["prj-0000:prj-overview"]),
      env: DEV,
      warn: (message) => warnings.push(message),
    });
    const local = "ja/projects/prj-0001/020-definition/prj-overview.md";
    const partner = "ja/projects/partner/prj-overview.md";
    const hub = "ja/projects/prj-0000/prj-overview.md";
    const page = (path: string) => ({ kind: "page", path: `docs/ja/${path}` });
    const localOverview = page("projects/prj-0001/020-definition/prj-overview.md");

    expect(links.resolve("cdfd-shop", local)).toEqual(page("product/shop/a.md"));
    expect(links.resolve("cdfd-shop", partner)).toEqual(page("product/shop-partner/a.md"));
    // 検索の索引を作るときに渡る、rewrites を通す前の形。
    expect(links.resolve("cdfd-shop", `docs/${partner}`)).toEqual(
      page("product/shop-partner/a.md"),
    );
    expect(links.resolve("shop:cdfd-shop", partner)).toEqual(page("product/shop-partner/a.md"));
    expect(links.resolve("common:cdfd-common", local)).toEqual(page("product/common/c.md"));
    expect(links.resolve("prj-0001:prj-overview", local)).toEqual(localOverview);
    expect(links.resolve("prj-0001:prj-overview", partner)).toEqual(
      page("projects/partner/prj-overview.md"),
    );
    expect(links.resolve("prj-0000:prj-overview", local)).toEqual(
      page("projects/prj-0000/prj-overview.md"),
    );
    // 相手の project に無い文書を、同じ ID の別の project の文書へ向けない。
    expect(links.resolve("prj-0001:scope", local)).toEqual({ kind: "unresolved" });

    // 統括の文書からは、source_url があっても画面の中のページへ向ける。
    expect(links.resolve("prj-0001:prj-overview", hub)).toEqual(localOverview);
    expect(links.resolve("partner:scope", hub)).toEqual(page("projects/partner/scope.md"));
    expect(links.resolve("prj-0000:prj-overview", hub)).toBeUndefined();
    expect(links.resolve("specdojo:kata-guide", partner)).toBeUndefined();

    warnings = [];
    expect(links.resolve("cdfd-shop", hub)).toEqual({ kind: "unresolved" });
    // 両方の project が使うプロダクトからは、どちらの project か決められない。
    expect(links.resolve("prj-0001:prj-overview", "ja/product/common/c.md")).toEqual({
      kind: "unresolved",
    });
    expect(warnings).toEqual([
      expect.stringMatching(/ambiguous wikilink "\[\[cdfd-shop\]\]"/),
      expect.stringMatching(/ambiguous wikilink "\[\[prj-0001:prj-overview\]\]"/),
    ]);
  });

  it("外の URL は、画面に出していない project を指す wikilink だけに使う", () => {
    // 管理に加えていない project を、両方の作業ツリーの設定で宣言する。
    const far = { path: "../far", project_id: "prj-0009", source_url: "https://example.com/far" };
    for (const root of [fixture.hub, fixture.worktree]) {
      const file = join(root, ".specdojo/specdojo.config.json");
      const config = JSON.parse(readFileSync(file, "utf8")) as { external_projects: object };
      config.external_projects = { ...config.external_projects, far };
      writeFixtureFile(file, JSON.stringify(config));
    }
    writeFixtureFile(
      join(fixture.base, "far/.specdojo/specdojo.config.json"),
      JSON.stringify({ projects: { "prj-0009": { base_path: "docs/far" } } }),
    );
    writeFixtureFile(join(fixture.base, "far/docs/far/a.md"), doc("prj-0009:a", "Far"));
    const docs = resolveDocs()!;
    const { stagingRoot } = stage(docs);
    const links = createCoordinatorLinks(docs, { stagingRoot, ownDocIds: new Set(), env: DEV });
    const local = "ja/projects/prj-0001/020-definition/prj-overview.md";
    const hub = "ja/projects/prj-0000/prj-overview.md";
    const product = "ja/product/shop/a.md";
    const common = "ja/product/common/c.md";
    const unresolved = { kind: "unresolved" };

    // 自分・同じリポジトリの project・宣言した別のリポジトリの project に無い文書。
    // prj-0001:scope は、同じ ID の別のリポジトリの project にだけある。
    for (const page of [local, hub, product]) {
      expect(links.resolve("prj-0001:scope", page)).toEqual(unresolved);
      expect(links.resolve("prj-0000:none", page)).toEqual(unresolved);
      expect(links.resolve("partner:none", page)).toEqual(unresolved);
    }
    expect(links.resolve("prj-0001:none", common)).toEqual(unresolved);
    // 使う project の 1 つにだけある文書は、その project のページへ向ける。
    expect(links.resolve("prj-0001:scope", common)).toEqual({
      kind: "page",
      path: "docs/ja/projects/partner/scope.md",
    });

    const external = { kind: "external", href: "https://example.com/far/docs/far/a.md" };
    for (const page of [local, product, common]) {
      expect(links.resolve("prj-0009:a", page)).toEqual(external);
      expect(links.resolve("far:a", page)).toEqual(external);
    }
    // 統括の文書では、文書サイトの今までの規則が外の URL を引く。
    expect(links.resolve("prj-0009:a", hub)).toBeUndefined();
  });

  it("相対のリンクを、写した先のページへ付け替える", () => {
    const docs = resolveDocs()!;
    const { stagingRoot } = stage(docs);
    const links = createCoordinatorLinks(docs, { stagingRoot, ownDocIds: new Set(), env: DEV });
    const partner = "ja/projects/partner/prj-overview.md";

    expect(links.rewriteHref("./scope.md#a", partner)).toBe("./scope.md#a");
    expect(links.rewriteHref("https://example.com/a", partner)).toBe("https://example.com/a");
    expect(links.rewriteHref("../../../common/docs/ja/product/c.md#x", partner)).toBe(
      "/ja/product/common/c.md#x",
    );
    expect(links.rewriteHref("../ja/specdojo/index.md", partner)).toBe("/ja/specdojo/index.md");
    expect(links.isMountedPage(partner)).toBe(true);
    expect(links.isMountedPage("ja/projects/prj-0000/prj-overview.md")).toBe(false);
  });

  it("実行の記録・trash・ロック・認証情報・リンクを写さず、監視からも外す", () => {
    const source = join(fixture.other, "docs/plan");
    const skipped = [
      "runs/register/PJR-AAAA/1/plan.md",
      "runs/events/a.yaml",
      "execution/runs/a/b/c/result.md",
      "010-x/trash/old.md",
      ".locks/owner.yaml",
      "register.lock",
      ".env",
      "secrets/token.md",
      "credentials.yaml",
      "key.pem",
      "data.json",
    ];
    for (const file of skipped) writeFixtureFile(join(source, file), "x\n");
    writeFixtureFile(join(source, "runs/generated/dashboard.md"), "# dashboard\n");
    writeFixtureFile(join(fixture.base, "outside/secret.md"), "# outside\n");
    symlinkSync(join(fixture.base, "outside"), join(source, "linked"));
    symlinkSync(join(fixture.base, "outside/secret.md"), join(source, "link.md"));
    const before = snapshotTree(fixture.other);

    const docs = resolveDocs()!;
    const { stagingRoot, sources } = stage(docs);
    const target = join(stagingRoot, "docs/ja/projects/partner");
    const expected = ["index.md", "prj-overview.md", "runs/generated/dashboard.md", "scope.md"];
    expect(Object.keys(snapshotTree(target))).toEqual(expected);

    const partner = sources.find(({ sourceDir }) => sourceDir === source)!;
    for (const file of [...skipped, "link.md", "linked/secret.md"]) {
      partner.syncFile(join(source, file));
    }
    expect(Object.keys(snapshotTree(target))).toEqual(expected);
    expect(snapshotTree(fixture.other)).toEqual(before);

    const ignored = createMountWatchIgnore(docs.mounts);
    expect(ignored(join(source, "runs/register"))).toBe(true);
    expect(ignored(join(source, "runs"))).toBe(false);
    expect(ignored(join(source, "runs/generated/dashboard.md"))).toBe(false);
    expect(ignored(join(fixture.hub, "docs/ja/trash"))).toBe(false);
  });

  it("フォルダそのものがリポジトリの外を指す project は読まない", () => {
    rmSync(join(fixture.other, "docs/plan"), { recursive: true });
    writeFixtureFile(join(fixture.base, "outside/secret.md"), "# outside\n");
    symlinkSync(join(fixture.base, "outside"), join(fixture.other, "docs/plan"));
    const docs = resolveDocs()!;
    expect(docs.projects.map((project) => project.label)).not.toContain("partner");
    expect(warnings.join("\n")).toMatch(/"partner": .*not a folder inside the repository/);
  });

  it("編集・追加・削除を、起動時の写しと同じ結果にする", () => {
    const docs = resolveDocs()!;
    const { stagingRoot, sources } = stage(docs);
    const source = join(fixture.worktree, "docs/ja/projects/prj-0001");
    const local = sources.find(({ sourceDir }) => sourceDir === source)!;
    const target = join(stagingRoot, "docs/ja/projects/prj-0001");

    writeFixtureFile(join(source, "020-definition/prj-overview.md"), "# edited\n");
    writeFixtureFile(join(source, "new.md"), "# new\n");
    for (const file of ["020-definition/prj-overview.md", "new.md"]) {
      local.syncFile(join(source, file));
    }
    expect(snapshotTree(target)).toMatchObject({
      "020-definition/prj-overview.md": "# edited\n",
      "new.md": "# new\n",
    });
    rmSync(join(source, "new.md"));
    local.syncFile(join(source, "new.md"));
    const synced = snapshotTree(target);
    expect(Object.keys(synced)).toEqual(["020-definition/prj-overview.md", "index.md"]);
    stage(docs);
    expect(snapshotTree(target)).toEqual(synced);

    // 統括の作業ツリーの古い写しを編集しても、表示に混ざらない。
    const stale = join(fixture.hub, "docs/ja/projects/prj-0001/stale.md");
    sources[0]!.syncFile(stale);
    expect(snapshotTree(target)).toEqual(synced);
  });

  it("build と、表示しない指定の dev では、管理する project を何も載せない", () => {
    stage(resolveDocs());
    for (const env of [
      { SPECDOJO_DOCS_COMMAND: "build" },
      { ...DEV, SPECDOJO_DOCS_MANAGED_PROJECTS: "0" },
      { ...DEV, SPECDOJO_DOCS_SCOPE: "projects" },
    ]) {
      const docs = resolveDocs(env)!;
      expect(docs).toMatchObject({ isIncluded: false, projects: [], products: [], mounts: [] });
      // 先に dev で写した文書も消える。
      const files = snapshotTree(stage(docs).stagingRoot);
      expect(Object.keys(files)).toEqual([
        ".gitignore",
        "docs/index.md",
        "docs/ja/projects/prj-0000/index.md",
        "docs/ja/projects/prj-0000/prj-overview.md",
      ]);
      expect(JSON.stringify(files)).not.toMatch(/prj-0001|prj-0002|partner|shop|common/);
    }
  });

  it("SPECDOJO_DOCS_SCOPE で表示しないときだけ、dev の端末に理由を 1 行示す", () => {
    const scoped = { ...DEV, SPECDOJO_DOCS_SCOPE: "projects" };
    resolveDocs(scoped);
    expect(warnings).toEqual([
      'managed projects are not shown because SPECDOJO_DOCS_SCOPE is "projects"',
    ]);
    warnings = [];
    resolveDocs({ ...scoped, SPECDOJO_DOCS_MANAGED_PROJECTS: "0" });
    resolveDocs({ ...scoped, SPECDOJO_DOCS_COMMAND: "build" });
    resolveDocs(scoped, fixture.worktree);
    expect(warnings).toEqual([]);
  });

  it("統括でない project の作業ツリーでは、何も変えない", () => {
    expect(resolveDocs(DEV, fixture.worktree)).toBeUndefined();
    expect(resolveDocs({ ...DEV, SPECDOJO_PROJECT: "prj-0002" })).toBeUndefined();
    expect(resolveDocs(DEV, fixture.other)).toBeUndefined();
  });

  it("統合ブランチを宣言していない project は、今の作業ツリーの文書をそのまま使う", () => {
    const file = join(fixture.hub, ".specdojo/specdojo.config.json");
    const config = JSON.parse(readFileSync(file, "utf8")) as {
      projects: Record<string, { integration_branch?: string }>;
    };
    delete config.projects["prj-0002"]!.integration_branch;
    writeFixtureFile(file, JSON.stringify(config));
    writeFixtureFile(
      join(fixture.hub, "docs/ja/projects/prj-0002/a.md"),
      doc("prj-0002:a", "Same tree"),
    );
    const docs = resolveDocs()!;
    expect(docs.projects.find(({ label }) => label === "prj-0002")).toMatchObject({
      isMounted: false,
      siteDir: "docs/ja/projects/prj-0002",
    });
    expect([...docs.excludedProjects]).toEqual(["prj-0001"]);
  });

  it("消えた作業ツリーは候補にしない", () => {
    expect(listWorktrees(fixture.worktree)).toEqual([
      { root: fixture.hub, branch: "project/prj-0000/develop" },
      { root: fixture.worktree, branch: "project/prj-0001/develop" },
    ]);
    rmSync(fixture.worktree, { recursive: true });
    expect(listWorktrees(fixture.hub)).toHaveLength(1);
  });

  it("上のメニューの入口に、取り込んだ project を並べる", () => {
    const added = [{ text: "partner", link: "/ja/projects/partner/" }];
    const own = { text: "プロジェクト", link: "/ja/projects/prj-0000/prj-overview" };
    expect(addNavLinks("プロジェクト", own, [])).toBe(own);
    expect(addNavLinks("プロジェクト", own, added)).toEqual({
      text: "プロジェクト",
      items: [{ text: "prj-0000", link: own.link }, ...added],
    });
    expect(addNavLinks("プロダクト", undefined, [])).toBeUndefined();
  });
});
