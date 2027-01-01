import { isYamlDocument, readYamlMetadata } from "./document-metadata.js";
import { createHash } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { existsSync, readFileSync } from "node:fs";
import { isAbsolute, join, relative, resolve, sep } from "node:path";
import { comparableRealPath } from "./comparable-path.js";
import { load } from "./yaml.js";
import { isFindingCause, type FindingCause } from "./finding-cause.js";
import {
  getProjectExecutionPath,
  loadConfig,
  resolveRepoRoot,
  selectConfigProjectId,
  specdojoRootDir,
} from "./specdojo-config.js";

export type StoredGradeTarget = "kata" | "deliverable";
export type StoredGradeSeverity = "blocker" | "major" | "minor" | "note";
export type StoredGradeVerdict = "pass" | "needs-work" | "fail";

export type StoredGradeFinding = {
  id: string;
  severity: StoredGradeSeverity;
  rule: string;
  /** Line of the body without frontmatter (whole file for YAML), 1-based. */
  line: number;
  /** Text of that line when graded. */
  anchor: string;
  /** Quote of the target found in the body. Omitted when absent or not found. */
  quote?: string;
  /** Canonical executor wording used for carry-over matching. */
  message: string;
  /** Japanese display wording. Omitted by legacy results. */
  message_ja?: string;
  cause?: FindingCause;
};

export type StoredGradeLevelCorrection = {
  viewpoint: string;
  original_level: number;
  corrected_level: number;
};

export type GradePreviousFindingCounts = {
  /** Previous findings shown to the grader; 0 when graded without them. */
  shown: number;
  /** Findings of this grade with the wording of a shown one, including the dropped ones. */
  restated: number;
  /** Restated findings left out because no quote was found in the current document. */
  dropped: number;
  /**
   * Previous findings not shown because their viewpoint no longer applies to the document, counted
   * by viewpoint. Omitted when there are none.
   */
  not_applicable?: Record<string, number>;
};

/** Why a restated previous finding was left out of the grade. */
export type StoredUngroundedReason = "no-quote" | "quote-not-found";

/**
 * A viewpoint that lost all of its findings, or one heavier than those left, for lack of evidence
 * (PJR-V6AS). Losing the quoted text does not show the problem was fixed, so the level is held
 * until a grade without the previous findings.
 */
export type StoredGradeRecheck = {
  viewpoint: string;
  /** Level before the findings were left out. */
  level: number;
  findings: Array<{
    severity: StoredGradeSeverity;
    reason: StoredUngroundedReason;
    message: string;
  }>;
};

/**
 * A marker left in the document that names who decides it and when. It waits for that decision, so
 * it is not a finding and does not change the verdict.
 */
export type StoredPendingDecision = {
  marker: "_UNDECIDED_" | "_ASSUMPTION_";
  /** Line of the body without frontmatter (whole file for YAML), 1-based. */
  line: number;
  /** Text of that line when graded. */
  anchor: string;
};

export type GradeResult = {
  version: 1;
  document: string;
  path: string;
  target: StoredGradeTarget;
  rubric: string;
  reference?: string;
  verdict: StoredGradeVerdict;
  score: number;
  graded_at: string;
  graded_by: string;
  /**
   * The grader is the roster agent that wrote the document (PJR-K609). Omitted when they differ,
   * when a person wrote it, and when the writer is unknown.
   */
  editor_match?: { editor: string; run_id?: string };
  content_hash: string;
  /** Hashes of the comparison sources and dependencies the grade depended on, keyed by source. */
  source_hashes?: Record<string, string>;
  categories: Record<string, { score: number }>;
  viewpoints: Record<string, { level: number; score: number }>;
  finding_counts: Record<StoredGradeSeverity, number>;
  findings: StoredGradeFinding[];
  /** Handling of the previous findings. Omitted when there were none to show or leave out. */
  previous_findings?: GradePreviousFindingCounts;
  /** Viewpoints to grade again without the previous findings. Omitted when there are none. */
  recheck?: StoredGradeRecheck[];
  /** Markers waiting for a named decision. Omitted when there are none and in earlier results. */
  pending_decisions?: StoredPendingDecision[];
  level_corrections?: StoredGradeLevelCorrection[];
  done_criteria?: Record<string, unknown>;
  /** Size metrics measured without an LLM. Omitted by results recorded before PJR-2Q0G. */
  size_metrics?: GradeSizeMetrics;
  /** Evidence the document was last checked against. Omitted until a pass or a confirm. */
  evidence_baseline?: EvidenceBaseline;
};

