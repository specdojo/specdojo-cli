import {
  levelCapForFindings,
  sanitizeCommentText,
  type GradeFindingInput,
  type GradeLevelCorrection,
  type GradeSeverity,
  type GradeTarget,
  type GradeViewpointInput,
} from "./core.js";
import type { GradeResult, StoredGradeFinding } from "./result.js";
import { isSizeMetricMessage } from "./size-metrics.js";
import { findQuoteLine } from "../shared/finding-location.js";

// 本文に残った目印を機械的に検査する観点。
export const PLACEHOLDER_VIEWPOINT = "vp-qe-config-validity";
// i18n-exempt: kata の旧い記録を読み取るための文。kata では英語の表を持つ前に使わなくなったため、
// 英語の記録はない。
const OBSOLETE_KATA_PLACEHOLDER_MESSAGE = "未解決の _TODO_ / _ASSUMPTION_ が残っています。";

// 前回と同じ文が多いときの警告の境目。2026-12-01〜21 の記録で、本文を直した後の再採点のうち
// 指摘が 5 件以上のものは 277 回あり、9 割以上が同じ文だったのは 56 回（8 割以上なら 96 回）。
// 件数の少ない採点は 1 件の再掲で割合が大きく動くため、対象にしない（PJR-BQXF）。
export const RESTATED_WARNING_MIN_FINDINGS = 5;
export const RESTATED_WARNING_RATIO = 0.9;

/**
 * 前回の結果のうち、採点者へ前回の指摘として示すもの。CLI が毎回付け直す機械の検査と大きさの
 * 指標の指摘は、示すと採点者が再掲してしまうため除く。旧い検査は kata の _ASSUMPTION_ も major に
 * しており、その文も kata では除く（_TODO_ は現在の検査が改めて指摘する）。
 */
export function previousAgentFindings(
  previous: GradeResult | undefined,
  target: GradeTarget,
): StoredGradeFinding[] {
  return (previous?.findings ?? []).filter(
    (finding) =>
      finding.rule !== PLACEHOLDER_VIEWPOINT &&
      !isSizeMetricMessage(finding.message) &&
      !(
        target === "kata" &&
        [finding.message, finding.message_ja].includes(OBSOLETE_KATA_PLACEHOLDER_MESSAGE)
      ),
  );
}

// agent が引用に付けがちな飾り（埋め込み本文の行番号、囲みの記号、末尾の省略記号）を外した候補。
// 本文にそのままあるものを優先するため、元の引用を先に試す。
// i18n-exempt: agent の出力の囲みの記号を読み取る形で、画面にも文書にも出さない。
function quoteCandidates(quote: string): string[] {
  const raw = quote.trim();
  const unnumbered = raw.replace(/^[0-9]+ \| /, "");
  const unwrapped = unnumbered.replace(/^(?:`(.*)`|"(.*)"|「(.*)」)$/, "$1$2$3").trim();
  const complete = unwrapped.replace(/(?:…|\.{3})$/, "").trim();
  return [...new Set([raw, unnumbered, unwrapped, complete])];
}

/** 引用がある行（0 始まり）と、本文と一致した形の引用。引用がないか本文になければ undefined。 */
export function locateFindingQuote(
  lines: readonly string[],
  finding: Pick<GradeFindingInput, "quote" | "line">,
): { index: number; quote: string } | undefined {
  if (!finding.quote?.trim()) return undefined;
  const declared = Math.min(lines.length, Math.max(1, finding.line ?? 1));
  for (const quote of quoteCandidates(finding.quote)) {
    const index = findQuoteLine(lines, quote, declared);
    if (index !== undefined) return { index, quote };
  }
  return undefined;
}

export type UngroundedFinding = {
  viewpoint: string;
  severity: GradeSeverity;
  message: string;
  reason: "no-quote" | "quote-not-found";
};

export type RestatedFindingCheck = {
  viewpoints: GradeViewpointInput[];
  levelCorrections: GradeLevelCorrection[];
  dropped: UngroundedFinding[];
  /** 今回の指摘のうち、前回と同じ文のもの。外したものを含む。 */
  restated: number;
  /** 外す前の、今回の指摘の件数。 */
  submitted: number;
};

// 外した指摘だけが level を下げていたなら、残った指摘の上限まで戻す。残った指摘がなければ、
// 「level 3 以下には指摘が要る」契約に合わせて 4 とする。
function levelAfterDrop(
  level: number,
  before: readonly GradeFindingInput[],
  kept: readonly GradeFindingInput[],
): number {
  if (kept.length === 0) return 4;
  return level >= levelCapForFindings(before) ? levelCapForFindings(kept) : level;
}

/**
 * 前回と同じ文の指摘のうち、今の本文からの引用で根拠を示せていないものを外す。
 * 行番号だけでは本文を読んだかを確かめられないため、根拠は引用で判定する。新しい指摘は変えない。
 */
export function dropUngroundedRestatements(opts: {
  previousFindings: readonly StoredGradeFinding[];
  viewpoints: readonly GradeViewpointInput[];
  levelCorrections: readonly GradeLevelCorrection[];
  lines: readonly string[];
}): RestatedFindingCheck {
  const previousMessages = new Set(
    opts.previousFindings
      .flatMap((finding) => [finding.message, finding.message_ja])
      .filter((message): message is string => typeof message === "string")
      .map((message) => sanitizeCommentText(message)),
  );
  const dropped: UngroundedFinding[] = [];
  const changedViewpoints = new Set<string>();
  let restated = 0;
  let submitted = 0;
  const viewpoints = opts.viewpoints.map((viewpoint) => {
    const findings = viewpoint.findings ?? [];
    submitted += findings.length;
    const kept = findings.filter((finding) => {
      if (!previousMessages.has(sanitizeCommentText(finding.message))) return true;
      restated += 1;
      if (locateFindingQuote(opts.lines, finding)) return true;
      dropped.push({
        viewpoint: viewpoint.id,
        severity: finding.severity,
        message: finding.message,
        reason: finding.quote?.trim() ? "quote-not-found" : "no-quote",
      });
      return false;
    });
    if (kept.length === findings.length) return viewpoint;
    changedViewpoints.add(viewpoint.id);
    return {
      ...viewpoint,
      findings: kept,
      level: levelAfterDrop(viewpoint.level, findings, kept),
    };
  });
  return {
    viewpoints,
    levelCorrections: opts.levelCorrections.filter(
      (correction) => !changedViewpoints.has(correction.viewpoint),
    ),
    dropped,
    restated,
    submitted,
  };
}

/** 外した指摘と、前回と同じ文の多さを、採点した人へ伝える文。伝えることがなければ空。 */
export function restatedFindingNotes(
  check: Pick<RestatedFindingCheck, "dropped" | "restated" | "submitted">,
  isBodyChanged: boolean,
): string[] {
  const notes = check.dropped.map(
    (finding) =>
      `dropped a previous finding (${finding.viewpoint}, ${finding.severity}, ${finding.reason}): ${JSON.stringify(finding.message)}`,
  );
  if (check.dropped.length > 0) {
    notes.push(
      `dropped ${check.dropped.length} of ${check.restated} restated previous findings without a quote found in the document; the score no longer counts them`,
    );
  }
  if (
    check.submitted >= RESTATED_WARNING_MIN_FINDINGS &&
    check.restated / check.submitted >= RESTATED_WARNING_RATIO
  ) {
    notes.push(
      `${check.restated} of ${check.submitted} findings repeat the previous wording (the document ${isBodyChanged ? "changed" : "did not change"} since the previous grade); check them against the document, or grade again with --without-previous-findings or another grader`,
    );
  }
  return notes;
}
