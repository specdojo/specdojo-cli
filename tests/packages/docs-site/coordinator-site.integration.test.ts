import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { readFileSync, rmSync } from "node:fs";
import { createServer } from "node:net";
import { join, resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  createCoordinatorDocsFixture,
  doc,
  linkDocsSiteDependencies,
  snapshotTree,
  writeFixtureFile,
  type CoordinatorDocsFixture,
} from "../../helpers/coordinator-docs-fixture.js";

const BIN = resolve(import.meta.dirname, "../../../packages/docs-site/bin/specdojo-docs-site.js");
const MANAGED = /prj-0001|prj-0002|prj-0009|partner|shop|common|hub-prj|Stale copy/i;

function freePort(): Promise<number> {
  return new Promise((done, fail) => {
    const server = createServer();
    server.once("error", fail);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      server.close(() => done(typeof address === "object" && address ? address.port : 0));
    });
  });
}

describe("docs-site of a coordinator project", () => {
  let fixture: CoordinatorDocsFixture;
  let server: ChildProcess | undefined;
  const env = (): NodeJS.ProcessEnv => {
    const { SPECDOJO_PROJECT: _project, SPECDOJO_LOCAL_CONFIG: _local, ...rest } = process.env;
    // kata の複製と図の生成を起こさないよう、workspace 自身を package ルートに見せる。
    return { ...rest, SPECDOJO_PACKAGE_ROOT: fixture.hub };
  };

  beforeEach(() => {
    fixture = createCoordinatorDocsFixture();
    linkDocsSiteDependencies(fixture.hub);
  });
  afterEach(async () => {
    if (server && server.exitCode === null) {
      const exited = new Promise((done) => server!.once("exit", done));
      // bin は VitePress を子として起動するため、まとめて止める。
      process.kill(-server.pid!, "SIGTERM");
      await exited;
    }
    server = undefined;
    rmSync(fixture.base, { recursive: true, force: true });
  });

  it("dev で表示して編集を反映し、その後の build には管理する project を残さない", async () => {
    const before = [fixture.worktree, fixture.other].map(snapshotTree);
    const port = await freePort();
    let log = "";
    // localhost の向き先（IPv4・IPv6）は環境で変わるため、待ち受ける番地を決める。
    const address = ["--port", String(port), "--host", "127.0.0.1"];
    server = spawn(process.execPath, [BIN, "dev", fixture.hub, ...address], {
      cwd: fixture.hub,
      env: env(),
      detached: true,
      stdio: ["ignore", "pipe", "pipe"],
    });
    for (const stream of [server.stdout!, server.stderr!]) {
      stream.on("data", (chunk) => (log += String(chunk)));
    }
    const fetchPage = async (page: string): Promise<string> => {
      const response = await fetch(`http://127.0.0.1:${port}/docs/ja/${page}?import`);
      return `${response.status} ${await response.text()}`;
    };
    await vi.waitFor(
      async () => expect(await fetchPage("projects/prj-0000/prj-overview.md")).toMatch(/^200/),
      {
        timeout: 60_000,
        interval: 500,
      },
    );
    expect(log).toContain('skip managed project "missing"');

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

    const build = spawnSync(process.execPath, [BIN, "build", fixture.hub], {
      cwd: fixture.hub,
      env: env(),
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
