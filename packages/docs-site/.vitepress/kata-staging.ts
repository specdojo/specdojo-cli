import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  realpathSync,
  rmSync,
  statSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import * as path from "node:path";
import { readProjectEntries, writeDefaultIndexPages } from "./default-index-pages.js";
import { createDocsMountSource, refreshMountIndexPage, stageDocsMount } from "./docs-mount.js";
import type { DocsMount } from "./docs-mount.js";
import { writeSectionEntryPages } from "./section-entry-pages.js";
import { isExecRecordPath } from "./exec-record-paths.js";
import {
  PRODUCT_DOCS_RELATIVE_DIR,
  defaultIndexPage,
  isSkippedProductEntry,
  stageProductRepoDocs,
} from "./product-repos.js";
import type { ProductRepo, StagedProductRepo, Warn } from "./product-repos.js";
import { isProjectsScopeStagedFile } from "./site-scope.js";
import type { SiteScope } from "./site-scope.js";
import { copyUnlessMissing, createStagingSource } from "./staging-sources.js";
import type { StagingSource } from "./staging-sources.js";

// package 参照中（eject していない）の kata は利用リポジトリの docs/ 配下に存在しない。
// VitePress の srcDir は 1 つしか指定できないため、ビルド前に利用側 docs と package 側文書を
// ステージングへ重ね、ここを srcDir にする。
// workspace を srcDir にしたままでは `.vitepress/**` の走査除外でページが欠ける。
// srcDir 自体を切り替えればドットディレクトリの走査や symlink に頼る必要がない。
export const KATA_STAGING_DIR_NAME = ".vitepress/kata-staging";

// 複製対象は package が同梱する docs/ja/specdojo 全体とする。eject できる kata（rulebook /
// standard / recipe / sample / template）だけを複製すると、standard などが相対 Markdown
// リンクで参照する guides / references が欠け、VitePress の dead link 検査でビルドが失敗する。
// サイドバーの specdojo 節も guides などを前提に組まれている。
const KATA_RELATIVE_DIRS = ["docs/ja/specdojo"] as const;

const PACKAGE_NAME = "specdojo";

