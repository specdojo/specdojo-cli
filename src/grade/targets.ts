import { isGradeDocument, isYamlDocument } from "../shared/document-metadata.js";
import { resolveRecordPath, toRecordPath, toRecordRoot } from "./record-root.js";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, realpathSync } from "node:fs";
import { dirname, extname, isAbsolute, join, relative, resolve } from "node:path";
import { load } from "../shared/yaml.js";
import { collectResolvedDeliverables, readCatalogDocs } from "../catalog/build.js";
import { isTrashedPath, resolveBasePath } from "../catalog/paths.js";
import { isRepoQualifiedPath } from "../shared/catalog-paths.js";
import { repoResolverContextForProject, resolveCatalogFilePath } from "../shared/repo-resolver.js";
import { repositoryIdentityRoot } from "../shared/local-config.js";
import { listFilesRecursive } from "../shared/fs.js";
import type { EvidenceRef } from "../shared/catalog-render.js";
import { gradeTranslator } from "./messages/index.js";
import { gradeContentHash, gradeContentMatches } from "./result.js";
import { readSpecdojoNamespace } from "../docs/frontmatter-namespace.js";
import type { AuthoringKind } from "../kata/authoring.js";
import {
  DEFAULT_GRADE_KATA_BASES,
  gradeKataBases,
  kataBasesOf,
  resolveGradeKataPath,
} from "./kata-paths.js";
import { resolveWorkingKataRepository } from "../docs/template-resolution.js";
import {
  GRADE_TARGETS,
  KATA_DIRS,
  KATA_REFERENCE_EXTENSIONS,
  KATA_REFERENCE_FIELDS,
  gradedViewpoints,
  isRecord,
  parseGradeDocument,
  type GradeDoneCriterion,
  type GradeTarget,
  type MarkdownDocument,
} from "./core.js";
import { VIEWPOINTS_SOURCE_KEY, stableJson, viewpointsSourceHash } from "./viewpoints-source.js";
import { commonViewpointsPath, resolveViewpointsDoc } from "../review/plan.js";
import type { GradeRubric, ReviewViewpointsDoc } from "../review/types.js";
import {
  assertValidActor,
  getOutputLocale,
  getProjectCatalogPath,
  getProjectMembersPath,
  getProjectRolesPath,
  getProjectSchedulePath,
  getProjectViewpointsPath,
  loadConfig,
  resolveAgentMember,
  resolveRepoQualifiedPath,
  resolveRepoRoot,
  selectConfigProjectId,
  specdojoRootDir,
  type MemberRoster,
  type SpecDojoProjectConfig,
} from "../shared/specdojo-config.js";

export function resolveProject(
  projectOption?: string,
  rootDir: string = specdojoRootDir(),
): {
  id: string;
  project: SpecDojoProjectConfig;
} {
  const { config } = loadConfig(rootDir);
  if (!config) throw new Error("grade commands require .specdojo/specdojo.config.json");
  const id = selectConfigProjectId(config, projectOption, rootDir);
  const project = config.projects[id];
  if (!project) throw new Error(`Unknown project: ${id}`);
  return { id, project };
}

export function loadViewpoints(projectOption?: string): ReviewViewpointsDoc {
  const { project } = resolveProject(projectOption);
  const path = getProjectViewpointsPath(project);
  return resolveViewpointsDoc(path ? resolve(specdojoRootDir(), path) : commonViewpointsPath());
}

// 対象探索は観点定義が無いプロジェクトでも動かす。その場合は突き合わせ先を持たない扱いにする。
export function loadViewpointsIfConfigured(
  projectOption: string | undefined,
  rootDir: string,
): ReviewViewpointsDoc | undefined {
  const path = getProjectViewpointsPath(resolveProject(projectOption, rootDir).project);
  if (!path) return resolveViewpointsDoc(commonViewpointsPath());
  if (!existsSync(resolve(rootDir, path))) return undefined;
  return resolveViewpointsDoc(resolve(rootDir, path));
}

export function resolveGradeActor(actor: string, roster: MemberRoster | null): string {
  const normalized = actor.trim();
  if (!normalized) throw new Error("--by must be a non-empty agent-members.yaml nickname");
  if (!roster) throw new Error("members_path is required for grade apply --by");
  const resolvedAgent = resolveAgentMember(roster, normalized);
  if (resolvedAgent) return resolvedAgent.nickname;
  assertValidActor(normalized, roster);
  if (roster.members.filter((member) => member.nickname === normalized).length !== 1) {
    throw new Error(`Duplicate actor nickname in members_path: ${normalized}`);
  }
  return normalized;
}

export function assertRubric(doc: ReviewViewpointsDoc): GradeRubric {
  const rubric = doc.grade_rubric;
  if (!rubric) throw new Error("Resolved viewpoints do not define grade_rubric");
  // すべての観点が grade の対象なので、重みのない category の観点は score へ黙って入らなくなる。
  for (const viewpoint of doc.viewpoints ?? []) {
    for (const target of viewpoint.grade_targets ?? GRADE_TARGETS) {
      const weight = rubric.weights[target]?.[viewpoint.category];
      if (typeof weight !== "number" || weight <= 0) {
        throw new Error(
          `grade_rubric ${rubric.id} has no ${target} weight for category '${viewpoint.category}' used by ${viewpoint.id}`,
        );
      }
    }
  }
  assertSizeLimits(rubric);
  return rubric;
}

// size_limits は schema でも検証するが、未検証の観点定義から数値でない上限を読むと比較が
// 常に偽になり、上限の超過を黙って見逃す。
function assertSizeLimits(rubric: GradeRubric): void {
  const limits: unknown = rubric.size_limits;
  if (limits === undefined) return;
  if (!isRecord(limits))
    throw new Error(`grade_rubric ${rubric.id}: size_limits must be a mapping`);
  for (const key of ["sample_ratio", "growth_ratio", "operations_ratio"] as const) {
    const threshold = limits[key];
    if (threshold === undefined) continue;
    if (
      !isRecord(threshold) ||
      typeof threshold.minor !== "number" ||
      typeof threshold.major !== "number" ||
      !(threshold.minor > 0) ||
      threshold.major < threshold.minor ||
      (threshold.min_characters !== undefined &&
        (!Number.isSafeInteger(threshold.min_characters) || Number(threshold.min_characters) < 0))
    ) {
      throw new Error(
        `grade_rubric ${rubric.id}: size_limits.${key} needs positive minor, major >= minor, and a non-negative integer min_characters`,
      );
    }
  }
  const headings = limits.operations_headings;
  if (
    headings !== undefined &&
    (!Array.isArray(headings) ||
      headings.some((heading) => typeof heading !== "string" || !heading))
  ) {
    throw new Error(
      `grade_rubric ${rubric.id}: size_limits.operations_headings must be non-empty strings`,
    );
  }
}

