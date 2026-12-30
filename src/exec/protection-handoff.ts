import { existsSync, readFileSync, writeFileSync } from "node:fs";
import type { OutputLocale } from "../shared/output-locale.js";
import { maskPrivateRepoMarkdown } from "../shared/private-repos.js";
import { execMessagePattern, execOutputLocale, execTranslator } from "./messages/index.js";
import { stripTerminalControlSequences } from "./shared.js";
import {
  describeAgentProtectedConfigChanges,
  qualifiedRepoPaths,
  type AgentRepoPathChanges,
} from "./agent-protected-config.js";
import {
  describeAgentGitStateChanges,
  qualifiedGitStateFields,
  taskGitConfigChangesSinceRunStart,
  type AgentGitStateSnapshot,
  type AgentRepoGitStateChanges,
} from "./agent-git-state.js";

// PJR-VH6R: 保護機構が agent の変更を止めたとき、規約は「対象・変更理由・提案差分・
// 変更後に必要な検証」を result の申し送りへ書くことを求めている。しかし block は agent の
// 記入を待たずに成立するため、実際には _TODO_ のまま残り、orchestrator が worktree の
// `git diff` を読み直す必要があった。ここでは機構が自動で取得できる情報（対象と提案差分）を
// result へ記録し、agent 由来の情報（理由・必要な検証）は未記入であることを明示する。
export const PROTECTION_HANDOFF_MARKER = "<!-- specdojo:agent-protection-handoff -->";

// 見出し行の末尾は `[ \t]*` で止め、改行を巻き込まないようにする（節の開始位置がずれるため）。
// result の見出しは雛形（日本語）か runner が描いたときの言語で残るため、どの言語でも探す。
export const HANDOFF_SECTION_HEADING = new RegExp(
  `^## +\\d+\\. +${execMessagePattern("result.handoff")}[ \\t]*$`,
  "m",
);
const PROTECTION_SECTION_HEADING = new RegExp(
  `^## +(\\d+)\\. +${execMessagePattern("protection.heading")}[ \\t]*$`,
  "m",
);
const EVIDENCE_MAX_LINES = 200;
const EVIDENCE_MAX_CHARS = 8000;

// 機構名は、標準エラーの行の先頭と result の申し送りで同じ文字列を使う。
export type AgentProtectionMechanism =
  | "agent-config-write"
  | "agent-git-state-write"
  | "commit-scope"
  | "ready-promotion"
  | "review-product-write";

export type AgentProtectionHandoff = {
  mechanism: AgentProtectionMechanism;
  // 対象の見出しラベル（保護対象パス / Git 状態フィールド）。
  subjectLabel: string;
  subjects: readonly string[];
  // 標準エラーへ出力するものと同じ 1 行の block メッセージ。
  reason: string;
  evidenceLabel: string;
  evidenceLanguage: "diff" | "text";
  evidence: string;
};

function inlineText(value: string): string {
  return stripTerminalControlSequences(value)
    .replace(/[\r\n]+/g, " ")
    .replace(/`/g, "'")
    .trim();
}

export function truncateProtectionEvidence(text: string, locale?: OutputLocale): string {
  const t = execTranslator(locale);
  const normalized = stripTerminalControlSequences(text).replace(/\r\n/g, "\n").trimEnd();
  if (normalized === "") return "";
  const lines = normalized.split("\n");
  const limited =
    lines.length > EVIDENCE_MAX_LINES
      ? [
          ...lines.slice(0, EVIDENCE_MAX_LINES),
          `... ${t("protection.omittedLines", { count: lines.length - EVIDENCE_MAX_LINES })}`,
        ]
      : lines;
  const joined = limited.join("\n");
  if (joined.length <= EVIDENCE_MAX_CHARS) return joined;
  return `${joined.slice(0, EVIDENCE_MAX_CHARS)}\n... ${t("protection.truncated")}`;
}

// 差分がコードフェンスを含んでも result の構造を壊さないよう、内容より長いフェンスを使う。
function fenceFor(text: string): string {
  const runs = [...text.matchAll(/^\s*(`{3,})/gm)].map((match) => match[1].length);
  return "`".repeat(Math.max(3, ...runs, 0) + (runs.length > 0 ? 1 : 0));
}

