import { publishSchemaAssets } from "./schema-assets";
import { defineConfigWithTheme, type DefaultTheme } from "vitepress";
import { generateSidebar } from "vitepress-sidebar";
import {
  buildEnglishSpecdojoSidebarItems,
  buildSpecdojoSidebarItems,
  PROJECTS_SEGMENT_TEXT,
  PROJECTS_FILE_TEXT,
  PROJECTS_FILE_MENU,
  PROJECTS_GROUP_ORDER,
  PRODUCT_SEGMENT_TEXT,
  PRODUCT_FILE_MENU,
  FLATTENED_GROUP_TEXTS,
} from "./sidebar-config";
import type { SidebarItem } from "./sidebar-config";
import { mermaidSvgId } from "../src/gen-mermaid-svg";
import { d2SvgId } from "../src/gen-d2-svg";
import { isChatFence, renderChat } from "../src/chat.js";
import { D2_MISSING_SVG } from "../src/d2.mjs";
import { d2SvgAutoGenerate, type D2CliState } from "./d2-auto-generate";
import {
  STAGED_PACKAGE_DEAD_LINK_PATTERNS,
  stageBundledKata,
  toSiteDocIndexEntry,
} from "./kata-staging";
import { scanLocaleSidebar } from "./locale-sidebar";
import { resolveCoordinatorDocs, toStagedProducts, toStagedProjects } from "./coordinator-docs";
import { createCoordinatorLinks } from "./coordinator-links";
import { createMountWatchIgnore } from "./docs-mount";
import { mergeDisplayedDocIndex, readDisplayedDocs } from "./displayed-docs";
import { mermaidAssets } from "./mermaid-assets";
import { mermaidSvgAutoGenerate } from "./mermaid-auto-generate";
import { navigationRefresh } from "./navigation-refresh";
import { stagingSourcesSync } from "./staging-sources";
import {
  resolveExecRecordWikilink,
  resolveGitHubSource,
  rewriteExecRecordMarkdownHref,
} from "./exec-record-links";
import {
  createProductScopeLinkResolver,
  isProjectsScopePath,
  resolveSiteScope,
  rewriteProductScopeMarkdownHref,
  selectProjectsScopeDocIndex,
} from "./site-scope";
import {
  resolveExecRecordSrcExclude,
  isExecPlanLink,
  isExecResultLink,
  isExecRecordPath,
} from "./exec-record-paths";
import { TRASH_SRC_EXCLUDE, isTrashedSitePath } from "./trash-paths";
import { filterRegisterItems } from "./register-item-paths";
import { collapseSectionItems } from "./section-entry-pages";
import { channelHeadTags, resolveSiteChannel } from "./site-channel";
import {
  buildProductRepoSidebarSection,
  buildScannedSidebarSection,
  collectProductDocIndex,
  labelOwnProductSection,
  loadProductRepos,
  loadProjectRepoNames,
  PRODUCT_REPO_SECTION_PREFIX,
  resolveLocalConfigPaths,
  resolveOwnProductLabel,
  SHARED_CONFIG_RELATIVE_PATH,
} from "./product-repos";
import {
  classifyDocLink,
  collectAmbiguousDocIds,
  collectExternalDocLinks,
  createAmbiguousWikilinkReporter,
  createUnresolvedWikilinkReporter,
  DOC_INDEX_RELATIVE_PATH,
  loadExternalProjectLinkSources,
  loadExternalProjects,
  resolveProjectSiteUrl,
  selectExternalDocLinks,
} from "./external-links";
import { createGradeSummaryReader, createSiteDocumentSourceResolver } from "./grade-records";
import { encodeGradeSummary } from "./theme/grade-summary-view";
import {
  DOC_STATUS_MEANING,
  docStatusMeaningHref,
  readDocStatus,
  type DocStatus,
} from "./theme/doc-status-view";
import { ownValue } from "./own-value";
import {
  PROJECT_NAV_TEXT,
  addNavLinks,
  buildProjectNavItem,
  listLocalProjects,
} from "./project-nav";
import { isYamlViewerPage } from "./yaml-viewer-page";
import * as path from "path";
import { existsSync, readFileSync } from "node:fs";

const WORKSPACE_ROOT = path.resolve(process.env.SPECDOJO_DOCS_ROOT ?? process.cwd());
const MERMAID_OUT_DIR = path.join(WORKSPACE_ROOT, ".vitepress", "mermaid");
const D2_OUT_DIR = path.join(WORKSPACE_ROOT, ".vitepress", "d2");
const d2CliState: D2CliState = { missing: false };

// サイトから除外した exec の plan / result は、リポジトリ上の正本へリンクする。
// URL の組み立て元をここに集約し、Markdown 本文や doc-index には GitHub 固有値を持たせない。
// 既定は docs.specdojo.org の値。project の文書のサイトは環境変数で差し替える（PJR-56GF）。
const GITHUB_SOURCE = resolveGitHubSource();

// 載せる範囲（site-scope.ts）。既定の all は今までどおり。projects では project の文書だけを載せ、
// SpecDojo の文書とプロダクトの文書への wikilink・リンクを外の URL へ向ける（PJR-56GF）。
const siteScope = resolveSiteScope();
const projectsOnly = siteScope.scope === "projects";
// 統括の project では、dev で管理する project とプロダクトの文書も載せ、build では載せない
// （coordinator-docs.ts）。統括でなければ undefined で、下の処理は今までどおりになる。
const coordinatorDocs = resolveCoordinatorDocs(WORKSPACE_ROOT);
const isExcludedByCoordinator = (docsPath: string): boolean =>
  coordinatorDocs?.excludedDirs.some((dir) => `${docsPath}/`.startsWith(`${dir}/`)) ?? false;
// 統括の dev では、プロダクトを mounts として取り込むため、ここでは空にする。
const productRepos = coordinatorDocs?.isIncluded
  ? []
  : loadProductRepos(WORKSPACE_ROOT, process.env, undefined, {
      projectIds:
        coordinatorDocs &&
        Object.keys(loadProjectRepoNames(WORKSPACE_ROOT, process.env, () => {})).filter(
          (id) => !coordinatorDocs.excludedProjects.has(id),
        ),
    });

// package 参照中の kata をページ走査より前にステージングへ複製する。
// VitePress は設定の読み込み後にページを走査するため、build / dev の両方でここが先に動く。
// repos で宣言したプロダクトのリポジトリの docs/ja/product/ も同じステージングの
// docs/ja/product/<リポジトリ名>/ へ取り込む（PJR-FZQA）。repos が無ければ何もしない。
const kataStaging = stageBundledKata(WORKSPACE_ROOT, {
  productRepos,
  scope: siteScope.scope,
  mounts: coordinatorDocs?.mounts,
  excludedDirs: coordinatorDocs?.excludedDirs,
  excludedProjects: coordinatorDocs?.excludedProjects,
});
const stagedProducts = coordinatorDocs?.isIncluded
  ? toStagedProducts(coordinatorDocs, kataStaging.mountedFiles)
  : kataStaging.productRepos;
if (projectsOnly) {
  console.log(
    `[site-scope] projects only: SpecDojo and product documents link to ${siteScope.productSiteUrl}`,
  );
}
if (kataStaging.packageRoot) {
  console.log(
    `[kata] staged ${kataStaging.staged} file(s) from ${kataStaging.packageRoot} (ejected: ${kataStaging.ejected})`,
  );
}
const SITE_CONTENT_ROOT = path.join(kataStaging.stagingRoot, "docs");
for (const repo of kataStaging.productRepos) {
  console.log(
    `[product-repos] staged ${repo.files.length} file(s) from ${repo.root} to /${repo.docsRelativeDir}/`,
  );
}
for (const mount of coordinatorDocs?.mounts ?? []) {
  const count = kataStaging.mountedFiles.get(mount.siteDir)?.length ?? 0;
  console.log(
    `[coordinator] staged ${count} file(s) from ${mount.sourceDir} to /${mount.siteDir.slice("docs/".length)}/`,
  );
}

// dev では、画面に出している文書の変化に合わせて、サイドバーと [[id]] の索引を作り直す
// （navigation-refresh.ts）。build では、今までどおり設定の読み込み時に 1 回だけ作る。
const isDev = process.env.SPECDOJO_DOCS_COMMAND === "dev";
const displayedDocs = isDev ? readDisplayedDocs(kataStaging.stagingRoot) : undefined;
// 作り直すたびに同じ警告を繰り返さない。
const warned = new Set<string>();
const warnOnce =
  (prefix: string) =>
  (message: string): void => {
    const line = `[${prefix}] ${message}`;
    if (!warned.has(line)) console.warn(line);
    warned.add(line);
  };
const siteDocIndexEntries = new Map<string, string>();
// 文書を読む作業ツリー。統括の dev では、取り込んだ project とプロダクトの作業ツリーも含む。
const documentRoots = [
  ...new Set([
    WORKSPACE_ROOT,
    ...(coordinatorDocs?.projects ?? []).map((project) => project.treeRoot),
    ...(coordinatorDocs?.products ?? []).map((product) => product.root),
  ]),
];

