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
  gradeContentHash,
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
import type { ReviewViewpointsDoc } from "../review/types.js";
import type { OutputLocale } from "../shared/output-locale.js";
import { gradeTranslator } from "./messages/index.js";
import { SIZE_METRICS_VIEWPOINT, documentSizeMetrics } from "./size-metrics.js";
import { PLACEHOLDER_VIEWPOINT, previousAgentFindings } from "./previous-findings.js";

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
      // kata の sample は、sample-authoring-standard が未確定事項を _ASSUMPTION_ / _UNDECIDED_ で明示するよう求めるため、_TODO_ だけを未解決とする。
      const isKata = target === "kata";
      const placeholderPattern = isKata ? /_TODO_/ : /(?:_TODO_|_ASSUMPTION_)/;
      // コードの中の目印は記法の説明であり、未解決の箇所ではない。
      const placeholderLine = stripMarkdownCode(document.body)
        .split("\n")
        .findIndex((line) => placeholderPattern.test(line));
      if (placeholderLine >= 0) {
        findings.push({
          severity: "major",
          message: t("placeholder.unresolved", {
            markers: isKata ? "_TODO_" : "_TODO_ / _ASSUMPTION_",
          }),
          line: placeholderLine + 1,
        });
      }
    }
    const cap = levelCapForFindings(findings);
    results.push({ id: viewpoint.id, level: cap, findings });
  }
  return results;
}

// 小節番号は done_criteria の小節の有無で決まるため、見出しは組み立て時に置き換える。
const SIZE_METRICS_HEADING_PLACEHOLDER = "__SPECDOJO_GRADE_SIZE_METRICS_HEADING__";

// i18n-exempt: 採点者への指示の文（PJR-BRCG）。
function sizeMetricsPlanLines(size: ReturnType<typeof documentSizeMetrics>): string[] {
  if (!size) return [];
  const { metrics, findings } = size;
  const facts = [
    `- 本文の文字数（空白・表の区切り行を除く）: ${metrics.characters.toLocaleString("en-US")} 字`,
    ...(metrics.sample_ratio !== undefined
      ? [
          `- 宣言された sample（${metrics.sample}）との比: ${metrics.sample_ratio} 倍（sample は ${(metrics.sample_characters ?? 0).toLocaleString("en-US")} 字）`,
        ]
      : []),
    ...(metrics.growth_ratio !== undefined
      ? [
          `- 前回の grade の時点からの増え方: ${metrics.growth_ratio} 倍（前回は ${(metrics.previous_characters ?? 0).toLocaleString("en-US")} 字）`,
        ]
      : []),
    ...(metrics.operations_ratio !== undefined
      ? [
          `- 文書の運用・検証の章の割合: ${Math.round(metrics.operations_ratio * 100)}%（${(metrics.operations_characters ?? 0).toLocaleString("en-US")} 字）`,
        ]
      : []),
  ];
  return [
    SIZE_METRICS_HEADING_PLACEHOLDER,
    "",
    `CLI が LLM を使わずに測った値である。\`${SIZE_METRICS_VIEWPOINT}\` の判定にだけ使い、ほかの viewpoint の判定に使わない。`,
    "",
    ...facts,
    "",
    ...(findings.length > 0
      ? [
          `上限を超えた指標: ${findings.map((finding) => finding.severity).join("・")}。\`${SIZE_METRICS_VIEWPOINT}\` では、共通の正本にある運用の記述の再掲と、同じ判断の複数の章での言い直しを重点的に探し、削る・まとめる・参照に置き換えられる箇所を行番号つきの finding で示す。指標の finding は \`grade apply\` が付けるため、agent は指標そのものを finding にしない。削れる箇所を minor 以上の finding で示した場合だけ、指標の重大度で減点される。上限を超えた分が判断に要る背景・制約・例外・完了条件で、削れる箇所がない場合は finding を付けず、根拠にその旨を書く。`,
        ]
      : ["上限を超えた指標はない。長さを理由に判定を変えない。"]),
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
    message: message_ja ?? message,
  };
}

