import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { specdojoRootDir } from "../shared/specdojo-config.js";
import { basename, extname, join } from "node:path";
import { dump } from "../shared/yaml.js";
import { isYamlDocument } from "../shared/document-metadata.js";
import { stripMarkdownCode } from "../shared/markdown-code.js";
import {
  GRADE_PLAN_EMBEDDED_DOCUMENT_CHARACTER_LIMIT,
  agentViewpoints,
  gradedViewpoints,
  levelCapForFindings,
  parseGradeDocument,
  type GradeDoneCriterion,
  type GradeFindingInput,
  type GradeTarget,
  type GradeViewpointInput,
  type MarkdownDocument,
} from "./core.js";
import {
  gradeContentMatches,
  gradeResultPathForDocument,
  readGradeResult,
  type StoredGradeFinding,
} from "./result.js";
import { locateFinding } from "../shared/finding-location.js";
import {
  assertRubric,
  loadKataReferences,
  parseGradeReferenceExample,
  repoRelativePath,
  resolveGradeReferencePathsFromCatalog,
  resolveSafeMarkdownPath,
  resolveSafeReferencePath,
  resolveSafeRepositoryPath,
  selectGradeReferenceExampleFromCatalog,
  workingRelativePath,
} from "./targets.js";
import { viewpointAppliesToDocument } from "../review/plan.js";
import { localizedViewpointsDoc } from "../review/viewpoints-locale.js";
import type { ReviewViewpointsDoc } from "../review/types.js";
import { DEFAULT_OUTPUT_LOCALE, type OutputLocale } from "../shared/output-locale.js";
import { gradeTranslator, type GradeTranslator } from "./messages/index.js";
import { SIZE_METRICS_VIEWPOINT, documentSizeMetrics } from "./size-metrics.js";
import { scanDecisionMarkers } from "./pending-markers.js";
import { PLACEHOLDER_VIEWPOINT, previousAgentFindings } from "./previous-findings.js";
import type { StoredPendingDecision } from "../shared/grade-result.js";

const MAX_LISTED_MARKER_LINES = 10;

function markerFacts(markers: readonly StoredPendingDecision[]): {
  markers: string;
  count: number;
  lines: string;
} {
  const lines = [...new Set(markers.map(({ line }) => line))];
  return {
    markers: [...new Set(markers.map(({ marker }) => marker))].join(" / "),
    count: markers.length,
    lines:
      lines.slice(0, MAX_LISTED_MARKER_LINES).join(", ") +
      (lines.length > MAX_LISTED_MARKER_LINES ? ", ..." : ""),
  };
}

// 書き手が埋めるべき印だけを 1 件の major にまとめる。決める人と決める時機が書いてある印は判断待ちで、
// 指摘にせず grade result の pending_decisions に残す。
function placeholderFinding(
  document: MarkdownDocument,
  target: GradeTarget,
  t: GradeTranslator,
): GradeFindingInput | undefined {
  const scan = scanDecisionMarkers(document);
  // kata の sample は、sample-authoring-standard が未確定事項を _ASSUMPTION_ / _UNDECIDED_ で明示するよう求めるため、_TODO_ だけを未解決とする。
  const incomplete = target === "kata" ? [] : scan.incomplete;
  const lines = [...scan.todoLines, ...incomplete.map(({ line }) => line)];
  if (lines.length === 0) return undefined;
  const messages = [
    ...(scan.todoLines.length > 0 ? [t("placeholder.unresolved", { markers: "_TODO_" })] : []),
    ...(incomplete.length > 0 ? [t("placeholder.incomplete", markerFacts(incomplete))] : []),
  ];
  return { severity: "major", message: messages.join(" "), line: Math.min(...lines) };
}