function loadDocIndex(workspaceRoot: string): Record<string, string> {
  const p = path.join(workspaceRoot, ".specdojo", "doc-index.json");
  if (!existsSync(p)) return {};
  try {
    const entries = (JSON.parse(readFileSync(p, "utf8")) as { entries: Record<string, string> })
      .entries;
    // package 側 kata のエントリはステージング経由の公開パスへ付け替える。
    return Object.fromEntries(
      Object.entries(entries).map(([id, entry]) => {
        let siteEntry = siteDocIndexEntries.get(entry);
        if (siteEntry === undefined) {
          siteEntry = toSiteDocIndexEntry(entry, workspaceRoot, kataStaging.packageRoot);
          siteDocIndexEntries.set(entry, siteEntry);
        }
        return [id, siteEntry];
      }),
    );
  } catch {
    return {};
  }
}
// 別リポジトリの project の doc id は、external_projects の source_url から URL へ引く（PJR-66ER）。
// 手元の doc index にある id は手元の文書を優先する。
const externalLinkSources = loadExternalProjectLinkSources(WORKSPACE_ROOT);
// SPECDOJO_DOCS_PROJECT_SITE_URL があれば、別リポジトリの project の文書を GitHub ではなく
// 描画したサイト（projects.specdojo.org）のページへ向ける（PJR-2TQS）。上のメニューの入口も同じ表を使う。
const projectSiteUrl = resolveProjectSiteUrl();
// projects では、載せない SpecDojo の文書とプロダクトの文書の id も外の URL の表に足す。
// 別リポジトリの project の id を優先する。表で引けない id（同じ id が複数のリポジトリにある、
// 古い project 修飾の id）は、リンクを書いた文書の project から productScopeLinks.resolve で引く。
const productScopeLinks = projectsOnly
  ? createProductScopeLinkResolver({
      config: siteScope,
      packageRoot: kataStaging.packageRoot,
      productRepos,
      projectRepoNames: loadProjectRepoNames(WORKSPACE_ROOT),
    })
  : undefined;
const externalProjectDocLinks = collectExternalDocLinks(externalLinkSources, undefined, {
  projectSiteUrl,
});
// [[id]] を引く表。dev では、文書の変化のたびに作り直す。
function buildDocLinks() {
  const loaded = Object.fromEntries(
    Object.entries(loadDocIndex(WORKSPACE_ROOT)).filter(
      ([, entry]) => !isExcludedByCoordinator(entry),
    ),
  );
  const indexed = projectsOnly ? selectProjectsScopeDocIndex(loaded) : loaded;
  const projectDocIndex = displayedDocs
    ? mergeDisplayedDocIndex(indexed, displayedDocs, [
        ...kataStaging.productRepos.map((repo) => `docs/${repo.docsRelativeDir}`),
        ...(coordinatorDocs?.mounts ?? []).map((mount) => mount.siteDir),
      ])
    : indexed;
  // 取り込んだ product の文書の id は doc-index.json に無いため、ステージングの frontmatter から
  // 補う。同じ id が project の索引にある場合は project 側を優先する。
  const reservedIds = new Set(Object.keys(projectDocIndex));
  const docIndex: Record<string, string> = {
    ...(displayedDocs
      ? collectProductDocIndex(
          kataStaging.stagingRoot,
          kataStaging.productRepos.map((repo) => ({
            ...repo,
            files: displayedDocs.markdownUnder(`docs/${repo.docsRelativeDir}`),
          })),
          reservedIds,
          warnOnce("product-repos"),
          displayedDocs.idOf,
        )
      : collectProductDocIndex(kataStaging.stagingRoot, kataStaging.productRepos, reservedIds)),
    ...projectDocIndex,
  };
  const localDocIds: ReadonlySet<string> = new Set(Object.keys(docIndex));
  return {
    projectDocIndex,
    docIndex,
    localDocIds,
    externalDocLinks: selectExternalDocLinks(
      { ...(productScopeLinks?.links ?? {}), ...externalProjectDocLinks },
      localDocIds,
    ),
    // 統括の dev では、画面の中にある文書への wikilink を、書いた文書の project から見て引く。
    coordinatorLinks: coordinatorDocs?.isIncluded
      ? createCoordinatorLinks(coordinatorDocs, {
          stagingRoot: kataStaging.stagingRoot,
          ownDocIds: localDocIds,
          displayedDocs,
          projectSiteUrl,
          warn: warnOnce("coordinator"),
        })
      : undefined,
    // 別のリポジトリに手元と同じ ID の project があり、同じ id の文書が両方にある wikilink は、
    // 手元へ引いたうえで曖昧として警告する。外部の文書は [[<別名>:<id>]] で引く（PJR-ERGC）。
    reportAmbiguousWikilink: createAmbiguousWikilinkReporter(
      collectAmbiguousDocIds(externalProjectDocLinks, localDocIds),
      warnOnce("external-links"),
    ),
  };
}
type DocLinks = ReturnType<typeof buildDocLinks>;
let docLinks = buildDocLinks();
// 手元にも external_projects にも無い修飾付きの wikilink は、ビルドを止めずに警告する。
const reportUnresolvedWikilink = createUnresolvedWikilinkReporter();

// doc-index エントリから行番号サフィックスを除去する（例: "docs/ja/foo.yaml:42" → "docs/ja/foo.yaml"）
function stripEntryLineSuffix(entry: string): string {
  const colonIndex = entry.lastIndexOf(":");
  const hasLine = colonIndex > 0 && /^\d+$/.test(entry.slice(colonIndex + 1));
  return hasLine ? entry.slice(0, colonIndex) : entry;
}

// エントリパスをページとして表示できる Markdown パスへ解決する。
// YAML は VitePress のページにならないため、yaml-pages build が生成した
// 同階層の generated/<name>.md があればそちらへ付け替える。
function toRenderableEntryPath(entryPath: string): string | undefined {
  if (entryPath.endsWith(".md")) return entryPath;
  if (!/\.ya?ml$/.test(entryPath)) return undefined;
  const pagePath = path.posix.join(
    path.posix.dirname(entryPath),
    "generated",
    path.posix.basename(entryPath).replace(/\.ya?ml$/, ".md"),
  );
  return existsSync(path.join(WORKSPACE_ROOT, pagePath)) ||
    existsSync(path.join(kataStaging.stagingRoot, pagePath))
    ? pagePath
    : undefined;
}

// doc id を doc-index で docs ルート相対パス（"ja/..."）へ解決する。
// 表示可能な Markdown（YAML の場合は表示用生成ページ）へ解決できない id は対象外。
function resolveDocRelPath(id: string): string | undefined {
  const entry = ownValue(docLinks.docIndex, id);
  if (!entry) return undefined;
  const renderablePath = toRenderableEntryPath(stripEntryLineSuffix(entry));
  if (!renderablePath) return undefined;
  return renderablePath.startsWith("docs/") ? renderablePath.slice(5) : renderablePath;
}

// frontmatter（FrontmatterTable が展開する五階層まで）の文字列値・文字列配列要素のうち
// doc-index に存在する id をサイトルート相対の href（doc id → "/ja/....html"）へ解決する。
// 自ページへの id は除外する。
const FRONTMATTER_LINK_MAX_DEPTH = 5;

function collectFrontmatterDocLinks(
  frontmatter: Record<string, unknown>,
  currentRelPath: string,
): Record<string, string> {
  const { coordinatorLinks, docIndex, externalDocLinks, localDocIds } = docLinks;
  const links: Record<string, string> = {};

  const addCandidate = (candidate: string): void => {
    if (ownValue(links, candidate)) return;
    const managed = coordinatorLinks?.resolve(candidate, currentRelPath, { warn: false });
    if (managed) {
      if (managed.kind === "external") links[candidate] = managed.href;
      if (managed.kind === "page" && managed.path !== `docs/${currentRelPath}`) {
        links[candidate] = managed.path.replace(/^docs/, "").replace(/\.md$/, ".html");
      }
      return;
    }
    const external = ownValue(externalDocLinks, candidate);
    if (external) {
      links[candidate] = external.href;
      return;
    }
    const docsRelPath = resolveDocRelPath(candidate);
    if (!docsRelPath) {
      // frontmatter の値は id とは限らないため、決まらなくても警告しない。
      const scoped = localDocIds.has(candidate)
        ? undefined
        : productScopeLinks?.resolve(candidate, currentRelPath, { warn: false });
      if (scoped) links[candidate] = scoped.href;
      return;
    }
    if (docsRelPath === currentRelPath) return;
    links[candidate] =
      resolveExecRecordWikilink(candidate, docIndex, GITHUB_SOURCE)?.href ??
      "/" + docsRelPath.replace(/\.md$/, ".html");
  };

  const visit = (value: unknown, depth: number): void => {
    if (typeof value === "string") {
      addCandidate(value);
      return;
    }
    if (Array.isArray(value)) {
      for (const item of value) {
        if (typeof item === "string") addCandidate(item);
      }
      return;
    }
    if (value !== null && typeof value === "object" && depth < FRONTMATTER_LINK_MAX_DEPTH) {
      for (const childValue of Object.values(value)) visit(childValue, depth + 1);
    }
  };

  for (const value of Object.values(frontmatter)) visit(value, 1);

  return links;
}

