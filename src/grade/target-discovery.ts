import { isGradeDocument, isYamlDocument } from "../shared/document-metadata.js";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { buildScheduleIndex } from "../shared/schedule-index.js";
import { isSchYamlFilename } from "../shared/schedule-paths.js";
import { listFilesRecursive, readYaml } from "../shared/fs.js";
import { gradeContentMatches, gradeFindingCount, readGradeResultForDocument } from "./result.js";
import {
  KATA_DIRS,
  isRecord,
  legacyInlineContentHash,
  parseGradeDocument,
  type GradePipelineState,
  type GradeSelectionOptions,
  type GradeTarget,
  type GradeTargetFilters,
  type MarkdownDocument,
} from "./core.js";
import { gradeKataBases } from "./kata-paths.js";
import {
  currentGradePipelineState,
  isIncompleteGradePipelineState,
  listExhaustedGradePipelineStates,
  loadGradePipelineStates,
} from "./pipeline-state.js";
import {
  AUTHORING_STANDARD_SOURCE_KEY,
  RULEBOOK_SOURCE_KEY,
  authoringStandardSourceHash,
  comparisonSourceKeys,
  createGradeSourceContext,
  declaredRulebookPath,
  documentType,
  currentSourceHashes,
  dependencySourceKeys,
  gradedComparisonSources,
  gradeSourceStatusMatches,
  gradeWorkingKataRoot,
  isGeneratedGradeTarget,
  isTrashedGradeTarget,
  loadDeliverableCatalog,
  loadViewpointsIfConfigured,
  relativePathFromRoot,
  repoRelativePath,
  resolveKataBatchTargets,
  resolveProject,
  resolveSafeMarkdownPath,
  rulebookSourceHash,
  sourceHashesChanged,
  type KataDocumentKind,
} from "./targets.js";
import type { ReviewViewpointsDoc } from "../review/types.js";
import {
  getOutputLocale,
  getProjectSchedulePath,
  loadConfig,
  specdojoRootDir,
} from "../shared/specdojo-config.js";
import { errorSummary } from "../shared/text.js";
import { gradeTranslator } from "./messages/index.js";

// Enumerated targets (the catalog, or the kata directories) that come out empty mean a broken
// configuration, for example a catalog whose paths no longer resolve. Report it instead of a
// successful run over nothing (PJR-WAXV). Selection filters may still narrow the result to zero.
function noTargetsError(target: GradeTarget, kataBases: readonly string[]): Error {
  return new Error(
    target === "kata"
      ? `No kata documents to grade were found under ${kataBases.join(" or ")} (or the declared SpecDojo repository); eject kata or pass --path`
      : "No deliverables to grade were found in the catalog; check catalog_path, the deliverable paths and the declared repos",
  );
}

type DiscoverGradeTargetsOptions = {
  target: GradeTarget;
  project?: string;
  paths?: string[];
  /** Kata names or prefixes; with kind, selects only that kind of document. */
  kata?: string[];
  kind?: string;
  /** Set for a second selection in one command, so the deprecated kata are reported once. */
  quietDeprecated?: boolean;
} & GradeTargetFilters &
  Pick<GradeSelectionOptions, "any" | "exhausted">;

/** Conditions that `--any` combines. The others (kind, document type, path) set the range. */
const UNION_CONDITIONS = [
  "changedOnly",
  "dependencyChanged",
  "rulebookChanged",
  "unreviewed",
  "ungraded",
  "incomplete",
  "rubricOutdated",
  "standardChanged",
] as const satisfies readonly (keyof GradeTargetFilters)[];

export function discoverGradeTargets(
  opts: DiscoverGradeTargetsOptions,
  rootDir = specdojoRootDir(),
): string[] {
  const t = gradeTranslator(getOutputLocale(loadConfig(rootDir).config));
  const skipped = new Set<string>();
  const targets = selectGradeTargets(opts, rootDir, t, skipped);
  if (skipped.size > 0) console.warn(t("discovery.skippedCount", { count: skipped.size }));
  return targets;
}

