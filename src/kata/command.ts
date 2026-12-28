import { rewriteSchemaModeline } from "../shared/schema-modeline.js";
import {
  writeFileSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
} from "node:fs";
import { basename, dirname, extname, join, relative, resolve } from "node:path";
import { type Command, Option } from "commander";
import { warnDeprecated } from "../shared/deprecation.js";
import { load } from "../shared/yaml.js";
import { readSpecdojoNamespace } from "../docs/frontmatter-namespace.js";
import {
  kataLocaleVariantPath,
  resolveKataLocale,
  type SpecdojoResolutionRoots,
  specdojoResourceCandidates,
} from "../docs/template-resolution.js";
import { DEFAULT_KATA_LOCALE, type KataLocale } from "../shared/kata-locale.js";
import { DEFAULT_OUTPUT_LOCALE, type OutputLocale } from "../shared/output-locale.js";
import {
  getKataAuthority,
  getOutputLocale,
  loadConfig,
  specdojoRootDir,
} from "../shared/specdojo-config.js";
import { parsePracticeId } from "../shared/practice-id.js";
import {
  AUTHORING_KINDS,
  authoredKataDirectory,
  legacyKataKindDirectory,
  warnLegacyAuthoredKata,
} from "./authoring.js";
import { confirmKata, formatKataConfirm } from "./confirm.js";

export const KATA_RESOURCE_KINDS = [
  "rulebook",
  "standard",
  "recipe",
  "sample",
  "template",
] as const;

// eject できない参照固定の種別。CLI のバージョンと対応するため利用リポジトリへ複製しない。
export const KATA_REFERENCED_KINDS = ["exec-template", "schema"] as const;

export type KataResourceKind = (typeof KATA_RESOURCE_KINDS)[number];
export type KataReferencedKind = (typeof KATA_REFERENCED_KINDS)[number];
export type KataListKind = KataResourceKind | KataReferencedKind;
export type KataResourceSource = "repository" | "node_modules" | `repo:${string}`;
export type KataResourceState = "ejected" | "referenced";
export type KataResourceDifference = "same" | "modified" | "package-missing" | "-";

export type KataResource = {
  id: string;
  kind: KataListKind;
  ejectable: boolean;
  relativePath: string;
  repositoryPath?: string;
  workingPath?: string;
  bundledPath?: string;
  resolvedPath: string;
  source: KataResourceSource;
  state: KataResourceState;
  difference: KataResourceDifference;
  /** Language of the resolved file; `-` for language-neutral resources. */
  locale: KataLocale | "-";
  /** True when the configured language had no variant and the default language was used. */
  fallback: boolean;
};

export type KataCopyResult = {
  id: string;
  kind: KataResourceKind;
  relativePath: string;
  action: "copy" | "overwrite" | "skip";
};

export type KataEjectResult = KataCopyResult & { companions: KataCopyResult[] };

// localized の種別は kata_locale の言語の variant（docs/<locale>/specdojo/...）を先に探す。
// exec-template は CLI が書く文書の雛形のため、plan の生成と同じく output_locale の言語を先に探す。
type ResourceKindConfig =
  | { kind: KataResourceKind; relativeDir: string; ejectable: true; localized: true }
  | {
      kind: "exec-template" | "schema";
      relativeDir: string;
      ejectable: false;
      localized: boolean | "output";
    };

type EjectableResourceKindConfig = Extract<ResourceKindConfig, { ejectable: true }>;

const RESOURCE_KINDS: readonly ResourceKindConfig[] = [
  { kind: "rulebook", relativeDir: "docs/ja/specdojo/rulebooks", ejectable: true, localized: true },
  { kind: "standard", relativeDir: "docs/ja/specdojo/standards", ejectable: true, localized: true },
  { kind: "recipe", relativeDir: "docs/ja/specdojo/recipes", ejectable: true, localized: true },
  { kind: "sample", relativeDir: "docs/ja/specdojo/samples", ejectable: true, localized: true },
  { kind: "template", relativeDir: "docs/ja/specdojo/templates", ejectable: true, localized: true },
  {
    kind: "exec-template",
    relativeDir: "docs/ja/specdojo/exec-templates",
    ejectable: false,
    localized: "output",
  },
  { kind: "schema", relativeDir: "docs/ja/specdojo/schemas", ejectable: false, localized: true },
  { kind: "schema", relativeDir: "docs/specdojo/schemas", ejectable: false, localized: false },
];

