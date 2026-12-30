import { existsSync, readdirSync, readFileSync } from "node:fs";
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import type { ExecEvidence } from "./evidence.js";
import {
  createPipelineState,
  loadPipelineResumeCheckpoint,
  mergedRepoNames,
  updatePipelineStage,
  type PipelineState,
} from "./pipeline-state.js";
import {
  isLogOnlyRunDirectory,
  isRunDirectoryOf,
  recordStem,
  resumeStatePaths,
  runEvidencePath,
  runItemDirectory,
  taskRecordPaths,
} from "./run-records.js";
import { readSpecdojoNamespace } from "../shared/frontmatter-namespace.js";

// register 項目の executor/reporter pipeline を、途中で止まった段から再開するための run 特定と
// 入力復元。途中で止まった run は worktree の未コミット成果と `pipeline-state.json` /
// `evidence.json` が残っている。ここではその run と再開段を特定し、reporter へ渡す
// plan / result / evidence を復元する（実行は exec-run 側が行う）。
//
// 準備段で止まった run は同じ plan/result で準備をやり直す。executor が running のまま中断した場合は既存 worktree 上で executor を
// 再実行する。executor が成功済みで reporter が未完了なら reporter 段から、reporter も成功して
// 統合（commit → merge → worktree 撤去）だけが残っているなら integrate 段から再開する。
// reporter 段から再開可能な run は、明示指定により既存成果を保持して executor へ戻せる。
// どのリポジトリも統合していない統合の段の run も、schedule・register とも executor へ戻せる。

export type RegisterResumeStage = "prepare" | "executor" | "reporter" | "integrate";
export type RegisterResumeFrom = "executor";

type RegisterResumeSelectOptions = {
  resumeFrom?: RegisterResumeFrom;
  // Next operation appended to the reason when an integrated run refuses --resume-from executor.
  integratedNextStep?: string;
};

// 統合の段が止まった run を executor へ戻せない理由を返す。統合が成功済み、または一部の
// リポジトリを統合済みの run を戻すと、統合済みの成果と食い違うため止める。
// 変更の無いリポジトリと `branch-only` で保持したブランチは、統合先へ何も入れていないため数えない
// （PJR-AC7B）。記録に残らなかった統合は、executorResumeWorktreeBlocker が Git の状態で確かめる。
function integratedRunBlocker(state: PipelineState): string | undefined {
  const integrate = state.stages.integrate;
  if (integrate?.status === "succeeded") {
    return `cannot resume the executor after the integration of run ${state.run_id} succeeded`;
  }
  const integrated = [...mergedRepoNames(state)].sort();
  if (integrated.length > 0) {
    return (
      `cannot resume the executor from the integrate stage of run ${state.run_id}: ` +
      `already integrated repositories: ${integrated.join(", ")}`
    );
  }
  return undefined;
}

export type RegisterResumeCandidate = {
  runId: string;
  stateRef: string;
  statePath: string;
  state: PipelineState;
  executorEvidence?: ExecEvidence;
  evidence?: ExecEvidence;
  evidenceRef?: string;
  /** Executor evidence of earlier attempts of the same run, in attempt order. */
  archivedExecutorEvidence?: ExecEvidence[];
};

type RegisterResumeTargetBase = {
  runId: string;
  stateRef: string;
  statePath: string;
  state: PipelineState;
};

export type RegisterResumeTarget =
  | (RegisterResumeTargetBase & { stage: "prepare" })
  | (RegisterResumeTargetBase & {
      stage: "executor";
      initialChanges: string[];
      handoff: string[];
    })
  | (RegisterResumeTargetBase & {
      stage: "reporter" | "integrate";
      evidence: ExecEvidence;
      evidenceRef: string;
    });

export type RegisterResumeLookup =
  { kind: "resumable"; target: RegisterResumeTarget } | { kind: "not-resumable"; reason: string };

function executorResumeHandoff(evidence?: ExecEvidence): string[] {
  if (!evidence) return [];
  if (evidence.completion_status === "incomplete") {
    return [evidence.block_reason || evidence.final_message, ...(evidence.handoff ?? [])].filter(
      (note) => note.trim(),
    );
  }
  const failedParentValidations = evidence.validations
    .filter((validation) => validation.source === "runner" && validation.status === "failed")
    .map((validation) => {
      const id = validation.id?.trim() || validation.command.trim() || "parent validation";
      const label =
        validation.repo && validation.repo !== "project" ? `${validation.repo}:${id}` : id;
      const summary = validation.summary.trim() || "failed without a summary";
      return `parent validation ${label} failed: ${summary}`;
    });
  if (failedParentValidations.length > 0) return failedParentValidations;
  const blockReason = evidence.block_reason?.trim();
  return blockReason ? [blockReason] : [];
}