/**
 * The selection shared by `grade list` and `grade run`, limited to `limit` documents. `exhausted`
 * holds the selected documents at the consecutive failure limit: they count toward the limit, but
 * `grade run` only reports them.
 */
export function selectGradeDocuments(
  opts: DiscoverGradeTargetsOptions & GradeSelectionOptions,
  rootDir = specdojoRootDir(),
): { selected: string[]; exhausted: string[] } {
  const targets = discoverGradeTargets(opts, rootDir);
  const selected = opts.limit ? targets.slice(0, opts.limit) : targets;
  if (!opts.exhausted) return { selected, exhausted: [] };
  const atLimit = new Set(exhaustedDocuments(opts, rootDir));
  return { selected, exhausted: selected.filter((path) => atLimit.has(path)) };
}

function exhaustedDocuments(opts: DiscoverGradeTargetsOptions, rootDir: string): string[] {
  const kind = opts.kind ?? "all";
  return listExhaustedGradePipelineStates(opts, rootDir)
    .map((state) => resolveSafeMarkdownPath(state.document, rootDir, opts.project))
    .filter((path) => isOfKind(path, kind, rootDir));
}

function isOfKind(path: string, kind: string, rootDir: string): boolean {
  return kind === "all" || relativePathFromRoot(path, rootDir).split("/").includes(`${kind}s`);
}