function isEjectableKind(kind: KataListKind): kind is KataResourceKind {
  return (KATA_RESOURCE_KINDS as readonly string[]).includes(kind);
}

const EJECTABLE_KINDS = RESOURCE_KINDS.filter(
  (config): config is EjectableResourceKindConfig => config.ejectable,
);

function normalizeRelativePath(value: string): string {
  return value.replaceAll("\\", "/");
}

function filesBelow(root: string): string[] {
  if (!existsSync(root)) return [];
  const files: string[] = [];
  const visit = (current: string): void => {
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      if (entry.name === "generated") continue;
      const absolutePath = join(current, entry.name);
      if (entry.isDirectory()) visit(absolutePath);
      else if (entry.isFile()) files.push(absolutePath);
    }
  };
  visit(root);
  return files.sort();
}

function parseDataFileId(content: string, extension: string): string | undefined {
  let parsed: unknown;
  try {
    parsed = extension === ".json" ? JSON.parse(content) : load(content);
  } catch {
    return undefined;
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return undefined;
  const id = (parsed as Record<string, unknown>).id;
  return typeof id === "string" && id !== "" ? id : undefined;
}

function resourceId(absolutePath: string): string {
  const content = readFileSync(absolutePath, "utf8");
  const extension = extname(absolutePath).toLowerCase();
  if (extension === ".md" || extension === ".mdx") {
    const id = readSpecdojoNamespace(content).id;
    if (typeof id === "string" && id !== "") return id;
  } else if ([".yaml", ".yml", ".json"].includes(extension)) {
    const id = parseDataFileId(content, extension);
    if (id) return id;
  }
  return basename(absolutePath, extension);
}

function sameContents(first: string, second: string): boolean {
  return readFileSync(first).equals(readFileSync(second));
}

// 1 つの種別の置き場所を言語ごとに表す。kata_locale の variant を先、既定の ja を後に並べる。
type KataLayer = {
  relativeDir: string;
  locale: KataLocale | "-";
  isVariant: boolean;
  repositoryDir: string;
  workingDir?: string;
  workingRepoName?: string;
  bundledDir: string;
};

function neutralOrDefaultLocale(relativeDir: string): KataLocale | "-" {
  return relativeDir.startsWith(`docs/${DEFAULT_KATA_LOCALE}/`) ? DEFAULT_KATA_LOCALE : "-";
}

function outputLocale(roots: SpecdojoResolutionRoots): OutputLocale {
  try {
    return getOutputLocale(loadConfig(roots.repositoryRoot ?? specdojoRootDir()).config);
  } catch {
    // project を持たない設定（kata_authority だけの設定など）でも kata の解決は動かす。
    return DEFAULT_OUTPUT_LOCALE;
  }
}

function variantForConfig(
  config: ResourceKindConfig,
  roots: SpecdojoResolutionRoots,
): { locale: KataLocale; dir: string } | undefined {
  if (!config.localized) return undefined;
  if (config.localized === "output") {
    const locale = outputLocale(roots);
    if (locale === DEFAULT_OUTPUT_LOCALE) return undefined;
    return {
      locale,
      dir: config.relativeDir.replace(`docs/${DEFAULT_OUTPUT_LOCALE}/`, `docs/${locale}/`),
    };
  }
  const locale = resolveKataLocale(roots);
  const dir = kataLocaleVariantPath(config.relativeDir, locale);
  return dir ? { locale, dir } : undefined;
}

function layersForConfig(config: ResourceKindConfig, roots: SpecdojoResolutionRoots): KataLayer[] {
  const defaultPaths = specdojoResourceCandidates(config.relativeDir, roots);
  const defaultLayer: KataLayer = {
    relativeDir: config.relativeDir,
    locale: neutralOrDefaultLocale(config.relativeDir),
    isVariant: false,
    repositoryDir: defaultPaths.repositoryPath,
    workingDir: defaultPaths.workingPath,
    workingRepoName: defaultPaths.workingRepoName,
    bundledDir: defaultPaths.bundledPath,
  };
  const variant = variantForConfig(config, roots);
  if (!variant) return [defaultLayer];
  const { locale, dir: variantDir } = variant;
  const relVariant = relative(config.relativeDir, variantDir);
  return [
    {
      relativeDir: variantDir,
      locale,
      isVariant: true,
      repositoryDir: resolve(defaultPaths.repositoryPath, relVariant),
      workingDir: defaultPaths.workingPath
        ? resolve(defaultPaths.workingPath, relVariant)
        : undefined,
      workingRepoName: defaultPaths.workingRepoName,
      bundledDir: resolve(defaultPaths.bundledPath, relVariant),
    },
    defaultLayer,
  ];
}

function relativeFiles(root: string): string[] {
  return filesBelow(root).map((filePath) => normalizeRelativePath(relative(root, filePath)));
}

const KATA_ID_EXTENSIONS = new Set([".md", ".mdx", ".yaml", ".yml", ".json"]);
function isKataIdFile(filePath: string): boolean {
  return KATA_ID_EXTENSIONS.has(extname(filePath).toLowerCase());
}

// ID を読める形式は独立した kata とし、付属ファイルの候補からも除く。
function companionPaths(filePath: string, files: string[]): string[] {
  const stem = basename(filePath, extname(filePath));
  const directory = dirname(filePath);
  const companionDirectory = normalizeRelativePath(join(directory, stem)) + "/";
  return files.filter(
    (candidate) =>
      !isKataIdFile(candidate) &&
      ((dirname(candidate) === directory && basename(candidate, extname(candidate)) === stem) ||
        candidate.startsWith(companionDirectory)),
  );
}

function sameCompanions(
  filePath: string,
  repositoryDir: string,
  bundledDir: string,
  repositoryFiles: string[],
  bundledFiles: string[],
): boolean {
  const repositoryCompanions = companionPaths(filePath, repositoryFiles);
  const bundledCompanions = companionPaths(filePath, bundledFiles);
  return (
    repositoryCompanions.length === bundledCompanions.length &&
    repositoryCompanions.every(
      (companion, index) =>
        companion === bundledCompanions[index] &&
        sameContents(resolve(repositoryDir, companion), resolve(bundledDir, companion)),
    )
  );
}

function enumerateConfig(
  config: ResourceKindConfig,
  roots: SpecdojoResolutionRoots,
): KataResource[] {
  const layers = layersForConfig(config, roots).map((layer) => ({
    ...layer,
    repositoryFiles: relativeFiles(layer.repositoryDir),
    workingFiles: layer.workingDir ? relativeFiles(layer.workingDir) : [],
    bundledFiles: relativeFiles(layer.bundledDir),
  }));
  const hasVariant = layers.some((layer) => layer.isVariant);
  const relativePaths = [
    ...new Set(
      layers.flatMap((layer) => [
        ...layer.repositoryFiles,
        ...layer.workingFiles,
        ...layer.bundledFiles,
      ]),
    ),
  ].filter(isKataIdFile);
  return relativePaths.sort().map((filePath) => {
    // 利用リポジトリ → 宣言済み本体リポジトリ → 同梱の順に優先し、それぞれの中で variant を先に探す。
    const repositoryLayer = layers.find((layer) =>
      existsSync(resolve(layer.repositoryDir, filePath)),
    );
    const workingLayer = layers.find(
      (layer) => layer.workingDir !== undefined && existsSync(resolve(layer.workingDir, filePath)),
    );
    const layer =
      repositoryLayer ??
      workingLayer ??
      layers.find((candidate) => existsSync(resolve(candidate.bundledDir, filePath))) ??
      layers[layers.length - 1];
    const repositoryPath = resolve(layer.repositoryDir, filePath);
    const workingPath = layer.workingDir ? resolve(layer.workingDir, filePath) : undefined;
    const bundledPath = resolve(layer.bundledDir, filePath);
    const hasRepositoryFile = repositoryLayer !== undefined;
    const hasWorkingFile =
      !hasRepositoryFile &&
      workingLayer !== undefined &&
      workingPath !== undefined &&
      existsSync(workingPath);
    const hasBundledFile = existsSync(bundledPath);
    const resolvedPath = hasRepositoryFile
      ? repositoryPath
      : hasWorkingFile
        ? workingPath!
        : bundledPath;
    const source: KataResourceSource = hasRepositoryFile
      ? "repository"
      : hasWorkingFile && layer.workingRepoName
        ? `repo:${layer.workingRepoName}`
        : "node_modules";
    return {
      id: resourceId(resolvedPath),
      kind: config.kind,
      ejectable: config.ejectable,
      relativePath: normalizeRelativePath(join(layer.relativeDir, filePath)),
      repositoryPath: hasRepositoryFile ? repositoryPath : undefined,
      workingPath: workingPath && existsSync(workingPath) ? workingPath : undefined,
      bundledPath: hasBundledFile ? bundledPath : undefined,
      resolvedPath,
      source,
      state: hasRepositoryFile ? "ejected" : "referenced",
      difference: hasRepositoryFile
        ? hasBundledFile
          ? sameContents(repositoryPath, bundledPath) &&
            sameCompanions(
              filePath,
              layer.repositoryDir,
              layer.bundledDir,
              layer.repositoryFiles,
              layer.bundledFiles,
            )
            ? "same"
            : "modified"
          : "package-missing"
        : "-",
      locale: layer.locale,
      fallback: hasVariant && !layer.isVariant,
    };
  });
}

function enumerateAuthoredResources(roots: SpecdojoResolutionRoots): KataResource[] {
  const repositoryRoot = roots.repositoryRoot ?? specdojoRootDir();
  const configuredAuthority = getKataAuthority(loadConfig(repositoryRoot).config, repositoryRoot);
  return AUTHORING_KINDS.flatMap((kind) => {
    const canonicalDir = authoredKataDirectory(kind, configuredAuthority);
    const legacyDir = legacyKataKindDirectory(kind);
    const resourcesFrom = (relativeDir: string): KataResource[] => {
      const absoluteDir = resolve(repositoryRoot, relativeDir);
      return relativeFiles(absoluteDir)
        .filter(isKataIdFile)
        .flatMap((filePath) => {
          const resolvedPath = resolve(absoluteDir, filePath);
          const id = resourceId(resolvedPath);
          let authority: string | undefined;
          try {
            authority = parsePracticeId(id).authority;
          } catch {
            return [];
          }
          if (authority !== configuredAuthority) return [];
          return [
            {
              id,
              kind,
              ejectable: false,
              relativePath: normalizeRelativePath(join(relativeDir, filePath)),
              repositoryPath: resolvedPath,
              resolvedPath,
              source: "repository" as const,
              state: "ejected" as const,
              difference: "-" as const,
              // 利用者が作る kata は言語の variant を持たないため、fallback と扱わない。
              locale: DEFAULT_KATA_LOCALE,
              fallback: false,
            },
          ];
        });
    };

    const canonical = resourcesFrom(canonicalDir);
    const canonicalIds = new Set(canonical.map((resource) => resource.id));
    const legacy = resourcesFrom(legacyDir).flatMap((resource) => {
      const canonicalPath = normalizeRelativePath(
        join(canonicalDir, relative(legacyDir, resource.relativePath)),
      );
      const duplicate = canonicalIds.has(resource.id);
      warnLegacyAuthoredKata(
        resource.id,
        canonicalPath,
        resource.relativePath,
        repositoryRoot,
        duplicate,
      );
      return duplicate ? [] : [resource];
    });
    return [...canonical, ...legacy];
  });
}

function specdojoOwnedResource(resource: KataResource): boolean {
  if (resource.kind === "standard") return true;
  try {
    const authority = parsePracticeId(resource.id).authority;
    return authority === undefined || authority === "specdojo";
  } catch {
    return true;
  }
}

const ALL_LIST_KINDS: readonly string[] = [...KATA_RESOURCE_KINDS, ...KATA_REFERENCED_KINDS];

function assertKind(kind: string | undefined): KataListKind | undefined {
  if (kind === undefined) return undefined;
  if (ALL_LIST_KINDS.includes(kind)) return kind as KataListKind;
  throw new Error(`Unknown kata kind: ${kind}. Expected ${ALL_LIST_KINDS.join(" | ")}.`);
}

// 既定は eject できる種別だけを返す。`all` は参照固定の exec-template / schema も含める。
// 参照固定の種別は ID を知る手段が他に無いため、一覧から辿れるようにしておく。
export function listKataResources(
  options: { kind?: string; all?: boolean; roots?: SpecdojoResolutionRoots } = {},
): KataResource[] {
  const kind = assertKind(options.kind);
  const configs =
    options.all || (kind !== undefined && !isEjectableKind(kind))
      ? RESOURCE_KINDS
      : EJECTABLE_KINDS;
  const bundledAndOverrides = configs
    .filter((config) => kind === undefined || config.kind === kind)
    .flatMap((config) => enumerateConfig(config, options.roots ?? {}))
    .filter(specdojoOwnedResource);
  const authored = enumerateAuthoredResources(options.roots ?? {}).filter(
    (resource) => kind === undefined || resource.kind === kind,
  );
  return [...bundledAndOverrides, ...authored].sort(
    (first, second) =>
      first.kind.localeCompare(second.kind) ||
      first.relativePath.localeCompare(second.relativePath),
  );
}

function localId(id: string): string {
  return id.includes(":") ? id.slice(id.lastIndexOf(":") + 1) : id;
}

function selectById(resources: KataResource[], id: string): KataResource {
  const exact = resources.filter((resource) => resource.id === id);
  const matches =
    exact.length > 0 ? exact : resources.filter((resource) => localId(resource.id) === id);
  if (matches.length === 0) throw new Error(`Kata not found: ${id}`);
  if (matches.length > 1) {
    throw new Error(
      `Kata ID is ambiguous: ${id}\n${matches.map((resource) => `- ${resource.id} (${resource.kind})`).join("\n")}`,
    );
  }
  return matches[0];
}

// show は読み取りのみのため、参照固定の種別も対象にする。
export function findKataResource(
  id: string,
  options: { kind?: string; roots?: SpecdojoResolutionRoots } = {},
): KataResource {
  return selectById(listKataResources({ ...options, all: true }), id);
}

type BundledResource = {
  id: string;
  config: ResourceKindConfig;
  relativePath: string;
  sourcePath: string;
  destinationPath: string;
};

function bundledResources(
  configs: readonly ResourceKindConfig[],
  roots: SpecdojoResolutionRoots,
): BundledResource[] {
  return configs.flatMap((config) => {
    // 同じファイル名は kata_locale の variant を先に採り、同じ ID を二重に数えない。
    // 宣言された本体のリポジトリがある場合は公開前の型も複製元に含め、写し先は常に利用リポジトリとする。
    const selected = new Map<string, BundledResource>();
    for (const layer of layersForConfig(config, roots)) {
      const sourceDirs = [...(layer.workingDir ? [layer.workingDir] : []), layer.bundledDir];
      for (const sourceDir of sourceDirs) {
        for (const filePath of relativeFiles(sourceDir).filter(isKataIdFile)) {
          if (selected.has(filePath)) continue;
          selected.set(filePath, {
            id: resourceId(resolve(sourceDir, filePath)),
            config,
            relativePath: normalizeRelativePath(join(layer.relativeDir, filePath)),
            sourcePath: resolve(sourceDir, filePath),
            destinationPath: resolve(layer.repositoryDir, filePath),
          });
        }
      }
    }
    return [...selected.entries()]
      .sort(([first], [second]) => (first < second ? -1 : first > second ? 1 : 0))
      .map(([, resource]) => resource);
  });
}

function bundledCompanions(resource: BundledResource): BundledResource[] {
  const sourceDir = dirname(resource.sourcePath);
  const filePaths = companionPaths(basename(resource.sourcePath), relativeFiles(sourceDir));
  return filePaths.map((filePath) => ({
    ...resource,
    relativePath: normalizeRelativePath(join(dirname(resource.relativePath), filePath)),
    sourcePath: resolve(sourceDir, filePath),
    destinationPath: resolve(dirname(resource.destinationPath), filePath),
  }));
}

function selectBundledById(resources: BundledResource[], id: string): BundledResource {
  const exact = resources.filter((resource) => resource.id === id);
  const matches =
    exact.length > 0 ? exact : resources.filter((resource) => localId(resource.id) === id);
  if (matches.length === 0) throw new Error(`Bundled kata not found: ${id}`);
  if (matches.length > 1) {
    throw new Error(
      `Bundled kata ID is ambiguous: ${id}\n${matches
        .map((resource) => `- ${resource.id} (${resource.config.kind})`)
        .join("\n")}`,
    );
  }
  return matches[0];
}

function copyBundledResource(
  resource: BundledResource,
  options: { dryRun?: boolean; force?: boolean },
): KataCopyResult {
  if (!resource.config.ejectable) {
    throw new Error(`Internal error: ${resource.config.kind} is not ejectable.`);
  }
  const exists = existsSync(resource.destinationPath);
  const samePath = resolve(resource.sourcePath) === resolve(resource.destinationPath);
  const action: KataCopyResult["action"] =
    samePath || (exists && !options.force) ? "skip" : exists ? "overwrite" : "copy";

  if (action !== "skip" && !options.dryRun) {
    mkdirSync(dirname(resource.destinationPath), { recursive: true });
    if (/\.ya?ml$/.test(resource.destinationPath)) {
      writeFileSync(
        resource.destinationPath,
        rewriteSchemaModeline(readFileSync(resource.sourcePath, "utf8"), resource.destinationPath),
        "utf8",
      );
    } else copyFileSync(resource.sourcePath, resource.destinationPath);
  }
  return {
    id: resource.id,
    kind: resource.config.kind,
    relativePath: resource.relativePath,
    action,
  };
}

export function ejectKata(
  id: string,
  options: { dryRun?: boolean; force?: boolean; roots?: SpecdojoResolutionRoots } = {},
): KataEjectResult {
  const resource = selectBundledById(bundledResources(RESOURCE_KINDS, options.roots ?? {}), id);
  if (!resource.config.ejectable) {
    throw new Error(
      `Cannot eject ${resource.config.kind} '${resource.id}': ${resource.config.relativeDir} is tied to the installed SpecDojo version and must remain package-referenced.`,
    );
  }
  const result = copyBundledResource(resource, options);
  const companions = bundledCompanions(resource).map((companion) =>
    copyBundledResource(companion, options),
  );
  return { ...result, companions };
}

export function installAllKata(
  options: { dryRun?: boolean; force?: boolean; roots?: SpecdojoResolutionRoots } = {},
): KataCopyResult[] {
  const resources = bundledResources(EJECTABLE_KINDS, options.roots ?? {}).flatMap((resource) => [
    resource,
    ...bundledCompanions(resource),
  ]);
  const uniqueResources = new Map(resources.map((resource) => [resource.relativePath, resource]));
  return [...uniqueResources.values()].map((resource) => copyBundledResource(resource, options));
}

export function formatKataLocale(resource: Pick<KataResource, "locale" | "fallback">): string {
  return resource.fallback ? `${resource.locale} (fallback)` : resource.locale;
}

function printCommandError(error: unknown): void {
  process.stdout.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
}

function printCopyResult(result: KataCopyResult, dryRun: boolean): void {
  const prefix = dryRun ? "DRY-RUN" : result.action.toUpperCase();
  process.stdout.write(
    `${prefix}\t${result.action}\t${result.kind}\t${result.id}\t${result.relativePath}\n`,
  );
}

function warnReadOnlyDryRun(command: string): void {
  warnDeprecated(
    `kata ${command} --dry-run`,
    `This option has no effect and will be removed in the next breaking release. Use kata ${command} without --dry-run.`,
  );
}

export function registerKataCommands(program: Command): void {
  const kata = program
    .command("kata")
    .description("Inspect, copy, and confirm SpecDojo kata resources");

  kata
    .command("list")
    .description("List resolved kata resources and their source")
    .option("--kind <kind>", `Filter by kind (${ALL_LIST_KINDS.join(" | ")})`)
    .option("--all", "Include exec-template and schema, which cannot be ejected", false)
    .option("--project <id>", "Project whose declared repositories are searched")
    .addOption(new Option("--dry-run", "Read-only compatibility option").default(false).hideHelp())
    .action((opts) => {
      if (opts.dryRun) warnReadOnlyDryRun("list");
      try {
        process.stdout.write("KIND\tSOURCE\tEJECTABLE\tID\tPATH\tLOCALE\n");
        for (const resource of listKataResources({
          kind: opts.kind,
          all: opts.all,
          roots: { projectId: opts.project },
        })) {
          process.stdout.write(
            `${resource.kind}\t${resource.source}\t${resource.ejectable ? "yes" : "no"}\t${resource.id}\t${resource.relativePath}\t${formatKataLocale(resource)}\n`,
          );
        }
      } catch (error) {
        printCommandError(error);
      }
    });

  kata
    .command("show")
    .description("Show a kata resource using repository-first resolution")
    .argument("<id>", "Kata document ID")
    .option("--kind <kind>", `Limit lookup to one kind (${KATA_RESOURCE_KINDS.join(" | ")})`)
    .option("--project <id>", "Project whose declared repositories are searched")
    .addOption(new Option("--dry-run", "Read-only compatibility option").default(false).hideHelp())
    .action((id, opts) => {
      if (opts.dryRun) warnReadOnlyDryRun("show");
      try {
        const resource = findKataResource(id, {
          kind: opts.kind,
          roots: { projectId: opts.project },
        });
        const content = readFileSync(resource.resolvedPath, "utf8");
        process.stdout.write(content.endsWith("\n") ? content : `${content}\n`);
      } catch (error) {
        printCommandError(error);
      }
    });

  kata
    .command("status")
    .description("Show referenced/ejected state and package differences")
    .option("--kind <kind>", `Filter by kind (${KATA_RESOURCE_KINDS.join(" | ")})`)
    .option("--project <id>", "Project whose declared repositories are searched")
    .addOption(new Option("--dry-run", "Read-only compatibility option").default(false).hideHelp())
    .action((opts) => {
      if (opts.dryRun) warnReadOnlyDryRun("status");
      try {
        process.stdout.write("KIND\tSTATUS\tDIFF\tID\tPATH\n");
        for (const resource of listKataResources({
          kind: opts.kind,
          roots: { projectId: opts.project },
        })) {
          process.stdout.write(
            `${resource.kind}\t${resource.state}\t${resource.difference}\t${resource.id}\t${resource.relativePath}\n`,
          );
        }
      } catch (error) {
        printCommandError(error);
      }
    });

  kata
    .command("eject")
    .description("Copy one bundled kata resource to its canonical repository path")
    .requiredOption("--id <id>", "Bundled kata document ID")
    .option("--project <id>", "Project whose declared repositories are searched")
    .option("--dry-run", "Print the copy action without writing", false)
    .option("--force", "Overwrite an existing repository file", false)
    .action((opts) => {
      try {
        const result = ejectKata(opts.id, {
          dryRun: opts.dryRun,
          force: opts.force,
          roots: { projectId: opts.project },
        });
        for (const file of [result, ...result.companions]) {
          printCopyResult(file, opts.dryRun);
        }
      } catch (error) {
        printCommandError(error);
      }
    });

  kata
    .command("install")
    .description("Copy all ejectable bundled kata resources to the repository")
    .requiredOption("--all", "Copy all rulebooks, standards, recipes, samples, and templates")
    .option("--project <id>", "Project whose declared repositories are searched")
    .option("--dry-run", "Print copy actions without writing", false)
    .option("--force", "Overwrite existing repository files", false)
    .action((opts) => {
      try {
        for (const result of installAllKata({
          dryRun: opts.dryRun,
          force: opts.force,
          roots: { projectId: opts.project },
        })) {
          printCopyResult(result, opts.dryRun);
        }
      } catch (error) {
        printCommandError(error);
      }
    });

  kata
    .command("confirm")
    .description(
      "Record a person's decision to confirm kata: set the draft rulebook, recipe, samples, and template to ready (all of the given kata, or none)",
    )
    .argument("<kata...>", "Exact kata names (for example: cxd br)")
    .requiredOption("--by <name>", "Person who decided (a human in the members roster)")
    .requiredOption("--ref <id>", "Register item with the basis of the decision (PJR-XXXX)")
    .option("--project <id>", "Project that keeps the record and declares the kata repository")
    .option("--dry-run", "List the files to change and the reasons to stop without writing", false)
    .action((names: string[], opts) => {
      try {
        const result = confirmKata({
          names,
          by: opts.by,
          ref: opts.ref,
          project: opts.project,
          dryRun: opts.dryRun,
        });
        process.stdout.write(
          formatKataConfirm(result, {
            dryRun: opts.dryRun,
            displayRecord: (path) => normalizeRelativePath(relative(specdojoRootDir(), path)),
          }),
        );
        if (result.stops.length > 0) process.exitCode = 1;
      } catch (error) {
        printCommandError(error);
      }
    });
}
