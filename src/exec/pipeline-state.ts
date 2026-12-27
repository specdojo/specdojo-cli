import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import type { ExecEvidence } from "./evidence.js";
import { resolveRunRecordRef, runEvidencePath, taskEvidencePaths } from "./run-records.js";
import { recordJson } from "../shared/record-paths.js";
import type { ReviewSubjectHash } from "./review-subject.js";
import type { RateLimitRecoveryEvent } from "./run/shared.js";
import { ensureDir } from "./shared.js";
import type { AgentStageRole } from "./types.js";

export type PipelineStageStatus =
  "pending" | "running" | "succeeded" | "failed" | "rate_limited" | "blocked";

// 統合段（commit → merge → worktree 撤去）は agent ではなく runner が実行する段。executor /
// reporter と同じ粒度で記録し、agent 段が成功したまま統合だけ失敗した run を特定できるようにする。
export type PipelineStageRole = AgentStageRole | "prepare" | "integrate";

export type PipelineStageState = {
  status: PipelineStageStatus;
  actor: string | null;
  attempts: number;
  started_at: string | null;
  completed_at: string | null;
  artifact_ref: string | null;
  rate_limit_events?: RateLimitRecoveryEvent[];
};

// PJR-0WAA: 複数リポジトリの統合で、リポジトリごとの統合状態を記録する。
// - merged: 統合先へ merge 済み（`commit` は統合先の merge commit。プロジェクトは state 自体を
//   含む merge commit になるため null）
// - unchanged: exec branch に commit が無く、統合する変更が無い
// - branch-only: commit 済みの exec branch をプロダクト側の review 用に保持（merge しない）
// - pending: 未統合
// - failed: 事前検査または merge に失敗した
export type PipelineRepoIntegrationStatus =
  "pending" | "merged" | "unchanged" | "branch-only" | "failed";

export type PipelineRepoIntegrationState = {
  status: PipelineRepoIntegrationStatus;
  commit: string | null;
  merged_at: string | null;
  error?: string;
};

// `repos` は `repos` を宣言した project の統合だけが書く任意項目。キーはリポジトリ名
// （プロジェクトリポジトリは `project`）で、統合の順（宣言順のプロダクト、最後にプロジェクト）に並ぶ。
// 旧形式の state（`repos` 無し）はプロジェクトリポジトリ 1 つの統合として読む。
export type PipelineIntegrateStageState = PipelineStageState & {
  repos?: Record<string, PipelineRepoIntegrationState>;
};

// integrate は統合段を持たない旧 run の state に存在しないため任意項目とする。
export type PipelineStages = Record<AgentStageRole, PipelineStageState> & {
  prepare?: PipelineStageState;
  integrate?: PipelineIntegrateStageState;
};

// run の入力成果物への参照（worktree 相対・POSIX 区切り）。reporter だけを再開するとき、
// どの plan と result を対象にするかを state から復元するために使う。旧 run が書いた state には
// 存在しないため任意項目とする。
export type PipelineArtifactRefs = {
  plan_ref: string;
  result_ref: string;
};

// PJR-5F1Y: `exec run --resume --resume-from executor --resume-note` で再開時に plan へ足した指示。
// 再開のたびに 1 件を追記し、次の再開でも前回までの分を引き継ぐ。
export type PipelineResumeNote = {
  at: string;
  notes: string[];
};

export type PipelineState = {
  schema_version: 1;
  task_id: string;
  run_id: string;
  updated_at: string;
  stages: PipelineStages;
  artifacts?: PipelineArtifactRefs;
  /** Run-scoped `--integration-branch` overrides (repo name → branch), reused on resume. */
  integration_branches?: Record<string, string>;
  /** Instructions added to the plan by `--resume-note`, one entry per resume. */
  resume_notes?: PipelineResumeNote[];
  /** Content of the review subjects when the review started (review tasks only). */
  review_subjects?: ReviewSubjectHash[];
};

export type PipelineStateLocation = {
  path: string;
  ref: string;
};

function emptyStage(actor?: string): PipelineStageState {
  return {
    status: "pending",
    actor: actor ?? null,
    attempts: 0,
    started_at: null,
    completed_at: null,
    artifact_ref: null,
  };
}

