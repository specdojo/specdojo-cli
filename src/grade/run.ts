import { createHash } from "node:crypto";
import { cpSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import type { GradeAgentRuntime, GradeExecution, GradeStopSummary } from "../shared/agent-plan.js";
import { gitResult } from "../shared/git.js";
import {
  getOutputLocale,
  getProjectExecutionPath,
  loadConfig,
  loadMemberRoster,
  specdojoRootDir,
} from "../shared/specdojo-config.js";
import { delay, LOCK_POLL_MS, tryAcquireLock, releaseLock } from "../shared/cross-process-lock.js";
import {
  applyGradeSubmission,
  buildGradeSubmissionFromAnalysis,
  gradeAnalysisParseFailure,
} from "./apply.js";
import { type GradeSelectionOptions, type GradeTarget, type GradeTargetFilters } from "./core.js";
import {
  describeEditorMatch,
  findDocumentEditors,
  matchGraderWithEditor,
  type DocumentEditor,
  type GradeEditorMatch,
} from "./editor.js";
import {
  gradePipelineStatePath,
  readGradePipelineState,
  recordGradePipelineStage,
  supersededGradePipelineStatePaths,
} from "./pipeline-state.js";
import { writeGradePlans } from "./plan.js";
import { setGradeRecordRoot } from "./record-root.js";
import { gradeContentHash, gradeFindingCount, readGradeResultForDocument } from "./result.js";
import { discoverGradeTargets, selectGradeDocuments } from "./target-discovery.js";
import { CrossProcessMutex } from "../shared/cross-process-lock.js";
import { registerLifecyclePoolPath } from "../register/lifecycle-lock.js";
import { commitGradePaths } from "./commit.js";
import { GRADE_RUN_STOP_EXIT_CODE, GradeRunInterruption } from "./interruption.js";
import { gradeTranslator } from "./messages/index.js";
import { gradeTargetWarning } from "./target-warning.js";
import {
  gradeAgentReadRoots,
  loadViewpoints,
  repoRelativePath,
  resolveDeliverableDoneCriteria,
  resolveGradeSourceHashes,
  resolveKataBatchTargets,
  type KataDocumentKind,
  resolveProject,
  resolveSafeMarkdownPath,
  resolveSafeRepositoryPath,
  workingRelativePath,
} from "./targets.js";

export type GradeRunOptions = GradeTargetFilters &
  GradeSelectionOptions & {
    target: GradeTarget;
    project?: string;
    paths?: string[];
    kata?: string[];
    kind?: string;
    runId: string;
    by?: string | string[];
    /** Maximum evaluation workers; repeated by entries assign workers in order. */
    parallel?: number;
    /** Grader that takes over a worker when its primary grader hits a rate limit. */
    fallbackBy?: string;
    workDir?: string;
    isolatePipelineState?: boolean;
    ifBusy?: "fail" | "wait";
    commit?: boolean;
    reference?: string;
    /** Kata only: compare each document with the same-kind prj-overview document. */
    referencePerKind?: boolean;
    embedDocuments?: boolean;
    /** Grade independently: neither show nor carry over the findings of the previous grade. */
    withoutPreviousFindings?: boolean;
    maxStageFailures?: number;
    dryRun?: boolean;
    execDefaultsPath?: string;
    /**
     * Where to grade. Omitted follows `run.grade_execution` in exec-defaults, then in-place.
     * Worktree runs always commit on the worktree branch and integrate once at the end.
     */
    execution?: GradeExecution;
  };

type DocumentRun = {
  path: string;
  fingerprint: string;
  status: "pending" | "failed" | "complete";
  actor?: string;
  error?: string;
  resultHash?: string;
  appliedAt?: string;
  commitPaths?: string[];
  /** Reruns after unreadable agent output, with the first line of each parse error. */
  retries?: { reason: string; actor: string; at: string }[];
};

/** Reruns of one document after its agent output could not be read (PJR-3AZS). */
export const GRADE_PARSE_RETRY_LIMIT = 1;
type RunState = {
  version: 1;
  request: string;
  documents: DocumentRun[];
  /** Selected documents at the consecutive failure limit, reported again when the run resumes. */
  exhausted?: string[];
};

/**
 * A run that stopped with documents left ungraded. Callers such as scheduled jobs tell a
 * partial run (2) from a run without any completed document (1) and from a rate limit (75),
 * after which the same run id resumes.
 */
export class GradeRunIncompleteError extends Error {
  constructor(
    message: string,
    readonly exitCode: 1 | 2 | 75 | 76,
  ) {
    super(message);
    this.name = "GradeRunIncompleteError";
  }
}

/** A run that stopped on `exec stop` or a signal after taking in the graded documents. */
export class GradeRunStoppedError extends GradeRunIncompleteError {
  constructor(
    readonly summary: GradeStopSummary,
    runId: string,
  ) {
    super(
      [
        `grade run stopped by ${summary.reason}: graded=${summary.graded} remaining=${summary.remaining.length} run_id=${runId}; rerun with the same --run-id to resume`,
        ...summary.remaining.map((path) => `grade run remaining: ${path}`),
      ].join("\n"),
      GRADE_RUN_STOP_EXIT_CODE,
    );
    this.name = "GradeRunStoppedError";
  }
}

export const GRADE_RUN_PARTIAL_EXIT_CODE = 2;
export const GRADE_RUN_RATE_LIMIT_EXIT_CODE = 75;
export { GRADE_RUN_STOP_EXIT_CODE };

const PER_KIND_REFERENCES: Record<string, string> = {
  rulebooks: "docs/ja/specdojo/rulebooks/prj-overview-rulebook.md",
  recipes: "docs/ja/specdojo/recipes/prj-overview-recipe.md",
  samples: "docs/ja/specdojo/samples/prj-overview-sample.md",
  templates: "docs/ja/specdojo/templates/prj-overview-template.md",
};

function perKindReference(documentPath: string): string | undefined {
  const kindDirectory = documentPath.split("/").find((part) => part in PER_KIND_REFERENCES);
  if (!kindDirectory) throw new Error(`${documentPath}: cannot determine the Kata kind`);
  const reference = PER_KIND_REFERENCES[kindDirectory]!;
  if (existsSync(resolve(specdojoRootDir(), reference))) return reference;
  process.stderr.write(
    `grade run: ${documentPath}: same-kind reference not found; continuing without a reference: ${reference}\n`,
  );
  return undefined;
}

// The execution location does not change what is graded: a run id resumes in either mode.
const REQUEST_EXCLUDED_OPTIONS = new Set([
  "dryRun",
  "parallel",
  "ifBusy",
  "commit",
  "execution",
  "worktree",
  "inPlace",
]);

type ProjectConfig = ReturnType<typeof resolveProject>["project"];

function gradeExecDefaultsPath(opts: GradeRunOptions, project: ProjectConfig): string | undefined {
  return (
    opts.execDefaultsPath ??
    (project.run?.exec_defaults ? resolve(specdojoRootDir(), project.run.exec_defaults) : undefined)
  );
}

/** Absolute run state directory under the current repository root. */
function gradeRunDirectory(opts: GradeRunOptions, project: ProjectConfig): string {
  return resolveSafeRepositoryPath(
    opts.workDir ??
      join(getProjectExecutionPath(project), "grade", "generated", "runs", opts.runId),
    "--work-dir",
  );
}

function resolveGradeExecutionMode(
  opts: GradeRunOptions,
  runtime: GradeAgentRuntime,
): GradeExecution {
  if (opts.execution !== undefined) {
    if (opts.execution !== "in-place" && opts.execution !== "worktree")
      throw new Error("Invalid execution; expected in-place or worktree");
    return opts.execution;
  }
  if (!runtime.resolveExecution) return "in-place";
  const { id, project } = resolveProject(opts.project);
  return runtime.resolveExecution({
    project: id,
    execDefaultsPath: gradeExecDefaultsPath(opts, project),
  });
}

const digest = (value: unknown): string =>
  createHash("sha256").update(JSON.stringify(value)).digest("hex");

function referenceHash(reference: string | undefined, project: string): string | undefined {
  return reference
    ? gradeContentHash(
        readFileSync(resolveSafeMarkdownPath(reference, specdojoRootDir(), project), "utf8"),
      )
    : undefined;
}

function writeState(path: string, state: RunState): void {
  mkdirSync(dirname(path), { recursive: true });
  const temporary = `${path}.tmp`;
  writeFileSync(temporary, `${JSON.stringify(state, null, 2)}\n`, "utf8");
  renameSync(temporary, path);
}

/** Native single-document pipeline. A stable run id freezes selection and completed work. */
export async function runGrade(
  opts: GradeRunOptions,
  runtime: GradeAgentRuntime,
): Promise<{ documents: DocumentRun[] }> {
  if (opts.ifBusy !== undefined && opts.ifBusy !== "fail" && opts.ifBusy !== "wait")
    throw new Error("Invalid --if-busy; expected fail or wait");
  const execution = resolveGradeExecutionMode(opts, runtime);
  // Serialize all runs for a project: different run ids still write the same canonical sidecars.
  if (opts.dryRun) {
    process.stdout.write(`[dry-run] execution=${execution}\n`);
    return runGradeUnlocked(opts, runtime);
  }
  if (!RUN_ID_PATTERN.test(opts.runId)) throw new Error("Invalid --run-id");
  const { id: projectId, project } = resolveProject(opts.project);
  const lockPath = resolveSafeRepositoryPath(
    join(getProjectExecutionPath(project), "grade", "generated", "run.lock"),
    "grade lock",
  );
  mkdirSync(dirname(lockPath), { recursive: true });
  const owner = { actor: [opts.by ?? "grade"].flat().join(","), label: opts.runId };
  let lock = tryAcquireLock(lockPath, owner);
  if (!lock && opts.ifBusy === "wait") {
    process.stdout.write("grade run is busy for this project; waiting for the active run\n");
    while (!lock) {
      await delay(LOCK_POLL_MS);
      lock = tryAcquireLock(lockPath, owner);
    }
  }
  if (!lock)
    throw new Error("grade run is busy for this project; retry after the active run finishes");
  let control: GradeRunInterruption | undefined;
  try {
    control = new GradeRunInterruption(
      runtime.watchStop?.({ repoRoot: specdojoRootDir(), project: projectId, runId: opts.runId }),
    );
    control.install();
    return execution === "worktree"
      ? await runGradeInWorktree(opts, runtime, control)
      : await runGradeUnlocked(opts, runtime, opts, control);
  } catch (error) {
    if (error instanceof GradeRunStoppedError && control) {
      // A worktree run keeps the stop in the integration commit. Review preparation runs in a
      // task worktree whose commit the runner owns, so it leaves no record there either.
      const record = execution === "in-place" && !opts.isolatePipelineState;
      const path = control.finish(error.summary, record);
      if (path) process.stdout.write(`grade run: stop recorded: ${path}\n`);
    }
    throw error;
  } finally {
    control?.dispose();
    releaseLock(lock);
  }
}

const RUN_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/;

async function runGradeUnlocked(
  opts: GradeRunOptions,
  runtime: GradeAgentRuntime,
  requestOptionsSource: GradeRunOptions = opts,
  control?: GradeRunInterruption,
  capacityExecutionPath?: string,
): Promise<{ documents: DocumentRun[] }> {
  if (!RUN_ID_PATTERN.test(opts.runId)) throw new Error("Invalid --run-id");
  const parallel = opts.parallel ?? (Array.isArray(opts.by) ? opts.by.length : 1);
  if (!Number.isSafeInteger(parallel) || parallel < 1) throw new Error("Invalid --parallel");
  if (Array.isArray(opts.by) && opts.by.length > parallel)
    throw new Error("--parallel must be at least the number of --by entries");
  const kind = opts.kind ?? "all";
  if (!["all", "rulebook", "recipe", "sample", "template"].includes(kind))
    throw new Error("Invalid --kind");
  if (opts.target !== "kata" && opts.kind !== undefined)
    throw new Error("--kind is only valid for kata");
  if (opts.target !== "kata" && (opts.kata?.length ?? 0) > 0)
    throw new Error("--kata is only valid for kata");
  if (opts.paths?.length && (opts.kata?.length ?? 0) > 0)
    throw new Error("Use either --path or --kata");
  let documentsByKata: Map<string, string[]> | undefined;
  if (opts.kata && opts.kata.length > 0) {
    const resolved = resolveKataBatchTargets(
      opts.kata,
      specdojoRootDir(),
      opts.kind === undefined ? undefined : (kind as KataDocumentKind),
      opts.project,
    );
    documentsByKata = resolved.documentsByKata;
    for (const note of resolved.notes) process.stderr.write(`grade run: ${note}\n`);
    // grade list と同じ選び方の指定（--changed-only など）で絞り込む。
    const selected = new Set(
      discoverGradeTargets({ ...opts, project: resolveProject(opts.project).id }),
    );
    for (const [name, docs] of documentsByKata) {
      const kept = docs.filter((doc) => selected.has(resolve(specdojoRootDir(), doc)));
      if (kept.length === 0) documentsByKata.delete(name);
      else documentsByKata.set(name, kept);
    }
  }
  const maxFailures = opts.maxStageFailures ?? 3;
  if (!Number.isSafeInteger(maxFailures) || maxFailures < 1)
    throw new Error("Invalid --max-stage-failures");
  if (opts.limit !== undefined && (!Number.isSafeInteger(opts.limit) || opts.limit < 0))
    throw new Error("Invalid --limit");
  if (opts.referencePerKind && opts.target !== "kata")
    throw new Error("--reference-per-kind is only valid for kata");
  if (opts.referencePerKind && opts.reference !== undefined)
    throw new Error("Use either --reference or --reference-per-kind");
  const { id: projectId, project } = resolveProject(opts.project);
  const viewpoints = loadViewpoints(projectId);
  // Kept out of the run options: they are hashed for resume, and a run must resume after the
  // output language changes.
  const locale = getOutputLocale(loadConfig(specdojoRootDir()).config);
  const executionPath = getProjectExecutionPath(project);
  const execDefaultsPath = gradeExecDefaultsPath(opts, project);
  const directory = gradeRunDirectory(opts, project);
  const statePath = join(directory, "run.json");
  // Review preparation runs in the integration worktree. Its failures must never mutate
  // shared retry state that another task may already have included in its checkpoint.
  const pipelineStateDirectory = opts.isolatePipelineState
    ? join(directory, "pipeline")
    : undefined;
  const requestOptions = Object.fromEntries(
    Object.entries(requestOptionsSource).filter(([key]) => !REQUEST_EXCLUDED_OPTIONS.has(key)),
  );
  const request = digest({ ...requestOptions, project: projectId });
  let state: RunState;
  if (existsSync(statePath)) {
    const stored: unknown = JSON.parse(readFileSync(statePath, "utf8"));
    if (
      !stored ||
      typeof stored !== "object" ||
      !("version" in stored) ||
      stored.version !== 1 ||
      !("request" in stored) ||
      stored.request !== request ||
      !("documents" in stored) ||
      !Array.isArray(stored.documents)
    ) {
      throw new Error(
        "Run configuration changed or invalid run state; use a new --run-id / --work-dir",
      );
    }
    state = stored as RunState;
    for (const document of state.documents) {
      if (
        !document ||
        typeof document.path !== "string" ||
        typeof document.fingerprint !== "string" ||
        !["pending", "failed", "complete"].includes(document.status)
      )
        throw new Error("Invalid grade run document state");
    }
  } else {
    let paths: string[];
    let exhausted: string[] = [];
    if (documentsByKata) {
      const flattened = Array.from(documentsByKata.values()).flat();
      paths = Array.from(new Set(flattened));
    } else {
      const selection = selectGradeDocuments({ ...opts, project: projectId });
      exhausted = selection.exhausted;
      paths = selection.selected.filter((path) => !exhausted.includes(path));
    }
    state = {
      version: 1,
      request,
      documents: paths.map((path) => ({
        path: repoRelativePath(path),
        fingerprint: "",
        status: "pending",
      })),
      ...(exhausted.length > 0
        ? { exhausted: exhausted.map((path) => repoRelativePath(path)) }
        : {}),
    };
  }
  for (const path of state.exhausted ?? []) process.stdout.write(`retry exhausted: ${path}\n`);
  const criteria =
    opts.target === "deliverable"
      ? resolveDeliverableDoneCriteria(
          state.documents.map((document) => document.path),
          projectId,
        )
      : undefined;
  const references = new Map<string, string | undefined>(
    state.documents.map((document) => [
      document.path,
      opts.referencePerKind ? perKindReference(document.path) : opts.reference,
    ]),
  );
  // document.path は記録の path であり、worktree からは開けないことがある（PJR-QQRN）。
  const documentFile = (document: DocumentRun): string =>
    resolveSafeMarkdownPath(document.path, specdojoRootDir(), projectId);
  const assertCurrentContext = (document: DocumentRun, reference: string | undefined) => {
    const path = documentFile(document);
    const fingerprint = digest({
      content: gradeContentHash(readFileSync(path, "utf8")),
      reference: referenceHash(reference, projectId),
      viewpoints: loadViewpoints(projectId),
      criteria:
        opts.target === "deliverable"
          ? resolveDeliverableDoneCriteria([document.path], projectId).get(document.path)
          : undefined,
      sources: resolveGradeSourceHashes({ path, target: opts.target, project: projectId }),
    });
    if (fingerprint !== document.fingerprint)
      throw new Error("grading context changed during agent execution; use a new --run-id");
  };
  // Validate all subjects before starting any agent or writing run files.
  for (const document of state.documents) {
    const path = documentFile(document);
    const fingerprint = digest({
      content: gradeContentHash(readFileSync(path, "utf8")),
      reference: referenceHash(references.get(document.path), projectId),
      viewpoints,
      criteria: criteria?.get(document.path),
      sources: resolveGradeSourceHashes({
        path,
        target: opts.target,
        project: projectId,
        viewpoints,
      }),
    });
    if (document.fingerprint && document.fingerprint !== fingerprint)
      throw new Error(`${document.path}: grading context changed; use a new --run-id`);
    document.fingerprint = fingerprint;
    if (document.status === "complete" || document.appliedAt) {
      const result = readGradeResultForDocument({
        documentPath: documentFile(document),
        project: projectId,
      });
      // The canonical result is written after the criteria detail. Recover the narrow
      // interruption between apply and persisting completion without reapplying the stage.
      if (
        document.status !== "complete" &&
        result &&
        result.graded_at === document.appliedAt &&
        result.graded_by === document.actor &&
        result.content_hash === gradeContentHash(readFileSync(path, "utf8")) &&
        result.target === opts.target &&
        result.path === document.path
      ) {
        document.status = "complete";
        document.resultHash = digest(result);
      }
      if (document.status !== "complete") continue;
      if (!result || digest(result) !== document.resultHash)
        throw new Error(
          `${document.path}: completed grade was replaced or removed; use a new --run-id`,
        );
    }
  }
  if (state.documents.length === 0) {
    if (opts.any) {
      process.stdout.write(`grade run: no documents to grade run_id=${opts.runId}\n`);
      // Keep the empty selection too, so that the same run id does not select again.
      if (!opts.dryRun) writeState(statePath, state);
    }
    return { documents: [] };
  }
  const hasPending = state.documents.some((document) => document.status !== "complete");
  const requestedActors = Array.isArray(opts.by) ? opts.by : [opts.by];
  if (requestedActors.length === 0 || requestedActors.some((by) => by !== undefined && !by.trim()))
    throw new Error("Invalid --by; expected a nickname");
  const actors = hasPending
    ? requestedActors.map((by) => runtime.resolveActor({ ...opts, by, execDefaultsPath }))
    : [];
  const actor = actors[0];
  let fallbackActor: string | undefined;
  if (opts.fallbackBy !== undefined) {
    if (!opts.fallbackBy.trim()) throw new Error("Invalid --fallback-by; expected a nickname");
    if (hasPending) {
      fallbackActor = runtime.resolveActor({ ...opts, by: opts.fallbackBy, execDefaultsPath });
      if (actors.includes(fallbackActor))
        throw new Error(`--fallback-by must differ from the primary graders: ${fallbackActor}`);
    }
  }
  const pendingDocuments = state.documents.filter((document) => document.status !== "complete");
  if (opts.paths?.length) {
    const t = gradeTranslator(locale);
    for (const document of pendingDocuments) {
      const warning = gradeTargetWarning({
        file: documentFile(document),
        path: document.path,
        target: opts.target,
        project: projectId,
        t,
      });
      if (warning) process.stderr.write(`warning: grade run: ${warning}\n`);
    }
  }
  // PJR-K609: compare the graders with the agent that wrote each document before any agent starts.
  const editors = hasPending
    ? findDocumentEditors({
        documentPaths: pendingDocuments.map(documentFile),
        executionPath,
        projectId,
        rootDir: specdojoRootDir(),
      })
    : new Map<string, DocumentEditor>();
  // Without a recorded writer nothing is compared, so the roster is not read.
  const roster = editors.size > 0 ? loadMemberRoster(specdojoRootDir(), project) : null;
  const editorMatch = (document: DocumentRun, grader: string): GradeEditorMatch | undefined =>
    matchGraderWithEditor({ grader, editor: editors.get(documentFile(document)), roster });
  const sameAgentDocuments = pendingDocuments.flatMap((document) => {
    const graders = [...new Set([...actors, ...(fallbackActor ? [fallbackActor] : [])])];
    const match = graders.map((grader) => editorMatch(document, grader)).find(Boolean);
    return match ? [`${document.path}: ${describeEditorMatch(match)}`] : [];
  });
  const sameAgentPolicy =
    sameAgentDocuments.length > 0
      ? (runtime.resolveSameAgentPolicy?.({ project: projectId, execDefaultsPath }) ?? "warn")
      : "warn";
  const sameAgentStop =
    sameAgentPolicy === "stop"
      ? // One self-contained line per document: review preparation reports the last line.
        sameAgentDocuments
          .map(
            (line) =>
              `grade run: not started: ${line}, a grader of this run (run.grade_same_agent: stop); rerun with a different --by / --fallback-by`,
          )
          .join("\n")
      : undefined;
  if (opts.dryRun) {
    for (const line of sameAgentDocuments)
      process.stdout.write(`[dry-run] same-agent=${sameAgentPolicy} ${line}\n`);
    process.stdout.write(`[dry-run] parallel=${parallel} graders=${actors.join(",")}\n`);
    for (const [index, document] of state.documents.entries())
      process.stdout.write(
        `[dry-run] ${document.path} actor=${actors[index % actors.length] ?? document.actor}${fallbackActor ? ` fallback=${fallbackActor}` : ""} status=${document.status}\n`,
      );
    return { documents: state.documents };
  }
  // Before the run state is written: a stopped run leaves nothing to resume.
  if (sameAgentStop) throw new Error(sameAgentStop);
  // Warn once per document and grader; a fallback grader may match after the first one did not.
  const sameAgentWarned = new Set<string>();
  const warnSameAgent = (document: DocumentRun, grader: string): void => {
    const match = editorMatch(document, grader);
    if (!match || sameAgentWarned.has(`${document.path}\0${match.editor}`)) return;
    sameAgentWarned.add(`${document.path}\0${match.editor}`);
    process.stderr.write(
      `warning: grade run: ${document.path}: the grader is the agent that wrote the document (${describeEditorMatch(match)}); the grade is not independent and its result records editor_match\n`,
    );
  };
  writeState(statePath, state);
  const lifecycle = new CrossProcessMutex(
    resolveSafeRepositoryPath(registerLifecyclePoolPath(executionPath), "grade lifecycle lock"),
    {
      actor: "grade",
      label: opts.runId,
    },
    {
      onWait: () => process.stdout.write("grade commit: waiting for the register lifecycle lock\n"),
    },
  );
  const failures: string[] = [];
  // Set once the run stops starting documents; resumed complete ones are still taken in.
  let stopped: string | undefined;
  const critical = <T>(section: () => Promise<T>): Promise<T> =>
    control ? control.critical(section) : section();
  let rateLimited = false;
  let rateLimitedActor: string | undefined;
  // Every result write and commit shares this queue, including runs without --commit.
  let writes: Promise<unknown> = Promise.resolve();
  const serial = <T>(section: () => Promise<T>): Promise<T> => {
    const pending = writes.then(section);
    writes = pending.catch(() => undefined);
    return pending;
  };
  // Documents of declared repositories and their dependencies live outside the working tree.
  const readRoots = gradeAgentReadRoots(projectId);
  const gradeDocument = async (
    index: number,
    document: DocumentRun,
    lane: { actor: string },
  ): Promise<void> => {
    const reference = references.get(document.path);
    const pipelinePath = workingRelativePath(
      gradePipelineStatePath(document.path, projectId, specdojoRootDir(), pipelineStateDirectory),
    );
    // Completion also removes the states left at a previous path, so their deletion is committed.
    const pipelinePaths = (): string[] => [
      pipelinePath,
      ...supersededGradePipelineStatePaths({
        directory: pipelineStateDirectory,
        project: projectId,
        path: document.path,
      }).map(workingRelativePath),
    ];
    const completePipeline = () =>
      recordGradePipelineStage({
        directory: pipelineStateDirectory,
        target: opts.target,
        project: projectId,
        path: document.path,
        runId: opts.runId,
        stage: 1,
        stageTotal: 1,
        maxFailures,
        status: "complete",
      });
    if (document.status === "complete") {
      if (opts.commit) {
        await serial(() =>
          critical(() =>
            lifecycle.runExclusive(async () => {
              assertCurrentContext(document, reference);
              const result = readGradeResultForDocument({
                documentPath: documentFile(document),
                project: projectId,
              });
              if (!result || digest(result) !== document.resultHash)
                throw new Error(
                  `${document.path}: completed grade was replaced or removed; use a new --run-id`,
                );
              // Include older run records whose pending paths only listed the sidecars.
              document.commitPaths = [
                ...new Set([...(document.commitPaths ?? []), ...pipelinePaths()]),
              ];
              writeState(statePath, state);
              completePipeline();
              await commitGradePaths(specdojoRootDir(), document.commitPaths, opts.runId);
              delete document.commitPaths;
              writeState(statePath, state);
            }),
          ),
        );
      } else await serial(async () => completePipeline());
      process.stdout.write(`resumed complete: ${document.path}\n`);
      return;
    }
    stopped ??= control?.stopReason();
    if (stopped || (rateLimited && !documentsByKata)) return;
    const stageDirectory = join(directory, String(index + 1), "stage-1");
    try {
      const plan = await serial(async () => {
        stopped ??= control?.stopReason();
        if (stopped || (rateLimited && !documentsByKata)) return undefined;
        const prior = readGradePipelineState({
          directory: pipelineStateDirectory,
          target: opts.target,
          project: projectId,
          path: document.path,
        });
        if (prior && prior.stage_total === 1 && prior.consecutive_failures >= prior.max_failures) {
          failures.push(`${document.path}: stage failure limit reached`);
          return undefined;
        }
        // The native runner has one stage. Old experimental three-stage retries cannot be reused.
        if (prior && prior.stage_total !== 1) {
          document.commitPaths = [
            ...new Set([...(document.commitPaths ?? []), ...pipelinePaths()]),
          ];
          completePipeline();
        }
        const [plan] = writeGradePlans({
          target: opts.target,
          paths: [document.path],
          referenceExampleCandidates: [],
          referenceExampleOverride: reference,
          viewpoints,
          projectId,
          outputDirectory: stageDirectory,
          embedDocuments: opts.embedDocuments,
          doneCriteriaByPath: criteria,
          withoutPreviousFindings: opts.withoutPreviousFindings,
          locale,
        });
        document.actor = lane.actor;
        document.status = "pending";
        delete document.error;
        delete document.retries;
        writeState(statePath, state);
        return plan;
      });
      if (!plan) return;
      stopped ??= control?.stopReason();
      if (stopped) return;
      const execute = () =>
        runtime.executePlan({
          planPath: resolve(specdojoRootDir(), plan.path),
          nickname: lane.actor,
          project: projectId,
          execDefaultsPath,
          capacityExecutionPath: capacityExecutionPath ?? resolve(specdojoRootDir(), executionPath),
          quiet: true,
          ...(control ? { signal: control.signal } : {}),
          ...(readRoots.length > 0 ? { readRoots } : {}),
        });
      const outputPath = join(stageDirectory, "executor-output.txt");
      let retried = 0;
      let actualActor: string;
      let converted: ReturnType<typeof buildGradeSubmissionFromAnalysis>;
      for (;;) {
        warnSameAgent(document, lane.actor);
        let { execution, actor } = await execute();
        if (
          !execution?.aborted &&
          !control?.stopReason() &&
          execution?.result === "rate_limit" &&
          fallbackActor !== undefined &&
          lane.actor !== fallbackActor
        ) {
          // Only this worker switches; the other workers keep their assigned graders.
          process.stdout.write(
            `grade run: rate limit on ${actor}; switching to fallback ${fallbackActor}\n`,
          );
          lane.actor = fallbackActor;
          document.actor = lane.actor;
          writeState(statePath, state);
          warnSameAgent(document, lane.actor);
          ({ execution, actor } = await execute());
        }
        actualActor = actor;
        document.actor = actualActor;
        if (!execution) throw new Error("Agent returned no execution result");
        if (execution.aborted) {
          // Interrupted mid-evaluation: keep no result, and grade it from the start on resume.
          document.status = "pending";
          writeState(statePath, state);
          stopped = control?.stopReason() ?? "agent aborted";
          process.stdout.write(`grade run: stopped while grading ${document.path}\n`);
          return;
        }
        if (execution.result === "rate_limit") {
          // A rate limit is not a document failure: keep the stage retryable in this run id.
          document.status = "pending";
          writeState(statePath, state);
          rateLimited = true;
          rateLimitedActor = actualActor;
          return;
        }
        writeFileSync(outputPath, execution.stdout, "utf8");
        // Agent failures (time-out, launch failure) are not retried here: rerunning repeats them.
        if (execution.result !== "success")
          throw new Error(
            `agent ${actualActor}: ${execution.result} exit=${execution.exitCode ?? "null"}`,
          );
        // Conversion only reads the output; the publish below rechecks the subject under the lock.
        converted = buildGradeSubmissionFromAnalysis({
          executorOutput: execution.stdout,
          viewpoints,
          target: opts.target,
          expectedPath: document.path,
          doneCriteria: criteria?.get(document.path),
        });
        // Only an unreadable output (a format slip) is rerun; rubric mistakes would repeat.
        const reason = gradeAnalysisParseFailure(converted.issues);
        if (!reason || retried >= GRADE_PARSE_RETRY_LIMIT) break;
        retried += 1;
        renameSync(outputPath, join(stageDirectory, `executor-output.attempt-${retried}.txt`));
        document.retries = [
          ...(document.retries ?? []),
          { reason, actor: actualActor, at: new Date().toISOString() },
        ];
        writeState(statePath, state);
        process.stdout.write(
          `grade run: retry ${document.path} (${retried}/${GRADE_PARSE_RETRY_LIMIT}) after unreadable output from ${actualActor}: ${reason}\n`,
        );
        stopped ??= control?.stopReason();
        if (stopped) {
          document.status = "pending";
          writeState(statePath, state);
          return;
        }
      }
      const apply = async () => {
        // Check again after acquiring the lifecycle lock: integration may have changed the subject
        // while grade waited. Never publish an evaluation for the previous subject revision.
        assertCurrentContext(document, reference);
        if (!converted.submission)
          throw new Error(
            [
              ...(retried > 0 ? [`unreadable output after ${retried} retry:`] : []),
              ...converted.issues.map((issue) => `${issue.path}: ${issue.message}`),
            ].join("\n"),
          );
        document.appliedAt = new Date().toISOString();
        const match = editorMatch(document, actualActor);
        const application = {
          ...(match ? { editorMatchByPath: new Map([[document.path, match]]) } : {}),
          submission: converted.submission,
          viewpoints,
          target: opts.target,
          gradedBy: actualActor,
          reference,
          doneCriteriaByPath: criteria,
          criteriaDirectory: join(executionPath, "grade", "criteria"),
          resultsDirectory: join(executionPath, "grade", "results"),
          project: projectId,
          runId: opts.runId,
          now: new Date(document.appliedAt),
          withoutPreviousFindings: opts.withoutPreviousFindings,
          locale,
        };
        // Persist sidecars and this document's state deletion before applying them, so an
        // interruption cannot strand an output or deletion outside the resumed commit.
        const changed = await applyGradeSubmission({
          ...application,
          dryRun: true,
          // The apply below reports the same notes.
          onNote: () => undefined,
        });
        document.commitPaths = [
          ...new Set([...(document.commitPaths ?? []), ...changed, ...pipelinePaths()]),
        ];
        writeState(statePath, state);
        await applyGradeSubmission(application);
        completePipeline();
        if (opts.commit) {
          await commitGradePaths(specdojoRootDir(), document.commitPaths, opts.runId);
          delete document.commitPaths;
        }
        const result = readGradeResultForDocument({
          documentPath: documentFile(document),
          project: projectId,
        });
        if (!result) throw new Error("grade result missing after apply");
        document.status = "complete";
        document.resultHash = digest(result);
        writeState(statePath, state);
        // grade apply has already warned with the command that settles the recheck.
        const recheck = result.recheck?.map((entry) => entry.viewpoint).join(",");
        const pendingCount = result.pending_decisions?.length ?? 0;
        process.stdout.write(
          `graded: ${document.path} actor=${actualActor} verdict=${result.verdict} score=${result.score} findings=${gradeFindingCount(result)}${recheck ? ` recheck=${recheck}` : ""}${pendingCount > 0 ? ` pending=${pendingCount}` : ""}\n`,
        );
      };
      await serial(() => critical(() => (opts.commit ? lifecycle.runExclusive(apply) : apply())));
    } catch (error) {
      if (error instanceof GradeRunIncompleteError) throw error;
      await serial(async () => {
        document.status = "failed";
        document.error = error instanceof Error ? error.message : String(error);
        writeState(statePath, state);
        recordGradePipelineStage({
          directory: pipelineStateDirectory,
          target: opts.target,
          project: projectId,
          path: document.path,
          runId: opts.runId,
          stage: 1,
          stageTotal: 1,
          maxFailures,
          status: "failed",
        });
        failures.push(`${document.path}: ${document.error}`);
      });
    }
  };
  let nextDocument = 0;
  let fatal: unknown;
  const worker = async (lane: { actor: string }) => {
    try {
      while (nextDocument < state.documents.length && !fatal) {
        const index = nextDocument++;
        await gradeDocument(index, state.documents[index]!, lane);
      }
    } catch (error) {
      fatal = error;
      throw error;
    }
  };
  const workers = await Promise.allSettled(
    Array.from({ length: Math.min(parallel, state.documents.length) }, (_, index) =>
      worker({ actor: actors[index % actors.length] ?? "grade" }),
    ),
  );
  const rejected = workers.find((result) => result.status === "rejected");
  if (rejected?.status === "rejected") throw rejected.reason;
  stopped ??= control?.stopReason();
  if (documentsByKata && documentsByKata.size > 0) {
    const t = gradeTranslator(locale);
    process.stdout.write("kata results:\n");
    for (const [name, docs] of documentsByKata) {
      const statuses = docs.map((docPath) => {
        const repoPath = repoRelativePath(docPath);
        const doc = state.documents.find((item) => item.path === repoPath);
        return doc?.status ?? "pending";
      });
      let outcome = t("run.kataPending");
      if (statuses.every((s) => s === "complete")) outcome = t("run.kataComplete");
      else if (statuses.some((s) => s === "failed")) outcome = t("run.kataFailed");
      process.stdout.write(`  ${name}: ${outcome}\n`);
    }
  }
  if (stopped) {
    throw new GradeRunStoppedError(
      {
        reason: stopped,
        graded: state.documents.filter((document) => document.status === "complete").length,
        remaining: state.documents
          .filter((document) => document.status !== "complete")
          .map((document) => document.path),
      },
      opts.runId,
    );
  }
  if (rateLimited) {
    const unstarted = state.documents
      .filter((item) => item.status !== "complete")
      .map((item) => item.path);
    throw new GradeRunIncompleteError(
      [
        `grade run stopped by rate limit: agent=${rateLimitedActor ?? actor} run_id=${opts.runId}; rerun with the same --run-id to resume`,
        ...unstarted.map((path) => `grade run remaining: ${path}`),
      ].join("\n"),
      GRADE_RUN_RATE_LIMIT_EXIT_CODE,
    );
  }
  if (failures.length) {
    const completed = state.documents.filter((document) => document.status === "complete").length;
    throw new GradeRunIncompleteError(
      `grade run incomplete: completed=${completed} failed=${failures.length} run_id=${opts.runId}\n${failures.join("\n")}`,
      completed > 0 ? GRADE_RUN_PARTIAL_EXIT_CODE : 1,
    );
  }
  return { documents: state.documents };
}

const INTEGRATION_MESSAGE_LISTED = 20;
// commitlint の body-max-line-length（100）に収める。
const INTEGRATION_MESSAGE_LINE_MAX = 100;

/**
 * Message of the single integration commit: run id, document count, and a bounded list. A run
 * that stopped early also states why and how many documents are left (PJR-GWQJ).
 */
export function gradeIntegrationMessage(
  runId: string,
  paths: string[],
  stop?: GradeStopSummary,
): string {
  const noun = paths.length === 1 ? "document" : "documents";
  const subject = `chore(grade): record ${runId} (${paths.length} ${noun})`;
  if (paths.length === 0 && !stop) return subject;
  const line = (text: string) => {
    const chars = [...text];
    return chars.length <= INTEGRATION_MESSAGE_LINE_MAX
      ? text
      : `${chars.slice(0, INTEGRATION_MESSAGE_LINE_MAX - 1).join("")}…`;
  };
  const listed = paths.slice(0, INTEGRATION_MESSAGE_LISTED).map((path) => line(`- ${path}`));
  const rest = paths.length - listed.length;
  const stopLines = stop
    ? [
        line(`Stopped by ${stop.reason}`),
        line(`Graded ${stop.graded}, remaining ${stop.remaining.length}; rerun --run-id ${runId}`),
        "",
      ]
    : [];
  const body = [...stopLines, ...listed, ...(rest > 0 ? [`- … and ${rest} more`] : [])];
  while (body.at(-1) === "") body.pop();
  return [subject, "", ...body].join("\n");
}

function readRunDocuments(statePath: string): DocumentRun[] {
  if (!existsSync(statePath)) return [];
  const stored: unknown = JSON.parse(readFileSync(statePath, "utf8"));
  if (!stored || typeof stored !== "object" || !("documents" in stored)) return [];
  return Array.isArray(stored.documents) ? (stored.documents as DocumentRun[]) : [];
}

function isIgnoredInRepository(repoRoot: string, path: string): boolean {
  return gitResult(repoRoot, ["check-ignore", "-q", "--", relative(repoRoot, path)]).status === 0;
}

/**
 * Grade in a dedicated worktree (PJR-SG6X). Documents are committed one by one on the worktree
 * branch so an interrupted run keeps the finished ones, and the branch is integrated into the
 * current branch once at the end, also when the run stopped early. The current working tree only
 * receives the ignored run state, so it stays clean while the run is in progress.
 */
async function runGradeInWorktree(
  opts: GradeRunOptions,
  runtime: GradeAgentRuntime,
  control: GradeRunInterruption,
): Promise<{ documents: DocumentRun[] }> {
  const worktreeRuntime = runtime.worktree;
  if (!worktreeRuntime) throw new Error("grade run --worktree is not available in this runtime");
  const repoRoot = specdojoRootDir();
  const { id: projectId, project } = resolveProject(opts.project);
  const runDirectory = relative(repoRoot, gradeRunDirectory(opts, project));
  const rootRunDirectory = resolve(repoRoot, runDirectory);
  const canKeepRootState = isIgnoredInRepository(repoRoot, join(rootRunDirectory, "run.json"));
  const worktree = await worktreeRuntime.prepare({
    repoRoot,
    project: projectId,
    runId: opts.runId,
  });
  const setup = worktree.created ? "setup" : "reuse";
  process.stdout.write(`grade run: ${setup} worktree ${worktree.path} (${worktree.branch})\n`);
  const worktreeRunDirectory = resolve(worktree.path, runDirectory);
  // A run integrated earlier left its state only in the current working tree; resume from it.
  if (
    existsSync(join(rootRunDirectory, "run.json")) &&
    !existsSync(join(worktreeRunDirectory, "run.json"))
  ) {
    mkdirSync(worktreeRunDirectory, { recursive: true });
    cpSync(join(rootRunDirectory, "run.json"), join(worktreeRunDirectory, "run.json"));
  }
  // Paths given on the command line keep their meaning after moving into the worktree.
  const worktreeOptions: GradeRunOptions = {
    ...opts,
    commit: true,
    execDefaultsPath: gradeExecDefaultsPath(opts, project),
  };
  let outcome: { documents: DocumentRun[] } | undefined;
  let failure: unknown;
  // grade resolves every path from the working directory; the CLI runs one command per process.
  process.chdir(worktree.path);
  // 記録の path・schema の行・ファイル名のハッシュは、書き戻す先の根から数える（PJR-SNAT）。
  setGradeRecordRoot({ worktree: worktree.path, origin: repoRoot });
  try {
    try {
      outcome = await runGradeUnlocked(
        worktreeOptions,
        runtime,
        opts,
        control,
        resolve(repoRoot, getProjectExecutionPath(project)),
      );
    } catch (error) {
      failure = error;
    }
    // Keep the consecutive-failure count of failed documents with the integrated results.
    const failedPipelinePaths = readRunDocuments(join(worktreeRunDirectory, "run.json"))
      .filter((document) => document.status === "failed")
      .map((document) =>
        workingRelativePath(
          gradePipelineStatePath(
            document.path,
            projectId,
            worktree.path,
            opts.isolatePipelineState ? join(runDirectory, "pipeline") : undefined,
          ),
        ),
      );
    if (failedPipelinePaths.length > 0)
      await control.critical(() =>
        commitGradePaths(worktree.path, failedPipelinePaths, opts.runId),
      );
  } finally {
    setGradeRecordRoot(undefined);
    process.chdir(repoRoot);
  }
  if (canKeepRootState && existsSync(worktreeRunDirectory))
    cpSync(worktreeRunDirectory, rootRunDirectory, { recursive: true, force: true });
  const graded = readRunDocuments(join(worktreeRunDirectory, "run.json"))
    .filter((document) => document.status === "complete")
    .map((document) => document.path);
  const lifecycle = new CrossProcessMutex(
    resolveSafeRepositoryPath(
      registerLifecyclePoolPath(getProjectExecutionPath(project)),
      "grade lifecycle lock",
    ),
    { actor: "grade", label: opts.runId },
    {
      onWait: () =>
        process.stdout.write("grade integrate: waiting for the register lifecycle lock\n"),
    },
  );
  const stop = failure instanceof GradeRunStoppedError ? failure.summary : undefined;
  try {
    await control.critical(() =>
      lifecycle.runExclusive(() =>
        worktreeRuntime.integrate({
          repoRoot,
          project: projectId,
          worktree,
          message: gradeIntegrationMessage(opts.runId, graded, stop),
        }),
      ),
    );
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    const prior = failure instanceof Error ? `${failure.message}\n` : "";
    throw new GradeRunIncompleteError(
      [
        `${prior}grade run: could not integrate ${worktree.branch}: ${reason}`,
        `grade run: kept worktree ${worktree.path}; resolve the cause and rerun with --run-id ${opts.runId} to integrate`,
        `grade run: to discard it instead: git worktree remove --force ${worktree.path} && git branch -D ${worktree.branch}`,
      ].join("\n"),
      1,
    );
  }
  const noun = graded.length === 1 ? "document" : "documents";
  process.stdout.write(`grade integrate: ${worktree.branch} (${graded.length} ${noun})\n`);
  // Without the run state in the current working tree, the worktree is the only resume point.
  if (canKeepRootState || !failure) {
    try {
      worktreeRuntime.remove({ repoRoot, worktree });
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      process.stderr.write(`grade run: kept worktree ${worktree.path}: ${reason}\n`);
    }
  }
  if (failure) throw failure;
  return outcome ?? { documents: [] };
}
