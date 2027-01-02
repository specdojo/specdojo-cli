import { EventEmitter } from "node:events";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  mergeDisplayedDocIndex,
  readDisplayedDocs,
} from "../../../packages/docs-site/.vitepress/displayed-docs.js";
import { navigationRefresh } from "../../../packages/docs-site/.vitepress/navigation-refresh.js";

const page = (id: string, title: string, body = ""): string =>
  `---\nspecdojo:\n  id: ${id}\n---\n\n# ${title}\n${body}`;

let base: string;
let root: string;

function put(file: string, content: string): void {
  mkdirSync(dirname(join(root, file)), { recursive: true });
  writeFileSync(join(root, file), content, "utf8");
}

beforeEach(() => {
  base = mkdtempSync(join(tmpdir(), "specdojo-navigation-"));
  root = join(base, "staging");
  put("docs/ja/a.md", page("prj:a", "A"));
});

afterEach(() => {
  vi.useRealTimers();
  rmSync(base, { recursive: true, force: true });
});

describe("displayed docs", () => {
  it("追加・削除・表示名と id の変更だけを、メニューとリンクの変化として返す", () => {
    const docs = readDisplayedDocs(root);
    put("docs/ja/a.md", page("prj:a", "A", "body\n"));
    expect(docs.update("docs/ja/a.md")).toBe(false);
    put("docs/ja/a.md", page("prj:a", "A2"));
    expect(docs.update("docs/ja/a.md")).toBe(true);
    put("docs/ja/a.md", page("prj:a2", "A2"));
    expect(docs.update("docs/ja/a.md")).toBe(true);
    expect(docs.idOf("docs/ja/a.md")).toBe("prj:a2");
    put("docs/ja/b.md", page("prj:b", "B"));
    expect(docs.update("docs/ja/b.md")).toBe(true);
    expect(docs.markdownUnder("docs/ja")).toEqual(["docs/ja/a.md", "docs/ja/b.md"]);
    rmSync(join(root, "docs/ja/b.md"));
    expect(docs.update("docs/ja/b.md")).toBe(true);
    expect(docs.has("docs/ja/b.md")).toBe(false);
  });

  it("実行の記録の増加では、作り直しを求めない", () => {
    const docs = readDisplayedDocs(root);
    const file = "docs/ja/projects/prj-0001/execution/runs/register/PJR-0001/r1/result.md";
    put(file, page("prj-0001:result", "result"));
    expect(docs.update(file)).toBe(false);
  });

  it("古い索引より、表示する文書の id を優先する", () => {
    put("docs/en/a.md", page("prj:a", "A en"));
    put("docs/ja/specdojo/guides/g.md", page("specdojo:g", "G"));
    put("docs/ja/specdojo/samples/s.md", page("prj-9999:sample", "S"));
    const merged = mergeDisplayedDocIndex(
      {
        "prj:old": "docs/ja/a.md",
        "prj:gone": "docs/ja/gone.md",
        "prj:run": "docs/ja/projects/prj-0001/execution/runs/register/PJR-0001/r1/result.md",
      },
      readDisplayedDocs(root),
    );
    expect(merged["prj:a"]).toBe("docs/ja/a.md");
    expect(merged["specdojo:g"]).toBe("docs/ja/specdojo/guides/g.md");
    expect(merged["prj:run"]).toBeDefined();
    for (const id of ["prj:old", "prj:gone", "prj-9999:sample"]) expect(merged[id]).toBeUndefined();
  });
});