export function deterministicResults(
  document: MarkdownDocument,
  definitions: ReviewViewpointsDoc,
  target: GradeTarget,
  locale?: OutputLocale,
): GradeViewpointInput[] {
  const t = gradeTranslator(locale);
  const results: GradeViewpointInput[] = [];
  const metadata = document.data.specdojo as Record<string, unknown>;
  for (const viewpoint of gradedViewpoints(definitions, target, metadata).filter(
    (item) => item.evaluation === "deterministic",
  )) {
    const findings: GradeFindingInput[] = [];
    const specdojo = document.data.specdojo as Record<string, unknown>;
    if (viewpoint.id === "vp-arc-document-structure") {
      for (const key of ["id", "type", "status"] as const) {
        if (typeof specdojo[key] !== "string" || !String(specdojo[key]).trim()) {
          findings.push({
            severity: "major",
            message:
              document.format === "yaml"
                ? t("structure.yamlMetadataMissing", { key })
                : t("structure.frontmatterMissing", { key }),
            line: 1,
          });
        }
      }
      // コードの中の `# ...`（シェルのコメントなど）は見出しではない。
      if (document.format !== "yaml" && !/^#\s+\S/m.test(stripMarkdownCode(document.body))) {
        findings.push({ severity: "major", message: t("structure.headingMissing"), line: 1 });
      }
    }
    if (viewpoint.id === PLACEHOLDER_VIEWPOINT) {
      const finding = placeholderFinding(document, target, t);
      if (finding) findings.push(finding);
    }
    const cap = levelCapForFindings(findings);
    results.push({ id: viewpoint.id, level: cap, findings });
  }
  return results;
}

const DOCUMENT_CAUSE = JSON.stringify({ type: "document" });
// 小節番号は done_criteria の小節の有無で決まるため、見出しは組み立て時に置き換える。
const SIZE_METRICS_HEADING_PLACEHOLDER = "__SPECDOJO_GRADE_SIZE_METRICS_HEADING__";

function sizeMetricsPlanLines(
  size: ReturnType<typeof documentSizeMetrics>,
  t: GradeTranslator,
): string[] {
  if (!size) return [];
  const { metrics, findings } = size;
  const facts = [
    t("plan.size.characters", { characters: metrics.characters.toLocaleString("en-US") }),
    ...(metrics.sample_ratio !== undefined
      ? [
          t("plan.size.sample", {
            sample: metrics.sample ?? "",
            ratio: metrics.sample_ratio,
            characters: (metrics.sample_characters ?? 0).toLocaleString("en-US"),
          }),
        ]
      : []),
    ...(metrics.adjusted_sample_characters !== undefined
      ? [
          t("plan.size.items", {
            rows: metrics.item_rows ?? 0,
            blocks: metrics.item_blocks ?? 0,
            edges: metrics.item_edges ?? 0,
            sampleRows: metrics.sample_item_rows ?? 0,
            sampleBlocks: metrics.sample_item_blocks ?? 0,
            sampleEdges: metrics.sample_item_edges ?? 0,
          }),
          t("plan.size.adjusted", {
            characters: metrics.adjusted_sample_characters.toLocaleString("en-US"),
            ratio: metrics.adjusted_sample_ratio ?? 0,
          }),
        ]
      : []),
    ...(metrics.sample_limit_minor_characters !== undefined
      ? [
          t("plan.size.sampleLimits", {
            minor: metrics.sample_limit_minor_characters.toLocaleString("en-US"),
            major: (metrics.sample_limit_major_characters ?? 0).toLocaleString("en-US"),
          }),
        ]
      : []),
    ...(metrics.growth_ratio !== undefined
      ? [
          t("plan.size.growth", {
            ratio: metrics.growth_ratio,
            characters: (metrics.previous_characters ?? 0).toLocaleString("en-US"),
          }),
        ]
      : []),
    ...(metrics.operations_ratio !== undefined
      ? [
          t("plan.size.operations", {
            percent: Math.round(metrics.operations_ratio * 100),
            characters: (metrics.operations_characters ?? 0).toLocaleString("en-US"),
          }),
        ]
      : []),
  ];
  return [
    SIZE_METRICS_HEADING_PLACEHOLDER,
    "",
    t("plan.size.intro", { viewpoint: SIZE_METRICS_VIEWPOINT }),
    "",
    ...facts,
    "",
    ...(findings.length > 0
      ? [
          t("plan.size.exceeded", {
            severities: findings.map((finding) => finding.severity).join(t("plan.listSeparator")),
            viewpoint: SIZE_METRICS_VIEWPOINT,
          }),
        ]
      : [t("plan.size.withinLimits")]),
    "",
  ];
}