export function registerEvidenceDir(input: {
  repoRoot: string;
  worktreePath: string;
  executionPath: string;
  taskId: string;
}): string {
  const executionRel = relative(input.repoRoot, input.executionPath);
  return dirname(taskRecordPaths(join(input.worktreePath, executionRel), input.taskId).directory);
}

// worktree に残っている run ディレクトリを読み、pipeline-state.json を持つものを候補にする。
// 壊れた state・別 task の state は loadPipelineResumeCheckpoint が弾くため、ここでは黙って
// 候補から外す（再開可否の判定は selectResumableRegisterRun が理由つきで行う）。
export function loadRegisterResumeCandidates(input: {
  repoRoot: string;
  worktreePath: string;
  executionPath: string;
  taskId: string;
}): RegisterResumeCandidate[] {
  const executionPath = join(input.worktreePath, relative(input.repoRoot, input.executionPath));
  const candidates: RegisterResumeCandidate[] = [];
  for (const statePath of resumeStatePaths(executionPath, input.taskId)) {
    const directoryName = basename(dirname(statePath));
    if (!existsSync(statePath)) continue;
    const stateRef = relative(input.worktreePath, statePath).split(sep).join("/");
    const checkpoint = loadPipelineResumeCheckpoint({
      worktreePath: input.worktreePath,
      stateRef,
      taskId: input.taskId,
    });
    // The short run directory drops the item ID from the run ID (PJR-ZXC8).
    if (!checkpoint || !isRunDirectoryOf(input.taskId, checkpoint.state.run_id, directoryName))
      continue;
    candidates.push({
      runId: checkpoint.state.run_id,
      stateRef,
      statePath: checkpoint.statePath,
      state: checkpoint.state,
      ...(checkpoint.executorEvidence ? { executorEvidence: checkpoint.executorEvidence } : {}),
      ...(checkpoint.evidence ? { evidence: checkpoint.evidence } : {}),
      ...(checkpoint.archivedExecutorEvidence
        ? { archivedExecutorEvidence: checkpoint.archivedExecutorEvidence }
        : {}),
      ...(checkpoint.evidence
        ? {
            evidenceRef:
              checkpoint.state.stages.executor.artifact_ref ??
              relative(input.worktreePath, runEvidencePath(statePath)).split(sep).join("/"),
          }
        : {}),
    });
  }
  return candidates;
}

