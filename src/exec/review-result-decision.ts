// review の result に runner が書く判定。job run の review と register の統合後 review が共有する。
// result の見出しは雛形か runner が描いたときの言語で残るため、どの言語でも読む。
import { OUTPUT_LOCALES, type OutputLocale } from "../shared/output-locale.js";
import {
  execMessagePattern,
  execTranslator,
  type ExecMessageKey,
  type ExecTranslator,
} from "./messages/index.js";
import { stripLeadingListMarker } from "./result-reporter-body.js";

export type ReviewResultSubject = "job" | "post";

const SCAFFOLD_HEADINGS = [
  "result.gradeCheck",
  "result.rationale",
  "result.improvements",
  "result.approachCheck",
] as const;

// 雛形に残る記入の案内。雛形は `output_locale` で選ばれるため、どの言語の案内でも読む。
function todoLine(key: ExecMessageKey): RegExp {
  return new RegExp(`_TODO_: ${execMessagePattern(key)}[^\\n]*`, "u");
}

const SCAFFOLD_PLACEHOLDERS = {
  gradeCheck: todoLine("result.todo.gradeCheck"),
  rationale: todoLine("result.todo.rationale"),
  improvements: todoLine("result.todo.improvements"),
  approach: todoLine("result.todo.approachCheck"),
  // i18n-exempt: 雛形の選択肢を囲む括弧の記号を読み取る形。両方の言語の括弧を受ける。
  verdict: /- verdict: _TODO_(?:（[^\n]*）| \([^\n]*\))/u,
};

const RATIONALE_SECTION = new RegExp(
  `## 2\\. ${execMessagePattern("result.rationale")}\\s*\\n([\\s\\S]*?)(?=\\n## 3\\.)`,
  "u",
);
const IMPROVEMENTS_SECTION = new RegExp(
  `## 3\\. ${execMessagePattern("result.improvements")}\\s*\\n([\\s\\S]*?)(?=\\n## 4\\.|$(?![\\s\\S]))`,
  "u",
);
const APPROACH_CHECK_HEADING = new RegExp(
  `\\n(## 4\\. ${execMessagePattern("result.approachCheck")})`,
  "u",
);
const VERDICT_LINE =
  /^- verdict:\s*(?:complete|complete-with-findings|incomplete|grade-stale|grade-unavailable|changed-during-review)\s*$/mu;

function singleLine(text: string): string {
  return text.replace(/\s+/gu, " ").trim();
}

function translateHeadings(content: string, t: ExecTranslator): string {
  return SCAFFOLD_HEADINGS.reduce(
    (text, key, index) =>
      text.replace(
        new RegExp(`^## ${index + 1}\\. ${execMessagePattern(key)}[ \\t]*$`, "mu"),
        () => `## ${index + 1}. ${t(key)}`,
      ),
    content,
  );
}

/** Fills the scaffolded review result when the review itself could not be completed. */
export function failedReviewResultContent(
  content: string,
  reason: string,
  subject: ReviewResultSubject,
  locale?: OutputLocale,
): string {
  const t = execTranslator(locale);
  const safeReason = singleLine(reason);
  const improvement = stripLeadingListMarker(safeReason) || t("common.noReason");
  return translateHeadings(content, t)
    .replace(SCAFFOLD_PLACEHOLDERS.gradeCheck, () =>
      t(`review.${subject}.failed`, { reason: safeReason }),
    )
    .replace(SCAFFOLD_PLACEHOLDERS.rationale, () => `- ${t(`review.${subject}.rationale`)}`)
    .replace(SCAFFOLD_PLACEHOLDERS.improvements, () => `- ${improvement}`)
    .replace(SCAFFOLD_PLACEHOLDERS.approach, () => t(`review.${subject}.output`))
    .replace(SCAFFOLD_PLACEHOLDERS.verdict, "- verdict: incomplete");
}

/** Replaces the verdict and records why the runner decided it, once per reason. */
export function overriddenReviewResultContent(
  content: string,
  verdict: string,
  reason: string,
  locale?: OutputLocale,
): string {
  const updated = content.replace(VERDICT_LINE, () => `- verdict: ${verdict}`);
  const note = (language?: OutputLocale): string =>
    `- ${execTranslator(language)("review.runnerDecision", { reason: singleLine(reason) })}`;
  if (OUTPUT_LOCALES.some((language) => updated.includes(note(language)))) return updated;
  return updated.replace(
    APPROACH_CHECK_HEADING,
    (_, heading: string) => `\n${note(locale)}\n\n${heading}`,
  );
}

function sectionText(section: RegExp, content: string): string {
  return (section.exec(content)?.[1] ?? "")
    .split("\n")
    .map((line) => line.replace(/^\s*-\s*/u, "").trim())
    .filter(Boolean)
    .join(" ");
}

/** Text of the rationale section on one line; empty when the section is missing or empty. */
export function reviewRationaleText(content: string): string {
  return sectionText(RATIONALE_SECTION, content);
}

/**
 * Text of the unmet items and improvement instructions on one line; empty when the section is
 * missing, empty, or still holds the scaffold placeholder.
 */
export function reviewImprovementsText(content: string): string {
  const text = sectionText(IMPROVEMENTS_SECTION, content);
  return text.startsWith("_TODO_") ? "" : text;
}