// 型・標準・ガイドのページの status と、その意味の節へのリンク（PJR-N351）。
// 説明の文書が自ページなら節のアンカーだけ、解決できなければリンクを付けない。
function collectDocStatus(
  frontmatter: Record<string, unknown>,
  currentRelPath: string,
): DocStatus | undefined {
  const read = readDocStatus(frontmatter, currentRelPath);
  if (!read) return undefined;
  const meaningDocId = DOC_STATUS_MEANING.docId;
  const isMeaningPage = getSpecdojoDocId(frontmatter) === meaningDocId;
  const documentHref = isMeaningPage
    ? ""
    : collectFrontmatterDocLinks({ meaningDocId }, currentRelPath)[meaningDocId];
  return documentHref === undefined
    ? read
    : { ...read, meaningHref: docStatusMeaningHref(documentHref) };
}

function getSpecdojoDocId(frontmatter: Record<string, unknown> | undefined): string | undefined {
  const specdojo = frontmatter?.specdojo;
  if (!specdojo || typeof specdojo !== "object" || Array.isArray(specdojo)) return undefined;

  const id = (specdojo as { id?: unknown }).id;
  if (typeof id !== "string") return undefined;

  const trimmedId = id.trim();
  return trimmedId.length > 0 ? trimmedId : undefined;
}

// 本文の前に出す grade の要約（PJR-GDS0）。記録の索引は最初のページで 1 回だけ作る。
// source_url の無い external_projects も対象にする。設定の読み取りの警告は wikilink 側が出す。
const gradeSummaries = createGradeSummaryReader({
  workspaceRoot: WORKSPACE_ROOT,
  resolveSource: createSiteDocumentSourceResolver({
    workspaceRoot: WORKSPACE_ROOT,
    packageRoot: kataStaging.packageRoot,
    productRepos: coordinatorDocs?.isIncluded
      ? [...stagedProducts, ...toStagedProjects(coordinatorDocs)]
      : kataStaging.productRepos,
  }),
  externalProjects: [
    ...loadExternalProjects(WORKSPACE_ROOT, undefined, () => {}),
    // 統括の dev では、管理する project の記録を、文書を読む作業ツリーから引く。
    ...(coordinatorDocs?.projects ?? [])
      .filter((project) => project.isMounted)
      .map(({ label, projectId, treeRoot }) => ({ alias: label, projectId, root: treeRoot })),
  ],
});

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function makeSearchDocIdText(docId: string): string {
  const aliases = [docId];
  const localId = docId.includes(":") ? docId.slice(docId.lastIndexOf(":") + 1) : undefined;
  if (localId && localId !== docId) aliases.push(localId);

  const weightedAliases = aliases.flatMap((alias, index) =>
    Array(index === 0 ? 80 : 40).fill(alias),
  );
  return `ドキュメントID Document ID ${weightedAliases.join(" ")}`;
}

function tokenizeSearchText(text: string): string[] {
  const terms = text.split(/[\s\p{P}\p{S}]+/u).filter(Boolean);
  const idTokens =
    text.match(/[A-Za-z0-9][A-Za-z0-9-]*(?::[A-Za-z0-9][A-Za-z0-9-]*|(?:-[A-Za-z0-9]+)+)/g) ?? [];

  return [...terms, ...idTokens];
}

function injectSearchDocId(html: string, docId: string): string {
  const searchText = escapeHtml(makeSearchDocIdText(docId));
  const hiddenDocId = `<p hidden class="vp-search-doc-id">${searchText}</p>`;

  if (/<h1\b/i.test(html)) {
    return html.replace(/(<h1\b[\s\S]*?<\/h1>)/i, `$1\n${hiddenDocId}`);
  }

  return `${html}\n${hiddenDocId}`;
}

type SearchRenderEnv = {
  frontmatter?: Record<string, unknown>;
  relativePath?: string;
};

const isExcludedSearchPath = (relativePath: string | undefined): boolean => {
  if (!relativePath) return false;
  const path = relativePath.replace(/\\/g, "/");

  if (isExecRecordPath(path)) return true;
  if (/(^|\/)controls\/project-register\/pjr-[^/]+\.md$/.test(path)) return true;
  if (/(^|\/)controls\/project-register\/generated\/pjr-views-by-[^/]+\.md$/.test(path))
    return true;
  if (/(^|\/)controls\/generated\/pm-[^/]+\.md$/.test(path)) return true;

  return false;
};

function renderSearchHtml(
  src: string,
  env: SearchRenderEnv,
  md: { render: (src: string, env: unknown) => string },
): string {
  if (env.frontmatter?.search === false || isExcludedSearchPath(env.relativePath)) return "";

  // dev の起動を速くするため、索引の描画ではコードブロックの色付け（Shiki）を省く。
  // 検索で引ける文字は変わらない（色付けは span の包みだけを足す）。
  const options = (md as { options?: { highlight?: unknown } }).options;
  const originalHighlight = options?.highlight;
  const skipHighlight = process.env.SPECDOJO_DOCS_COMMAND === "dev" && options !== undefined;
  if (skipHighlight) options.highlight = undefined;
  let html: string;
  try {
    html = md.render(src, env);
  } finally {
    if (skipHighlight) options.highlight = originalHighlight;
  }
  const docId = getSpecdojoDocId(env.frontmatter);
  return docId ? injectSearchDocId(html, docId) : html;
}

const makeSpecdojoItem = (): SidebarItem => ({
  text: "specdojo",
  link: "/ja/specdojo/",
  collapsed: false,
  // 型のメニューは、package 側の型を重ねたステージングの型の文書から組み立てる。
  items: projectsOnly
    ? []
    : buildSpecdojoSidebarItems(path.join(SITE_CONTENT_ROOT, "ja", "specdojo")),
});

// 英語の SpecDojo の節。英語版の入口（docs/en/specdojo/index.md）が無いサイトでは作らない。
const ENGLISH_SPECDOJO_DIR = path.join(SITE_CONTENT_ROOT, "en", "specdojo");
const makeEnglishSpecdojoItem = (japanese: SidebarItem): SidebarItem | undefined =>
  !projectsOnly && existsSync(path.join(ENGLISH_SPECDOJO_DIR, "index.md"))
    ? {
        text: "specdojo",
        link: "/en/specdojo/",
        collapsed: false,
        items: buildEnglishSpecdojoSidebarItems(japanese.items ?? [], ENGLISH_SPECDOJO_DIR),
      }
    : undefined;

// 上のメニューの SpecDojo の文書の入口。projects では製品の文書のサイトへ向ける。
const specdojoNavLink = projectsOnly
  ? siteScope.productSiteUrl
  : "/ja/specdojo/guides/specdojo-overview-guide";

// GitHub Pages の公開パス: https://docs.specdojo.org/
// 開発中の版は SPECDOJO_DOCS_CHANNEL=next と SPECDOJO_DOCS_BASE=/next/ でビルドする（PJR-98HS）。
const siteChannel = resolveSiteChannel();
const base = siteChannel.base;

// 日本語トップ（docs/ja/index.md）が無い利用リポジトリでは、「ホーム」と言語メニューを
// ステージングに必ずあるサイトのトップへ向け、404 にしない。
const resolveJaHomeLink = (): string =>
  existsSync(path.join(SITE_CONTENT_ROOT, "ja", "index.md")) ? "/ja/" : "/";

/**
 * 追加したいロケールはここに足すだけでOK
 * - locale: URL と docs/<locale>/ のディレクトリ名に使う
 * - label: 言語セレクター表示名
 * - lang: <html lang="..."> に使う
 */
const LOCALES = [
  { locale: "ja", label: "日本語", lang: "ja" },
  { locale: "en", label: "English", lang: "en" },
] as const;
type Locale = (typeof LOCALES)[number]["locale"];

// link から末尾要素（拡張子なし想定）を取り出す："/foo/010-bar" -> "010-bar"
const getBaseFromLink = (link?: string): string => {
  if (!link) return "";
  const clean = link.split("#")[0].replace(/\/+$/, "");
  return clean.split("/").pop() ?? "";
};

// 判定：README / *rulebook
const isReadme = (item: SidebarItem): boolean => {
  return getBaseFromLink(item.link).toLowerCase() === "readme";
};

const isRulebook = (item: SidebarItem): boolean => {
  return getBaseFromLink(item.link).toLowerCase().endsWith("rulebook");
};

// 既に /<locale>/ が付いているかを LOCALES から判定（将来増えてもOK）
const isAlreadyPrefixedByAnyLocale = (path: string): boolean => {
  return LOCALES.some(({ locale }) => path === `/${locale}` || path.startsWith(`/${locale}/`));
};