export function createPipelineState(input: {
  taskId: string;
  runId: string;
  updatedAt: string;
  executorActor?: string;
  reporterActor?: string;
  artifacts?: PipelineArtifactRefs;
  integrationBranches?: Record<string, string>;
  resumeNotes?: PipelineResumeNote[];
}): PipelineState {
  return {
    schema_version: 1,
    task_id: input.taskId,
    run_id: input.runId,
    updated_at: input.updatedAt,
    stages: {
      executor: emptyStage(input.executorActor),
      reporter: emptyStage(input.reporterActor),
    },
    ...(input.artifacts ? { artifacts: input.artifacts } : {}),
    ...(input.integrationBranches ? { integration_branches: input.integrationBranches } : {}),
    ...(input.resumeNotes?.length ? { resume_notes: input.resumeNotes } : {}),
  };
}

function executionRelative(repoRoot: string, executionPath: string): string {
  const rel = relative(repoRoot, executionPath);
  if (rel === ".." || rel.startsWith(`..${sep}`)) {
    throw new Error(`Execution path is outside repository root: ${executionPath}`);
  }
  return rel;
}

export function pipelineStateLocation(input: {
  repoRoot: string;
  worktreePath: string;
  executionPath: string;
  taskId: string;
  runId: string;
}): PipelineStateLocation {
  const path = taskEvidencePaths(
    join(input.worktreePath, executionRelative(input.repoRoot, input.executionPath)),
    input.taskId,
    input.runId,
  ).state;
  return { path, ref: relative(input.worktreePath, path).split(sep).join("/") };
}

function isStageState(value: unknown): value is PipelineStageState {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const stage = value as Record<string, unknown>;
  const events = stage.rate_limit_events;
  const validEvents =
    events === undefined ||
    (Array.isArray(events) &&
      events.every((event) => {
        if (!event || typeof event !== "object" || Array.isArray(event)) return false;
        const record = event as Record<string, unknown>;
        return (
          (record.action === "wait" || record.action === "fallback") &&
          (record.trigger === undefined ||
            record.trigger === "rate_limit" ||
            record.trigger === "connection_error") &&
          typeof record.from_actor === "string" &&
          typeof record.to_actor === "string" &&
          typeof record.resumed_at === "string" &&
          (record.resume_at === undefined || typeof record.resume_at === "string")
        );
      }));
  return (
    (stage.status === "pending" ||
      stage.status === "running" ||
      stage.status === "succeeded" ||
      stage.status === "failed" ||
      stage.status === "rate_limited" ||
      stage.status === "blocked") &&
    (typeof stage.actor === "string" || stage.actor === null) &&
    Number.isSafeInteger(stage.attempts) &&
    (stage.attempts as number) >= 0 &&
    (typeof stage.started_at === "string" || stage.started_at === null) &&
    (typeof stage.completed_at === "string" || stage.completed_at === null) &&
    (typeof stage.artifact_ref === "string" || stage.artifact_ref === null) &&
    validEvents
  );
}

function isRepoIntegrationState(value: unknown): value is PipelineRepoIntegrationState {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const repo = value as Record<string, unknown>;
  return (
    (repo.status === "pending" ||
      repo.status === "merged" ||
      repo.status === "unchanged" ||
      repo.status === "branch-only" ||
      repo.status === "failed") &&
    (typeof repo.commit === "string" || repo.commit === null) &&
    (typeof repo.merged_at === "string" || repo.merged_at === null) &&
    (repo.error === undefined || typeof repo.error === "string")
  );
}

function isIntegrateStageState(value: unknown): value is PipelineIntegrateStageState {
  if (!isStageState(value)) return false;
  const repos = (value as Record<string, unknown>).repos;
  if (repos === undefined) return true;
  if (!repos || typeof repos !== "object" || Array.isArray(repos)) return false;
  return Object.values(repos).every(isRepoIntegrationState);
}

function isArtifactRefs(value: unknown): value is PipelineArtifactRefs {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const refs = value as Record<string, unknown>;
  return (
    typeof refs.plan_ref === "string" &&
    !!refs.plan_ref &&
    typeof refs.result_ref === "string" &&
    !!refs.result_ref
  );
}

function isIntegrationBranches(value: unknown): value is Record<string, string> {
  return (
    !!value &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    Object.entries(value).every(
      ([repo, branch]) => /^[a-z0-9-]+$/.test(repo) && typeof branch === "string" && !!branch,
    )
  );
}

function isResumeNotes(value: unknown): value is PipelineResumeNote[] {
  return (
    Array.isArray(value) &&
    value.every((entry) => {
      if (!entry || typeof entry !== "object" || Array.isArray(entry)) return false;
      const record = entry as Record<string, unknown>;
      return (
        typeof record.at === "string" &&
        !!record.at &&
        Array.isArray(record.notes) &&
        record.notes.length > 0 &&
        record.notes.every((note) => typeof note === "string" && !!note.trim())
      );
    })
  );
}

