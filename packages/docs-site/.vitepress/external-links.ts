import { existsSync, readFileSync, readdirSync } from "node:fs";
import * as path from "node:path";
import { ownValue } from "./own-value.js";
import {
  SHARED_CONFIG_RELATIVE_PATH,
  readMarkdownDocId,
  resolveLocalConfigPaths,
  resolveMainWorkingTreeRoot,
  type Warn,
} from "./product-repos.js";

// 別リポジトリの project の文書を指す wikilink（PJR-66ER）。
// 書き方は project 修飾の doc id のまま（[[prj-0002:pjr-xxxx]]）とし、手元の doc index で
// 引けない id のうち、接頭辞が external_projects の project_id に一致するものを、相手の
// リポジトリの索引でファイルへ引いて、source_url を元にした URL へ置き換える。
// 設定の読み取りは CLI（src/shared/specdojo-config.ts・local-config.ts）の規則のうち、
// 解決に要る path・project_id・source_url だけを写す（product-repos と同じ方針）。

export const DOC_INDEX_RELATIVE_PATH = ".specdojo/doc-index.json";

export type ExternalProject = {
  alias: string;
  projectId: string;
  // 相手のリポジトリのルート（絶対パス）。
  root: string;
};

export type ExternalProjectLinkSource = ExternalProject & {
  // リポジトリ相対のパスを足すと文書の URL になる基点（例: ".../blob/main"）。
  sourceUrl: string;
};

export type ExternalDocLink = {
  alias: string;
  href: string;
};

const defaultWarn: Warn = (message: string) => console.warn(`[external-links] ${message}`);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readJson(filePath: string, warn: Warn): unknown {
  if (!existsSync(filePath)) return undefined;
  try {
    return JSON.parse(readFileSync(filePath, "utf8")) as unknown;
  } catch (error) {
    warn(`skip ${filePath}: ${error instanceof Error ? error.message : String(error)}`);
    return undefined;
  }
}

function asNonEmptyString(value: unknown): string | undefined {
  return typeof value === "string" && value.trim().length > 0 ? value.trim() : undefined;
}

// 共有の設定の external_projects を読み、ローカルの設定の path 差し替えと別名の追加を反映する。
export function loadExternalProjects(
  workspaceRoot: string,
  env: NodeJS.ProcessEnv = process.env,
  warn: Warn = defaultWarn,
): (ExternalProject & { sourceUrl?: string })[] {
  const shared = readJson(path.join(workspaceRoot, SHARED_CONFIG_RELATIVE_PATH), warn);
  const sharedExternal =
    isRecord(shared) && isRecord(shared.external_projects) ? shared.external_projects : {};

  const merged = new Map<string, Record<string, unknown>>();
  for (const [alias, entry] of Object.entries(sharedExternal)) {
    if (isRecord(entry)) merged.set(alias, { ...entry });
  }
  for (const localPath of resolveLocalConfigPaths(workspaceRoot, env)) {
    const local = readJson(localPath, warn);
    const localExternal =
      isRecord(local) && isRecord(local.external_projects) ? local.external_projects : {};
    for (const [alias, entry] of Object.entries(localExternal)) {
      if (!isRecord(entry)) continue;
      const isShared = Object.hasOwn(sharedExternal, alias);
      const base = merged.get(alias);
      // 共有の別名はローカルで path だけを差し替えられる（CLI と同じ）。
      if (isShared && base) base.path = entry.path ?? base.path;
      else if (base) merged.set(alias, { ...base, ...entry });
      else merged.set(alias, { ...entry });
    }
  }

  const identityRoot = resolveMainWorkingTreeRoot(workspaceRoot);
  return [...merged.keys()].sort().flatMap((alias) => {
    const entry = merged.get(alias)!;
    const repoPath = asNonEmptyString(entry.path);
    const projectId = asNonEmptyString(entry.project_id);
    if (!repoPath || !projectId) return [];
    return [
      {
        alias,
        projectId,
        root: path.resolve(identityRoot, repoPath),
        sourceUrl: asNonEmptyString(entry.source_url),
      },
    ];
  });
}