// ソート用のキー：
// 1) README（最優先）
// 2) *rulebook（次）
// 3) 既知ファイル（PROJECTS_FILE_MENU の order 順。ゼロ埋めで未登録名より先に並ぶ）
// 4) exec の result（started_at の時系列順）
// 5) その他：ファイル名順
const sortKey = (item: SidebarItem): { bucket: number; name: string } => {
  if (isReadme(item)) return { bucket: 0, name: "" };
  if (isRulebook(item)) return { bucket: 1, name: getBaseFromLink(item.link).toLowerCase() };
  if (!item.link) {
    // グループ（リンクなし）は既定で先頭。PROJECTS_GROUP_ORDER で個別に後ろへ動かせる
    const groupOrder = PROJECTS_GROUP_ORDER[item.text ?? ""];
    if (groupOrder !== undefined) return { bucket: 2, name: String(groupOrder).padStart(4, "0") };
    return { bucket: 2, name: "" };
  }
  const catalogOrder = catalogSidebarOrder(item.link);
  if (catalogOrder !== undefined) return { bucket: 2, name: String(catalogOrder).padStart(4, "0") };
  const base = getBaseFromLink(item.link).toLowerCase();
  const order = PROJECTS_FILE_MENU[base]?.order ?? PRODUCT_FILE_MENU[base]?.order;
  if (order !== undefined) return { bucket: 2, name: String(order).padStart(4, "0") };
  if (item.link && isExecResultLink(item.link)) {
    // ISO 8601 なので文字列比較で時系列順になる。取得できない場合はファイル名順
    const startedAt = readExecResultStartedAt(item.link);
    if (startedAt) return { bucket: 2, name: startedAt };
  }
  return { bucket: 2, name: base };
};

const normalizeAndPrefixLink = (link: string, locale: Locale): string => {
  // hash は保持して、パス部分だけ正規化
  const [path0, hash] = link.split("#");
  const path = path0.startsWith("/") ? path0 : `/${path0}`;

  const prefixedPath = isAlreadyPrefixedByAnyLocale(path)
    ? path
    : path === "/"
      ? `/${locale}/`
      : `/${locale}${path}`;

  return hash ? `${prefixedPath}#${hash}` : prefixedPath;
};

const stripMarkdownFrontmatter = (content: string): string =>
  content.startsWith("---\n") ? content.replace(/^---\n[\s\S]*?\n---\n?/, "") : content;

