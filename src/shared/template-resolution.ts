import { existsSync, readdirSync, realpathSync, statSync } from "node:fs";
import { isAbsolute, join, relative, resolve } from "node:path";
import { specdojoPackageRootDir } from "./package-paths.js";
import {
  defaultConfigPath,
  getProjectRepos,
  isSpecdojoSourceRepository,
  loadConfig,
  resolveRepoRoot,
  specdojoRootDir,
} from "./specdojo-config.js";
import { DEFAULT_KATA_LOCALE, readKataLocale, type KataLocale } from "./kata-locale.js";
import { DEFAULT_OUTPUT_LOCALE, type OutputLocale } from "./output-locale.js";

const SPECDOJO_TEMPLATES_RELATIVE_DIR = "docs/ja/specdojo/templates";

export type SpecdojoWorkingKataRepo = {
  name: string;
  root: string;
};

export type SpecdojoResolutionRoots = {
  repositoryRoot?: string;
  /** Project id used to inspect `projects.<id>.repos` for a SpecDojo working kata repository. */
  projectId?: string;
  /** Explicit working kata repository override (`null` disables config discovery). */
  workingKataRepo?: SpecdojoWorkingKataRepo | null;
  packageRoot?: string;
  /** Overrides `kata_locale` read from the repository config. */
  kataLocale?: KataLocale;
};

// 言語の variant を持つ kata の置き場所。`docs/<locale>/specdojo/schemas` は言語ごとの
// 内容の schema だけを置く。exec-template・defaults と言語共通の `docs/specdojo/schemas` は
// CLI の版と対応する参照固定の資源のため、kata_locale では切り替えない。exec-template と defaults の
// 言語は `output_locale` で選ぶ（`resolveOutputResourceIfExists`）。
const LOCALIZED_KATA_DIRS = [
  "rulebooks",
  "standards",
  "recipes",
  "samples",
  "templates",
  "schemas",
];
const WORKING_KATA_LOCALES = ["ja", "en"] as const;
const WORKING_RESOURCE_DIRS = [
  "docs/ja/specdojo/exec-templates",
  "docs/ja/specdojo/defaults",
  "docs/specdojo/schemas",
] as const;
// exec のテンプレートと言語共通の schema は CLI の版と対になる（plan・記録の形を CLI が決める）。
// 宣言したリポジトリの作業版は npm の CLI とずれ得るため、実行中の CLI のパッケージから読む。
// eject した利用リポジトリのものを優先する順は変えない。
const CLI_PAIRED_RESOURCE_DIRS = ["docs/ja/specdojo/exec-templates", "docs/specdojo/schemas"];
const DEFAULT_LOCALE_PREFIX = `docs/${DEFAULT_KATA_LOCALE}/specdojo/`;

function isCliPairedResource(normalizedPath: string): boolean {
  return CLI_PAIRED_RESOURCE_DIRS.some(
    (dir) => normalizedPath === dir || normalizedPath.startsWith(`${dir}/`),
  );
}

function isDirectory(path: string): boolean {
  try {
    return existsSync(path) && statSync(path).isDirectory();
  } catch {
    return false;
  }
}

// 宣言したプロダクトリポジトリが SpecDojo 本体の作業中の型を持つかを判定する。
// 一般のプロダクトリポジトリは `docs/ja/product/` だけを持ち、仮に独自 kata_authority の型を
// 置いても `<kind>s/<authority>/` 配下になるため、本体の型ディレクトリの直下のファイルと
// SpecDojo 固有の資源ディレクトリだけで判定できる。
export function hasSpecdojoWorkingKata(repoRoot: string): boolean {
  if (!isDirectory(repoRoot)) return false;
  if (isSpecdojoSourceRepository(repoRoot)) return true;
  if (WORKING_RESOURCE_DIRS.some((dir) => isDirectory(join(repoRoot, dir)))) return true;
  for (const locale of WORKING_KATA_LOCALES) {
    for (const dir of LOCALIZED_KATA_DIRS) {
      const candidate = join(repoRoot, "docs", locale, "specdojo", dir);
      if (!isDirectory(candidate)) continue;
      if (readdirSync(candidate, { withFileTypes: true }).some((entry) => entry.isFile())) {
        return true;
      }
    }
  }
  return false;
}

