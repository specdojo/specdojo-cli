import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import * as path from "node:path";
import { ownValue } from "./own-value.js";
import { PRODUCT_DOCS_RELATIVE_DIR, readMarkdownDocId } from "./product-repos.js";
import type { ProductRepo, Warn } from "./product-repos.js";
import type { ExternalDocLink } from "./external-links.js";

// 文書サイトに載せる範囲（PJR-56GF）。
//
// 既定（all）は今までどおり、利用リポジトリの docs/ に package の SpecDojo の文書と、repos で
// 宣言したプロダクトのリポジトリの docs/ja/product/ を重ねて載せる（docs.specdojo.org）。
// `SPECDOJO_DOCS_SCOPE=projects` では project の文書（docs/<locale>/projects/）だけを載せ、
// SpecDojo の文書とプロダクトの文書は載せない。そこへの wikilink と Markdown のリンクは、
// 製品の文書のサイト（`SPECDOJO_DOCS_PRODUCT_SITE_URL`、既定は docs.specdojo.org）か、
// `SPECDOJO_DOCS_PRODUCT_LINKS` で宣言したリポジトリの URL へ向ける。宣言していない
// リポジトリ（private のものなど）の文書へはリンクを作らない。

export type SiteScope = "all" | "projects";

// プロダクトのリポジトリの文書をどこへ向けるか。
// - site: 製品の文書のサイトの /ja/product/... に載っている（docs.specdojo.org の cli など）。
// - source: リポジトリのファイル表示の URL（".../blob/<branch>"）にリポジトリ相対のパスを足す。
export type ProductLinkTarget = { kind: "site" } | { kind: "source"; url: string };

export type SiteScopeConfig = {
  scope: SiteScope;
  /** 製品の文書のサイトの URL（末尾は "/"）。 */
  productSiteUrl: string;
  /** リポジトリ名ごとのリンク先。宣言の無いリポジトリへはリンクしない。 */
  productLinks: Readonly<Record<string, ProductLinkTarget>>;
  /**
   * 製品の文書のサイトにページの無い SpecDojo の文書の正本（".../blob/<branch>"）。
   * package の中のパス（docs/ja/specdojo/...）を足して URL にする。
   */
  specdojoSourceUrl: string;
};

export const DEFAULT_PRODUCT_SITE_URL = "https://docs.specdojo.org/";
export const DEFAULT_SPECDOJO_SOURCE_URL = "https://github.com/specdojo/specdojo-cli/blob/main";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function normalizeUrl(value: string, name: string): string {
  const trimmed = value.trim();
  if (!/^https?:\/\//.test(trimmed)) {
    throw new Error(`${name} must start with http:// or https://: ${value}`);
  }
  return trimmed;
}