export function relativePathFromRoot(path: string, rootDir: string): string {
  return relative(rootDir, path).replace(/\\/g, "/");
}

/**
 * 記録（結果・状態・ハッシュ・照合のキー）と表示に使う path。worktree の grade でも元の作業ツリー
 * から数える（PJR-SNAT）。worktree からは開けないことがあるため、開くときは
 * resolveSafeMarkdownPath か resolveRecordPath で戻す。agent や git に渡す path には
 * workingRelativePath を使う。
 */
export function repoRelativePath(path: string, rootDir = specdojoRootDir()): string {
  return relativePathFromRoot(toRecordPath(path), toRecordRoot(rootDir));
}

/** 作業ディレクトリ（worktree の grade では worktree）から開ける path。記録には残さない（PJR-QQRN）。 */
export function workingRelativePath(path: string): string {
  return relativePathFromRoot(path, specdojoRootDir());
}

export type KataReference = {
  id: string;
  path: string;
  kind: (typeof KATA_DIRS)[number];
  references: string[];
};

function referenceIds(metadata: Record<string, unknown>): string[] {
  return KATA_REFERENCE_FIELDS.flatMap((field) => {
    const value = metadata[field];
    if (typeof value === "string") return [value];
    if (Array.isArray(value))
      return value.filter((item): item is string => typeof item === "string");
    return [];
  }).filter((id) => id !== "none" && id !== "undecided");
}

function parseKataReference(path: string, kind: KataReference["kind"]): KataReference | null {
  try {
    const extension = extname(path).toLowerCase();
    let metadata: Record<string, unknown>;
    if (extension === ".md" || isYamlDocument(path)) {
      metadata = parseGradeDocument(readFileSync(path, "utf8"), repoRelativePath(path)).data
        .specdojo as Record<string, unknown>;
    } else {
      const parsed = load(readFileSync(path, "utf8"));
      if (!isRecord(parsed)) return null;
      metadata = isRecord(parsed.specdojo) ? parsed.specdojo : parsed;
    }
    const id = typeof metadata.id === "string" ? metadata.id.trim() : "";
    if (!id) return null;
    return { id, path, kind, references: referenceIds(metadata) };
  } catch {
    // Some reusable snippets in Kata directories are Markdown fragments rather than documents.
    return null;
  }
}

// `repos` で宣言した SpecDojo 本体のリポジトリ（公開前の作業中の型を持つもの）の root。
// 宣言が無い project と SpecDojo 自身のリポジトリでは undefined になる（PJR-2H8W）。
export function gradeWorkingKataRoot(rootDir: string, projectId?: string): string | undefined {
  return resolveWorkingKataRepository({ repositoryRoot: rootDir, projectId })?.root;
}

// grade の評価対象は利用リポジトリが所有する kata と、宣言した本体のリポジトリの作業中の kata に
// 限る。package 側の kata は SpecDojo が管理する成果物であり、利用プロジェクトが評価・改善する
// 対象ではない。フォールバックは個別ファイルの解決にのみ用い、対象の列挙には用いない。
// 同じ id は利用リポジトリ（eject した版）を優先し、その中では gradeKataBases の順に従う。
// generated/ 配下の YAML 表示ページは正本と同じ id を持ち、古いまま残ると正本より先に選ばれて
// grade が古い内容を読む（PJR-1RJP）ため、参照の候補から除く。
export function loadKataReferences(
  root: string = specdojoRootDir(),
  projectId?: string,
): KataReference[] {
  const references = new Map<string, KataReference>();
  const workingRoot = gradeWorkingKataRoot(root, projectId);
  const kataBases = gradeKataBases(root, projectId);
  const scans = [root, ...(workingRoot ? [workingRoot] : [])].flatMap((repositoryRoot) =>
    kataBases.flatMap((base) =>
      KATA_DIRS.map((kind) => ({ kind, kindDir: join(repositoryRoot, base, kind) })),
    ),
  );
  for (const { kind, kindDir } of scans) {
    const paths = listFilesRecursive(kindDir)
      .filter((path) => !relativePathFromRoot(path, kindDir).split("/").includes("generated"))
      .filter((path) => KATA_REFERENCE_EXTENSIONS.has(extname(path).toLowerCase()))
      .flatMap((path) => {
        const reference = parseKataReference(path, kind);
        return reference ? [reference] : [];
      });
    for (const reference of paths) {
      if (!references.has(reference.id)) references.set(reference.id, reference);
    }
  }
  return [...references.values()];
}

export function resolveGradeReferencePathsFromCatalog(
  path: string,
  catalog: KataReference[],
  project?: string,
): string[] {
  const target = resolveSafeMarkdownPath(path, specdojoRootDir(), project);
  const targetDocument = parseGradeDocument(readFileSync(target, "utf8"), repoRelativePath(target));
  const targetMetadata = targetDocument.data.specdojo as Record<string, unknown>;
  const targetId = typeof targetMetadata.id === "string" ? targetMetadata.id.trim() : "";
  if (!targetId) return [];

  const byId = new Map(catalog.map((item) => [item.id, item]));
  const selected = new Map<string, KataReference>();
  const add = (item: KataReference | undefined) => {
    if (item && item.path !== target) selected.set(item.id, item);
  };

  for (const id of referenceIds(targetMetadata)) add(byId.get(id));
  for (const item of catalog) if (item.references.includes(targetId)) add(item);

  // A document and the directly linked rulebook/recipe form the anchor of a Kata set.
  // Follow their declared links, but do not recursively traverse sibling back-links.
  for (let depth = 0; depth < 2; depth += 1) {
    for (const item of [...selected.values()]) {
      if (item.kind !== "rulebooks" && item.kind !== "recipes") continue;
      for (const id of item.references) add(byId.get(id));
    }
  }
  const paths = [...selected.values()].map((item) => item.path);
  const standard = authoringStandardReferencePath(targetMetadata, target, project);
  if (standard && !paths.includes(standard)) paths.push(standard);
  return paths.sort();
}