/**
 * Locate the declared product repository (`projects.<id>.repos`) that holds working SpecDojo
 * kata, if any. Inside a multi-repository exec task worktree `resolveRepoRoot` points at the
 * sibling task worktree rather than the main checkout.
 */
export function resolveWorkingKataRepository(
  roots: Pick<SpecdojoResolutionRoots, "repositoryRoot" | "projectId" | "workingKataRepo"> = {},
): SpecdojoWorkingKataRepo | undefined {
  if (roots.workingKataRepo !== undefined) return roots.workingKataRepo ?? undefined;
  const repositoryRoot = resolve(roots.repositoryRoot ?? specdojoRootDir());
  if (!existsSync(defaultConfigPath(repositoryRoot))) return undefined;
  // kata の解決は project を持たない設定（kata_authority だけの設定など）でも動く必要がある。
  // 設定が project の形を満たさない場合は宣言されたリポジトリが無いものとして扱い、
  // 設定の誤りは project を読む各コマンドが報告する。
  let config: ReturnType<typeof loadConfig>["config"];
  try {
    config = loadConfig(repositoryRoot).config;
  } catch {
    return undefined;
  }
  if (!config) return undefined;
  const projectId =
    roots.projectId?.trim() ||
    process.env.SPECDOJO_PROJECT?.trim() ||
    config.current_project?.trim() ||
    Object.keys(config.projects)[0];
  const project = projectId ? config.projects[projectId] : undefined;
  if (!project) return undefined;
  const matches: SpecdojoWorkingKataRepo[] = [];
  for (const repo of getProjectRepos(project)) {
    const root = resolveRepoRoot(repositoryRoot, repo);
    if (resolve(root) === repositoryRoot) continue;
    if (hasSpecdojoWorkingKata(root)) matches.push({ name: repo.name, root });
  }
  if (matches.length > 1) {
    throw new Error(
      `Multiple declared repos contain SpecDojo kata resources (${matches.map((match) => match.name).join(", ")}); ` +
        `keep SpecDojo kata in a single declared repository`,
    );
  }
  return matches[0];
}

export function resolveKataLocale(roots: SpecdojoResolutionRoots = {}): KataLocale {
  return roots.kataLocale ?? readKataLocale(roots.repositoryRoot ?? specdojoRootDir());
}

