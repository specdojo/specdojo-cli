import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join, relative, sep } from "node:path";
import {
  runLogPath,
  runnerRecordPrefixes,
  taskEvidencePaths,
  taskRecordPaths,
} from "./run-records.js";
import type { RateLimitRecoveryEvent } from "./run/shared.js";
import { ensureDir, safeSlug } from "./shared.js";
import type { AgentStageRole } from "./types.js";
import { gitOutput, gitResult } from "./worktree.js";

import { isCondenseRecords, type CondenseRecord } from "../shared/condense-records.js";
import type { LocalConfigOverride } from "../shared/local-config.js";
import { refusedGitReason } from "../shared/git-pointer.js";
import { loadConfig } from "../shared/specdojo-config.js";
import {
  hasPrivateRepos,
  PRIVATE_CONTENT_NOTICE,
  privateStreamNotice,
  refreshPrivateRepoContent,
} from "../shared/private-repos.js";
import {
  recordJson,
  redactRecordIdentifier,
  redactRecordText,
  registerTaskRecordPaths,
} from "../shared/record-paths.js";

const MAX_LOG_BYTES = 64 * 1024;
export const MAX_CHANGE_FILES = 1_000;
const MAX_FINAL_MESSAGE_LENGTH = 4_000;
const MAX_HANDOFF_ITEMS = 100;
const MAX_HANDOFF_LENGTH = 4_000;
const MAX_COMMIT_BODIES = 50;
const MAX_COMMIT_BODY_LENGTH = 8_000;
// Longer than any usable subject, so the runner can still record why a long one was rejected.
const MAX_COMMIT_SUBJECT_LENGTH = 500;
const COMMIT_BODY_REPO_PATTERN = /^[a-z0-9-]+$/u;
const MAX_DIFF_SUMMARY_LENGTH = 4_000;
const MAX_VALIDATIONS = 50;
const MAX_VALIDATION_COMMAND_LENGTH = 500;
const MAX_VALIDATION_SUMMARY_LENGTH = 1_000;

export type EvidenceValidation = {
  id?: string;
  source?: "executor" | "runner";
  /** Repository the runner ran the validation in (`project` or a declared product repository). */
  repo?: string;
  command: string;
  status: "passed" | "failed" | "not_run" | "not_applicable" | "requires_human";
  summary: string;
  /** Why an executor validation does not apply. Required when status is `not_applicable`. */
  reason?: string;
  /**
   * PJR-9X52: test files a runner validation configured with `related` ran, and why. Absent
   * for validations that always run the full suite.
   */
  test_selection?: EvidenceTestSelection;
  /**
   * PJR-C7XK: content of the product worktree when the runner started its validations. The
   * integration commit skips a covered hook only while the content is the same.
   */
  content_fingerprint?: string;
  /** When the runner started the validation. Absent when it did not run. */
  started_at?: string;
  /** Run time in milliseconds, without the wait for the parent-validation slot. */
  duration_ms?: number;
  /** Time the batch waited for the slot. Every validation of a batch carries the same value. */
  gate_wait_ms?: number;
  /** Redacted end of the output, only for a runner validation that ran and failed. */
  output_tail?: { stdout?: string; stderr?: string };
};

export type EvidenceTestSelection = {
  mode: "related" | "full";
  reason: string;
  /** Test files that ran (related mode). */
  selected_tests?: string[];
  /** Test files of the same kind that did not run (related mode). */
  omitted_tests?: string[];
};

export type EvidenceTargetCoverage = {
  target: string;
  status: "changed" | "unchanged";
  path?: string;
  reason: string;
};

export type EvidenceCommitBody = {
  repo: string;
  body: string;
};

export type EvidenceCommitSubject = {
  repo: string;
  subject: string;
};

export type EvidenceExcludedCoverageTarget = {
  target: string;
  reason: string;
};

export type ExecEvidence = {
  schema_version: 1;
  task_id: string;
  run_id: string;
  stage: {
    role: AgentStageRole;
    actor: string;
    status: "succeeded" | "failed" | "rate_limited";
    started_at: string;
    completed_at: string;
    exit_code: number | null;
    attempts: number;
  };
  changes: Array<{ path: string; status: string }>;
  /** Files materially changed during this executor attempt, excluding pre-existing worktree changes. */
  attempt_changes?: Array<{ path: string; status: string }>;
  diff_summary: {
    files_changed: number;
    summary: string;
  };
  validations: EvidenceValidation[];
  /**
   * Failed runner validations that a later revalidation of the same attempt replaced, oldest
   * first. History only: the outcome of the run is judged from `validations`.
   */
  superseded_failures?: EvidenceValidation[];
  /** Executor-reported disposition of plan targets. Required by the runner on executor resume. */
  target_coverage?: EvidenceTargetCoverage[];
  /** Runner-excluded lower-bound targets that no longer exist and have no diff (PJR-FGKB). */
  excluded_coverage_targets?: EvidenceExcludedCoverageTarget[];
  /** Runner-recorded pinned-agent rate-limit/connection recovery history for this stage. */
  rate_limit_events?: RateLimitRecoveryEvent[];
  final_message: string;
  /** Task completion, independent of process exit status. Absent legacy reports imply complete. */
  completion_status?: "complete" | "incomplete";
  /** Executor notes preserved mechanically in the edit result handoff. Optional for legacy evidence. */
  handoff?: string[];
  /** Executor-written product commit bodies, one per repository (PJR-3KWM). Optional. */
  commit_bodies?: EvidenceCommitBody[];
  /** Executor-written product commit subjects, one per repository (PJR-5VSS). Optional. */
  commit_subjects?: EvidenceCommitSubject[];
  condense_records?: CondenseRecord[];
  /** Repository settings taken from `.specdojo/specdojo.local.config.json` for this run. */
  local_config_overrides?: LocalConfigOverride[];
  /** Runner-derived reason for process failure, protection, or incomplete work. */
  block_reason?: string;
  command?: {
    shell: string;
    value: string;
    exit_code: number | null;
    stdout_ref: string;
    stderr_ref: string;
    /** Redacted, bounded content stored at stdout_ref. Optional for legacy evidence. */
    stdout?: string;
    /** Redacted, bounded content stored at stderr_ref. Optional for legacy evidence. */
    stderr?: string;
  };
  log_refs: Array<{
    kind: "agent-output-excerpt" | "command-stdout" | "command-stderr" | "parent-validation-output";
    path: string;
    bytes: number;
    truncated: boolean;
  }>;
};

