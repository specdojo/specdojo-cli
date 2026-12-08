import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { isRepoQualifiedPath } from "../shared/catalog-paths.js";
import { repoResolverContextForProject, resolveRepoPathValue } from "../shared/repo-resolver.js";
import { isSpecdojoSourceRepository, specdojoRootDir } from "../shared/specdojo-config.js";
import { readSpecdojoNamespace } from "../docs/frontmatter-namespace.js";
import { parsePracticeId, practiceLocalId } from "../shared/practice-id.js";
import {
  authoredKataPath,
  configuredKataAuthority,
  resolveAuthoredKataPathIfExists,
  type AuthoringKind,
} from "./authoring.js";
import {
  resolveSpecdojoPathIfExists,
  resolveSpecdojoReferencePathIfExists,
  resolveWorkingKataRepository,
  specdojoResourceCandidates,
  type SpecdojoResolutionRoots,
} from "../docs/template-resolution.js";
import { readYamlSchemaModelineRef } from "./yaml-schema-modeline.js";

// 型（rulebook / recipe / sample / template）の解決を 1 か所に集約する。
// plan 生成（明示パスの注入）と validate（参照先の存在確認）の両方から使う。

const MISSING = "_MISSING_";
// 解決できなかった型を表すマーカー。呼び出し側が解決結果を判定できるよう公開する。
export const KATA_MISSING = MISSING;
const DOCS_BASE = "docs/ja/specdojo";
const DOCS_BASE_EN = "docs/en/specdojo";
export type KataKind = "recipe" | "sample" | "template";

export type KataRefs = {
  rulebook: string;
  recipe: string;
  sample: string;
  template: string;
};

export type KataTargetKind = "work" | "control" | "generated";

type RulebookRefs = {
  recipe?: string;
  sample?: string | string[];
  template?: string;
  target_format?: string;
  includes?: string[];
};

const KIND_DIR: Record<KataKind, string> = {
  recipe: "recipes",
  sample: "samples",
  template: "templates",
};

function rulebookFsPath(rulebookId: string, roots: SpecdojoResolutionRoots = {}): string {
  const rootDir = roots.repositoryRoot ?? specdojoRootDir();
  const authority = parsePracticeId(rulebookId).authority;
  if (authority && authority !== "specdojo") {
    return (
      resolveAuthoredKataPathIfExists(rulebookId, "rulebook", "md", rootDir, roots.projectId)
        ?.absolutePath ?? resolve(rootDir, practiceRepoPath("rulebook", rulebookId, "md", rootDir))
    );
  }
  const relativePath = practiceRepoPath("rulebook", rulebookId, "md", rootDir);
  const candidates = specdojoResourceCandidates(relativePath, roots);
  return (
    resolveSpecdojoPathIfExists(relativePath, roots) ??
    (!isSpecdojoSourceRepository(rootDir) ? candidates.workingPath : undefined) ??
    candidates.repositoryPath
  );
}

// 型種別 → repo ルート相対ディレクトリ。commit 許可リスト（maintenance / bootstrap 系
// approach で型の変更を許可する範囲）の導出に使う。
export function kataDirsForKinds(kinds: readonly (keyof KataRefs)[]): string[] {
  return [DOCS_BASE, DOCS_BASE_EN].flatMap((base) =>
    kinds.map((kind) => (kind === "rulebook" ? `${base}/rulebooks` : `${base}/${KIND_DIR[kind]}`)),
  );
}

// rulebook frontmatter の recipe / sample / template / target_format を読む。
// ファイル不在・frontmatter なしの場合は空オブジェクトを返す。
export function loadRulebookRefs(
  rulebookId: string,
  roots: SpecdojoResolutionRoots = {},
): RulebookRefs {
  const fsPath = rulebookFsPath(rulebookId, roots);
  if (!existsSync(fsPath)) return {};
  // rulebook frontmatter は `specdojo:` 名前空間配下にある。
  const fm = readSpecdojoNamespace(readFileSync(fsPath, "utf8"));
  const str = (value: unknown): string | undefined =>
    typeof value === "string" && value !== "" ? value : undefined;
  const strArray = (value: unknown): string[] | undefined =>
    Array.isArray(value)
      ? value.filter((v): v is string => typeof v === "string" && v !== "")
      : undefined;
  const strOrArray = (value: unknown): string | string[] | undefined =>
    str(value) ?? strArray(value);
  return {
    recipe: str(fm.recipe),
    sample: strOrArray(fm.sample),
    template: str(fm.template),
    target_format: str(fm.target_format),
    includes: strArray(fm.includes),
  };
}

