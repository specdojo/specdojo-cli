/** Where `grade run` writes: the current working tree or a dedicated worktree (PJR-SG6X). */
export type GradeExecution = "in-place" | "worktree";

/** What `grade run` does when the grader is the agent that wrote the document (PJR-K609). */
export type GradeSameAgentPolicy = "warn" | "stop";

/** A grade worktree checked out on its own branch from the integration branch. */
export type GradeWorktree = { path: string; branch: string; created: boolean };

/**
 * Worktree preparation and integration for `grade run --worktree`, supplied by CLI wiring so
 * grading reuses the exec worktree parts without importing exec internals.
 */
export type GradeWorktreeRuntime = {
  prepare: (opts: { repoRoot: string; project: string; runId: string }) => Promise<GradeWorktree>;
  /**
   * Bring the worktree branch into the branch checked out at repoRoot as one commit. Throws
   * without changing repoRoot when the merge cannot complete (for example a conflict).
   */
  integrate: (opts: {
    repoRoot: string;
    project: string;
    worktree: GradeWorktree;
    message: string;
  }) => Promise<void>;
  /** Remove an integrated worktree and its branch. */
  remove: (opts: { repoRoot: string; worktree: GradeWorktree }) => void;
};

/** Agent execution is supplied by CLI wiring so grading does not depend on exec internals. */
export type GradeAgentRuntime = {
  resolveActor: (opts: { by?: string; project?: string; execDefaultsPath?: string }) => string;
  executePlan: (opts: {
    planPath: string;
    nickname: string;
    project?: string;
    execDefaultsPath?: string;
    /** Original project's execution directory; provider slots stay shared after a worktree chdir. */
    capacityExecutionPath?: string;
    quiet?: boolean;
    /** Aborted on exec stop / SIGINT / SIGTERM; the execution is marked `aborted`. */
    signal?: AbortSignal;
    /**
     * Roots of declared repositories outside the working directory. The grader reads the
     * document and its dependencies there but writes only the grade result (PJR-3VG0).
     */
    readRoots?: readonly string[];
  }) => Promise<{
    command: string;
    actor: string;
    execution?: {
      result: "success" | "rate_limit" | "failure";
      exitCode: number | null;
      stdout: string;
      stderr: string;
      aborted?: true;
    };
  }>;
  /**
   * `run.grade_same_agent` from exec-defaults: what to do when the grader is the agent that wrote
   * the document (PJR-K609). Omitted warns and continues.
   */
  resolveSameAgentPolicy?: (opts: {
    project: string;
    execDefaultsPath?: string;
  }) => GradeSameAgentPolicy;
  /** `run.grade_execution` from exec-defaults; omitted keeps the in-place behavior. */
  resolveExecution?: (opts: { project: string; execDefaultsPath?: string }) => GradeExecution;
  worktree?: GradeWorktreeRuntime;
  /** `exec stop` requests for this grade run; omitted runs ignore them. */
  watchStop?: (opts: { repoRoot: string; project: string; runId: string }) => GradeStopWatch;
};

/** How a grade run stopped early, for the stop record and the integration commit (PJR-GWQJ). */
export type GradeStopSummary = {
  /** `exec stop (...): <message>` or the signal name. */
  reason: string;
  graded: number;
  remaining: string[];
};

/** Watches the `exec stop` requests (grade run id or queue) that apply to one grade run. */
export type GradeStopWatch = {
  /** Reason of an applicable stop request, re-read at each call; undefined when none. */
  pending: () => string | undefined;
  /**
   * Remove the request this run owns and keep the stop under `exec/stops/` when `record` is set
   * (in-place runs; a worktree run records it in the integration commit instead). Returns the
   * record path, if written.
   */
  finish: (summary: GradeStopSummary, record: boolean) => string | undefined;
  unregister: () => void;
};