export type RecordCommandEvidenceInput = {
  repoRoot: string;
  worktreePath: string;
  executionPath: string;
  taskId: string;
  runId: string;
  actor: string;
  command: string;
  shell: string;
  startedAt: string;
  completedAt: string;
  exitCode: number | null;
  stdout: string;
  stderr: string;
  stdoutTruncated?: boolean;
  stderrTruncated?: boolean;
  error?: string;
  /** A configured non-zero outcome accepted by the Job runner (for example, partial success). */
  accepted?: boolean;
  /** Writes step-labelled files into the run directory instead of a separate evidence directory. */
  stepLabel?: string;
};

export type RecordExecutorEvidenceInput = {
  repoRoot: string;
  worktreePath: string;
  executionPath: string;
  taskId: string;
  runId: string;
  actor: string;
  status: ExecEvidence["stage"]["status"];
  startedAt: string;
  completedAt: string;
  exitCode: number | null;
  attempts: number;
  stdout: string;
  stderr: string;
  changesBeforeAttempt?: WorktreeChangeSnapshot;
  parentValidations?: EvidenceValidation[];
  /**
   * Product worktrees of a multi-repository task (PJR-98G4). Their changes are recorded as
   * `<name>:<path>` beside the project worktree changes, which keep their bare paths.
   */
  productWorktrees?: readonly EvidenceProductWorktree[];
  rateLimitEvents?: RateLimitRecoveryEvent[];
};

export type EvidenceProductWorktree = { name: string; path: string };

export type BuildExecutorEvidenceInput = Omit<
  RecordExecutorEvidenceInput,
  "repoRoot" | "worktreePath" | "executionPath" | "changesBeforeAttempt" | "productWorktrees"
> & {
  changes: ExecEvidence["changes"];
  attemptChanges?: ExecEvidence["changes"];
  diffStat: string;
  logRefPath: string;
  parentValidations?: EvidenceValidation[];
  localConfigOverrides?: readonly LocalConfigOverride[];
};

export type RecordReporterFailureOutputInput = {
  worktreePath: string;
  evidencePath: string;
  evidence: ExecEvidence;
  invocationOutputs: Array<{ stdout: string; stderr: string }>;
};

export type RecordParentValidationFailureOutputInput = {
  worktreePath: string;
  evidencePath: string;
  evidence: ExecEvidence;
  failureOutputs: readonly {
    label: string;
    exitCode: number | null;
    stdout: string;
    stderr: string;
    error?: string;
    timedOut?: boolean;
    stdoutTruncated?: boolean;
    stderrTruncated?: boolean;
    durationMs?: number;
    stage?: string;
  }[];
};

type ExecutorReport = {
  final_message?: unknown;
  completion_status?: unknown;
  handoff?: unknown;
  commit_bodies?: unknown;
  commit_subjects?: unknown;
  condense_records?: unknown;
  validations?: unknown;
  target_coverage?: unknown;
};

const REPORT_PATTERN =
  /<specdojo_executor_evidence>\s*([\s\S]*?)\s*<\/specdojo_executor_evidence>/giu;

function truncate(value: string, limit: number): string {
  if (value.length <= limit) return value;
  return `${value.slice(0, Math.max(0, limit - 1))}…`;
}

// 記録へ書く文は、鍵の伏せ字に加えて絶対パスを印へ置き換える（PJR-J6YD）。切り詰めより先に通す。
// ログにも端末の制御コードは残さない。残すと伏せる値を確実に見分けられず、読むのは人の目・検索・
// agent なので、色や位置の指定は要らない。
function boundedLog(value: string): { content: string; truncated: boolean } {
  return truncateLog(redactRecordText(value));
}

function truncateLog(redacted: string): { content: string; truncated: boolean } {
  const buffer = Buffer.from(redacted, "utf8");
  if (buffer.byteLength <= MAX_LOG_BYTES) {
    return { content: redacted, truncated: false };
  }
  let end = MAX_LOG_BYTES;
  while (end > 0 && (buffer[end] & 0xc0) === 0x80) end--;
  return {
    content: buffer.subarray(0, end).toString("utf8"),
    truncated: true,
  };
}

export { redactSensitiveText } from "./shared.js";

function boundedText(value: unknown, limit: number): string {
  return truncate(typeof value === "string" ? redactRecordText(value).trim() : "", limit);
}

/** {@link boundedText} for paths and commands, which are read back and compared. */
function boundedIdentifier(value: unknown, limit: number): string {
  return truncate(typeof value === "string" ? redactRecordIdentifier(value).trim() : "", limit);
}

// agent は非公開のリポジトリも読めるため、宣言があれば agent の出力は丸ごと省く。照合では、
// 符号化や折り返しで形の変わった写りを防げない。
function agentStream(value: string): string {
  return hasPrivateRepos() ? privateStreamNotice(value) : value;
}

function executorBlockReason(status: ExecEvidence["stage"]["status"], stderr: string): string {
  if (status === "rate_limited") return "executor rate limit reached";
  // 1 行だけを採ると、複数行にわたる値を見分けられなくなるため、先に全体を伏せる。
  const lines = redactRecordText(stderr)
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
  const tagged = lines.find((line) => /^(blocked|review-blocked):/iu.test(line));
  // 最後の行は agent が読んだファイルの一部のことがある。短い行は照合できないため使わない。
  const detail = tagged ?? (hasPrivateRepos() ? undefined : lines.at(-1));
  return boundedText(
    detail ? `agent exited with non-zero code: ${detail}` : "agent exited with non-zero code",
    MAX_VALIDATION_SUMMARY_LENGTH,
  );
}