export type EvidenceBaselineRef = {
  /** `evidence_refs[].path` as written in the catalog (`<repo>:<path>` included). */
  path: string;
  symbol?: string;
  hash: string;
};

export type EvidenceBaseline = {
  recorded_at: string;
  method: "grade" | "confirm";
  run_id?: string;
  by?: string;
  reason?: string;
  content_hash: string;
  refs: EvidenceBaselineRef[];
};

const SHA256_RE = /^[a-f0-9]{64}$/;

function isEvidenceBaseline(value: unknown): value is EvidenceBaseline {
  if (!isRecord(value)) return false;
  const optionalText = (key: string) =>
    value[key] === undefined || (typeof value[key] === "string" && value[key] !== "");
  return (
    typeof value.recorded_at === "string" &&
    (value.method === "grade" || value.method === "confirm") &&
    optionalText("run_id") &&
    optionalText("by") &&
    optionalText("reason") &&
    (value.method !== "confirm" || typeof value.reason === "string") &&
    typeof value.content_hash === "string" &&
    SHA256_RE.test(value.content_hash) &&
    Array.isArray(value.refs) &&
    value.refs.every(
      (ref) =>
        isRecord(ref) &&
        typeof ref.path === "string" &&
        (ref.symbol === undefined || typeof ref.symbol === "string") &&
        typeof ref.hash === "string" &&
        SHA256_RE.test(ref.hash),
    )
  );
}

export type GradeSizeMetrics = {
  /** Non-whitespace characters of the body, excluding table separator rows and finding comments. */
  characters: number;
  /** Declared sample (doc id) and its characters; omitted when no sample is declared. */
  sample?: string;
  sample_characters?: number;
  sample_ratio?: number;
  /** Items (table rows, sections whose heading has an ID, diagram edges) used for the adjustment. */
  item_rows?: number;
  item_blocks?: number;
  item_edges?: number;
  sample_item_rows?: number;
  sample_item_blocks?: number;
  sample_item_edges?: number;
  /** Sample characters raised for the extra items; equal to sample_characters without them. */
  adjusted_sample_characters?: number;
  adjusted_sample_ratio?: number;
  /** Characters at which the sample ratio becomes a minor / major finding. */
  sample_limit_minor_characters?: number;
  sample_limit_major_characters?: number;
  /** Characters recorded by the previous grade; omitted when it has no size metrics. */
  previous_characters?: number;
  growth_ratio?: number;
  operations_characters?: number;
  operations_ratio?: number;
};

const DOCUMENT_ID_RE = /^[a-z0-9][a-z0-9-:]*$/;
export const SEVERITIES: readonly StoredGradeSeverity[] = ["blocker", "major", "minor", "note"];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isGradeRecheck(value: unknown): value is StoredGradeRecheck {
  return (
    isRecord(value) &&
    typeof value.viewpoint === "string" &&
    Number.isInteger(value.level) &&
    Array.isArray(value.findings) &&
    value.findings.every(
      (finding) =>
        isRecord(finding) &&
        SEVERITIES.includes(finding.severity as StoredGradeSeverity) &&
        (finding.reason === "no-quote" || finding.reason === "quote-not-found") &&
        typeof finding.message === "string",
    )
  );
}

function isPendingDecision(value: unknown): value is StoredPendingDecision {
  return (
    isRecord(value) &&
    (value.marker === "_UNDECIDED_" || value.marker === "_ASSUMPTION_") &&
    Number.isSafeInteger(value.line) &&
    Number(value.line) >= 1 &&
    typeof value.anchor === "string"
  );
}