// package 同梱文書には SpecDojo 開発リポジトリ自身の設計書（docs/ja/product/...）への相対リンクが
// あり、利用リポジトリでは必ず dead link になる。VitePress の ignoreDeadLinks は URL しか
// 受け取らず参照元ページで絞れないため、ステージングを行った場合に限りこの形の URL だけを無視する。
export const STAGED_PACKAGE_DEAD_LINK_PATTERNS: readonly RegExp[] = [/^(\.\/)?(\.\.\/)+product\//];

export type KataStagingResult = {
  // VitePress の srcDir として使う、workspace の .vitepress 配下の閲覧用ツリー。
  stagingRoot: string;
  // kata の参照元 package ルート。解決できない、または workspace 自身の場合は undefined。
  packageRoot: string | undefined;
  staged: number;
  ejected: number;
  // repos で宣言したプロダクトのリポジトリから取り込んだ文書（取り込めたものだけ）。
  productRepos: StagedProductRepo[];
  // dev で利用側 docs の変更・追加・削除を反映する。削除時は同梱文書へ戻す。
  syncFile: (file: string) => void;
  // dev で監視する元のフォルダと、その変更の写し方。利用側の docs と、取り込んだリポジトリごとの組。
  sources: StagingSource[];
  // mounts で取り込んだ文書。siteDir ごとの、stagingRoot からの相対のファイル一覧。
  mountedFiles: ReadonlyMap<string, string[]>;
  // dev で、自動で用意した入口のページのリンクを、今の文書に合わせて作り直す。
  refreshEntryPages: () => void;
};

function readPackageName(packageJsonPath: string): string | undefined {
  try {
    const parsed: unknown = JSON.parse(readFileSync(packageJsonPath, "utf8"));
    if (typeof parsed === "object" && parsed !== null && "name" in parsed) {
      const name = (parsed as { name: unknown }).name;
      return typeof name === "string" ? name : undefined;
    }
  } catch {
    // package.json が無い・壊れている場合は該当なしとして扱う
  }
  return undefined;
}

function sameDirectory(first: string, second: string): boolean {
  return realPathOrResolved(first) === realPathOrResolved(second);
}

// kata の参照元 package ルートを解決する。順序は specdojo CLI の resolver と揃える。
// 1. SPECDOJO_PACKAGE_ROOT（CLI と同じ明示差し替え）
// 2. workspace から親方向へ辿った node_modules/specdojo
// workspace 自身が specdojo package の場合（SpecDojo 開発リポジトリ）は複製不要のため undefined。
export function resolveKataPackageRoot(workspaceRoot: string): string | undefined {
  const override = process.env.SPECDOJO_PACKAGE_ROOT;
  const candidate =
    override && override.trim() !== ""
      ? path.resolve(override)
      : findInstalledPackage(workspaceRoot);
  if (!candidate || sameDirectory(candidate, workspaceRoot)) return undefined;
  return candidate;
}

function findInstalledPackage(workspaceRoot: string): string | undefined {
  if (readPackageName(path.join(workspaceRoot, "package.json")) === PACKAGE_NAME) {
    return workspaceRoot;
  }
  let current = path.resolve(workspaceRoot);
  for (;;) {
    const candidate = path.join(current, "node_modules", PACKAGE_NAME);
    if (readPackageName(path.join(candidate, "package.json")) === PACKAGE_NAME) return candidate;
    const parent = path.dirname(current);
    if (parent === current) return undefined;
    current = parent;
  }
}

// kata コマンドと同じく generated/ は複製しない。順序を固定して結果を再現可能にする。
function relativeFilesBelow(root: string): string[] {
  if (!existsSync(root)) return [];
  const files: string[] = [];
  const visit = (current: string): void => {
    const relativeDirectory = path.relative(root, current).split(path.sep).join("/");
    const coreKataDirectory = new Set([
      "rulebooks",
      "standards",
      "recipes",
      "samples",
      "templates",
    ]).has(relativeDirectory);
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      if (entry.name === "generated") continue;
      const absolutePath = path.join(current, entry.name);
      if (entry.isDirectory()) {
        // core package の種類ディレクトリ直下だけを同梱 kata として扱う。
        // authority サブディレクトリは利用者・variant 所有のためステージングしない。
        if (!coreKataDirectory) visit(absolutePath);
      } else if (entry.isFile()) files.push(path.relative(root, absolutePath));
    }
  };
  visit(root);
  return files.sort();
}

const PAGE_ASSET_EXTENSIONS = new Set([".png", ".jpg", ".jpeg", ".gif", ".svg", ".webp"]);

// 実行の記録（execution/ 配下）のうち、ページとして出さない log・json・plan・result などは
// 閲覧用ツリーへ複製しない。ページ（plan / result 以外の .md）と画像は今までどおり複製する。
export function isStagingSkippedFile(relativeToDocs: string): boolean {
  const normalized = relativeToDocs.split(path.sep).join("/");
  if (!/(^|\/)execution\//.test(normalized)) return false;
  if (isExecRecordPath(normalized)) return true;
  const extension = path.extname(normalized).toLowerCase();
  return extension !== ".md" && !PAGE_ASSET_EXTENSIONS.has(extension);
}

function collectDocs(source: string, relative: string, files: Map<string, string>): void {
  if (!existsSync(source)) return;
  for (const entry of readdirSync(source, { withFileTypes: true })) {
    const from = path.join(source, entry.name);
    const rel = path.join(relative, entry.name);
    if (entry.isDirectory()) collectDocs(from, rel, files);
    else if (entry.isFile() && !isStagingSkippedFile(rel)) files.set(rel, from);
  }
}

// 複製元と同じ大きさ・更新時刻のファイルは複製し直さない（共有フォルダ上のコピーが遅いため）。
function copyIfChanged(source: string, destination: string): void {
  const sourceStat = statSync(source);
  try {
    const destinationStat = statSync(destination);
    if (
      destinationStat.size === sourceStat.size &&
      // 書き戻した更新時刻は 1 ミリ秒未満の端数が落ちるため、1 ミリ秒の幅を持たせて比べる
      Math.abs(destinationStat.mtimeMs - sourceStat.mtimeMs) < 1
    ) {
      return;
    }
  } catch {
    // 無ければ複製する
  }
  mkdirSync(path.dirname(destination), { recursive: true });
  copyFileSync(source, destination);
  utimesSync(destination, sourceStat.atime, sourceStat.mtime);
}

// 期待する一覧に無いファイルと空ディレクトリを消す。
function pruneStaging(directory: string, root: string, expected: Set<string>): boolean {
  let isEmpty = true;
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const absolutePath = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      if (pruneStaging(absolutePath, root, expected)) rmSync(absolutePath, { recursive: true });
      else isEmpty = false;
    } else if (expected.has(path.relative(root, absolutePath))) {
      isEmpty = false;
    } else {
      rmSync(absolutePath, { force: true });
    }
  }
  return isEmpty;
}

