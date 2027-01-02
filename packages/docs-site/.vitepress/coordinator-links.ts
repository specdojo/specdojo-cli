import { existsSync, readFileSync } from "node:fs";
import * as path from "node:path";
import { envForRepository, repositoryKeyOf } from "./coordinator-docs.js";
import type { CoordinatorDocs, SiteProduct, SiteProject } from "./coordinator-docs.js";
import { readDisplayedDocs } from "./displayed-docs.js";
import type { DisplayedDocs } from "./displayed-docs.js";
import {
  DOC_INDEX_RELATIVE_PATH,
  collectExternalDocLinks,
  loadExternalProjectLinkSources,
  loadExternalProjects,
} from "./external-links.js";
import type { ExternalDocLink, ExternalProject } from "./external-links.js";
import { ownValue } from "./own-value.js";
import { PRODUCT_DOCS_RELATIVE_DIR } from "./product-repos.js";
import type { Warn } from "./product-repos.js";
import { isTrashedSitePath } from "./trash-paths.js";

// 統括の dev で、文書どうしのリンクを、リンクを書いた文書の project から見て解決する。
// 別のリポジトリに同じ ID の project や同じ名前のプロダクトがあるため、id だけでは行き先を決めない。

export type CoordinatorLinkTarget =
  // 閲覧用ツリーのページ（"docs/ja/..." の .md）。
  { kind: "page"; path: string } | { kind: "external"; href: string } | { kind: "unresolved" };

export type CoordinatorLinks = {
  // undefined は、利用リポジトリの索引と今までの規則で解決することを示す。
  resolve: (
    id: string,
    currentRelPath: string | undefined,
    options?: { warn?: boolean },
  ) => CoordinatorLinkTarget | undefined;
  // 取り込んだ文書の、ほかの文書への相対の Markdown のリンクを、画面の中のページへ付け替える。
  rewriteHref: (href: string, currentRelPath: string) => string;
  // 利用リポジトリの外から取り込んだページか。
  isMountedPage: (currentRelPath: string | undefined) => boolean;
};

type DocIds = Map<string, string>;
// "ambiguous" は候補が 2 つ以上あり、決め打ちしないことを示す。"missing" は、id の接頭辞が画面に
// 出している project を指すのに、その project に文書が無いことを示す。undefined は、id の指す先が
// 画面に出しているものの中に無いことを示す。
type Found = string | "ambiguous" | "missing" | undefined;

const defaultWarn: Warn = (message) => console.warn(`[coordinator] ${message}`);

function isWithin(dir: string, file: string): boolean {
  return file.startsWith(`${dir}/`);
}

function only(pages: readonly (string | undefined)[]): Found {
  const found = new Set(pages.filter((page) => page !== undefined));
  return found.size > 1 ? "ambiguous" : [...found][0];
}

// プロダクトを使う project ごとの結果をまとめる。どれかで見つかれば、ほかに無いことは問わない。
function merge(results: readonly Found[]): Found {
  return (
    only(results.filter((found) => found !== "missing")) ??
    (results.includes("missing") ? "missing" : undefined)
  );
}

function readEntries(treeRoot: string): Record<string, string> {
  try {
    const parsed = JSON.parse(
      readFileSync(path.join(treeRoot, DOC_INDEX_RELATIVE_PATH), "utf8"),
    ) as { entries?: unknown };
    return typeof parsed.entries === "object" && parsed.entries !== null
      ? (parsed.entries as Record<string, string>)
      : {};
  } catch {
    return {};
  }
}

