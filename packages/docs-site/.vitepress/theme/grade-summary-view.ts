// 本文の前に出す grade の要約の、組み立て側（grade-records.ts）と表示側（GradeSummary.vue）で
// 共有する形と文言。ブラウザーでも動くため、Node.js の API を使わない。

export type GradeSummaryLocale = "ja" | "en";

// 重い順。指摘の並びもこの順にする。
export const GRADE_SEVERITIES = ["blocker", "major", "minor", "note"] as const;
export type GradeSeverity = (typeof GRADE_SEVERITIES)[number];

export type GradeSummaryFinding = {
  severity: GradeSeverity;
  rule?: string;
  line?: number;
  anchor?: string;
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
  findings: GradeSummaryFinding[];
};

export type GradeSummaryLabels = {
  changed: string;
  line: string;
  anchor: string;
};

const LABELS: Record<GradeSummaryLocale, GradeSummaryLabels> = {
  ja: { changed: "採点後に変更あり", line: "行", anchor: "該当箇所" },
  en: { changed: "Changed after grading", line: "Line", anchor: "Location" },
};

export function gradeSummaryLabels(locale: GradeSummaryLocale): GradeSummaryLabels {
  return LABELS[locale];
}

// VitePress は pageData を Vue の SFC の <script> の中へ JSON で埋め込むため、指摘の文に
// `</script>` があると SFC がそこで切れて組み立てが失敗する。`<` を含まない JSON の文字列にして渡す。
export function encodeGradeSummary(summary: GradeSummary): string {
  return JSON.stringify(summary).replace(/</g, "\\u003c");
}

export function decodeGradeSummary(encoded: unknown): GradeSummary | undefined {
  return typeof encoded === "string" ? (JSON.parse(encoded) as GradeSummary) : undefined;
}