// PJR-3KWM: a malformed entry is dropped, not fatal; the commit then keeps the legacy shape. A
// repository reported twice keeps its last text. Commit subjects (PJR-5VSS) follow the same rules.
function parseCommitTexts(
  value: unknown,
  key: "body" | "subject",
  limit: number,
): Array<[repo: string, text: string]> {
  if (!Array.isArray(value)) return [];
  const texts = new Map<string, string>();
  for (const item of value.slice(0, MAX_COMMIT_BODIES)) {
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const candidate = item as Record<string, unknown>;
    const repo = typeof candidate.repo === "string" ? candidate.repo.trim() : "";
    const text = boundedText(candidate[key], limit);
    if (!COMMIT_BODY_REPO_PATTERN.test(repo) || !text) continue;
    texts.delete(repo);
    texts.set(repo, text);
  }
  return [...texts];
}

export function parseExecutorReport(stdout: string): {
  finalMessage: string;
  completionStatus?: ExecEvidence["completion_status"];
  handoff: string[];
  commitBodies?: EvidenceCommitBody[];
  commitSubjects?: EvidenceCommitSubject[];
  validations: EvidenceValidation[];
  targetCoverage: EvidenceTargetCoverage[];
  condenseRecords?: CondenseRecord[];
} {
  const matches = [...stdout.matchAll(REPORT_PATTERN)];
  const raw = matches.at(-1)?.[1];
  let report: ExecutorReport = {};
  if (raw) {
    try {
      const parsed: unknown = JSON.parse(raw);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        report = parsed as ExecutorReport;
      }
    } catch {
      // A malformed optional report must not discard the executor's process outcome.
    }
  }

  const validations: EvidenceValidation[] = [];
  if (Array.isArray(report.validations)) {
    for (const item of report.validations.slice(0, MAX_VALIDATIONS)) {
      if (!item || typeof item !== "object" || Array.isArray(item)) continue;
      const candidate = item as Record<string, unknown>;
      const command = boundedIdentifier(candidate.command, MAX_VALIDATION_COMMAND_LENGTH);
      const status = candidate.status;
      if (
        !command ||
        (status !== "passed" &&
          status !== "failed" &&
          status !== "not_run" &&
          status !== "not_applicable" &&
          status !== "requires_human")
      ) {
        continue;
      }
      validations.push({
        source: "executor",
        command,
        status,
        summary: boundedText(candidate.summary, MAX_VALIDATION_SUMMARY_LENGTH),
        ...(status === "not_applicable"
          ? { reason: boundedText(candidate.reason, MAX_VALIDATION_SUMMARY_LENGTH) }
          : {}),
      });
    }
  }

  const targetCoverage: EvidenceTargetCoverage[] = [];
  if (Array.isArray(report.target_coverage)) {
    for (const item of report.target_coverage.slice(0, MAX_CHANGE_FILES)) {
      if (!item || typeof item !== "object" || Array.isArray(item)) continue;
      const candidate = item as Record<string, unknown>;
      const target = boundedIdentifier(candidate.target, 1_000);
      const status = candidate.status;
      const path = boundedIdentifier(candidate.path, 1_000);
      const reason = boundedText(candidate.reason, MAX_VALIDATION_SUMMARY_LENGTH);
      if (!target || (status !== "changed" && status !== "unchanged")) continue;
      targetCoverage.push({
        target,
        status,
        ...(path ? { path } : {}),
        reason,
      });
    }
  }

  const invalidCondense =
    report.condense_records !== undefined && !isCondenseRecords(report.condense_records);
  if (invalidCondense) {
    report.completion_status = "incomplete";
    report.final_message =
      "Invalid condense_records; supply records matching condense-records.schema.yaml";
  }
  const condenseRecords = isCondenseRecords(report.condense_records)
    ? report.condense_records.map((record) => ({
        ...record,
        location: boundedText(record.location, 4000),
        reason: boundedText(record.reason, 4000),
        cause:
          record.cause.type === "kata"
            ? { ...record.cause, location: boundedText(record.cause.location, 4000) }
            : record.cause,
      }))
    : undefined;
  const output = stdout.replace(REPORT_PATTERN, "").trim();
  const fallback = output && hasPrivateRepos() ? PRIVATE_CONTENT_NOTICE : output;
  const handoff = Array.isArray(report.handoff)
    ? report.handoff
        .slice(0, MAX_HANDOFF_ITEMS)
        .map((item) => boundedText(item, MAX_HANDOFF_LENGTH))
        .filter(Boolean)
    : [];
  const commitBodies = parseCommitTexts(report.commit_bodies, "body", MAX_COMMIT_BODY_LENGTH).map(
    ([repo, body]) => ({ repo, body }),
  );
  const commitSubjects = parseCommitTexts(
    report.commit_subjects,
    "subject",
    MAX_COMMIT_SUBJECT_LENGTH,
  ).map(([repo, subject]) => ({ repo, subject }));
  const rawStatus = report.completion_status;
  const normalizedStatus =
    typeof rawStatus === "string" ? rawStatus.trim().toLowerCase() : rawStatus;
  const invalidStatus =
    rawStatus !== undefined &&
    normalizedStatus !== "complete" &&
    normalizedStatus !== "completed" &&
    normalizedStatus !== "incomplete";
  const statusDetail = invalidStatus
    ? `Invalid completion_status ${boundedText(JSON.stringify(rawStatus), 200)}; accepted values: complete, completed, incomplete. `
    : "";
  return {
    finalMessage: boundedText(
      statusDetail + boundedText(report.final_message ?? fallback, MAX_FINAL_MESSAGE_LENGTH),
      MAX_FINAL_MESSAGE_LENGTH,
    ),
    ...(commitBodies.length > 0 ? { commitBodies } : {}),
    ...(commitSubjects.length > 0 ? { commitSubjects } : {}),
    ...(report.completion_status !== undefined
      ? {
          completionStatus:
            normalizedStatus === "complete" || normalizedStatus === "completed"
              ? ("complete" as const)
              : ("incomplete" as const),
        }
      : {}),
    handoff,
    validations,
    targetCoverage,
    ...(condenseRecords ? { condenseRecords } : {}),
  };
}