/** Documents left out because they cannot be read are warned about and added to `skipped`. */
function selectGradeTargets(
  opts: DiscoverGradeTargetsOptions,
  rootDir: string,
  t: ReturnType<typeof gradeTranslator>,
  skipped: Set<string>,
): string[] {
  validateGradeTargetFilters(opts, opts.any);
  if (opts.exhausted && !opts.any) throw new Error("--exhausted requires --any");
  if (opts.exhausted && opts.kata?.length)
    throw new Error("--exhausted cannot be combined with --kata");
  const kind = opts.kind ?? "all";
  if (!["all", "rulebook", "recipe", "sample", "template"].includes(kind))
    throw new Error("Invalid --kind");
  if (opts.target !== "kata" && opts.kind !== undefined)
    throw new Error("--kind is only valid for kata");
  const hasKata = (opts.kata?.length ?? 0) > 0;
  if (opts.target !== "kata" && hasKata) throw new Error("--kata is only valid for kata");
  if (opts.paths?.length && hasKata) throw new Error("Use either --path or --kata");
  if (opts.target !== "deliverable" && opts.docTypes !== undefined && opts.docTypes.length > 0)
    throw new Error("--doc-type is only valid for deliverable");
  if (opts.target !== "deliverable" && opts.standardChanged)
    throw new Error("--standard-changed is only valid for deliverable");
  const docTypes = new Set((opts.docTypes ?? []).map((type) => type.trim()).filter(Boolean));
  // カタログから自動で選ぶときは、SpecDojo のメタ情報を持たない文書（例: カタログに載せた
  // `.github/instructions/*.md`）を警告して飛ばし、残りを選ぶ。--path で明示した文書は止める。
  const enumeratedDeliverables = opts.target === "deliverable" && !opts.paths?.length && !hasKata;
  const kataBases = opts.target === "kata" ? gradeKataBases(rootDir, opts.project) : [];
  let candidates: string[];
  if (opts.paths && opts.paths.length > 0) {
    candidates = opts.paths.map((path) => resolveSafeMarkdownPath(path, rootDir, opts.project));
    const generated = candidates.find((path) => isGeneratedGradeTarget(path, rootDir));
    if (generated) {
      throw new Error(
        `${relativePathFromRoot(generated, rootDir)}: generated documents cannot be graded`,
      );
    }
    const trashed = candidates.find((path) => isTrashedGradeTarget(path, rootDir));
    if (trashed) {
      throw new Error(
        `${relativePathFromRoot(trashed, rootDir)}: trashed documents cannot be graded`,
      );
    }
  } else if (opts.kata && hasKata) {
    candidates = resolveKataBatchTargets(
      opts.kata,
      rootDir,
      opts.kind === undefined ? undefined : (kind as KataDocumentKind),
      opts.project,
    ).allDocuments.map((path) => resolve(rootDir, path));
  } else if (opts.target === "kata") {
    // 対象の列挙は利用リポジトリと、`repos` で宣言した本体のリポジトリの作業中の型に限る。
    // npm 同梱の kata（node_modules）は評価対象にしない。型の中の同じ相対パスは同じ id の文書なので、
    // 利用リポジトリ、base_path の隣の置き場の順に優先して 1 つだけ選ぶ。
    const workingRoot = gradeWorkingKataRoot(rootDir, opts.project);
    const byKataPath = new Map<string, string>();
    for (const repositoryRoot of [rootDir, ...(workingRoot ? [workingRoot] : [])]) {
      for (const kataBase of kataBases) {
        const directory = join(repositoryRoot, kataBase);
        for (const path of KATA_DIRS.flatMap((dir) => listFilesRecursive(join(directory, dir)))) {
          const kataPath = relativePathFromRoot(path, directory);
          if (isGradeDocument(path) && !byKataPath.has(kataPath)) byKataPath.set(kataPath, path);
        }
      }
    }
    candidates = [...byKataPath.values()];
  } else {
    candidates = [...loadDeliverableCatalog(opts.project, rootDir).keys()];
  }
  const unique = [...new Set(candidates)]
    .filter((path) => isOfKind(path, kind, rootDir))
    .filter((path) => !isGeneratedGradeTarget(path, rootDir))
    .filter((path) => !isTrashedGradeTarget(path, rootDir))
    .filter((path) => {
      if (!isYamlDocument(path) && !enumeratedDeliverables) return true;
      const rel = relativePathFromRoot(path, rootDir);
      try {
        parseGradeDocument(readFileSync(path, "utf8"), rel);
        return true;
      } catch (error) {
        const reason = errorSummary(error);
        // A YAML error does not name the document.
        console.warn(`grade: skipped ${reason.startsWith(rel) ? reason : `${rel}: ${reason}`}`);
        skipped.add(path);
        return false;
      }
    })
    .sort();
  if (unique.length === 0 && !opts.paths?.length && !hasKata)
    throw noTargetsError(opts.target, kataBases);
  // 非推奨の型は手本に使わず直さないため、名指しされない限り選ばない。
  const active =
    opts.target === "kata" && !opts.paths?.length && !hasKata
      ? unique.filter((path) => !isDeprecatedDocument(path, rootDir))
      : unique;
  const deprecatedCount = unique.length - active.length;
  if (deprecatedCount > 0 && !opts.quietDeprecated)
    console.warn(t("discovery.deprecatedCount", { count: deprecatedCount }));
  const typed =
    docTypes.size === 0
      ? active
      : active.filter((path) => {
          const metadata = gradeDocumentMetadata(path, rootDir);
          return docTypes.has(documentType(metadata)) && !isDeprecated(metadata);
        });
  return opts.any
    ? selectByAnyCondition(typed, opts, rootDir, t, skipped)
    : selectByAllConditions(typed, opts, rootDir, t, skipped);
}

/**
 * Union of the conditions, or every candidate without one. The order follows the bytes of the
 * printed path, so that a limit takes the same documents whatever the directory names above the
 * repositories are.
 */