// Kata 以外の文書の種類は、rulebook ではなく種類ごとの書き方の標準を物差しにする（PJR-100S）。
export const AUTHORING_STANDARD_DOCUMENT_TYPES: ReadonlySet<string> = new Set([
  "guide",
  "philosophy",
  "standard",
  "reference",
]);

/** `specdojo.type` of a document, or "" when it has none. */
export function documentType(metadata: Record<string, unknown>): string {
  return typeof metadata.type === "string" ? metadata.type.trim() : "";
}

// 文書の種類の書き方の標準（`<type>-authoring-standard.md`）。利用リポジトリ、宣言した本体の
// リポジトリの順に、それぞれの中では gradeKataBases の順に探す。plan の参考資料はこの 2 つの中に限られるため、どちらにも標準が無い場合
// （npm 同梱だけの場合）は undefined を返す。標準を持たない種類も undefined である。
export function authoringStandardPath(
  metadata: Record<string, unknown>,
  rootDir: string,
  project?: string,
): string | undefined {
  const type = documentType(metadata);
  if (!AUTHORING_STANDARD_DOCUMENT_TYPES.has(type)) return undefined;
  const workingRoot = gradeWorkingKataRoot(rootDir, project);
  const kataBases = gradeKataBases(rootDir, project);
  return [rootDir, ...(workingRoot ? [workingRoot] : [])]
    .flatMap((repositoryRoot) =>
      kataBases.map((base) =>
        join(repositoryRoot, base, "standards", `${type}-authoring-standard.md`),
      ),
    )
    .find((candidate) => existsSync(candidate));
}

function authoringStandardReferencePath(
  metadata: Record<string, unknown>,
  target: string,
  project?: string,
): string | undefined {
  const path = authoringStandardPath(metadata, specdojoRootDir(), project);
  if (!path || path === target) return undefined;
  return path;
}

export function resolveGradeReferencePaths(path: string, project?: string): string[] {
  return resolveGradeReferencePathsFromCatalog(
    path,
    loadKataReferences(specdojoRootDir(), project),
    project,
  );
}

/** Kata directory that holds the document, or undefined when it is not in one graded as kata. */
export function gradeKataDirectory(
  path: string,
  project?: string,
  rootDir = specdojoRootDir(),
): KataReference["kind"] | undefined {
  const rel = repoRelativePath(path, rootDir);
  const kataBases = gradeKataBases(rootDir, project);
  return KATA_DIRS.find((candidate) =>
    kataBases.some((base) => {
      const marker = `${base}/${candidate}/`;
      return rel.startsWith(marker) || rel.includes(`/${marker}`);
    }),
  );
}

function gradeReferenceExampleFamily(
  target: GradeTarget,
  path: string,
  metadata: Record<string, unknown>,
  project?: string,
): string | null {
  if (target === "kata") {
    const kind = gradeKataDirectory(path, project);
    if (kind) return kind;
  }
  const type = typeof metadata.type === "string" ? metadata.type.trim() : "";
  return type || null;
}

export type GradeReferenceExample = {
  path: string;
  family: string | null;
  status: string;
};

export function parseGradeReferenceExample(
  path: string,
  target: GradeTarget,
  project?: string,
): GradeReferenceExample | null {
  try {
    const absolute = resolveSafeMarkdownPath(path, specdojoRootDir(), project);
    const document = parseGradeDocument(readFileSync(absolute, "utf8"), repoRelativePath(absolute));
    const metadata = document.data.specdojo as Record<string, unknown>;
    return {
      path: absolute,
      family: gradeReferenceExampleFamily(target, absolute, metadata, project),
      status: typeof metadata.status === "string" ? metadata.status.trim() : "",
    };
  } catch {
    return null;
  }
}

export function selectGradeReferenceExampleFromCatalog(opts: {
  target: GradeTarget;
  path: string;
  project?: string;
  candidates: GradeReferenceExample[];
  random?: () => number;
}): string | undefined {
  const target = resolveSafeMarkdownPath(opts.path, specdojoRootDir(), opts.project);
  const targetDocument = parseGradeDocument(readFileSync(target, "utf8"), repoRelativePath(target));
  const targetMetadata = targetDocument.data.specdojo as Record<string, unknown>;
  const family = gradeReferenceExampleFamily(opts.target, target, targetMetadata, opts.project);
  if (!family) return undefined;

  // 同種別だけを候補にする。種別が違うと構造も目的も異なり、記載水準の基準として
  // 誤りを招く。template はプレースホルダを正解と誤解させ、rulebook は recipe の
  // 基準にならない。該当がなければリファレンスなしで評価する。
  const candidates = opts.candidates
    .filter(
      (candidate) =>
        candidate.path !== target && candidate.family === family && candidate.status === "ready",
    )
    .map((candidate) => candidate.path)
    .sort();
  if (candidates.length === 0) return undefined;

  const random = opts.random ?? Math.random;
  const sample = random();
  const normalizedSample = Number.isFinite(sample) ? Math.max(0, sample) : 0;
  const index = Math.min(Math.floor(normalizedSample * candidates.length), candidates.length - 1);
  return candidates[index];
}

export function selectGradeReferenceExample(opts: {
  target: GradeTarget;
  path: string;
  project?: string;
  candidates: string[];
  random?: () => number;
}): string | undefined {
  return selectGradeReferenceExampleFromCatalog({
    ...opts,
    candidates: opts.candidates.flatMap((candidate) => {
      const parsed = parseGradeReferenceExample(candidate, opts.target, opts.project);
      return parsed ? [parsed] : [];
    }),
  });
}