function isFindingCounts(value: Record<string, unknown>): boolean {
  return SEVERITIES.every(
    (severity) => Number.isSafeInteger(value[severity]) && Number(value[severity]) >= 0,
  );
}

// 件数・要約・再掲の照合が読む項目だけを確かめる。id と anchor は表示にだけ使う。
function isStoredFinding(value: unknown): value is StoredGradeFinding {
  return (
    isRecord(value) &&
    SEVERITIES.includes(value.severity as StoredGradeSeverity) &&
    typeof value.rule === "string" &&
    typeof value.message === "string" &&
    (value.line === undefined || (Number.isSafeInteger(value.line) && Number(value.line) >= 1))
  );
}

/**
 * 中身のハッシュ。Windows の checkout（`core.autocrlf`）で CRLF になっても同じ値になるよう、
 * 改行を LF にそろえてからハッシュする。LF の中身は以前と同じ値になる。
 */
export function gradeContentHash(content: string): string {
  return createHash("sha256").update(normalizeLineEndings(content)).digest("hex");
}

/**
 * Compare a grade with the current document, allowing only its metadata status to differ.
 * Keep the stored hash format: trying the three legal statuses also reads existing results
 * without rewriting them. Other metadata, comments, formatting and body text stay significant.
 */
export function gradeContentMatches(content: string, storedHash: string | undefined): boolean {
  const normalized = normalizeLineEndings(content);
  if (gradeContentHash(normalized) === storedHash) return true;
  if (storedHash === undefined) return false;
  const frontmatter = /^---\n([\s\S]*?)\n---(?:\n|$)/.exec(normalized);
  const yaml = frontmatter?.[1] ?? normalized;
  const offset = frontmatter ? 4 : 0;
  try {
    const parsed = load(yaml);
    if (!isRecord(parsed)) return false;
    const namespace = frontmatter
      ? "specdojo"
      : isRecord(parsed["x-spec-meta"])
        ? "x-spec-meta"
        : undefined;
    const metadata = namespace ? parsed[namespace] : parsed;
    if (!isRecord(metadata)) return false;
    const statuses = ["draft", "ready", "deprecated"];
    if (!statuses.includes(String(metadata.status))) return false;
    // Check the candidate hash first, then parse it to prove that the token belongs to the
    // document's status, rather than a comment, a template, an item or a YAML alias target.
    for (const match of yaml.matchAll(/\b(?:draft|ready|deprecated)\b/g)) {
      if (match[0] !== metadata.status) continue;
      for (const status of statuses) {
        if (status === metadata.status) continue;
        const position = offset + match.index;
        const candidate =
          normalized.slice(0, position) + status + normalized.slice(position + match[0].length);
        if (gradeContentHash(candidate) !== storedHash) continue;
        const expectedMetadata = { ...metadata, status };
        const expected = namespace
          ? { ...parsed, [namespace]: expectedMetadata }
          : expectedMetadata;
        const candidateYaml =
          yaml.slice(0, match.index) + status + yaml.slice(match.index + match[0].length);
        if (isDeepStrictEqual(load(candidateYaml), expected)) return true;
      }
    }
  } catch {
    // Malformed or ambiguous metadata cannot establish that only the status changed.
  }
  return false;
}

/** CRLF と CR を LF にそろえる。 */
export function normalizeLineEndings(content: string): string {
  return content.replace(/\r\n?/g, "\n");
}

export function markdownDocumentId(content: string, path: string): string {
  const match = content.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
  if (!match) throw new Error(`${path}: Markdown frontmatter is required`);
  const parsed = load(match[1]);
  const specdojo = isRecord(parsed) && isRecord(parsed.specdojo) ? parsed.specdojo : undefined;
  const id = specdojo?.id;
  if (typeof id !== "string" || !DOCUMENT_ID_RE.test(id)) {
    throw new Error(`${path}: specdojo.id is required to store a grade result`);
  }
  return id;
}

export function gradeDocumentId(content: string, path: string): string {
  if (!isYamlDocument(path)) return markdownDocumentId(content, path);
  const id = readYamlMetadata(content, path).id;
  if (typeof id !== "string" || !DOCUMENT_ID_RE.test(id)) {
    throw new Error(`${path}: YAML metadata id is required to store a grade result`);
  }
  return id;
}

