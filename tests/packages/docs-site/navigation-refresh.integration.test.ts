import { readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  createCoordinatorDocsFixture,
  doc,
  linkDocsSiteDependencies,
  writeFixtureFile,
  type CoordinatorDocsFixture,
} from "../../helpers/coordinator-docs-fixture.js";
import { startDocsSiteDev, type DocsSiteDevServer } from "../../helpers/docs-site-dev-server.js";

const WAIT = { timeout: 20_000, interval: 200 };
const YAML_PAGE = "<!-- specdojo:generated-by=yaml-pages -->";

/** 画面と同じ接続を張り、切断と、サーバーからの知らせを記録する。 */
async function connect(server: DocsSiteDevServer) {
  const client = await server.fetchText("/@vite/client");
  const token = /wsToken = "([^"]+)"/.exec(client)?.[1] ?? "";
  const socket = new WebSocket(`ws://127.0.0.1:${server.port}/?token=${token}`, "vite-hmr");
  const messages: { type: string }[] = [];
  let isClosed = false;
  socket.addEventListener("message", (event) => messages.push(JSON.parse(String(event.data))));
  socket.addEventListener("close", () => (isClosed = true));
  await vi.waitFor(() => expect(messages[0]?.type).toBe("connected"), WAIT);
  return { messages, isClosed: () => isClosed, close: () => socket.close() };
}

