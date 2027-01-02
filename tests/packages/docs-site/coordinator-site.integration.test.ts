import { spawnSync } from "node:child_process";
import { readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  createCoordinatorDocsFixture,
  doc,
  linkDocsSiteDependencies,
  snapshotTree,
  writeFixtureFile,
  type CoordinatorDocsFixture,
} from "../../helpers/coordinator-docs-fixture.js";
import {
  DOCS_SITE_BIN,
  docsSiteEnv,
  startDocsSiteDev,
  type DocsSiteDevServer,
} from "../../helpers/docs-site-dev-server.js";

const MANAGED = /prj-0001|prj-0002|prj-0009|partner|shop|common|hub-prj|Stale copy/i;

describe("docs-site of a coordinator project", () => {
  let fixture: CoordinatorDocsFixture;
  let server: DocsSiteDevServer | undefined;

  beforeEach(() => {
    fixture = createCoordinatorDocsFixture();
    linkDocsSiteDependencies(fixture.hub);
  });
  afterEach(async () => {
    await server?.stop();
    server = undefined;
    rmSync(fixture.base, { recursive: true, force: true });
  });

  it("dev で表示して編集を反映し、その後の build には管理する project を残さない", async () => {
    const before = [fixture.worktree, fixture.other].map(snapshotTree);
    server = await startDocsSiteDev(fixture.hub, "projects/prj-0000/prj-overview.md");
    const { fetchPage } = server;
    expect(server.log()).toContain('skip managed project "missing"');

    const local = await fetchPage("projects/prj-0001/020-definition/prj-overview.md");
    expect(local).toContain("Local overview");
    expect(local).toContain("product/shop/a.html");
    const partner = await fetchPage("projects/partner/prj-overview.md");
    expect(partner).toContain("product/shop-partner/a.html");
    expect(partner).toContain("scope.html");

    // 何も編集していない時点で、管理する側のファイルは変わっていない。
    expect([fixture.worktree, fixture.other].map(snapshotTree)).toEqual(before);
    writeFixtureFile(
      join(fixture.other, "docs/plan/scope.md"),
      doc("prj-0001:scope", "Partner scope", "edited while running"),
    );
    writeFixtureFile(join(fixture.worktree, "docs/ja/projects/prj-0001/new.md"), "# Added page\n");
    await vi.waitFor(
      async () => {
        expect(await fetchPage("projects/partner/scope.md")).toContain("edited while running");
        expect(await fetchPage("projects/prj-0001/new.md")).toContain("Added page");
      },
      { timeout: 20_000, interval: 300 },
    );

    const build = spawnSync(process.execPath, [DOCS_SITE_BIN, "build", fixture.hub], {
      cwd: fixture.hub,
      env: docsSiteEnv(fixture.hub),
      encoding: "utf8",
    });
    expect(build.status, build.stderr + build.stdout).toBe(0);
    const dist = join(fixture.hub, ".vitepress/dist");
    const files = snapshotTree(dist);
    expect(readFileSync(join(dist, "ja/projects/prj-0000/prj-overview.html"), "utf8")).toContain(
      "hub body",
    );
    const leaked = Object.entries(files)
      .filter(
        ([file, content]) =>
          MANAGED.test(file) || content.includes(fixture.base) || MANAGED.test(content),
      )
      .map(([file, content]) => `${file}: ${MANAGED.exec(content)?.[0] ?? "path"}`);
    expect(leaked).toEqual([]);
  }, 180_000);
});