// 前回の指摘の位置を今の本文で探し直す。行番号は今の本文のものだけを示し、見つからない指摘は、
// 採点の後に変わった箇所であることと、採点の時点の文を示す。見つかった行の文は示さない。示すと、
// 採点者が本文を読まずに QUOTE へ写せて、引用が根拠にならなくなる（PJR-BQXF）。
function priorFindingFacts(
  finding: StoredGradeFinding,
  document: MarkdownDocument,
  unchanged: boolean,
  locale: OutputLocale = DEFAULT_OUTPUT_LOCALE,
): Record<string, unknown> {
  const { severity, rule, anchor, message, message_ja } = finding;
  const lines = document.body.split(/\r?\n/);
  const place = locateFinding(lines, finding, {
    unchanged,
    hasHeadings: document.format !== "yaml",
  });
  return {
    severity,
    rule,
    ...(place
      ? { line: place.index + 1 }
      : { location: "changed-after-previous-grade", previous_anchor: anchor }),
    message: locale === DEFAULT_OUTPUT_LOCALE ? (message_ja ?? message) : message,
  };
}

function doneCriteriaPlanLines(
  doneCriteria: readonly GradeDoneCriterion[],
  definitions: ReviewViewpointsDoc,
  t: GradeTranslator,
): string[] {
  const titles = new Map(
    (definitions.viewpoints ?? []).map((viewpoint) => [viewpoint.id, viewpoint.title]),
  );
  return [
    t("plan.criteria.heading"),
    "",
    t("plan.criteria.intro"),
    "",
    ...doneCriteria.map((criterion) => {
      const title = titles.get(criterion.viewpoint);
      const viewpoint = title
        ? t("plan.criteria.viewpoint", { id: criterion.viewpoint, title })
        : criterion.viewpoint;
      return `- ${criterion.id} [roles=${criterion.roles.join(",")}; viewpoint=${viewpoint}]: ${criterion.text}`;
    }),
    "",
  ];
}

export function applicableDoneCriteria(
  doneCriteria: readonly GradeDoneCriterion[],
  definitions: ReviewViewpointsDoc,
  metadata: Record<string, unknown>,
): GradeDoneCriterion[] {
  const viewpoints = new Map(
    (definitions.viewpoints ?? []).map((viewpoint) => [viewpoint.id, viewpoint]),
  );
  return doneCriteria.filter((criterion) => {
    const viewpoint = viewpoints.get(criterion.viewpoint);
    return viewpoint === undefined || viewpointAppliesToDocument(viewpoint, metadata);
  });
}

type RenderGradePlanOptions = {
  target: GradeTarget;
  path: string;
  references?: string[];
  referenceExample?: string;
  viewpoints: ReviewViewpointsDoc;
  projectId: string;
  doneCriteria?: GradeDoneCriterion[];
  embedDocuments?: boolean;
  /** テスト用に上限を差し替える。CLI は既定の 100,000 文字を使う。 */
  maxEmbeddedDocumentCharacters?: number;
  /** 前回結果の読み取り元。省略時は project の execution/grade/results を使う。 */
  resultsDirectory?: string;
  /** 前回の指摘を示さず、初めての評価と同じ plan にする。 */
  withoutPreviousFindings?: boolean;
  /** 指示と、採点者に書かせる指摘の言語。省略時は `ja`。 */
  locale?: OutputLocale;
};

type GradePlanEmbedding = {
  requested: boolean;
  embedded: boolean;
  characterCount: number;
  limit: number;
  lines: string[];
};