describe("docs-site の dev のリロード", () => {
  let fixture: CoordinatorDocsFixture;
  let server: DocsSiteDevServer;
  let own: string;
  let managed: string;
  let product: string;

  const siteData = (): Promise<string> => server.fetchText("/@siteData");
  const ownRefs = (): Promise<string> => server.fetchPage("projects/prj-0000/refs.md");
  const managedRefs = (): Promise<string> => server.fetchPage("projects/prj-0001/refs.md");

  beforeEach(async () => {
    fixture = createCoordinatorDocsFixture();
    linkDocsSiteDependencies(fixture.hub);
    own = join(fixture.hub, "docs/ja/projects/prj-0000");
    managed = join(fixture.worktree, "docs/ja/projects/prj-0001");
    product = join(fixture.base, "common/docs/ja/product");
    writeFixtureFile(
      join(fixture.hub, "docs/ja/specdojo/guides/kata-guide.md"),
      doc("specdojo:kata-guide", "Kata guide"),
    );
    // 途中では中身を変えない文書。追加・変更・削除する文書を指す。
    writeFixtureFile(
      join(own, "refs.md"),
      `---\nspecdojo:\n  id: prj-0000:refs\n  part_of:\n    - prj-0000:added\n---\n\n# Refs\n\n` +
        "[[prj-0000:added]] [[prj-0000:added-2]] [[prj-0000:catalog]] [[specdojo:kata-guide]]\n",
    );
    writeFixtureFile(
      join(managed, "refs.md"),
      doc(
        "prj-0001:refs",
        "Managed refs",
        "[[prj-0001:added]] [[bps-new]] [[specdojo:kata-guide]]",
      ),
    );
    server = await startDocsSiteDev(fixture.hub, "projects/prj-0000/refs.md");
  }, 90_000);
  afterEach(async () => {
    await server?.stop();
    rmSync(fixture.base, { recursive: true, force: true });
  });

  it("追加・表示名と ID の変更・削除の後、メニューとリンクを、接続を切らずに最新にする", async () => {
    const browser = await connect(server);
    const before = await ownRefs();
    expect(before).toContain("[[prj-0000:added]]");
    // 索引のファイルが無くても、画面に出している SpecDojo の文書へつながる。
    expect(before).toContain("specdojo/guides/kata-guide.html");
    expect(await managedRefs()).toContain("specdojo/guides/kata-guide.html");
    expect(await siteData()).not.toContain("Added");

    writeFixtureFile(
      join(own, "010-x/added.md"),
      doc("prj-0000:added", "Added own", "[[prj-0000:refs]]"),
    );
    writeFixtureFile(
      join(own, "generated/catalog.md"),
      `${doc("prj-0000:catalog", "Added YAML")}${YAML_PAGE}\n`,
    );
    writeFixtureFile(join(own, "catalog.yaml"), "id: prj-0000:catalog\n");
    writeFixtureFile(join(managed, "added.md"), doc("prj-0001:added", "Added managed"));
    writeFixtureFile(join(product, "new.md"), doc("bps-new", "Added product"));
    await vi.waitFor(async () => {
      const menu = await siteData();
      for (const title of ["Added own", "Added YAML", "Added managed", "Added product"]) {
        expect(menu).toContain(title);
      }
      const refs = await ownRefs();
      expect(refs).toContain("010-x/added.html");
      expect(refs).toContain("generated/catalog.html");
      // Frontmatter の ID を並べる表のリンク。
      expect(refs).toContain("/ja/projects/prj-0000/010-x/added.html");
      const other = await managedRefs();
      expect(other).toContain("./added.html");
      expect(other).toContain("product/common/new.html");
      expect(await server.fetchText("/ja/projects/prj-0000/010-x/added.md?import")).toMatch(/^200/);
    }, WAIT);
    // 足したページも、起動時からあるページと同じく日本語のサイドバーを使い、リンクがつながる。
    const added = await server.fetchPage("projects/prj-0000/010-x/added.md");
    expect(added).toContain('\\"relativePath\\":\\"ja/projects/prj-0000/010-x/added.md\\"');
    expect(added).toContain("../refs.html");

    writeFixtureFile(join(own, "010-x/added.md"), doc("prj-0000:added", "Renamed own"));
    writeFixtureFile(join(managed, "added.md"), doc("prj-0001:added", "Renamed managed"));
    await vi.waitFor(async () => {
      const menu = await siteData();
      expect(menu).toContain("Renamed own");
      expect(menu).toContain("Renamed managed");
      expect(menu).not.toContain("Added own");
    }, WAIT);

    writeFixtureFile(join(own, "010-x/added.md"), doc("prj-0000:added-2", "Renamed own"));
    await vi.waitFor(async () => {
      const refs = await ownRefs();
      expect(refs).toContain("[[prj-0000:added]]");
      expect(refs).not.toContain("[[prj-0000:added-2]]");
    }, WAIT);

    for (const file of [
      join(own, "010-x/added.md"),
      join(own, "generated/catalog.md"),
      join(own, "catalog.yaml"),
      join(managed, "added.md"),
      join(product, "new.md"),
    ]) {
      rmSync(file);
    }
    await vi.waitFor(async () => {
      expect(await siteData()).not.toMatch(/Renamed|Added/);
      expect(await ownRefs()).toContain("[[prj-0000:added-2]]");
      const other = await managedRefs();
      expect(other).toContain("[[prj-0001:added]]");
      expect(other).toContain("[[bps-new]]");
    }, WAIT);

    expect(browser.isClosed()).toBe(false);
    browser.close();
    expect(server.log()).not.toMatch(/restart dev|restarting server/);

    const config = join(fixture.hub, ".specdojo/specdojo.config.json");
    writeFixtureFile(config, `${readFileSync(config, "utf8")}\n`);
    await vi.waitFor(
      () => expect(server.log()).toMatch(/specdojo\.config\.json changed: restart/),
      WAIT,
    );
  }, 120_000);

  it("古い索引より今の文書を優先し、続けて増えた文書を、画面を読み直させずにまとめて反映する", async () => {
    // 消した文書と、ID を変えた文書を指す古い索引。
    writeFixtureFile(
      join(fixture.hub, ".specdojo/doc-index.json"),
      JSON.stringify({
        version: 1,
        entries: {
          "prj-0000:added": "docs/ja/projects/prj-0000/gone.md",
          "prj-0000:added-2": "docs/ja/projects/prj-0000/refs.md",
          "specdojo:kata-guide": "cli:docs/ja/specdojo/guides/kata-guide.md",
        },
      }),
    );
    const browser = await connect(server);
    for (let index = 0; index < 200; index += 1) {
      writeFixtureFile(
        join(own, `020-many/${index}.md`),
        doc(`prj-0000:many-${index}`, `Many ${index}`),
      );
    }
    await vi.waitFor(async () => expect(await siteData()).toContain("Many 199"), WAIT);
    const refs = await ownRefs();
    expect(refs).toContain("[[prj-0000:added]]");
    expect(refs).toContain("[[prj-0000:added-2]]");
    expect(refs).toContain("specdojo/guides/kata-guide.html");
    expect(browser.isClosed()).toBe(false);
    expect(
      browser.messages.filter(({ type }) => type === "full-reload" || type === "error"),
    ).toEqual([]);
    browser.close();
  }, 120_000);
});
