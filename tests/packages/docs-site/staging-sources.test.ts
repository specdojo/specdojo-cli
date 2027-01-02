import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import { createServer, type ViteDevServer } from "vite";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  KATA_STAGING_DIR_NAME,
  stageBundledKata,
} from "../../../packages/docs-site/.vitepress/kata-staging.js";
import {
  createRestartNotice,
  createStagingSource,
  onStagingSourceEvent,
  stagingSourcesSync,
} from "../../../packages/docs-site/.vitepress/staging-sources.js";

function write(filePath: string, content: string): void {
  mkdirSync(dirname(filePath), { recursive: true });
  writeFileSync(filePath, content, "utf8");
}

function tree(directory: string): Record<string, string> {
  const files = readdirSync(directory, { withFileTypes: true, recursive: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name))
    .sort();
  return Object.fromEntries(
    files.map((file) => [relative(directory, file), readFileSync(file, "utf8")]),
  );
}

describe("docs-site staging sources", () => {
  const originalPackageRoot = process.env.SPECDOJO_PACKAGE_ROOT;
  let root: string;
  let workspace: string;
  let product: string;
  let staged: string;

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), "specdojo-staging-sources-"));
    workspace = join(root, "project");
    product = join(root, "shop/docs/ja/product");
    staged = join(workspace, KATA_STAGING_DIR_NAME, "docs/ja/product/shop");
    write(join(workspace, "docs/ja/guide.md"), "# guide\n");
    write(join(product, "010-x/a.md"), "# a\n");
    // kata の複製を起こさないよう、workspace 自身を package ルートに見せる。
    process.env.SPECDOJO_PACKAGE_ROOT = workspace;
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    if (originalPackageRoot === undefined) delete process.env.SPECDOJO_PACKAGE_ROOT;
    else process.env.SPECDOJO_PACKAGE_ROOT = originalPackageRoot;
    rmSync(root, { recursive: true, force: true });
  });

  const stage = () =>
    stageBundledKata(workspace, { productRepos: [{ name: "shop", root: join(root, "shop") }] });

  it("利用側の docs と宣言したリポジトリを、別々の元として返す", () => {
    expect(stage().sources.map((source) => source.sourceDir)).toEqual([
      join(workspace, "docs"),
      product,
    ]);
    const projects = stageBundledKata(workspace, {
      productRepos: [{ name: "shop", root: join(root, "shop") }],
      scope: "projects",
    });
    expect(projects.sources).toHaveLength(1);
  });

  it("編集・追加・削除・入口のページを、起動時の写しと同じ結果にする", () => {
    const source = stage().sources[1]!;
    const sync = (file: string): void => source.syncFile(join(product, file));
    const entryPage = readFileSync(join(staged, "index.md"), "utf8");

    write(join(product, "010-x/a.md"), "# edited\n");
    write(join(product, "020-y/b.md"), "# b\n");
    write(join(product, "index.md"), "# own index\n");
    write(join(product, "020-y/b.yaml"), "a: 1\n");
    for (const file of ["010-x/a.md", "020-y/b.md", "index.md", "020-y/b.yaml"]) sync(file);
    const synced = tree(staged);
    expect(synced["010-x/a.md"]).toBe("# edited\n");
    expect(synced["index.md"]).toBe("# own index\n");
    stage();
    expect(synced).toEqual(tree(staged));

    for (const file of ["020-y/b.md", "020-y/b.yaml", "index.md"]) {
      rmSync(join(product, file));
      sync(file);
    }
    const removed = tree(staged);
    expect(removed).toEqual({ "010-x/a.md": "# edited\n", "index.md": entryPage });
    stage();
    expect(removed).toEqual(tree(staged));
  });

  it("起動時に写さないドットのファイル・node_modules・リンクは写さない", () => {
    const source = stage().sources[1]!;
    const before = tree(staged);
    write(join(root, "outside/c.md"), "# outside\n");
    for (const file of [".a.md.swp", ".locks/owner.json", "node_modules/p/readme.md"]) {
      write(join(product, file), "x");
      expect(source.accepts(join(product, file))).toBe(false);
      source.syncFile(join(product, file));
    }
    symlinkSync(join(root, "outside/c.md"), join(product, "link.md"));
    symlinkSync(join(root, "outside"), join(product, "linked"));
    source.syncFile(join(product, "link.md"));
    source.syncFile(join(product, "linked/c.md"));
    source.syncFile(join(root, "outside/c.md"));

    expect(tree(staged)).toEqual(before);
    stage();
    expect(tree(staged)).toEqual(before);
  });

  it("写す前に消えたファイルで止まらず、元のフォルダには何も書き込まない", () => {
    const source = stage().sources[1]!;
    const before = tree(product);
    expect(() => source.syncFile(join(product, "gone/never.md"))).not.toThrow();
    expect(() => source.syncFile(join(product, "index.md"))).not.toThrow();
    expect(tree(product)).toEqual(before);
  });

  it("dev の途中で利用側に同じ場所ができたら、利用側を上書きしない", () => {
    const source = stage().sources[1]!;
    write(join(workspace, "docs/ja/product/shop/010-x/a.md"), "# own\n");
    write(join(product, "010-x/a.md"), "# product\n");
    source.syncFile(join(product, "010-x/a.md"));
    expect(readFileSync(join(staged, "010-x/a.md"), "utf8")).toBe("# a\n");
  });

  describe("restart notice", () => {
    const page = (id: string, title: string, body = ""): string =>
      `---\nspecdojo:\n  id: ${id}\n---\n\n# ${title}\n${body}`;

    it("追加・削除・表示名や id の変更だけを、まとめて 1 回示す", () => {
      vi.useFakeTimers();
      const log = vi.fn();
      const source = createStagingSource({
        sourceDir: product,
        destinationDir: staged,
        beforeSync: createRestartNotice(join(workspace, KATA_STAGING_DIR_NAME), log),
      });
      const put = (file: string, content: string): void => {
        write(join(product, file), content);
        source.syncFile(join(product, file));
      };
      write(join(staged, "a.md"), page("a", "A"));

      // 本文だけの変更と、書き込み途中の空のファイルでは示さない。
      put("a.md", "");
      put("a.md", page("a", "A", "body\n"));
      vi.runAllTimers();
      expect(log).not.toHaveBeenCalled();

      put("a.md", page("a2", "A"));
      put("b.md", page("b", "B"));
      put("c.yaml", "a: 1\n");
      vi.runAllTimers();
      expect(log).toHaveBeenCalledOnce();
      expect(log.mock.calls[0]![0]).toMatch(
        /docs\/ja\/product\/shop\/a\.md, docs\/ja\/product\/shop\/b\.md: .*restart dev/,
      );

      // 同じ変更を繰り返し示さず、起動時の状態へ戻ったページは示さない。
      put("a.md", page("a2", "A", "more\n"));
      rmSync(join(product, "b.md"));
      source.syncFile(join(product, "b.md"));
      vi.runAllTimers();
      expect(log).toHaveBeenCalledOnce();
    });
  });

  describe("with a Vite server", () => {
    let server: ViteDevServer | undefined;
    afterEach(async () => {
      await server?.close();
      server = undefined;
    });

    it("複数の元のフォルダの編集・追加・削除を、起動し直さずに写す", async () => {
      const result = stage();
      server = await createServer({
        configFile: false,
        logLevel: "silent",
        root: result.stagingRoot,
        server: { middlewareMode: true, ws: false },
        optimizeDeps: { noDiscovery: true },
        // docs-site とルートで Vite の版が違うため、型は合わせず実物の監視だけを使う。
        plugins: [stagingSourcesSync(result.sources) as never],
      });
      const { watcher } = server;
      await vi.waitFor(() => {
        const watched = watcher.getWatched();
        expect(watched[join(product, "010-x")]).toContain("a.md");
        expect(watched[join(workspace, "docs/ja")]).toContain("guide.md");
      }, 10_000);
      const own = join(result.stagingRoot, "docs/ja/guide.md");

      write(join(product, "010-x/a.md"), "# edited\n");
      write(join(product, "030-z/new.md"), "# new\n");
      write(join(workspace, "docs/ja/guide.md"), "# own edited\n");
      await vi.waitFor(() => {
        expect(readFileSync(join(staged, "010-x/a.md"), "utf8")).toBe("# edited\n");
        expect(readFileSync(join(staged, "030-z/new.md"), "utf8")).toBe("# new\n");
        expect(readFileSync(own, "utf8")).toBe("# own edited\n");
      }, 10_000);

      rmSync(join(product, "010-x/a.md"));
      await vi.waitFor(() => expect(existsSync(join(staged, "010-x/a.md"))).toBe(false), 10_000);
    }, 40_000);

    it("元の文書は VitePress に読ませず、読む前に消えた写しは空として扱う", async () => {
      const plugin = stagingSourcesSync(stage().sources);
      const hook = plugin.handleHotUpdate;
      if (typeof hook !== "object") throw new Error("handleHotUpdate hook missing");
      const missing = vi.fn(() =>
        Promise.reject(Object.assign(new Error("gone"), { code: "ENOENT" })),
      );
      const run = async (file: string): Promise<string> => {
        const context = { file, read: missing } as unknown as Parameters<typeof hook.handler>[0];
        await hook.handler.call({} as never, context);
        return context.read();
      };
      expect(await run(join(product, "010-x/a.md"))).toBe("");
      expect(missing).not.toHaveBeenCalled();
      expect(await run(join(staged, "010-x/a.md"))).toBe("");
      expect(missing).toHaveBeenCalledOnce();
    });

    it("1 件の失敗を端末に示し、ほかのファイルの処理を続ける", () => {
      const listeners: Record<string, (file: string) => void> = {};
      const error = vi.fn();
      const fake = {
        config: { logger: { error } },
        watcher: {
          add: vi.fn(),
          on: (event: string, listener: (file: string) => void) => (listeners[event] = listener),
        },
      } as unknown as Parameters<typeof onStagingSourceEvent>[0];
      const handled: string[] = [];
      onStagingSourceEvent(fake, stage().sources, (file) => {
        if (file.endsWith("bad.md")) throw new Error("EACCES");
        handled.push(file);
      });
      expect(() => listeners.change!(join(product, "bad.md"))).not.toThrow();
      listeners.change!(join(product, "good.md"));
      expect(error).toHaveBeenCalledWith(expect.stringMatching(/bad\.md: EACCES/));
      expect(handled).toEqual([join(product, "good.md")]);
    });
  });
});
