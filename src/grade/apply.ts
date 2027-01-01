import { schemaModelineRef } from "../shared/schema-modeline.js";
import { existsSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { resolveRecordPath, toRecordPath } from "./record-root.js";
import { dump } from "../shared/yaml.js";
import { formatWithPrettier } from "../shared/markdown-format.js";
import { extractJsonText } from "../shared/agent-response.js";
import {
  CRITERION_ID_RE,
  CRITERION_STATUSES,
  DONE_CRITERIA_SCHEMA,
  SEVERITY_LEVEL_CAP,
  agentViewpoints,
  correctViewpointLevels,
  isRecord,
  levelCapForFindings,
  parseGradeDocument,
  preserveStoredFindingSeverities,
  sanitizeCommentText,
  type GradeCriterionInput,
  type GradeCriterionStatus,
  type GradeDoneCriteriaDetail,
  type GradeDoneCriterion,
  type GradeExecutorAnalysis,
  type GradeFindingInput,
  type GradeSeverity,
  type GradeSubmission,
  type GradeTarget,
  type GradeValidationIssue,
  type GradeViewpointInput,
} from "./core.js";
import type { GradeEditorMatch } from "./editor.js";
import { applicableDoneCriteria, deterministicResults, gradePlanFilename } from "./plan.js";
import {
  gradeContentHash,
  gradeContentMatches,
  gradeResultPathForDocument,
  gradeDocumentId,
  gradeRecheckCommand,
  gradeRecheckSummary,
  readGradeResult,
  writeGradeResult,
  type GradeResult,
  type StoredGradeFinding,
} from "./result.js";
import {
  gradeMarkdownDocument,
  resolveGradeReferenceId,
  scoreDocument,
  summarizeDoneCriteria,
} from "./markdown.js";
import {
  assertRubric,
  createGradeSourceContext,
  gradeSourceHashes,
  sourceCatalogEntry,
  type GradeSourceContext,
  repoRelativePath,
  resolveSafeMarkdownPath,
  resolveSafeRepositoryPath,
  workingRelativePath,
} from "./targets.js";
import type { ReviewViewpointsDoc } from "../review/types.js";
import type { OutputLocale } from "../shared/output-locale.js";
import { specdojoRootDir } from "../shared/specdojo-config.js";
import { buildEvidenceBaseline } from "../shared/evidence-baseline.js";
import type { EvidenceBaseline } from "../shared/grade-result.js";
import { repoResolverContextForProject } from "../shared/repo-resolver.js";
import { findingCause, isFindingCause } from "../shared/finding-cause.js";
import { nearestContentLine } from "../shared/finding-location.js";
import {
  countByViewpoint,
  dropUngroundedRestatements,
  holdRecheckLevels,
  holdRecheckVerdict,
  locateFindingQuote,
  mergeRecheck,
  notApplicableFindingNotes,
  previousAgentFindings,
  restatedFindingNotes,
} from "./previous-findings.js";
import { scanDecisionMarkers } from "./pending-markers.js";
import { combineSizeFindings, documentSizeMetrics } from "./size-metrics.js";
import {
  pathBasedDetailId,
  resolveDoneCriteriaDetail,
  supersededGradeResultPaths,
} from "./superseded-records.js";

export function normalizeGradeExecutorLine(line: string): string {
  let normalized = line.replace(/^\s*(?:>\s*)*(?:[-*+]\s+)?/, "");
  const wrappedMarker = normalized.match(
    /^\*\*(\[(?:END )?(?:VIEWPOINT[^\]]*|DONE_CRITERIA)\])\*\*\s*$/,
  );
  if (wrappedMarker) return wrappedMarker[1];
  const wrappedLevel = normalized.match(/^\*\*(LEVEL:\s*[0-4])\*\*\s*$/);
  if (wrappedLevel) return wrappedLevel[1];
  normalized = normalized.replace(
    /^\*\*(LEVEL|CAUSE|QUOTE|FINDING(?:\s+[a-z]+)?(?:\s+line=[0-9]+)?|DC-[0-9]{3,})(:?)\*\*(:?)/,
    (_match, head: string, innerColon: string, outerColon: string) =>
      `${head}${innerColon}${outerColon}`,
  );
  return normalized;
}

