import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  findResumableRegisterRun,
  loadRegisterResumeCandidates,
  resolveRegisterResumeArtifacts,
  selectResumableRegisterRun,
  selectScheduleExecutorResume,
  type RegisterResumeCandidate,
} from "../../../src/exec/register-resume.js";
import {
  resolveRegisterResumeExecutor,
  resolveRegisterResumeReporter,
} from "../../../src/exec/run/run.js";
import { registerResumeConflictPaths } from "../../../src/exec/run/register-resume.js";
import type { ExecEvidence } from "../../../src/exec/evidence.js";
import { createPipelineState, type PipelineState } from "../../../src/exec/pipeline-state.js";
import type { MemberRoster, ProjectMember } from "../../../src/shared/specdojo-config.js";

const TASK_ID = "PJR-AB12";
const EXECUTION_REL = path.join("docs", "ja", "projects", "test", "execution");

function makeEvidence(runId: string): ExecEvidence {
  return {
    schema_version: 1,
    task_id: TASK_ID,
    run_id: runId,
    stage: {
      role: "executor",
      actor: "exec-1",
      status: "succeeded",
      started_at: "2026-08-20T00:00:00Z",
      completed_at: "2026-08-20T00:10:00Z",
      exit_code: 0,
      attempts: 1,
    },
    changes: [{ path: "docs/sample.md", status: "M" }],
    diff_summary: { files_changed: 1, summary: "1 file changed" },
    validations: [{ command: "npm run test:unit", status: "passed", summary: "ok" }],
    final_message: "done",
    log_refs: [],
  };
}

function makeState(
  overrides: {
    runId?: string;
    updatedAt?: string;
    executorStatus?: PipelineState["stages"]["executor"]["status"];
    reporterStatus?: PipelineState["stages"]["reporter"]["status"];
    integrateStatus?: PipelineState["stages"]["executor"]["status"];
    evidenceRef?: string | null;
  } = {},
): PipelineState {
  const runId = overrides.runId ?? "20260820T000000Z-aaaa";
  const state = createPipelineState({
    taskId: TASK_ID,
    runId,
    updatedAt: overrides.updatedAt ?? "2026-08-20T00:10:00Z",
    executorActor: "exec-1",
    reporterActor: "report-1",
  });
  return {
    ...state,
    stages: {
      executor: {
        ...state.stages.executor,
        status: overrides.executorStatus ?? "succeeded",
        attempts: 1,
        artifact_ref:
          overrides.evidenceRef === undefined
            ? `${EXECUTION_REL}/runs/register/${TASK_ID}/${runId}/evidence.json`
                .split(path.sep)
                .join("/")
            : overrides.evidenceRef,
      },
      reporter: {
        ...state.stages.reporter,
        status: overrides.reporterStatus ?? "failed",
      },
      ...(overrides.integrateStatus
        ? {
            integrate: {
              status: overrides.integrateStatus,
              actor: "report-1",
              attempts: 1,
              started_at: "2026-08-20T00:20:00Z",
              completed_at: "2026-08-20T00:21:00Z",
              artifact_ref: null,
            },
          }
        : {}),
    },
  };
}

function makeCandidate(
  overrides: Partial<RegisterResumeCandidate> & { state: PipelineState },
): RegisterResumeCandidate {
  return {
    runId: overrides.state.run_id,
    stateRef: `state/${overrides.state.run_id}.json`,
    statePath: `/tmp/state/${overrides.state.run_id}.json`,
    evidence: makeEvidence(overrides.state.run_id),
    evidenceRef: overrides.state.stages.executor.artifact_ref ?? undefined,
    ...overrides,
  };
}

function makeAgent(overrides: Partial<ProjectMember> = {}): ProjectMember {
  return {
    nickname: "report-1",
    display_name: "Reporter 1",
    email: null,
    roles: [],
    type: "agent",
    stage_role: "reporter",
    command: "run-report-1",
    ...overrides,
  };
}

function makeRoster(members: ProjectMember[]): MemberRoster {
  return { version: 1, project_id: "test", members };
}

describe("preparation resume selection", () => {
  it.each(["running", "failed", "succeeded"] as const)(
    "resumes %s preparation ahead of an older run updated more recently",
    (status) => {
      const old = makeState({
        runId: "pjr-ab12-20260820T000000Z-old",
        updatedAt: "2026-08-30T00:00:00Z",
        reporterStatus: "succeeded",
        integrateStatus: "succeeded",
      });
      const state = createPipelineState({
        taskId: TASK_ID,
        runId: "pjr-ab12-20260821T000000Z-new",
        updatedAt: "2026-08-21T00:00:00Z",
      });
      state.stages.prepare = { ...state.stages.executor, status };
      expect(
        selectResumableRegisterRun([
          makeCandidate({ state: old }),
          { runId: state.run_id, stateRef: "state.json", statePath: "state.json", state },
        ]),
      ).toMatchObject({
        kind: "resumable",
        target: { stage: "prepare", runId: state.run_id },
      });
    },
  );

  it("refuses integration when the executor never ran even if the reporter claims success", () => {
    const state = makeState({ executorStatus: "pending", reporterStatus: "succeeded" });
    expect(selectResumableRegisterRun([makeCandidate({ state })])).toMatchObject({
      kind: "not-resumable",
      reason: expect.stringContaining("requires a succeeded executor"),
    });
  });
});