export function resolveGradeResultsDirectory(
  projectOption?: string,
  rootDir = specdojoRootDir(),
): string {
  const { config } = loadConfig(rootDir);
  if (!config) throw new Error("grade commands require .specdojo/specdojo.config.json");
  const projectId = selectConfigProjectId(config, projectOption, rootDir);
  const project = config.projects[projectId];
  if (!project) throw new Error(`Unknown project: ${projectId}`);
  return resolve(rootDir, getProjectExecutionPath(project), "grade", "results");
}

// ファイル名では名前空間区切りの ":" を "." に置き換える（Windows で ":" は使えない）。
// DOCUMENT_ID_RE は "." を許さないため、置換後も元の id と一対一に対応する。
export function gradeResultFileName(documentId: string): string {
  if (!DOCUMENT_ID_RE.test(documentId)) {
    throw new Error(`Invalid grade result document id: ${documentId}`);
  }
  return `${documentId.replace(/:/g, ".")}.yaml`;
}

export function gradeResultPath(resultsDirectory: string, documentId: string): string {
  return join(resultsDirectory, gradeResultFileName(documentId));
}

export function gradeResultPathForDocument(opts: {
  documentPath: string;
  project?: string;
  rootDir?: string;
  resultsDirectory?: string;
}): string {
  const rootDir = opts.rootDir ?? specdojoRootDir();
  const absolute = resolve(rootDir, opts.documentPath);
  const content = readFileSync(absolute, "utf8");
  const { config } = loadConfig(rootDir);
  const project = config?.projects[selectConfigProjectId(config, opts.project, rootDir)];
  const documentRealPath = comparableRealPath(absolute);
  // 宣言済み repo の実体で判定し、相対・絶対パスや worktree の配置によらず同じ場所を使う。
  const repo = (project?.repos ?? [])
    .map((entry) => {
      const root = resolveRepoRoot(rootDir, entry);
      return { name: entry.name, root: existsSync(root) ? comparableRealPath(root) : root };
    })
    .sort((a, b) => b.root.length - a.root.length)
    .find(({ root }) => {
      const rel = relative(root, documentRealPath);
      return rel !== ".." && !rel.startsWith(`..${sep}`) && !isAbsolute(rel);
    });
  const resultsDirectory = opts.resultsDirectory
    ? resolve(rootDir, opts.resultsDirectory)
    : resolveGradeResultsDirectory(opts.project, rootDir);
  return gradeResultPath(
    repo ? join(resultsDirectory, repo.name) : resultsDirectory,
    gradeDocumentId(content, opts.documentPath),
  );
}