// Project whose declared repositories bound grade paths.
function gradePathProject(
  root: string,
  projectOption: string | undefined,
): SpecDojoProjectConfig | undefined {
  const { config } = loadConfig(root);
  return config?.projects[selectConfigProjectId(config, projectOption, root)];
}

function isInsidePath(base: string, path: string): boolean {
  const rel = relative(base, path);
  return (
    rel !== ".." &&
    !rel.startsWith(`..${process.platform === "win32" ? "\\" : "/"}`) &&
    !isAbsolute(rel)
  );
}

/**
 * `grade list` prints a document of a declared repository relative to the main checkout
 * (`../<repo path>/...`). Inside a linked worktree (for example `grade run --worktree`) that path
 * leaves the worktree, so read it against the main checkout and map it to the repository root
 * the worktree resolves (PJR-3VG0). Returns undefined when no declared repository contains it.
 */
function declaredRepositoryPathFromMainCheckout(
  root: string,
  input: string,
  project: SpecDojoProjectConfig | undefined,
): string | undefined {
  if (isAbsolute(input)) return undefined;
  const mainRoot = repositoryIdentityRoot(root);
  const candidate = resolve(mainRoot, input);
  const repos = [...(project?.repos ?? [])].sort((a, b) => b.path.length - a.path.length);
  for (const repo of repos) {
    const declared = resolve(mainRoot, repo.path);
    if (!isInsidePath(declared, candidate)) continue;
    return resolve(resolveRepoRoot(root, repo), relative(declared, candidate));
  }
  return undefined;
}

/**
 * Existing roots of the declared repositories outside the working tree. The grader is given them
 * read-only, so it can read a repository document and its dependencies (PJR-3VG0).
 */
export function gradeAgentReadRoots(projectOption?: string, root = specdojoRootDir()): string[] {
  const roots = (gradePathProject(root, projectOption)?.repos ?? [])
    .map((repo) => resolveRepoRoot(root, repo))
    .filter((repoRoot) => existsSync(repoRoot) && !isInsidePath(root, repoRoot));
  return [...new Set(roots)].sort();
}

/**
 * Where the document named by the `path` of a grade record is in the current checkout. The file may
 * be gone. `isRepositoryMissing` tells a document whose declared repository is not checked out, so
 * its absence says nothing about whether the document moved.
 */
export function locateRecordedDocument(
  recordedPath: string,
  projectOption?: string,
  root = specdojoRootDir(),
): { path: string; isRepositoryMissing: boolean } {
  const direct = resolve(root, recordedPath);
  const project = gradePathProject(root, projectOption);
  const repoRoots = (project?.repos ?? []).map((repo) => resolveRepoRoot(root, repo));
  // Same order as resolveSafeMarkdownPath: the working tree, the record root, the main checkout.
  const candidates = [
    direct,
    resolveRecordPath(recordedPath, root),
    declaredRepositoryPathFromMainCheckout(root, recordedPath, project),
  ];
  for (const path of candidates) {
    if (path === undefined) continue;
    const base = repoRoots.find((repoRoot) => isInsidePath(repoRoot, path));
    if (base !== undefined) return { path, isRepositoryMissing: !existsSync(base) };
  }
  return { path: direct, isRepositoryMissing: false };
}

export function resolveSafeMarkdownPath(
  input: string,
  root = specdojoRootDir(),
  projectOption?: string,
): string {
  // `<repo>:<path>` names a document of a declared repository, as in catalog paths and exec
  // targets (PJR-WAXV). An undeclared prefix stays a project-relative path.
  const project = isRepoQualifiedPath(input) ? gradePathProject(root, projectOption) : undefined;
  const qualified = project ? resolveRepoQualifiedPath(root, project, input) : null;
  let absolute = qualified ? qualified.absolutePath : resolve(root, input);
  const inside = isInsidePath;
  const roots = [root];
  if (!inside(root, absolute)) {
    const pathProject = gradePathProject(root, projectOption);
    for (const repo of pathProject?.repos ?? []) roots.push(resolveRepoRoot(root, repo));
    if (!qualified && !roots.some((base) => inside(base, absolute))) {
      // 記録の path は元の作業ツリーから数えてあり、それは main checkout とは限らない（PJR-QQRN）。
      const recorded = resolveRecordPath(input, root);
      absolute = roots.some((base) => inside(base, recorded))
        ? recorded
        : (declaredRepositoryPathFromMainCheckout(root, input, pathProject) ?? absolute);
    }
  }
  if (!roots.some((base) => inside(base, absolute)))
    throw new Error(`Path is outside repository or declared project.repos: ${input}`);
  if (!isGradeDocument(absolute)) {
    throw new Error(`${input}: grade supports Markdown and YAML documents`);
  }
  if (!existsSync(absolute)) throw new Error(`Document not found: ${input}`);
  if (!roots.some((base) => existsSync(base) && inside(realpathSync(base), realpathSync(absolute))))
    throw new Error(`Path is outside repository or declared project.repos: ${input}`);
  return absolute;
}

export function resolveSafeRepositoryPath(input: string, option: string): string {
  const root = specdojoRootDir();
  const absolute = resolve(root, input);
  const rel = relativePathFromRoot(absolute, root);
  if (rel === ".." || rel.startsWith("../") || isAbsolute(rel)) {
    throw new Error(`${option} must be inside the repository`);
  }
  let ancestor = absolute;
  while (!existsSync(ancestor)) ancestor = dirname(ancestor);
  const realRelative = relativePathFromRoot(realpathSync(ancestor), realpathSync(root));
  if (realRelative === ".." || realRelative.startsWith("../") || isAbsolute(realRelative))
    throw new Error(`${option} must be inside the repository`);
  return absolute;
}

// grade plan の参考資料のパス。利用リポジトリの中に加え、宣言した本体のリポジトリの作業中の型を
// 許す。評価対象と同じく、本体の文書はプロジェクトリポジトリからの相対パス（`../<repo>/...`）で表す。
export function resolveSafeReferencePath(input: string, project?: string): string {
  const root = specdojoRootDir();
  const workingRoot = gradeWorkingKataRoot(root, project);
  if (workingRoot) {
    const absolute = resolve(root, input);
    const rel = relativePathFromRoot(absolute, workingRoot);
    if (rel !== ".." && !rel.startsWith("../") && !isAbsolute(rel) && existsSync(absolute)) {
      const realRel = relativePathFromRoot(realpathSync(absolute), realpathSync(workingRoot));
      if (realRel !== ".." && !realRel.startsWith("../") && !isAbsolute(realRel)) return absolute;
    }
  }
  return resolveSafeRepositoryPath(input, "reference");
}