function isReviewSubjects(value: unknown): value is ReviewSubjectHash[] {
  const isHash = (hash: unknown): boolean => hash === null || typeof hash === "string";
  return (
    Array.isArray(value) &&
    value.every((entry) => {
      if (!entry || typeof entry !== "object" || Array.isArray(entry)) return false;
      const subject = entry as Record<string, unknown>;
      return (
        typeof subject.path === "string" &&
        !!subject.path &&
        isHash(subject.integration) &&
        (subject.worktree === undefined || isHash(subject.worktree))
      );
    })
  );
}

export function isPipelineState(value: unknown): value is PipelineState {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const state = value as Record<string, unknown>;
  if (
    state.schema_version !== 1 ||
    typeof state.task_id !== "string" ||
    !state.task_id ||
    typeof state.run_id !== "string" ||
    !state.run_id ||
    typeof state.updated_at !== "string" ||
    !state.stages ||
    typeof state.stages !== "object" ||
    Array.isArray(state.stages)
  ) {
    return false;
  }
  if (state.artifacts !== undefined && !isArtifactRefs(state.artifacts)) return false;
  if (
    state.integration_branches !== undefined &&
    !isIntegrationBranches(state.integration_branches)
  )
    return false;
  if (state.resume_notes !== undefined && !isResumeNotes(state.resume_notes)) return false;
  if (state.review_subjects !== undefined && !isReviewSubjects(state.review_subjects)) return false;
  const stages = state.stages as Record<string, unknown>;
  if (stages.prepare !== undefined && !isStageState(stages.prepare)) return false;
  if (stages.integrate !== undefined && !isIntegrateStageState(stages.integrate)) return false;
  return isStageState(stages.executor) && isStageState(stages.reporter);
}

export function readPipelineState(path: string): PipelineState {
  const parsed: unknown = JSON.parse(readFileSync(path, "utf8"));
  if (!isPipelineState(parsed)) throw new Error(`Invalid pipeline state: ${path}`);
  return parsed;
}

export function writePipelineState(path: string, state: PipelineState): void {
  ensureDir(dirname(path));
  const temporaryPath = `${path}.tmp`;
  writeFileSync(temporaryPath, recordJson(state), "utf8");
  renameSync(temporaryPath, path);
}

export function updatePipelineStage(
  state: PipelineState,
  role: PipelineStageRole,
  patch: Partial<PipelineStageState>,
  updatedAt: string,
): PipelineState {
  // integrate は旧 run の state に無いため、未記録なら空の段から作り始める。
  const stages: PipelineStages = { ...state.stages };
  stages[role] = { ...(stages[role] ?? emptyStage()), ...patch };
  return { ...state, updated_at: updatedAt, stages };
}

/**
 * Record the integration state of one repository under `stages.integrate.repos`. Other repositories
 * and the stage fields are kept; a repository recorded for the first time is appended (so the keys
 * follow the integration order).
 */
export function updatePipelineRepoIntegration(
  state: PipelineState,
  repo: string,
  patch: Partial<PipelineRepoIntegrationState>,
  updatedAt: string,
): PipelineState {
  const integrate: PipelineIntegrateStageState = state.stages.integrate ?? emptyStage();
  const current: PipelineRepoIntegrationState = integrate.repos?.[repo] ?? {
    status: "pending",
    commit: null,
    merged_at: null,
  };
  const next: PipelineRepoIntegrationState = { ...current, ...patch };
  // 成功へ変わった記録に、前回の失敗理由を残さない。
  if (next.status !== "failed" && patch.error === undefined) delete next.error;
  return {
    ...state,
    updated_at: updatedAt,
    stages: {
      ...state.stages,
      integrate: { ...integrate, repos: { ...(integrate.repos ?? {}), [repo]: next } },
    },
  };
}

/**
 * Names of repositories whose handling completed (`merged`, `unchanged` or `branch-only`) under
 * `stages.integrate.repos`. A state without per-repository records yields an empty set.
 */
export function integratedRepoNames(state: PipelineState): Set<string> {
  const repos = state.stages.integrate?.repos ?? {};
  return new Set(
    Object.entries(repos)
      .filter(
        ([, entry]) =>
          entry.status === "merged" ||
          entry.status === "unchanged" ||
          entry.status === "branch-only",
      )
      .map(([name]) => name),
  );
}

/**
 * Names of repositories recorded as merged into their integration target. Unlike
 * `integratedRepoNames`, a repository without changes and a retained `branch-only` branch are left
 * out: nothing of them is in an integration target, so the executor can still redo the work.
 */
