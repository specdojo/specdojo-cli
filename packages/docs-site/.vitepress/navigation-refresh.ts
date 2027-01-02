import { readFileSync } from "node:fs";
import * as path from "node:path";
import type { Plugin, ViteDevServer } from "vite";
import type { DisplayedDocs } from "./displayed-docs.js";
import { relativeWithin } from "./staging-sources.js";

// dev の間に文書の追加・削除や表示名・id の変更があったら、サイドバーと [[id]] の索引を作り直し、次に
// 画面を読み込んだときに最新を渡す。サーバーは作り直さず、画面の接続も切らない。

// VitePress がサイト設定（サイドバーを含む）を画面へ渡す仮想のモジュール。
const SITE_DATA_ID = "/@siteData";

const WAIT_MS = 300;
// 変更が続く間も、この間隔では作り直す。作り直しに時間がかかるときは、画面の応答を優先して広げる。
const MAX_WAIT_MS = 2000;
const DURATION_FACTOR = 5;
const RETRY_MS = 1000;
const MAX_RETRIES = 3;

export type NavigationRefreshOptions = {
  stagingRoot: string;
  displayedDocs: DisplayedDocs;
  // サイドバーと索引を作り直す。失敗したら投げ、前の内容を保つ。
  refresh: () => void;
  // 文書の索引のファイル（絶対パス）。
  indexFiles: readonly string[];
  // 起動時にだけ読む設定のファイル（絶対パス）。変わったら起動し直しを案内する。
  settingsFiles: readonly string[];
};

function readText(file: string): string | undefined {
  try {
    return readFileSync(file, "utf8");
  } catch {
    return undefined;
  }
}

// 索引のうち、画面に出す文書の部分。実行の記録は増え続けるため除く。
function indexKey(file: string): string | undefined {
  const content = readText(file);
  if (content === undefined) return undefined;
  try {
    const { entries } = JSON.parse(content) as { entries?: Record<string, unknown> };
    return JSON.stringify(
      Object.entries(entries ?? {}).filter(
        ([, entry]) => typeof entry === "string" && !/(^|\/)execution\//.test(entry),
      ),
    );
  } catch {
    return content;
  }
}

function invalidateRenderedPages(server: ViteDevServer, stagingRoot: string): void {
  const stale = [...server.moduleGraph.idToModuleMap.values()].filter(
    (module) =>
      module.id === SITE_DATA_ID ||
      (module.file?.endsWith(".md") && relativeWithin(stagingRoot, module.file)),
  );
  for (const module of stale) server.moduleGraph.invalidateModule(module);
}

type FileListener = (file: string) => unknown;

// VitePress は .md の増減を 1 件知るたびに全ページを探し直すため、続けて増えると画面への応答が止まる。
// 探している間に届いた分は、終わった後の 1 回にまとめる。全ページを見るため、渡すのは最後の 1 件でよい。
// 元の文書はページではないため渡さない。VitePress の作りが変わって見つからないときは、何も変えない。
function coalescePageResolution(server: ViteDevServer, stagingRoot: string): void {
  let isRunning = false;
  let next: (() => unknown) | undefined;
  const run = async (): Promise<void> => {
    isRunning = true;
    try {
      while (next) {
        const resolvePages = next;
        next = undefined;
        await resolvePages();
      }
    } catch (error) {
      server.config.logger.error(`[docs-sync] failed to list pages: ${String(error)}`);
    } finally {
      isRunning = false;
    }
  };
  for (const event of ["add", "unlink"] as const) {
    for (const listener of server.watcher.listeners(event) as FileListener[]) {
      if (listener.name !== "bound onFileAddDelete") continue;
      server.watcher.off(event, listener);
      server.watcher.on(event, (file) => {
        if (!file.endsWith(".md")) return void listener(file);
        if (relativeWithin(stagingRoot, file) === undefined) return;
        next = () => listener(file);
        if (!isRunning) void run();
      });
    }
  }
}

export function navigationRefresh(options: NavigationRefreshOptions): Plugin {
  const { stagingRoot, displayedDocs } = options;
  return {
    name: "navigation-refresh",
    configureServer(server) {
      coalescePageResolution(server, stagingRoot);
      const { logger } = server.config;
      let timer: NodeJS.Timeout | undefined;
      // 反映していない最初の変更の時刻。無ければ undefined。
      let pendingSince: number | undefined;
      let maxWait = MAX_WAIT_MS;
      let retries = 0;
      let lastError: string | undefined;

      const flush = (): void => {
        if (timer) clearTimeout(timer);
        timer = undefined;
        if (pendingSince === undefined) return;
        const startedAt = performance.now();
        try {
          options.refresh();
          pendingSince = undefined;
          retries = 0;
          lastError = undefined;
          invalidateRenderedPages(server, stagingRoot);
        } catch (error) {
          // 読む途中で消えたファイルなどは、少し待てば読めることが多い。読めないままなら次の変更を待つ。
          const message = error instanceof Error ? error.message : String(error);
          if (message !== lastError) {
            logger.error(`[docs-sync] kept the previous sidebar and [[id]] links: ${message}`);
          }
          lastError = message;
          retries += 1;
          if (retries <= MAX_RETRIES) wait(RETRY_MS);
        }
        const duration = performance.now() - startedAt;
        maxWait = Math.max(MAX_WAIT_MS, duration * DURATION_FACTOR);
      };
      const wait = (delayMs: number): void => {
        if (timer) clearTimeout(timer);
        timer = setTimeout(flush, delayMs);
        timer.unref();
      };
      const schedule = (): void => {
        const now = performance.now();
        pendingSince ??= now;
        retries = 0;
        wait(Math.min(WAIT_MS, Math.max(0, pendingSince + maxWait - now)));
      };

      const indexKeys = new Map(options.indexFiles.map((file) => [file, indexKey(file)]));
      const settings = new Map(options.settingsFiles.map((file) => [file, readText(file)]));
      server.watcher.add([...indexKeys.keys(), ...settings.keys()]);
      const onChange = (changed: string): void => {
        const file = path.normalize(changed);
        const staged = relativeWithin(stagingRoot, file);
        if (staged !== undefined) {
          if (displayedDocs.update(staged.split(path.sep).join("/"))) schedule();
          return;
        }
        if (indexKeys.has(file)) {
          const key = indexKey(file);
          if (key === indexKeys.get(file)) return;
          indexKeys.set(file, key);
          schedule();
        } else if (settings.has(file)) {
          const content = readText(file);
          if (content === settings.get(file)) return;
          settings.set(file, content);
          logger.warn(
            `[docs-sync] ${file} changed: restart dev (press "r") to apply the new settings`,
          );
        }
      };
      for (const event of ["add", "change", "unlink"] as const) server.watcher.on(event, onChange);

      // まとめて待っている間や、失敗したままのときにリロードされたら、画面を返す前に反映する。
      server.middlewares.use((request, _response, next) => {
        if (request.headers.accept?.includes("text/html")) flush();
        next();
      });
    },
  };
}