export function isGeneratedGradeTarget(path: string, rootDir = specdojoRootDir()): boolean {
  return relativePathFromRoot(path, rootDir).split("/").includes("generated");
}

export function isTrashedGradeTarget(path: string, rootDir = specdojoRootDir()): boolean {
  return isTrashedPath(relativePathFromRoot(path, rootDir));
}

export type DeliverableCatalogEntry = {
  path: string;
  localId: string;
  doneCriteria: GradeDoneCriterion[];
  dependsOn?: string[];
  /** Implementation evidence the document is checked against (catalog evidence_refs). */
  evidenceRefs?: EvidenceRef[];
  /** SHA-256 of the catalog entry definition; the catalog-entry comparison source. */
  entryHash: string;
};

function criterionId(index: number): string {
  return `DC-${String(index + 1).padStart(3, "0")}`;
}

// カタログの評価可能な成果物を絶対パスで引ける形にする。grade の対象探索と
// done_criteria の解決が同じ集合を見るよう、両者はこの関数を共有する。
export function loadDeliverableCatalog(
  projectOption?: string,
  root = specdojoRootDir(),
): Map<string, DeliverableCatalogEntry> {
  const { id: projectId, project } = resolveProject(projectOption, root);
  const catalog = getProjectCatalogPath(project);
  if (!catalog) throw new Error("catalog_path is required for deliverable grading");
  const entries = new Map<string, DeliverableCatalogEntry>();
  const repoContext = repoResolverContextForProject(root, projectId);
  const locale = getOutputLocale(loadConfig(root).config);
  const catalogs = readCatalogDocs(resolve(root, catalog), locale);
  // Without an unreadable catalog, documents would be left out or graded without their done
  // criteria, so stop instead of grading the rest (PJR-ZSH6).
  if (catalogs.skipped.length > 0) {
    throw new Error(
      gradeTranslator(locale)("discovery.unreadableCatalogs", {
        count: catalogs.skipped.length,
        files: catalogs.skipped
          .map((entry) => `${relativePathFromRoot(entry.filePath, root)}: ${entry.reason}`)
          .join("; "),
      }),
    );
  }
  for (const loaded of catalogs.loaded) {
    const resolved: Parameters<typeof collectResolvedDeliverables>[2] = [];
    collectResolvedDeliverables(
      loaded.doc.groups,
      resolveBasePath("", loaded.doc.base_path),
      resolved,
    );
    for (const item of resolved) {
      if (item.item.kind === "generated" || !item.item.path) continue;
      if (!isGradeDocument(item.resolvedPath)) continue;
      if (isTrashedPath(item.resolvedPath)) continue;
      // A `<repo>:<path>` deliverable resolves inside its declared repository; an undeclared or
      // unavailable repository is an error instead of silently dropping the target (PJR-WAXV).
      const path = resolveCatalogFilePath(repoContext, item.resolvedPath);
      if (!existsSync(path) || entries.has(path)) continue;
      resolveSafeMarkdownPath(path, root, projectOption);
      entries.set(path, {
        path,
        localId: item.item.local_id,
        dependsOn: item.item.depends_on,
        ...(item.item.evidence_refs ? { evidenceRefs: item.item.evidence_refs } : {}),
        entryHash: gradeContentHash(stableJson(item.item)),
        doneCriteria: (item.item.done_criteria ?? []).map((criterion, index) => ({
          id: criterionId(index),
          text: criterion.text,
          roles: [...criterion.roles],
          viewpoint: criterion.viewpoint,
        })),
      });
    }
  }
  return entries;
}

// 成果物ごとの done_criteria 定義を、submission が使うリポジトリ相対パスで引ける形にする。
// カタログに無い文書（--path で明示した非カタログ文書）は含めず、plan と apply は
// 定義が無い文書を「完了条件なし」として扱う。
export function resolveDeliverableDoneCriteria(
  paths: readonly string[],
  projectOption?: string,
): Map<string, GradeDoneCriterion[]> {
  const catalog = loadDeliverableCatalog(projectOption);
  const result = new Map<string, GradeDoneCriterion[]>();
  for (const path of paths) {
    const entry = catalog.get(resolveSafeMarkdownPath(path, specdojoRootDir(), projectOption));
    if (entry && entry.doneCriteria.length > 0) {
      result.set(repoRelativePath(entry.path), entry.doneCriteria);
    }
  }
  return result;
}

// 突き合わせ先の変更検出（PJR-Z47X）。観点が comparison_sources で宣言した突き合わせ先と、
// 成果物の depends_on 先の hash を grade result の source_hashes へ記録し、
// --changed-only と --dependency-changed が現在の hash と比較する。
const COMPARISON_SOURCE_RE =
  /^(catalog-entry|dependencies|schedule|members|roles|deliverable:[a-z0-9][a-z0-9-]*)$/;
// 突き合わせ先が存在しないことも状態として記録し、後から作られた場合に変更として検出する。
const ABSENT_SOURCE_HASH = gradeContentHash("specdojo:grade-comparison-source-absent");

export type GradeSourceContext = {
  rootDir: string;
  project: SpecDojoProjectConfig;
  projectOption?: string;
  catalog?: Map<string, DeliverableCatalogEntry>;
  localIdToPath?: Map<string, string>;
  hashes: Map<string, string>;
};

export function createGradeSourceContext(
  projectOption: string | undefined,
  rootDir: string,
): GradeSourceContext {
  return {
    rootDir,
    project: resolveProject(projectOption, rootDir).project,
    projectOption,
    hashes: new Map(),
  };
}

