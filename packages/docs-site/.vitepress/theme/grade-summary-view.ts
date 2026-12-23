// 本文の前に出す grade の要約の、組み立て側（grade-records.ts）と表示側（GradeSummary.vue）で
// 共有する形と文言。ブラウザーでも動くため、Node.js の API を使わない。

export type GradeSummaryLocale = "ja" | "en";

// 重い順。指摘の並びもこの順にする。
export const GRADE_SEVERITIES = ["blocker", "major", "minor", "note"] as const;
export type GradeSeverity = (typeof GRADE_SEVERITIES)[number];

export type GradeSummaryFinding = {
  severity: GradeSeverity;
  rule?: string;
  // 今のファイルの行番号（Frontmatter を含む）。今の本文に見つからない指摘には付けない。
  line?: number;
  // 該当箇所を含む章の見出し。
  section?: string;
  // 該当箇所の今の文。isGone の指摘では、採点の時点の文。
  anchor?: string;
  // 採点の後に変わり、今の本文に見つからない。
  isGone?: boolean;
  // 表示する言語に合わせて選び終えた説明。
  message: string;
};

export type GradeSummary = {
  locale: GradeSummaryLocale;
  verdict: string;
  score: number;
  findingCount: number;
  gradedAt: string;
  gradedBy: string;
  changedAfterGrading: boolean;
  // 前回の指摘の根拠が消え、直ったか確かめられていない観点。無ければ付けない。
  recheck?: { viewpoints: string[]; command: string };
  findings: GradeSummaryFinding[];
};

export type GradeSummaryLabels = {
  changed: string;
  line: string;
  location: string;
  gone: string;
  gradedText: string;
  recheck: string;
};

const LABELS: Record<GradeSummaryLocale, GradeSummaryLabels> = {
  ja: {
    changed: "採点後に変更あり",
    line: "行",
    location: "該当箇所",
    gone: "採点の後に変わった箇所",
    gradedText: "採点時の文",
    recheck: "要再確認",
  },
  en: {
    changed: "Changed after grading",
    line: "Line",
    location: "Location",
    gone: "This passage changed after grading",
    gradedText: "Text when graded",
    recheck: "Recheck needed",
  },
};

export function gradeSummaryLabels(locale: GradeSummaryLocale): GradeSummaryLabels {
  return LABELS[locale];
}

// 指摘の場所を示す 1 行。示せる場所が無い指摘では undefined。
export function gradeFindingLocationText(
  finding: GradeSummaryFinding,
  labels: GradeSummaryLabels,
): string | undefined {
  if (finding.isGone) {
    return finding.anchor ? `${labels.gradedText}: ${finding.anchor}` : undefined;
  }
  const parts = [finding.section, finding.anchor].filter(Boolean);
  return parts.length > 0 ? `${labels.location}: ${parts.join(" › ")}` : undefined;
}

// VitePress は pageData を Vue の SFC の <script> の中へ JSON で埋め込むため、指摘の文に
// `</script>` があると SFC がそこで切れて組み立てが失敗する。`<` を含まない JSON の文字列にして渡す。
export function encodeGradeSummary(summary: GradeSummary): string {
  return JSON.stringify(summary).replace(/</g, "\\u003c");
}

export function decodeGradeSummary(encoded: unknown): GradeSummary | undefined {
  return typeof encoded === "string" ? (JSON.parse(encoded) as GradeSummary) : undefined;
}
