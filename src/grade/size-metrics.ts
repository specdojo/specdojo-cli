import { readFileSync } from "node:fs";
import {
  FINDING_RE,
  isRecord,
  parseMarkdown,
  type GradeFindingInput,
  type GradeTarget,
  type MarkdownDocument,
} from "./core.js";
import type { GradeSizeLimits, GradeSizeThreshold } from "../review/types.js";
import type { GradeResult, GradeSizeMetrics } from "../shared/grade-result.js";
import { OUTPUT_LOCALES, type OutputLocale } from "../shared/output-locale.js";
import { resolveSpecdojoPathIfExists } from "../shared/template-resolution.js";
import { gradeTranslator } from "./messages/index.js";
import {
  FENCE_RE,
  HEADING_RE,
  TABLE_SEPARATOR_RE,
  isItemHeading,
  measureSizeItems,
  sizeItemAllowance,
  type SizeItemTotals,
} from "./size-items.js";

// 機械で測る大きさの指標（PJR-2Q0G）。LLM を使わず、本文の空白を除いた文字数から
// 宣言された sample との比・前回の grade からの増え方・文書の運用と検証の章の割合を求める。
// 指標は冗長さの兆候であり、それだけでは減点しない。減点するかは vp-arc-conciseness の
// 判定と組み合わせて決める（combineSizeFindings を参照）。
export const SIZE_METRICS_VIEWPOINT = "vp-arc-conciseness";

type SizeLine = { text: string; characters: number };

// 空白（改行を含む）を除いた文字数を数える。表の区切り行と grade の finding コメントは
// 文書の内容ではないため除く（PJR-8S4T で sld の大きさを測ったときと同じ数え方）。
export function countSizeCharacters(text: string): number {
  return text
    .replace(FINDING_RE, "")
    .split(/\r?\n/)
    .filter((line) => !TABLE_SEPARATOR_RE.test(line))
    .reduce((sum, line) => sum + [...line.replace(/\s+/gu, "")].length, 0);
}

function sizeLines(body: string): SizeLine[] {
  return body
    .replace(FINDING_RE, "")
    .split(/\r?\n/)
    .map((text) => ({
      text,
      characters: TABLE_SEPARATOR_RE.test(text) ? 0 : [...text.replace(/\s+/gu, "")].length,
    }));
}

// 各行を、その行を含む最も深い見出しの節に割り当て、その見出しの文言が operations_headings の
// いずれかを含む行を、文書の運用・検証の章として数える。親の章名に「検証」を含んでも、
// 隣接仕様との対応のように別の主題の小節は数えない。H1（文書のタイトル）の直下は対象にしない。
// bodyHeadings に一致する本体の節を除外する。コードフェンス内の `#` は見出しとみなさない。
// 数えるのは、文書そのものを扱う章と、その下で語を含む小節だけである。「公開のきっかけ」のように別の
// 対象を書いた見出しと、ID を持つ項目（フロー・シナリオなど）の節とその配下は、業務の内容とみなす。
export function measureOperationsCharacters(
  body: string,
  headings: readonly string[],
  bodyHeadings: readonly string[] = [],
): number {
  if (headings.length === 0) return 0;
  let total = 0;
  let isOperations = false;
  let ownChapterLevel: number | undefined;
  let itemLevel: number | undefined;
  let fence: string | undefined;
  for (const line of sizeLines(body)) {
    const fenceMatch = line.text.match(FENCE_RE);
    if (fenceMatch) {
      const marker = fenceMatch[1][0];
      if (fence === undefined) fence = marker;
      else if (fence === marker) fence = undefined;
    }
    const heading = fence === undefined && !fenceMatch ? line.text.match(HEADING_RE) : null;
    if (heading) {
      const level = heading[1].length;
      if (ownChapterLevel !== undefined && level <= ownChapterLevel) ownChapterLevel = undefined;
      if (itemLevel !== undefined && level <= itemLevel) itemLevel = undefined;
      if (level >= 2 && itemLevel === undefined && isItemHeading(heading[2])) itemLevel = level;
      if (level >= 2 && ownChapterLevel === undefined && isOwnChapter(heading[2], headings)) {
        ownChapterLevel = level;
      }
      isOperations =
        level >= 2 &&
        headings.some((keyword) => heading[2].includes(keyword)) &&
        !bodyHeadings.includes(normalizeHeading(heading[2])) &&
        itemLevel === undefined &&
        ownChapterLevel !== undefined;
    }
    if (isOperations) total += line.characters;
  }
  return total;
}