describe("selectScheduleExecutorResume", () => {
  it.each(["pending", "running", "failed", "rate_limited"] as const)(
    "restarts the executor before a %s reporter, preserving changes and handoff",
    (reporterStatus) => {
      const state = makeState({ reporterStatus });
      const evidence = makeEvidence(state.run_id);
      evidence.block_reason = "fix executor validation";
      expect(selectScheduleExecutorResume([makeCandidate({ state, evidence })])).toMatchObject({
        kind: "resumable",
        target: {
          stage: "executor",
          runId: state.run_id,
          initialChanges: ["docs/sample.md"],
          handoff: ["fix executor validation"],
        },
      });
    },
  );

  it.each(["running", "pending", "failed", "blocked", "rate_limited"] as const)(
    "rejects an executor with status %s even when evidence exists",
    (executorStatus) => {
      const actual = selectScheduleExecutorResume([
        makeCandidate({ state: makeState({ executorStatus }) }),
      ]);
      expect(actual).toMatchObject({ kind: "not-resumable" });
      if (actual.kind === "not-resumable") expect(actual.reason).toContain("executor");
    },
  );

  it.each(["failed", "running"] as const)(
    "restarts the executor after a %s integration that integrated no repository",
    (integrateStatus) => {
      const state = makeState({ reporterStatus: "succeeded", integrateStatus });
      const evidence = makeEvidence(state.run_id);
      evidence.block_reason = "fix the excluded path";
      expect(selectScheduleExecutorResume([makeCandidate({ state, evidence })])).toMatchObject({
        kind: "resumable",
        target: {
          stage: "executor",
          runId: state.run_id,
          initialChanges: ["docs/sample.md"],
          handoff: ["fix the excluded path"],
        },
      });
    },
  );

  it("restarts the executor when the runner rejected its report at the executor stage", () => {
    const state = makeState({ executorStatus: "blocked", reporterStatus: "pending" });
    const evidence = makeEvidence(state.run_id);
    evidence.completion_status = "incomplete";
    evidence.block_reason = "executor evidence lacks valid condense_records";

    expect(selectScheduleExecutorResume([makeCandidate({ state, evidence })])).toMatchObject({
      kind: "resumable",
      target: {
        stage: "executor",
        runId: state.run_id,
        handoff: ["executor evidence lacks valid condense_records"],
      },
    });
  });

  it("restarts the executor after an integration whose latest report was incomplete", () => {
    const state = makeState({ reporterStatus: "succeeded", integrateStatus: "failed" });
    const evidence = { ...makeEvidence(state.run_id), completion_status: "incomplete" as const };
    expect(
      selectScheduleExecutorResume([makeCandidate({ state, executorEvidence: evidence })]),
    ).toMatchObject({ kind: "resumable", target: { stage: "executor" } });
  });

  it("rejects the executor after the integration succeeded", () => {
    const state = makeState({ reporterStatus: "succeeded", integrateStatus: "succeeded" });
    expect(selectScheduleExecutorResume([makeCandidate({ state })])).toEqual({
      kind: "not-resumable",
      reason: `cannot resume the executor after the integration of run ${state.run_id} succeeded`,
    });
  });

  it("rejects the executor when a repository was already integrated", () => {
    const base = makeState({ reporterStatus: "succeeded", integrateStatus: "failed" });
    const state: PipelineState = {
      ...base,
      stages: {
        ...base.stages,
        integrate: {
          ...base.stages.integrate!,
          repos: {
            app: { status: "merged", commit: "abc123", merged_at: "2026-08-20T00:21:00Z" },
            project: { status: "failed", commit: null, merged_at: null, error: "conflict" },
          },
        },
      },
    };
    expect(selectScheduleExecutorResume([makeCandidate({ state })])).toEqual({
      kind: "not-resumable",
      reason:
        `cannot resume the executor from the integrate stage of run ${state.run_id}: ` +
        "already integrated repositories: app",
    });
  });

  it("restarts the executor when the products were only unchanged or retained", () => {
    const base = makeState({ reporterStatus: "succeeded", integrateStatus: "failed" });
    const record = { commit: null, merged_at: null };
    const state: PipelineState = {
      ...base,
      stages: {
        ...base.stages,
        integrate: {
          ...base.stages.integrate!,
          repos: {
            app1: { status: "unchanged", ...record },
            app2: { status: "branch-only", ...record },
            project: { status: "failed", ...record, error: "conflict" },
          },
        },
      },
    };
    expect(selectScheduleExecutorResume([makeCandidate({ state })])).toMatchObject({
      kind: "resumable",
      target: { stage: "executor" },
    });
  });

  it("rejects missing state and missing evidence", () => {
    expect(selectScheduleExecutorResume([])).toMatchObject({ kind: "not-resumable" });
    expect(
      selectScheduleExecutorResume([makeCandidate({ state: makeState(), evidence: undefined })]),
    ).toMatchObject({ kind: "not-resumable", reason: expect.stringContaining("evidence") });
  });

  it("rejects failed incomplete evidence even when the state claims executor success", () => {
    const state = makeState();
    const evidence = makeEvidence(state.run_id);
    evidence.stage.status = "failed";
    evidence.completion_status = "incomplete";
    expect(
      selectScheduleExecutorResume([
        makeCandidate({ state, executorEvidence: evidence, evidence: undefined }),
      ]),
    ).toMatchObject({
      kind: "not-resumable",
      reason: expect.stringContaining("executor evidence"),
    });
  });
});