const readFrontmatterString = (content: string, key: string): string | undefined => {
  const match = content.match(/^---\n([\s\S]*?)\n---/);
  if (!match) return undefined;

  const line = match[1].match(new RegExp(`^${key}:\\s*(.+?)\\s*$`, "m"))?.[1];
  if (!line || line.startsWith("[") || line.startsWith("{")) return undefined;

  return line.replace(/^['"]|['"]$/g, "").trim() || undefined;
};

const readMarkdownTitle = (content: string): string | undefined => {
  const body = stripMarkdownFrontmatter(content);
  return body.match(/^#\s+(.+?)\s*$/m)?.[1]?.trim();
};

const docsPathFromLink = (link: string): string | undefined => {
  const clean = link.split("#")[0].replace(/^\/+/, "").replace(/\/+$/, "");
  if (!clean) return undefined;

  const workspacePath = path.join(WORKSPACE_ROOT, "docs", `${clean}.md`);
  // 取り込んだ product の文書は workspace に無く、ステージングにだけある。統括の dev では、
  // workspace に残った管理する project の古い写しを読まないよう、ステージングを先に見る。
  if (!coordinatorDocs?.isIncluded && existsSync(workspacePath)) return workspacePath;
  const stagedPath = path.join(SITE_CONTENT_ROOT, `${clean}.md`);
  return existsSync(stagedPath) ? stagedPath : workspacePath;
};

// result frontmatter（specdojo: 名前空間配下）の started_at を読む。
// 表示名とソートの両方で使うためキャッシュする
const execResultStartedAtCache = new Map<string, string | undefined>();
const readExecResultStartedAt = (link: string): string | undefined => {
  if (execResultStartedAtCache.has(link)) return execResultStartedAtCache.get(link);

  const filePath = docsPathFromLink(link);
  const startedAt =
    filePath && existsSync(filePath)
      ? readFileSync(filePath, "utf8").match(/^\s+started_at:\s*"?([^"\s]+)"?\s*$/m)?.[1]
      : undefined;

  execResultStartedAtCache.set(link, startedAt);
  return startedAt;
};

const toExecMenuText = (link: string): string | undefined => {
  const base = getBaseFromLink(link);
  if (isExecPlanLink(link)) return base.replace(/-plan$/, "");
  if (isExecResultLink(link)) {
    const taskId = base.replace(/-result$/, "");
    const startedAt = readExecResultStartedAt(link);
    // 実行日で時系列を追えるよう "MM/DD <タスクID>" で表示する
    return startedAt ? `${startedAt.slice(5, 10).replace("-", "/")} ${taskId}` : taskId;
  }
  return undefined;
};

const readProjectsMenuTextFromMarkdown = (link: string): string | undefined => {
  const filePath = docsPathFromLink(link);
  if (!filePath || !existsSync(filePath)) return undefined;

  const content = readFileSync(filePath, "utf8");
  const frontmatterTitle = readFrontmatterString(content, "title");
  if (frontmatterTitle) return frontmatterTitle;

  const frontmatterName = readFrontmatterString(content, "name");
  if (frontmatterName) {
    const type = readFrontmatterString(content, "type");
    if (type === "exec-plan") return `実行計画: ${frontmatterName}`;
    if (type === "exec-result") return `実行結果: ${frontmatterName}`;
    return frontmatterName;
  }

  return readMarkdownTitle(content);
};

// 成果物カタログのサイドバー表示名。親ノードが「成果物カタログ」なので、各アイテムでは
// 接頭辞を繰り返さず内容だけを見せる。表示名の正本は dct-index.yaml の name（PJR-269Z で
// 宣言化した）で、生成物の H1 は `成果物カタログ: <domain>` と slug 表記のため使わない。
// 成果物カタログの物理分割ファイル（dct-<domain>-<part>.yaml）は yaml-pages build が
// 表示用ページを生成する。内容は統合ビュー（dct-<domain>.md）に含まれるため、サイドバーへ
// 並べると同じ成果物が二重に見える。リンクされたときの受け皿としてページ自体は残し、
// 一覧からだけ外す。判定は yaml-pages が本文へ入れる生成の目印で行う。
const isCatalogYamlViewerPage = (link?: string): boolean => {
  if (!link || !isDeliverablesCatalogLink(link)) return false;
  const filePath = docsPathFromLink(link);
  if (!filePath || !existsSync(filePath)) return false;
  return isYamlViewerPage(readFileSync(filePath, "utf8"));
};

const DELIVERABLES_CATALOG_SEGMENT = "010-deliverables-catalog";

const isDeliverablesCatalogLink = (link?: string): boolean =>
  !!link && link.includes(`/${DELIVERABLES_CATALOG_SEGMENT}/`);

// link から dct-index.yaml の絶対パスを組み立てる。generated/ の有無に依存しないよう、
// カタログディレクトリまでで切り詰める。
const catalogIndexPathFromLink = (link: string): string | undefined => {
  const clean = link.split("#")[0].replace(/^\/+/, "");
  const segments = clean.split("/");
  const index = segments.indexOf(DELIVERABLES_CATALOG_SEGMENT);
  if (index < 0) return undefined;
  const relativePath = path.join(...segments.slice(0, index + 1), "dct-index.yaml");
  const workspacePath = path.join(WORKSPACE_ROOT, "docs", relativePath);
  // 統括の dev で取り込んだ project のカタログは、ステージングにだけある。
  const stagedPath = path.join(SITE_CONTENT_ROOT, relativePath);
  return coordinatorDocs?.isIncluded && existsSync(stagedPath) ? stagedPath : workspacePath;
};

// domain -> 表示名。プロジェクトごとに1回だけ読む。
type CatalogDomainEntry = { name: string; order: number };

const catalogDomainCache = new Map<string, ReadonlyMap<string, CatalogDomainEntry>>();

// domain -> 表示名と宣言順。サイドバーの並びを索引（dct-index.yaml）の宣言順に合わせるため、
// 名前と順序を同じ走査で読む。groups[].groups[].domains[] のどの階層でも出現順に採番する。
const readCatalogDomains = (indexPath: string): ReadonlyMap<string, CatalogDomainEntry> => {
  const cached = catalogDomainCache.get(indexPath);
  if (cached) return cached;

  const names = new Map<string, CatalogDomainEntry>();
  if (existsSync(indexPath)) {
    // YAML パーサを持ち込まず、インデント階層に依存しない `- domain:` と直後の
    // `name:` の対応だけを読む。groups[].groups[].domains[] でも同じ規則で解決できる。
    const lines = readFileSync(indexPath, "utf8").split(/\r?\n/);
    let domain: string | undefined;
    for (const line of lines) {
      const domainMatch = line.match(/^\s*-\s+domain:\s*(\S+)\s*$/);
      if (domainMatch) {
        domain = domainMatch[1].replace(/^["']|["']$/g, "");
        continue;
      }
      const nameMatch = line.match(/^\s+name:\s*(.+?)\s*$/);
      if (domain && nameMatch) {
        names.set(domain, {
          name: nameMatch[1].replace(/^["']|["']$/g, ""),
          order: names.size + 1,
        });
        domain = undefined;
      }
    }
  }
  catalogDomainCache.set(indexPath, names);
  return names;
};

// 索引を先頭に置き、以降は索引の宣言順で並べる。索引に無いページは undefined を返し、
// 既定の並び（表示名順）に委ねる。
const catalogSidebarOrder = (link?: string): number | undefined => {
  if (!link || !isDeliverablesCatalogLink(link)) return undefined;
  const base = getBaseFromLink(link);
  if (base === "dct-index") return 0;
  if (!base.startsWith("dct-")) return undefined;
  const indexPath = catalogIndexPathFromLink(link);
  if (!indexPath) return undefined;
  return readCatalogDomains(indexPath).get(base.slice("dct-".length))?.order;
};

// 「成果物カタログ（データモデル）」「成果物カタログ: data-model」「成果物カタログの索引」から
// 内容部分だけを取り出す。取り出せない場合は元の表示名をそのまま返す。
const stripCatalogPrefix = (text: string): string => {
  const matched = text.match(/^成果物カタログ(?:の|[:：]\s*)?[（(]?(.+?)[)）]?$/);
  return matched?.[1]?.trim() || text;
};

const toDeliverablesCatalogMenuText = (link: string, resolved: string): string => {
  const base = getBaseFromLink(link);
  const domain = base.startsWith("dct-") ? base.slice("dct-".length) : "";
  if (domain) {
    const indexPath = catalogIndexPathFromLink(link);
    const name = indexPath ? readCatalogDomains(indexPath).get(domain)?.name : undefined;
    if (name) return name;
  }
  return stripCatalogPrefix(resolved);
};

const isProjectsLink = (link: string, locale: Locale): boolean => {
  return link === `/${locale}/projects` || link.startsWith(`/${locale}/projects/`);
};

const isProductLink = (link: string, locale: Locale): boolean => {
  return link === `/${locale}/product` || link.startsWith(`/${locale}/product/`);
};

// サイドバー表示名を日本語化するコンテンツツリー。projects と product はディレクトリ
// ごとに表示名テーブル（セグメント名・既知ファイル）が異なるため区別する。
type ContentTree = "projects" | "product";

const detectContentTree = (item: SidebarItem, locale: Locale): ContentTree | undefined => {
  const text = (item.text ?? "").toString();
  if (text === "projects" || (item.link && isProjectsLink(item.link, locale))) return "projects";
  if (text === "product" || (item.link && isProductLink(item.link, locale))) return "product";
  return undefined;
};

const toContentTreeMenuText = (
  item: SidebarItem,
  locale: Locale,
  segmentText: Record<string, string>,
  fileMenu: Record<string, { text: string; order?: number }>,
  fileText: Record<string, string> = {},
): string | undefined => {
  if (item.link) {
    const base = getBaseFromLink(item.link);
    const known = fileMenu[base];
    if (known) return known.text;

    const execText = toExecMenuText(item.link);
    if (execText) return execText;

    const markdownTitle = readProjectsMenuTextFromMarkdown(item.link);
    if (markdownTitle) return markdownTitle;

    return fileText[base] ?? segmentText[base];
  }

  const text = item.text ?? "";
  return segmentText[text];
};

const isHandbookTop = (item: SidebarItem): boolean => {
  const link = item.link ?? "";
  const text = (item.text ?? "").toString().toLowerCase();
  return link.includes("/specdojo/") || text === "specdojo";
};

const isProjectDashboardLink = (item: SidebarItem): boolean =>
  /\/projects\/[^/]+\/execution\/generated\/dashboard$/.test(item.link ?? "");

// 子孫から最初に一致する項目を取り出す。ダッシュボードをプロジェクト直下へ昇格するとき、
// 元の execution/generated 側に同じリンクを重複表示しないために使う。
const extractSidebarItem = (
  items: SidebarItem[],
  predicate: (item: SidebarItem) => boolean,
): { items: SidebarItem[]; extracted?: SidebarItem } => {
  let extracted: SidebarItem | undefined;
  const remaining: SidebarItem[] = [];

  for (const item of items) {
    if (!extracted && predicate(item)) {
      extracted = item;
      continue;
    }

    if (!extracted && item.items) {
      const nested = extractSidebarItem(item.items, predicate);
      extracted = nested.extracted;
      remaining.push({ ...item, items: nested.items });
      continue;
    }

    remaining.push(item);
  }

  return { items: remaining, extracted };
};

const promoteProjectDashboard = (items: SidebarItem[]): SidebarItem[] => {
  // 「成果物カタログ」を直接持つグループをプロジェクトルートとして扱う。
  if (!items.some((item) => item.text === "成果物カタログ")) return items;

  const { items: remaining, extracted } = extractSidebarItem(items, isProjectDashboardLink);
  return extracted ? [extracted, ...remaining] : items;
};

const PROJECT_REGISTER_VIEW_FILES = [
  "pjr-index",
  "pjr-views-by-status",
  "pjr-views-by-priority",
  "pjr-views-by-owner",
] as const;

const promoteProjectRegisterViews = (items: SidebarItem[]): SidebarItem[] => {
  // 個別PJRは「プロジェクト登録簿」に残し、登録台帳と集計ビューだけを管理ビュー直下へ出す。
  if (!items.some((item) => item.text === "プロジェクト登録簿")) return items;

  let remaining = items;
  const promoted: SidebarItem[] = [];
  for (const file of PROJECT_REGISTER_VIEW_FILES) {
    const extracted = extractSidebarItem(
      remaining,
      (item) => item.link?.endsWith(`/controls/project-register/generated/${file}`) ?? false,
    );
    remaining = extracted.items;
    if (extracted.extracted) promoted.push(extracted.extracted);
  }

  const registerIndex = remaining.findIndex((item) => item.text === "プロジェクト登録簿");
  if (registerIndex < 0) return [...promoted, ...remaining];

  const register = remaining[registerIndex];
  const rest = remaining.filter((_, index) => index !== registerIndex);
  return [register, ...promoted, ...rest];
};

// 再帰的に: 表示名整形（xxx-削除）、並び替え
const transformSidebar = (
  items: SidebarItem[],
  locale: Locale,
  contentTree?: ContentTree,
  // 取り込んだ product の文書（/ja/product/<name>/...）は、リポジトリ名が specdojo でも
  // handbook と取り違えないよう、この除外をしない。
  excludeHandbook = true,
): SidebarItem[] => {
  const transformed = items
    .filter((it) => !excludeHandbook || !isHandbookTop(it)) // handbook トップは自動生成側に含めない
    // 実行記録（plan / result / events）は件数が多く、サイドバーに載せると全ページの HTML が
    // 肥大化してビルドがメモリ不足になる。plan / result は生成一覧から GitHub の正本へ辿る。
    // 表示名の解決（ファイル読み込み）より前に除外し、不要な I/O も避ける。
    .filter((it) => !isExecRecordPath(it.link))
    // 非推奨化した文書（trash/）は公開しない。srcExclude と同じ規則でサイドバーからも外す。
    .filter((it) => !isTrashedSitePath(it.link))
    .map((it) => {
      const next: SidebarItem = { ...it };

      // prev/next 解決
      if (next.link) next.link = normalizeAndPrefixLink(next.link, locale);

      const currentTree = contentTree ?? detectContentTree(next, locale);
      if (currentTree === "projects") {
        const text = toContentTreeMenuText(
          next,
          locale,
          PROJECTS_SEGMENT_TEXT,
          PROJECTS_FILE_MENU,
          PROJECTS_FILE_TEXT,
        );
        if (text) {
          next.text = isDeliverablesCatalogLink(next.link)
            ? toDeliverablesCatalogMenuText(next.link!, text)
            : text;
        }
      } else if (currentTree === "product") {
        const text = toContentTreeMenuText(next, locale, PRODUCT_SEGMENT_TEXT, PRODUCT_FILE_MENU);
        if (text) next.text = text;
      }

      // 子も同じルールで処理
      if (next.items) {
        next.items = transformSidebar(next.items, locale, currentTree, excludeHandbook);
        if (currentTree === "projects") {
          next.items = promoteProjectRegisterViews(next.items);
          next.items = promoteProjectDashboard(next.items);
        }
      }

      return next;
    })
    // link の正規化後に判定する（正規化前の raw link では docs 配下のパスを解決できない）
    .filter((it) => !isCatalogYamlViewerPage(it.link))
    // 実行記録の除外で子が空になったグループ（実行プラン・実行結果など）は表示しない
    .filter((it) => it.link || !it.items || it.items.length > 0);

  const flattened = transformed.flatMap((it) =>
    !it.link && it.items && FLATTENED_GROUP_TEXTS.has(it.text ?? "") ? it.items : [it],
  );

  flattened.sort((a, b) => {
    const ka = sortKey(a);
    const kb = sortKey(b);
    if (ka.bucket !== kb.bucket) return ka.bucket - kb.bucket;
    return ka.name.localeCompare(kb.name, "ja");
  });

  // projects の範囲では個票を 1 件ずつ並べない（register-item-paths.ts）。表示名の整形後に適用する。
  // grade の結果・報告の区画は一覧のページへの入口 1 件にまとめる（section-entry-pages.ts）。
  return collapseSectionItems(filterRegisterItems(flattened, projectsOnly), projectsOnly);
};

// ★ここ重要：言語フォルダを documentRootPath にする
// generateSidebar は走査先を process.cwd() から解決するため、存在判定も同じ基準で行う。
// docs/<locale> が無い workspace（config init 直後は docs/ja だけ）では走査せず空にする。
const SIDEBAR_DOCUMENT_ROOT = "docs";
// 利用リポジトリの中にあっても、統括のサイトに載せない文書を一覧から外す。
const dropExcludedSidebarItems = (items: SidebarItem[], locale: Locale): SidebarItem[] =>
  coordinatorDocs
    ? items.flatMap((item) => {
        if (item.link) {
          const link = normalizeAndPrefixLink(item.link, locale);
          if (isExcludedByCoordinator(`docs${link}`)) return [];
        }
        if (!item.items) return [item];
        const children = dropExcludedSidebarItems(item.items, locale);
        return children.length > 0 || item.link ? [{ ...item, items: children }] : [];
      })
    : items;
const makeSidebar = (locale: Locale): SidebarItem[] =>
  transformSidebar(
    dropExcludedSidebarItems(
      scanLocaleSidebar(
        process.cwd(),
        SIDEBAR_DOCUMENT_ROOT,
        locale,
        () =>
          generateSidebar({
            documentRootPath: SIDEBAR_DOCUMENT_ROOT,
            scanStartPath: locale, // locale の中をスキャン
            useTitleFromFileHeading: false,
            collapseDepth: 2,
            collapsed: true,
          }) as SidebarItem[],
      ),
      locale,
    ),
    locale,
  );

// 取り込んだ product の文書は workspace の docs/ に無いため、ステージング側を走査する。
// 走査先は generateSidebar と同じく process.cwd() からの相対で渡す。
const scanStagedSidebar = (docsRelativeDir: string): SidebarItem[] =>
  generateSidebar({
    documentRootPath: path.relative(process.cwd(), SITE_CONTENT_ROOT),
    scanStartPath: docsRelativeDir,
    useTitleFromFileHeading: false,
    collapseDepth: 2,
    collapsed: true,
  }) as SidebarItem[];
const makeProductRepoSidebarItems = (): SidebarItem[] =>
  stagedProducts.map((repo) => {
    const section = buildProductRepoSidebarSection(repo, scanStagedSidebar(repo.docsRelativeDir));
    return { ...section, items: transformSidebar(section.items ?? [], "ja", "product", false) };
  });

// 統括の dev で取り込んだ project の節。利用リポジトリの project と同じ規則で表示名と並びを決める。
const managedProjects = (coordinatorDocs?.projects ?? [])
  .filter((project) => project.isMounted)
  .map((project) => ({ ...project, docsRelativeDir: project.siteDir.slice("docs/".length) }));
const makeManagedProjectSidebarItems = (): SidebarItem[] =>
  managedProjects.map((project) => {
    const { docsRelativeDir } = project;
    const section = buildScannedSidebarSection(
      `${PROJECTS_SEGMENT_TEXT.projects}: ${project.text}`,
      docsRelativeDir,
      scanStagedSidebar(docsRelativeDir),
    );
    const [group] = transformSidebar([{ items: section.items }], "ja", "projects", false);
    return { ...section, items: group?.items ?? [] };
  });

type SidebarMulti = Record<string, SidebarItem[]>;

// 子孫を含めて最初に見つかるリンク。リンクを持たないグループの配置先パスを決めるのに使う。
const firstSidebarLink = (item: SidebarItem): string | undefined => {
  if (item.link) return item.link;
  for (const child of item.items ?? []) {
    const link = firstSidebarLink(child);
    if (link) return link;
  }
  return undefined;
};

// "/ja/projects/prj-0001/..." から先頭 depth 個のセグメントを取り、"/ja/projects/prj-0001/" を返す。
const sidebarKeyFromLink = (link: string, depth: number): string | undefined => {
  const segments = link.split("#")[0].split("/").filter(Boolean);
  if (segments.length <= depth) return undefined;
  return `/${segments.slice(0, depth).join("/")}/`;
};

// サイドバーをパスごとに分割する。1 つの配列にすると、全ページが全節のサイドバーを
// 描画・保持してビルドが肥大化するため、表示中のページが属する節だけを出す。
// - /<locale>/specdojo/ 配下: specdojo の節だけ
// - /<locale>/projects/<id>/ 配下: その project の節だけ
// - それ以外のトップレベル（product など）: そのディレクトリの節だけ
// - どれにも当たらないページ（/<locale>/ のトップなど）: 各節の入口リンクだけ
const makeSidebarMulti = (
  locale: Locale,
  autoItems: SidebarItem[],
  handbookItem?: SidebarItem,
  productRepoItems: SidebarItem[] = [],
): SidebarMulti => {
  const sections: { key: string; items: SidebarItem[]; entry: SidebarItem }[] = [];

  if (handbookItem) {
    sections.push({
      key: `/${locale}/specdojo/`,
      items: [handbookItem],
      entry: { text: handbookItem.text, link: handbookItem.link },
    });
  }

  for (const item of autoItems) {
    const link = firstSidebarLink(item);
    const key = link ? sidebarKeyFromLink(link, 2) : undefined;
    if (!key) continue;

    if (key === `/${locale}/projects/` && item.items) {
      for (const project of item.items) {
        const projectLink = firstSidebarLink(project);
        const projectKey = projectLink ? sidebarKeyFromLink(projectLink, 3) : undefined;
        if (!projectKey) continue;
        sections.push({
          key: projectKey,
          items: [{ ...project, collapsed: false }],
          entry: { text: `${item.text ?? ""}: ${project.text ?? ""}`, link: projectLink },
        });
      }
      continue;
    }

    sections.push({
      key,
      items: [{ ...item, collapsed: false }],
      entry: { text: item.text, link: item.link ?? link },
    });
  }

  // 取り込んだ product の文書は、リポジトリごとの節（/<locale>/product/<name>/）にする。
  // VitePress は長いキーを優先するため、project 自身の /<locale>/product/ の節とは分かれる。
  for (const item of productRepoItems) {
    if (!item.link) continue;
    sections.push({ key: item.link, items: [item], entry: { text: item.text, link: item.link } });
  }

  const multi: SidebarMulti = {};
  for (const section of sections) {
    multi[section.key] = [...(multi[section.key] ?? []), ...section.items];
  }
  if (sections.length > 0) {
    multi[`/${locale}/`] = sections.map((section) => section.entry);
  }
  return multi;
};

function buildSidebars(): { ja: SidebarMulti; en: SidebarMulti } {
  execResultStartedAtCache.clear();
  catalogDomainCache.clear();
  const specdojoItem = makeSpecdojoItem();
  // SPECDOJO_DOCS_PRODUCT_LABEL があれば、workspace 自身のプロダクトの区画の見出しを
  // 「プロダクト: <名前>」にし、取り込んだリポジトリの区画と並べて区別する（PJR-2TQS）。
  const ownItems = labelOwnProductSection(makeSidebar("ja"), "ja", resolveOwnProductLabel());
  const productRepoItems = makeProductRepoSidebarItems();
  return {
    // projects では SpecDojo の文書を載せないため、その節を作らない。
    ja: makeSidebarMulti("ja", ownItems, projectsOnly ? undefined : specdojoItem, [
      ...makeManagedProjectSidebarItems(),
      ...productRepoItems,
    ]),
    en: makeSidebarMulti("en", makeSidebar("en"), makeEnglishSpecdojoItem(specdojoItem)),
  };
}

// 上のメニューの project の入口（project-nav.ts）。手元の project はその概要へ、手元に無く
// external_projects に宣言した project は相手のリポジトリの概要の URL（projectSiteUrl があれば
// そのサイトのページ）へ向ける。
function projectNavItem(links: DocLinks): ReturnType<typeof buildProjectNavItem> {
  return buildProjectNavItem(
    {
      localProjects: listLocalProjects(
        WORKSPACE_ROOT,
        (directory) => !projectsOnly || isProjectsScopePath(`${directory}/index.md`),
      ).filter(({ directory }) => !isExcludedByCoordinator(directory)),
      localDocIndex: links.projectDocIndex,
      externalProjectIds: externalLinkSources
        .filter((source) => !coordinatorDocs?.managedAliases.has(source.alias))
        .map((source) => source.projectId),
      externalDocLinks: links.externalDocLinks,
    },
    warnOnce("project-nav"),
  );
}
// 統括の dev では、取り込んだ project とプロダクトも上のメニューから開けるようにする。
const buildManagedNav = (links: DocLinks) =>
  [
    addNavLinks(
      PROJECT_NAV_TEXT,
      projectNavItem(links),
      managedProjects.map(({ text, docsRelativeDir }) => ({ text, link: `/${docsRelativeDir}/` })),
    ),
    addNavLinks(
      PRODUCT_REPO_SECTION_PREFIX,
      undefined,
      coordinatorDocs?.isIncluded
        ? stagedProducts.map((product) => ({
            text: product.label ?? product.name,
            link: `/${product.docsRelativeDir}/`,
          }))
        : [],
    ),
  ].filter((item) => item !== undefined);

// 言語ごとの設定のうち、文書の一覧から決まる部分（ホームのリンク、上のメニュー、サイドバー）。
function buildNavigation(links: DocLinks) {
  const sidebars = buildSidebars();
  const jaHomeLink = resolveJaHomeLink();
  return {
    jaHomeLink,
    ja: {
      nav: [
        { text: "ホーム", link: jaHomeLink },
        { text: "SpecDojo", link: specdojoNavLink },
        ...buildManagedNav(links),
        ...(siteChannel.channel === "next"
          ? [{ text: "リリースの版", link: siteChannel.stableUrl }]
          : []),
      ],
      sidebar: sidebars.ja,
    },
    en: { nav: [{ text: "Home", link: "/en/" }], sidebar: sidebars.en },
  };
}
const navigation = buildNavigation(docLinks);

const siteLocales = {
  ja: {
    label: "日本語",
    lang: "ja",
    // 言語メニューで押したときのリンク先（日本語トップ）
    link: navigation.jaHomeLink,
    themeConfig: { ...navigation.ja, langMenuLabel: "言語" },
  },
  en: {
    label: "English",
    lang: "en",
    link: "/en/",
    themeConfig: { ...navigation.en, langMenuLabel: "Language" },
  },
};

// dev で、今の文書からサイドバーと [[id]] の索引を作り直す。途中で失敗したら、前の内容を保つ。
// VitePress は siteLocales をそのまま持ち続けるため、中身を置き換える。
function refreshNavigation(): void {
  kataStaging.refreshEntryPages();
  const nextLinks = buildDocLinks();
  const next = buildNavigation(nextLinks);
  docLinks = nextLinks;
  siteLocales.ja.link = next.jaHomeLink;
  Object.assign(siteLocales.ja.themeConfig, next.ja);
  Object.assign(siteLocales.en.themeConfig, next.en);
}

// 起動の後に足したページには、VitePress が rewrites を通す前のパス（"docs/ja/..."）を渡すため、
// 起動時からあるページと同じ "ja/..." の形にそろえる。
const toSitePath = (relativePath: string): string =>
  isDev ? relativePath.replace(/^docs\/(?=(?:ja|en)\/|index\.md$)/, "") : relativePath;
const currentPathOf = (env: unknown): string | undefined => {
  const relativePath = (env as { relativePath?: string } | undefined)?.relativePath;
  return relativePath === undefined ? undefined : toSitePath(relativePath);
};

/** SpecDojo が themeConfig に足す項目（開発中の版の帯とリリースの版へのリンク、theme/NextChannelBanner.vue）。 */
interface SpecDojoThemeConfig extends DefaultTheme.Config {
  specdojoChannel?: string;
  specdojoStableUrl?: string;
}

export default defineConfigWithTheme<SpecDojoThemeConfig>({
  title: "SpecDojo",
  description: "Documentation for SpecDojo",
  base,

  // `.vitepress/**` を workspace から走査せず、docs と同梱文書を重ねたツリーだけを走査する。
  srcDir: kataStaging.stagingRoot,
  // ビルド結果と cache は package の中（node_modules 配下）ではなく、閲覧対象の workspace 側へ置く。
  // package の中に置くと利用者が出力を見つけにくく、npm ci で消え、package を共有する
  // 複数 workspace の出力が混ざる。置き場所は VitePress の既定と同じ <workspace>/.vitepress/ とする。
  outDir: path.join(WORKSPACE_ROOT, ".vitepress", "dist"),
  cacheDir: path.join(WORKSPACE_ROOT, ".vitepress", "cache"),

  // 閲覧用ツリーには docs/ だけを置く。出力・cache・利用者の設定はツリーの外にあり、
  // ページ走査に入らない。exec の plan / result は引き続き公開対象から外す。
  srcExclude: [
    "*.md",
    ".vitepress/**",
    "local/**",
    "workspaces/**",
    "templates/**",
    "logs/**",
    "packages/**",
    ...TRASH_SRC_EXCLUDE,
    // dev では plan / result 以外の実行記録も外す（--with-exec-records で含める）。build は変えない。
    ...resolveExecRecordSrcExclude({
      command: process.env.SPECDOJO_DOCS_COMMAND,
      includeExecRecords: process.env.SPECDOJO_DOCS_WITH_EXEC_RECORDS === "1",
    }),
  ],

  // サイト設定（サイドバーを含む）とページのハッシュ表は、既定では全ページの HTML へ
  // インライン展開される。ページ数が多いため、共有の JS チャンクへ切り出して 1 回だけ配信する。
  metaChunk: true,

  // サイドバー折りたたみ状態の復元（初回描画前に同期実行し、ちらつきを防ぐ）
  head: [
    [
      "script",
      {},
      `(function(){try{if(localStorage.getItem('vp-sidebar-collapsed')==='true'){document.documentElement.classList.add('vp-sidebar-collapsed')}}catch(e){}})()`,
    ],
    ...channelHeadTags(siteChannel),
  ],

  // 物理パスは docs/ja, docs/en のままで、
  // 公開URL（および i18n のロケール判定）は /ja/, /en/ に揃える。
  // package 参照中の kata はステージングに置き、利用リポジトリの docs/ja と同じ URL へ写像する。
  rewrites: {
    "docs/index.md": "index.md",
    "docs/ja/:rest*": "ja/:rest*",
    "docs/en/:rest*": "en/:rest*",
  },

  // ステージングした package 文書から SpecDojo 開発リポジトリ固有の文書へのリンクだけを許容する。
  // ステージングしていない（SpecDojo 自身のリポジトリなど）場合は従来どおり全 dead link を検出する。
  ...(kataStaging.staged > 0 ? { ignoreDeadLinks: [...STAGED_PACKAGE_DEAD_LINK_PATTERNS] } : {}),

  themeConfig: {
    // 開発中の版の帯とリリースの版へのリンクに使う（theme/index.ts の NextChannelBanner）。
    specdojoChannel: siteChannel.channel,
    specdojoStableUrl: siteChannel.stableUrl,
    // 右の目次（aside）を既定で出さず、本文の上の「On this page」のドロップダウン（local nav）に任せる（PJR-EKEJ）。
    // 1280px 以上でも local nav を出す規則は theme/custom.css。frontmatter の aside はこの既定より優先される。
    aside: false,
    // ビルド時に生成したインデックスでブラウザ内検索を行う（外部サービス不要）
    search: {
      provider: "local",
      options: {
        _render: renderSearchHtml,
        miniSearch: {
          options: {
            tokenize: tokenizeSearchText,
          },
        },
        locales: {
          ja: {
            translations: {
              button: {
                buttonText: "検索",
                buttonAriaLabel: "検索",
              },
              modal: {
                displayDetails: "詳細を表示",
                resetButtonTitle: "検索条件をリセット",
                backButtonTitle: "検索を閉じる",
                noResultsText: "検索結果が見つかりませんでした",
                footer: {
                  selectText: "選択",
                  selectKeyAriaLabel: "enter",
                  navigateText: "移動",
                  navigateUpKeyAriaLabel: "上矢印",
                  navigateDownKeyAriaLabel: "下矢印",
                  closeText: "閉じる",
                  closeKeyAriaLabel: "esc",
                },
              },
            },
          },
        },
      },
    },
  },

  locales: siteLocales,

  // FrontmatterTable が doc id をリンク表示できるよう、解決済み href を pageData へ載せる。
  transformPageData(pageData) {
    // 起動の後に足したページでも、言語ごとのサイドバーが選ばれるようにする。
    pageData.relativePath = toSitePath(pageData.relativePath);
    const frontmatterDocLinks = collectFrontmatterDocLinks(
      pageData.frontmatter,
      pageData.relativePath,
    );
    const docId = getSpecdojoDocId(pageData.frontmatter);
    const gradeSummary = docId
      ? gradeSummaries.read(docId, {
          filePath: pageData.filePath,
          locale: pageData.relativePath.startsWith("ja/") ? "ja" : "en",
        })
      : undefined;
    const docStatus = collectDocStatus(pageData.frontmatter, pageData.relativePath);
    if (Object.keys(frontmatterDocLinks).length > 0 || gradeSummary || docStatus) {
      return {
        ...(Object.keys(frontmatterDocLinks).length > 0 ? { frontmatterDocLinks } : {}),
        ...(gradeSummary ? { gradeSummary: encodeGradeSummary(gradeSummary) } : {}),
        ...(docStatus ? { docStatus } : {}),
      };
    }
  },

  buildEnd() {
    publishSchemaAssets(
      WORKSPACE_ROOT,
      path.join(WORKSPACE_ROOT, ".vitepress", "dist"),
      siteChannel.channel,
    );
    gradeSummaries.warnIfNothingFound();
  },

  markdown: {
    // VitePress は描画の結果を文書の中身だけをキーに覚えるため、中身の変わらない文書の [[id]] が
    // 古いまま残る。dev では覚えさせず、Vite が持つ結果だけを使う（navigation-refresh.ts が捨てる）。
    ...(isDev ? { cache: false } : {}),
    //
    // ```mermaid ... ``` のコードブロックを
    // <img src="/mermaid/<hash>.svg"> に差し替える
    // （Markdownファイルは書き換えない。HTML生成時だけ差し替え）
    //
    config: (md) => {
      // front matter の title を先頭H1として注入（既にH1があれば何もしない）
      md.core.ruler.after("block", "frontmatter-h1", (state: any) => {
        const fmTitle = state.env?.frontmatter?.title;
        if (!fmTitle) return;

        const hasH1 = state.tokens.some((t: any) => t.type === "heading_open" && t.tag === "h1");
        if (hasH1) return;

        const Token = state.Token;
        const open = new Token("heading_open", "h1", 1);
        open.markup = "#";
        open.block = true;

        const inline = new Token("inline", "", 0);
        inline.content = String(fmTitle);
        inline.children = [];

        const close = new Token("heading_close", "h1", -1);
        close.markup = "#";
        close.block = true;

        // 文書の先頭に H1 を差し込む
        state.tokens.unshift(close);
        state.tokens.unshift(inline);
        state.tokens.unshift(open);
      });

      // インラインコード `...` は必ず v-pre を付けて出力
      //    → `{{ ... }}` を Vue がパースしなくなる
      md.renderer.rules.code_inline = (tokens, idx) => {
        const token = tokens[idx];
        const content = md.utils.escapeHtml(token.content);
        return `<code v-pre>${content}</code>`;
      };

      // srcExclude した plan / result への Markdown リンクは、元文書を書き換えず
      // GitHub のファイル表示へ付け替える。外部 URL 化により dead link 検査も維持できる。
      const defaultLinkOpen = md.renderer.rules.link_open;
      md.renderer.rules.link_open = (tokens, idx, options, env, self) => {
        const token = tokens[idx];
        const href = token.attrGet("href");
        const currentRelPath = currentPathOf(env);
        const { coordinatorLinks } = docLinks;
        if (href && currentRelPath && coordinatorLinks?.isMountedPage(currentRelPath)) {
          // 取り込んだ文書の実行の記録の正本は別のリポジトリにあるため、GitHub へは付け替えない。
          token.attrSet("href", coordinatorLinks.rewriteHref(href, currentRelPath));
        } else if (href && currentRelPath) {
          const sourceHref = rewriteExecRecordMarkdownHref(href, currentRelPath, GITHUB_SOURCE);
          token.attrSet(
            "href",
            sourceHref === href
              ? rewriteProductScopeMarkdownHref(href, currentRelPath, siteScope)
              : sourceHref,
          );
        }
        return defaultLinkOpen
          ? defaultLinkOpen(tokens, idx, options, env, self)
          : self.renderToken(tokens, idx, options);
      };

      const defaultFence = md.renderer.rules.fence;

      md.renderer.rules.fence = (tokens, idx, options, env, self) => {
        const token = tokens[idx];
        const info = (token.info || "").trim();

        // srcDir の切り替え後も、@/src/... など利用側のコードスニペットを解決する。
        const snippet = token as typeof token & { src?: string[] };
        if (snippet.src?.[0]) {
          const relative = path.relative(kataStaging.stagingRoot, snippet.src[0]);
          const original = path.join(WORKSPACE_ROOT, relative);
          if (!relative.startsWith("..") && !path.isAbsolute(relative) && existsSync(original)) {
            snippet.src[0] = original;
          }
        }

        if (info === "mermaid" || info.split(/\s/)[0] === "d2") {
          const code = token.content.trim();
          // 生成側と同じキー（CLI の版・配置設定・コード）で SVG 名を求める
          const kind = info === "mermaid" ? "mermaid" : "d2";
          const id = kind === "mermaid" ? mermaidSvgId(code) : d2SvgId(code);
          const src = `${base}${kind}/${id}.svg`;

          // 800x800 を超える場合はスクロールさせるためのラッパーを用意
          // 具体的な判定は CSS / JS 側で行う想定（ここではクラスだけ付与）
          return `
              <p class="mermaid-container">
                <img :src="'${src}'" alt="${kind} diagram" loading="lazy" class="mermaid-image">
              </p>\n`;
        }

        if (isChatFence(info)) {
          return renderChat(token.content, info);
        }

        // それ以外のコードブロックはデフォルトの描画
        return defaultFence
          ? defaultFence(tokens, idx, options, env, self)
          : self.renderToken(tokens, idx, options);
      };

      // [[id]] wikilink → VitePress 内部リンク
      md.inline.ruler.before("link", "specdojo_wikilink", (state: any, silent: boolean) => {
        const pos = state.pos;
        if (state.src.charCodeAt(pos) !== 0x5b || state.src.charCodeAt(pos + 1) !== 0x5b)
          return false;

        const closeIndex = state.src.indexOf("]]", pos + 2);
        if (closeIndex === -1 || closeIndex > state.posMax) return false;

        const inner = state.src.slice(pos + 2, closeIndex);
        const pipeIdx = inner.indexOf("|");
        const id = pipeIdx === -1 ? inner : inner.slice(0, pipeIdx);
        const displayText = pipeIdx === -1 ? id : inner.slice(pipeIdx + 1);
        if (!/^[a-z][a-z0-9:_-]+$/.test(id)) return false;

        if (!silent) {
          const { coordinatorLinks, docIndex, externalDocLinks, localDocIds } = docLinks;
          const currentRelPath = currentPathOf(state.env);
          const managed = coordinatorLinks?.resolve(id, currentRelPath);
          const classified =
            managed && managed.kind !== "page"
              ? managed
              : classifyDocLink(id, localDocIds, externalDocLinks);
          // projects では、表で引けない id をリンクを書いた文書の project から引き直す。
          const scoped =
            classified.kind === "unresolved"
              ? productScopeLinks?.resolve(id, currentRelPath)
              : undefined;
          const target = scoped ? { kind: "external" as const, href: scoped.href } : classified;
          if (!managed && target.kind === "local") {
            docLinks.reportAmbiguousWikilink(id, currentRelPath);
          }
          const entry =
            managed?.kind === "page"
              ? managed.path
              : target.kind === "local"
                ? docIndex[id]
                : undefined;
          const sourceLink = managed
            ? undefined
            : resolveExecRecordWikilink(inner, docIndex, GITHUB_SOURCE);
          if (sourceLink) {
            let token = state.push("link_open", "a", 1);
            token.attrSet("href", sourceLink.href);
            token = state.push("text", "", 0);
            token.content = sourceLink.displayText;
            state.push("link_close", "a", -1);
          } else if (entry) {
            const entryPath = stripEntryLineSuffix(entry);

            // YAML は表示用生成ページがあればそちらへ付け替える（なければ元パスのまま）。
            const renderablePath = toRenderableEntryPath(entryPath) ?? entryPath;

            // Index entries are workspace-root-relative ("docs/ja/...").
            // Strip "docs/" to get docs-root-relative path ("ja/...").
            const docsRelTarget = renderablePath.startsWith("docs/")
              ? renderablePath.slice(5)
              : renderablePath;

            // Compute href relative to the current file (VitePress sets env.relativePath)
            let href: string;
            if (currentRelPath) {
              const rel = path
                .relative(path.dirname(currentRelPath), docsRelTarget)
                .replace(/\\/g, "/");
              href = rel.startsWith(".") ? rel : "./" + rel;
            } else {
              href = "/" + docsRelTarget;
            }

            let token = state.push("link_open", "a", 1);
            token.attrSet("href", href);
            token = state.push("text", "", 0);
            token.content = displayText;
            state.push("link_close", "a", -1);
          } else if (target.kind === "external") {
            let token = state.push("link_open", "a", 1);
            token.attrSet("href", target.href);
            token.attrSet("target", "_blank");
            token.attrSet("rel", "noreferrer");
            token = state.push("text", "", 0);
            token.content = displayText;
            state.push("link_close", "a", -1);
          } else {
            reportUnresolvedWikilink(id, currentRelPath);
            const token = state.push("text", "", 0);
            token.content = `[[${inner}]]`;
          }
        }

        state.pos = closeIndex + 2;
        return true;
      });
    },
  },

  vite: {
    publicDir: path.join(WORKSPACE_ROOT, "public"),
    ...(coordinatorDocs?.isIncluded
      ? { server: { watch: { ignored: [createMountWatchIgnore(coordinatorDocs.mounts)] } } }
      : {}),
    plugins: [
      stagingSourcesSync(kataStaging.sources),
      ...(displayedDocs
        ? [
            navigationRefresh({
              stagingRoot: kataStaging.stagingRoot,
              displayedDocs,
              refresh: refreshNavigation,
              indexFiles: documentRoots.map((root) => path.join(root, DOC_INDEX_RELATIVE_PATH)),
              settingsFiles: [
                ...documentRoots.map((root) => path.join(root, SHARED_CONFIG_RELATIVE_PATH)),
                ...resolveLocalConfigPaths(WORKSPACE_ROOT),
              ],
            }),
          ]
        : []),
      mermaidSvgAutoGenerate({ rootDir: SITE_CONTENT_ROOT, outDir: MERMAID_OUT_DIR }),
      mermaidAssets(MERMAID_OUT_DIR, base),
      d2SvgAutoGenerate({
        rootDir: SITE_CONTENT_ROOT,
        outDir: D2_OUT_DIR,
        sources: kataStaging.sources,
        cliState: d2CliState,
      }),
      mermaidAssets(D2_OUT_DIR, base, "d2", () =>
        d2CliState.missing ? D2_MISSING_SVG : undefined,
      ),
    ],
    build: {
      // 最大のチャンクはローカル検索インデックス（@localSearchIndex*）で、
      // 検索モーダルを開いたときだけ動的 import される遅延ロード対象。
      // ドキュメント増加に伴い 500kB を超えるが初期表示には影響しないため、
      // 警告しきい値を引き上げて誤検知を抑制する。
      chunkSizeWarningLimit: 3000,
    },
  },
});