export function createCoordinatorLinks(
  docs: CoordinatorDocs,
  options: {
    stagingRoot: string;
    // 利用リポジトリの索引にある id。利用リポジトリの文書から書いたリンクは、これを優先する。
    ownDocIds: ReadonlySet<string>;
    // 閲覧用ツリーの文書の一覧。省略時はここで読む。
    displayedDocs?: DisplayedDocs;
    projectSiteUrl?: string;
    env?: NodeJS.ProcessEnv;
    warn?: Warn;
  },
): CoordinatorLinks {
  const { stagingRoot, ownDocIds } = options;
  const warn = options.warn ?? defaultWarn;
  const displayedDocs = options.displayedDocs ?? readDisplayedDocs(stagingRoot);
  const coordinator = docs.projects[0]!;
  const mountedDirs = [...docs.projects, ...docs.products]
    .filter((entry) => entry.isMounted)
    .map((entry) => entry.siteDir);

  const isPage = (page: string): boolean => existsSync(path.join(stagingRoot, page));
  // YAML は、yaml-pages が同じ階層の generated/ に作ったページがあるときだけ表示できる。
  const toPage = (file: string): string | undefined => {
    const page = /\.ya?ml$/.test(file)
      ? path.posix.join(
          path.posix.dirname(file),
          "generated",
          path.posix.basename(file).replace(/\.ya?ml$/, ".md"),
        )
      : file;
    return page.endsWith(".md") && isPage(page) ? page : undefined;
  };

  // 閲覧用ツリーの Markdown の id と、元のリポジトリの索引にある YAML の中の id を引く表。
  const collectIds = (siteDir: string, treeRoot: string, sourceDir: string): DocIds => {
    const ids: DocIds = new Map();
    const nested = mountedDirs.filter((dir) => dir !== siteDir && isWithin(siteDir, dir));
    for (const file of displayedDocs.markdownUnder(siteDir)) {
      if (isTrashedSitePath(file) || nested.some((dir) => isWithin(dir, file))) continue;
      const id = displayedDocs.idOf(file);
      if (id && !ids.has(id)) ids.set(id, file);
    }
    // 索引は古いことがあるため、ページの今の id が索引と違うときは、YAML の中の id（行番号付き）だけを使う。
    for (const [id, entry] of Object.entries(readEntries(treeRoot))) {
      const file = typeof entry === "string" ? entry.replace(/:\d+$/, "") : "";
      if (ids.has(id) || !isWithin(sourceDir, file)) continue;
      const page = toPage(`${siteDir}/${file.slice(sourceDir.length + 1)}`);
      if (page && (file !== entry || displayedDocs.idOf(page) === undefined)) ids.set(id, page);
    }
    return ids;
  };
  const projectIds = new Map<SiteProject, DocIds>(
    docs.projects.map((project) => [
      project,
      collectIds(project.siteDir, project.treeRoot, project.baseDir),
    ]),
  );
  const productIds = new Map<SiteProduct, DocIds>(
    docs.products.map((product) => [
      product,
      collectIds(product.siteDir, product.root, PRODUCT_DOCS_RELATIVE_DIR),
    ]),
  );

  const env = options.env ?? process.env;
  const envOf = (project: SiteProject): NodeJS.ProcessEnv =>
    envForRepository(env, project.repositoryKey === coordinator.repositoryKey);
  const externals = new Map<string, readonly (ExternalProject & { key: string })[]>();
  const externalProjectsOf = (project: SiteProject) => {
    let found = externals.get(project.treeRoot);
    if (!found) {
      found = loadExternalProjects(project.treeRoot, envOf(project), () => {}).map((external) => ({
        ...external,
        key: repositoryKeyOf(external.root),
      }));
      externals.set(project.treeRoot, found);
    }
    return found;
  };
  // 表示していない project の文書だけを、その project の設定の source_url へ向ける。
  const externalUrls = new Map<string, Record<string, ExternalDocLink>>();
  const externalUrlOf = (project: SiteProject, id: string): string | undefined => {
    let links = externalUrls.get(project.treeRoot);
    if (!links) {
      links = collectExternalDocLinks(
        loadExternalProjectLinkSources(project.treeRoot, envOf(project), () => {}),
        () => {},
        { projectSiteUrl: options.projectSiteUrl },
      );
      externalUrls.set(project.treeRoot, links);
    }
    return ownValue(links, id)?.href;
  };

  const productsOf = (project: SiteProject): { product: SiteProduct; name: string }[] =>
    docs.products.flatMap((product) =>
      product.users
        .filter((user) => user.project === project)
        .map((user) => ({ product, name: user.name })),
    );

  // project の中で書いた id を引く。自分の文書、自分の repos、同じリポジトリの project、
  // 自分のリポジトリが宣言した external_projects の順に探す。
  const findInProject = (project: SiteProject, id: string): Found => {
    const own = projectIds.get(project)!.get(id);
    if (own) return own;
    const separator = id.indexOf(":");
    const products = productsOf(project);
    if (separator < 0) return only(products.map(({ product }) => productIds.get(product)!.get(id)));
    const namespace = id.slice(0, separator);
    const localId = id.slice(separator + 1);
    for (const { product, name } of products) {
      const ids = productIds.get(product)!;
      const page = name === namespace ? (ids.get(localId) ?? ids.get(id)) : undefined;
      if (page) return page;
    }
    const sibling = docs.projects.find(
      (other) => other.repositoryKey === project.repositoryKey && other.projectId === namespace,
    );
    if (sibling) return projectIds.get(sibling)!.get(id) ?? "missing";
    const declared = externalProjectsOf(project);
    const external =
      declared.find((candidate) => candidate.alias === namespace) ??
      declared.find((candidate) => candidate.projectId === namespace);
    const target =
      external &&
      docs.projects.find(
        (other) => other.repositoryKey === external.key && other.projectId === external.projectId,
      );
    return target && (projectIds.get(target)!.get(`${target.projectId}:${localId}`) ?? "missing");
  };

  // 検索の索引を作るときは、rewrites を通す前の "docs/ja/..." の形で渡ってくる。
  const toPagePath = (relPath: string | undefined): string | undefined =>
    relPath === undefined
      ? undefined
      : `docs/${relPath.replace(/\\/g, "/").replace(/^docs\//, "")}`;
  const projectOf = (page: string): SiteProject | undefined =>
    docs.projects.find((project) => isWithin(project.siteDir, page));
  // 利用リポジトリ自身のプロダクト（docs/ja/product）の中に、取り込んだプロダクトの置き場がある。
  const productOf = (page: string): SiteProduct | undefined =>
    docs.products
      .filter((product) => isWithin(product.siteDir, page))
      .sort((left, right) => right.siteDir.length - left.siteDir.length)[0];

  const reported = new Set<string>();
  const toTarget = (
    found: Found,
    id: string,
    page: string,
    shouldWarn: boolean,
  ): CoordinatorLinkTarget | undefined => {
    if (found === undefined) return undefined;
    // 外の URL は、画面に出していない project にだけ使う。同じ ID の別の project へ向けないためである。
    if (found === "missing") return { kind: "unresolved" };
    if (found !== "ambiguous") return { kind: "page", path: found };
    const key = `${page}\n${id}`;
    if (shouldWarn && !reported.has(key)) {
      reported.add(key);
      warn(
        `ambiguous wikilink "[[${id}]]" in ${page}: several displayed documents have this id; ` +
          `write [[<repo>:<id>]] or [[<project>:<id>]] to choose one`,
      );
    }
    return { kind: "unresolved" };
  };

  return {
    isMountedPage: (relPath) => {
      const page = toPagePath(relPath);
      return page !== undefined && mountedDirs.some((dir) => isWithin(dir, page));
    },
    resolve: (id, currentRelPath, { warn: shouldWarn = true } = {}) => {
      // SpecDojo の文書は、どの project から見ても同じものを表示している。
      if (id.startsWith("specdojo:")) return undefined;
      const page = toPagePath(currentRelPath) ?? "(unknown)";
      const product = productOf(page);
      if (product?.isMounted) {
        const own = productIds.get(product)!.get(id);
        const users = product.users.map((user) => user.project);
        const target = toTarget(
          own ?? merge(users.map((user) => findInProject(user, id))),
          id,
          page,
          shouldWarn,
        );
        if (target) return target;
        const href = users.map((user) => externalUrlOf(user, id)).find(Boolean);
        return href ? { kind: "external", href } : { kind: "unresolved" };
      }
      const project = projectOf(page);
      if (project?.isMounted) {
        const target = toTarget(findInProject(project, id), id, page, shouldWarn);
        if (target) return target;
        const href = externalUrlOf(project, id);
        return href ? { kind: "external", href } : { kind: "unresolved" };
      }
      // 利用リポジトリの文書。手元の索引にある id は今までどおり手元へ向ける。
      if (ownDocIds.has(id)) return undefined;
      const separator = id.indexOf(":");
      const inProject = findInProject(project ?? coordinator, id);
      if (inProject !== undefined && inProject !== "missing") {
        return toTarget(inProject, id, page, shouldWarn);
      }
      const inProducts =
        separator < 0
          ? only([...productIds.values()].map((ids) => ids.get(id)))
          : docs.products
              .filter((candidate) => candidate.name === id.slice(0, separator))
              .map((candidate) => productIds.get(candidate)!.get(id.slice(separator + 1)))[0];
      return toTarget(inProducts ?? inProject, id, page, shouldWarn);
    },
    rewriteHref: (href, currentRelPath) => {
      if (/^(?:#|\/\/|[a-z][a-z+.-]*:)/i.test(href)) return href;
      const [, hrefPath = "", suffix = ""] = /^([^?#]*)(.*)$/s.exec(href) ?? [];
      const page = toPagePath(currentRelPath)!;
      const product = productOf(page);
      const project = projectOf(page);
      const from = product?.isMounted
        ? { ...product, sourceDir: PRODUCT_DOCS_RELATIVE_DIR, treeRoot: product.root }
        : project?.isMounted
          ? { ...project, sourceDir: project.baseDir }
          : undefined;
      if (!from || hrefPath === "") return href;
      const decoded = decodePath(hrefPath);
      const sourceFile = `${from.sourceDir}/${page.slice(from.siteDir.length + 1)}`;
      const target = decoded.startsWith("/")
        ? path.posix.join("docs", decoded)
        : path.posix.join(path.posix.dirname(sourceFile), decoded);
      // 自分のフォルダの中の相対のリンクは、置き場所を保って写しているため、そのまま使える。
      if (!decoded.startsWith("/") && isWithin(from.sourceDir, target)) return href;
      const specdojo = /^docs\/((?:ja|en)\/specdojo\/.+)$/.exec(target)?.[1];
      if (specdojo) return `/${encodePath(specdojo)}${suffix}`;

      const candidates = [
        ...docs.projects.map((entry) => ({ ...entry, sourceDir: entry.baseDir })),
        ...docs.products.map((entry) => ({
          ...entry,
          sourceDir: PRODUCT_DOCS_RELATIVE_DIR,
          treeRoot: entry.root,
        })),
      ];
      // 同じリポジトリの別の作業ツリーにある文書は、リポジトリの中の位置で見つける。
      const absolute = path.resolve(from.treeRoot, target);
      for (const entry of candidates) {
        const within =
          entry.repositoryKey === from.repositoryKey
            ? target
            : path.relative(entry.treeRoot, absolute).split(path.sep).join("/");
        if (!isWithin(entry.sourceDir, within)) continue;
        const sitePath = `${entry.siteDir}/${within.slice(entry.sourceDir.length + 1)}`;
        return `/${encodePath(sitePath.slice("docs/".length))}${suffix}`;
      }
      return href;
    },
  };
}

function decodePath(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function encodePath(value: string): string {
  return value.split("/").map(encodeURIComponent).join("/");
}