// 取り込んだリポジトリの docs/ja/product/ の変更を、起動時の stageProductRepoDocs と同じ規則で写す。
function createProductRepoSource(
  workspaceRoot: string,
  stagingRoot: string,
  repo: StagedProductRepo,
): StagingSource {
  const relativeDir = path.join(PRODUCT_DOCS_RELATIVE_DIR, repo.name);
  return createStagingSource({
    sourceDir: path.join(repo.root, PRODUCT_DOCS_RELATIVE_DIR),
    destinationDir: path.join(stagingRoot, relativeDir),
    accepts: (relativePath) =>
      !relativePath.split(path.sep).some(isSkippedProductEntry) &&
      // dev の途中で利用リポジトリに同じ場所ができたら、利用リポジトリ側を優先する。
      !existsSync(path.join(workspaceRoot, relativeDir)),
    fallback: (relativePath) =>
      relativePath === "index.md" ? defaultIndexPage(repo.name, repo.label) : undefined,
  });
}

// package 側の kata をステージングへ複製する。前回のステージングは差分だけ更新し、
// package の更新や eject で消えた kata は期待一覧との差で削除して古いまま残らないようにする。
// eject 済み（利用リポジトリ側に同じ相対パスがある）ファイルは複製せず、利用リポジトリ側を採用する。
export type KataStagingOptions = {
  // docs/ja/product/<name>/ へ取り込むプロダクトのリポジトリ。省略時は取り込まない。
  productRepos?: readonly ProductRepo[];
  // projects では project の文書（docs/<locale>/projects/）とサイトの入口だけを写し、
  // package の SpecDojo の文書とプロダクトの文書を写さない（PJR-56GF）。省略時は all。
  scope?: SiteScope;
  // 統括の dev で取り込む、管理する project とプロダクトの文書（coordinator-docs.ts）。
  mounts?: readonly DocsMount[];
  // 写さない利用側の文書（workspace からの相対のフォルダ）と、入口のページを用意しない project。
  excludedDirs?: readonly string[];
  excludedProjects?: ReadonlySet<string>;
  warn?: Warn;
};

