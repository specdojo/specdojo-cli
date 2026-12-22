// review の result に runner が書く判定。job run の review と register の統合後 review が共有する。
// result の見出しは雛形（日本語）か runner が描いたときの言語で残るため、どの言語でも読む。
import { OUTPUT_LOCALES, type OutputLocale } from "../shared/output-locale.js";
import { execMessagePattern, execTranslator, type ExecTranslator } from "./messages/index.js";
import { stripLeadingListMarker } from "./result-reporter-body.js";

export type ReviewResultSubject = "job" | "post";

const SCAFFOLD_HEADINGS = [
  "result.gradeCheck",
  "result.rationale",
  "result.improvements",
  "result.approachCheck",
] as const;

// i18n-exempt: 日本語版だけの result の雛形に残る記入の案内を読み取る形。出力しない。
const SCAFFOLD_PLACEHOLDERS = {
  gradeCheck: /_TODO_: 評価結果サイドカー[^\n]*/u,
  rationale: /_TODO_: 変更内容[^\n]*/u,
  improvements: /_TODO_: 未充足事項[^\n]*/u,
  approach: /_TODO_: `approach`[^\n]*/u,
  verdict: /- verdict: _TODO_（[^\n]*）/u,
};

const RATIONALE_SECTION = new RegExp(
  `## 2\\. ${execMessagePattern("result.rationale")}\\s*\\n([\\s\\S]*?)(?=\\n## 3\\.)`,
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

/** Text of the rationale section on one line; empty when the section is missing or empty. */
export function reviewRationaleText(content: string): string {
  return (RATIONALE_SECTION.exec(content)?.[1] ?? "")
    .split("\n")
    .map((line) => line.replace(/^\s*-\s*/u, "").trim())
    .filter(Boolean)
    .join(" ");
}