// 再開対象は「最新の run」だけに限定する。より古い run へ遡ると、後続 run が作った
// 未コミット成果や result と食い違うため、最新 run が再開できない場合は理由を返して止める。
export function selectResumableRegisterRun(
  candidates: readonly RegisterResumeCandidate[],
  options: RegisterResumeSelectOptions = {},
): RegisterResumeLookup {
  if (candidates.length === 0) {
    return { kind: "not-resumable", reason: "no pipeline run state found in the worktree" };
  }
  const ordered = [...candidates].sort((a, b) => {
    const aTime = runCreationOrder(a.runId, a.state.updated_at);
    const bTime = runCreationOrder(b.runId, b.state.updated_at);
    if (aTime !== bTime) {
      return aTime < bTime ? -1 : 1;
    }
    return a.runId < b.runId ? -1 : a.runId > b.runId ? 1 : 0;
  });
  const latest = ordered[candidates.length - 1];
  if (
    latest.state.stages.reporter.status === "succeeded" &&
    latest.state.stages.executor.status !== "succeeded"
  ) {
    return {
      kind: "not-resumable",
      reason: `integration requires a succeeded executor stage for run ${latest.runId}`,
    };
  }
  if (
    latest.state.stages.prepare &&
    (latest.state.stages.prepare.status !== "succeeded" ||
      latest.state.stages.executor.status === "pending")
  ) {
    if (
      latest.state.stages.executor.status !== "pending" ||
      latest.state.stages.executor.attempts !== 0 ||
      latest.state.stages.executor.started_at !== null ||
      latest.state.stages.reporter.status !== "pending" ||
      latest.state.stages.integrate
    ) {
      return {
        kind: "not-resumable",
        reason: `inconsistent preparation state for run ${latest.runId}`,
      };
    }
    return { kind: "resumable", target: { ...latest, stage: "prepare" } };
  }
  // The earliest interrupted or incomplete attempt is the stable lower bound for later resumes.
  // Rejected protection-block changes are intentionally excluded; the handoff requires removing
  // them before resume. `attempt_changes` also excludes runner lifecycle changes that predated the
  // executor invocation. Resuming the same run overwrites its evidence, so archived attempts of
  // each run are considered before its current evidence (PJR-FGKB).
  const firstAttemptEvidence = ordered
    .flatMap((candidate) => [
      ...(candidate.archivedExecutorEvidence ?? []),
      candidate.executorEvidence ?? candidate.evidence,
    ])
    .find(
      (evidence) =>
        evidence?.stage.status === "rate_limited" || evidence?.completion_status === "incomplete",
    );
  const initialChanges = [
    ...new Set(
      (firstAttemptEvidence?.attempt_changes ?? firstAttemptEvidence?.changes ?? [])
        .map((change) => change.path.trim())
        .filter(Boolean),
    ),
  ];

  const executorTarget = (
    candidate: RegisterResumeCandidate,
    changes: readonly string[] = initialChanges,
  ): RegisterResumeTarget => ({
    stage: "executor",
    runId: candidate.runId,
    stateRef: candidate.stateRef,
    statePath: candidate.statePath,
    state: candidate.state,
    initialChanges: [...changes],
    handoff: executorResumeHandoff(candidate.executorEvidence ?? candidate.evidence),
  });

  // 未完了の申告、rate limit または保護機構の block で打ち切られた executor は、evidence が記録されていても
  // 作業を完了していない。reporter へ進めず、申し送りを反映できるよう既存 worktree 上で
  // executor を再開する。通常のプロセス失敗は failed のまま区別し、再開対象にしない。
  if (
    (latest.executorEvidence ?? latest.evidence)?.completion_status === "incomplete" ||
    latest.state.stages.executor.status === "rate_limited" ||
    latest.state.stages.executor.status === "blocked"
  ) {
    return {
      kind: "resumable",
      target: executorTarget(latest),
    };
  }

  if (latest.state.stages.executor.status === "running") {
    if (latest.evidence && latest.evidenceRef) {
      const recoveredState: PipelineState = {
        ...latest.state,
        updated_at: latest.evidence.stage.completed_at,
        stages: {
          ...latest.state.stages,
          executor: {
            ...latest.state.stages.executor,
            status: "succeeded",
            actor: latest.evidence.stage.actor,
            attempts: latest.evidence.stage.attempts,
            completed_at: latest.evidence.stage.completed_at,
            artifact_ref: latest.evidenceRef,
          },
        },
      };
      if (options.resumeFrom === "executor") {
        const forcedChanges =
          initialChanges.length > 0
            ? initialChanges
            : (latest.evidence.attempt_changes ?? latest.evidence.changes).map(
                (change) => change.path,
              );
        return { kind: "resumable", target: executorTarget(latest, forcedChanges) };
      }
      return {
        kind: "resumable",
        target: {
          stage: "reporter",
          runId: latest.runId,
          stateRef: latest.stateRef,
          statePath: latest.statePath,
          state: recoveredState,
          evidence: latest.evidence,
          evidenceRef: latest.evidenceRef,
        },
      };
    }
    return {
      kind: "resumable",
      target: executorTarget(latest),
    };
  }
  if (latest.state.stages.executor.status !== "succeeded") {
    return {
      kind: "not-resumable",
      reason: `executor stage is "${latest.state.stages.executor.status}" for run ${latest.runId}; re-run the item instead`,
    };
  }
  const evidenceRef = latest.state.stages.executor.artifact_ref;
  if (!latest.evidence || !evidenceRef) {
    return {
      kind: "not-resumable",
      reason: `executor evidence is missing or invalid for run ${latest.runId}`,
    };
  }
  const inferredStage =
    latest.state.stages.reporter.status === "succeeded" ? "integrate" : "reporter";
  if (options.resumeFrom === "executor") {
    const blocker = integratedRunBlocker(latest.state);
    if (blocker) {
      return {
        kind: "not-resumable",
        reason: [blocker, options.integratedNextStep].filter(Boolean).join("; "),
      };
    }
    const forcedChanges =
      initialChanges.length > 0
        ? initialChanges
        : (latest.evidence.attempt_changes ?? latest.evidence.changes).map((change) => change.path);
    return { kind: "resumable", target: executorTarget(latest, forcedChanges) };
  }
  return {
    kind: "resumable",
    target: {
      // reporter が成功済みなら残っているのは統合だけ。executor / reporter は起動しない。
      stage: inferredStage,
      runId: latest.runId,
      stateRef: latest.stateRef,
      statePath: latest.statePath,
      state: latest.state,
      evidence: latest.evidence,
      evidenceRef,
    },
  };
}