export function stageBundledKata(
  workspaceRoot: string,
  options: KataStagingOptions = {},
): KataStagingResult {
  const stagingRoot = path.join(workspaceRoot, KATA_STAGING_DIR_NAME);
  mkdirSync(path.join(stagingRoot, "docs"), { recursive: true });
  const workspaceDocs = path.join(workspaceRoot, "docs");
  const projectsOnly = options.scope === "projects";
  const excludedDirs = (options.excludedDirs ?? []).map((dir) => path.join(dir, path.sep));
  const isScopedOut = (relativePath: string): boolean =>
    (projectsOnly && !isProjectsScopeStagedFile(relativePath)) ||
    excludedDirs.some((dir) => relativePath.startsWith(dir));
  const expected = new Set<string>([".gitignore"]);
  const workspaceFiles = new Map<string, string>();
  collectDocs(workspaceDocs, "docs", workspaceFiles);
  for (const [relativePath, from] of workspaceFiles) {
    if (isScopedOut(relativePath)) continue;
    expected.add(relativePath);
    copyIfChanged(from, path.join(stagingRoot, relativePath));
  }

  const packageRoot = resolveKataPackageRoot(workspaceRoot);
  const bundledFiles = new Map<string, string>();

  let staged = 0;
  let ejected = 0;
  // projects でも packageRoot は返す（SpecDojo の文書への wikilink を外の URL へ引くのに使う）。
  for (const relativeDir of KATA_RELATIVE_DIRS) {
    if (!packageRoot || projectsOnly) break;
    const bundledDir = path.join(packageRoot, relativeDir);
    const repositoryDir = path.join(workspaceRoot, relativeDir);
    for (const file of relativeFilesBelow(bundledDir)) {
      bundledFiles.set(path.join(relativeDir, file), path.join(bundledDir, file));
      if (existsSync(path.join(repositoryDir, file))) {
        ejected += 1;
        continue;
      }
      expected.add(path.join(relativeDir, file));
      copyIfChanged(path.join(bundledDir, file), path.join(stagingRoot, relativeDir, file));
      staged += 1;
    }
  }

  const productRepos = stageProductRepoDocs(
    workspaceRoot,
    stagingRoot,
    projectsOnly ? [] : (options.productRepos ?? []),
    options.warn,
  );
  for (const repo of productRepos) for (const file of repo.files) expected.add(file);

  const mounts = options.mounts ?? [];
  const mountedFiles = new Map<string, string[]>();
  const mountSources: StagingSource[] = [];
  for (const mount of mounts) {
    const files = stageDocsMount(mount, stagingRoot, options.warn);
    for (const file of files) expected.add(file);
    mountedFiles.set(mount.siteDir, files);
    mountSources.push(createDocsMountSource(mount, stagingRoot));
  }
  const mountLinks = (kind: DocsMount["kind"]) =>
    mounts
      .filter((mount) => mount.kind === kind)
      .map((mount) => ({ text: mount.text, file: path.join(mount.siteDir, "index.md") }));

  const writeEntryPages = (previous?: ReadonlyMap<string, string>): Map<string, string> => {
    const indexOptions = {
      excludedProjects: options.excludedProjects,
      projectLinks: mountLinks("project"),
      productLinks: mountLinks("product"),
    };
    const pages = writeDefaultIndexPages(workspaceRoot, stagingRoot, indexOptions, previous);
    if (!projectsOnly) return pages;
    // サイドバーで入口だけにまとめた区画（grade の結果・報告）の一覧のページ（PJR-KTGQ）。
    const projectDirs = readProjectEntries(workspaceRoot)
      .filter((project) => !options.excludedProjects?.has(project.id))
      .map((project) => project.projectDir)
      .filter((dir) => dir.split(path.sep)[0] === "docs");
    for (const [file, content] of writeSectionEntryPages(
      workspaceRoot,
      stagingRoot,
      projectDirs,
      previous,
    ))
      pages.set(file, content);
    return pages;
  };
  let defaultPages = writeEntryPages();
  for (const relativePath of defaultPages.keys()) expected.add(path.normalize(relativePath));
  pruneStaging(stagingRoot, stagingRoot, expected);

  // 利用リポジトリの .gitignore を書き換えずに Git 管理対象から外す。
  writeFileSync(
    path.join(stagingRoot, ".gitignore"),
    "# @specdojo/docs-site が生成するステージング。Git 管理しない。\n*\n",
    "utf8",
  );
  const accepts = (file: string): boolean => {
    const relativePath = path.relative(workspaceRoot, file);
    const withinDocs = path.relative(workspaceDocs, file);
    if (withinDocs === "" || withinDocs.startsWith("..") || path.isAbsolute(withinDocs))
      return false;
    // 起動時の一括の複製と同じく、実行の記録やロックのファイルは閲覧用ツリーへ写さない。
    return !isStagingSkippedFile(relativePath) && !isScopedOut(relativePath);
  };
  const syncFile = (file: string): void => {
    if (!accepts(file)) return;
    const relativePath = path.relative(workspaceRoot, file);
    const destination = path.join(stagingRoot, relativePath);
    // 存在を確かめてから写す間にも消えうる（実行中の run の一時ファイルなど）ため、
    // 写してみて ENOENT なら消えたものとして扱う。
    if (copyUnlessMissing(file, destination)) return;
    const bundled = bundledFiles.get(relativePath);
    const defaultPage = defaultPages.get(relativePath);
    if (bundled && copyUnlessMissing(bundled, destination)) return;
    if (defaultPage !== undefined) {
      // 利用側の index.md を消したときは、起動時に用意した入口のページへ戻す。
      mkdirSync(path.dirname(destination), { recursive: true });
      writeFileSync(destination, defaultPage, "utf8");
    } else {
      rmSync(destination, { force: true });
    }
  };
  const sources: StagingSource[] = [
    { sourceDir: workspaceDocs, accepts, syncFile },
    ...productRepos.map((repo) => createProductRepoSource(workspaceRoot, stagingRoot, repo)),
    ...mountSources,
  ];
  // 管理する側に index.md が無いときに置いた入口のページの、前に書いた内容。
  const mountIndexPages = new Map(
    mounts
      .filter((mount) => !existsSync(path.join(mount.sourceDir, "index.md")))
      .map((mount) => [
        mount.siteDir,
        readFileSync(path.join(stagingRoot, path.normalize(mount.siteDir), "index.md"), "utf8"),
      ]),
  );
  const refreshEntryPages = (): void => {
    for (const mount of mounts) {
      const previous = mountIndexPages.get(mount.siteDir);
      const content = refreshMountIndexPage(mount, stagingRoot, previous);
      if (content === undefined) mountIndexPages.delete(mount.siteDir);
      else mountIndexPages.set(mount.siteDir, content);
    }
    defaultPages = writeEntryPages(defaultPages);
  };
  return {
    stagingRoot,
    packageRoot,
    staged,
    ejected,
    productRepos,
    syncFile,
    sources,
    mountedFiles,
    refreshEntryPages,
  };
}