// 既定の言語の kata パスを、指定の言語の variant のパスへ置き換える。対象外のパスや
// 既定の言語では undefined を返す。
export function kataLocaleVariantPath(
  relativePath: string,
  locale: KataLocale,
): string | undefined {
  if (locale === DEFAULT_KATA_LOCALE) return undefined;
  const normalized = relativePath.replaceAll("\\", "/").replace(/^\.\//, "");
  if (!normalized.startsWith(DEFAULT_LOCALE_PREFIX)) return undefined;
  const rest = normalized.slice(DEFAULT_LOCALE_PREFIX.length);
  const directory = rest.split("/")[0];
  if (!LOCALIZED_KATA_DIRS.includes(directory)) return undefined;
  return `docs/${locale}/specdojo/${rest}`;
}

export type ResolvedSpecdojoResource = {
  path: string;
  locale: KataLocale;
  /** True when the selected locale had no variant and the default locale was used. */
  fallback: boolean;
};

// kata と schema は同じ規則で解決する。呼び出し側ごとに fallback の実装を持つと、
// eject 済みファイルと package 同梱ファイルが混在する場合に優先順位がずれるため、
// 候補の組み立てと存在判定をこのモジュールへ集約する。
function normalizedResourcePath(relativePath: string): string {
  const normalized = relativePath.replaceAll("\\", "/").replace(/^\.\//, "");
  if (
    !normalized ||
    isAbsolute(relativePath) ||
    normalized === ".." ||
    normalized.startsWith("../") ||
    normalized.includes("/../")
  ) {
    throw new Error(`SpecDojo resource path must be repository-relative: ${relativePath}`);
  }
  if (
    normalized !== "docs/ja/specdojo" &&
    !normalized.startsWith("docs/ja/specdojo/") &&
    normalized !== "docs/specdojo/schemas" &&
    !normalized.startsWith("docs/specdojo/schemas/")
  ) {
    throw new Error(`Unsupported SpecDojo resource path: ${relativePath}`);
  }
  return normalized;
}

export function specdojoResourceCandidates(
  relativePath: string,
  roots: SpecdojoResolutionRoots = {},
): {
  repositoryPath: string;
  bundledPath: string;
  workingPath?: string;
  workingRepoName?: string;
} {
  const normalized = normalizedResourcePath(relativePath);
  const working = isCliPairedResource(normalized) ? undefined : resolveWorkingKataRepository(roots);
  return {
    repositoryPath: resolve(roots.repositoryRoot ?? specdojoRootDir(), normalized),
    ...(working
      ? { workingPath: resolve(working.root, normalized), workingRepoName: working.name }
      : {}),
    bundledPath: resolve(roots.packageRoot ?? specdojoPackageRootDir(), normalized),
  };
}

// 解決順は「利用リポジトリ（指定の言語 → ja）→ 宣言された本体のリポジトリ（指定の言語 → ja）
// → package 同梱（指定の言語 → ja）」とする。eject した利用リポジトリの kata を最優先に保ちつつ、
// 本体を `repos` に宣言したプロジェクトでは公開前の作業版を npm 同梱版より優先する。
// ただし CLI の版と対になる資源（exec のテンプレート・言語共通の schema）は作業版を飛ばす。
export function resolveSpecdojoResourceIfExists(
  relativePath: string,
  roots: SpecdojoResolutionRoots = {},
): ResolvedSpecdojoResource | undefined {
  const { repositoryPath, workingPath, bundledPath } = specdojoResourceCandidates(
    relativePath,
    roots,
  );
  const locale = resolveKataLocale(roots);
  const variantPath = kataLocaleVariantPath(normalizedResourcePath(relativePath), locale);
  const variant = variantPath ? variantCandidates(variantPath, roots) : undefined;
  const candidates: ResolvedSpecdojoResource[] = [
    ...(variant ? [{ path: variant.repositoryPath, locale, fallback: false }] : []),
    { path: repositoryPath, locale: DEFAULT_KATA_LOCALE, fallback: variant !== undefined },
    ...(variant?.workingPath ? [{ path: variant.workingPath, locale, fallback: false }] : []),
    ...(workingPath
      ? [{ path: workingPath, locale: DEFAULT_KATA_LOCALE, fallback: variant !== undefined }]
      : []),
    ...(variant ? [{ path: variant.bundledPath, locale, fallback: false }] : []),
    { path: bundledPath, locale: DEFAULT_KATA_LOCALE, fallback: variant !== undefined },
  ];
  return candidates.find((candidate) => existsSync(candidate.path));
}

function variantCandidates(
  variantPath: string,
  roots: SpecdojoResolutionRoots,
): { repositoryPath: string; workingPath?: string; bundledPath: string } {
  const working = resolveWorkingKataRepository(roots);
  return {
    repositoryPath: resolve(roots.repositoryRoot ?? specdojoRootDir(), variantPath),
    ...(working ? { workingPath: resolve(working.root, variantPath) } : {}),
    bundledPath: resolve(roots.packageRoot ?? specdojoPackageRootDir(), variantPath),
  };
}

// 出力の言語（`output_locale`）で選ぶ資源。CLI が書く文書の雛形と、文書に載る観点の表示の文。
const OUTPUT_RESOURCE_DIRS = ["exec-templates", "defaults"];

export type ResolvedOutputResource = {
  path: string;
  /** Language of the resolved file. */
  locale: OutputLocale;
  /** True when the requested language had no file and the default language was used. */
  fallback: boolean;
};

/**
 * Resolve a file under `docs/ja/specdojo/{exec-templates,defaults}` in the requested output
 * language. The order follows the kata variants: an ejected file of the consumer repository wins
 * in either language, then the working version of a declared repository (skipped for exec
 * templates, which are paired with the running CLI), then the packaged files.
 */
export function resolveOutputResourceIfExists(
  relativePath: string,
  locale: OutputLocale,
  roots: SpecdojoResolutionRoots = {},
): ResolvedOutputResource | undefined {
  const normalized = normalizedResourcePath(relativePath);
  const rest = normalized.startsWith(DEFAULT_LOCALE_PREFIX)
    ? normalized.slice(DEFAULT_LOCALE_PREFIX.length)
    : "";
  if (!OUTPUT_RESOURCE_DIRS.includes(rest.split("/")[0] ?? "")) {
    throw new Error(`Not a resource selected by output_locale: ${relativePath}`);
  }
  const { repositoryPath, workingPath, bundledPath } = specdojoResourceCandidates(
    normalized,
    roots,
  );
  const localized = (path: string): string =>
    resolve(path.slice(0, -normalized.length), `docs/${locale}/specdojo/${rest}`);
  const translated = locale !== DEFAULT_OUTPUT_LOCALE;
  const candidates = [repositoryPath, workingPath, bundledPath]
    .filter((path) => path !== undefined)
    .flatMap((path) => [
      ...(translated ? [{ path: localized(path), locale, fallback: false }] : []),
      { path, locale: DEFAULT_OUTPUT_LOCALE, fallback: translated },
    ]);
  return candidates.find((candidate) => existsSync(candidate.path));
}

export function resolveSpecdojoPathIfExists(
  relativePath: string,
  roots: SpecdojoResolutionRoots = {},
): string | undefined {
  return resolveSpecdojoResourceIfExists(relativePath, roots)?.path;
}

// ディレクトリを列挙する処理向け。複数が存在する場合も利用リポジトリ → 本体の作業版 → 同梱の
// 順で返し、呼び出し側が同じ相対ファイル名を先勝ちで重複除去できるようにする。
export function specdojoDirectoryPaths(
  relativePath: string,
  roots: SpecdojoResolutionRoots = {},
): string[] {
  const { repositoryPath, workingPath, bundledPath } = specdojoResourceCandidates(
    relativePath,
    roots,
  );
  return [...new Set([repositoryPath, ...(workingPath ? [workingPath] : []), bundledPath])].filter(
    (path) => existsSync(path),
  );
}

// 雛形のように 1 つの言語の版だけを使う列挙向け。各スコープで指定の言語の variant を ja より先に
// 返すため、先勝ちの重複除去で resolveSpecdojoResourceIfExists と同じ版が選ばれる。
export function specdojoLocalizedDirectoryPaths(
  relativePath: string,
  roots: SpecdojoResolutionRoots = {},
): string[] {
  const variantPath = kataLocaleVariantPath(relativePath, resolveKataLocale(roots));
  const { repositoryPath, workingPath, bundledPath } = specdojoResourceCandidates(
    relativePath,
    roots,
  );
  const variant = variantPath ? variantCandidates(variantPath, roots) : undefined;
  const candidates = [
    variant?.repositoryPath,
    repositoryPath,
    variant?.workingPath,
    workingPath,
    variant?.bundledPath,
    bundledPath,
  ].filter((path): path is string => path !== undefined);
  return [...new Set(candidates)].filter((path) => existsSync(path));
}

export function resolveSpecdojoPath(
  relativePath: string,
  roots: SpecdojoResolutionRoots = {},
): string {
  const resolved = resolveSpecdojoPathIfExists(relativePath, roots);
  if (resolved) return resolved;

  const { repositoryPath, workingPath, workingRepoName, bundledPath } = specdojoResourceCandidates(
    relativePath,
    roots,
  );
  throw new Error(
    `SpecDojo resource not found: ${relativePath}\n` +
      `Searched repository resource: ${repositoryPath}\n` +
      (workingPath
        ? `Searched declared repository (${workingRepoName}) resource: ${workingPath}\n`
        : "") +
      `Searched bundled package resource: ${bundledPath}`,
  );
}

function relativeInsideRoot(root: string, target: string): string | undefined {
  const direct = relative(root, target).replaceAll("\\", "/");
  if (direct !== "" && direct !== ".." && !direct.startsWith("../") && !isAbsolute(direct)) {
    return direct;
  }
  if (!existsSync(root) || !existsSync(target)) return undefined;
  const physical = relative(realpathSync(root), realpathSync(target)).replaceAll("\\", "/");
  if (
    physical !== "" &&
    physical !== ".." &&
    !physical.startsWith("../") &&
    !isAbsolute(physical)
  ) {
    return physical;
  }
  return undefined;
}

// plan に記載する参照は、実際に選ばれたファイルを利用者リポジトリからの相対パスで表す。
// npm 導入時は node_modules/specdojo/...、SpecDojo 自身の src/dist 実行時は docs/... になる。
// 宣言された本体のリポジトリから解決された場合は `<repo>:<path>` で表し、main checkout と
// task worktree のどちらから実行しても同じリポジトリ相対の位置を指せるようにする。
// それ以外の外部パス（別 checkout から CLI を実行した場合など）は絶対パスを返す。
export function specdojoReferencePath(
  absolutePath: string,
  roots: Pick<SpecdojoResolutionRoots, "repositoryRoot" | "projectId" | "workingKataRepo"> = {},
): string {
  const repositoryRoot = roots.repositoryRoot ?? specdojoRootDir();
  const relativePath = relative(repositoryRoot, absolutePath).replaceAll("\\", "/");
  if (
    relativePath !== "" &&
    relativePath !== ".." &&
    !relativePath.startsWith("../") &&
    !isAbsolute(relativePath)
  ) {
    return relativePath;
  }
  const working = resolveWorkingKataRepository(roots);
  if (working) {
    const inWorking = relativeInsideRoot(working.root, absolutePath);
    if (inWorking) return `${working.name}:${inWorking}`;
  }
  return absolutePath.replaceAll("\\", "/");
}

export function resolveSpecdojoReferencePathIfExists(
  relativePath: string,
  roots: SpecdojoResolutionRoots = {},
): string | undefined {
  const resolved = resolveSpecdojoPathIfExists(relativePath, roots);
  return resolved ? specdojoReferencePath(resolved, roots) : undefined;
}

export function resolveSpecdojoTemplatesDir(roots: SpecdojoResolutionRoots = {}): string {
  const resolved = resolveSpecdojoPathIfExists(SPECDOJO_TEMPLATES_RELATIVE_DIR, roots);
  if (resolved) return resolved;

  const { repositoryPath, workingPath, workingRepoName, bundledPath } = specdojoResourceCandidates(
    SPECDOJO_TEMPLATES_RELATIVE_DIR,
    roots,
  );

  throw new Error(
    `Templates directory not found.\n` +
      `Searched repository templates: ${repositoryPath}\n` +
      (workingPath
        ? `Searched declared repository (${workingRepoName}) templates: ${workingPath}\n`
        : "") +
      `Searched bundled package templates: ${bundledPath}`,
  );
}

// 利用者リポジトリの template を上書きとして優先し、次に宣言された本体のリポジトリの作業版、
// 無い場合だけ npm package に同梱した原本へフォールバックする。
export function resolveSpecdojoTemplatePath(
  templateFileName: string,
  roots: SpecdojoResolutionRoots = {},
): string {
  const relativePath = join(SPECDOJO_TEMPLATES_RELATIVE_DIR, templateFileName);
  const resolved = resolveSpecdojoPathIfExists(relativePath, roots);
  if (resolved) return resolved;

  const { repositoryPath, workingPath, workingRepoName, bundledPath } = specdojoResourceCandidates(
    relativePath,
    roots,
  );

  throw new Error(
    `Template not found: ${templateFileName}\n` +
      `Searched repository template: ${repositoryPath}\n` +
      (workingPath
        ? `Searched declared repository (${workingRepoName}) template: ${workingPath}\n`
        : "") +
      `Searched bundled package template: ${bundledPath}`,
  );
}
