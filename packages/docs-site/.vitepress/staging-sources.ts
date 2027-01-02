import { copyFileSync, lstatSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import * as path from "node:path";
import type { HmrContext, Plugin, ViteDevServer } from "vite";
import { readMarkdownDocId } from "./product-repos.js";

// dev の間、閲覧用ツリーの元になるフォルダ（利用リポジトリの docs/、repos で宣言したリポジトリの
// docs/ja/product/ など）を監視し、変わったファイルを閲覧用ツリーへ写す。元のフォルダには書き込まない。
export type StagingSource = {
  // 監視する元のフォルダ（絶対パス）。
  sourceDir: string;
  // 閲覧用ツリーへ写す対象か。起動時の写しで除くものは false にする。
  accepts: (file: string) => boolean;
  // 元のファイルの編集・追加・削除を閲覧用ツリーへ反映する。対象外のファイルでは何もしない。
  syncFile: (file: string) => void;
};

function errorCode(error: unknown): unknown {
  return error instanceof Error && "code" in error ? error.code : undefined;
}

// 写せたら true、元のファイルが無ければ false を返す。ENOENT 以外のエラーはそのまま投げる。
export function copyUnlessMissing(source: string, destination: string): boolean {
  try {
    mkdirSync(path.dirname(destination), { recursive: true });
    copyFileSync(source, destination);
    return true;
  } catch (error) {
    if (errorCode(error) === "ENOENT") return false;
    throw error;
  }
}

function relativeWithin(directory: string, file: string): string | undefined {
  const relative = path.relative(directory, file);
  return relative === "" ||
    relative === ".." ||
    relative.startsWith(`..${path.sep}`) ||
    path.isAbsolute(relative)
    ? undefined
    : relative;
}

// 起動時の写しはシンボリックリンクを辿らないが、監視はリンクの先も通知する。途中のフォルダを含めて
// リンクでない通常のファイルだけを、写す元があるものとして扱う。
function isPlainFile(directory: string, relative: string): boolean {
  const segments = relative.split(path.sep);
  let current = directory;
  try {
    return segments.every((segment, index) => {
      current = path.join(current, segment);
      const stat = lstatSync(current);
      return index === segments.length - 1 ? stat.isFile() : stat.isDirectory();
    });
  } catch (error) {
    if (errorCode(error) === "ENOENT" || errorCode(error) === "ENOTDIR") return false;
    throw error;
  }
}

// 元のフォルダと写し先の組を 1 つ作る。
export function createStagingSource(options: {
  sourceDir: string;
  destinationDir: string;
  // 元のフォルダからの相対パスで、写す対象かを決める。省略時はすべて写す。
  accepts?: (relativePath: string) => boolean;
  // 元のファイルが無いときに写し先へ置く内容（自動で用意する入口のページなど）。無ければ写し先を消す。
  fallback?: (relativePath: string) => string | undefined;
  // 写し先を変える直前に、そのパスで呼ぶ。
  beforeSync?: (destination: string) => void;
}): StagingSource {
  const acceptedPath = (file: string): string | undefined => {
    const relative = relativeWithin(options.sourceDir, file);
    return relative !== undefined && (options.accepts?.(relative) ?? true) ? relative : undefined;
  };
  return {
    sourceDir: options.sourceDir,
    accepts: (file) => acceptedPath(file) !== undefined,
    syncFile(file) {
      const relative = acceptedPath(file);
      if (relative === undefined) return;
      const destination = path.join(options.destinationDir, relative);
      options.beforeSync?.(destination);
      // 確かめてから写す間にも消えうるため、写せなかったときも消えたものとして扱う。
      if (isPlainFile(options.sourceDir, relative) && copyUnlessMissing(file, destination)) return;
      const content = options.fallback?.(relative);
      if (content === undefined) {
        rmSync(destination, { force: true });
        return;
      }
      mkdirSync(path.dirname(destination), { recursive: true });
      writeFileSync(destination, content, "utf8");
    },
  };
}

// サイドバーの項目・表示名と [[id]] の解決に使う部分。ページが無ければ undefined。
function navigationKey(file: string): string | undefined {
  let content: string;
  try {
    content = readFileSync(file, "utf8");
  } catch {
    return undefined;
  }
  const frontmatter = content.match(/^---\r?\n([\s\S]*?)\r?\n---/)?.[1] ?? "";
  return JSON.stringify([
    readMarkdownDocId(content),
    frontmatter.match(/^(?:title|name):.*$/gm),
    content.match(/^#\s+.+$/m)?.[0],
  ]);
}

// サイドバーと [[id]] の索引は設定の読み込み時に作るため、ページの追加・削除と、表示名・id の変更は
// dev を起動し直すまで反映されない。自動では起動し直さず、端末にそう示す。
// 戻り値は、閲覧用ツリーのファイルを変える直前に呼ぶ。まとまった変更は 1 回にまとめて示す。
export function createRestartNotice(
  stagingRoot: string,
  log: (message: string) => void = console.warn,
  delayMs = 1000,
): (destination: string) => void {
  const pages = new Map<string, { atStart: string | undefined; noticed: string | undefined }>();
  let timer: NodeJS.Timeout | undefined;
  const flush = (): void => {
    const changed: string[] = [];
    for (const [file, page] of pages) {
      const current = navigationKey(file);
      if (current !== page.atStart && current !== page.noticed) {
        changed.push(path.relative(stagingRoot, file).split(path.sep).join("/"));
      }
      page.noticed = current;
    }
    if (changed.length === 0) return;
    const shown = changed.slice(0, 3).join(", ");
    const rest = changed.length > 3 ? `, and ${changed.length - 3} more` : "";
    log(
      `[docs-sync] ${shown}${rest}: page added, removed, or its title or id changed. ` +
        `The page itself is up to date; restart dev (press "r") to update the sidebar and [[id]] links.`,
    );
  };
  return (destination) => {
    if (!destination.endsWith(".md")) return;
    if (!pages.has(destination)) {
      const atStart = navigationKey(destination);
      pages.set(destination, { atStart, noticed: atStart });
    }
    if (timer) clearTimeout(timer);
    timer = setTimeout(flush, delayMs);
    timer.unref();
  };
}

// 元のフォルダで起きた、写す対象のファイルの編集・追加・削除ごとに handler を呼ぶ。
// handler の失敗（読めないファイルなど）は端末に示し、dev を止めない。
export function onStagingSourceEvent(
  server: ViteDevServer,
  sources: readonly StagingSource[],
  handler: (file: string, source: StagingSource) => void,
): void {
  for (const source of sources) server.watcher.add(source.sourceDir);
  for (const event of ["add", "change", "unlink"] as const) {
    server.watcher.on(event, (file) => {
      for (const source of sources) {
        if (!source.accepts(file)) continue;
        try {
          handler(file, source);
        } catch (error) {
          server.config.logger.error(
            `[docs-sync] ${file}: ${error instanceof Error ? error.message : String(error)}`,
          );
        }
      }
    });
  }
}

// 元の文書の変更を閲覧用ツリーへ写し、以後は閲覧用ツリーの変更として VitePress の HMR に任せる。
// 図を作る plugin は写した後の文書を読むため、それらより前に置く。
export function stagingSourcesSync(sources: readonly StagingSource[]): Plugin {
  return {
    name: "staging-sources-sync",
    configureServer(server) {
      onStagingSourceEvent(server, sources, (file, source) => source.syncFile(file));
    },
    handleHotUpdate: {
      order: "pre",
      // VitePress は監視する .md をすべて読んで描画する。元の文書はページではないため読ませず、
      // 読む前に消えたファイルも、ブラウザへエラーを出さずに続ける。
      handler(context: HmrContext) {
        if (sources.some((source) => relativeWithin(source.sourceDir, context.file))) {
          context.read = () => "";
          return;
        }
        const read = context.read;
        context.read = async () => {
          try {
            return await read();
          } catch (error) {
            if (errorCode(error) === "ENOENT") return "";
            throw error;
          }
        };
      },
    },
  };
}