function selectByAnyCondition(
  candidates: string[],
  opts: DiscoverGradeTargetsOptions,
  rootDir: string,
  t: ReturnType<typeof gradeTranslator>,
  skipped: Set<string>,
): string[] {
  const conditions = UNION_CONDITIONS.filter((condition) => opts[condition]);
  const selected = new Set(conditions.length === 0 && !opts.exhausted ? candidates : []);
  const withoutConditions = {
    ...opts,
    ...Object.fromEntries(UNION_CONDITIONS.map((condition) => [condition, false])),
  };
  for (const condition of conditions) {
    // A document already selected or skipped needs no further check, nor a second warning.
    const remaining = candidates.filter((path) => !selected.has(path) && !skipped.has(path));
    const matched = selectByAllConditions(
      remaining,
      { ...withoutConditions, [condition]: true },
      rootDir,
      t,
      skipped,
    );
    for (const path of matched) selected.add(path);
  }
  if (opts.exhausted) {
    // Outside an explicit range, a document that is no longer enumerated is still reported.
    const range = opts.paths?.length || opts.docTypes?.length ? new Set(candidates) : undefined;
    for (const path of exhaustedDocuments(opts, rootDir)) {
      if (!range || range.has(path)) selected.add(path);
    }
  }
  return [...selected]
    .map((path) => ({ path, key: Buffer.from(repoRelativePath(path, rootDir)) }))
    .sort((left, right) => Buffer.compare(left.key, right.key))
    .map(({ path }) => path);
}