describe("selectResumableRegisterRun", () => {
  it.each(["blocked", "running", "succeeded"] as const)(
    "resumes an incomplete executor with partial changes and handoff from %s",
    (executorStatus) => {
      const state = makeState({ executorStatus });
      const evidence = makeEvidence(state.run_id);
      evidence.completion_status = "incomplete";
      evidence.block_reason = "executor reported incomplete: 実装途中";
      evidence.handoff = ["残りの処理を追加する"];
      for (const options of [{}, { resumeFrom: "executor" as const }]) {
        expect(
          selectResumableRegisterRun(
            [makeCandidate({ state, executorEvidence: evidence, evidence })],
            options,
          ),
        ).toMatchObject({
          kind: "resumable",
          target: {
            stage: "executor",
            initialChanges: ["docs/sample.md"],
            handoff: [evidence.block_reason, ...evidence.handoff],
          },
        });
      }
    },
  );

  it("run が1件も無い場合は理由つきで再開不可を返す", () => {
    const actual = selectResumableRegisterRun([]);

    expect(actual).toEqual({
      kind: "not-resumable",
      reason: "no pipeline run state found in the worktree",
    });
  });

  it("executor が succeeded で reporter 未完了の最新 run を再開対象にする", () => {
    const older = makeCandidate({
      state: makeState({ runId: "run-old", updatedAt: "2026-08-20T00:00:00Z" }),
    });
    const latest = makeCandidate({
      state: makeState({ runId: "run-new", updatedAt: "2026-08-21T00:00:00Z" }),
    });

    const actual = selectResumableRegisterRun([older, latest]);

    expect(actual.kind).toBe("resumable");
    if (actual.kind !== "resumable") return;
    expect(actual.target.stage).toBe("reporter");
    if (actual.target.stage !== "reporter") return;
    expect(actual.target.runId).toBe("run-new");
    expect(actual.target.evidence.run_id).toBe("run-new");
    expect(actual.target.evidenceRef).toContain("run-new/evidence.json");
  });

  it("reporter 未完了の run は指定により executor から再開できる", () => {
    const evidence = {
      ...makeEvidence("run-parent-failed"),
      validations: [
        {
          id: "test-unit",
          source: "runner" as const,
          command: "npm run test:unit",
          status: "failed" as const,
          summary: "1 test failed",
        },
      ],
    };
    const candidate = makeCandidate({
      state: makeState({ runId: "run-parent-failed" }),
      executorEvidence: evidence,
      evidence,
    });

    const actual = selectResumableRegisterRun([candidate], { resumeFrom: "executor" });

    expect(actual.kind).toBe("resumable");
    if (actual.kind !== "resumable" || actual.target.stage !== "executor") return;
    expect(actual.target.initialChanges).toEqual(["docs/sample.md"]);
    expect(actual.target.handoff).toEqual(["parent validation test-unit failed: 1 test failed"]);
  });

  it.each([undefined, "failed", "running"] as const)(
    "どのリポジトリも統合していない統合段（%s）の run は指定により executor から再開できる",
    (integrateStatus) => {
      const candidate = makeCandidate({
        state: makeState({ reporterStatus: "succeeded", integrateStatus }),
      });

      expect(selectResumableRegisterRun([candidate], { resumeFrom: "executor" })).toMatchObject({
        kind: "resumable",
        target: { stage: "executor", runId: candidate.runId, initialChanges: ["docs/sample.md"] },
      });
      // 指定がなければ、これまでどおり統合だけを再開する。
      expect(selectResumableRegisterRun([candidate])).toMatchObject({
        kind: "resumable",
        target: { stage: "integrate" },
      });
    },
  );

  it("統合が成功済みの run は、理由と次の操作を示して executor へ戻さない", () => {
    const candidate = makeCandidate({
      state: makeState({ reporterStatus: "succeeded", integrateStatus: "succeeded" }),
    });

    expect(
      selectResumableRegisterRun([candidate], {
        resumeFrom: "executor",
        integratedNextStep: "run exec run --resume",
      }),
    ).toEqual({
      kind: "not-resumable",
      reason:
        `cannot resume the executor after the integration of run ${candidate.runId} succeeded; ` +
        "run exec run --resume",
    });
  });

  it("executor が running のまま残った最新 run を executor 再開対象にする", () => {
    const candidate = makeCandidate({
      state: makeState({ executorStatus: "running", evidenceRef: null }),
      evidence: undefined,
    });

    const actual = selectResumableRegisterRun([candidate]);

    expect(actual.kind).toBe("resumable");
    if (actual.kind !== "resumable") return;
    expect(actual.target.stage).toBe("executor");
    expect(actual.target.runId).toBe(candidate.runId);
  });

  it("executor evidence 保存後に running のまま中断した run は reporter 再開対象にする", () => {
    const evidenceRef = `${EXECUTION_REL}/runs/register/${TASK_ID}/run-interrupted/evidence.json`
      .split(path.sep)
      .join("/");
    const candidate = makeCandidate({
      state: makeState({
        runId: "run-interrupted",
        executorStatus: "running",
        evidenceRef: null,
      }),
      evidence: makeEvidence("run-interrupted"),
      evidenceRef,
    });

    const actual = selectResumableRegisterRun([candidate]);

    expect(actual.kind).toBe("resumable");
    if (actual.kind !== "resumable") return;
    expect(actual.target.stage).toBe("reporter");
    expect(actual.target.state.stages.executor.status).toBe("succeeded");
    expect(actual.target.state.stages.executor.artifact_ref).toBe(evidenceRef);
  });

  it("executor が rate_limited の run は evidence があっても executor 再開対象にする", () => {
    const evidenceRef = `${EXECUTION_REL}/runs/register/${TASK_ID}/run-rate-limited/evidence.json`
      .split(path.sep)
      .join("/");
    const candidate = makeCandidate({
      state: makeState({
        runId: "run-rate-limited",
        executorStatus: "rate_limited",
        evidenceRef: null,
      }),
      executorEvidence: {
        ...makeEvidence("run-rate-limited"),
        stage: {
          ...makeEvidence("run-rate-limited").stage,
          status: "rate_limited",
          exit_code: 75,
        },
        attempt_changes: [{ path: "docs/first-attempt.md", status: "M" }],
      },
      evidence: undefined,
      evidenceRef,
    });

    const actual = selectResumableRegisterRun([candidate]);

    expect(actual.kind).toBe("resumable");
    if (actual.kind !== "resumable") return;
    // rate limit で打ち切られた executor は作業を完了していないため、evidence があっても
    // reporter へ進めない。
    expect(actual.target.stage).toBe("executor");
    expect(actual.target.runId).toBe("run-rate-limited");
    if (actual.target.stage !== "executor") return;
    expect(actual.target.initialChanges).toEqual(["docs/first-attempt.md"]);
  });

  it("複数回の resume でも最初の executor 変更集合を下限として保持する", () => {
    const firstEvidence = {
      ...makeEvidence("run-first"),
      stage: {
        ...makeEvidence("run-first").stage,
        status: "rate_limited" as const,
        exit_code: 75,
      },
      attempt_changes: [{ path: "docs/first-attempt.md", status: "M" }],
    };
    const secondEvidence = {
      ...makeEvidence("run-second"),
      stage: {
        ...makeEvidence("run-second").stage,
        status: "rate_limited" as const,
        exit_code: 75,
      },
      attempt_changes: [{ path: "docs/second-attempt.md", status: "M" }],
    };
    const first = makeCandidate({
      state: makeState({
        runId: "run-first",
        updatedAt: "2026-08-20T00:00:00Z",
        executorStatus: "rate_limited",
      }),
      executorEvidence: firstEvidence,
      evidence: undefined,
    });
    const second = makeCandidate({
      state: makeState({
        runId: "run-second",
        updatedAt: "2026-08-21T00:00:00Z",
        executorStatus: "rate_limited",
      }),
      executorEvidence: secondEvidence,
      evidence: undefined,
    });

    const actual = selectResumableRegisterRun([second, first]);

    expect(actual.kind).toBe("resumable");
    if (actual.kind !== "resumable" || actual.target.stage !== "executor") return;
    expect(actual.target.runId).toBe("run-second");
    expect(actual.target.initialChanges).toEqual(["docs/first-attempt.md"]);
  });

  it("同じ run を再開して上書きされた evidence より、保存済みの最初の試行を下限にする", () => {
    const runId = "run-same";
    const firstAttempt: ExecEvidence = {
      ...makeEvidence(runId),
      completion_status: "incomplete",
      attempt_changes: [{ path: "dist/stray.html", status: "??" }],
    };
    const coverageBlocked: ExecEvidence = {
      ...makeEvidence(runId),
      completion_status: "incomplete",
      block_reason: "resumed executor did not account for every plan target: dist/stray.html",
      attempt_changes: [{ path: "docs/ticket.md", status: "M" }],
    };
    const candidate = makeCandidate({
      state: makeState({ runId, executorStatus: "blocked" }),
      executorEvidence: coverageBlocked,
      evidence: undefined,
      archivedExecutorEvidence: [firstAttempt],
    });

    const actual = selectResumableRegisterRun([candidate], { resumeFrom: "executor" });

    expect(actual.kind).toBe("resumable");
    if (actual.kind !== "resumable" || actual.target.stage !== "executor") return;
    expect(actual.target.initialChanges).toEqual(["dist/stray.html"]);
    expect(actual.target.handoff).toEqual([
      "resumed executor did not account for every plan target: dist/stray.html",
    ]);
  });

  it("保護機構で blocked になった run は evidence があっても executor 再開対象にする", () => {
    const candidate = makeCandidate({
      state: makeState({
        runId: "run-protection-blocked",
        executorStatus: "blocked",
      }),
      executorEvidence: {
        ...makeEvidence("run-protection-blocked"),
        block_reason: "agent-config-write requires a human handoff",
      },
    });

    const actual = selectResumableRegisterRun([candidate]);

    expect(actual.kind).toBe("resumable");
    if (actual.kind !== "resumable") return;
    expect(actual.target.stage).toBe("executor");
    expect(actual.target.runId).toBe("run-protection-blocked");
    if (actual.target.stage !== "executor") return;
    expect(actual.target.handoff).toEqual(["agent-config-write requires a human handoff"]);
  });

  it("最新 run の executor が未完了なら、古い再開可能な run へ遡らない", () => {
    const resumable = makeCandidate({
      state: makeState({ runId: "run-old", updatedAt: "2026-08-20T00:00:00Z" }),
    });
    const latest = makeCandidate({
      state: makeState({
        runId: "run-new",
        updatedAt: "2026-08-21T00:00:00Z",
        executorStatus: "failed",
      }),
    });

    const actual = selectResumableRegisterRun([resumable, latest]);

    expect(actual).toEqual({
      kind: "not-resumable",
      reason: 'executor stage is "failed" for run run-new; re-run the item instead',
    });
  });

  it("reporter が succeeded の run は統合段からの再開対象にする", () => {
    const candidate = makeCandidate({ state: makeState({ reporterStatus: "succeeded" }) });

    const actual = selectResumableRegisterRun([candidate]);

    expect(actual.kind).toBe("resumable");
    if (actual.kind !== "resumable") return;
    expect(actual.target.stage).toBe("integrate");
    expect(actual.target.runId).toBe(candidate.runId);
  });

  it("統合が失敗した run も統合段から再開できる", () => {
    const candidate = makeCandidate({
      state: makeState({ reporterStatus: "succeeded", integrateStatus: "failed" }),
    });

    const actual = selectResumableRegisterRun([candidate]);

    expect(actual.kind).toBe("resumable");
    if (actual.kind !== "resumable") return;
    expect(actual.target.stage).toBe("integrate");
  });

  it("統合が succeeded として記録済みでも、worktree が残る run は統合段から再開できる", () => {
    // worktree は統合が完了したときにだけ撤去されるため、state 上の succeeded より
    // worktree が残っている事実を優先する（merge 後の撤去失敗から回復するため）。
    const candidate = makeCandidate({
      state: makeState({ reporterStatus: "succeeded", integrateStatus: "succeeded" }),
    });

    const actual = selectResumableRegisterRun([candidate]);

    expect(actual.kind).toBe("resumable");
    if (actual.kind !== "resumable") return;
    expect(actual.target.stage).toBe("integrate");
  });

  it("executor evidence が欠けている run は再開不可にする", () => {
    const candidate = makeCandidate({ state: makeState({}), evidence: undefined });

    const actual = selectResumableRegisterRun([candidate]);

    expect(actual).toEqual({
      kind: "not-resumable",
      reason: `executor evidence is missing or invalid for run ${candidate.runId}`,
    });
  });
});