// sample / template は対象成果物のフォーマットに合わせて拡張子が変わる。
function formatExt(targetFormat: string | undefined): string {
  return targetFormat === "yaml" ? "yaml" : targetFormat === "json" ? "json" : "md";
}

// Canonical repo-root-relative path (no leading slash): the agent opens these files
// from the run CWD (repo root or worktree root).
function repoPath(
  kind: KataKind,
  id: string,
  ext: string,
  rootDir: string = specdojoRootDir(),
): string {
  return practiceRepoPath(kind, id, ext, rootDir);
}

function isSpecdojoResourceId(id: string): boolean {
  const authority = parsePracticeId(id).authority;
  return !authority || authority === "specdojo";
}

function kataReferencePath(
  relativePath: string,
  id: string,
  roots: SpecdojoResolutionRoots = {},
): string {
  if (!isSpecdojoResourceId(id)) return relativePath;
  const resolved = resolveSpecdojoReferencePathIfExists(relativePath, roots);
  if (resolved) return resolved;
  const rootDir = roots.repositoryRoot ?? specdojoRootDir();
  if (!isSpecdojoSourceRepository(rootDir)) {
    const working = resolveWorkingKataRepository(roots);
    if (working) return `${working.name}:${relativePath}`;
  }
  return relativePath;
}

function kataFsPath(
  kind: KataKind,
  relativePath: string,
  id: string,
  roots: SpecdojoResolutionRoots = {},
): string {
  const rootDir = roots.repositoryRoot ?? specdojoRootDir();
  if (!isSpecdojoResourceId(id)) {
    const extension = relativePath.split(".").pop();
    if (extension && ["md", "yaml", "yml", "json"].includes(extension)) {
      return (
        resolveAuthoredKataPathIfExists(
          id,
          kind,
          extension as "md" | "yaml" | "yml" | "json",
          rootDir,
          roots.projectId,
        )?.absolutePath ?? resolve(rootDir, relativePath)
      );
    }
    return resolve(rootDir, relativePath);
  }
  const candidates = specdojoResourceCandidates(relativePath, roots);
  return (
    resolveSpecdojoPathIfExists(relativePath, roots) ??
    (!isSpecdojoSourceRepository(rootDir) ? candidates.workingPath : undefined) ??
    candidates.repositoryPath
  );
}

function practiceRepoPath(
  kind: AuthoringKind,
  id: string,
  ext: string,
  rootDir: string = specdojoRootDir(),
): string {
  const authority = parsePracticeId(id).authority;
  const directory = kind === "rulebook" ? "rulebooks" : KIND_DIR[kind];
  if (authority && authority !== "specdojo") {
    if (authority !== configuredKataAuthority(rootDir)) {
      return `${KATA_UNRESOLVABLE_BASE}/${directory}/${practiceLocalId(id)}.${ext}`;
    }
    return authoredKataPath(id, kind).replace(/\.md$/, `.${ext}`);
  }
  return `${DOCS_BASE}/${directory}/${practiceLocalId(id)}.${ext}`;
}

const KATA_UNRESOLVABLE_BASE = ".specdojo/unresolvable-kata";

export function resolveKataDocumentPathIfExists(
  kind: AuthoringKind,
  id: string,
  extension: string,
  roots: SpecdojoResolutionRoots = {},
): string | undefined {
  const repositoryRoot = roots.repositoryRoot ?? specdojoRootDir();
  const authority = parsePracticeId(id).authority;
  if (authority && authority !== "specdojo") {
    if (authority !== configuredKataAuthority(repositoryRoot)) return undefined;
    if (!["md", "yaml", "yml", "json"].includes(extension)) return undefined;
    return resolveAuthoredKataPathIfExists(
      id,
      kind,
      extension as "md" | "yaml" | "yml" | "json",
      repositoryRoot,
    )?.absolutePath;
  }
  return resolveSpecdojoPathIfExists(practiceRepoPath(kind, id, extension, repositoryRoot), roots);
}