export function mergedRepoNames(state: PipelineState): Set<string> {
  return new Set(
    Object.entries(state.stages.integrate?.repos ?? {})
      .filter(([, entry]) => entry.status === "merged")
      .map(([name]) => name),
  );
}

/**
 * Drop the per-repository integration records before the executor runs again. The new attempt can
 * change a repository the previous one left unchanged, so the old records no longer hold.
 */
export function clearRepoIntegrations(state: PipelineState): PipelineState {
  if (!state.stages.integrate?.repos) return state;
  const integrate: PipelineIntegrateStageState = { ...state.stages.integrate };
  delete integrate.repos;
  return { ...state, stages: { ...state.stages, integrate } };
}

function resolveArtifactRef(worktreePath: string, ref: string): string | null {
  const root = resolve(worktreePath);
  const path = resolve(root, ref);
  const rel = relative(root, path);
  if (rel === ".." || rel.startsWith(`..${sep}`) || rel === "") return null;
  // Events keep the legacy run directory after `exec shorten-run-dirs` (PJR-ZXC8).
  return resolveRunRecordRef(path);
}

/**
 * Validations recorded in the executor evidence of a run (PJR-T01P: the integration commit reads
 * the parent-validation results). Returns an empty list when the state or evidence is unreadable.
 */
export function recordedRunValidations(
  worktreePath: string,
  statePath: string | undefined,
): ExecEvidence["validations"] {
  if (!statePath || !existsSync(statePath)) return [];
  try {
    const state = readPipelineState(statePath);
    const ref = state.stages.executor.artifact_ref;
    const evidencePath = ref ? resolveArtifactRef(worktreePath, ref) : null;
    if (!evidencePath || !existsSync(evidencePath)) return [];
    const evidence: unknown = JSON.parse(readFileSync(evidencePath, "utf8"));
    if (!isExecutorEvidence(evidence, state.task_id, state.run_id)) return [];
    return Array.isArray(evidence.validations) ? evidence.validations : [];
  } catch {
    // 読めない場合は hook を外さない（すべて流す）側へ倒す。
    return [];
  }
}

/**
 * The executor's final message of this run (PJR-797D: the body of the bookkeeping commits says
 * what changed). Empty when the state or evidence is unreadable.
 */
export function recordedRunFinalMessage(
  worktreePath: string,
  statePath: string | undefined,
): string {
  if (!statePath || !existsSync(statePath)) return "";
  try {
    const state = readPipelineState(statePath);
    const ref = state.stages.executor.artifact_ref;
    const evidencePath = ref ? resolveArtifactRef(worktreePath, ref) : null;
    if (!evidencePath || !existsSync(evidencePath)) return "";
    const evidence: unknown = JSON.parse(readFileSync(evidencePath, "utf8"));
    if (!isExecutorEvidence(evidence, state.task_id, state.run_id)) return "";
    return typeof evidence.final_message === "string" ? evidence.final_message.trim() : "";
  } catch {
    // 読めない要約は書かなかった扱い（本文は trailer だけになる）。
    return "";
  }
}

/**
 * Product commit bodies the executor reported for this run (PJR-3KWM), keyed by repository name.
 * Empty when the state or evidence is unreadable, so the commit keeps the legacy shape.
 */
export function recordedRunCommitBodies(
  worktreePath: string,
  statePath: string | undefined,
): Map<string, string> {
  const bodies = new Map<string, string>();
  if (!statePath || !existsSync(statePath)) return bodies;
  try {
    const state = readPipelineState(statePath);
    const ref = state.stages.executor.artifact_ref;
    const evidencePath = ref ? resolveArtifactRef(worktreePath, ref) : null;
    if (!evidencePath || !existsSync(evidencePath)) return bodies;
    const evidence: unknown = JSON.parse(readFileSync(evidencePath, "utf8"));
    if (!isExecutorEvidence(evidence, state.task_id, state.run_id)) return bodies;
    for (const entry of Array.isArray(evidence.commit_bodies) ? evidence.commit_bodies : []) {
      if (typeof entry?.repo === "string" && typeof entry.body === "string" && entry.body.trim()) {
        bodies.set(entry.repo, entry.body);
      }
    }
  } catch {
    // 読めない本文は書かなかった扱い（従来の形で commit する）。
  }
  return bodies;
}

/**
 * Product commit subjects the executor reported for this run (PJR-5VSS), keyed by repository
 * name. A resumed executor that leaves a repository out keeps the subject of the latest earlier
 * attempt, because the commit still contains that attempt's changes.
 */