export function renderProtectionHandoff(
  handoff: AgentProtectionHandoff,
  agentRecorded: boolean,
  locale?: OutputLocale,
): string {
  const t = execTranslator(locale);
  const subjects =
    handoff.subjects.length === 0
      ? t("common.none")
      : handoff.subjects.map((subject) => `\`${inlineText(subject)}\``).join(", ");
  const evidence = truncateProtectionEvidence(handoff.evidence, locale);
  const fence = fenceFor(evidence);
  const lines = [
    PROTECTION_HANDOFF_MARKER,
    "",
    t("protection.intro", { mechanism: handoff.mechanism }),
    "",
    `- ${handoff.subjectLabel}: ${subjects}`,
    `- ${agentRecorded ? t("protection.reason") : t("protection.reasonMissing")}`,
    `- ${agentRecorded ? t("protection.validation") : t("protection.validationMissing")}`,
    `- ${t("protection.blockMessage", { message: inlineText(handoff.reason) })}`,
    "",
  ];
  if (evidence === "") {
    lines.push(t("protection.noEvidence", { label: handoff.evidenceLabel }));
    return lines.join("\n");
  }
  lines.push(
    `${handoff.evidenceLabel}:`,
    "",
    `${fence}${handoff.evidenceLanguage}`,
    evidence,
    fence,
  );
  return lines.join("\n");
}

function normalizeDocument(content: string): string {
  return `${content
    .replace(/\r\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/\n+$/, "")}\n`;
}

// 雛形の案内の行だけを一致させる。agent の申し送りも未決の点を `_TODO_` で書くため、
// `_TODO_` の有無では未記入と判断しない（PJR-QMYP）。
const HANDOFF_PLACEHOLDER_LINE = new RegExp(
  `^_TODO_(?:: (?:${execMessagePattern("result.todo.handoff")}|${execMessagePattern("result.todo.handoffCondense")}).*)?$`,
  "gm",
);

/** The handoff text without the guidance line of the template; empty when nothing was written. */
export function writtenHandoffText(text: string): string {
  return text.replace(HANDOFF_PLACEHOLDER_LINE, "").trim();
}

// 申し送り節のうち、agent が書いた部分だけを取り出す。過去の自動記録（マーカー以降）は毎回
// 置き換える。
function agentHandoffText(section: string): string {
  const markerIndex = section.indexOf(PROTECTION_HANDOFF_MARKER);
  return writtenHandoffText(markerIndex === -1 ? section : section.slice(0, markerIndex));
}

function sectionRange(content: string, heading: RegExpExecArray): { start: number; end: number } {
  const start = heading.index + heading[0].length;
  const rest = content.slice(start);
  const next = /^##\s+/m.exec(rest);
  return { start, end: next ? start + next.index : content.length };
}