// 章番号と空白だけを無視し、部分一致による過剰な除外を避ける。
// i18n-exempt: 文書の見出しを読み取る形で、画面にも文書にも出さない。
function normalizeHeading(heading: string): string {
  return heading.replace(/^\d+(?:\.\d+)*[.．]?\s*/, "").replace(/\s+/gu, "");
}

// i18n-exempt: 文書の見出しを読み取る語で、変えると採点の計算が変わる。
const OWN_DOCUMENT_RE =
  /^(?:(?:この|本|当該?)(?:文書|書|ガイド|標準|リファレンス)|文書)(?:自体|全体|そのもの)?(?:の|を|品質)/;

// 対象を示さない語と助詞。運用の語とこれらを除いて何も残らない見出しは、対象が書かれていない。
// i18n-exempt: 文書の見出しを読み取る語で、変えると採点の計算が変わる。
const GENERIC_HEADING_RE =
  /条件|基準|方針|方法|手順|規則|ルール|時期|頻度|契機|担当|責任|記録|履歴|計画|観点|結果|管理|運用|更新|変更|改善|確認|検査|レビュー|品質|および|及び|する|[者のとやを・、,/／\s]/gu;

// 「見直し条件」のように対象を書かない見出しと、「この文書の検証」のように文書を名指しする見出しを、
// 文書そのものの章とみなす。「検証結果の判定」「業務受入条件」のように別の対象が残る見出しは主題である。
// i18n-exempt: 見出しの全角の括弧を読み取る形で、画面にも文書にも出さない。
function isOwnChapter(heading: string, keywords: readonly string[]): boolean {
  const text = normalizeHeading(heading);
  if (OWN_DOCUMENT_RE.test(text)) return true;
  if (!keywords.some((keyword) => text.includes(keyword))) return false;
  const rest = keywords.reduce(
    (value, keyword) => value.replaceAll(keyword, " "),
    text.replace(/（[^）]*）|\([^)]*\)/gu, ""),
  );
  return rest.replace(GENERIC_HEADING_RE, "") === "";
}

// template にあっても、文書のライフサイクルや文書品質を扱う節は引き続き数える。
// 型別の例外ではなく、全型に共通の文書運用の語を用いる。
// i18n-exempt: 型の見出しを読み取る語で、変えると採点の計算が変わる。
const DOCUMENT_OPERATIONS_RE =
  /見直し|改訂|廃止|変更管理|変更影響|確認事項|未決事項|承認|公開|文書.*(?:検証|検査|品質)|(?:検証|検査|品質).*文書/;

export function resolveBodyHeadings(metadata: Record<string, unknown>): string[] {
  const rulebookId = firstSpecdojoId(metadata.rulebook);
  const rulebookPath = rulebookId ? kataPath("rulebooks", rulebookId) : undefined;
  if (!rulebookPath) return [];
  try {
    const rulebook = parseMarkdown(readFileSync(rulebookPath, "utf8"), rulebookPath);
    const declaredTemplate = (rulebook.data.specdojo as Record<string, unknown>).template;
    // template を宣言しない型は、章立ての正本が rulebook の本文要件にある（PJR-GGN8）。
    // `template: not-needed` などは宣言に含めない。文書 ID は必ず `:` を含む。
    if (![declaredTemplate].flat().some((id) => typeof id === "string" && id.includes(":"))) {
      return requiredChapterHeadings(rulebook.body);
    }
    const templateId = firstSpecdojoId(declaredTemplate);
    const templatePath = templateId ? kataPath("templates", templateId) : undefined;
    if (!templatePath) return [];
    const template = parseMarkdown(readFileSync(templatePath, "utf8"), templatePath);
    let fence: string | undefined;
    return template.body.split(/\r?\n/).flatMap((line) => {
      const marker = line.match(FENCE_RE)?.[1][0];
      if (marker) {
        if (!fence) fence = marker;
        else if (fence === marker) fence = undefined;
        return [];
      }
      const heading = !fence ? line.match(HEADING_RE) : null;
      if (!heading || heading[1].length < 2 || DOCUMENT_OPERATIONS_RE.test(heading[2])) {
        return [];
      }
      return [normalizeHeading(heading[2])];
    });
  } catch {
    // 宣言した rulebook/template が無い・壊れている場合は従来の集計を保つ。
    return [];
  }
}

// chapterColumns は優先順。「章 | 章タイトル」のように番号の列を「章」と呼ぶ表があるため、
// 章名を明示する列を先に探す。
// i18n-exempt: 型の本文要件の表を読み取る語で、画面にも文書にも出さない。
const REQUIREMENTS_TABLE = {
  chapter: "本文要件",
  chapterColumns: ["章タイトル", "見出し", "章"],
  requiredColumns: ["必須", "必須・任意", "必須/任意"],
  requiredMarks: ["○", "必須"],
};

