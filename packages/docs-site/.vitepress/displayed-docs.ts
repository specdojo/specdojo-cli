import { readFileSync, readdirSync } from "node:fs";
import * as path from "node:path";
import { isExecPlanLink, isExecResultLink, isRunRecordPath } from "./exec-record-paths.js";
import { ownValue } from "./own-value.js";
import { readMarkdownDocId } from "./product-repos.js";
import { isTrashedSitePath } from "./trash-paths.js";
import { isYamlViewerPage } from "./yaml-viewer-page.js";

// dev で画面に出している文書（閲覧用ツリーの Markdown と YAML）の一覧。サイドバーと [[id]] の解決に
// 使う部分だけを覚え、変わったファイルだけを読み直す。パスは閲覧用ツリーからの相対（"docs/ja/..."）。

type DisplayedDoc = {
  id: string | undefined;
  // サイドバーの項目・表示名と [[id]] の解決が変わるときだけ変わる値。
  key: string;
};

export type DisplayedDocs = {
  has: (file: string) => boolean;
  idOf: (file: string) => string | undefined;
  // dir の中の Markdown をパスの順に返す。
  markdownUnder: (dir: string) => string[];
  // ファイルを読み直し、サイドバーか [[id]] が変わる変化なら true を返す。
  update: (file: string) => boolean;
};

const DISPLAYED_FILE = /\.(?:md|ya?ml)$/;
const SPECDOJO_DIR = /^docs\/[^/]+\/specdojo\//;
// 成果物カタログのサイドバーの表示名と並びの正本（config.mts の readCatalogDomains）。
const CATALOG_INDEX_FILE = "dct-index.yaml";

function readText(file: string): string | undefined {
  try {
    return readFileSync(file, "utf8");
  } catch {
    return undefined;
  }
}

function describe(file: string, content: string): DisplayedDoc {
  // 型のメニューは、Frontmatter の rulebook・recipe・status などからも組み立てる（sidebar-kata.ts）。
  const isKata = SPECDOJO_DIR.test(file);
  if (!file.endsWith(".md")) {
    const isMenuSource = isKata || path.posix.basename(file) === CATALOG_INDEX_FILE;
    return { id: undefined, key: isMenuSource ? content : "" };
  }
  const id = readMarkdownDocId(content);
  const frontmatter = content.match(/^---\r?\n([\s\S]*?)\r?\n---/)?.[1] ?? "";
  const key = JSON.stringify([
    id,
    isKata ? frontmatter : frontmatter.match(/^(?:title|name|type):.*$/gm),
    content.match(/^#\s+.+$/m)?.[0],
    isYamlViewerPage(content),
  ]);
  return { id, key };
}

export function readDisplayedDocs(stagingRoot: string): DisplayedDocs {
  const docs = new Map<string, DisplayedDoc>();
  const read = (file: string): DisplayedDoc | undefined => {
    const content = readText(path.join(stagingRoot, file));
    return content === undefined ? undefined : describe(file, content);
  };
  const visit = (dir: string): void => {
    for (const entry of readdirSync(path.join(stagingRoot, dir), { withFileTypes: true })) {
      const file = `${dir}/${entry.name}`;
      if (entry.isDirectory()) visit(file);
      else if (entry.isFile() && DISPLAYED_FILE.test(entry.name)) {
        const doc = read(file);
        if (doc) docs.set(file, doc);
      }
    }
  };
  visit("docs");

  return {
    has: (file) => docs.has(file),
    idOf: (file) => docs.get(file)?.id,
    markdownUnder: (dir) =>
      [...docs.keys()].filter((file) => file.startsWith(`${dir}/`) && file.endsWith(".md")).sort(),
    update: (file) => {
      if (!file.startsWith("docs/") || !DISPLAYED_FILE.test(file)) return false;
      const before = docs.get(file);
      const after = read(file);
      if (after) docs.set(file, after);
      else docs.delete(file);
      // 実行の記録は増え続けるため、それだけでは作り直さない。
      return before?.key !== after?.key && !isRunRecordPath(file);
    },
  };
}

const DOC_ID_PATTERN = /^[a-z][a-z0-9:_-]+$/;

// 同じ id の文書が複数あるときに選ぶ順。通常の文書、生成したページ、旧文書の順で、日本語を先にする。
function rank(file: string): number {
  return (
    (isTrashedSitePath(file) ? 4 : 0) +
    (file.includes("/generated/") ? 2 : 0) +
    (file.startsWith("docs/en/") ? 1 : 0)
  );
}

// 索引（.specdojo/doc-index.json）のうち、画面に出している文書の部分を、今の文書から読んだ id で置き換える。
// 索引は `specdojo index build` を流すまで古く、無いこともある。画面に出さない実行の記録・旧文書と、
// YAML の中の id は索引のまま使う。excludedDirs は、別の規則で引く取り込んだ文書のフォルダ。
export function mergeDisplayedDocIndex(
  entries: Readonly<Record<string, string>>,
  docs: DisplayedDocs,
  excludedDirs: readonly string[] = [],
): Record<string, string> {
  const isCurrent = (id: string, entry: string): boolean => {
    const [, file = entry, line] = /^(.*?)(?::(\d+))?$/.exec(entry) ?? [];
    if (!file.startsWith("docs/") || isTrashedSitePath(file)) return true;
    if (file.endsWith(".md")) {
      return isExecPlanLink(file) || isExecResultLink(file) || docs.idOf(file) === id;
    }
    if (!/\.ya?ml$/.test(file) || /(^|\/)execution\//.test(file)) return true;
    if (!docs.has(file)) return false;
    const page = `${path.posix.dirname(file)}/generated/${path.posix.basename(file).replace(/\.ya?ml$/, ".md")}`;
    return line !== undefined || (docs.idOf(page) ?? id) === id;
  };
  const merged = Object.fromEntries(
    Object.entries(entries).filter(([id, entry]) => isCurrent(id, entry)),
  );
  const files = docs
    .markdownUnder("docs")
    .filter((file) => !excludedDirs.some((dir) => file.startsWith(`${dir}/`)))
    .sort((left, right) => rank(left) - rank(right));
  for (const file of files) {
    const id = docs.idOf(file);
    if (!id || !DOC_ID_PATTERN.test(id)) continue;
    // 型の文書には、記入例の id を持つものがあるため、型そのものの id だけを使う。
    if (SPECDOJO_DIR.test(file) && !id.startsWith("specdojo:")) continue;
    // 索引は、package やほかのリポジトリにある型の文書を "<repo>:docs/..." などで指すことがある。
    if (ownValue(merged, id)?.startsWith("docs/")) continue;
    merged[id] = file;
  }
  return merged;
}