describe("navigation refresh", () => {
  function start(refresh: () => void, onFileAddDelete?: (file: string) => unknown) {
    const watcher = Object.assign(new EventEmitter(), { add: vi.fn() });
    if (onFileAddDelete) {
      Object.defineProperty(onFileAddDelete, "name", { value: "bound onFileAddDelete" });
      watcher.on("add", onFileAddDelete);
    }
    const logger = { error: vi.fn(), warn: vi.fn() };
    const siteData = { id: "/@siteData", file: "/@siteData" };
    const invalidateModule = vi.fn();
    let middleware: ((request: unknown, response: unknown, next: () => void) => void) | undefined;
    const server = {
      config: { logger },
      watcher,
      moduleGraph: { idToModuleMap: new Map([["/@siteData", siteData]]), invalidateModule },
      middlewares: { use: (handler: typeof middleware) => (middleware = handler) },
    };
    const settingsFile = join(base, "config.json");
    const plugin = navigationRefresh({
      stagingRoot: root,
      displayedDocs: readDisplayedDocs(root),
      refresh,
      indexFiles: [join(base, "doc-index.json")],
      settingsFiles: [settingsFile],
    });
    (plugin.configureServer as (server: unknown) => void)(server);
    return {
      logger,
      invalidateModule,
      siteData,
      emit: (file: string) => watcher.emit("add", join(root, file)),
      changeSettings: () => {
        writeFileSync(settingsFile, '{"repos":[]}', "utf8");
        watcher.emit("change", settingsFile);
      },
      reload: () => middleware!({ headers: { accept: "text/html" } }, {}, () => undefined),
    };
  }

  beforeEach(() => void vi.useFakeTimers());

  it("続けて届いた変更を 1 回にまとめ、本文だけの変更では作り直さない", () => {
    const refresh = vi.fn();
    const site = start(refresh);
    put("docs/ja/a.md", page("prj:a", "A", "body\n"));
    site.emit("docs/ja/a.md");
    vi.runAllTimers();
    expect(refresh).not.toHaveBeenCalled();
    for (let index = 0; index < 50; index += 1) {
      put(`docs/ja/n${index}.md`, page(`prj:n${index}`, "N"));
      site.emit(`docs/ja/n${index}.md`);
    }
    vi.runAllTimers();
    expect(refresh).toHaveBeenCalledOnce();
    expect(site.invalidateModule).toHaveBeenCalledWith(site.siteData);
    expect(site.logger.warn).not.toHaveBeenCalled();
  });

  it("待っている間にリロードされたら、画面を返す前に反映する", () => {
    const refresh = vi.fn();
    const site = start(refresh);
    site.reload();
    expect(refresh).not.toHaveBeenCalled();
    put("docs/ja/b.md", page("prj:b", "B"));
    site.emit("docs/ja/b.md");
    site.reload();
    expect(refresh).toHaveBeenCalledOnce();
  });

  it("作り直しに失敗したら前の内容を保ち、読めるようになったら反映する", () => {
    let broken = true;
    const site = start(() => {
      if (broken) throw new Error("EACCES: b.md");
    });
    put("docs/ja/b.md", page("prj:b", "B"));
    expect(() => site.emit("docs/ja/b.md")).not.toThrow();
    vi.runAllTimers();
    expect(site.logger.error).toHaveBeenCalledOnce();
    expect(site.invalidateModule).not.toHaveBeenCalled();
    broken = false;
    site.reload();
    expect(site.invalidateModule).toHaveBeenCalledOnce();
  });

  it("設定の変更だけは起動し直しを案内する", () => {
    const refresh = vi.fn();
    const site = start(refresh);
    site.changeSettings();
    site.changeSettings();
    vi.runAllTimers();
    expect(site.logger.warn).toHaveBeenCalledOnce();
    expect(site.logger.warn.mock.calls[0]![0]).toMatch(/config\.json changed: restart dev/);
    expect(refresh).not.toHaveBeenCalled();
  });

  it("VitePress のページの探し直しを、続く追加の間はまとめる", async () => {
    vi.useRealTimers();
    let finish = (): void => undefined;
    const resolvePages = vi.fn((_file: string) => new Promise<void>((done) => (finish = done)));
    const site = start(vi.fn(), resolvePages);
    for (let index = 0; index < 20; index += 1) site.emit(`docs/ja/n${index}.md`);
    expect(resolvePages).toHaveBeenCalledOnce();
    finish();
    await vi.waitFor(() => expect(resolvePages).toHaveBeenCalledTimes(2));
    expect(resolvePages).toHaveBeenLastCalledWith(join(root, "docs/ja/n19.md"));
    finish();
  });
});