function markdownFence(content: string): string {
  let longestRun = 0;
  for (const match of content.matchAll(/`+/g)) longestRun = Math.max(longestRun, match[0].length);
  return "`".repeat(Math.max(3, longestRun + 1));
}

function splitDocumentForEmbedding(content: string): { frontmatter?: string; body: string } {
  const normalized = content.replace(/\r\n?/g, "\n");
  const match = normalized.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  if (!match) return { body: normalized.replace(/\n$/, "") };
  return {
    frontmatter: match[1],
    body: (match[2] ?? "").replace(/^\n+/, "").replace(/\n$/, ""),
  };
}

// 埋め込む文書は評価対象・参考資料・良い実例として検証済みのパスに限る。宣言したリポジトリの
// 文書（`../<repo>/...`）と本体の作業中の型も、それぞれの検証と同じ範囲で読む。
function embeddedDocumentPath(path: string, projectId: string | undefined): string {
  try {
    return resolveSafeReferencePath(path, projectId);
  } catch {
    return resolveSafeMarkdownPath(path, specdojoRootDir(), projectId);
  }
}

function renderEmbeddedGradeDocument(
  path: string,
  roles: readonly string[],
  projectId: string | undefined,
  t: GradeTranslator,
): string[] {
  const content = readFileSync(embeddedDocumentPath(path, projectId), "utf8");
  const yaml = isYamlDocument(path);
  const { frontmatter, body } = yaml
    ? { body: content.replace(/\r\n?/g, "\n").replace(/\n$/, "") }
    : splitDocumentForEmbedding(content);
  const bodyLines = body === "" ? [] : body.split("\n");
  const numberedBody = bodyLines.map((line, index) => `${index + 1} | ${line}`).join("\n");
  const lines = [
    `#### ${roles.join(t("plan.listSeparator"))}: \`${path}\``,
    "",
    t("plan.embed.frontmatter"),
    "",
  ];
  if (frontmatter === undefined) {
    lines.push(t("plan.none"), "");
  } else {
    const fence = markdownFence(frontmatter);
    lines.push(`${fence}yaml`, frontmatter, fence, "");
  }
  const bodyFence = markdownFence(numberedBody);
  lines.push(
    yaml ? t("plan.embed.yaml") : t("plan.embed.body"),
    "",
    `${bodyFence}text`,
    numberedBody,
    bodyFence,
    "",
  );
  return lines;
}

function gradePlanEmbedding(opts: {
  t: GradeTranslator;
  requested: boolean;
  targetPath: string;
  references: readonly string[];
  referenceExample?: string;
  limit: number;
  projectId?: string;
}): GradePlanEmbedding {
  if (!Number.isSafeInteger(opts.limit) || opts.limit < 1) {
    throw new Error("maxEmbeddedDocumentCharacters must be a positive integer");
  }
  if (!opts.requested) {
    return { requested: false, embedded: false, characterCount: 0, limit: opts.limit, lines: [] };
  }

  const { t } = opts;
  const rolesByPath = new Map<string, string[]>();
  const add = (path: string, role: string) => {
    const roles = rolesByPath.get(path);
    if (roles) {
      if (!roles.includes(role)) roles.push(role);
    } else {
      rolesByPath.set(path, [role]);
    }
  };
  add(opts.targetPath, t("plan.role.target"));
  for (const reference of opts.references) add(reference, t("plan.role.reference"));
  if (opts.referenceExample) add(opts.referenceExample, t("plan.role.example"));

  const lines = [...rolesByPath].flatMap(([path, roles]) =>
    renderEmbeddedGradeDocument(path, roles, opts.projectId, t),
  );
  const characterCount = lines.join("\n").length;
  return {
    requested: true,
    embedded: characterCount <= opts.limit,
    characterCount,
    limit: opts.limit,
    lines: characterCount <= opts.limit ? lines : [],
  };
}

function renderGradePlanWithEmbedding(options: RenderGradePlanOptions): {
  content: string;
  embedding: GradePlanEmbedding;
  notApplicable: StoredGradeFinding[];
} {
  const t = gradeTranslator(options.locale);
  // 判定に使う値は変えず、見せる文だけを出力の言語にする。
  const opts = {
    ...options,
    viewpoints: localizedViewpointsDoc(options.viewpoints, options.locale),
  };
  const rubric = assertRubric(opts.viewpoints);
  const absolute = resolveSafeMarkdownPath(opts.path, specdojoRootDir(), opts.projectId);
  // 識別子とハッシュは記録の path から作り、executor が開く path は作業ディレクトリから数える（PJR-QQRN）。
  const recordPath = repoRelativePath(absolute);
  const rel = workingRelativePath(absolute);
  const content = readFileSync(absolute, "utf8");
  const document = parseGradeDocument(content, recordPath);
  const isYaml = document.format === "yaml";
  // 行番号の数え方は、埋め込み・パス参照・YAML のどの経路でもこの説明だけを使う。
  const lineBasis = isYaml ? t("plan.line.yaml") : t("plan.line.body");
  const metadata = document.data.specdojo as Record<string, unknown>;
  const viewpoints = agentViewpoints(opts.viewpoints, opts.target, metadata);
  const documentId = typeof metadata.id === "string" ? metadata.id : recordPath;
  const previousResult = readGradeResult(
    gradeResultPathForDocument({
      documentPath: absolute,
      project: opts.projectId,
      resultsDirectory: opts.resultsDirectory,
    }),
  );
  const { agent: priorFindings, notApplicable } = previousAgentFindings({
    previous: opts.withoutPreviousFindings ? undefined : previousResult,
    target: opts.target,
    viewpoints: opts.viewpoints,
    metadata,
  });
  const sizeLines = viewpoints.some((viewpoint) => viewpoint.id === SIZE_METRICS_VIEWPOINT)
    ? sizeMetricsPlanLines(
        documentSizeMetrics({
          document,
          target: opts.target,
          limits: rubric.size_limits,
          previous: previousResult,
        }),
        t,
      )
    : [];
  const taskHash = createHash("sha256").update(recordPath).digest("hex").slice(0, 12).toUpperCase();
  const taskId = `GRADE-${opts.target.toUpperCase()}-${taskHash}`;
  const references = (opts.references ?? []).map((reference) =>
    workingRelativePath(resolveSafeReferencePath(reference, opts.projectId)),
  );
  const referenceExample = opts.referenceExample
    ? workingRelativePath(
        resolveSafeMarkdownPath(opts.referenceExample, specdojoRootDir(), opts.projectId),
      )
    : undefined;
  const embedding = gradePlanEmbedding({
    t,
    requested: opts.embedDocuments ?? false,
    targetPath: rel,
    references,
    referenceExample,
    limit: opts.maxEmbeddedDocumentCharacters ?? GRADE_PLAN_EMBEDDED_DOCUMENT_CHARACTER_LIMIT,
    projectId: opts.projectId,
  });
  const doneCriteria =
    opts.target === "deliverable"
      ? applicableDoneCriteria(opts.doneCriteria ?? [], opts.viewpoints, metadata)
      : [];
  const lines = [
    "---",
    dump(
      {
        specdojo: {
          id: `${opts.projectId}:grade-${opts.target}-${taskHash.toLowerCase()}-plan`,
          type: "exec-plan",
          rulebook: "none",
          task_id: taskId,
          name: `grade: ${rel}`,
          mode: "review",
          status: "ready",
          project_id: opts.projectId,
          targets: [documentId],
        },
      },
      { lineWidth: 120, noRefs: true },
    ).trimEnd(),
    "---",
    "",
    `# Review Plan: ${taskId} grade: ${rel}`,
    "",
    t("plan.intro"),
    "",
    t("plan.headings.task"),
    "",
    t("plan.task", { path: rel }),
    "",
    t("plan.headings.items"),
    "",
    `- \`target\`: ${opts.target}`,
    `- \`rubric\`: ${rubric.id}`,
    `- \`document_id\`: ${documentId}`,
    t("plan.target", { path: rel }),
    "",
    t("plan.references.heading"),
    "",
    t("plan.references.intro"),
    "",
    ...(references.some((reference) => reference.endsWith("-authoring-standard.md"))
      ? [t("plan.references.standard"), ""]
      : []),
    ...(references.length > 0
      ? references.map((reference) => `- \`${reference}\``)
      : [t("plan.none")]),
    "",
    // 比較リファレンスは任意である。指定がない場合は節ごと省略する。空の節を残すと
    // 候補が存在しないのか指定していないのかを読み手が区別できない。
    ...(referenceExample
      ? [
          t("plan.example.heading"),
          "",
          t("plan.example.intro"),
          "",
          `- \`${referenceExample}\``,
          "",
        ]
      : []),
    ...(embedding.embedded
      ? [
          t("plan.embed.heading"),
          "",
          t("plan.embed.intro", {
            characters: embedding.characterCount.toLocaleString("en-US"),
            limit: embedding.limit.toLocaleString("en-US"),
          }),
          "",
          ...embedding.lines,
        ]
      : embedding.requested
        ? [
            t("plan.embed.heading"),
            "",
            t("plan.embed.fallback", {
              characters: embedding.characterCount.toLocaleString("en-US"),
              limit: embedding.limit.toLocaleString("en-US"),
            }),
            "",
          ]
        : []),
    t("plan.headings.steps"),
    "",
    ...(embedding.embedded
      ? [
          t(isYaml ? "plan.steps.readEmbeddedYaml" : "plan.steps.readEmbeddedBody"),
          t("plan.steps.readEmbeddedReferences"),
        ]
      : [t("plan.steps.readTarget"), t("plan.steps.readReferences")]),
    t("plan.steps.compareExample"),
    t("plan.steps.judge"),
    ...(opts.target === "deliverable" ? [t("plan.steps.markers")] : []),
    t("plan.steps.language"),
    t(isYaml ? "plan.steps.findingYaml" : "plan.steps.finding"),
    t("plan.steps.line", {
      basis: lineBasis,
      adjustment: isYaml || embedding.embedded ? "" : t("plan.steps.lineAdjustment"),
    }),
    t("plan.steps.lineTarget"),
    isYaml ? t("plan.steps.missingYaml") : t("plan.steps.missingBody"),
    t("plan.steps.quote"),
    ...(opts.target === "deliverable"
      ? [
          t("plan.steps.cause", {
            document: DOCUMENT_CAUSE,
            kata: JSON.stringify({
              type: "kata",
              kind: "rulebook|recipe|sample|template",
              location: t("plan.causeLocation"),
            }),
          }),
        ]
      : [t("plan.steps.noCause")]),
    t("plan.steps.previous"),
    t("plan.steps.repeatQuote"),
    t("plan.steps.repeatOnlyLocated"),
    t("plan.steps.previousRule"),
    t("plan.steps.independent"),
    ...(doneCriteria.length > 0 ? [t("plan.steps.criteria")] : []),
    "",
    t("plan.previous.heading"),
    "",
    t("plan.previous.intro"),
    "",
    // 前回の id は今回の採番と混同させないため渡さない。事実（severity / rule / 位置 / message）だけを示す。
    // 英語を正本にした旧結果は、日本語の plan では表示用の日本語（message_ja）があればそれを示す。再掲された日本語は
    // grade apply が message_ja とも照合して severity を引き継ぎ、新しい正本になる。
    ...(priorFindings.length > 0
      ? [
          "```json",
          JSON.stringify(
            priorFindings.map((finding) =>
              priorFindingFacts(
                finding,
                document,
                gradeContentMatches(content, previousResult?.content_hash),
                opts.locale,
              ),
            ),
            null,
            2,
          ),
          "```",
        ]
      : [t("plan.none")]),
    "",
    "### 3.2. Rubric",
    "",
    ...rubric.levels.map(
      (level) =>
        `- ${level.level} (${level.name}, review=${level.review_verdict}): ${level.description}`,
    ),
    "",
    "### 3.3. Viewpoints",
    "",
    ...viewpoints.map(
      (viewpoint) =>
        `- ${viewpoint.id} [${viewpoint.category}/${viewpoint.evaluation}]: ${viewpoint.check} Evidence: ${viewpoint.evidence}`,
    ),
    "",
    ...(doneCriteria.length > 0 ? doneCriteriaPlanLines(doneCriteria, opts.viewpoints, t) : []),
    ...sizeLines.map((line) =>
      line === SIZE_METRICS_HEADING_PLACEHOLDER
        ? t("plan.size.heading", { number: doneCriteria.length > 0 ? 5 : 4 })
        : line,
    ),
    t("plan.headings.finish"),
    "",
    t("plan.finish.complete"),
    t("plan.finish.markers"),
    t("plan.finish.lines"),
    t("plan.finish.check"),
    ...(doneCriteria.length > 0 ? [t("plan.finish.criteria")] : []),
    "",
    "```text",
    ...viewpoints.flatMap((viewpoint) => [
      `[VIEWPOINT ${viewpoint.id}]`,
      "LEVEL: <0-4>",
      t("plan.format.basis"),
      t("plan.format.finding"),
      t("plan.format.quote"),
      ...(opts.target === "deliverable" ? [`CAUSE: ${DOCUMENT_CAUSE}`] : []),
      "[END VIEWPOINT]",
      "",
    ]),
    ...(doneCriteria.length > 0
      ? [
          "[DONE_CRITERIA]",
          ...doneCriteria.map((criterion) => t("plan.format.criterion", { id: criterion.id })),
          "[END DONE_CRITERIA]",
          "",
        ]
      : []),
    "```",
    "",
    t("plan.headings.abort"),
    "",
    ...(embedding.embedded ? [t("plan.abort.embedded")] : [t("plan.abort.unreadable")]),
    t("plan.abort.rubric"),
    t("plan.abort.declare"),
    ...(doneCriteria.length > 0 ? [t("plan.abort.criteria")] : []),
  ];
  return { content: `${lines.join("\n")}\n`, embedding, notApplicable };
}

export function renderGradePlan(opts: RenderGradePlanOptions): string {
  return renderGradePlanWithEmbedding(opts).content;
}

export function renderGradeReporterPlan(opts: {
  target: GradeTarget;
  path: string;
  viewpoints: ReviewViewpointsDoc;
  projectId: string;
  doneCriteria?: GradeDoneCriterion[];
  locale?: OutputLocale;
}): string {
  const t = gradeTranslator(opts.locale);
  const rubric = assertRubric(opts.viewpoints);
  const absolute = resolveSafeMarkdownPath(opts.path, specdojoRootDir(), opts.projectId);
  // reporter は文書を開かない。JSON の path は記録の path と照合されるため、記録の path を書く。
  const rel = repoRelativePath(absolute);
  const document = parseGradeDocument(readFileSync(absolute, "utf8"), rel);
  const metadata = document.data.specdojo as Record<string, unknown>;
  const viewpoints = agentViewpoints(opts.viewpoints, opts.target, metadata);
  const documentId = typeof metadata.id === "string" ? metadata.id : rel;
  const taskHash = createHash("sha256").update(rel).digest("hex").slice(0, 12).toUpperCase();
  const taskId = `GRADE-${opts.target.toUpperCase()}-${taskHash}-REPORTER`;
  const doneCriteria =
    opts.target === "deliverable"
      ? applicableDoneCriteria(opts.doneCriteria ?? [], opts.viewpoints, metadata)
      : [];
  const lines = [
    "---",
    dump(
      {
        specdojo: {
          id: `${opts.projectId}:grade-${opts.target}-${taskHash.toLowerCase()}-reporter-plan`,
          type: "exec-plan",
          rulebook: "none",
          task_id: taskId,
          name: `grade reporter: ${rel}`,
          mode: "review",
          status: "ready",
          project_id: opts.projectId,
          targets: [documentId],
        },
      },
      { lineWidth: 120, noRefs: true },
    ).trimEnd(),
    "---",
    "",
    `# Reporter Plan: ${taskId} grade: ${rel}`,
    "",
    t("reporter.intro"),
    "",
    t("plan.headings.task"),
    "",
    t("reporter.task"),
    "",
    t("plan.headings.items"),
    "",
    `- \`target\`: ${opts.target}`,
    `- \`rubric\`: ${rubric.id}`,
    `- \`document_id\`: ${documentId}`,
    t("plan.target", { path: rel }),
    "",
    t("plan.headings.steps"),
    "",
    t("reporter.steps.read"),
    t("reporter.steps.copy"),
    t("reporter.steps.findings"),
    t("reporter.steps.caps"),
    ...(doneCriteria.length > 0 ? [t("reporter.steps.criteria")] : []),
    "",
    t("plan.headings.finish"),
    "",
    t("reporter.finish.facts"),
    t("reporter.finish.match"),
    ...(doneCriteria.length > 0
      ? [t("reporter.finish.criteria"), t("reporter.finish.output", { number: 4 })]
      : [t("reporter.finish.output", { number: 3 })]),
    "",
    "```json",
    JSON.stringify(
      {
        rubric: rubric.id,
        documents: [
          {
            path: rel,
            viewpoints: viewpoints.map((viewpoint) => ({
              id: viewpoint.id,
              level: 4,
              findings: [],
            })),
            ...(doneCriteria.length > 0
              ? {
                  done_criteria: doneCriteria.map((criterion) => ({
                    id: criterion.id,
                    status: "satisfied",
                  })),
                }
              : {}),
          },
        ],
      },
      null,
      2,
    ),
    "```",
    "",
    t("plan.headings.abort"),
    "",
    t("reporter.abort.input"),
    t("reporter.abort.change"),
  ];
  return `${lines.join("\n")}\n`;
}

export function gradePlanFilename(path: string): string {
  const rel = repoRelativePath(path);
  const stem = basename(path, extname(path))
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "");
  const hash = createHash("sha256").update(rel).digest("hex").slice(0, 10);
  return `${stem || "document"}-${hash}-grade-plan.md`;
}

function gradeReporterPlanFilename(path: string): string {
  return gradePlanFilename(path).replace(/-grade-plan\.md$/, "-grade-reporter-plan.md");
}

export function writeGradePlans(opts: {
  target: GradeTarget;
  paths: string[];
  referenceExampleCandidates: string[];
  // 明示指定があれば選定を行わず固定する。比較実験では選定の揺れを排除する必要があり、
  // 運用でも特定の実例へ水準を揃えたい場合がある。
  referenceExampleOverride?: string;
  viewpoints: ReviewViewpointsDoc;
  projectId: string;
  outputDirectory: string;
  embedDocuments?: boolean;
  random?: () => number;
  // リポジトリ相対パスをキーにした done_criteria 定義。deliverable の plan だけが使う。
  doneCriteriaByPath?: ReadonlyMap<string, GradeDoneCriterion[]>;
  withoutPreviousFindings?: boolean;
  locale?: OutputLocale;
}): {
  path: string;
  changed: boolean;
  reporterPath: string;
  reporterChanged: boolean;
  target: string;
  referenceExample?: string;
  documentsEmbedded: boolean;
  embeddingCharacterCount: number;
  embeddingCharacterLimit: number;
  /** 観点が適用外のため plan に載せなかった前回の指摘。 */
  notApplicableFindings: StoredGradeFinding[];
}[] {
  const outputDirectory = resolveSafeRepositoryPath(opts.outputDirectory, "--out");
  if (opts.paths.length === 0) return [];
  mkdirSync(outputDirectory, { recursive: true });
  const kataReferences = loadKataReferences(specdojoRootDir(), opts.projectId);
  const referenceExamples = opts.referenceExampleCandidates.flatMap((candidate) => {
    const parsed = parseGradeReferenceExample(candidate, opts.target, opts.projectId);
    return parsed ? [parsed] : [];
  });
  return opts.paths.map((path) => {
    const absolute = resolveSafeMarkdownPath(path, specdojoRootDir(), opts.projectId);
    const output = join(outputDirectory, gradePlanFilename(absolute));
    const reporterOutput = join(outputDirectory, gradeReporterPlanFilename(absolute));
    const referenceExample =
      opts.referenceExampleOverride ??
      selectGradeReferenceExampleFromCatalog({
        target: opts.target,
        path: absolute,
        project: opts.projectId,
        candidates: referenceExamples,
        random: opts.random,
      });
    const doneCriteria = opts.doneCriteriaByPath?.get(repoRelativePath(absolute));
    const rendered = renderGradePlanWithEmbedding({
      target: opts.target,
      path: absolute,
      references: resolveGradeReferencePathsFromCatalog(absolute, kataReferences, opts.projectId),
      referenceExample,
      viewpoints: opts.viewpoints,
      projectId: opts.projectId,
      doneCriteria,
      embedDocuments: opts.embedDocuments,
      withoutPreviousFindings: opts.withoutPreviousFindings,
      locale: opts.locale,
    });
    const content = rendered.content;
    const reporterContent = renderGradeReporterPlan({
      target: opts.target,
      path: absolute,
      viewpoints: opts.viewpoints,
      projectId: opts.projectId,
      doneCriteria,
      locale: opts.locale,
    });
    const changed = !existsSync(output) || readFileSync(output, "utf8") !== content;
    const reporterChanged =
      !existsSync(reporterOutput) || readFileSync(reporterOutput, "utf8") !== reporterContent;
    if (changed) writeFileSync(output, content, "utf8");
    if (reporterChanged) writeFileSync(reporterOutput, reporterContent, "utf8");
    return {
      path: workingRelativePath(output),
      changed,
      reporterPath: workingRelativePath(reporterOutput),
      reporterChanged,
      target: repoRelativePath(absolute),
      referenceExample,
      documentsEmbedded: rendered.embedding.embedded,
      embeddingCharacterCount: rendered.embedding.characterCount,
      embeddingCharacterLimit: rendered.embedding.limit,
      notApplicableFindings: rendered.notApplicable,
    };
  });
}

// executor の最終応答に現れる marker 行の軽微な書式の揺れを正規化する。受理するのは、行頭の
// 空白、ブロッククオート `>`、リスト記号（`-` / `*` / `+` と空白）、および marker・LEVEL・
// FINDING・DC-NNN の見出し部分を囲む `**` だけである。message と reason の本文は変更しない。
// 文中に埋もれた FINDING などは marker とみなさず、従来どおり無視または拒否する。