// rulebook の「本文要件」の章から、章名の列と必須の列を持つ表だけを読み、必須の行の章名を返す。
// 条件付き・任意の行と、文書の運用を扱う章は含めない。表の形が違う rulebook では何も返さず、
// 従来の集計を保つ。書き方を推測して読むと、章でない語を本体の章とみなすおそれがあるため。
function requiredChapterHeadings(rulebookBody: string): string[] {
  const chapters: string[] = [];
  let fence: string | undefined;
  let isRequirements = false;
  let columns: { chapter: number; required: number } | undefined;
  let isInTable = false;
  for (const line of rulebookBody.split(/\r?\n/)) {
    const marker = line.match(FENCE_RE)?.[1][0];
    if (marker) {
      if (!fence) fence = marker;
      else if (fence === marker) fence = undefined;
    }
    const heading = !fence && !marker ? line.match(HEADING_RE) : null;
    if (heading && heading[1].length <= 2) {
      isRequirements = normalizeHeading(heading[2]) === REQUIREMENTS_TABLE.chapter;
    }
    if (!isRequirements || fence || marker || !line.trim().startsWith("|")) {
      isInTable = false;
      continue;
    }
    const cells = line
      .trim()
      .split(/(?<!\\)\|/)
      .slice(1, -1)
      .map((cell) => cell.trim());
    if (!isInTable) {
      isInTable = true;
      const chapterColumn = REQUIREMENTS_TABLE.chapterColumns.find((name) => cells.includes(name));
      const required = cells.findIndex((cell) => REQUIREMENTS_TABLE.requiredColumns.includes(cell));
      columns =
        chapterColumn !== undefined && required >= 0
          ? { chapter: cells.indexOf(chapterColumn), required }
          : undefined;
      continue;
    }
    if (!columns || !REQUIREMENTS_TABLE.requiredMarks.includes(cells[columns.required])) continue;
    // 番号しか書かれていない行は、章名を読み取れず空になるため飛ばす。
    const chapter = normalizeHeading(cells[columns.chapter]);
    if (chapter && !DOCUMENT_OPERATIONS_RE.test(chapter)) chapters.push(chapter);
  }
  return chapters;
}

// 成果物が宣言した rulebook の sample を、id から解決する。sample の id はファイル名ベース
// （`specdojo:<name>-sample` → `docs/ja/specdojo/samples/<name>-sample.md`）であり、rulebook も
// 同じである。利用リポジトリに置いた kata を優先し、なければ package 同梱の kata を使う。
// 解決できない場合は比を求めない。
export function resolveDeclaredSamplePath(metadata: Record<string, unknown>): string | undefined {
  const direct = firstSpecdojoId(metadata.sample);
  if (direct) return kataPath("samples", direct);
  const rulebookId = firstSpecdojoId(metadata.rulebook);
  if (!rulebookId) return undefined;
  const rulebookPath = kataPath("rulebooks", rulebookId);
  if (!rulebookPath) return undefined;
  try {
    const rulebook = parseMarkdown(readFileSync(rulebookPath, "utf8"), rulebookPath);
    const sampleId = firstSpecdojoId((rulebook.data.specdojo as Record<string, unknown>).sample);
    return sampleId ? kataPath("samples", sampleId) : undefined;
  } catch {
    // 壊れた rulebook は rulebook 自身の grade と lint が扱う。大きさの指標は比を省いて続ける。
    return undefined;
  }
}

function firstSpecdojoId(value: unknown): string | undefined {
  const candidates = Array.isArray(value) ? value : [value];
  for (const candidate of candidates) {
    if (typeof candidate !== "string") continue;
    const match = candidate.trim().match(/^specdojo:([a-z0-9][a-z0-9-]*)$/);
    if (match) return match[1];
  }
  return undefined;
}

function kataPath(
  kind: "samples" | "rulebooks" | "templates",
  localId: string,
): string | undefined {
  return resolveSpecdojoPathIfExists(`docs/ja/specdojo/${kind}/${localId}.md`);
}

type SizeSample = { id: string; characters: number; items?: SizeItemTotals };

function readSizeSample(path: string): SizeSample | undefined {
  try {
    const sample = parseMarkdown(readFileSync(path, "utf8"), path);
    const id = (sample.data.specdojo as Record<string, unknown>).id;
    if (typeof id !== "string" || !id.trim()) return undefined;
    return {
      id: id.trim(),
      characters: countSizeCharacters(sample.body),
      items: measureSizeItems(sample.body),
    };
  } catch {
    return undefined;
  }
}