// source_url の無い別名は URL を組み立てられないため対象にしない。
export function loadExternalProjectLinkSources(
  workspaceRoot: string,
  env: NodeJS.ProcessEnv = process.env,
  warn: Warn = defaultWarn,
): ExternalProjectLinkSource[] {
  const sources: ExternalProjectLinkSource[] = [];
  for (const project of loadExternalProjects(workspaceRoot, env, warn)) {
    const { alias, projectId, root, sourceUrl } = project;
    if (!sourceUrl) continue;
    if (!/^https?:\/\//.test(sourceUrl)) {
      warn(`skip external project "${alias}": source_url must start with http:// or https://`);
      continue;
    }
    sources.push({ alias, projectId, root, sourceUrl: sourceUrl.replace(/\/+$/, "") });
  }
  return sources;
}

function readDocIndexEntries(root: string, warn: Warn): Record<string, string> | undefined {
  const index = readJson(path.join(root, DOC_INDEX_RELATIVE_PATH), warn);
  if (!isRecord(index) || !isRecord(index.entries)) return undefined;
  return Object.fromEntries(
    Object.entries(index.entries).filter(
      (entry): entry is [string, string] => typeof entry[1] === "string",
    ),
  );
}

function listMarkdownFiles(root: string): string[] {
  const files: string[] = [];
  const visit = (current: string): void => {
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      if (entry.name.startsWith(".") || entry.name === "node_modules") continue;
      const absolutePath = path.join(current, entry.name);
      if (entry.isDirectory()) visit(absolutePath);
      else if (entry.isFile() && entry.name.endsWith(".md")) files.push(absolutePath);
    }
  };
  visit(root);
  return files.sort();
}

// doc-index.json が無い場合（相手で `specdojo index build` を流していないなど）は、相手の設定の
// projects.<project_id>.base_path 配下の Markdown の frontmatter から id を集める。
function scanProjectMarkdownIds(
  source: ExternalProjectLinkSource,
  warn: Warn,
): Record<string, string> {
  const config = readJson(path.join(source.root, SHARED_CONFIG_RELATIVE_PATH), warn);
  const project =
    isRecord(config) && isRecord(config.projects) ? config.projects[source.projectId] : undefined;
  const basePath = isRecord(project) ? asNonEmptyString(project.base_path) : undefined;
  if (!basePath) {
    warn(
      `external project "${source.alias}": ${source.projectId} has no base_path in ${source.root}`,
    );
    return {};
  }
  const baseDir = path.resolve(source.root, basePath);
  if (!existsSync(baseDir)) {
    warn(`external project "${source.alias}": ${baseDir} not found`);
    return {};
  }
  const entries: Record<string, string> = {};
  for (const file of listMarkdownFiles(baseDir)) {
    const id = readMarkdownDocId(readFileSync(file, "utf8"));
    if (!id || entries[id]) continue;
    entries[id] = path.relative(source.root, file).split(path.sep).join("/");
  }
  return entries;
}

// 別リポジトリの project の文書を、描画したサイト（projects.specdojo.org など）のページへ向ける
// ときの、そのサイトの URL（PJR-2TQS）。設定しなければ今までどおり source_url（GitHub のファイル
// 表示）へ向ける。source_url は CLI の設定の「リポジトリ相対のパスを足すとファイルの URL になる
// 基点」のままにし、ここで読み替える。サイトに載らない文書（exec の plan / result・grade の作業物・
// trash/）と、ページにならない YAML の行は source_url へ向ける。
export const PROJECT_SITE_URL_ENV = "SPECDOJO_DOCS_PROJECT_SITE_URL";