describe("loadRegisterResumeCandidates / findResumableRegisterRun", () => {
  let root = "";

  beforeEach(() => {
    root = mkdtempSync(path.join(tmpdir(), "specdojo-register-resume-"));
  });

  afterEach(() => {
    rmSync(root, { recursive: true, force: true });
  });

  function writeRun(runId: string, state: PipelineState, evidence?: ExecEvidence): void {
    const dir = path.join(root, EXECUTION_REL, "runs", "register", TASK_ID, runId);
    mkdirSync(dir, { recursive: true });
    writeFileSync(
      path.join(dir, "pipeline-state.json"),
      `${JSON.stringify(state, null, 2)}\n`,
      "utf8",
    );
    if (evidence) {
      writeFileSync(
        path.join(dir, "evidence.json"),
        `${JSON.stringify(evidence, null, 2)}\n`,
        "utf8",
      );
    }
  }

  it("does not fall back to an integrated run when the latest state is corrupt", () => {
    const oldId = "20260820T000000Z-old";
    writeRun(
      oldId,
      makeState({ runId: oldId, reporterStatus: "succeeded", integrateStatus: "succeeded" }),
      makeEvidence(oldId),
    );
    const latestId = "20260821T000000Z-new";
    const latestDir = path.join(root, EXECUTION_REL, "runs/register", TASK_ID, latestId);
    mkdirSync(latestDir, { recursive: true });
    writeFileSync(path.join(latestDir, "pipeline-state.json"), "{broken");
    expect(
      findResumableRegisterRun({
        repoRoot: root,
        worktreePath: root,
        executionPath: path.join(root, EXECUTION_REL),
        taskId: TASK_ID,
      }),
    ).toMatchObject({
      kind: "not-resumable",
      reason: expect.stringContaining(latestId),
    });
  });

  it("does not fall back when the latest run has only an incomplete scaffold", () => {
    const oldId = "20260820T000000Z-old";
    writeRun(oldId, makeState({ runId: oldId, reporterStatus: "succeeded" }), makeEvidence(oldId));
    const latestId = "20260821T000000Z-new";
    const latestDir = path.join(root, EXECUTION_REL, "runs/register", TASK_ID, latestId);
    mkdirSync(latestDir, { recursive: true });
    writeFileSync(path.join(latestDir, "plan.md"), "# missing result");
    expect(
      findResumableRegisterRun({
        repoRoot: root,
        worktreePath: root,
        executionPath: path.join(root, EXECUTION_REL),
        taskId: TASK_ID,
      }),
    ).toMatchObject({
      kind: "not-resumable",
      reason: expect.stringContaining(latestId),
    });
  });

  it.each([undefined, "executor.log", "reporter.log", "evidence.json"])(
    "recovers a root-only legacy scaffold only when execution traces are absent (%s)",
    (trace) => {
      const runId = "20260821T000000Z-new";
      const dir = path.join(root, EXECUTION_REL, "runs/register", TASK_ID, runId);
      mkdirSync(dir, { recursive: true });
      writeFileSync(
        path.join(dir, "plan.md"),
        `---\nspecdojo:\n  type: exec-plan\n  task_id: ${TASK_ID}\n---\n# Plan\n`,
      );
      writeFileSync(
        path.join(dir, "result.md"),
        `---\nspecdojo:\n  type: exec-result\n  task_id: ${TASK_ID}\n  status: in_progress\n  agent: exec-1\n---\n# Result\n`,
      );
      if (trace) writeFileSync(path.join(dir, trace), "execution started");
      const lookup = findResumableRegisterRun({
        repoRoot: root,
        worktreePath: path.join(root, "worktree"),
        executionPath: path.join(root, EXECUTION_REL),
        taskId: TASK_ID,
      });
      expect(lookup).toMatchObject(
        trace
          ? {
              kind: "not-resumable",
              reason: expect.stringContaining(runId),
            }
          : {
              kind: "resumable",
              target: {
                stage: "prepare",
                // The short run directory gets its item ID back as written, as the runner
                // names new runs (PJR-ZXC8, PJR-HXZ9).
                runId: `${TASK_ID}-${runId}`,
                state: { stages: { executor: { status: "pending" } } },
              },
            },
      );
    },
  );

  it("worktree の run ディレクトリから state と executor evidence を読み出す", () => {
    const runId = "20260820T000000Z-aaaa";
    writeRun(runId, makeState({ runId }), makeEvidence(runId));

    const candidates = loadRegisterResumeCandidates({
      repoRoot: root,
      worktreePath: root,
      executionPath: path.join(root, EXECUTION_REL),
      taskId: TASK_ID,
    });

    expect(candidates).toHaveLength(1);
    expect(candidates[0].runId).toBe(runId);
    expect(candidates[0].evidence?.run_id).toBe(runId);
  });

  it("同じ run の以前の試行の evidence を試行順に読み出す", () => {
    const runId = "20260820T000000Z-attempts";
    writeRun(runId, makeState({ runId, executorStatus: "blocked" }), makeEvidence(runId));
    const dir = path.join(root, EXECUTION_REL, "runs", "register", TASK_ID, runId);
    for (const [attempt, changed] of [
      [1, "docs/first.md"],
      [2, "docs/second.md"],
    ] as const) {
      writeFileSync(
        path.join(dir, `evidence.attempt-${attempt}.json`),
        `${JSON.stringify({
          ...makeEvidence(runId),
          attempt_changes: [{ path: changed, status: "M" }],
        })}\n`,
        "utf8",
      );
    }

    const candidates = loadRegisterResumeCandidates({
      repoRoot: root,
      worktreePath: root,
      executionPath: path.join(root, EXECUTION_REL),
      taskId: TASK_ID,
    });

    expect(
      candidates[0].archivedExecutorEvidence?.map((evidence) => evidence.attempt_changes),
    ).toEqual([
      [{ path: "docs/first.md", status: "M" }],
      [{ path: "docs/second.md", status: "M" }],
    ]);
  });

  it("evidence.json が無い run は再開不可として理由を返す", () => {
    const runId = "20260820T000000Z-bbbb";
    writeRun(runId, makeState({ runId }));

    const actual = findResumableRegisterRun({
      repoRoot: root,
      worktreePath: root,
      executionPath: path.join(root, EXECUTION_REL),
      taskId: TASK_ID,
    });

    expect(actual).toEqual({
      kind: "not-resumable",
      reason: `executor evidence is missing or invalid for run ${runId}`,
    });
  });

  it("running state の直前に保存された executor evidence を復元する", () => {
    const runId = "20260820T000000Z-checkpoint";
    const state = makeState({ runId, executorStatus: "running", evidenceRef: null });
    writeRun(runId, state, makeEvidence(runId));

    const actual = findResumableRegisterRun({
      repoRoot: root,
      worktreePath: root,
      executionPath: path.join(root, EXECUTION_REL),
      taskId: TASK_ID,
    });

    expect(actual.kind).toBe("resumable");
    if (actual.kind !== "resumable") return;
    expect(actual.target.stage).toBe("reporter");
    expect(actual.target.state.stages.executor.status).toBe("succeeded");
  });

  it("evidence ディレクトリが無い worktree は再開不可になる", () => {
    const actual = findResumableRegisterRun({
      repoRoot: root,
      worktreePath: root,
      executionPath: path.join(root, EXECUTION_REL),
      taskId: TASK_ID,
    });

    expect(actual).toEqual({
      kind: "not-resumable",
      reason: "no pipeline run state found in the worktree",
    });
  });
});