function nextSectionNumber(content: string): number {
  const numbers = [...content.matchAll(/^##\s+(\d+)\./gm)].map((match) => Number(match[1]));
  return numbers.length === 0 ? 1 : Math.max(...numbers) + 1;
}

/**
 * result 本文へ保護機構の申し送りを反映する。申し送り節（edit result）があればその節へ、
 * 無ければ専用節を追加する。同じ result へ複数回記録された場合は、直前の自動記録を置き換える。
 */
export function applyProtectionHandoff(
  content: string,
  handoff: AgentProtectionHandoff,
  locale?: OutputLocale,
): string {
  const normalized = content.replace(/\r\n/g, "\n");
  const title = execTranslator(locale)("protection.heading");

  const handoffHeading = HANDOFF_SECTION_HEADING.exec(normalized);
  if (handoffHeading) {
    const { start, end } = sectionRange(normalized, handoffHeading);
    const agentText = agentHandoffText(normalized.slice(start, end));
    const body = [agentText, renderProtectionHandoff(handoff, agentText !== "", locale)]
      .filter((part) => part !== "")
      .join("\n\n");
    return normalizeDocument(
      `${normalized.slice(0, start)}\n\n${body}\n\n${normalized.slice(end)}`,
    );
  }

  const protectionHeading = PROTECTION_SECTION_HEADING.exec(normalized);
  if (protectionHeading) {
    const { end } = sectionRange(normalized, protectionHeading);
    const heading = `## ${protectionHeading[1]}. ${title}`;
    return normalizeDocument(
      `${normalized.slice(0, protectionHeading.index)}${heading}\n\n${renderProtectionHandoff(handoff, false, locale)}\n\n${normalized.slice(end)}`,
    );
  }

  const heading = `## ${nextSectionNumber(normalized)}. ${title}`;
  return normalizeDocument(
    `${normalized}\n\n${heading}\n\n${renderProtectionHandoff(handoff, false, locale)}`,
  );
}

/**
 * result ファイルへ申し送りを書き込む。result が無い run（--deliverable の一部など）や
 * 書き込みに失敗した場合は false を返し、block 自体は呼び出し側の経路をそのまま通す。
 */
export function recordProtectionHandoff(
  resultPath: string | undefined,
  handoff: AgentProtectionHandoff,
  locale: OutputLocale = execOutputLocale(),
): boolean {
  if (!resultPath || !existsSync(resultPath)) return false;
  try {
    const content = readFileSync(resultPath, "utf8");
    const updated = maskPrivateRepoMarkdown(applyProtectionHandoff(content, handoff, locale));
    if (updated === content) return false;
    writeFileSync(resultPath, updated, "utf8");
    return true;
  } catch {
    // 申し送りを書けないこと自体で block 経路を壊さない。block と終了コードは呼び出し側が担う。
    return false;
  }
}

// 差分の収集に失敗しても block 経路を止めない。対象と block メッセージだけでも記録する。
function collectEvidence(collect: () => string): string {
  try {
    return collect();
  } catch {
    return "";
  }
}

function recordConfigHandoff(
  params: { resultPath?: string; reason: string },
  subjects: readonly string[],
  evidence: (locale: OutputLocale) => string,
): boolean {
  const locale = execOutputLocale();
  const t = execTranslator(locale);
  return recordProtectionHandoff(
    params.resultPath,
    {
      mechanism: "agent-config-write",
      subjectLabel: t("protection.targetPaths"),
      subjects,
      reason: params.reason,
      evidenceLabel: t("protection.proposedDiff"),
      evidenceLanguage: "diff",
      evidence: evidence(locale),
    },
    locale,
  );
}

function recordGitStateHandoff(
  params: { resultPath?: string; reason: string },
  subjects: readonly string[],
  evidence: (locale: OutputLocale) => string,
): boolean {
  const locale = execOutputLocale();
  const t = execTranslator(locale);
  return recordProtectionHandoff(
    params.resultPath,
    {
      mechanism: "agent-git-state-write",
      subjectLabel: t("protection.targetFields"),
      subjects,
      reason: params.reason,
      evidenceLabel: t("protection.detectedChanges"),
      evidenceLanguage: "text",
      evidence: evidence(locale),
    },
    locale,
  );
}

/** The one-line stop message of a mechanism: its name, what it found, then why it stopped. */
export function protectionStopMessage(
  mechanism: AgentProtectionMechanism,
  summary: string,
  paths: readonly string[],
  why: string,
): string {
  return `${mechanism}: ${summary}; paths=${paths.join(", ")}; ${why}`;
}

/** `inPlace` is the commit of an in-place run, which has no worktree and no integration. */
export function commitScopeViolation(paths: readonly string[], inPlace = false): string {
  return protectionStopMessage(
    "commit-scope",
    inPlace ? "commit blocked" : "integration blocked",
    paths,
    `${paths.length} non-target changes (${inPlace ? "left in the working tree" : "worktree kept"})`,
  );
}

export function readyPromotionViolation(paths: readonly string[]): string {
  return protectionStopMessage(
    "ready-promotion",
    'status promotion to "ready" detected',
    paths,
    'promotion to "ready" is human-only and must not be done by an agent run',
  );
}

export function reviewProductWriteViolation(paths: readonly string[]): string {
  return protectionStopMessage(
    "review-product-write",
    "review stage changed product repositories",
    paths,
    "product repositories are read-only in a review stage",
  );
}

// 対象のパスと次の操作だけを残す記録。差分は残さない（成果物の中身は result へ写さない）。
function recordPathsHandoff(
  params: { resultPath?: string; paths: readonly string[]; reason: string; nextAction?: string },
  mechanism: AgentProtectionMechanism,
  subjectKey:
    "protection.outOfScopePaths" | "protection.promotedPaths" | "protection.reviewChangedPaths",
  actionKey:
    | "protection.outOfScopeAction"
    | "protection.outOfScopeInPlaceAction"
    | "protection.readyPromotionAction"
    | "protection.reviewProductWriteAction",
): boolean {
  const locale = execOutputLocale();
  const t = execTranslator(locale);
  return recordProtectionHandoff(
    params.resultPath,
    {
      mechanism,
      subjectLabel: t(subjectKey),
      subjects: params.paths,
      reason: params.reason,
      evidenceLabel: t("protection.nextAction"),
      evidenceLanguage: "text",
      evidence: params.nextAction ?? t(actionKey),
    },
    locale,
  );
}

/** Record changes outside the commit scope; `inPlace` selects the next action of an in-place run. */
export function recordCommitScopeBlock(params: {
  resultPath?: string;
  paths: readonly string[];
  reason: string;
  inPlace?: boolean;
  nextAction?: string;
}): boolean {
  return recordPathsHandoff(
    params,
    "commit-scope",
    "protection.outOfScopePaths",
    params.inPlace ? "protection.outOfScopeInPlaceAction" : "protection.outOfScopeAction",
  );
}

export function recordReadyPromotionBlock(params: {
  resultPath?: string;
  paths: readonly string[];
  reason: string;
}): boolean {
  return recordPathsHandoff(
    params,
    "ready-promotion",
    "protection.promotedPaths",
    "protection.readyPromotionAction",
  );
}

/** `paths` are `<repo>:<path>` of the product repositories a review stage changed. */
export function recordReviewProductWriteBlock(params: {
  resultPath?: string;
  paths: readonly string[];
  reason: string;
}): boolean {
  return recordPathsHandoff(
    params,
    "review-product-write",
    "protection.reviewChangedPaths",
    "protection.reviewProductWriteAction",
  );
}

export function recordProtectedConfigBlock(params: {
  resultPath?: string;
  repoRoot: string;
  paths: readonly string[];
  reason: string;
}): boolean {
  return recordConfigHandoff(params, params.paths, (locale) =>
    collectEvidence(() =>
      describeAgentProtectedConfigChanges(params.repoRoot, params.paths, locale),
    ),
  );
}

// プロダクトリポジトリの差分には `# repo: <name>` の見出しを付ける。プロジェクトリポジトリだけの
// 変更は見出しを付けず、`repos` を持たない project の記録内容を変えない。
function repoSectionHeader(name: string | undefined): string[] {
  return name ? [`# repo: ${name}`] : [];
}

/** Record protected-config blocks found in several repositories of one task (PJR-98G4). */
export function recordProtectedConfigBlockAcrossRepos(params: {
  resultPath?: string;
  changes: readonly AgentRepoPathChanges[];
  reason: string;
}): boolean {
  return recordConfigHandoff(params, qualifiedRepoPaths(params.changes), (locale) =>
    params.changes
      .map((change) =>
        collectEvidence(() =>
          [
            ...repoSectionHeader(change.repo.name),
            describeAgentProtectedConfigChanges(change.repo.root, change.paths, locale),
          ].join("\n"),
        ),
      )
      .filter((section) => section.trim() !== "")
      .join("\n"),
  );
}

/** Record Git state blocks found in several repositories of one task (PJR-98G4). */
export function recordGitStateBlockAcrossRepos(params: {
  resultPath?: string;
  changes: readonly AgentRepoGitStateChanges[];
  reason: string;
}): boolean {
  return recordGitStateHandoff(params, qualifiedGitStateFields(params.changes), (locale) =>
    params.changes
      .map((change) =>
        collectEvidence(() =>
          [
            ...repoSectionHeader(change.repo.name),
            describeAgentGitStateChanges(change.repo.root, change.before, change.fields, locale),
          ].join("\n"),
        ),
      )
      .filter((section) => section.trim() !== "")
      .join("\n"),
  );
}

/**
 * Record what the comparison before a commit or an integration found in the worktrees of a task
 * (PJR-WNF1), as a block after an agent is recorded. False when it found nothing, which is the
 * case for every other failure of the commit and the integration, or when no result is writable.
 * Git is refused by then, so the record reads only what was kept when the change was found.
 */
export function recordGitConfigRecheckBlock(params: {
  resultPath?: string;
  worktree: Parameters<typeof taskGitConfigChangesSinceRunStart>[0];
  reason: string;
}): boolean {
  const changes = taskGitConfigChangesSinceRunStart(params.worktree);
  if (changes.length === 0) return false;
  return recordGitStateBlockAcrossRepos({ ...params, changes });
}

export function recordGitStateBlock(params: {
  resultPath?: string;
  repoRoot: string;
  before: AgentGitStateSnapshot;
  fields: readonly string[];
  reason: string;
}): boolean {
  return recordGitStateHandoff(params, params.fields, (locale) =>
    collectEvidence(() =>
      describeAgentGitStateChanges(params.repoRoot, params.before, params.fields, locale),
    ),
  );
}