// doc-index の package 側 kata エントリ（例: "node_modules/specdojo/docs/ja/specdojo/..."）を
// サイト上のパス（"docs/ja/specdojo/..."）へ付け替える。ステージングは rewrites で
// docs/ja/... と同じ公開 URL へ写像されるため、wikilink はこのパスで解決できる。
// 行番号サフィックス（":42"）は保持する。package 外のエントリはそのまま返す。
export function toSiteDocIndexEntry(
  entry: string,
  workspaceRoot: string,
  packageRoot: string | undefined,
): string {
  if (!packageRoot) return entry;
  const colonIndex = entry.lastIndexOf(":");
  const hasLine = colonIndex > 0 && /^\d+$/.test(entry.slice(colonIndex + 1));
  const filePath = hasLine ? entry.slice(0, colonIndex) : entry;
  const suffix = hasLine ? entry.slice(colonIndex) : "";

  // node_modules/specdojo が symlink（npm link・pnpm など）の場合、index build が記録した
  // パスと package ルートの表記が一致しないため、実体パスで比較する。
  const packageDocsRoot = realPathOrResolved(path.join(packageRoot, "docs"));
  const absolutePath = realPathOrResolved(path.resolve(workspaceRoot, filePath));
  const relativePath = path.relative(packageDocsRoot, absolutePath);
  if (relativePath === "" || relativePath.startsWith("..") || path.isAbsolute(relativePath)) {
    return entry;
  }
  return `docs/${relativePath.split(path.sep).join("/")}${suffix}`;
}

function realPathOrResolved(target: string): string {
  try {
    return realpathSync(target);
  } catch {
    return path.resolve(target);
  }
}