export function parseGradeResult(content: string, path: string): GradeResult {
  const parsed = load(content);
  if (!isRecord(parsed)) throw new Error(`${path}: grade result must be a mapping`);
  const result = parsed as Partial<GradeResult>;
  if (
    result.version !== 1 ||
    typeof result.document !== "string" ||
    typeof result.path !== "string" ||
    (result.target !== "kata" && result.target !== "deliverable") ||
    typeof result.rubric !== "string" ||
    (result.verdict !== "pass" && result.verdict !== "needs-work" && result.verdict !== "fail") ||
    !Number.isSafeInteger(result.score) ||
    typeof result.graded_at !== "string" ||
    typeof result.graded_by !== "string" ||
    typeof result.content_hash !== "string" ||
    !isRecord(result.categories) ||
    !isRecord(result.viewpoints) ||
    !isRecord(result.finding_counts) ||
    !Array.isArray(result.findings)
  ) {
    throw new Error(`${path}: invalid grade result`);
  }
  if (!isFindingCounts(result.finding_counts)) {
    throw new Error(
      `${path}: invalid finding_counts: every severity needs a non-negative integer (${SEVERITIES.join(", ")})`,
    );
  }
  const invalidFinding = result.findings.findIndex((finding) => !isStoredFinding(finding));
  if (invalidFinding >= 0) {
    throw new Error(
      `${path}: invalid findings[${invalidFinding}]: severity, rule, message, and a positive line are needed`,
    );
  }
  if (
    result.source_hashes !== undefined &&
    (!isRecord(result.source_hashes) ||
      Object.values(result.source_hashes).some(
        (hash) => typeof hash !== "string" || !/^[a-f0-9]{64}$/.test(hash),
      ))
  ) {
    throw new Error(`${path}: source_hashes must map sources to SHA-256 hex digests`);
  }
  if (
    result.size_metrics !== undefined &&
    (!isRecord(result.size_metrics) ||
      !Number.isSafeInteger(result.size_metrics.characters) ||
      Object.entries(result.size_metrics).some(([key, value]) =>
        key === "sample" ? typeof value !== "string" : typeof value !== "number",
      ))
  ) {
    throw new Error(`${path}: size_metrics must record numeric size metrics`);
  }
  if (
    result.editor_match !== undefined &&
    (!isRecord(result.editor_match) ||
      typeof result.editor_match.editor !== "string" ||
      result.editor_match.editor === "" ||
      (result.editor_match.run_id !== undefined &&
        (typeof result.editor_match.run_id !== "string" || result.editor_match.run_id === "")))
  ) {
    throw new Error(`${path}: invalid editor_match`);
  }
  if (result.evidence_baseline !== undefined && !isEvidenceBaseline(result.evidence_baseline)) {
    throw new Error(`${path}: invalid evidence_baseline`);
  }
  if (
    result.recheck !== undefined &&
    (!Array.isArray(result.recheck) || !result.recheck.every(isGradeRecheck))
  ) {
    throw new Error(`${path}: invalid recheck`);
  }
  if (
    result.pending_decisions !== undefined &&
    (!Array.isArray(result.pending_decisions) || !result.pending_decisions.every(isPendingDecision))
  ) {
    throw new Error(`${path}: invalid pending_decisions`);
  }
  for (const finding of result.findings) {
    if (finding.cause !== undefined && !isFindingCause(finding.cause)) {
      throw new Error(`${path}: invalid finding cause`);
    }
  }
  return result as GradeResult;
}

export function gradeFindingDisplayMessage(finding: StoredGradeFinding): string {
  return finding.message_ja?.trim() || finding.message;
}

/** `vp-a (level 2), vp-b (level 3)`, or undefined when no viewpoint needs a recheck. */
export function gradeRecheckSummary(result: Pick<GradeResult, "recheck">): string | undefined {
  if (!result.recheck?.length) return undefined;
  return result.recheck.map((entry) => `${entry.viewpoint} (level ${entry.level})`).join(", ");
}

/** `_UNDECIDED_ 2, _ASSUMPTION_ 1`, or undefined when no marker waits for a decision. */
export function gradePendingSummary(
  result: Pick<GradeResult, "pending_decisions">,
): string | undefined {
  if (!result.pending_decisions?.length) return undefined;
  const counts = new Map<string, number>();
  for (const { marker } of result.pending_decisions) {
    counts.set(marker, (counts.get(marker) ?? 0) + 1);
  }
  return [...counts].map(([marker, count]) => `${marker} ${count}`).join(", ");
}

/** Command that settles the recheck: a grade that is not shown the previous findings. */
export function gradeRecheckCommand(
  result: Pick<GradeResult, "target" | "path">,
  project?: string,
): string {
  return [
    "specdojo grade run",
    ...(project ? [`--project ${project}`] : []),
    `--target ${result.target} --path ${result.path}`,
    "--run-id <new-run-id> --without-previous-findings",
  ].join(" ");
}

export function readGradeResult(path: string): GradeResult | undefined {
  if (!existsSync(path)) return undefined;
  return parseGradeResult(readFileSync(path, "utf8"), path);
}

export function readGradeResultForDocument(opts: {
  documentPath: string;
  project?: string;
  rootDir?: string;
}): GradeResult | undefined {
  return readGradeResult(gradeResultPathForDocument(opts));
}

export function gradeFindingCount(result: GradeResult): number {
  return SEVERITIES.reduce((sum, severity) => sum + result.finding_counts[severity], 0);
}
