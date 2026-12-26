import {
  SEVERITY_LEVEL_CAP,
  agentViewpoints,
  gradedViewpoints,
  levelCapForFindings,
  sanitizeCommentText,
  type GradeFindingInput,
  type GradeLevelCorrection,
  type GradeSeverity,
  type GradeTarget,
  type GradeVerdict,
  type GradeViewpointInput,
} from "./core.js";
import type {
  GradeResult,
  StoredGradeFinding,
  StoredGradeRecheck,
  StoredUngroundedReason,
} from "./result.js";
import { isSizeMetricMessage } from "./size-metrics.js";
import type { ReviewViewpointsDoc } from "../review/types.js";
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

export type PreviousFindings = {
  /** 採点者へ前回の指摘として示すもの。 */
  agent: StoredGradeFinding[];
  /** 今の文書に適用しない観点の指摘。示さず、今回の指摘とも照合しない。 */
  notApplicable: StoredGradeFinding[];
};

/**
 * 前回の結果を、採点者へ前回の指摘として示すものと、観点が適用外のため除くものに分ける。CLI が
 * 毎回付け直す機械の検査と大きさの指標の指摘は、示すと採点者が再掲してしまうため、どちらにも
 * 入れない。旧い検査は kata の _ASSUMPTION_ も major にしており、その文も kata では除く（_TODO_ は
 * 現在の検査が改めて指摘する）。
 * 示す観点は、応答の検査が受け付ける観点（agentViewpoints）に限る。ほかの観点の指摘を示すと、
 * 採点者がその観点でも答え、応答全体が拒否される（PJR-FCG1）。
 */
export function previousAgentFindings(opts: {
  previous: GradeResult | undefined;
  target: GradeTarget;
  viewpoints: ReviewViewpointsDoc;
  metadata: Record<string, unknown>;
}): PreviousFindings {
  const { target, viewpoints, metadata } = opts;
  const agentIds = new Set(agentViewpoints(viewpoints, target, metadata).map(({ id }) => id));
  const gradedIds = new Set(gradedViewpoints(viewpoints, target, metadata).map(({ id }) => id));
  const candidates = (opts.previous?.findings ?? []).filter(
    (finding) =>
      finding.rule !== PLACEHOLDER_VIEWPOINT &&
      !isSizeMetricMessage(finding.message) &&
      !(
        target === "kata" &&
        [finding.message, finding.message_ja].includes(OBSOLETE_KATA_PLACEHOLDER_MESSAGE)
      ),
  );
  return {
    agent: candidates.filter((finding) => agentIds.has(finding.rule)),
    notApplicable: candidates.filter((finding) => !gradedIds.has(finding.rule)),
  };
}

/** 観点が適用外のため除いた前回の指摘を、採点した人へ伝える文。 */
export function notApplicableFindingNotes(findings: readonly StoredGradeFinding[]): string[] {
  return findings.map(
    (finding) =>
      `left out a previous finding (${finding.rule}, ${finding.severity}, viewpoint-not-applicable): ${JSON.stringify(finding.message)}`,
  );
}

/** 指摘の、観点ごとの件数。 */
export function countByViewpoint(findings: readonly StoredGradeFinding[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const { rule } of findings) counts[rule] = (counts[rule] ?? 0) + 1;
  return counts;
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
  reason: StoredUngroundedReason;
};

export type RestatedFindingCheck = {
  viewpoints: GradeViewpointInput[];
  levelCorrections: GradeLevelCorrection[];
  dropped: UngroundedFinding[];
  /** 指摘がすべて外れた観点と、残った指摘より重い指摘が外れた観点。 */
  recheck: StoredGradeRecheck[];
  /** 今回の指摘のうち、前回と同じ文のもの。外したものを含む。 */
  restated: number;
  /** 外す前の、今回の指摘の件数。 */
  submitted: number;
};

// 外した指摘だけが level を下げていたなら、残った指摘の上限まで戻す。
function levelAfterDrop(
  level: number,
  before: readonly GradeFindingInput[],
  kept: readonly GradeFindingInput[],
): number {
  return level >= levelCapForFindings(before) ? levelCapForFindings(kept) : level;
}

function heavierSeverity(a: GradeSeverity, b: GradeSeverity | undefined): GradeSeverity {
  return b !== undefined && SEVERITY_LEVEL_CAP[b] < SEVERITY_LEVEL_CAP[a] ? b : a;
}

/**
 * 前回と同じ文の指摘のうち、今の本文からの引用で根拠を示せていないものを外す。
 * 行番号だけでは本文を読んだかを確かめられないため、根拠は引用で判定する。新しい指摘は変えない。
 * 指摘がすべて外れた観点と、残った指摘より重い指摘が外れた観点は、根拠が消えただけで直ったとは
 * 言えないため、level を保って recheck に残す。
 */