function round(value: number): number {
  return Math.round(value * 100) / 100;
}

// sample より項目の多い文書では、増えた項目の分を sample の文字数に足した値を比べる基準にする。
// 項目の数と、補正した基準・比・上限の文字数を残し、採点する人が理由を追えるようにする。
function itemMetrics(
  body: string,
  characters: number,
  sample: SizeSample,
  limit: GradeSizeThreshold | undefined,
): Partial<GradeSizeMetrics> {
  if (!sample.items) return {};
  const items = measureSizeItems(body);
  const base = sample.characters + sizeItemAllowance(items, sample.items, sample.characters);
  return {
    item_rows: items.rows.count,
    item_blocks: items.blocks.count,
    item_edges: items.edges.count,
    sample_item_rows: sample.items.rows.count,
    sample_item_blocks: sample.items.blocks.count,
    sample_item_edges: sample.items.edges.count,
    adjusted_sample_characters: base,
    adjusted_sample_ratio: round(characters / base),
    ...(limit
      ? {
          sample_limit_minor_characters: Math.round(base * limit.minor),
          sample_limit_major_characters: Math.round(base * limit.major),
        }
      : {}),
  };
}

export function measureSizeMetrics(opts: {
  body: string;
  limits?: GradeSizeLimits;
  sample?: SizeSample;
  previousCharacters?: number;
  bodyHeadings?: readonly string[];
}): GradeSizeMetrics {
  const characters = countSizeCharacters(opts.body);
  const operationsCharacters = measureOperationsCharacters(
    opts.body,
    opts.limits?.operations_headings ?? [],
    opts.bodyHeadings,
  );
  return {
    characters,
    ...(opts.sample && opts.sample.characters > 0
      ? {
          sample: opts.sample.id,
          sample_characters: opts.sample.characters,
          sample_ratio: round(characters / opts.sample.characters),
          ...itemMetrics(opts.body, characters, opts.sample, opts.limits?.sample_ratio),
        }
      : {}),
    ...(opts.previousCharacters !== undefined && opts.previousCharacters > 0
      ? {
          previous_characters: opts.previousCharacters,
          growth_ratio: round(characters / opts.previousCharacters),
        }
      : {}),
    ...(opts.limits?.operations_headings
      ? {
          operations_characters: operationsCharacters,
          operations_ratio: characters > 0 ? round(operationsCharacters / characters) : 0,
        }
      : {}),
  };
}

function exceeded(value: number, threshold: GradeSizeThreshold): "major" | "minor" | undefined {
  if (value >= threshold.major) return "major";
  if (value >= threshold.minor) return "minor";
  return undefined;
}

const totalItems = (metrics: GradeSizeMetrics, prefix: "" | "sample_"): number =>
  (metrics[`${prefix}item_rows`] ?? 0) +
  (metrics[`${prefix}item_blocks`] ?? 0) +
  (metrics[`${prefix}item_edges`] ?? 0);

const percent = (value: number): string => `${Math.round(value * 100)}%`;

// 上限を超えた指標を finding にする。どこを削れるかは機械では分からないため、message には
// 指標と、vp-arc-conciseness の判定で削れる箇所を確かめることだけを書く。
export function sizeLimitFindings(
  metrics: GradeSizeMetrics,
  limits: GradeSizeLimits | undefined,
  locale?: OutputLocale,
): GradeFindingInput[] {
  if (!limits) return [];
  const t = gradeTranslator(locale);
  const prefix = t("size.messagePrefix");
  const findings: GradeFindingInput[] = [];
  const sampleLimit = limits.sample_ratio;
  if (sampleLimit && metrics.sample_ratio !== undefined && metrics.sample_characters) {
    const base = metrics.adjusted_sample_characters ?? metrics.sample_characters;
    const ratio = metrics.adjusted_sample_ratio ?? metrics.sample_ratio;
    const severity = exceeded(ratio, sampleLimit);
    if (severity && metrics.characters - base >= (sampleLimit.min_characters ?? 0)) {
      const values = {
        sample: String(metrics.sample),
        ratio: metrics.sample_ratio,
        characters: metrics.characters.toLocaleString("en-US"),
        sampleCharacters: metrics.sample_characters.toLocaleString("en-US"),
        minor: sampleLimit.minor,
        major: sampleLimit.major,
      };
      findings.push({
        severity,
        line: 1,
        message: `${prefix} ${
          base > metrics.sample_characters
            ? t("size.sampleRatioAdjusted", {
                ...values,
                items: totalItems(metrics, ""),
                sampleItems: totalItems(metrics, "sample_"),
                adjustedCharacters: base.toLocaleString("en-US"),
                adjustedRatio: ratio,
              })
            : t("size.sampleRatio", values)
        }`,
      });
    }
  }
  const growthLimit = limits.growth_ratio;
  if (growthLimit && metrics.growth_ratio !== undefined && metrics.previous_characters) {
    const severity = exceeded(metrics.growth_ratio, growthLimit);
    if (
      severity &&
      metrics.characters - metrics.previous_characters >= (growthLimit.min_characters ?? 0)
    ) {
      findings.push({
        severity,
        line: 1,
        message: `${prefix} ${t("size.growthRatio", {
          previousCharacters: metrics.previous_characters.toLocaleString("en-US"),
          ratio: metrics.growth_ratio,
          characters: metrics.characters.toLocaleString("en-US"),
          minor: growthLimit.minor,
          major: growthLimit.major,
        })}`,
      });
    }
  }
  const operationsLimit = limits.operations_ratio;
  if (operationsLimit && metrics.operations_ratio !== undefined) {
    const severity = exceeded(metrics.operations_ratio, operationsLimit);
    if (severity && (metrics.operations_characters ?? 0) >= (operationsLimit.min_characters ?? 0)) {
      findings.push({
        severity,
        line: 1,
        message: `${prefix} ${t("size.operationsRatio", {
          ratio: percent(metrics.operations_ratio),
          characters: (metrics.operations_characters ?? 0).toLocaleString("en-US"),
          minor: percent(operationsLimit.minor),
          major: percent(operationsLimit.major),
        })}`,
      });
    }
  }
  return findings;
}