function sourceCatalog(context: GradeSourceContext): {
  catalog: Map<string, DeliverableCatalogEntry>;
  localIdToPath: Map<string, string>;
} {
  if (!context.catalog || !context.localIdToPath) {
    context.catalog = getProjectCatalogPath(context.project)
      ? loadDeliverableCatalog(context.projectOption, context.rootDir)
      : new Map<string, DeliverableCatalogEntry>();
    context.localIdToPath = new Map(
      [...context.catalog.entries()].map(([path, entry]) => [entry.localId, path]),
    );
  }
  return { catalog: context.catalog, localIdToPath: context.localIdToPath };
}

/** Catalog entry of a document (absolute path), loading the catalog once per context. */
export function sourceCatalogEntry(
  context: GradeSourceContext,
  documentPath: string,
): DeliverableCatalogEntry | undefined {
  return sourceCatalog(context).catalog.get(documentPath);
}

function hashSourceFile(path: string | undefined): string {
  if (!path || !existsSync(path)) return ABSENT_SOURCE_HASH;
  return gradeContentHash(readFileSync(path, "utf8"));
}

// ディレクトリはファイルの相対パスと内容の組で hash する。生成物は生成元の変更で検出する。
function hashSourceDirectory(path: string): string {
  const files = listFilesRecursive(path)
    .filter((file) => !relativePathFromRoot(file, path).split("/").includes("generated"))
    .sort();
  if (files.length === 0) return ABSENT_SOURCE_HASH;
  const hash = createHash("sha256");
  for (const file of files) {
    hash.update(`${relativePathFromRoot(file, path)}\0${hashSourceFile(file)}\n`);
  }
  return hash.digest("hex");
}

function sharedSourceHash(key: string, context: GradeSourceContext): string {
  const cached = context.hashes.get(key);
  if (cached !== undefined) return cached;
  let hash: string;
  if (key === "schedule") {
    hash = hashSourceDirectory(resolve(context.rootDir, getProjectSchedulePath(context.project)));
  } else if (key === "members" || key === "roles") {
    const path =
      key === "members"
        ? getProjectMembersPath(context.project)
        : getProjectRolesPath(context.project);
    hash = hashSourceFile(path ? resolve(context.rootDir, path) : undefined);
  } else {
    const localId = key.slice(key.indexOf(":") + 1);
    hash = hashSourceFile(sourceCatalog(context).localIdToPath.get(localId));
  }
  context.hashes.set(key, hash);
  return hash;
}

export function gradedComparisonSources(
  viewpoints: ReviewViewpointsDoc | undefined,
  target: GradeTarget,
  metadata: Record<string, unknown>,
): string[] {
  if (!viewpoints) return [];
  const sources = new Set<string>();
  for (const viewpoint of gradedViewpoints(viewpoints, target, metadata)) {
    for (const source of viewpoint.comparison_sources ?? []) {
      if (!COMPARISON_SOURCE_RE.test(source)) {
        throw new Error(`${viewpoint.id}: unknown comparison source ${source}`);
      }
      sources.add(source);
    }
  }
  return [...sources].sort();
}

// depends_on のうちカタログで Markdown 成果物に解決できるものだけを依存先として扱う。
export function dependencySourceKeys(documentPath: string, context: GradeSourceContext): string[] {
  const { catalog, localIdToPath } = sourceCatalog(context);
  return (catalog.get(documentPath)?.dependsOn ?? [])
    .filter((localId) => localIdToPath.has(localId))
    .map((localId) => `dependency:${localId}`)
    .sort();
}

export function comparisonSourceKeys(
  sources: readonly string[],
  documentPath: string,
  context: GradeSourceContext,
): string[] {
  return sources.flatMap((source) =>
    source === "dependencies" ? dependencySourceKeys(documentPath, context) : [source],
  );
}

export function currentSourceHashes(
  keys: readonly string[],
  documentPath: string,
  context: GradeSourceContext,
): Record<string, string> {
  const hashes: Record<string, string> = {};
  for (const key of [...new Set(keys)].sort()) {
    if (key === "catalog-entry") {
      hashes[key] =
        sourceCatalog(context).catalog.get(documentPath)?.entryHash ?? ABSENT_SOURCE_HASH;
    } else if (key.startsWith("dependency:")) {
      const localId = key.slice("dependency:".length);
      hashes[key] = hashSourceFile(sourceCatalog(context).localIdToPath.get(localId));
    } else {
      hashes[key] = sharedSourceHash(key, context);
    }
  }
  return hashes;
}

/** `source_hashes` key of the authoring standard that guides and similar documents are graded against. */
export const AUTHORING_STANDARD_SOURCE_KEY = "authoring-standard";

/**
 * Hash of the document type's authoring standard, or undefined when the document is not of a
 * type that has one, or is that standard itself (its own change is the content change).
 * A missing standard hashes as absent so that adding it later counts as a change.
 */
export function authoringStandardSourceHash(
  documentPath: string,
  metadata: Record<string, unknown>,
  context: GradeSourceContext,
): string | undefined {
  if (!AUTHORING_STANDARD_DOCUMENT_TYPES.has(documentType(metadata))) return undefined;
  const path = authoringStandardPath(metadata, context.rootDir, context.projectOption);
  if (path === documentPath) return undefined;
  return hashSourceFile(path);
}

/** `source_hashes` key of the rulebook the document declares. */
export const RULEBOOK_SOURCE_KEY = "rulebook";

/**
 * Rulebook the document declares, in this repository or in the declared SpecDojo repository.
 * The location next to the project's `base_path` comes first (`kataBasesOf`).
 * Undefined when it declares none, is that rulebook itself, or uses the one bundled with the
 * package, which changes only with the package version.
 */
export function declaredRulebookPath(
  documentPath: string,
  metadata: Record<string, unknown>,
  context: GradeSourceContext,
): string | undefined {
  const id = typeof metadata.rulebook === "string" ? metadata.rulebook.trim() : "";
  if (!id || NOT_DECLARED_IDS.has(id)) return undefined;
  let path: string | undefined;
  try {
    path = resolveGradeKataPath(
      id,
      "rulebook",
      "md",
      kataBasesOf(context.project),
      context.rootDir,
      context.projectOption,
    );
  } catch {
    // Not a valid kata id, so it names no rulebook file.
    return undefined;
  }
  return path === documentPath ? undefined : path;
}