// i18n-exempt: 採点者への指示の文（PJR-BRCG）。
function doneCriteriaPlanLines(
  doneCriteria: readonly GradeDoneCriterion[],
  definitions: ReviewViewpointsDoc,
): string[] {
  const titles = new Map(
    (definitions.viewpoints ?? []).map((viewpoint) => [viewpoint.id, viewpoint.title]),
  );
  return [
    "### 3.4. 完了条件（done_criteria）",
    "",
    "成果物カタログが対象へ宣言する完了条件である。viewpoint と rubric による level 判定とは別の軸として、各条件を現在の本文の根拠だけで `satisfied` / `unsatisfied` のどちらかに判定する。score や level の高低から充足を推論せず、条件文が要求する内容を本文で確認できるかだけで判定する。`roles` は条件の確認責任を持つ Role code、`viewpoint` は条件を見る観点であり、`evaluation: discretionary` の観点に紐づく条件も本文の根拠で一次判定する。",
    "",
    ...doneCriteria.map((criterion) => {
      const title = titles.get(criterion.viewpoint);
      const viewpoint = title ? `${criterion.viewpoint}（${title}）` : criterion.viewpoint;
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

// i18n-exempt: 採点者への指示の文（PJR-BRCG）。
function renderEmbeddedGradeDocument(
  path: string,
  roles: readonly string[],
  projectId: string | undefined,
): string[] {
  const content = readFileSync(embeddedDocumentPath(path, projectId), "utf8");
  const yaml = isYamlDocument(path);
  const { frontmatter, body } = yaml
    ? { body: content.replace(/\r\n?/g, "\n").replace(/\n$/, "") }
    : splitDocumentForEmbedding(content);
  const bodyLines = body === "" ? [] : body.split("\n");
  const numberedBody = bodyLines.map((line, index) => `${index + 1} | ${line}`).join("\n");
  const lines = [
    `#### ${roles.join("・")}: \`${path}\``,
    "",
    "Frontmatter（`finding.line` の行番号対象外）:",
    "",
  ];
  if (frontmatter === undefined) {
    lines.push("- なし", "");
  } else {
    const fence = markdownFence(frontmatter);
    lines.push(`${fence}yaml`, frontmatter, fence, "");
  }
  const bodyFence = markdownFence(numberedBody);
  lines.push(
    yaml
      ? "YAML 全文（左端は元ファイルの1始まりの行番号であり、`finding.line` に使う）:"
      : "本文（左端は `finding.line` と同じ、Frontmatter を除く1始まりの行番号）:",
    "",
    `${bodyFence}text`,
    numberedBody,
    bodyFence,
    "",
  );
  return lines;
}

// i18n-exempt: 採点者への指示の文（PJR-BRCG）。
function gradePlanEmbedding(opts: {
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

  const rolesByPath = new Map<string, string[]>();
  const add = (path: string, role: string) => {
    const roles = rolesByPath.get(path);
    if (roles) {
      if (!roles.includes(role)) roles.push(role);
    } else {
      rolesByPath.set(path, [role]);
    }
  };
  add(opts.targetPath, "評価対象");
  for (const reference of opts.references) add(reference, "参考資料");
  if (opts.referenceExample) add(opts.referenceExample, "良い実例");

  const lines = [...rolesByPath].flatMap(([path, roles]) =>
    renderEmbeddedGradeDocument(path, roles, opts.projectId),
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

// i18n-exempt: 採点者への指示の文（PJR-BRCG）。
function renderGradePlanWithEmbedding(opts: RenderGradePlanOptions): {
  content: string;
  embedding: GradePlanEmbedding;
} {
  const rubric = assertRubric(opts.viewpoints);
  const absolute = resolveSafeMarkdownPath(opts.path, specdojoRootDir(), opts.projectId);
  // 識別子とハッシュは記録の path から作り、executor が開く path は作業ディレクトリから数える（PJR-QQRN）。
  const recordPath = repoRelativePath(absolute);
  const rel = workingRelativePath(absolute);
  const content = readFileSync(absolute, "utf8");
  const document = parseGradeDocument(content, recordPath);
  const isYaml = document.format === "yaml";
  // 行番号の数え方は、埋め込み・パス参照・YAML のどの経路でもこの説明だけを使う。
  const lineBasis = isYaml
    ? "元の YAML ファイルの1始まりの行番号"
    : "Frontmatter とその直後の空行を除く本文の1始まりの行番号（通常は H1 が1行目）";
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
  const priorFindings = opts.withoutPreviousFindings
    ? []
    : previousAgentFindings(previousResult, opts.target);
  const sizeLines = viewpoints.some((viewpoint) => viewpoint.id === SIZE_METRICS_VIEWPOINT)
    ? sizeMetricsPlanLines(
        documentSizeMetrics({
          document,
          target: opts.target,
          limits: rubric.size_limits,
          previous: previousResult,
        }),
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
    "この plan は grade pipeline の executor stage 用である。評価と根拠の記述だけを行い、GradeSubmission JSON は作成しない。`grade apply` が最終応答の marker を機械的に解析して GradeSubmission を生成し、契約を満たさない応答は拒否して executor を再実行する。",
    "",
    "## 1. このタスクで行うこと",
    "",
    `評価対象 \`${rel}\` を共通 viewpoint と category rubric で 0-4 判定する。deterministic viewpoint は CLI が判定するため、agent の出力には含めない。`,
    "",
    "## 2. 対象項目",
    "",
    `- \`target\`: ${opts.target}`,
    `- \`rubric\`: ${rubric.id}`,
    `- \`document_id\`: ${documentId}`,
    `- \`評価対象\`: \`${rel}\``,
    "",
    "### 参考資料",
    "",
    "参考資料は評価対象ではなく、成果物間整合を判定するための材料である。参考資料自体を評価しない。",
    "",
    ...(references.some((reference) => reference.endsWith("-authoring-standard.md"))
      ? [
          "`-authoring-standard.md` で終わる参考資料は評価対象の種類の書き方の標準であり、章構成・記述・Frontmatter・禁止事項を判定する物差しとして使う。",
          "",
        ]
      : []),
    ...(references.length > 0 ? references.map((reference) => `- \`${reference}\``) : ["- なし"]),
    "",
    // 比較リファレンスは任意である。指定がない場合は節ごと省略する。空の節を残すと
    // 候補が存在しないのか指定していないのかを読み手が区別できない。
    ...(referenceExample
      ? [
          "### 良い実例（比較リファレンス）",
          "",
          "`status: ready` の文書から選んだ比較材料である。記載水準を具体化するために使い、評価対象へ含めず、内容を正解として機械的に模倣しない。`ready` は品質保証ではないため、実例自体の問題を評価対象へ転用しない。",
          "",
          `- \`${referenceExample}\``,
          "",
        ]
      : []),
    ...(embedding.embedded
      ? [
          "### 埋め込み資料",
          "",
          `評価対象・参考資料・良い実例を plan 生成時点の内容で埋め込む。埋め込み部分は ${embedding.characterCount.toLocaleString("en-US")} 文字（上限 ${embedding.limit.toLocaleString("en-US")} 文字）である。`,
          "",
          ...embedding.lines,
        ]
      : embedding.requested
        ? [
            "### 埋め込み資料",
            "",
            `警告: 埋め込み部分が ${embedding.characterCount.toLocaleString("en-US")} 文字となり、上限 ${embedding.limit.toLocaleString("en-US")} 文字を超えたため、本文を埋め込まずパス参照へフォールバックした。`,
            "",
          ]
        : []),
    "## 3. 進め方",
    "",
    ...(embedding.embedded
      ? [
          `1. plan の「埋め込み資料」にある${isYaml ? " YAML 全文を読む" : "評価対象の本文を全文読む"}。左端の番号を finding の \`line\` に使う。`,
          "2. 埋め込まれた参考資料と良い実例がある場合はすべて読む。ファイル読み取りツールと検索ツールを使わず、plan に埋め込まれた資料だけで判定し、参考資料や良い実例を評価対象と混同しない。",
        ]
      : [
          "1. 評価対象をファイル読み取りツールで全文読み、実行ログに読み取り操作を残す。plan に対象本文は埋め込まれていないため、この手順を省略しない。",
          "2. 参考資料と良い実例がある場合は列挙された全ファイルを全文読み、実行ログに各パスの読み取り操作を残す。参考資料や良い実例を評価対象と混同しない。",
        ]),
    "3. 良い実例がある場合は、章ごとの具体性、根拠の密度、過不足を評価対象と比較して記載水準を判定する。表現の類似や実例自体の欠点を評価理由にせず、rubric と viewpoint を最終的な判定基準にする。",
    "4. 評価対象を次の rubric と viewpoint に照らし、各 viewpoint を 0-4 で判定する。ある viewpoint の finding の有無から、ほかの viewpoint の判定を推論しない。",
    "5. 判定根拠と新しい finding の message は日本語で記述する。固有名詞・識別子・引用は原文を保ってよい。",
    `6. level 3 以下には finding を付ける。finding には severity（blocker / major / minor / note）、指摘の対象そのものの行番号 \`line\`、具体的な修正理由を含める。${isYaml ? "コメント・メタ情報を含む YAML 全文を評価し、Markdown の見出しや Frontmatter を要求しない。" : ""}level 4 は finding なしとする。`,
    `   - \`line\` は${lineBasis}とする。${isYaml || embedding.embedded ? "" : "ファイル読み取りツールが示す番号からは、H1 より前の行数を引く。"}`,
    "   - 対象の直前の行ではなく、対象の行を示す。表の中の指摘は該当するデータの行、複数行にわたる対象は最初の行とする。空行・表の罫線・コードの囲みの行は示さない。",
    isYaml
      ? "   - 対象の行がない欠落の指摘は、足すべき場所の親のキーの行を示す。親のキーがない場合と文書全体の指摘は、文書の `id` の行を示す。"
      : "   - 対象の行がない欠落の指摘は、足すべき章の見出しの行を示す。章そのものがない場合と文書全体の指摘は、H1 の行を示す。",
    "   - `FINDING` の次の行に `QUOTE: <引用>` を付ける。示した行から、ほかの行と区別できる短い連続した部分（目安は10〜60文字）を一字一句写し、行番号・省略記号・囲みの記号を足さない。`grade apply` が本文と照合し、`line` のずれを直す。",
    ...(opts.target === "deliverable"
      ? [
          '   - 各 finding の `QUOTE` の次の行に `CAUSE: <JSON>` を1行で記す。原因は `{"type":"document"}`、または `{"type":"kata","kind":"rulebook|recipe|sample|template","location":"Kata 内の見出し・行・引用箇所"}` とする（kind は1種類を選ぶ）。冗長さに限らず全 viewpoint で原因を判断する。成果物が宣言した rulebook とそこから辿る Kata を根拠とし、Kata の問題箇所を実際に読んで location に示せる場合だけ kata とする。資料にない・箇所を示せない場合は document とする。原因は点数・判定・前の指摘の引き継ぎを変えない。',
        ]
      : ["   - Kata そのものの grade では原因を付けず、`CAUSE` 行を出力しない。"]),
    "7. 前回の指摘を1件ずつ対象の現在内容と照合し、解消済みか確認する。未解消なら「前回の指摘」に示した message を一字一句変えずに今回の finding に含め（英語で示された場合も訳さずそのまま再掲する）、severity は前回と同等以上を指定する。前回の指摘の `line` は今の本文での位置であり、その行の文は示していない。`location` が `changed-after-previous-grade` の指摘は、前回の評価の後に該当箇所が変わっており、`previous_anchor` は前回の時点の文で、今の本文の引用には使えない。",
    "   - 再掲する指摘には、手順6に従って今の対象の行と、その行から写した `QUOTE` を必ず示す。`QUOTE` がない再掲と、引用が今の本文にない再掲は、`grade apply` が今回の結果から外す。",
    "   - 今の本文のどこに問題があるかを示せない指摘は再掲しない。解消済みのほか、前回の指摘が誤りで本文に当てはまらない場合もある。",
    "   - 前回の rule は前回評価時の分類として扱い、各 viewpoint は現在の根拠から独立に評価する。前回の問題が解消され、別の軽微な問題だけが残るため severity を引き下げる場合は、その根拠を新しい finding の message に含める。",
    "8. 前回の指摘の確認だけで終了せず、前回の指摘にない問題もすべての viewpoint で独立して検出する。",
    ...(doneCriteria.length > 0
      ? [
          "9. 完了条件（done_criteria）を1件ずつ本文の根拠と照合し、`satisfied` / `unsatisfied` を判定する。viewpoint の level や総合 score とは独立した判定であり、level が高いことを理由に条件を満たしたとみなさない。`unsatisfied` には不足している内容を日本語で1行に記す。",
        ]
      : []),
    "",
    "### 3.1. 前回の指摘",
    "",
    "grade result サイドカーに記録された前回の finding を示す。対象本文には評価コメントを書き込まない。",
    "",
    // 前回の id は今回の採番と混同させないため渡さない。事実（severity / rule / 位置 / message）だけを示す。
    // 英語を正本にした旧結果は、表示用の日本語（message_ja）があればそれを示す。再掲された日本語は
    // grade apply が message_ja とも照合して severity を引き継ぎ、新しい正本になる。
    ...(priorFindings.length > 0
      ? [
          "```json",
          JSON.stringify(
            priorFindings.map((finding) =>
              priorFindingFacts(
                finding,
                document,
                previousResult?.content_hash === gradeContentHash(content),
              ),
            ),
            null,
            2,
          ),
          "```",
        ]
      : ["- なし"]),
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
    ...(doneCriteria.length > 0 ? doneCriteriaPlanLines(doneCriteria, opts.viewpoints) : []),
    ...sizeLines.map((line) =>
      line === SIZE_METRICS_HEADING_PLACEHOLDER
        ? `### 3.${doneCriteria.length > 0 ? 5 : 4}. 大きさの指標`
        : line,
    ),
    "## 4. 完了手順",
    "",
    "1. すべての agent viewpoint の判定と、必要な finding が揃っていることを確認する。",
    "2. 最終応答では各 viewpoint を次のマーカーで1回ずつ宣言する。マーカー間には根拠や検討過程を自由形式で詳しく記述してよい。JSON は `CAUSE` 行の値だけに用い、Markdown コードフェンスや GradeSubmission は出力しない。",
    "3. `LEVEL` と各 `FINDING` は `grade apply` が機械的に読み取る申告値である。marker・`LEVEL`・`FINDING`・`QUOTE` はそれぞれ行頭に1行で記し、message は日本語で1行に具体的に記す。message は正本としてそのまま記録される。finding がない場合は `FINDING` 行を記さない。",
    "4. すべての viewpoint marker、0-4 の level、level 3 以下の finding、severity と非空 message が揃っていることを確認する。",
    ...(doneCriteria.length > 0
      ? [
          "5. 完了条件は `[DONE_CRITERIA]` と `[END DONE_CRITERIA]` で囲んだブロックを1回だけ置き、列挙されたすべての条件 ID を1行ずつ `<ID>: satisfied` または `<ID>: unsatisfied: <不足内容>` の形で申告する。列挙にない ID を追加せず、ID を省略しない。",
        ]
      : []),
    "",
    "```text",
    ...viewpoints.flatMap((viewpoint) => [
      `[VIEWPOINT ${viewpoint.id}]`,
      "LEVEL: <0-4>",
      "根拠を自由形式で記述する。",
      "FINDING <severity> line=<line>: level 3 以下の場合だけ、具体的な修正理由を1行で記述する。",
      "QUOTE: <対象の行から写した短い引用>",
      ...(opts.target === "deliverable" ? ['CAUSE: {"type":"document"}'] : []),
      "[END VIEWPOINT]",
      "",
    ]),
    ...(doneCriteria.length > 0
      ? [
          "[DONE_CRITERIA]",
          ...doneCriteria.map(
            (criterion) => `${criterion.id}: <satisfied|unsatisfied>: 不足内容を1行で記述する。`,
          ),
          "[END DONE_CRITERIA]",
          "",
        ]
      : []),
    "```",
    "",
    "## 5. 異常終了の条件",
    "",
    ...(embedding.embedded
      ? [
          "- plan に評価対象、参考資料、または良い実例の埋め込み内容が欠けている場合は、内容を推測せず異常終了する。",
        ]
      : ["- 評価対象、参考資料、または良い実例を読み取れない場合は、内容を推測せず異常終了する。"]),
    "- rubric または viewpoint に不足があり、全項目を判定できない場合は異常終了する。",
    "- すべての viewpoint の level と finding を申告できない場合は異常終了する。",
    ...(doneCriteria.length > 0
      ? ["- 列挙された完了条件のいずれかを判定できない場合は異常終了する。"]
      : []),
  ];
  return { content: `${lines.join("\n")}\n`, embedding };
}

export function renderGradePlan(opts: RenderGradePlanOptions): string {
  return renderGradePlanWithEmbedding(opts).content;
}

// i18n-exempt: reporter への指示の文（PJR-BRCG）。
export function renderGradeReporterPlan(opts: {
  target: GradeTarget;
  path: string;
  viewpoints: ReviewViewpointsDoc;
  projectId: string;
  doneCriteria?: GradeDoneCriterion[];
}): string {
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
    "この plan は grade pipeline の reporter stage 用である。既定の pipeline は reporter を起動せず、`grade apply` が executor の marker から GradeSubmission を機械的に生成する。この plan は LLM reporter を明示指定して書き写しの精度を比較・検証する場合にだけ使う。executor の最終応答が `<grade_executor_output>` としてこの plan と一緒に渡される。評価やファイル読み取りは行わず、申告済みの判定を GradeSubmission JSON へ忠実に構造化する。",
    "",
    "## 1. このタスクで行うこと",
    "",
    "executor が申告した全 viewpoint の level と finding を、追加・省略・変更せず GradeSubmission JSON へ写す。",
    "",
    "## 2. 対象項目",
    "",
    `- \`target\`: ${opts.target}`,
    `- \`rubric\`: ${rubric.id}`,
    `- \`document_id\`: ${documentId}`,
    `- \`評価対象\`: \`${rel}\``,
    "",
    "## 3. 進め方",
    "",
    "1. `<grade_executor_output>` の `[VIEWPOINT <id>]` ごとに `LEVEL` とすべての `FINDING` を読み取る。対象文書や参考資料は読まない。",
    "2. level、severity、line、message を executor の申告どおりにコピーする。`QUOTE: <引用>` は直前の finding の `quote` に一字一句コピーし、`CAUSE: <JSON>` は直前の finding の `cause` に構造を保ってコピーする。どちらも省略時は足さない。message の要約、言い換え、校正を行わない。",
    "3. executor が述べていない finding を追加せず、述べた finding を省略しない。finding の `id` は出力しない。",
    "4. finding の severity により viewpoint の level に上限がある（`blocker` は上限 0、`major` は上限 2、`minor` は上限 3）。executor の申告が上限を超えていても level は申告どおりにコピーし、補正は `grade apply` に委ねる。marker 欠落など、それ以外の GradeSubmission 契約違反は推測で補わず異常終了する。",
    ...(doneCriteria.length > 0
      ? [
          "5. `[DONE_CRITERIA]` ブロックの各行を `done_criteria` へ写す。`id` と `status`（`satisfied` / `unsatisfied`）は申告どおりにコピーし、`unsatisfied` に続く不足内容は `reason` へ一字一句コピーする。条件の追加・省略・判定変更を行わない。",
        ]
      : []),
    "",
    "## 4. 完了手順",
    "",
    "1. facts である `rubric` と `path` を次のテンプレートから変更しない。",
    "2. すべての agent viewpoint が1回ずつあり、level と finding が executor の申告と一致することを確認する。",
    ...(doneCriteria.length > 0
      ? [
          "3. `done_criteria` の各要素が executor の申告した ID と status に一致することを確認する。",
          "4. 正常終了時の最終応答は GradeSubmission JSON オブジェクト1個だけとする。前置き、要約、Markdown コードフェンスを含めない。",
        ]
      : [
          "3. 正常終了時の最終応答は GradeSubmission JSON オブジェクト1個だけとする。前置き、要約、Markdown コードフェンスを含めない。",
        ]),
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
    "## 5. 異常終了の条件",
    "",
    "- `<grade_executor_output>` が渡されていない、または marker 契約を解析できない場合は異常終了する。",
    "- level の下方向補正を除き、executor の申告を変更しなければ GradeSubmission の契約を満たせない場合は異常終了する。",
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
    });
    const content = rendered.content;
    const reporterContent = renderGradeReporterPlan({
      target: opts.target,
      path: absolute,
      viewpoints: opts.viewpoints,
      projectId: opts.projectId,
      doneCriteria,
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
    };
  });
}

// executor の最終応答に現れる marker 行の軽微な書式の揺れを正規化する。受理するのは、行頭の
// 空白、ブロッククオート `>`、リスト記号（`-` / `*` / `+` と空白）、および marker・LEVEL・
// FINDING・DC-NNN の見出し部分を囲む `**` だけである。message と reason の本文は変更しない。
// 文中に埋もれた FINDING などは marker とみなさず、従来どおり無視または拒否する。