/** Command that resumes a register run from the stage where it stopped, or from the executor. */
export function registerResumeCommand(itemId: string, from?: RegisterResumeFrom): string {
  const command = `exec run --register ${itemId} --worktree --resume`;
  return from ? `${command} --resume-from ${from}` : command;
}

export function findResumableRegisterRun(input: {
  repoRoot: string;
  worktreePath: string;
  executionPath: string;
  taskId: string;
  resumeFrom?: RegisterResumeFrom;
}): RegisterResumeLookup {
  const candidates = loadRegisterResumeCandidates(input);
  // Preparation can fail before checkpoint files reach the worktree. Include root-side run
  // directories, and never let a missing/corrupt latest state expose an older integrated run.
  const executionRel = relative(input.repoRoot, input.executionPath);
  const directories = [...new Set([input.repoRoot, input.worktreePath])].flatMap((root) => {
    const itemDir = runItemDirectory(join(root, executionRel), "register", input.taskId);
    return existsSync(itemDir)
      ? readdirSync(itemDir, { withFileTypes: true })
          .filter((entry) => entry.isDirectory())
          // Logs kept from a discarded worktree are not a run to resume.
          .filter((entry) => !isLogOnlyRunDirectory(join(itemDir, entry.name)))
          .map((entry) => ({ root, name: entry.name, directory: join(itemDir, entry.name) }))
      : [];
  });
  const latestName = directories
    .map((entry) => entry.name)
    .sort(
      (a, b) => runCreationOrder(a, a).localeCompare(runCreationOrder(b, b)) || a.localeCompare(b),
    )
    .at(-1);
  if (latestName) {
    const isLatest = (runId: string) => isRunDirectoryOf(input.taskId, runId, latestName);
    const records = directories.filter((entry) => entry.name === latestName);
    let candidate = candidates.find((entry) => isLatest(entry.runId));
    if (
      !candidate &&
      records.some(
        (record) =>
          record.root === input.worktreePath &&
          existsSync(join(record.directory, "pipeline-state.json")),
      )
    ) {
      return {
        kind: "not-resumable",
        reason: `pipeline state is invalid for latest run ${latestName}; refusing to resume an older run`,
      };
    }
    if (!candidate) {
      for (const record of records) {
        const stateRef = relative(record.root, join(record.directory, "pipeline-state.json"))
          .split(sep)
          .join("/");
        const checkpoint = loadPipelineResumeCheckpoint({
          worktreePath: record.root,
          stateRef,
          taskId: input.taskId,
        });
        if (
          checkpoint &&
          isLatest(checkpoint.state.run_id) &&
          checkpoint.state.stages.prepare &&
          checkpoint.state.stages.executor.status === "pending"
        ) {
          candidate = {
            runId: checkpoint.state.run_id,
            stateRef,
            statePath: join(input.worktreePath, stateRef),
            state: checkpoint.state,
          };
          break;
        }
      }
    }
    // Compatibility for runs interrupted by older runners before they wrote any state. Only
    // untouched plan/result scaffolds with no execution traces qualify for preparation recovery.
    if (
      !candidate &&
      records.every((record) => !existsSync(join(record.directory, "pipeline-state.json")))
    ) {
      for (const record of records) {
        const planPath = join(record.directory, "plan.md");
        const resultPath = join(record.directory, "result.md");
        if (!existsSync(planPath) || !existsSync(resultPath)) continue;
        if (
          records.some((entry) =>
            readdirSync(entry.directory).some((name) =>
              /^(evidence|executor|reporter)([.-]|$)/.test(name),
            ),
          )
        )
          break;
        const plan = readSpecdojoNamespace(readFileSync(planPath, "utf8"));
        const result = readSpecdojoNamespace(readFileSync(resultPath, "utf8"));
        if (
          plan.type !== "exec-plan" ||
          result.type !== "exec-result" ||
          plan.task_id !== input.taskId ||
          result.task_id !== input.taskId ||
          result.status !== "in_progress" ||
          result.completed_at
        )
          continue;
        const stateRef = relative(record.root, join(record.directory, "pipeline-state.json"))
          .split(sep)
          .join("/");
        const state = updatePipelineStage(
          createPipelineState({
            taskId: input.taskId,
            runId: recordStem(planPath),
            updatedAt:
              typeof result.started_at === "string" ? result.started_at : new Date().toISOString(),
            executorActor: typeof result.agent === "string" ? result.agent : undefined,
            artifacts: {
              plan_ref: relative(record.root, planPath).split(sep).join("/"),
              result_ref: relative(record.root, resultPath).split(sep).join("/"),
            },
          }),
          "prepare",
          { status: "failed" },
          new Date().toISOString(),
        );
        candidate = {
          runId: state.run_id,
          stateRef,
          statePath: join(input.worktreePath, stateRef),
          state,
        };
        break;
      }
    }
    if (!candidate)
      return {
        kind: "not-resumable",
        reason: `pipeline state is missing or invalid for latest run ${latestName}; refusing to resume an older run`,
      };
    // Root is authoritative only until the preparation checkpoint reaches the worktree.
    if (!candidates.some((entry) => isLatest(entry.runId))) candidates.push(candidate);
  }
  return selectResumableRegisterRun(
    candidates,
    input.resumeFrom
      ? {
          resumeFrom: input.resumeFrom,
          integratedNextStep: `run ${registerResumeCommand(input.taskId)} to finish the integration`,
        }
      : {},
  );
}

