import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import * as path from "node:path";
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
};

export const DEFAULT_PRODUCT_SITE_URL = "https://docs.specdojo.org/";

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
  return {
    scope: rawScope === "projects" ? "projects" : "all",
    productSiteUrl,
    productLinks: parseProductLinks(env.SPECDOJO_DOCS_PRODUCT_LINKS),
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

// Markdown は frontmatter の id、YAML はトップレベルの id を読む。
export function readDocFileId(filePath: string): string | undefined {
  let content: string;
  try {
    content = readFileSync(filePath, "utf8");
  } catch {
    return undefined;
  }
  if (filePath.endsWith(".md")) return readMarkdownDocId(content);
  const id = content
    .match(/^id:\s*(.+?)\s*$/m)?.[1]
    ?.replace(/^["']|["']$/g, "")
    .trim();
  return id || undefined;
}

export type ProductScopeLinkInput = {
  config: SiteScopeConfig;
  /** SpecDojo の文書の参照元 package のルート（node_modules/specdojo）。 */
  packageRoot: string | undefined;
  /** repos で宣言したプロダクトのリポジトリ。 */
  productRepos: readonly ProductRepo[];
};

// projects の範囲で、載せない文書の doc id を外の URL へ引く表を作る。
// - SpecDojo の文書（package の docs/ja/specdojo/）: 製品の文書のサイトへ。
// - プロダクトの文書（repos の docs/ja/product/）: productLinks の宣言どおりに向ける。
//   修飾しない id に加え `<リポジトリ名>:<id>` でも引ける。修飾しない id が複数のリポジトリに
//   あるときは曖昧として修飾しない id を引かない（collectProductDocIndex と同じ規則）。
export function collectProductScopeDocLinks(
  input: ProductScopeLinkInput,
  warn: Warn = (message) => console.warn(`[site-scope] ${message}`),
): Record<string, ExternalDocLink> {
  const links: Record<string, ExternalDocLink> = {};
  const { config, packageRoot } = input;

  if (packageRoot) {
    const specdojoDir = path.join(packageRoot, SPECDOJO_DOCS_RELATIVE_DIR);
    for (const file of listDocFiles(specdojoDir)) {
      const id = readDocFileId(file);
      if (!id || !DOC_ID_PATTERN.test(id) || links[id]) continue;
      const relativePath = path.relative(path.join(packageRoot, "docs"), file);
      links[id] = {
        alias: "specdojo",
        href: productSitePageUrl(config.productSiteUrl, relativePath),
      };
    }
  }

  const owners = new Map<string, string>();
  const ambiguous = new Set<string>();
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
      const qualified = id.includes(":") ? undefined : `${repo.name}:${id}`;
      if (qualified && !links[qualified]) links[qualified] = { alias: repo.name, href };
      if (ambiguous.has(id)) continue;
      const owner = owners.get(id);
      if (owner !== undefined && owner !== repo.name) {
        warn(`doc id "${id}" is ambiguous: found in repositories ${owner}, ${repo.name}`);
        delete links[id];
        ambiguous.add(id);
        continue;
      }
      if (links[id]) continue;
      links[id] = { alias: repo.name, href };
      owners.set(id, repo.name);
    }
  }
  return links;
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