/** A successful process or validation batch cannot override an explicit incomplete report. */
export function executorCompletionFailure(
  evidence: Pick<ExecEvidence, "completion_status" | "final_message">,
): string | undefined {
  if (evidence.completion_status !== "incomplete") return undefined;
  const detail = boundedText(evidence.final_message, MAX_VALIDATION_SUMMARY_LENGTH);
  return boundedText(
    detail ? `executor reported incomplete: ${detail}` : "executor reported incomplete",
    MAX_VALIDATION_SUMMARY_LENGTH,
  );
}

/** Approach-specific envelope fields the runner needs from the executor before the reporter. */
export type ExecutorReportContract = {
  approach?: string;
  mode?: string;
};

/**
 * Returns why the executor envelope lacks a field the approach requires, or undefined when the
 * contract holds. Only `condense` currently requires an extra field (`condense_records`).
 */
export function executorReportContractFailure(
  evidence: Pick<ExecEvidence, "condense_records">,
  contract: ExecutorReportContract,
): string | undefined {
  if (contract.approach !== "condense" || (contract.mode ?? "edit") !== "edit") return undefined;
  if (isCondenseRecords(evidence.condense_records)) return undefined;
  return "executor evidence lacks valid condense_records required by approach condense (report [] when there are no candidates)";
}

/** Recovery command for a task whose executor stage must be redone in the kept worktree. */
export function executorStageResumeHint(
  target: { kind: "schedule"; taskId: string } | { kind: "register"; itemId: string },
): string {
  const command =
    target.kind === "schedule"
      ? `specdojo exec resume --task ${target.taskId} --resume-from executor`
      : `specdojo exec run --register ${target.itemId} --worktree --resume --resume-from executor`;
  return `${command} (add --executor-by <nickname> to switch the executor agent)`;
}

/**
 * Checks the approach contract before the reporter stage. On failure the evidence is marked as an
 * incomplete executor report and persisted, so resume selects the executor stage instead of
 * re-running only the reporter on the same evidence.
 */
export function enforceExecutorReportContract(input: {
  evidence: ExecEvidence;
  evidencePath: string;
  contract: ExecutorReportContract;
  resumeHint: string;
}): string | undefined {
  const failure = executorReportContractFailure(input.evidence, input.contract);
  if (!failure) return undefined;
  const reason = boundedText(
    `${failure}; next: ${input.resumeHint}`,
    MAX_VALIDATION_SUMMARY_LENGTH,
  );
  input.evidence.completion_status = "incomplete";
  input.evidence.block_reason = reason;
  writeExecutorEvidence(input.evidencePath, input.evidence);
  return reason;
}