function runCreationOrder(runId: string, fallback: string): string {
  return runId.match(/\d{8}T\d{6}Z/)?.[0] ?? fallback;
}

// Schedule の明示的な executor 再開は、成功済み executor から reporter または統合の段へ進んだ run と、
// executor の報告が approach の必須項目を欠いて executor の段で止めた run（PJR-1GCD）に限る。
// 統合の段（commit・検査・merge）で止まった run も、どのリポジトリも統合していなければ
// worktree の成果を保ったまま executor へ戻す（PJR-ED0K）。run の選択・変更一覧・申し送りの
// 復元は register と同じ規則を使う。
export function selectScheduleExecutorResume(
  candidates: readonly RegisterResumeCandidate[],
): RegisterResumeLookup {
  const lookup = selectResumableRegisterRun(candidates, { resumeFrom: "executor" });
  if (lookup.kind !== "resumable") return lookup;
  const { state } = lookup.target;
  const candidate = candidates.find(
    (entry) => entry.runId === lookup.target.runId && entry.stateRef === lookup.target.stateRef,
  );
  const evidence = candidate?.executorEvidence ?? candidate?.evidence;
  const rejectedReport =
    state.stages.executor.status === "blocked" && evidence?.completion_status === "incomplete";
  if (state.stages.executor.status !== "succeeded" && !rejectedReport) {
    return {
      kind: "not-resumable",
      reason: `--resume-from executor requires a succeeded executor stage for run ${state.run_id} (status: ${state.stages.executor.status})`,
    };
  }
  if (evidence?.stage.status !== "succeeded") {
    return {
      kind: "not-resumable",
      reason: `succeeded executor evidence is missing or invalid for run ${state.run_id}`,
    };
  }
  const blocker = integratedRunBlocker(state);
  if (blocker) return { kind: "not-resumable", reason: blocker };
  return lookup;
}

export type RegisterResumeArtifacts = {
  // repo 相対（POSIX 区切り）。worktree と root で同じ相対パスを指す。
  planRef: string;
  resultRef: string;
  stem: string;
};

// state はエージェントが書き込める worktree 内のファイルのため、参照が root の外へ出ないことを
// 確認してから使う（絶対パスや `..` を含む参照は受け付けない）。
function isContainedRef(root: string, ref: string): boolean {
  if (!ref) return false;
  const rel = relative(root, resolve(root, ref));
  return rel !== "" && rel !== ".." && !rel.startsWith(`..${sep}`) && !isAbsolute(rel);
}

// reporter 段の入力（plan と result）を state から復元する。state に artifacts がある場合は
// それを正本とし、無い run では同じ run ディレクトリを参照する。
export function resolveRegisterResumeArtifacts(input: {
  repoRoot: string;
  worktreePath: string;
  executionPath: string;
  taskId: string;
  state: PipelineState;
}): RegisterResumeArtifacts | null {
  const executionRel = relative(input.repoRoot, input.executionPath).split(sep).join("/");
  const artifacts = input.state.artifacts;
  if (artifacts) {
    if (
      !isContainedRef(input.repoRoot, artifacts.plan_ref) ||
      !isContainedRef(input.worktreePath, artifacts.result_ref)
    ) {
      return null;
    }
    // Read the run's own state so a run recorded as `pjr-xxxx-…` keeps its run ID (PJR-HXZ9).
    const stem = recordStem(join(input.worktreePath, artifacts.result_ref));
    return { planRef: artifacts.plan_ref, resultRef: artifacts.result_ref, stem };
  }

  const records = taskRecordPaths(executionRel, input.taskId, input.state.run_id);
  if (!existsSync(join(input.worktreePath, records.result))) return null;
  // Refs are repository-relative with `/` separators, like the ones stored in the state.
  const toRef = (path: string): string => path.split(sep).join("/");
  return {
    planRef: toRef(records.plan),
    resultRef: toRef(records.result),
    stem: input.state.run_id,
  };
}