function selectByAllConditions(
  candidates: string[],
  opts: DiscoverGradeTargetsOptions,
  rootDir: string,
  t: ReturnType<typeof gradeTranslator>,
  skipped: Set<string>,
): string[] {
  if (
    !opts.standardChanged &&
    !opts.changedOnly &&
    !opts.dependencyChanged &&
    !opts.rulebookChanged &&
    !opts.unreviewed &&
    opts.verdict === undefined &&
    opts.minScore === undefined &&
    opts.maxFindings === undefined &&
    !opts.ungraded &&
    !opts.incomplete &&
    !opts.rubricOutdated
  ) {
    return candidates;
  }
  const pipelineStates = opts.incomplete
    ? loadGradePipelineStates(opts.project, rootDir)
    : new Map<string, GradePipelineState>();

  const sourceContext = createGradeSourceContext(opts.project, rootDir);
  const viewpoints =
    opts.changedOnly || opts.rubricOutdated
      ? loadViewpointsIfConfigured(opts.project, rootDir)
      : undefined;
  const currentRubricId = opts.rubricOutdated ? currentGradeRubricId(viewpoints) : undefined;

  const scheduledDocuments = opts.unreviewed
    ? scheduledLocalIds(opts.project, rootDir, t)
    : new Set<string>();

  const gradeDates = new Map<string, number>();
  function getMemoizedGradeDate(p: string) {
    if (!gradeDates.has(p)) {
      const documentPath = relativePathFromRoot(p, rootDir);
      let gradedAt = 0;
      try {
        const res = readGradeResultForDocument({ documentPath, project: opts.project, rootDir });
        if (res) gradedAt = new Date(res.graded_at).getTime();
      } catch (error) {
        console.warn(
          t("discovery.unreadableRulebookResult", {
            path: documentPath,
            reason: errorSummary(error),
          }),
        );
      }
      gradeDates.set(p, gradedAt);
    }
    return gradeDates.get(p)!;
  }

  return candidates.filter((path) => {
    const rel = relativePathFromRoot(path, rootDir);
    const content = readFileSync(path, "utf8");
    const document = parseGradeDocument(content, rel);
    // 状態は記録の path をキーに持つ。
    const recordPath = repoRelativePath(path, rootDir);
    const pipelineState = currentGradePipelineState(
      document,
      recordPath,
      pipelineStates.get(recordPath),
      opts.target,
    );
    let result: ReturnType<typeof readGradeResultForDocument>;
    try {
      result = readGradeResultForDocument({ documentPath: rel, project: opts.project, rootDir });
    } catch (error) {
      // One broken result must not stop the other documents, unless the document was named.
      if (opts.paths?.length || opts.kata?.length) throw error;
      console.warn(
        t("discovery.unreadableResult", { path: recordPath, reason: errorSummary(error) }),
      );
      skipped.add(path);
      return false;
    }

    if (opts.verdict !== undefined && (result === undefined || result.verdict !== opts.verdict)) {
      return false;
    }
    if (opts.minScore !== undefined && (result === undefined || result.score < opts.minScore)) {
      return false;
    }
    if (
      opts.maxFindings !== undefined &&
      (result === undefined || gradeFindingCount(result) > opts.maxFindings)
    ) {
      return false;
    }

    if (opts.unreviewed) {
      const id = (document.data.specdojo as Record<string, unknown>)?.id as string;
      if (!id || scheduledDocuments.has(id.split(":").pop()!)) return false;
      if (result !== undefined && gradeContentMatches(content, result.content_hash)) return false;
    }

    if (opts.incomplete && pipelineState) {
      if (!isIncompleteGradePipelineState(pipelineState)) return false;
    } else if (opts.incomplete) {
      return false;
    }

    if (opts.ungraded && result !== undefined) return false;

    if (currentRubricId !== undefined && !isGradeRubricOutdated(result, currentRubricId)) {
      return false;
    }

    if (result === undefined) {
      if (opts.dependencyChanged || opts.rulebookChanged || opts.standardChanged) return false;
      return true;
    }

    // 書き方の標準の内容が、評価の時点の記録（source_hashes の authoring-standard）と違う文書を選ぶ。
    // 記録の無い結果（記録を始める前の評価）は鮮度を保証できないため変更として扱う。
    if (opts.standardChanged) {
      if (isDeprecated(document.data.specdojo)) return false;
      const metadata = isRecord(document.data.specdojo) ? document.data.specdojo : {};
      const current = authoringStandardSourceHash(path, metadata, sourceContext);
      if (current === undefined) return false;
      if (
        result.source_hashes?.[AUTHORING_STANDARD_SOURCE_KEY] === current ||
        gradeSourceStatusMatches(
          AUTHORING_STANDARD_SOURCE_KEY,
          result.source_hashes?.[AUTHORING_STANDARD_SOURCE_KEY],
          path,
          sourceContext,
        )
      )
        return false;
    }

    const docDate = new Date(result.graded_at).getTime();

    // rulebook の内容が評価の時点の記録と違う文書を選ぶ。記録のない結果を変更として扱うと全件が一度に
    // 選ばれるため、記録を始める前と同じく rulebook の評価の日時で比べる。
    if (opts.rulebookChanged) {
      const metadata = isRecord(document.data.specdojo) ? document.data.specdojo : {};
      const rulebookPath = declaredRulebookPath(path, metadata, sourceContext);
      if (rulebookPath === undefined) return false;
      const recorded = result.source_hashes?.[RULEBOOK_SOURCE_KEY];
      const isChanged =
        recorded !== undefined
          ? recorded !== rulebookSourceHash(rulebookPath) &&
            !gradeSourceStatusMatches(RULEBOOK_SOURCE_KEY, recorded, path, sourceContext)
          : getMemoizedGradeDate(rulebookPath) > docDate;
      if (!isChanged) return false;
    }

    // 依存先の評価日時ではなく内容の hash で判定する。再評価しただけの依存先は変更扱いにしない。
    if (opts.dependencyChanged) {
      if (opts.target !== "deliverable") return false;
      const keys = dependencySourceKeys(path, sourceContext);
      if (keys.length === 0) return false;
      const current = currentSourceHashes(keys, path, sourceContext);
      if (!sourceHashesChanged(result.source_hashes, current, path, sourceContext)) return false;
    }

    if (opts.changedOnly && gradeContentMatches(content, result.content_hash)) {
      const metadata = isRecord(document.data.specdojo) ? document.data.specdojo : {};
      const keys = comparisonSourceKeys(
        gradedComparisonSources(viewpoints, opts.target, metadata),
        path,
        sourceContext,
      );
      if (keys.length === 0) return false;
      const current = currentSourceHashes(keys, path, sourceContext);
      if (!sourceHashesChanged(result.source_hashes, current, path, sourceContext)) return false;
    }

    return true;
  });
}