export function rulebookSourceHash(rulebookPath: string): string {
  return hashSourceFile(rulebookPath);
}

// grade result へ記録する突き合わせ先の hash。宣言された突き合わせ先に加え、成果物では
// --dependency-changed が使う depends_on 先を、guide などでは --standard-changed が使う書き方の
// 標準を、rulebook を宣言した文書では --rulebook-changed が使う rulebook を、観点の宣言に関係なく
// 記録する。適用される観点とルーブリックは、review の前の鮮度の判定が使う（PJR-S7X7）。
export function gradeSourceHashes(
  documentPath: string,
  document: MarkdownDocument,
  viewpoints: ReviewViewpointsDoc | undefined,
  target: GradeTarget,
  context: GradeSourceContext,
): Record<string, string> {
  const metadata = isRecord(document.data.specdojo) ? document.data.specdojo : {};
  const keys = [
    ...comparisonSourceKeys(
      gradedComparisonSources(viewpoints, target, metadata),
      documentPath,
      context,
    ),
    ...(target === "deliverable" ? dependencySourceKeys(documentPath, context) : []),
  ];
  const hashes = currentSourceHashes(keys, documentPath, context);
  const standard =
    target === "deliverable"
      ? authoringStandardSourceHash(documentPath, metadata, context)
      : undefined;
  const rulebook = declaredRulebookPath(documentPath, metadata, context);
  const merged: Record<string, string> = {
    ...hashes,
    ...(standard !== undefined ? { [AUTHORING_STANDARD_SOURCE_KEY]: standard } : {}),
    ...(rulebook !== undefined ? { [RULEBOOK_SOURCE_KEY]: rulebookSourceHash(rulebook) } : {}),
    ...(viewpoints
      ? { [VIEWPOINTS_SOURCE_KEY]: viewpointsSourceHash(viewpoints, target, metadata) }
      : {}),
  };
  return Object.fromEntries(
    Object.keys(merged)
      .sort()
      .map((key) => [key, merged[key]!]),
  );
}

/** Current hashes of the comparison sources and dependencies that grade apply records for a document. */
export function resolveGradeSourceHashes(
  opts: {
    path: string;
    target: GradeTarget;
    project?: string;
    viewpoints?: ReviewViewpointsDoc;
  },
  rootDir = specdojoRootDir(),
): Record<string, string> {
  const absolute = resolveSafeMarkdownPath(opts.path, rootDir, opts.project);
  const document = parseGradeDocument(
    readFileSync(absolute, "utf8"),
    relativePathFromRoot(absolute, rootDir),
  );
  const viewpoints = opts.viewpoints ?? loadViewpointsIfConfigured(opts.project, rootDir);
  return gradeSourceHashes(
    absolute,
    document,
    viewpoints,
    opts.target,
    createGradeSourceContext(opts.project, rootDir),
  );
}

// 記録の無い突き合わせ先（source tracking 導入前の結果を含む）は、鮮度を保証できないため変更として扱う。
export function sourceHashesChanged(
  stored: Readonly<Record<string, string>> | undefined,
  current: Readonly<Record<string, string>>,
  documentPath?: string,
  context?: GradeSourceContext,
): boolean {
  return Object.entries(current).some(
    ([key, hash]) =>
      stored?.[key] !== hash &&
      !(
        context &&
        documentPath &&
        gradeSourceStatusMatches(key, stored?.[key], documentPath, context)
      ),
  );
}

/** Compare a file source's status with an existing raw hash; non-file sources stay exact. */
export function gradeSourceStatusMatches(
  key: string,
  storedHash: string | undefined,
  documentPath: string,
  context: GradeSourceContext,
): boolean {
  if (storedHash === undefined) return false;
  let path: string | undefined;
  if (key.startsWith("dependency:") || key.startsWith("deliverable:")) {
    path = sourceCatalog(context).localIdToPath.get(key.slice(key.indexOf(":") + 1));
  } else if (key === "members" || key === "roles") {
    const relative =
      key === "members"
        ? getProjectMembersPath(context.project)
        : getProjectRolesPath(context.project);
    path = relative ? resolve(context.rootDir, relative) : undefined;
  } else if (key === RULEBOOK_SOURCE_KEY || key === AUTHORING_STANDARD_SOURCE_KEY) {
    const document = parseGradeDocument(readFileSync(documentPath, "utf8"), documentPath);
    const metadata = isRecord(document.data.specdojo) ? document.data.specdojo : {};
    path =
      key === RULEBOOK_SOURCE_KEY
        ? declaredRulebookPath(documentPath, metadata, context)
        : authoringStandardPath(metadata, context.rootDir, context.projectOption);
  }
  return (
    path !== undefined &&
    existsSync(path) &&
    gradeContentMatches(readFileSync(path, "utf8"), storedHash)
  );
}

/** Kata document kinds accepted by `--kind` (`all` selects every kind). */
export type KataDocumentKind = AuthoringKind | "all";

const KATA_DOCUMENT_KINDS: readonly AuthoringKind[] = ["rulebook", "recipe", "sample", "template"];
const NOT_DECLARED_IDS = new Set(["not-needed", "none", "undecided"]);

function resolveRulebookDeclaredDocuments(
  normalized: string,
  kind: "recipe" | "template",
  rootDir: string,
  bases: readonly string[],
): string[] {
  const rulebook = resolveRulebookAndSample(normalized, rootDir, bases)[0];
  let declared: unknown;
  if (rulebook?.includes("-rulebook")) {
    try {
      declared = readSpecdojoNamespace(readFileSync(resolve(rootDir, rulebook), "utf8"))[kind];
    } catch (error) {
      throw new Error(
        `Failed to read rulebook ${rulebook} while resolving kata ${normalized}: ${
          error instanceof Error ? error.message : String(error)
        }`,
        { cause: error },
      );
    }
  }
  const ids = (Array.isArray(declared) ? declared : [declared]).filter(
    (item): item is string => typeof item === "string" && item.trim() !== "",
  );
  const candidates = ids.length > 0 ? ids : [`${normalized}-${kind}`];
  const found: string[] = [];
  for (const id of candidates) {
    if (NOT_DECLARED_IDS.has(id)) continue;
    for (const ext of ["md", "yaml", "yml", "json"] as const) {
      const authored = resolveGradeKataPath(id, kind, ext, bases, rootDir);
      if (authored) {
        const relative = relativePathFromRoot(authored, rootDir);
        if (!found.includes(relative)) found.push(relative);
        break;
      }
    }
    if (ids.length > 0 && found.length === 0) {
      throw new Error(
        `${kind} file not found for '${id}' declared in ${kind} of ${rulebook} (kata ${normalized})`,
      );
    }
  }
  return found;
}