describe("resolveRegisterResumeArtifacts", () => {
  let root = "";

  beforeEach(() => {
    root = mkdtempSync(path.join(tmpdir(), "specdojo-register-resume-artifacts-"));
  });

  afterEach(() => {
    rmSync(root, { recursive: true, force: true });
  });

  it("state の artifacts を正本として plan / result / stem を復元する", () => {
    const state: PipelineState = {
      ...makeState({}),
      artifacts: {
        plan_ref:
          "docs/ja/projects/test/execution/exec/plans/pjr-ab12-20260821T090000Z-abcd-plan.md",
        result_ref:
          "docs/ja/projects/test/execution/exec/results/pjr-ab12-20260821T090000Z-abcd-result.md",
      },
    };

    const actual = resolveRegisterResumeArtifacts({
      repoRoot: root,
      worktreePath: root,
      executionPath: path.join(root, EXECUTION_REL),
      taskId: TASK_ID,
      state,
    });

    expect(actual).toEqual({
      planRef: state.artifacts?.plan_ref,
      resultRef: state.artifacts?.result_ref,
      stem: "pjr-ab12-20260821T090000Z-abcd",
    });
  });

  it("artifacts の無い run は同じ run ディレクトリから復元する", () => {
    const state = makeState({});
    const runRef = `${EXECUTION_REL.split(path.sep).join("/")}/runs/register/${TASK_ID}/${state.run_id}`;
    mkdirSync(path.join(root, runRef), { recursive: true });
    writeFileSync(path.join(root, runRef, "result.md"), "", "utf8");
    expect(
      resolveRegisterResumeArtifacts({
        repoRoot: root,
        worktreePath: root,
        executionPath: path.join(root, EXECUTION_REL),
        taskId: TASK_ID,
        state,
      }),
    ).toEqual({
      planRef: `${runRef}/plan.md`,
      resultRef: `${runRef}/result.md`,
      stem: state.run_id,
    });
  });

  it.each([
    ["the lowercase run ID recorded before PJR-HXZ9", "pjr-ab12-20261130T134900Z-6fa94ebb"],
    ["the run ID with the item ID as written", "PJR-AB12-20261206T085946Z-d7a3eab8"],
  ])("restores the stem of a short run directory from %s", (_label, runId) => {
    const runRef = `${EXECUTION_REL.split(path.sep).join("/")}/runs/register/${TASK_ID}/${runId.slice(TASK_ID.length + 1)}`;
    const state: PipelineState = {
      ...makeState({ runId }),
      artifacts: { plan_ref: `${runRef}/plan.md`, result_ref: `${runRef}/result.md` },
    };
    mkdirSync(path.join(root, runRef), { recursive: true });
    writeFileSync(path.join(root, runRef, "pipeline-state.json"), JSON.stringify(state), "utf8");

    const actual = resolveRegisterResumeArtifacts({
      repoRoot: root,
      worktreePath: root,
      executionPath: path.join(root, EXECUTION_REL),
      taskId: TASK_ID,
      state,
    });

    expect(actual).toEqual({
      planRef: `${runRef}/plan.md`,
      resultRef: `${runRef}/result.md`,
      stem: runId,
    });
  });

  it("root の外を指す artifacts は受け付けずに null を返す", () => {
    const state: PipelineState = {
      ...makeState({}),
      artifacts: {
        plan_ref: "../outside/plan.md",
        result_ref: "docs/ja/projects/test/execution/exec/results/pjr-ab12-result.md",
      },
    };

    const actual = resolveRegisterResumeArtifacts({
      repoRoot: root,
      worktreePath: root,
      executionPath: path.join(root, EXECUTION_REL),
      taskId: TASK_ID,
      state,
    });

    expect(actual).toBeNull();
  });

  it("result が1件も無ければ復元できずに null を返す", () => {
    mkdirSync(path.join(root, EXECUTION_REL, "exec", "results"), { recursive: true });

    const actual = resolveRegisterResumeArtifacts({
      repoRoot: root,
      worktreePath: root,
      executionPath: path.join(root, EXECUTION_REL),
      taskId: TASK_ID,
      state: makeState({}),
    });

    expect(actual).toBeNull();
  });
});