function normalizedEvidencePath(value: string): string | null {
  const normalized = value.replaceAll("\\", "/").replace(/^\.\//u, "");
  if (
    !normalized ||
    normalized.startsWith("/") ||
    /^[A-Za-z]:\//u.test(normalized) ||
    normalized.split("/").includes("..")
  ) {
    return null;
  }
  return normalized;
}

function changedEvidencePaths(changes: readonly ExecEvidence["changes"][number][]): Set<string> {
  const paths = new Set<string>();
  for (const change of changes) {
    // Rename/copy entries use "old -> new". Either side is sufficient to prove that the target
    // was handled, and both remain repository-relative paths produced by git status.
    for (const value of change.path.split(" -> ")) {
      const normalized = normalizedEvidencePath(value);
      if (normalized) paths.add(normalized);
    }
  }
  return paths;
}

/**
 * Splits lower-bound coverage targets into those that still need an executor disposition and
 * those that vanished: every side of the path is absent from the working tree and the cumulative
 * git status (so it is neither tracked in HEAD nor part of the diff the integration would carry).
 * A file an interrupted attempt created by mistake and that was deleted before resume falls into
 * the second group (PJR-FGKB). `<name>:<path>` targets resolve against the named product worktree.
 */
export function partitionVanishedCoverageTargets(
  worktreePath: string,
  productWorktrees: readonly EvidenceProductWorktree[],
  targets: readonly string[],
): { kept: string[]; excluded: EvidenceExcludedCoverageTarget[] } {
  const statusPaths = changedEvidencePaths(
    repoStatusChanges(worktreePath, productWorktrees).map(({ path, status }) => ({ path, status })),
  );
  const productRoots = new Map(productWorktrees.map((product) => [product.name, product.path]));
  const existsOnDisk = (value: string): boolean => {
    const separator = value.indexOf(":");
    const productRoot = separator > 0 ? productRoots.get(value.slice(0, separator)) : undefined;
    const local = productRoot ? value.slice(separator + 1) : value;
    const normalized = normalizedEvidencePath(local);
    // Paths that cannot be resolved safely stay in the lower bound for the executor to explain.
    if (!normalized) return true;
    return existsSync(join(productRoot ?? worktreePath, ...normalized.split("/")));
  };
  const kept: string[] = [];
  const excluded: EvidenceExcludedCoverageTarget[] = [];
  for (const target of targets) {
    const sides = target.split(" -> ").map((side) => side.trim());
    const vanished = sides.every(
      (side) =>
        side && !statusPaths.has(normalizedEvidencePath(side) ?? side) && !existsOnDisk(side),
    );
    if (vanished) {
      excluded.push({
        target,
        reason:
          "changed by an earlier attempt, but absent from the working tree and the cumulative diff at resume",
      });
    } else {
      kept.push(target);
    }
  }
  return { kept, excluded };
}

export type WorktreeChangeSnapshot = ReadonlyMap<string, string>;

function changeFingerprint(worktreePath: string, change: ExecEvidence["changes"][number]): string {
  const hashes = change.path.split(" -> ").map((path) => {
    try {
      return gitOutput(worktreePath, ["hash-object", "--", path]).trim();
    } catch {
      return "missing";
    }
  });
  return `${change.status}\0${hashes.join("\0")}`;
}

/** Captures bounded fingerprints of the current cumulative worktree diff without storing content. */
export function snapshotWorktreeChanges(
  worktreePath: string,
  productWorktrees: readonly EvidenceProductWorktree[] = [],
): WorktreeChangeSnapshot {
  return new Map(
    repoStatusChanges(worktreePath, productWorktrees)
      .slice(0, MAX_CHANGE_FILES)
      .map((change) => [change.path, changeFingerprint(change.root, change.local)]),
  );
}

type RepoStatusChange = {
  /** Path recorded in evidence (`<name>:<path>` for product repositories). */
  path: string;
  status: string;
  /** Worktree the change belongs to and its repository-relative form, for fingerprints. */
  root: string;
  local: { path: string; status: string };
};

function qualifyEvidencePath(name: string, path: string): string {
  // Rename entries are "old -> new"; qualify each side so both stay attributable to the repository.
  return path
    .split(" -> ")
    .map((side) => `${name}:${side}`)
    .join(" -> ");
}

// PJR-98G4: プロジェクト worktree の変更は従来どおり相対パス、プロダクト worktree の変更は
// `<name>:<path>` で記録する。targets・paths の `<repo>:<path>` と同じ書式にそろえる。
function repoStatusChanges(
  worktreePath: string,
  productWorktrees: readonly EvidenceProductWorktree[],
): RepoStatusChange[] {
  return [
    ...parseStatusPaths(worktreePath).map((change) => ({
      ...change,
      root: worktreePath,
      local: change,
    })),
    ...productWorktrees.flatMap((product) =>
      parseStatusPaths(product.path).map((change) => ({
        path: qualifyEvidencePath(product.name, change.path),
        status: change.status,
        root: product.path,
        local: change,
      })),
    ),
  ];
}

function productDiffStat(productWorktrees: readonly EvidenceProductWorktree[]): string {
  return productWorktrees
    .map((product) => {
      if (refusedGitReason(product.path)) return "";
      const stat = gitOutput(product.path, ["diff", "--stat", "HEAD", "--"]).trim();
      return stat ? `[${product.name}]\n${stat}` : "";
    })
    .filter(Boolean)
    .join("\n");
}

/**
 * Validates the stricter completion contract used when an interrupted executor is resumed.
 * A changed target must point at a path present in the cumulative worktree diff; an unchanged
 * target must carry a concrete reason that can be preserved in the result by the reporter path.
 */
export function validateResumedTargetCoverage(
  targets: readonly string[],
  evidence: ExecEvidence,
): { ok: true } | { ok: false; reason: string } {
  const expected = [...new Set(targets.map((target) => target.trim()).filter(Boolean))];
  if (expected.length === 0) return { ok: true };

  const coverage = evidence.target_coverage ?? [];
  const byTarget = new Map<string, EvidenceTargetCoverage>();
  const duplicates = new Set<string>();
  for (const entry of coverage) {
    if (byTarget.has(entry.target)) duplicates.add(entry.target);
    else byTarget.set(entry.target, entry);
  }
  if (duplicates.size > 0) {
    return {
      ok: false,
      reason: `resumed executor target coverage has duplicate entries: ${[...duplicates].join(", ")}`,
    };
  }

  const missing = expected.filter((target) => !byTarget.has(target));
  if (missing.length > 0) {
    return {
      ok: false,
      reason: `resumed executor did not account for every plan target: ${missing.join(", ")}`,
    };
  }

  const changedPaths = changedEvidencePaths(evidence.changes);
  for (const target of expected) {
    const entry = byTarget.get(target)!;
    if (entry.status === "unchanged") {
      if (!entry.reason.trim()) {
        return {
          ok: false,
          reason: `resumed executor reported an unchanged target without a reason: ${target}`,
        };
      }
      continue;
    }

    const path = entry.path ? normalizedEvidencePath(entry.path) : null;
    if (!path) {
      return {
        ok: false,
        reason: `resumed executor reported a changed target without a valid repository-relative path: ${target}`,
      };
    }
    // Product-repository changes are recorded as `<repo>:<path>`, while an executor may report
    // the coverage `path` relative to that repository. Qualify it with the target's prefix
    // (PJR-5T1G); an already-qualified path, or one with another prefix, is compared as is.
    const targetRepo = /^([A-Za-z0-9_-]+):/u.exec(target)?.[1];
    const qualified =
      targetRepo && !/^[A-Za-z0-9_-]+:/u.test(path) ? `${targetRepo}:${path}` : undefined;
    if (!changedPaths.has(path) && !(qualified && changedPaths.has(qualified))) {
      return {
        ok: false,
        reason: `resumed executor target path is absent from the cumulative worktree diff: ${target} (${path})`,
      };
    }
  }
  return { ok: true };
}

function parseStatusPaths(worktreePath: string): Array<{ path: string; status: string }> {
  // A working tree whose `.git` the agent pointed elsewhere: the block is recorded without Git.
  if (refusedGitReason(worktreePath)) return [];
  const output = gitOutput(worktreePath, [
    "status",
    "--porcelain=v1",
    "-z",
    "--untracked-files=all",
  ]);
  const records = output.split("\0").filter(Boolean);
  const changes: Array<{ path: string; status: string }> = [];
  for (let index = 0; index < records.length; index++) {
    const record = records[index];
    if (record.length < 4) continue;
    const status = record.slice(0, 2).trim() || "modified";
    let path = record.slice(3);
    if ((status.includes("R") || status.includes("C")) && records[index + 1]) {
      path = `${records[++index]} -> ${path}`;
    }
    changes.push({ path: path.split(sep).join("/"), status });
  }
  return changes;
}

function repoRelative(repoRoot: string, path: string): string {
  return relative(repoRoot, path).split(sep).join("/");
}

export function buildExecutorEvidence(input: BuildExecutorEvidenceInput): {
  evidence: ExecEvidence;
  logExcerpt: string;
} {
  const report = parseExecutorReport(input.stdout);
  const parentValidations = input.parentValidations ?? [];
  const validations = [
    ...report.validations.slice(0, Math.max(0, MAX_VALIDATIONS - parentValidations.length)),
    ...parentValidations.slice(0, MAX_VALIDATIONS),
  ].slice(0, MAX_VALIDATIONS);
  const changes = input.changes.slice(0, MAX_CHANGE_FILES).map((change) => ({
    path: boundedIdentifier(change.path, 1_000),
    status: boundedText(change.status, 40),
  }));
  const attemptChanges = (input.attemptChanges ?? []).slice(0, MAX_CHANGE_FILES).map((change) => ({
    path: boundedIdentifier(change.path, 1_000),
    status: boundedText(change.status, 40),
  }));
  // 切れた秘密鍵の伏せ字がもう一方の出力まで及ばないよう、別々に伏せてからつなぐ。
  const boundedOutput = truncateLog(
    [input.stdout, input.stderr]
      .map((stream) => redactRecordText(agentStream(stream)))
      .join("\n")
      .trim(),
  );
  const logExcerpt = boundedOutput.content;
  return {
    logExcerpt,
    evidence: {
      schema_version: 1,
      task_id: input.taskId,
      run_id: input.runId,
      stage: {
        role: "executor",
        actor: input.actor,
        status: input.status,
        started_at: input.startedAt,
        completed_at: input.completedAt,
        exit_code: input.exitCode,
        attempts: input.attempts,
      },
      changes,
      ...(input.attemptChanges ? { attempt_changes: attemptChanges } : {}),
      diff_summary: {
        files_changed: changes.length,
        summary: boundedText(input.diffStat, MAX_DIFF_SUMMARY_LENGTH),
      },
      validations,
      ...(report.condenseRecords ? { condense_records: report.condenseRecords } : {}),
      ...(input.localConfigOverrides?.length
        ? { local_config_overrides: input.localConfigOverrides.map((item) => ({ ...item })) }
        : {}),
      ...(report.targetCoverage.length > 0 ? { target_coverage: report.targetCoverage } : {}),
      ...(input.rateLimitEvents?.length ? { rate_limit_events: input.rateLimitEvents } : {}),
      final_message: report.finalMessage,
      ...(report.completionStatus ? { completion_status: report.completionStatus } : {}),
      ...(report.handoff.length > 0 ? { handoff: report.handoff } : {}),
      ...(report.commitBodies ? { commit_bodies: report.commitBodies } : {}),
      ...(report.commitSubjects ? { commit_subjects: report.commitSubjects } : {}),
      ...(input.status !== "succeeded"
        ? { block_reason: executorBlockReason(input.status, input.stderr) }
        : report.completionStatus === "incomplete"
          ? {
              block_reason: executorCompletionFailure({
                completion_status: "incomplete",
                final_message: report.finalMessage,
              }),
            }
          : {}),
      log_refs: [
        {
          kind: "agent-output-excerpt",
          path: input.logRefPath,
          bytes: Buffer.byteLength(logExcerpt, "utf8"),
          truncated: boundedOutput.truncated,
        },
      ],
    },
  };
}

export function recordExecutorEvidence(input: RecordExecutorEvidenceInput): {
  evidence: ExecEvidence;
  evidencePath: string;
} {
  const executionRel = repoRelative(input.repoRoot, input.executionPath);
  const runnerManagedPrefixes = [
    ...runnerRecordPrefixes(executionRel),
    `${executionRel}/exec/events/`,
    `${executionRel}/generated/`,
  ];
  const productWorktrees = input.productWorktrees ?? [];
  // executor が足した・変えた中身も照合できるよう、非公開のリポジトリを読み直す。
  refreshPrivateRepoContent();
  registerTaskRecordPaths({
    repoRoot: input.repoRoot,
    worktree: input.worktreePath,
    repos: productWorktrees,
  });
  const repoChanges = repoStatusChanges(input.worktreePath, productWorktrees).filter(
    (change) =>
      change.root !== input.worktreePath ||
      runnerManagedPrefixes.every((prefix) => !change.path.startsWith(prefix)),
  );
  const changesBeforeEvidence = repoChanges.map(({ path, status }) => ({ path, status }));
  // The attempt delta is needed both for interrupted-run target coverage and for telling the
  // reporter which filtered runner-owned records the executor itself changed on a successful run.
  const attemptChanges = input.changesBeforeAttempt
    ? repoChanges
        .filter(
          (change) =>
            input.changesBeforeAttempt?.get(change.path) !==
            changeFingerprint(change.root, change.local),
        )
        .map(({ path, status }) => ({ path, status }))
    : undefined;
  const diffStat = [
    refusedGitReason(input.worktreePath)
      ? ""
      : gitOutput(input.worktreePath, ["diff", "--stat", "HEAD", "--"]).trimEnd(),
    productDiffStat(productWorktrees),
  ]
    .filter(Boolean)
    .join("\n");

  const executionInWorktree = join(input.worktreePath, executionRel);
  const { directory: evidenceDir, evidence: evidencePath } = taskEvidencePaths(
    executionInWorktree,
    input.taskId,
    input.runId,
  );
  ensureDir(evidenceDir);
  const logPath = runLogPath(evidencePath, "executor.log");
  const { evidence, logExcerpt } = buildExecutorEvidence({
    taskId: input.taskId,
    runId: input.runId,
    actor: input.actor,
    status: input.status,
    startedAt: input.startedAt,
    completedAt: input.completedAt,
    exitCode: input.exitCode,
    attempts: input.attempts,
    stdout: input.stdout,
    stderr: input.stderr,
    changes: changesBeforeEvidence,
    attemptChanges,
    diffStat,
    logRefPath: repoRelative(input.worktreePath, logPath),
    parentValidations: input.parentValidations,
    rateLimitEvents: input.rateLimitEvents,
    // The runner's own config load (the main working tree) decides what the run used.
    localConfigOverrides: loadConfig(input.repoRoot).localOverrides,
  });
  writeFileSync(logPath, logExcerpt, "utf8");
  writeFileSync(evidencePath, recordJson(evidence), "utf8");
  return { evidence, evidencePath };
}

/** Records a runner-executed Job command with distinct, bounded stdout and stderr logs. */
export function recordCommandEvidence(input: RecordCommandEvidenceInput): {
  evidence: ExecEvidence;
  evidencePath: string;
} {
  const executionRel = repoRelative(input.repoRoot, input.executionPath);
  const runnerManagedPrefixes = [
    ...runnerRecordPrefixes(executionRel),
    `${executionRel}/exec/events/`,
    `${executionRel}/generated/`,
  ];
  refreshPrivateRepoContent();
  registerTaskRecordPaths({ repoRoot: input.repoRoot, worktree: input.worktreePath });
  const inGit = gitResult(input.worktreePath, ["rev-parse", "--is-inside-work-tree"]).status === 0;
  const changes = (inGit ? parseStatusPaths(input.worktreePath) : [])
    .filter((change) => runnerManagedPrefixes.every((prefix) => !change.path.startsWith(prefix)))
    .slice(0, MAX_CHANGE_FILES)
    .map((change) => ({
      path: boundedIdentifier(change.path, 1_000),
      status: boundedText(change.status, 40),
    }));
  const hasHead =
    inGit && gitResult(input.worktreePath, ["rev-parse", "--verify", "HEAD"]).status === 0;
  const diffStat = inGit
    ? gitOutput(input.worktreePath, ["diff", "--stat", ...(hasHead ? ["HEAD"] : []), "--"])
    : "";
  const evidenceDir = taskRecordPaths(
    join(input.worktreePath, executionRel),
    input.taskId,
    input.runId,
  ).directory;
  ensureDir(evidenceDir);
  const baseEvidencePath = taskRecordPaths(
    join(input.worktreePath, executionRel),
    input.taskId,
    input.runId,
  ).evidence;
  const stepSlug = input.stepLabel === undefined ? undefined : safeSlug(input.stepLabel);
  const evidencePath =
    stepSlug === undefined
      ? baseEvidencePath
      : runLogPath(baseEvidencePath, `evidence.step-${stepSlug}.json`);
  const logPrefix = stepSlug === undefined ? "command" : `step-${stepSlug}`;
  const stdoutPath = runLogPath(evidencePath, `${logPrefix}.stdout.log`);
  const stderrPath = runLogPath(evidencePath, `${logPrefix}.stderr.log`);
  const boundedStdout = boundedLog(input.stdout);
  const boundedStderr = boundedLog(input.stderr);
  writeFileSync(stdoutPath, boundedStdout.content, "utf8");
  writeFileSync(stderrPath, boundedStderr.content, "utf8");
  const stdoutRef = repoRelative(input.worktreePath, stdoutPath);
  const stderrRef = repoRelative(input.worktreePath, stderrPath);
  const succeeded = !input.error && (input.exitCode === 0 || input.accepted === true);
  const acceptedNonzero = succeeded && input.exitCode !== 0;
  const safeCommand = boundedIdentifier(input.command, 16_000);
  const summary = input.error
    ? `spawn failed: ${boundedText(input.error, MAX_VALIDATION_SUMMARY_LENGTH)}`
    : `exit ${input.exitCode ?? "unknown"}${acceptedNonzero ? " (accepted)" : ""}`;
  const evidence: ExecEvidence = {
    schema_version: 1,
    task_id: input.taskId,
    run_id: input.runId,
    stage: {
      role: "executor",
      actor: input.actor,
      status: succeeded ? "succeeded" : "failed",
      started_at: input.startedAt,
      completed_at: input.completedAt,
      // The stage exit code represents whether the executor pipeline may continue. The actual
      // command exit code remains authoritative in command.exit_code below.
      exit_code: succeeded ? 0 : input.exitCode,
      attempts: 1,
    },
    changes,
    diff_summary: {
      files_changed: changes.length,
      summary: boundedText(diffStat, MAX_DIFF_SUMMARY_LENGTH),
    },
    validations: [
      {
        id: "job-command",
        source: "runner",
        command: boundedIdentifier(input.command, MAX_VALIDATION_COMMAND_LENGTH),
        status: succeeded ? "passed" : "failed",
        summary,
      },
    ],
    final_message: `Runner command ${summary}.`,
    ...(!succeeded
      ? {
          block_reason: input.error
            ? `command spawn failed: ${boundedText(input.error, MAX_VALIDATION_SUMMARY_LENGTH)}`
            : `command exited with code ${input.exitCode ?? "unknown"}`,
        }
      : {}),
    command: {
      shell: input.shell,
      value: safeCommand,
      exit_code: input.exitCode,
      stdout_ref: stdoutRef,
      stderr_ref: stderrRef,
      stdout: boundedStdout.content,
      stderr: boundedStderr.content,
    },
    log_refs: [
      {
        kind: "command-stdout",
        path: stdoutRef,
        bytes: Buffer.byteLength(boundedStdout.content, "utf8"),
        truncated: !!input.stdoutTruncated || boundedStdout.truncated,
      },
      {
        kind: "command-stderr",
        path: stderrRef,
        bytes: Buffer.byteLength(boundedStderr.content, "utf8"),
        truncated: !!input.stderrTruncated || boundedStderr.truncated,
      },
    ],
  };
  writeFileSync(evidencePath, recordJson(evidence), "utf8");
  return { evidence, evidencePath };
}

export function readExecutorEvidence(path: string): ExecEvidence {
  return JSON.parse(readFileSync(path, "utf8")) as ExecEvidence;
}

/** Persists runner-refreshed evidence without exposing a partially written JSON checkpoint. */
export function writeExecutorEvidence(path: string, evidence: ExecEvidence): void {
  const temporaryPath = `${path}.tmp`;
  writeFileSync(temporaryPath, recordJson(evidence), "utf8");
  renameSync(temporaryPath, path);
}

/**
 * Persists failed parent-validation output beside executor evidence. A new numbered set is added
 * for every validation batch so reporter/integration resume never overwrites the prior failure.
 */
// PJR-6690: 時間切れの検証は、経過時間と止まった npm script の段をログに残す。
function timeoutLogLines(output: { durationMs?: number; stage?: string }): string[] {
  return [
    ...(output.durationMs !== undefined
      ? [`elapsed: ${Math.round(output.durationMs / 1_000)}s`]
      : []),
    ...(output.stage ? [`stage: ${output.stage}`] : []),
  ];
}

export function recordParentValidationFailureOutput(
  input: RecordParentValidationFailureOutputInput,
): ExecEvidence {
  if (input.failureOutputs.length === 0) return input.evidence;
  const evidenceDir = dirname(input.evidencePath);
  ensureDir(evidenceDir);
  const priorAttempts = input.evidence.log_refs
    .map((ref) => /^parent-validation-attempt-(\d+)-/u.exec(ref.path.split("/").at(-1) ?? "")?.[1])
    .filter((attempt): attempt is string => attempt !== undefined)
    .map(Number);
  const attempt = Math.max(0, ...priorAttempts) + 1;
  const refs: ExecEvidence["log_refs"] = [];

  for (const output of input.failureOutputs) {
    const logPath = runLogPath(
      input.evidencePath,
      `parent-validation-attempt-${attempt}-${safeSlug(output.label)}.log`,
    );
    const content = [
      `parent validation: ${output.label}`,
      `exit code: ${output.exitCode ?? "unknown"}`,
      `timed out: ${output.timedOut === true ? "yes" : "no"}`,
      ...(output.timedOut === true ? timeoutLogLines(output) : []),
      ...(output.error ? [`spawn error: ${output.error}`] : []),
      "",
      "--- stdout ---",
      output.stdout,
      "",
      "--- stderr ---",
      output.stderr,
    ]
      .map(redactRecordText)
      .join("\n");
    writeFileSync(logPath, content, "utf8");
    refs.push({
      kind: "parent-validation-output",
      path: repoRelative(input.worktreePath, logPath),
      bytes: Buffer.byteLength(content, "utf8"),
      truncated: output.stdoutTruncated === true || output.stderrTruncated === true,
    });
  }

  const evidence = {
    ...input.evidence,
    log_refs: [...input.evidence.log_refs, ...refs],
  };
  writeExecutorEvidence(input.evidencePath, evidence);
  return evidence;
}

/**
 * Persists the stderr of successful reporter invocations beside executor evidence (PJR-B0TV).
 * Only non-empty streams are written; stdout is already rendered into the result.
 */
export function recordReporterStderrOutput(input: RecordReporterFailureOutputInput): ExecEvidence {
  const refs: ExecEvidence["log_refs"] = [];
  input.invocationOutputs.forEach((output, index) => {
    if (!output.stderr.trim()) return;
    const logPath = runLogPath(input.evidencePath, `reporter-attempt-${index + 1}.stderr.log`);
    ensureDir(dirname(logPath));
    const boundedOutput = boundedLog(agentStream(output.stderr));
    writeFileSync(logPath, boundedOutput.content, "utf8");
    refs.push({
      kind: "agent-output-excerpt",
      path: repoRelative(input.worktreePath, logPath),
      bytes: Buffer.byteLength(boundedOutput.content, "utf8"),
      truncated: boundedOutput.truncated,
    });
  });
  if (refs.length === 0) return input.evidence;
  const refPaths = new Set(refs.map((ref) => ref.path));
  const evidence = {
    ...input.evidence,
    log_refs: [...input.evidence.log_refs.filter((ref) => !refPaths.has(ref.path)), ...refs],
  };
  writeExecutorEvidence(input.evidencePath, evidence);
  return evidence;
}

/**
 * Persists the latest failed reporter invocation streams beside executor evidence.
 * Each stream is independently redacted and bounded so stdout/stderr remain distinguishable.
 */
export function recordReporterFailureOutput(input: RecordReporterFailureOutputInput): ExecEvidence {
  const evidenceDir = dirname(input.evidencePath);
  ensureDir(evidenceDir);
  const retainedRefs = input.evidence.log_refs.filter(
    (ref) =>
      !/^reporter-attempt-\d+\.(?:stdout|stderr)\.log$/u.test(ref.path.split("/").at(-1) ?? ""),
  );
  const reporterRefs: ExecEvidence["log_refs"] = [];

  input.invocationOutputs.forEach((output, index) => {
    const attempt = index + 1;
    for (const stream of ["stdout", "stderr"] as const) {
      const logPath = runLogPath(input.evidencePath, `reporter-attempt-${attempt}.${stream}.log`);
      const boundedOutput = boundedLog(agentStream(output[stream]));
      writeFileSync(logPath, boundedOutput.content, "utf8");
      reporterRefs.push({
        kind: "agent-output-excerpt",
        path: repoRelative(input.worktreePath, logPath),
        bytes: Buffer.byteLength(boundedOutput.content, "utf8"),
        truncated: boundedOutput.truncated,
      });
    }
  });

  const evidence = {
    ...input.evidence,
    log_refs: [...retainedRefs, ...reporterRefs],
  };
  writeExecutorEvidence(input.evidencePath, evidence);
  return evidence;
}