/**
 * Local ids that schedule tasks handle. A project without a schedule has none; a schedule that
 * cannot be read stops the selection, since its documents would otherwise count as unassigned.
 */
function scheduledLocalIds(
  projectOption: string | undefined,
  rootDir: string,
  t: ReturnType<typeof gradeTranslator>,
): Set<string> {
  const { project } = resolveProject(projectOption, rootDir);
  const schedulePath = resolve(rootDir, getProjectSchedulePath(project));
  if (!existsSync(schedulePath)) return new Set();
  const unreadable = (path: string, error: unknown): Error =>
    new Error(
      t("discovery.unreadableSchedule", {
        path: relativePathFromRoot(path, rootDir),
        reason: errorSummary(error),
      }),
      { cause: error },
    );
  // buildScheduleIndex leaves out a file with a YAML error without a word.
  for (const path of listFilesRecursive(schedulePath)) {
    if (dirname(path) !== schedulePath || !isSchYamlFilename(path)) continue;
    try {
      readYaml(path);
    } catch (error) {
      throw unreadable(path, error);
    }
  }
  try {
    return new Set(
      [...buildScheduleIndex(schedulePath).nodes.values()].flatMap((node) => [
        ...(node.local_id ? [node.local_id] : []),
        ...(node.target_local_ids ?? []),
      ]),
    );
  } catch (error) {
    throw unreadable(schedulePath, error);
  }
}

function gradeDocumentMetadata(path: string, rootDir: string): Record<string, unknown> {
  const document = parseGradeDocument(
    readFileSync(path, "utf8"),
    relativePathFromRoot(path, rootDir),
  );
  return isRecord(document.data.specdojo) ? document.data.specdojo : {};
}

function isDeprecated(metadata: unknown): boolean {
  return isRecord(metadata) && metadata.status === "deprecated";
}

/** A document whose metadata cannot be read stays selected, so the later steps report it. */
export function isDeprecatedDocument(path: string, rootDir: string): boolean {
  try {
    return isDeprecated(gradeDocumentMetadata(path, rootDir));
  } catch {
    return false;
  }
}

function currentGradeRubricId(viewpoints: ReviewViewpointsDoc | undefined): string {
  const id = viewpoints?.grade_rubric?.id;
  if (typeof id !== "string" || id.length === 0) {
    throw new Error("--rubric-outdated requires grade_rubric.id in the resolved review viewpoints");
  }
  return id;
}

// 保存済みの結果が現在の rubric 以外で付けられたかを判定する。rubric の記録がない結果は
// どの版で付けたか確かめられないため旧版として扱う。結果がない文書は --ungraded の対象である。
export function isGradeRubricOutdated(
  result: { rubric?: unknown } | undefined,
  currentRubricId: string,
): boolean {
  if (result === undefined) return false;
  if (typeof result.rubric !== "string" || result.rubric.length === 0) return true;
  return result.rubric !== currentRubricId;
}