// 行頭で severity と行番号・本文を申告しているが、決まった形でない FINDING（`Finding major line=3:`、
// `[FINDING] major: ...` など）。読み飛ばすと指摘が黙って消えるため、書き直しを求める。
// i18n-exempt: agent の出力を読み取る形。全角のコロンも受け付ける。
const MISWRITTEN_FINDING_RE =
  /^[\s[(*_`#]*finding[\s\])*_`:([-]+(?:blocker|major|minor|note)[\s\])*_`]*(?:line\s*[=:]|[:：])/i;

export function parseGradeExecutorAnalysis(raw: string): GradeExecutorAnalysis {
  const viewpoints: GradeViewpointInput[] = [];
  let doneCriteria: GradeCriterionInput[] | undefined;
  let inDoneCriteria = false;
  let current:
    | {
        id: string;
        level?: number;
        findings: GradeFindingInput[];
      }
    | undefined;

  for (const [lineIndex, rawLine] of raw.split(/\r?\n/).entries()) {
    const line = normalizeGradeExecutorLine(rawLine);
    if (/^\[DONE_CRITERIA\]\s*$/.test(line)) {
      if (current) throw new Error(`line ${lineIndex + 1}: DONE_CRITERIA inside VIEWPOINT`);
      if (doneCriteria !== undefined) {
        throw new Error(`line ${lineIndex + 1}: duplicate DONE_CRITERIA block`);
      }
      doneCriteria = [];
      inDoneCriteria = true;
      continue;
    }
    if (/^\[END DONE_CRITERIA\]\s*$/.test(line)) {
      if (!inDoneCriteria) {
        throw new Error(`line ${lineIndex + 1}: unexpected END DONE_CRITERIA marker`);
      }
      inDoneCriteria = false;
      continue;
    }
    if (inDoneCriteria) {
      if (line.trim() === "") continue;
      // i18n-exempt: agent の出力を読み取る形。全角のコロンも受け付ける。
      const criterion = line.match(
        /^(DC-[0-9]{3,}):\s*(satisfied|unsatisfied)(?:\s*[:：]\s*(\S.*?))?\s*$/,
      );
      if (!criterion) {
        throw new Error(`line ${lineIndex + 1}: malformed DONE_CRITERIA entry`);
      }
      doneCriteria!.push({
        id: criterion[1],
        status: criterion[2] as GradeCriterionStatus,
        ...(criterion[3] ? { reason: criterion[3].trim() } : {}),
      });
      continue;
    }
    const start = line.match(/^\[VIEWPOINT ([A-Za-z0-9][A-Za-z0-9._-]*)\]\s*$/);
    if (start) {
      if (current) {
        throw new Error(`line ${lineIndex + 1}: nested VIEWPOINT marker`);
      }
      current = { id: start[1], findings: [] };
      continue;
    }
    if (/^\[END VIEWPOINT\]\s*$/.test(line)) {
      if (!current) throw new Error(`line ${lineIndex + 1}: unexpected END VIEWPOINT marker`);
      if (current.level === undefined) {
        throw new Error(`viewpoint ${current.id}: LEVEL is required`);
      }
      viewpoints.push({ id: current.id, level: current.level, findings: current.findings });
      current = undefined;
      continue;
    }
    if (!current) continue;

    const causeLine = line.match(/^CAUSE:\s*(.*)$/);
    if (causeLine) {
      const finding = current.findings.at(-1);
      if (!finding || finding.cause !== undefined) {
        throw new Error(`line ${lineIndex + 1}: CAUSE requires a preceding FINDING without cause`);
      }
      const cause: unknown = JSON.parse(causeLine[1]);
      if (!isFindingCause(cause)) throw new Error(`line ${lineIndex + 1}: invalid finding cause`);
      finding.cause = cause;
      continue;
    }
    // 引用は場所の手がかりにすぎないため、書き方の誤りで評価全体を拒否せず、読めるものだけを使う。
    const quote = line.match(/^QUOTE:\s*(\S.*?)\s*$/);
    if (quote) {
      const finding = current.findings.at(-1);
      if (finding && finding.quote === undefined) finding.quote = quote[1];
      continue;
    }
    const level = line.match(/^LEVEL:\s*([0-4])\s*$/);
    if (level) {
      if (current.level !== undefined) {
        throw new Error(`line ${lineIndex + 1}: duplicate LEVEL for ${current.id}`);
      }
      current.level = Number(level[1]);
      continue;
    }
    if (/^LEVEL\s*:/.test(line)) {
      throw new Error(`line ${lineIndex + 1}: malformed LEVEL for ${current.id}`);
    }
    const finding = line.match(
      /^FINDING\s+(blocker|major|minor|note)(?:\s+line=([1-9][0-9]*))?:\s*(\S.*)\s*$/,
    );
    if (finding) {
      current.findings.push({
        severity: finding[1] as GradeSeverity,
        ...(finding[2] ? { line: Number(finding[2]) } : {}),
        message: finding[3].trim(),
      });
      continue;
    }
    if (/^FINDING(?:\s|:)/.test(line) || MISWRITTEN_FINDING_RE.test(line)) {
      throw new Error(`line ${lineIndex + 1}: malformed FINDING for ${current.id}`);
    }
  }

  if (current) throw new Error(`viewpoint ${current.id}: END VIEWPOINT marker is required`);
  if (inDoneCriteria) throw new Error("END DONE_CRITERIA marker is required");
  if (viewpoints.length === 0) throw new Error("No VIEWPOINT markers found in executor analysis");
  return { viewpoints, ...(doneCriteria !== undefined ? { doneCriteria } : {}) };
}

// i18n-exempt: agent の出力の句読点を読み取る形で、画面にも文書にも出さない。
function normalizeFindingMessageForFidelity(message: string): string {
  return message
    .normalize("NFC")
    .replace(/[、，]/gu, ",")
    .replace(/[。．]/gu, ".")
    .replace(/！/gu, "!")
    .replace(/？/gu, "?")
    .replace(/：/gu, ":")
    .replace(/；/gu, ";")
    .replace(/\s+/gu, " ")
    .trim()
    .replace(/\s*([,.;:!?])\s*/gu, "$1");
}

function findingFidelityKey(finding: GradeFindingInput): string {
  return JSON.stringify({
    severity: finding.severity,
    line: finding.line ?? null,
    quote: finding.quote ?? null,
    message: normalizeFindingMessageForFidelity(finding.message),
    cause: finding.cause === undefined ? null : findingCause(finding),
  });
}

function unmatchedFindings(
  declared: readonly GradeFindingInput[],
  reported: readonly GradeFindingInput[],
): { declared: GradeFindingInput[]; reported: GradeFindingInput[] } {
  const remainingReported = reported.map((finding) => ({
    finding,
    matched: false,
  }));
  const unmatchedDeclared: GradeFindingInput[] = [];
  for (const finding of declared) {
    const key = findingFidelityKey(finding);
    const match = remainingReported.find(
      (candidate) => !candidate.matched && findingFidelityKey(candidate.finding) === key,
    );
    if (match) match.matched = true;
    else unmatchedDeclared.push(finding);
  }
  return {
    declared: unmatchedDeclared,
    reported: remainingReported
      .filter((candidate) => !candidate.matched)
      .map((candidate) => candidate.finding),
  };
}

function findingDifferenceMessage(
  declared: GradeFindingInput,
  reported: GradeFindingInput,
): string {
  const differences: string[] = [];
  if (
    JSON.stringify(declared.cause === undefined ? null : findingCause(declared)) !==
    JSON.stringify(reported.cause === undefined ? null : findingCause(reported))
  ) {
    differences.push(
      `cause executor=${JSON.stringify(declared.cause ?? null)} reporter=${JSON.stringify(reported.cause ?? null)}`,
    );
  }
  if (declared.severity !== reported.severity) {
    differences.push(`severity executor=${declared.severity} reporter=${reported.severity}`);
  }
  if (declared.line !== reported.line) {
    differences.push(
      `line executor=${declared.line ?? "none"} reporter=${reported.line ?? "none"}`,
    );
  }
  if (declared.quote !== reported.quote) {
    differences.push(
      `quote executor=${JSON.stringify(declared.quote ?? null)} reporter=${JSON.stringify(reported.quote ?? null)}`,
    );
  }
  if (
    normalizeFindingMessageForFidelity(declared.message) !==
    normalizeFindingMessageForFidelity(reported.message)
  ) {
    differences.push(
      `message executor=${JSON.stringify(declared.message)} reporter=${JSON.stringify(reported.message)}`,
    );
  }
  return differences.join("; ");
}

function findingSimilarity(declared: GradeFindingInput, reported: GradeFindingInput): number {
  return (
    Number(declared.severity === reported.severity) +
    Number(declared.line === reported.line) +
    Number(
      normalizeFindingMessageForFidelity(declared.message) ===
        normalizeFindingMessageForFidelity(reported.message),
    )
  );
}

function doneCriteriaFidelityIssues(
  declared: readonly GradeCriterionInput[] | undefined,
  reported: readonly GradeCriterionInput[] | undefined,
): GradeValidationIssue[] {
  const issues: GradeValidationIssue[] = [];
  const where = "documents[0].done_criteria";
  if (declared === undefined && reported === undefined) return issues;
  if (declared === undefined) {
    issues.push({ path: where, message: "reporter added done_criteria not declared by executor" });
    return issues;
  }
  const reportedById = new Map((reported ?? []).map((criterion) => [criterion.id, criterion]));
  for (const criterion of declared) {
    const match = reportedById.get(criterion.id);
    if (!match) {
      issues.push({ path: where, message: `reporter omitted executor criterion: ${criterion.id}` });
      continue;
    }
    reportedById.delete(criterion.id);
    if (match.status !== criterion.status) {
      issues.push({
        path: `${where}.${criterion.id}`,
        message: `reporter status ${match.status} differs from executor status ${criterion.status}`,
      });
    }
    if (
      normalizeFindingMessageForFidelity(criterion.reason ?? "") !==
      normalizeFindingMessageForFidelity(match.reason ?? "")
    ) {
      issues.push({
        path: `${where}.${criterion.id}`,
        message: `reporter changed executor reason: executor=${JSON.stringify(criterion.reason ?? "")} reporter=${JSON.stringify(match.reason ?? "")}`,
      });
    }
  }
  for (const id of reportedById.keys()) {
    issues.push({
      path: where,
      message: `reporter added criterion not declared by executor: ${id}`,
    });
  }
  return issues;
}

export type GradeExecutorConversionOptions = {
  executorOutput: string;
  viewpoints: ReviewViewpointsDoc;
  target: GradeTarget;
  expectedPath: string;
  doneCriteria?: GradeDoneCriterion[];
};

type GradeExecutorConversion =
  | { analysis: GradeExecutorAnalysis; submission: GradeSubmission; issues: [] }
  | { analysis?: undefined; submission?: undefined; issues: GradeValidationIssue[] };

// executor の marker を parse し、GradeSubmission へ機械的に変換したうえで既存の
// GradeSubmission 検証にかける。severity が定める上限より level が高い場合は、判定を甘くしない
// 方向へ level だけを補正し、補正前後を submission に残す。それ以外の marker 契約違反と
// done_criteria の過不足は拒否する。
function convertGradeExecutorOutput(opts: GradeExecutorConversionOptions): GradeExecutorConversion {
  let analysis: GradeExecutorAnalysis;
  try {
    analysis = parseGradeExecutorAnalysis(opts.executorOutput);
  } catch (error) {
    return {
      issues: [
        {
          path: "$analysis",
          message: error instanceof Error ? error.message : String(error),
        },
      ],
    };
  }

  const rubric = assertRubric(opts.viewpoints);
  const corrected = correctViewpointLevels(analysis.viewpoints);
  const submission: GradeSubmission = {
    rubric: rubric.id,
    documents: [
      {
        path: opts.expectedPath,
        viewpoints: corrected.viewpoints,
        ...(corrected.corrections.length > 0 ? { level_corrections: corrected.corrections } : {}),
        ...(analysis.doneCriteria ? { done_criteria: analysis.doneCriteria } : {}),
      },
    ],
  };
  const issues = validateGradeSubmission(
    submission,
    opts.viewpoints,
    opts.target,
    opts.doneCriteria
      ? { doneCriteriaByPath: new Map([[opts.expectedPath, opts.doneCriteria]]) }
      : {},
  ).map((issue) => ({ path: `$analysis.${issue.path}`, message: issue.message }));
  if (issues.length > 0) return { issues };
  return { analysis, submission, issues: [] };
}

/**
 * The first line of an unreadable executor output (`$analysis` marker errors), or undefined.
 * Only the parser reports the bare `$analysis` path; rubric and done_criteria issues
 * (`$analysis.<path>`) come from readable output and would repeat on a rerun (PJR-3AZS).
 */
export function gradeAnalysisParseFailure(issues: GradeValidationIssue[]): string | undefined {
  const issue = issues.find((item) => item.path === "$analysis");
  return issue?.message.split("\n")[0];
}

// executor の分析から GradeSubmission を生成する。LLM の reporter を通さずに grade を記録する
// 既定の経路で使う。拒否時は issues を返し、呼び出し側は executor を再実行する。
export function buildGradeSubmissionFromAnalysis(opts: GradeExecutorConversionOptions): {
  submission?: GradeSubmission;
  issues: GradeValidationIssue[];
} {
  const conversion = convertGradeExecutorOutput(opts);
  if (conversion.submission === undefined) return { issues: conversion.issues };
  return { submission: conversion.submission, issues: [] };
}

export function validateGradeReporterFidelity(opts: {
  executorOutput: string;
  submission: GradeSubmission;
  viewpoints: ReviewViewpointsDoc;
  target: GradeTarget;
  expectedPath: string;
  doneCriteria?: GradeDoneCriterion[];
}): GradeValidationIssue[] {
  const conversion = convertGradeExecutorOutput(opts);
  if (conversion.analysis === undefined) return conversion.issues;
  const analysis = conversion.analysis;

  if (opts.submission.documents.length !== 1) {
    return [
      { path: "documents", message: "reporter submission must contain exactly one document" },
    ];
  }
  const document = opts.submission.documents[0];
  if (document.path !== opts.expectedPath) {
    return [
      {
        path: "documents[0].path",
        message: `reporter path must remain ${opts.expectedPath}`,
      },
    ];
  }

  const issues: GradeValidationIssue[] = [];
  const reportedById = new Map(document.viewpoints.map((viewpoint) => [viewpoint.id, viewpoint]));
  for (const declared of analysis.viewpoints) {
    const reported = reportedById.get(declared.id);
    if (!reported) {
      issues.push({
        path: `documents[0].viewpoints`,
        message: `reporter omitted executor viewpoint: ${declared.id}`,
      });
      continue;
    }
    if (reported.level !== declared.level) {
      issues.push({
        path: `documents[0].viewpoints.${declared.id}.level`,
        message: `reporter level ${reported.level} differs from executor level ${declared.level}`,
      });
    }
    const unmatched = unmatchedFindings(declared.findings ?? [], reported.findings ?? []);
    while (unmatched.declared.length > 0 && unmatched.reported.length > 0) {
      const executorFinding = unmatched.declared.shift()!;
      let bestIndex = 0;
      for (let index = 1; index < unmatched.reported.length; index += 1) {
        if (
          findingSimilarity(executorFinding, unmatched.reported[index]) >
          findingSimilarity(executorFinding, unmatched.reported[bestIndex])
        ) {
          bestIndex = index;
        }
      }
      const reporterFinding = unmatched.reported.splice(bestIndex, 1)[0];
      issues.push({
        path: `documents[0].viewpoints.${declared.id}.findings`,
        message: `reporter changed executor finding: ${findingDifferenceMessage(executorFinding, reporterFinding)}`,
      });
    }
    for (const finding of unmatched.declared) {
      issues.push({
        path: `documents[0].viewpoints.${declared.id}.findings`,
        message: `reporter omitted executor finding: ${JSON.stringify(finding)}`,
      });
    }
    for (const finding of unmatched.reported) {
      issues.push({
        path: `documents[0].viewpoints.${declared.id}.findings`,
        message: `reporter added finding not declared by executor: ${JSON.stringify(finding)}`,
      });
    }
  }
  issues.push(...doneCriteriaFidelityIssues(analysis.doneCriteria, document.done_criteria));
  return issues;
}

export function parseGradeSubmission(raw: string): GradeSubmission {
  let value: unknown;
  try {
    value = JSON.parse(extractJsonText(raw));
  } catch (error) {
    throw new Error(
      `Grade submission must be JSON: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
  if (
    !isRecord(value) ||
    typeof value.rubric !== "string" ||
    (value.graded_by !== undefined && typeof value.graded_by !== "string") ||
    !Array.isArray(value.documents)
  ) {
    throw new Error("Grade submission requires rubric and documents[]");
  }
  return value as GradeSubmission;
}

export type GradeSubmissionValidationOptions = {
  // リポジトリ相対パスをキーにした done_criteria 定義。指定した文書は列挙された条件 ID を
  // 過不足なく申告しなければならない。未指定の文書は書式だけを検証する。
  doneCriteriaByPath?: ReadonlyMap<string, GradeDoneCriterion[]>;
};

function validateDoneCriteriaInput(opts: {
  where: string;
  target: GradeTarget;
  value: unknown;
  expected?: GradeDoneCriterion[];
}): GradeValidationIssue[] {
  const issues: GradeValidationIssue[] = [];
  const { where, value, expected } = opts;
  if (value === undefined) {
    if (expected && expected.length > 0) {
      issues.push({ path: where, message: "done_criteria[] is required for this deliverable" });
    }
    return issues;
  }
  if (!Array.isArray(value)) {
    issues.push({ path: `${where}.done_criteria`, message: "done_criteria must be an array" });
    return issues;
  }
  if (opts.target !== "deliverable") {
    issues.push({
      path: `${where}.done_criteria`,
      message: "done_criteria is accepted only for deliverable targets",
    });
    return issues;
  }
  const expectedIds = expected ? new Set(expected.map((criterion) => criterion.id)) : undefined;
  const seen = new Set<string>();
  for (const [index, entry] of value.entries()) {
    const entryPath = `${where}.done_criteria[${index}]`;
    if (
      !isRecord(entry) ||
      typeof entry.id !== "string" ||
      !CRITERION_ID_RE.test(entry.id) ||
      typeof entry.status !== "string" ||
      !CRITERION_STATUSES.includes(entry.status as GradeCriterionStatus)
    ) {
      issues.push({ path: entryPath, message: "id (DC-NNN) and status are required" });
      continue;
    }
    if (entry.reason !== undefined && typeof entry.reason !== "string") {
      issues.push({ path: `${entryPath}.reason`, message: "reason must be a string" });
    }
    if (
      entry.status === "unsatisfied" &&
      !(typeof entry.reason === "string" && entry.reason.trim())
    ) {
      issues.push({ path: entryPath, message: "unsatisfied requires a non-empty reason" });
    }
    if (seen.has(entry.id)) {
      issues.push({ path: entryPath, message: `duplicate criterion: ${entry.id}` });
    }
    seen.add(entry.id);
    if (expectedIds && !expectedIds.has(entry.id)) {
      issues.push({ path: entryPath, message: `unknown criterion: ${entry.id}` });
    }
  }
  for (const id of expectedIds ?? []) {
    if (!seen.has(id)) issues.push({ path: where, message: `missing criterion: ${id}` });
  }
  return issues;
}

export function validateGradeSubmission(
  submission: GradeSubmission,
  doc: ReviewViewpointsDoc,
  target: GradeTarget,
  options: GradeSubmissionValidationOptions = {},
): GradeValidationIssue[] {
  const issues: GradeValidationIssue[] = [];
  const rubric = assertRubric(doc);
  if (submission.rubric !== rubric.id)
    issues.push({ path: "$", message: `rubric must be ${rubric.id}` });
  const paths = new Set<string>();
  for (const [documentIndex, document] of submission.documents.entries()) {
    const where = `documents[${documentIndex}]`;
    if (!document || typeof document.path !== "string" || !Array.isArray(document.viewpoints)) {
      issues.push({ path: where, message: "path and viewpoints[] are required" });
      continue;
    }
    if (paths.has(document.path))
      issues.push({ path: where, message: `duplicate path: ${document.path}` });
    paths.add(document.path);
    const absoluteDocumentPath = resolveRecordPath(document.path, specdojoRootDir());
    const normalizedDocumentPath = repoRelativePath(absoluteDocumentPath);
    const metadata = existsSync(absoluteDocumentPath)
      ? (parseGradeDocument(readFileSync(absoluteDocumentPath, "utf8"), normalizedDocumentPath).data
          .specdojo as Record<string, unknown>)
      : {};
    const required = agentViewpoints(doc, target, metadata);
    const allowed = new Map(required.map((viewpoint) => [viewpoint.id, viewpoint]));
    const expectedDoneCriteria =
      options.doneCriteriaByPath?.get(document.path) ??
      options.doneCriteriaByPath?.get(normalizedDocumentPath);
    issues.push(
      ...validateDoneCriteriaInput({
        where,
        target,
        value: document.done_criteria,
        expected: expectedDoneCriteria
          ? applicableDoneCriteria(expectedDoneCriteria, doc, metadata)
          : undefined,
      }),
    );
    const ids = new Set<string>();
    const findingIds = new Set<string>();
    for (const [viewpointIndex, result] of document.viewpoints.entries()) {
      const resultPath = `${where}.viewpoints[${viewpointIndex}]`;
      if (!result || !allowed.has(result.id)) {
        issues.push({
          path: resultPath,
          message: `unknown or non-applicable viewpoint: ${result?.id ?? ""}`,
        });
        continue;
      }
      if (ids.has(result.id))
        issues.push({ path: resultPath, message: `duplicate viewpoint: ${result.id}` });
      ids.add(result.id);
      if (!Number.isInteger(result.level) || result.level < 0 || result.level > 4) {
        issues.push({ path: resultPath, message: "level must be an integer from 0 to 4" });
      }
      const findings = result.findings ?? [];
      if (!Array.isArray(findings)) {
        issues.push({ path: resultPath, message: "findings must be an array" });
        continue;
      }
      if (result.level < 4 && findings.length === 0) {
        issues.push({ path: resultPath, message: "level 0-3 requires at least one finding" });
      }
      for (const [findingIndex, finding] of findings.entries()) {
        if (
          !finding ||
          !Object.hasOwn(SEVERITY_LEVEL_CAP, finding.severity) ||
          typeof finding.message !== "string" ||
          !finding.message.trim()
        ) {
          issues.push({
            path: `${resultPath}.findings[${findingIndex}]`,
            message: "severity and non-empty message are required",
          });
          continue;
        }
        if (
          finding.cause !== undefined &&
          (target !== "deliverable" || !isFindingCause(finding.cause))
        ) {
          issues.push({
            path: `${resultPath}.findings[${findingIndex}].cause`,
            message:
              "cause must be document or kata with kind and location, and is accepted only for deliverable targets",
          });
        }
        if (
          finding.message_ja !== undefined &&
          (typeof finding.message_ja !== "string" || !finding.message_ja.trim())
        ) {
          issues.push({
            path: `${resultPath}.findings[${findingIndex}].message_ja`,
            message: "message_ja must be a non-empty string when present",
          });
        }
        if (finding.id !== undefined) {
          if (!/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(finding.id)) {
            issues.push({
              path: `${resultPath}.findings[${findingIndex}].id`,
              message: "id must contain only letters, digits, dot, underscore, or hyphen",
            });
          } else if (findingIds.has(finding.id)) {
            issues.push({
              path: `${resultPath}.findings[${findingIndex}].id`,
              message: `duplicate finding id: ${finding.id}`,
            });
          }
          findingIds.add(finding.id);
        }
        if (finding.line !== undefined && (!Number.isInteger(finding.line) || finding.line < 1)) {
          issues.push({
            path: `${resultPath}.findings[${findingIndex}].line`,
            message: "line must be a positive integer",
          });
        }
        if (finding.quote !== undefined && typeof finding.quote !== "string") {
          issues.push({
            path: `${resultPath}.findings[${findingIndex}].quote`,
            message: "quote must be a string when present",
          });
        }
      }
      const cap = levelCapForFindings(findings);
      if (result.level > cap)
        issues.push({ path: resultPath, message: `finding severity caps level at ${cap}` });
    }
    if (document.level_corrections !== undefined) {
      if (!Array.isArray(document.level_corrections)) {
        issues.push({ path: `${where}.level_corrections`, message: "must be an array" });
      } else {
        for (const [index, correction] of document.level_corrections.entries()) {
          const correctedViewpoint = document.viewpoints.find(
            (viewpoint) => viewpoint.id === correction?.viewpoint,
          );
          if (
            !correction ||
            typeof correction.viewpoint !== "string" ||
            !correctedViewpoint ||
            !Number.isInteger(correction.original_level) ||
            !Number.isInteger(correction.corrected_level) ||
            correction.original_level < 0 ||
            correction.original_level > 4 ||
            correction.corrected_level < 0 ||
            correction.corrected_level >= correction.original_level ||
            correctedViewpoint.level !== correction.corrected_level
          ) {
            issues.push({
              path: `${where}.level_corrections[${index}]`,
              message:
                "viewpoint and matching downward original/corrected levels from 0 to 4 are required",
            });
          }
        }
      }
    }
    for (const viewpoint of required) {
      if (!ids.has(viewpoint.id)) {
        issues.push({ path: where, message: `missing agent viewpoint: ${viewpoint.id}` });
      }
    }
  }
  return issues;
}

// 詳細ファイルは成果物ごとに1件で、再評価のたびに上書きする。時点の記録は git 履歴が担う。
// grade 本体と同じ方式であり、実行ごとにファイルを増やすと最新の評価を判別できなくなる。
// 文書が移ると名前が変わるため、書き込み先と片付ける記録は resolveDoneCriteriaDetail で決める。
export function doneCriteriaDetailPath(
  criteriaDirectory: string,
  documentPath: string,
  project?: string,
): string {
  const absolute = resolveSafeMarkdownPath(documentPath, specdojoRootDir(), project);
  const directory = resolveSafeRepositoryPath(criteriaDirectory, "criteria directory");
  return join(
    directory,
    gradePlanFilename(absolute).replace(/-grade-plan\.md$/, "-done-criteria.yaml"),
  );
}

export async function renderDoneCriteriaDetail(
  detail: GradeDoneCriteriaDetail,
  detailPath: string,
): Promise<string> {
  const schemaRef = schemaModelineRef(toRecordPath(detailPath), DONE_CRITERIA_SCHEMA);
  // grade の結果と同じく、commit hook の prettier と同じ中身で書く（PJR-E338）。
  const rendered = `# yaml-language-server: $schema=${schemaRef}\n${dump(detail, { lineWidth: 120, noRefs: true, quoteStyle: "double" })}`;
  return formatWithPrettier(rendered, detailPath);
}

// A pass records the evidence the document was checked against (PJR-QTTK); any other verdict
// keeps the previous baseline, because the document was not confirmed against the new evidence.
// A pass that still needs a recheck is not a confirmation either.
function gradeEvidenceBaseline(
  result: GradeResult,
  previous: GradeResult | undefined,
  sourceContext: GradeSourceContext | undefined,
  documentPath: string,
  opts: { runId?: string; project?: string },
): EvidenceBaseline | undefined {
  const kept = previous?.evidence_baseline;
  if (result.verdict !== "pass" || result.recheck) return kept;
  if (result.target !== "deliverable" || !sourceContext) return kept;
  const refs = sourceCatalogEntry(sourceContext, documentPath)?.evidenceRefs;
  if (!refs || refs.length === 0) return undefined;
  try {
    return buildEvidenceBaseline({
      refs,
      context: repoResolverContextForProject(specdojoRootDir(), opts.project),
      contentHash: result.content_hash,
      recordedAt: result.graded_at,
      method: "grade",
      runId: opts.runId,
      by: result.graded_by,
    });
  } catch (err) {
    // The grade itself stays valid; only the baseline cannot cover evidence that is not checked out.
    process.stderr.write(
      `warning: ${result.path}: evidence baseline not updated: ${err instanceof Error ? err.message : String(err)}\n`,
    );
    return kept;
  }
}

// 記録する位置を決める。引用が本文にあればその行を対象とし、なければ申告の行を使う。
// 空行・表の罫線・コードの囲みは場所の手がかりにならないため、近くの内容のある行へ移す。
function resolveFindingLocation(
  lines: readonly string[],
  finding: GradeFindingInput,
): { line: number; anchor: string; quote?: string; isQuoteMissing: boolean } {
  const quoted = locateFindingQuote(lines, finding);
  if (quoted) {
    return {
      line: quoted.index + 1,
      anchor: lines[quoted.index].trim(),
      quote: quoted.quote,
      isQuoteMissing: false,
    };
  }
  const declared = Math.min(lines.length, Math.max(1, finding.line ?? 1));
  const index = nearestContentLine(lines, declared - 1) ?? 0;
  return {
    line: index + 1,
    anchor: lines[index].trim(),
    isQuoteMissing: Boolean(finding.quote?.trim()),
  };
}

/** 変更したファイルを、作業ディレクトリから数えた path で返す（そのまま commit の対象になる）。 */
export async function applyGradeSubmission(opts: {
  submission: GradeSubmission;
  viewpoints: ReviewViewpointsDoc;
  target: GradeTarget;
  gradedBy: string;
  reference?: string;
  dryRun?: boolean;
  now?: Date;
  doneCriteriaByPath?: ReadonlyMap<string, GradeDoneCriterion[]>;
  criteriaDirectory?: string;
  resultsDirectory?: string;
  project?: string;
  /** grade run id recorded in the evidence baseline of a pass. */
  runId?: string;
  /**
   * Documents whose grader is the agent that wrote them, keyed by the recorded path (PJR-K609).
   * The match is recorded in the result sidecar.
   */
  editorMatchByPath?: ReadonlyMap<string, GradeEditorMatch>;
  /**
   * The grader was not shown the previous findings, so a finding with the same wording is an
   * independent one: neither its severity nor its evidence is checked against the previous grade.
   */
  withoutPreviousFindings?: boolean;
  /** Language of the findings the CLI adds; the findings of the grader are recorded as written. */
  locale?: OutputLocale;
  /**
   * Receives notes about finding quotes missing from the body and about restated previous
   * findings. Defaults to a stderr warning.
   */
  onNote?: (note: string) => void;
}): Promise<string[]> {
  const note =
    opts.onNote ??
    ((text: string) => {
      process.stderr.write(`warning: ${text}\n`);
    });
  const issues = validateGradeSubmission(opts.submission, opts.viewpoints, opts.target, {
    doneCriteriaByPath: opts.doneCriteriaByPath,
  });
  if (issues.length > 0)
    throw new Error(issues.map((issue) => `${issue.path}: ${issue.message}`).join("\n"));
  const changed: string[] = [];
  const sourceContext = opts.resultsDirectory
    ? createGradeSourceContext(opts.project, specdojoRootDir())
    : undefined;
  for (const input of opts.submission.documents) {
    const absolute = resolveSafeMarkdownPath(input.path, specdojoRootDir(), opts.project);
    const rel = repoRelativePath(absolute);
    const current = readFileSync(absolute, "utf8");
    const definitions = opts.doneCriteriaByPath?.get(rel);
    // The id tells the same document from another one. Result sidecars require it; a document
    // without it (inline grades only) keeps a path-based detail and never replaces a record.
    const metadataId = (parseGradeDocument(current, rel).data.specdojo as Record<string, unknown>)
      .id;
    const resolveDetail = (criteriaDirectory: string) => {
      const path = doneCriteriaDetailPath(criteriaDirectory, absolute, opts.project);
      return typeof metadataId === "string"
        ? resolveDoneCriteriaDetail(criteriaDirectory, path, {
            id: metadataId,
            absolutePath: absolute,
            project: opts.project,
          })
        : { path, id: pathBasedDetailId(rel), superseded: [] };
    };
    const detailFile =
      definitions && input.done_criteria && opts.criteriaDirectory
        ? resolveDetail(opts.criteriaDirectory)
        : undefined;
    const detailPath = detailFile?.path;
    if (definitions && input.done_criteria && !detailPath) {
      throw new Error(`${rel}: criteriaDirectory is required to record done_criteria`);
    }
    const removeSuperseded = (paths: readonly string[]) => {
      for (const path of paths) {
        changed.push(workingRelativePath(path));
        if (!opts.dryRun) unlinkSync(path);
      }
    };
    if (opts.resultsDirectory) {
      const documentId = gradeDocumentId(current, rel);
      const resultPath = gradeResultPathForDocument({
        documentPath: absolute,
        project: opts.project,
        resultsDirectory: opts.resultsDirectory,
      });
      const previous = readGradeResult(resultPath);
      const document = parseGradeDocument(current, rel);
      const bodyLines = document.body.split(/\r?\n/);
      const { agent: storedAgentFindings, notApplicable } = previousAgentFindings({
        previous,
        target: opts.target,
        viewpoints: opts.viewpoints,
        metadata: document.data.specdojo as Record<string, unknown>,
      });
      // --without-previous-findings は前回の指摘を何も示さないため、適用外の分も数えない。
      const leftOut = opts.withoutPreviousFindings ? [] : notApplicable;
      const shownFindings = opts.withoutPreviousFindings ? [] : storedAgentFindings;
      const checked = dropUngroundedRestatements({
        previousFindings: shownFindings,
        viewpoints: input.viewpoints,
        levelCorrections: input.level_corrections ?? [],
        lines: bodyLines,
      });
      for (const text of [
        ...notApplicableFindingNotes(leftOut),
        ...restatedFindingNotes(checked, !gradeContentMatches(current, previous?.content_hash)),
      ]) {
        note(`${rel}: ${text}`);
      }
      const agentResults = preserveStoredFindingSeverities(
        opts.withoutPreviousFindings || !previous
          ? undefined
          : {
              ...previous,
              findings: previous.findings.filter((finding) => !leftOut.includes(finding)),
            },
        checked.viewpoints,
      );
      const correctionByViewpoint = new Map(
        checked.levelCorrections.map((correction) => [correction.viewpoint, { ...correction }]),
      );
      for (const [index, result] of agentResults.entries()) {
        const submitted = checked.viewpoints[index];
        if (submitted && result.level < submitted.level) {
          const existing = correctionByViewpoint.get(result.id);
          correctionByViewpoint.set(result.id, {
            viewpoint: result.id,
            original_level: existing?.original_level ?? submitted.level,
            corrected_level: result.level,
          });
        }
      }
      const levelCorrections = [...correctionByViewpoint.values()];
      const recheck = mergeRecheck({
        previous: previous?.recheck,
        current: checked.recheck,
        shownCount: shownFindings.length,
        viewpointIds: new Set(agentResults.map((result) => result.id)),
      });
      const rubric = assertRubric(opts.viewpoints);
      // 大きさの指標は agent の申告ではなく CLI が測った値のため、level_corrections に含めない。
      const size = documentSizeMetrics({
        document,
        target: opts.target,
        limits: rubric.size_limits,
        previous,
        locale: opts.locale,
      });
      const evaluated = {
        ...input,
        viewpoints: [
          ...combineSizeFindings(
            holdRecheckLevels(agentResults, recheck),
            size?.findings ?? [],
            levelCapForFindings,
          ),
          ...deterministicResults(document, opts.viewpoints, opts.target, opts.locale),
        ],
      };
      const summary = scoreDocument(evaluated, rubric, opts.viewpoints, opts.target);
      const pending = opts.target === "deliverable" ? scanDecisionMarkers(document).pending : [];
      const gradedAt = (opts.now ?? new Date()).toISOString();
      const usedIds = new Set<string>();
      let sequence = 0;
      const findings: StoredGradeFinding[] = evaluated.viewpoints.flatMap((viewpoint) =>
        (viewpoint.findings ?? []).map((finding) => {
          let id = finding.id?.trim();
          if (!id || usedIds.has(id)) {
            do {
              sequence += 1;
              id = `F${String(sequence).padStart(3, "0")}`;
            } while (usedIds.has(id));
          }
          usedIds.add(id);
          const location = resolveFindingLocation(bodyLines, finding);
          if (location.isQuoteMissing) {
            note(
              `${rel}: ${id} (${viewpoint.id}): quote not found in the document; kept the declared line (recorded line=${location.line}): ${JSON.stringify(finding.quote)}`,
            );
          }
          return {
            id,
            severity: finding.severity,
            rule: viewpoint.id,
            line: location.line,
            anchor: location.anchor,
            ...(location.quote !== undefined ? { quote: location.quote } : {}),
            message: sanitizeCommentText(finding.message),
            message_ja: sanitizeCommentText(finding.message_ja ?? finding.message),
            ...(finding.cause !== undefined ? { cause: finding.cause } : {}),
          };
        }),
      );
      const criteriaResults =
        opts.target === "deliverable" && definitions && input.done_criteria && detailPath
          ? input.done_criteria
          : undefined;
      // plan に載せなかった条件を未充足と数えない。
      const criteriaDefinitions = applicableDoneCriteria(
        definitions ?? [],
        opts.viewpoints,
        document.data.specdojo as Record<string, unknown>,
      );
      const detailRef = criteriaResults ? detailFile?.id : undefined;
      const sourceHashes = sourceContext
        ? gradeSourceHashes(absolute, document, opts.viewpoints, opts.target, sourceContext)
        : undefined;
      const editorMatch = opts.editorMatchByPath?.get(rel);
      const result: GradeResult = {
        version: 1,
        document: documentId,
        path: rel,
        target: opts.target,
        rubric: rubric.id,
        ...(opts.reference
          ? { reference: resolveGradeReferenceId(opts.reference, opts.project) }
          : {}),
        verdict: holdRecheckVerdict(summary.verdict, recheck),
        score: summary.score,
        graded_at: gradedAt,
        graded_by: opts.gradedBy,
        ...(editorMatch ? { editor_match: editorMatch } : {}),
        content_hash: gradeContentHash(current),
        ...(sourceHashes && Object.keys(sourceHashes).length > 0
          ? { source_hashes: sourceHashes }
          : {}),
        categories: summary.categories,
        viewpoints: summary.viewpoints,
        finding_counts: summary.findings,
        findings,
        ...(storedAgentFindings.length > 0 || leftOut.length > 0
          ? {
              previous_findings: {
                shown: shownFindings.length,
                restated: checked.restated,
                dropped: checked.dropped.length,
                ...(leftOut.length > 0 ? { not_applicable: countByViewpoint(leftOut) } : {}),
              },
            }
          : {}),
        ...(recheck.length > 0 ? { recheck } : {}),
        ...(pending.length > 0 ? { pending_decisions: pending } : {}),
        ...(levelCorrections.length > 0 ? { level_corrections: levelCorrections } : {}),
        ...(criteriaResults && detailRef
          ? {
              done_criteria: summarizeDoneCriteria(criteriaDefinitions, criteriaResults, detailRef),
            }
          : {}),
        ...(size ? { size_metrics: size.metrics } : {}),
      };
      const recheckSummary = gradeRecheckSummary(result);
      if (recheckSummary) {
        note(
          `${rel}: recheck needed for ${recheckSummary}: the findings lost their evidence, which does not show they were fixed; the level is held until a grade without the previous findings: ${gradeRecheckCommand(result, opts.project)}`,
        );
      }
      const baseline = gradeEvidenceBaseline(result, previous, sourceContext, absolute, opts);
      if (baseline) result.evidence_baseline = baseline;
      if (criteriaResults && detailPath && detailRef) {
        const resultById = new Map(criteriaResults.map((criterion) => [criterion.id, criterion]));
        const criteria = criteriaDefinitions.map((definition) => {
          const criterion = resultById.get(definition.id);
          return {
            ...definition,
            status: criterion?.status ?? ("unsatisfied" as const),
            ...(criterion?.reason ? { reason: criterion.reason } : {}),
          };
        });
        const satisfied = criteria.filter((criterion) => criterion.status === "satisfied").length;
        const detail: GradeDoneCriteriaDetail = {
          id: detailRef,
          document: documentId,
          path: rel,
          graded_at: gradedAt,
          graded_by: opts.gradedBy,
          content_hash: result.content_hash,
          summary: { satisfied, unsatisfied: criteria.length - satisfied, total: criteria.length },
          criteria,
        };
        const rendered = await renderDoneCriteriaDetail(detail, detailPath);
        if (!existsSync(detailPath) || readFileSync(detailPath, "utf8") !== rendered) {
          changed.push(workingRelativePath(detailPath));
          if (!opts.dryRun) {
            mkdirSync(dirname(detailPath), { recursive: true });
            writeFileSync(detailPath, rendered, "utf8");
          }
        }
      }
      // The canonical result marks the document as done on resume, so the clean-up precedes it.
      removeSuperseded([
        ...(detailRef ? (detailFile?.superseded ?? []) : []),
        ...supersededGradeResultPaths(opts.resultsDirectory, resultPath, {
          id: documentId,
          absolutePath: absolute,
          project: opts.project,
        }),
      ]);
      if (await writeGradeResult(resultPath, result, opts.dryRun)) {
        changed.push(workingRelativePath(resultPath));
      }
      continue;
    }
    const graded = gradeMarkdownDocument({
      content: current,
      path: rel,
      input,
      viewpoints: opts.viewpoints,
      target: opts.target,
      gradedBy: opts.gradedBy,
      reference: opts.reference,
      now: opts.now,
      locale: opts.locale,
      doneCriteria:
        definitions && detailFile ? { definitions, detailRef: detailFile.id } : undefined,
    });
    // 詳細を先に永続化してから成果物へ detail_ref を書く。途中で詳細の書き込みに失敗しても、
    // 存在しない参照だけが成果物へ残る状態を避ける。
    if (graded.detail && detailPath) {
      const rendered = await renderDoneCriteriaDetail(graded.detail, detailPath);
      const detailRel = workingRelativePath(detailPath);
      if (!existsSync(detailPath) || readFileSync(detailPath, "utf8") !== rendered) {
        changed.push(detailRel);
        if (!opts.dryRun) {
          mkdirSync(dirname(detailPath), { recursive: true });
          writeFileSync(detailPath, rendered, "utf8");
        }
      }
      removeSuperseded(detailFile?.superseded ?? []);
    }
    if (graded.content !== current) {
      changed.push(workingRelativePath(absolute));
      if (!opts.dryRun) writeFileSync(absolute, graded.content, "utf8");
    }
  }
  return changed;
}