// 機械の指標の finding を vp-arc-conciseness の判定と組み合わせる。agent が削れる箇所を
// minor 以上の finding として示した場合だけ、指標の重大度で減点する。agent が削れる箇所を
// 示さなかった場合（上限を超えた分が判断に要る背景・制約・例外・完了条件である場合）は、
// 指標を note として記録するだけにし、長さだけでは減点しない。
export function combineSizeFindings<
  T extends { id: string; level: number; findings?: GradeFindingInput[] },
>(
  viewpoints: readonly T[],
  sizeFindings: readonly GradeFindingInput[],
  levelCap: (findings: readonly GradeFindingInput[]) => number,
): T[] {
  if (sizeFindings.length === 0) return [...viewpoints];
  return viewpoints.map((viewpoint) => {
    if (viewpoint.id !== SIZE_METRICS_VIEWPOINT) return viewpoint;
    const agentFindings = viewpoint.findings ?? [];
    const hasRemovable = agentFindings.some(
      (finding) => finding.severity !== "note" && !isSizeMetricMessage(finding.message),
    );
    const metricFindings = sizeFindings.map((finding) =>
      hasRemovable ? { ...finding } : { ...finding, severity: "note" as const },
    );
    const findings = [
      ...agentFindings.filter((finding) => !isSizeMetricMessage(finding.message)),
      ...metricFindings,
    ];
    return { ...viewpoint, findings, level: Math.min(viewpoint.level, levelCap(findings)) };
  });
}

// 前回の結果は別の言語の設定で記録されていることがあるため、どの言語の文も受け付ける。
export function isSizeMetricMessage(message: string): boolean {
  return OUTPUT_LOCALES.some((locale) =>
    message.startsWith(gradeTranslator(locale)("size.messagePrefix")),
  );
}

// grade plan と grade apply が同じ指標を使うための入口。YAML の文書は章の構造と sample の
// 対応がないため測らない。sample との比は成果物（deliverable）だけで求める。kata の rulebook も
// `sample` を宣言するが、rulebook と sample は役割が違い、大きさを比べても冗長さを示さない。
export function documentSizeMetrics(opts: {
  document: MarkdownDocument;
  target: GradeTarget;
  limits?: GradeSizeLimits;
  previous?: GradeResult;
  locale?: OutputLocale;
}): { metrics: GradeSizeMetrics; findings: GradeFindingInput[] } | undefined {
  if (opts.document.format === "yaml") return undefined;
  const metadata = isRecord(opts.document.data.specdojo) ? opts.document.data.specdojo : {};
  const samplePath =
    opts.target === "deliverable" ? resolveDeclaredSamplePath(metadata) : undefined;
  const metrics = measureSizeMetrics({
    body: opts.document.body,
    bodyHeadings: resolveBodyHeadings(metadata),
    limits: opts.limits,
    sample: samplePath ? readSizeSample(samplePath) : undefined,
    previousCharacters: opts.previous?.size_metrics?.characters,
  });
  return { metrics, findings: sizeLimitFindings(metrics, opts.limits, opts.locale) };
}