describe("resolveRegisterResumeReporter", () => {
  it("--reporter-by を最優先で解決する", () => {
    const roster = makeRoster([
      makeAgent({ nickname: "report-1", command: "run-report-1" }),
      makeAgent({ nickname: "report-2", command: "run-report-2" }),
    ]);

    const actual = resolveRegisterResumeReporter(
      roster,
      { reporterBy: "report-2" },
      {},
      "report-1",
    );

    expect(actual).toEqual({
      kind: "command",
      candidate: { command: "run-report-2", actor: "report-2", provider: undefined },
    });
  });

  it("--reporter-by 省略時は pipeline-state に記録された reporter actor を使う", () => {
    const roster = makeRoster([makeAgent({ nickname: "report-1", command: "run-report-1" })]);

    const actual = resolveRegisterResumeReporter(roster, {}, {}, "report-1");

    expect(actual).toEqual({
      kind: "command",
      candidate: { command: "run-report-1", actor: "report-1", provider: undefined },
    });
  });

  it("reporter を特定できない場合は --reporter-by の指定を促す", () => {
    const actual = resolveRegisterResumeReporter(makeRoster([]), {}, {}, null);

    expect(actual).toEqual({
      kind: "error",
      message: "reporter agent is unknown for this run; specify --reporter-by <nickname>",
    });
  });

  it("stage_role が reporter でない nickname はエラーにする", () => {
    const roster = makeRoster([
      makeAgent({ nickname: "exec-1", stage_role: "executor", command: "run-exec-1" }),
    ]);

    const actual = resolveRegisterResumeReporter(roster, { reporterBy: "exec-1" }, {}, null);

    expect(actual.kind).toBe("error");
    if (actual.kind !== "error") return;
    expect(actual.message).toMatch(/--reporter-by agent must have stage_role: reporter/);
  });
});