// 宣言 ID は拡張子を持たないため、対象形式を優先しつつ実在する例外形式も解決する。
// dct-index の YAML 正本に対する Markdown 生成ビュー template などが該当する。
function declaredRefExt(
  kind: KataKind,
  id: string,
  preferredExt: string,
  roots: SpecdojoResolutionRoots = {},
): string {
  const candidates = kind === "recipe" ? ["md"] : [preferredExt, "md", "yaml", "json"];
  for (const ext of [...new Set(candidates)]) {
    if (resolveKataDocumentPathIfExists(kind, id, ext, roots)) return ext;
  }
  return preferredExt;
}

// recipe / sample / template を 1 件解決する。
// rulebook frontmatter の宣言だけを正とする。未判断・不要・未宣言は MISSING を返す。
function resolveRef(
  kind: KataKind,
  declaredId: string | string[] | undefined,
  ext: string,
  roots: SpecdojoResolutionRoots = {},
): string {
  const rootDir = roots.repositoryRoot ?? specdojoRootDir();
  // 複数 sample は宣言順の先頭を既定例として使う。
  const primaryId = Array.isArray(declaredId) ? declaredId[0] : declaredId;
  if (primaryId === "none" || primaryId === "undecided" || primaryId === "not-needed") {
    return MISSING;
  }
  if (primaryId) {
    const resolvedExt = declaredRefExt(kind, primaryId, ext, roots);
    const relativePath = !isSpecdojoResourceId(primaryId)
      ? (resolveAuthoredKataPathIfExists(
          primaryId,
          kind,
          resolvedExt as "md" | "yaml" | "yml" | "json",
          rootDir,
          roots.projectId,
        )?.relativePath ?? repoPath(kind, primaryId, resolvedExt, rootDir))
      : repoPath(kind, primaryId, resolvedExt, rootDir);
    return kataReferencePath(relativePath, primaryId, roots);
  }
  return MISSING;
}

// 成果物の rulebook ID を起点に、recipe / sample / template の repo 相対パスを解決する。
// 要否と所在は rulebook frontmatter だけを正本とし、成果物カタログの宣言は参照しない。
// kind: generated は型を適用しないため、rulebook 宣言の有無にかかわらず全項目を MISSING にする。
// 該当なしの項目は MISSING を返し、表示構造はテンプレート側に委ねる。
export function resolveKataRefs(
  rulebookId: string | undefined,
  targetKind?: KataTargetKind,
  roots: SpecdojoResolutionRoots = {},
): KataRefs {
  if (targetKind === "generated") {
    return { rulebook: MISSING, recipe: MISSING, sample: MISSING, template: MISSING };
  }
  const usableRulebookId =
    rulebookId && rulebookId !== "none" && rulebookId !== "undecided" && rulebookId !== "not-needed"
      ? rulebookId
      : undefined;
  const fm = usableRulebookId ? loadRulebookRefs(usableRulebookId, roots) : {};
  return {
    rulebook: usableRulebookId
      ? kataReferencePath(rulebookRepoPath(usableRulebookId, roots), usableRulebookId, roots)
      : MISSING,
    recipe: usableRulebookId ? resolveRef("recipe", fm.recipe, "md", roots) : MISSING,
    sample: usableRulebookId
      ? resolveRef("sample", fm.sample, formatExt(fm.target_format), roots)
      : MISSING,
    template: usableRulebookId
      ? resolveRef("template", fm.template, formatExt(fm.target_format), roots)
      : MISSING,
  };
}

// rulebook の repo 相対パス（先頭スラッシュ無し）。
function rulebookRepoPath(rulebookId: string, roots: SpecdojoResolutionRoots = {}): string {
  const rootDir = roots.repositoryRoot ?? specdojoRootDir();
  return !isSpecdojoResourceId(rulebookId)
    ? (resolveAuthoredKataPathIfExists(rulebookId, "rulebook", "md", rootDir, roots.projectId)
        ?.relativePath ?? practiceRepoPath("rulebook", rulebookId, "md", rootDir))
    : practiceRepoPath("rulebook", rulebookId, "md", rootDir);
}

// 主 rulebook の frontmatter `includes` から、併せて適用する rulebook の宣言順・重複除去済み
// ID 一覧を返す。自己参照は除外する。単一段のみ（include 先の include はたどらない）。
function declaredIncludeIds(rulebookId: string, roots: SpecdojoResolutionRoots = {}): string[] {
  const fm = loadRulebookRefs(rulebookId, roots);
  const ids = fm.includes ?? [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const id of ids) {
    if (id === rulebookId || seen.has(id)) continue;
    seen.add(id);
    out.push(id);
  }
  return out;
}