export function recordedRunCommitSubjects(
  worktreePath: string,
  statePath: string | undefined,
): Map<string, string> {
  const subjects = new Map<string, string>();
  if (!statePath || !existsSync(statePath)) return subjects;
  try {
    const state = readPipelineState(statePath);
    const ref = state.stages.executor.artifact_ref;
    const evidencePath = ref ? resolveArtifactRef(worktreePath, ref) : null;
    if (!evidencePath || !existsSync(evidencePath)) return subjects;
    const attempts = loadArchivedExecutorEvidence(evidencePath, state.task_id, state.run_id);
    const current: unknown = JSON.parse(readFileSync(evidencePath, "utf8"));
    if (isExecutorEvidence(current, state.task_id, state.run_id)) attempts.push(current);
    for (const { commit_subjects: entries } of attempts) {
      for (const entry of Array.isArray(entries) ? entries : []) {
        if (typeof entry?.repo === "string" && typeof entry.subject === "string") {
          subjects.set(entry.repo, entry.subject);
        }
      }
    }
  } catch {
    // 読めない題名は報告しなかった扱い（項目の題名で commit する）。
  }
  return subjects;
}

function isExecutorEvidence(value: unknown, taskId: string, runId: string): value is ExecEvidence {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const evidence = value as Partial<ExecEvidence>;
  return (
    evidence.schema_version === 1 &&
    evidence.task_id === taskId &&
    evidence.run_id === runId &&
    evidence.stage?.role === "executor" &&
    (evidence.stage.status === "succeeded" ||
      evidence.stage.status === "failed" ||
      evidence.stage.status === "rate_limited") &&
    Number.isSafeInteger(evidence.stage.attempts) &&
    evidence.stage.attempts >= 1
  );
}

// Executor evidence that `snapshotRunAttempt` archived from earlier attempts of the same run, in
// attempt order. Resuming the same run overwrites `evidence.json`, so the first attempt's
// `attempt_changes` lower bound survives only in these snapshots (PJR-FGKB).
function loadArchivedExecutorEvidence(
  evidencePath: string,
  taskId: string,
  runId: string,
): ExecEvidence[] {
  const archived: ExecEvidence[] = [];
  const stem = evidencePath.endsWith(".json")
    ? evidencePath.slice(0, -".json".length)
    : evidencePath;
  for (let attempt = 1; existsSync(`${stem}.attempt-${attempt}.json`); attempt++) {
    try {
      const evidence: unknown = JSON.parse(readFileSync(`${stem}.attempt-${attempt}.json`, "utf8"));
      if (isExecutorEvidence(evidence, taskId, runId)) archived.push(evidence);
    } catch {
      // A broken snapshot only loses history; the current evidence still decides resumability.
      continue;
    }
  }
  return archived;
}

export function loadPipelineResumeCheckpoint(input: {
  worktreePath: string;
  stateRef: string;
  taskId: string;
}): {
  state: PipelineState;
  statePath: string;
  executorEvidence?: ExecEvidence;
  evidence?: ExecEvidence;
  archivedExecutorEvidence?: ExecEvidence[];
} | null {
  const statePath = resolveArtifactRef(input.worktreePath, input.stateRef);
  if (!statePath || !existsSync(statePath)) return null;

  let state: PipelineState;
  try {
    state = readPipelineState(statePath);
  } catch {
    return null;
  }
  if (state.task_id !== input.taskId) return null;

  const recordedEvidenceRef = state.stages.executor.artifact_ref;
  const evidenceRef =
    recordedEvidenceRef ??
    (state.stages.executor.status === "running"
      ? relative(input.worktreePath, runEvidencePath(statePath)).split(sep).join("/")
      : null);
  if (!evidenceRef) return { state, statePath };
  const evidencePath = resolveArtifactRef(input.worktreePath, evidenceRef);
  if (!evidencePath || !existsSync(evidencePath)) return { state, statePath };
  try {
    const evidence: unknown = JSON.parse(readFileSync(evidencePath, "utf8"));
    if (!isExecutorEvidence(evidence, input.taskId, state.run_id)) return { state, statePath };
    const archivedExecutorEvidence = loadArchivedExecutorEvidence(
      evidencePath,
      input.taskId,
      state.run_id,
    );
    return {
      state,
      statePath,
      executorEvidence: evidence,
      ...(archivedExecutorEvidence.length > 0 ? { archivedExecutorEvidence } : {}),
      ...(evidence.stage.status === "succeeded" &&
      evidence.completion_status !== "incomplete" &&
      (state.stages.executor.status === "succeeded" || state.stages.executor.status === "running")
        ? { evidence }
        : {}),
    };
  } catch {
    return { state, statePath };
  }
}