describe("resolveRegisterResumeExecutor", () => {
  it("--executor-by 省略時は pipeline-state に記録された executor actor を使う", () => {
    const roster = makeRoster([
      makeAgent({ nickname: "exec-1", stage_role: "executor", command: "run-exec-1" }),
    ]);

    const actual = resolveRegisterResumeExecutor(roster, {}, {}, "exec-1");

    expect(actual).toEqual({
      kind: "command",
      candidate: { command: "run-exec-1", actor: "exec-1", provider: undefined },
    });
  });
});

describe("registerResumeConflictPaths", () => {
  const repoRoot = path.join(tmpdir(), "specdojo-resume-conflict-paths");
  const ticketRel = "docs/ja/projects/test/controls/project-register/pjr-ab12-sample.md";
  const eventRel = "docs/ja/projects/test/controls/project-register/events/pjr-ab12.yaml";

  function ticket(status: string, blockReason: string | null, result: string): string {
    return [
      "---",
      "specdojo:",
      "  id: test:pjr-ab12-sample",
      "  type: project",
      "  status: draft",
      "  item_type: issue",
      `  item_status: ${status}`,
      "  priority: medium",
      "  owner: DEV",
      '  registered_at: "2026-11-16T00:00:00Z"',
      "  due_on: null",
      ...(blockReason ? [`  block_reason: ${blockReason}`] : []),
      "---",
      "",
      "# PJR-AB12 sample",
      "",
      "## 1. 対応結果",
      "",
      result,
      "",
    ].join("\n");
  }

  it("keeps the exec branch body with the target lifecycle for the ticket and takes the target for other bookkeeping", () => {
    const actual = registerResumeConflictPaths(
      repoRoot,
      [path.join(repoRoot, ticketRel), path.join(repoRoot, eventRel)],
      ticketRel,
    );

    expect(actual.projectTheirsPaths).toEqual([eventRel]);
    const resolver = actual.projectResolvedPaths.get(ticketRel);
    expect(resolver).toBeDefined();
    const merged = resolver!(
      ticket("review", null, "- 原因: executor が書いた本文"),
      ticket("waiting", "integration failed", "-"),
    );
    expect(merged).toContain("- 原因: executor が書いた本文");
    expect(merged).toContain("item_status: waiting");
    expect(merged).toContain("block_reason: integration failed");
    expect(merged).not.toContain("item_status: review");
  });

  it("throws when the target ticket cannot be parsed so that the sync keeps the exec branch", () => {
    const actual = registerResumeConflictPaths(repoRoot, [], "docs/not-a-ticket.md");

    expect(() => actual.projectResolvedPaths.get("docs/not-a-ticket.md")!("body", "body")).toThrow(
      /could not parse register item: docs\/not-a-ticket\.md/,
    );
  });

  it("sets aside the run records and resolves the uncommitted ticket with the target (PJR-XQHG)", () => {
    const runDir = "docs/ja/projects/test/execution/runs/register/PJR-AB12/20261204T000000Z-abcd";

    const actual = registerResumeConflictPaths(repoRoot, [], ticketRel, [runDir]);

    expect(actual.projectRunnerOwnedPaths).toEqual([runDir]);
    expect([...actual.projectUncommittedResolvers.keys()]).toEqual([ticketRel]);
  });

  it("keeps every bookkeeping path on the target side when the item has no ticket", () => {
    const actual = registerResumeConflictPaths(repoRoot, [path.join(repoRoot, eventRel)], null);

    expect(actual.projectTheirsPaths).toEqual([eventRel]);
    expect(actual.projectResolvedPaths.size).toBe(0);
  });
});