function validateGradeTargetFilters(filters: GradeTargetFilters, any = false): void {
  if (
    filters.verdict !== undefined &&
    filters.verdict !== "pass" &&
    filters.verdict !== "needs-work" &&
    filters.verdict !== "fail"
  ) {
    throw new Error("--verdict must be pass, needs-work, or fail");
  }
  if (
    filters.minScore !== undefined &&
    (!Number.isSafeInteger(filters.minScore) || filters.minScore < 0 || filters.minScore > 100)
  ) {
    throw new Error("--min-score must be an integer between 0 and 100");
  }
  if (
    filters.maxFindings !== undefined &&
    (!Number.isSafeInteger(filters.maxFindings) || filters.maxFindings < 0)
  ) {
    throw new Error("--max-findings must be a non-negative integer");
  }
  if (
    any &&
    (filters.verdict !== undefined ||
      filters.minScore !== undefined ||
      filters.maxFindings !== undefined)
  ) {
    throw new Error("--any cannot be combined with --verdict, --min-score, or --max-findings");
  }
  if (
    filters.ungraded &&
    (filters.verdict !== undefined ||
      filters.minScore !== undefined ||
      filters.maxFindings !== undefined)
  ) {
    throw new Error("--ungraded cannot be combined with --verdict, --min-score, or --max-findings");
  }
  if (!any && filters.ungraded && filters.rubricOutdated) {
    throw new Error("--ungraded cannot be combined with --rubric-outdated");
  }
}

function storedGradeScore(grade: Record<string, unknown>, path: string): number {
  const score = grade.score;
  if (!Number.isSafeInteger(score) || (score as number) < 0 || (score as number) > 100) {
    throw new Error(`${path}: specdojo.grade.score must be an integer between 0 and 100`);
  }
  return score as number;
}

function storedFindingCount(grade: Record<string, unknown>, path: string): number {
  const findings = grade.findings;
  if (!isRecord(findings)) throw new Error(`${path}: specdojo.grade.findings is missing`);
  return (["blocker", "major", "minor", "note"] as const).reduce((total, severity) => {
    const count = findings[severity];
    if (!Number.isSafeInteger(count) || (count as number) < 0) {
      throw new Error(
        `${path}: specdojo.grade.findings.${severity} must be a non-negative integer`,
      );
    }
    return total + (count as number);
  }, 0);
}

function matchesParsedGradeTargetFilters(
  document: MarkdownDocument,
  path: string,
  filters: GradeTargetFilters,
  incomplete = false,
): boolean {
  if (
    filters.dependencyChanged ||
    filters.rulebookChanged ||
    filters.unreviewed ||
    filters.rubricOutdated ||
    filters.standardChanged
  ) {
    throw new Error(
      "dependencyChanged, rulebookChanged, unreviewed, rubricOutdated, standardChanged cannot be evaluated individually without context",
    );
  }
  const specdojo = document.data.specdojo as Record<string, unknown>;
  const docTypes = (filters.docTypes ?? []).map((type) => type.trim()).filter(Boolean);
  if (
    docTypes.length > 0 &&
    (!docTypes.includes(documentType(specdojo)) || isDeprecated(specdojo))
  ) {
    return false;
  }
  const grade = isRecord(specdojo.grade) ? specdojo.grade : undefined;
  if (filters.incomplete && !incomplete) return false;
  if (filters.ungraded && grade !== undefined) return false;
  if (filters.verdict !== undefined && grade?.verdict !== filters.verdict) return false;
  if (
    filters.minScore !== undefined &&
    (grade === undefined || storedGradeScore(grade, path) < filters.minScore)
  ) {
    return false;
  }
  if (
    filters.maxFindings !== undefined &&
    (grade === undefined || storedFindingCount(grade, path) > filters.maxFindings)
  ) {
    return false;
  }
  return !filters.changedOnly || grade?.content_hash !== legacyInlineContentHash(document);
}

export function matchesGradeTargetFilters(
  content: string,
  path: string,
  filters: GradeTargetFilters,
  pipelineState?: GradePipelineState,
): boolean {
  validateGradeTargetFilters(filters);
  const document = parseGradeDocument(content, path);
  const currentState = currentGradePipelineState(document, path, pipelineState);
  return matchesParsedGradeTargetFilters(
    document,
    path,
    filters,
    isIncompleteGradePipelineState(currentState),
  );
}

// grade の対象は grade_targets と文書の種類（document_kinds）だけで決まる。