// plan 注入用: 主 rulebook が include する rulebook の repo 相対パス一覧。
// 実在するファイルのみを返す（不在の宣言は validate で警告する）。
export function resolveIncludedRulebooks(
  rulebookId: string | undefined,
  roots: SpecdojoResolutionRoots = {},
): string[] {
  if (
    !rulebookId ||
    rulebookId === "none" ||
    rulebookId === "undecided" ||
    rulebookId === "not-needed"
  ) {
    return [];
  }
  return declaredIncludeIds(rulebookId, roots)
    .filter((id) => existsSync(rulebookFsPath(id, roots)))
    .map((id) => kataReferencePath(rulebookRepoPath(id, roots), id, roots));
}

export type DeclaredInclude = {
  id: string;
  fsPath: string;
  selfReference: boolean;
};

// validate 用: 主 rulebook が宣言する include の一覧（実在に関わらず）。
// 自己参照フラグ付きで返し、呼び出し側で存在・種別を検査する。
export function declaredIncludes(
  rulebookId: string,
  roots: SpecdojoResolutionRoots = {},
): DeclaredInclude[] {
  const fm = loadRulebookRefs(rulebookId, roots);
  const ids = fm.includes ?? [];
  const seen = new Set<string>();
  const out: DeclaredInclude[] = [];
  for (const id of ids) {
    if (seen.has(id)) continue;
    seen.add(id);
    out.push({ id, fsPath: rulebookFsPath(id, roots), selfReference: id === rulebookId });
  }
  return out;
}

// 成果物を検証する schema の repo 相対パスを、対象 YAML の yaml-language-server
// modeline から解決する。schema の正本は rulebook frontmatter や命名規約ではなく
// YAML ファイル自身の先頭宣言である。
export function resolveDeliverableSchemaRef(
  deliverablePath: string | undefined,
  roots: SpecdojoResolutionRoots = {},
): string {
  const rootDir = roots.repositoryRoot ?? specdojoRootDir();
  if (deliverablePath && isRepoQualifiedPath(deliverablePath)) {
    const location = resolveRepoPathValue(
      repoResolverContextForProject(rootDir, roots.projectId),
      deliverablePath,
    );
    if (!location.available) return MISSING;
    const relativePath = readYamlSchemaModelineRef(location.root, location.path);
    if (!relativePath) return MISSING;
    return (
      resolveSpecdojoReferencePathIfExists(relativePath, roots) ??
      (location.identity.kind === "repo"
        ? `${location.identity.name}:${relativePath}`
        : relativePath)
    );
  }
  const relativePath = readYamlSchemaModelineRef(rootDir, deliverablePath);
  if (!relativePath) return MISSING;
  return resolveSpecdojoReferencePathIfExists(relativePath, roots) ?? relativePath;
}

export type DeclaredKata = {
  kind: KataKind;
  id: string;
  fsPath: string;
};

// rulebook frontmatter で宣言された recipe / sample / template の絶対パス一覧。
// not-needed・undecided・旧 none・未宣言は含めない（validate で存在確認するため）。
export function declaredKata(
  rulebookId: string,
  roots: SpecdojoResolutionRoots = {},
): DeclaredKata[] {
  const rootDir = roots.repositoryRoot ?? specdojoRootDir();
  const fm = loadRulebookRefs(rulebookId, roots);
  const out: DeclaredKata[] = [];
  const add = (kind: KataKind, value: string | string[] | undefined, ext: string): void => {
    const ids = Array.isArray(value) ? value : value ? [value] : [];
    for (const id of ids) {
      if (id === "none" || id === "not-needed" || id === "undecided") continue;
      const relativePath = repoPath(kind, id, declaredRefExt(kind, id, ext, roots), rootDir);
      out.push({
        kind,
        id,
        fsPath: kataFsPath(kind, relativePath, id, roots),
      });
    }
  };
  add("recipe", fm.recipe, "md");
  add("sample", fm.sample, formatExt(fm.target_format));
  add("template", fm.template, formatExt(fm.target_format));
  return out;
}