export function resolveProjectSiteUrl(env: NodeJS.ProcessEnv = process.env): string | undefined {
  const raw = env[PROJECT_SITE_URL_ENV]?.trim();
  if (!raw) return undefined;
  if (!/^https?:\/\//.test(raw)) {
    throw new Error(`${PROJECT_SITE_URL_ENV} must start with http:// or https://: ${raw}`);
  }
  return raw.replace(/\/*$/, "/");
}

// docs/ 配下のリポジトリ相対のパスのうち、文書のサイトにページとして載らないもの。
// config.mts の srcExclude（EXEC_RECORD_SRC_EXCLUDE・TRASH_SRC_EXCLUDE）と同じ範囲。
function isOffSitePath(filePath: string): boolean {
  const segments = filePath.split("/");
  if (segments.includes("trash")) return true;
  if (/(^|\/)execution\/exec\/(plans|results)\//.test(filePath)) return true;
  if (/(^|\/)execution\/runs\/[^/]+\/[^/]+\/[^/]+\/(plan|result)\.md$/.test(filePath)) return true;
  return /(^|\/)execution\/grade\/generated\/runs\//.test(filePath);
}

// リポジトリ相対のパスを、描画したサイトのページの URL にする。載らないものは undefined。
// YAML は yaml-pages が同じ階層の generated/<name>.md に作る表示のページへ向ける。
export function projectSitePageUrl(siteUrl: string, filePath: string): string | undefined {
  if (!filePath.startsWith("docs/") || isOffSitePath(filePath)) return undefined;
  const withinDocs = filePath.slice("docs/".length);
  let page: string;
  if (withinDocs.endsWith(".md")) page = withinDocs;
  else if (/\.ya?ml$/.test(withinDocs)) {
    page = path.posix.join(
      path.posix.dirname(withinDocs),
      "generated",
      path.posix.basename(withinDocs).replace(/\.ya?ml$/, ".md"),
    );
  } else return undefined;
  const encoded = page.replace(/\.md$/, ".html").split("/").map(encodeURIComponent).join("/");
  return `${siteUrl.replace(/\/*$/, "/")}${encoded}`;
}

// doc index のエントリ（"docs/ja/a.yaml:42" のような行番号付きもある）を URL にする。
// projectSiteUrl があれば、サイトに載る文書はそのページへ向ける。行番号付きのエントリ（YAML の
// 中の id）はページの中の位置を指せないため、source_url の行へ向ける。
export function externalEntryHref(
  sourceUrl: string,
  entry: string,
  projectSiteUrl?: string,
): string {
  const match = entry.match(/^(.*):(\d+)$/);
  const filePath = (match ? match[1]! : entry).replace(/^\.?\/+/, "");
  if (projectSiteUrl && !match) {
    const page = projectSitePageUrl(projectSiteUrl, filePath);
    if (page) return page;
  }
  const encoded = filePath.split("/").map(encodeURIComponent).join("/");
  return `${sourceUrl}/${encoded}${match ? `#L${match[2]}` : ""}`;
}

export type CollectExternalDocLinksOptions = {
  /** resolveProjectSiteUrl の値。無ければ source_url へ向ける。 */
  projectSiteUrl?: string;
};

// 別名ごとに、相手の project の doc id（接頭辞が project_id のもの）を URL へ引く表を作る。
// 同じ文書を、接頭辞を別名に替えた id（[[<alias>:<id>]]）でも引けるようにする。手元にも同じ
// project ID がある（別のリポジトリの同じ ID の project）とき、こちらで手元と区別する（PJR-ERGC）。
// 相手のリポジトリが無い場合（CI で checkout していないなど）は警告して飛ばす。
export function collectExternalDocLinks(
  sources: readonly ExternalProjectLinkSource[],
  warn: Warn = defaultWarn,
  options: CollectExternalDocLinksOptions = {},
): Record<string, ExternalDocLink> {
  const links: Record<string, ExternalDocLink> = {};
  for (const source of sources) {
    if (!existsSync(source.root)) {
      warn(`skip external project "${source.alias}": ${source.root} not found`);
      continue;
    }
    const entries = readDocIndexEntries(source.root, warn) ?? scanProjectMarkdownIds(source, warn);
    const prefix = `${source.projectId}:`;
    for (const id of Object.keys(entries).sort()) {
      if (!id.startsWith(prefix)) continue;
      const link = {
        alias: source.alias,
        href: externalEntryHref(source.sourceUrl, entries[id]!, options.projectSiteUrl),
      };
      const aliasId = `${source.alias}:${id.slice(prefix.length)}`;
      if (aliasId !== id && !links[aliasId]) links[aliasId] = link;
      if (links[id]) {
        warn(`doc id "${id}" of "${source.alias}" is also declared by "${links[id].alias}"`);
        continue;
      }
      links[id] = link;
    }
  }
  return links;
}

// 手元の doc index と外部の project の両方にある project 修飾の id（別のリポジトリに手元と
// 同じ ID の project があるとき）を、外部の別名へ引く表にする。wikilink は手元へ引くが、どちらを
// 指したかを決められないため、書いた文書ごとに曖昧として警告する（PJR-ERGC）。
export function collectAmbiguousDocIds(
  links: Readonly<Record<string, ExternalDocLink>>,
  localIds: ReadonlySet<string>,
): Record<string, string> {
  return Object.fromEntries(
    Object.entries(links)
      .filter(([id, link]) => localIds.has(id) && !id.startsWith(`${link.alias}:`))
      .map(([id, link]) => [id, link.alias]),
  );
}

// 曖昧な id の wikilink を、文書と id の組ごとに 1 回だけ警告する。ビルドは止めない。
export function createAmbiguousWikilinkReporter(
  ambiguous: Readonly<Record<string, string>>,
  warn: Warn = defaultWarn,
): (id: string, relativePath: string | undefined) => void {
  const reported = new Set<string>();
  return (id, relativePath) => {
    const alias = ownValue(ambiguous, id);
    if (!alias) return;
    const location = relativePath ?? "(unknown)";
    const key = `${location}\n${id}`;
    if (reported.has(key)) return;
    reported.add(key);
    const localId = id.slice(id.indexOf(":") + 1);
    warn(
      `ambiguous wikilink "[[${id}]]" in ${location}: external project "${alias}" has the same id; ` +
        `linked to the local document. Write [[${alias}:${localId}]] for the external one`,
    );
  };
}

// 手元の doc index にある id は手元の文書を優先し、外部の URL の表から除く（同じリポジトリの
// wikilink の扱いを変えないため）。
export function selectExternalDocLinks(
  links: Readonly<Record<string, ExternalDocLink>>,
  localIds: ReadonlySet<string>,
): Record<string, ExternalDocLink> {
  return Object.fromEntries(Object.entries(links).filter(([id]) => !localIds.has(id)));
}

export type DocLinkTarget =
  { kind: "local" } | { kind: "external"; href: string } | { kind: "unresolved" };

// wikilink の id の解決先を決める。手元の doc index を先に引き、無い場合だけ外部の表を引く。
export function classifyDocLink(
  id: string,
  localIds: ReadonlySet<string>,
  externalLinks: Readonly<Record<string, ExternalDocLink>>,
): DocLinkTarget {
  if (localIds.has(id)) return { kind: "local" };
  const external = ownValue(externalLinks, id);
  return external ? { kind: "external", href: external.href } : { kind: "unresolved" };
}

// `<namespace>:<local id>` の形の doc id（prj-0002:pjr-xxxx など）。
export function isQualifiedDocId(id: string): boolean {
  return /^[a-z][a-z0-9-]*:[^:]/.test(id);
}

// 手元にも external_projects にも解決先のない修飾付きの wikilink を、文書と id の組ごとに
// 1 回だけ警告する。ビルドは止めない。
export function createUnresolvedWikilinkReporter(
  warn: Warn = defaultWarn,
): (id: string, relativePath: string | undefined) => void {
  const reported = new Set<string>();
  return (id, relativePath) => {
    if (!isQualifiedDocId(id)) return;
    const location = relativePath ?? "(unknown)";
    const key = `${location}\n${id}`;
    if (reported.has(key)) return;
    reported.add(key);
    warn(
      `unresolved wikilink "[[${id}]]" in ${location}: not found in the local doc index nor in external_projects`,
    );
  };
}