/**
 * Resolve the documents of one kata name or prefix.
 * Without `kind` the rulebook and sample are selected; with `kind` only that kind
 * (`all` selects rulebook, recipe, sample and template). A missing kind yields no documents.
 */
export function resolveKataDocuments(
  kataName: string,
  rootDir: string = specdojoRootDir(),
  kind?: KataDocumentKind,
  bases: readonly string[] = DEFAULT_GRADE_KATA_BASES,
): string[] {
  const normalized = kataName.trim().replace(/-rulebook(\.md)?$/, "");
  if (!normalized) return [];
  if (kind === undefined) return resolveRulebookAndSample(normalized, rootDir, bases);

  const kinds = kind === "all" ? KATA_DOCUMENT_KINDS : [kind];
  const documents: string[] = [];
  const baseline = resolveRulebookAndSample(normalized, rootDir, bases);
  for (const each of kinds) {
    const found =
      each === "recipe" || each === "template"
        ? resolveRulebookDeclaredDocuments(normalized, each, rootDir, bases)
        : baseline.filter((path) => path.split("/").includes(`${each}s`));
    for (const path of found) if (!documents.includes(path)) documents.push(path);
  }
  return documents;
}

function resolveRulebookAndSample(
  normalized: string,
  rootDir: string,
  bases: readonly string[],
): string[] {
  if (!normalized) return [];
  const findInBases = (relativePath: string): string | undefined =>
    bases.map((base) => join(rootDir, base, relativePath)).find((path) => existsSync(path));

  const found: string[] = [];

  // 1. rulebook
  const rulebook =
    findInBases(`rulebooks/${normalized}-rulebook.md`) ??
    resolveGradeKataPath(`${normalized}-rulebook`, "rulebook", "md", bases, rootDir);
  if (rulebook) found.push(relativePathFromRoot(rulebook, rootDir));

  // 2. sample
  let foundSample = false;
  if (found.length > 0) {
    const rulebookPath = resolve(rootDir, found[0]!);
    let declared: unknown;
    try {
      declared = readSpecdojoNamespace(readFileSync(rulebookPath, "utf8")).sample;
    } catch (error) {
      throw new Error(
        `Failed to read rulebook ${found[0]} while resolving kata ${normalized}: ${
          error instanceof Error ? error.message : String(error)
        }`,
        { cause: error },
      );
    }
    const sampleIds = (Array.isArray(declared) ? declared : [declared]).filter(
      (item): item is string => typeof item === "string" && item.trim() !== "",
    );
    if (sampleIds.length > 0) {
      foundSample = true;
      const extensions: ("md" | "yaml" | "yml" | "json")[] = ["md", "yaml", "yml", "json"];
      for (const sampleId of sampleIds) {
        if (sampleId === "not-needed" || sampleId === "none" || sampleId === "undecided") continue;
        let resolved: string | undefined;
        for (const ext of extensions) {
          const authored = resolveGradeKataPath(sampleId, "sample", ext, bases, rootDir);
          if (authored) {
            resolved = relativePathFromRoot(authored, rootDir);
            break;
          }
        }
        if (!resolved) {
          throw new Error(
            `Sample file not found for '${sampleId}' declared in sample of ${found[0]} (kata ${normalized})`,
          );
        }
        if (!found.includes(resolved)) found.push(resolved);
      }
    }
  }

  if (!foundSample) {
    const sampleExtensions = ["md", "yaml", "yml", "json"];
    for (const ext of sampleExtensions) {
      const sampleCandidate = findInBases(`samples/${normalized}-sample.${ext}`);
      if (sampleCandidate) {
        found.push(relativePathFromRoot(sampleCandidate, rootDir));
        break;
      }
    }
  }

  // Fallback for sample-only kata without rulebook
  if (found.length === 0) {
    const sampleExtensions = ["md", "yaml", "yml", "json"];
    for (const ext of sampleExtensions) {
      const sampleCandidate = findInBases(`samples/${normalized}-sample.${ext}`);
      if (sampleCandidate) {
        found.push(relativePathFromRoot(sampleCandidate, rootDir));
        break;
      }
    }
  }

  return found;
}

/**
 * Validate and resolve target documents for multiple kata names.
 * Unknown kata names cause an error before execution.
 */
export function resolveKataBatchTargets(
  kataNames: string[],
  rootDir: string = specdojoRootDir(),
  kind?: KataDocumentKind,
  projectOption?: string,
): { documentsByKata: Map<string, string[]>; allDocuments: string[]; notes: string[] } {
  const bases = gradeKataBases(rootDir, projectOption);
  const notes: string[] = [];
  const documentsByKata = new Map<string, string[]>();
  const unknown: string[] = [];

  for (const rawName of kataNames) {
    const name = rawName.trim();
    if (!name) continue;
    if (documentsByKata.has(name)) continue;
    const docs = resolveKataDocuments(name, rootDir, kind, bases);
    if (docs.length === 0 && resolveKataDocuments(name, rootDir, undefined, bases).length > 0) {
      notes.push(`kata ${name}: no ${kind} document to grade (not-needed or not defined)`);
    } else if (docs.length === 0) {
      unknown.push(name);
    } else {
      documentsByKata.set(name, docs);
    }
  }

  if (unknown.length > 0) {
    throw new Error(`Unknown kata: ${unknown.join(", ")}`);
  }

  const allDocuments: string[] = [];
  for (const docs of documentsByKata.values()) {
    for (const doc of docs) {
      if (!allDocuments.includes(doc)) {
        allDocuments.push(doc);
      }
    }
  }

  return { documentsByKata, allDocuments, notes };
}