function parseProductLinks(raw: string | undefined): Record<string, ProductLinkTarget> {
  if (!raw || raw.trim() === "") return {};
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (error) {
    throw new Error(
      `SPECDOJO_DOCS_PRODUCT_LINKS must be a JSON object: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
  if (!isRecord(parsed)) throw new Error("SPECDOJO_DOCS_PRODUCT_LINKS must be a JSON object");
  const links: Record<string, ProductLinkTarget> = {};
  for (const [name, value] of Object.entries(parsed)) {
    if (value === "site") {
      links[name] = { kind: "site" };
    } else if (typeof value === "string") {
      links[name] = {
        kind: "source",
        url: normalizeUrl(value, `SPECDOJO_DOCS_PRODUCT_LINKS.${name}`).replace(/\/+$/, ""),
      };
    } else {
      throw new Error(
        `SPECDOJO_DOCS_PRODUCT_LINKS.${name} must be "site" or a URL of the repository files`,
      );
    }
  }
  return links;
}

export function resolveSiteScope(env: NodeJS.ProcessEnv = process.env): SiteScopeConfig {
  const rawScope = env.SPECDOJO_DOCS_SCOPE?.trim();
  if (rawScope && rawScope !== "all" && rawScope !== "projects") {
    throw new Error(`SPECDOJO_DOCS_SCOPE must be "all" or "projects": ${rawScope}`);
  }
  const rawSiteUrl = env.SPECDOJO_DOCS_PRODUCT_SITE_URL?.trim();
  const productSiteUrl = rawSiteUrl
    ? normalizeUrl(rawSiteUrl, "SPECDOJO_DOCS_PRODUCT_SITE_URL").replace(/\/*$/, "/")
    : DEFAULT_PRODUCT_SITE_URL;
  const rawSpecdojoSourceUrl = env.SPECDOJO_DOCS_SPECDOJO_SOURCE_URL?.trim();
  return {
    scope: rawScope === "projects" ? "projects" : "all",
    productSiteUrl,
    productLinks: parseProductLinks(env.SPECDOJO_DOCS_PRODUCT_LINKS),
    specdojoSourceUrl: rawSpecdojoSourceUrl
      ? normalizeUrl(rawSpecdojoSourceUrl, "SPECDOJO_DOCS_SPECDOJO_SOURCE_URL").replace(/\/+$/, "")
      : DEFAULT_SPECDOJO_SOURCE_URL,
  };
}

// workspace 相対（"docs/ja/projects/..."）または docs 相対（"ja/projects/..."）のパスが
// project の文書かどうか。
export function isProjectsScopePath(relativePath: string): boolean {
  const normalized = relativePath.replace(/\\/g, "/").replace(/^\.\//, "");
  const withinDocs = normalized.startsWith("docs/") ? normalized.slice(5) : normalized;
  return /^[a-z]{2}(?:-[A-Za-z]+)?\/projects\//.test(withinDocs);
}

// projects の範囲で閲覧用ツリーへ写す workspace の文書（"docs/..." の相対パス）。
// project の文書と、サイトの入口（docs/index.md・docs/<locale>/index.md）だけを写す。
export function isProjectsScopeStagedFile(relativeToWorkspace: string): boolean {
  const normalized = relativeToWorkspace.replace(/\\/g, "/");
  if (normalized === "docs/index.md") return true;
  if (/^docs\/[a-z]{2}(?:-[A-Za-z]+)?\/index\.md$/.test(normalized)) return true;
  return isProjectsScopePath(normalized);
}

function stripEntryLineSuffix(entry: string): string {
  const match = entry.match(/^(.*):(\d+)$/);
  return match ? match[1]! : entry;
}

// projects の範囲では、doc index のうち project の文書を指すものだけを手元の文書として扱う。
// SpecDojo の文書（package の中や "<repo>:docs/ja/specdojo/..."）とプロダクトの文書は外へ向ける。
export function selectProjectsScopeDocIndex(
  entries: Readonly<Record<string, string>>,
): Record<string, string> {
  return Object.fromEntries(
    Object.entries(entries).filter(([, entry]) => isProjectsScopePath(stripEntryLineSuffix(entry))),
  );
}

// 製品の文書のサイトのページの URL。"ja/specdojo/a.md" → "<site>/ja/specdojo/a.html"。
// YAML は yaml-pages が同じ階層の generated/<name>.md に作る表示のページへ向ける。
export function productSitePageUrl(siteUrl: string, docsRelativePath: string): string {
  const normalized = docsRelativePath.replace(/\\/g, "/").replace(/^docs\//, "");
  const page = /\.ya?ml$/.test(normalized)
    ? path.posix.join(
        path.posix.dirname(normalized),
        "generated",
        path.posix.basename(normalized).replace(/\.ya?ml$/, ".md"),
      )
    : normalized;
  const encoded = page.replace(/\.md$/, ".html").split("/").map(encodeURIComponent).join("/");
  return `${siteUrl.replace(/\/*$/, "/")}${encoded}`;
}

function sourceFileUrl(sourceUrl: string, repositoryPath: string): string {
  const encoded = repositoryPath.split("/").map(encodeURIComponent).join("/");
  return `${sourceUrl.replace(/\/+$/, "")}/${encoded}`;
}

const DOC_ID_PATTERN = /^[a-z][a-z0-9:_-]+$/;
const SPECDOJO_DOCS_RELATIVE_DIR = "docs/ja/specdojo";

function listDocFiles(root: string): string[] {
  if (!existsSync(root) || !statSync(root).isDirectory()) return [];
  const files: string[] = [];
  const visit = (current: string): void => {
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      if (entry.name.startsWith(".") || entry.name === "node_modules") continue;
      const absolutePath = path.join(current, entry.name);
      if (entry.isDirectory()) visit(absolutePath);
      else if (entry.isFile() && /\.(?:md|ya?ml)$/.test(entry.name)) files.push(absolutePath);
    }
  };
  visit(root);
  return files.sort();
}

// Markdown は frontmatter の id、YAML はトップレベルの id を読む。トップレベルに無い YAML は、
// OpenAPI / AsyncAPI 形式（ifx-* など）がメタ情報を置く x-spec-meta の id を読む
// （yaml-pages の deriveMeta と同じ順）。
export function readDocFileId(filePath: string): string | undefined {
  let content: string;
  try {
    content = readFileSync(filePath, "utf8");
  } catch {
    return undefined;
  }
  if (filePath.endsWith(".md")) return readMarkdownDocId(content);
  const unquote = (value: string | undefined): string | undefined =>
    value?.replace(/^["']|["']$/g, "").trim() || undefined;
  const topId = unquote(content.match(/^id:\s*(.+?)\s*$/m)?.[1]);
  if (topId) return topId;
  const specMeta = content.match(/^x-spec-meta:\s*\r?\n((?:(?:[ \t]+.*)?(?:\r?\n|$))+)/m)?.[1];
  return unquote(specMeta?.match(/^[ \t]+id:\s*(.+?)\s*$/m)?.[1]);
}

export type ProductScopeLinkInput = {
  config: SiteScopeConfig;
  /** SpecDojo の文書の参照元 package のルート（node_modules/specdojo）。 */
  packageRoot: string | undefined;
  /** repos で宣言したプロダクトのリポジトリ。 */
  productRepos: readonly ProductRepo[];
  /**
   * project id ごとの repos のリポジトリ名（loadProjectRepoNames）。同じ id が複数のリポジトリに
   * あるときに、リンクを書いた文書の project のものを選ぶ。古い project 修飾の id の判定にも使う。
   */
  projectRepoNames?: Readonly<Record<string, readonly string[]>>;
};

export type ProductScopeLinkResolver = {
  /** 文書に依らず決まる id → URL の表（frontmatter のリンクと外の URL の表に使う）。 */
  links: Record<string, ExternalDocLink>;
  /**
   * 表で引けない wikilink の id を、リンクを書いた文書（docs 相対のパス）に応じて解決する。
   * - 同じ id が複数のリポジトリにある: 文書の project が repos に宣言したリポジトリを優先する。
   * - project 修飾の id（[[prj-0001:cdfd-overview]]）: project の文書に無いときに、プロダクトの
   *   文書の同じ id へ向ける（分割の前に project の中にあった製品の文書への古い参照）。
   * 決まらないときは warn が真なら警告し、undefined を返す。
   */
  resolve(
    id: string,
    currentRelPath: string | undefined,
    options?: { warn?: boolean },
  ): ExternalDocLink | undefined;
};

const defaultSiteScopeWarn: Warn = (message) => console.warn(`[site-scope] ${message}`);

function projectOfDocsPath(relativePath: string | undefined): string | undefined {
  if (!relativePath) return undefined;
  const normalized = relativePath.replace(/\\/g, "/").replace(/^docs\//, "");
  return normalized.match(/^[a-z]{2}(?:-[A-Za-z]+)?\/projects\/([^/]+)\//)?.[1];
}

// projects の範囲で、載せない文書の doc id を外の URL へ引く仕組みを作る。
// - SpecDojo の文書（package の docs/ja/specdojo/）: 製品の文書のサイトへ。id を持たない文書は
//   `specdojo:<ファイル名>` でも引く。Markdown は製品の文書のサイトのページへ、ページにならない
//   YAML（id が無く yaml-pages が表示のページを作らない）は specdojoSourceUrl の正本へ向ける。
// - プロダクトの文書（repos の docs/ja/product/）: productLinks の宣言どおりに向ける。
//   修飾しない id に加え `<リポジトリ名>:<id>` でも引ける。修飾しない id が複数のリポジトリに
//   あるときは表では引かず、resolve でリンクを書いた文書の project から選ぶ。
export function createProductScopeLinkResolver(
  input: ProductScopeLinkInput,
  warn: Warn = defaultSiteScopeWarn,
): ProductScopeLinkResolver {
  const links: Record<string, ExternalDocLink> = {};
  const { config, packageRoot } = input;
  const projectRepoNames = input.projectRepoNames ?? {};

  if (packageRoot) {
    const specdojoDir = path.join(packageRoot, SPECDOJO_DOCS_RELATIVE_DIR);
    const files = listDocFiles(specdojoDir);
    for (const file of files) {
      const id = readDocFileId(file);
      if (!id || !DOC_ID_PATTERN.test(id) || links[id]) continue;
      const relativePath = path.relative(path.join(packageRoot, "docs"), file);
      links[id] = {
        alias: "specdojo",
        href: productSitePageUrl(config.productSiteUrl, relativePath),
      };
    }
    // id を持たない文書（exec のテンプレートなど）は、ファイル名で `specdojo:<name>` を引く。
    // 同じ名前のファイルが複数あるときは決め打ちしない。
    const byName = new Map<string, string[]>();
    for (const file of files) {
      if (readDocFileId(file)) continue;
      const name = path.basename(file).replace(/\.(?:md|ya?ml)$/, "");
      byName.set(name, [...(byName.get(name) ?? []), file]);
    }
    for (const [name, candidates] of byName) {
      const id = `specdojo:${name}`;
      if (candidates.length !== 1 || !DOC_ID_PATTERN.test(id) || links[id]) continue;
      const file = candidates[0]!;
      const href = file.endsWith(".md")
        ? productSitePageUrl(
            config.productSiteUrl,
            path.relative(path.join(packageRoot, "docs"), file),
          )
        : sourceFileUrl(
            config.specdojoSourceUrl,
            path.relative(packageRoot, file).split(path.sep).join("/"),
          );
      links[id] = { alias: "specdojo", href };
    }
  }

  // 修飾しない id → リポジトリ名 → リンク。
  const byId = new Map<string, Map<string, ExternalDocLink>>();
  for (const repo of input.productRepos) {
    const target = config.productLinks[repo.name];
    if (!target) continue;
    const productDir = path.join(repo.root, PRODUCT_DOCS_RELATIVE_DIR);
    if (!existsSync(productDir)) {
      warn(`skip repository "${repo.name}": ${productDir} not found`);
      continue;
    }
    for (const file of listDocFiles(productDir)) {
      const id = readDocFileId(file);
      if (!id || !DOC_ID_PATTERN.test(id)) continue;
      const repositoryPath = path.relative(repo.root, file).split(path.sep).join("/");
      const href =
        target.kind === "site"
          ? productSitePageUrl(config.productSiteUrl, repositoryPath)
          : sourceFileUrl(target.url, repositoryPath);
      const link = { alias: repo.name, href };
      if (id.includes(":")) {
        if (!links[id]) links[id] = link;
        continue;
      }
      const qualified = `${repo.name}:${id}`;
      if (!links[qualified]) links[qualified] = link;
      const owners = byId.get(id) ?? new Map<string, ExternalDocLink>();
      if (!owners.has(repo.name)) owners.set(repo.name, link);
      byId.set(id, owners);
    }
  }
  for (const [id, owners] of byId) {
    if (owners.size === 1 && !links[id]) links[id] = [...owners.values()][0]!;
  }

  const reported = new Set<string>();
  const pick = (
    localId: string,
    preferredProjects: readonly (string | undefined)[],
  ): { link?: ExternalDocLink; candidates: string[] } => {
    const owners = byId.get(localId);
    if (!owners || owners.size === 0) return { candidates: [] };
    if (owners.size === 1) return { link: [...owners.values()][0]!, candidates: [] };
    for (const projectId of preferredProjects) {
      if (!projectId) continue;
      const declared = projectRepoNames[projectId] ?? [];
      const matches = [...owners.keys()].filter((name) => declared.includes(name));
      if (matches.length === 1) return { link: owners.get(matches[0]!)!, candidates: [] };
    }
    return { candidates: [...owners.keys()].sort() };
  };

  const resolve: ProductScopeLinkResolver["resolve"] = (id, currentRelPath, options) => {
    const direct = ownValue(links, id);
    if (direct) return direct;
    const currentProject = projectOfDocsPath(currentRelPath);
    const separator = id.indexOf(":");
    const namespace = separator >= 0 ? id.slice(0, separator) : undefined;
    const localId = separator >= 0 ? id.slice(separator + 1) : id;
    // 修飾は project id だけを読み替える（`specdojo:`・`<リポジトリ名>:` は表のとおり）。
    if (namespace !== undefined && !Object.hasOwn(projectRepoNames, namespace)) return undefined;
    if (localId.includes(":")) return undefined;
    const { link, candidates } = pick(localId, [currentProject, namespace]);
    if (link) return link;
    if (candidates.length > 1 && options?.warn !== false) {
      const location = currentRelPath ?? "(unknown)";
      const key = `${location}\n${id}`;
      if (!reported.has(key)) {
        reported.add(key);
        warn(
          `ambiguous wikilink "[[${id}]]" in ${location}: found in repositories ` +
            `${candidates.join(", ")}; write "[[<repo>:${localId}]]" to choose one`,
        );
      }
    }
    return undefined;
  };

  return { links, resolve };
}

// 文書に依らず決まる表だけを返す（createProductScopeLinkResolver の links）。
export function collectProductScopeDocLinks(
  input: ProductScopeLinkInput,
  warn: Warn = defaultSiteScopeWarn,
): Record<string, ExternalDocLink> {
  return createProductScopeLinkResolver(input, warn).links;
}

// projects の範囲で、project の文書から載せない文書（SpecDojo の文書・プロダクトの文書）への
// 相対の Markdown のリンクを、製品の文書のサイトの URL へ付け替える。
// docs 相対のサイトのパスが ja/specdojo/ か ja/product/ のときだけ付け替える。
export function rewriteProductScopeMarkdownHref(
  href: string,
  currentRelPath: string,
  config: SiteScopeConfig,
): string {
  if (config.scope !== "projects") return href;
  if (
    href === "" ||
    href.startsWith("#") ||
    href.startsWith("//") ||
    /^[a-z][a-z+.-]*:/i.test(href)
  ) {
    return href;
  }
  const match = href.match(/^([^?#]*)([?#].*)?$/);
  if (!match || match[1] === "") return href;
  const hrefPath = match[1].replace(/\\/g, "/");
  const sitePath = hrefPath.startsWith("/")
    ? path.posix.normalize(hrefPath.slice(1))
    : path.posix.normalize(
        path.posix.join(path.posix.dirname(currentRelPath.replace(/\\/g, "/")), hrefPath),
      );
  const withinDocs = sitePath.startsWith("docs/") ? sitePath.slice(5) : sitePath;
  if (!/^ja\/(?:specdojo|product)\//.test(withinDocs)) return href;
  return `${productSitePageUrl(config.productSiteUrl, withinDocs)}${match[2] ?? ""}`;
}