export function dropUngroundedRestatements(opts: {
  previousFindings: readonly StoredGradeFinding[];
  viewpoints: readonly GradeViewpointInput[];
  levelCorrections: readonly GradeLevelCorrection[];
  lines: readonly string[];
}): RestatedFindingCheck {
  // 前回の文ごとの、最も重い severity。
  const previousSeverities = new Map<string, GradeSeverity>();
  for (const finding of opts.previousFindings) {
    for (const text of [finding.message, finding.message_ja]) {
      if (typeof text !== "string") continue;
      const message = sanitizeCommentText(text);
      previousSeverities.set(
        message,
        heavierSeverity(finding.severity, previousSeverities.get(message)),
      );
    }
  }
  const recheck: StoredGradeRecheck[] = [];
  const dropped: UngroundedFinding[] = [];
  const changedViewpoints = new Set<string>();
  let restated = 0;
  let submitted = 0;
  const viewpoints = opts.viewpoints.map((viewpoint) => {
    const findings = viewpoint.findings ?? [];
    submitted += findings.length;
    const lost: StoredGradeRecheck["findings"] = [];
    const kept = findings.filter((finding) => {
      const message = sanitizeCommentText(finding.message);
      if (!previousSeverities.has(message)) return true;
      restated += 1;
      if (locateFindingQuote(opts.lines, finding)) return true;
      const reason = finding.quote?.trim() ? "quote-not-found" : "no-quote";
      dropped.push({
        viewpoint: viewpoint.id,
        severity: finding.severity,
        message: finding.message,
        reason,
      });
      // 根拠のある再掲と同じく、前回より軽い severity にはしない。
      const severity = heavierSeverity(finding.severity, previousSeverities.get(message));
      lost.push({ severity, reason, message });
      return false;
    });
    if (kept.length === findings.length) return viewpoint;
    changedViewpoints.add(viewpoint.id);
    const lostCap = levelCapForFindings(lost);
    if (kept.length === 0 || lostCap < levelCapForFindings(kept)) {
      const level = Math.min(viewpoint.level, lostCap);
      recheck.push({ viewpoint: viewpoint.id, level, findings: lost });
      return { ...viewpoint, findings: kept, level };
    }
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
    recheck,
    restated,
    submitted,
  };
}

/**
 * 今回の要再確認に、前回から残るものを合わせる。前回の指摘を示した採点は独立した確かめにならない
 * ため、示さない採点（`shownCount` が 0）が済むまで残す。評価しなくなった観点の分は残さない。
 */
export function mergeRecheck(opts: {
  previous: readonly StoredGradeRecheck[] | undefined;
  current: readonly StoredGradeRecheck[];
  shownCount: number;
  viewpointIds: ReadonlySet<string>;
}): StoredGradeRecheck[] {
  if (opts.shownCount === 0) return [];
  const merged = new Map(opts.current.map((entry) => [entry.viewpoint, entry]));
  for (const entry of opts.previous ?? []) {
    if (!opts.viewpointIds.has(entry.viewpoint)) continue;
    const current = merged.get(entry.viewpoint);
    const known = new Set(current?.findings.map((finding) => finding.message));
    merged.set(entry.viewpoint, {
      viewpoint: entry.viewpoint,
      level: Math.min(entry.level, current?.level ?? entry.level),
      findings: [
        ...(current?.findings ?? []),
        ...entry.findings.filter((finding) => !known.has(finding.message)),
      ],
    });
  }
  return [...merged.values()];
}

/** 要再確認の観点の level を、外す前の値より上げない。 */
export function holdRecheckLevels(
  viewpoints: readonly GradeViewpointInput[],
  recheck: readonly StoredGradeRecheck[],
): GradeViewpointInput[] {
  const levels = new Map(recheck.map((entry) => [entry.viewpoint, entry.level]));
  return viewpoints.map((viewpoint) => ({
    ...viewpoint,
    level: Math.min(viewpoint.level, levels.get(viewpoint.id) ?? viewpoint.level),
  }));
}

/** 外した指摘が残っていた場合より、verdict を良くしない。 */
export function holdRecheckVerdict(
  verdict: GradeVerdict,
  recheck: readonly StoredGradeRecheck[],
): GradeVerdict {
  const severities = new Set(
    recheck.flatMap((entry) => entry.findings.map((finding) => finding.severity)),
  );
  if (severities.has("blocker")) return "fail";
  return severities.has("major") && verdict === "pass" ? "needs-work" : verdict;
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
      `dropped ${check.dropped.length} of ${check.restated} restated previous findings without a quote found in the document; they are not counted as findings`,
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
