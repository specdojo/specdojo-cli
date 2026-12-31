import { join, relative, resolve, sep } from "node:path";
import type { OutputLocale } from "../shared/output-locale.js";
import { getProjectExecutionPath, type SpecDojoConfig } from "../shared/specdojo-config.js";
import { executorCompletionFailure, type ExecEvidence } from "./evidence.js";
import { execMessageTexts } from "./messages/index.js";
import {
  PARENT_VALIDATION_PROJECT_REPO,
  failedParentValidationReason,
  isAggregatedParentValidationSatisfied,
} from "./parent-validation.js";
import {
  MAX_TEXT_LENGTH,
  parseReporterOutput,
  reporterOutputSchemaForMode,
  type ReporterOutput,
} from "./reporter-output.js";
import { repairReporterOutput } from "./reporter-repair.js";
import {
  commandManifest,
  compositeComponents,
  defaultPackageDependencies,
  defaultPackageScripts,
  defaultSpecdojoConfig,
  executorAttemptPathsForEvidence,
  isComponentSatisfied,
  isGradeFreshnessCheck,
  isProjectConfig,
  isValidNotApplicableValidation,
  mechanicallyNotApplicableReason,
  normalizeValidationCommand,
  possibleProductTargets,
  runnerOwnedValidationReason,
} from "./reporter-validation-applicability.js";
import { runnerRecordPrefixes } from "./run-records.js";
import type { TaskMode } from "./types.js";

// Validation applicability (which executor checks apply to the run's changes and repositories)
// lives in reporter-validation-applicability.ts; re-export its public entry points.
export {
  isGradeFreshnessCheck,
  mechanicallyNotApplicableReason,
  readPackageScripts,
  runnerOwnedValidationReason,
} from "./reporter-validation-applicability.js";

export {
  REPORTER_OUTPUT_SCHEMA,
  REVIEW_VERDICTS,
  parseReporterOutput,
  reporterOutputSchemaForMode,
} from "./reporter-output.js";
export type {
  EditReporterOutput,
  ReporterOutput,
  ReviewReporterOutput,
  ReviewVerdict,
} from "./reporter-output.js";

const REPORTER_FORMAT_ATTEMPTS = 3;

export type ReporterFacts = {
  outcome: "complete" | "blocked";
  changed_files: Array<{ path: string; status: string }>;
  block_reason: string;
};

/** Scripts and dependency names declared by one repository's package.json. */
export type PackageManifestFacts = {
  scripts: Readonly<Record<string, string>>;
  dependencies: ReadonlySet<string>;
};

export type ReporterFactOptions = {
  /** Review completion is decided by its verdict, not by optional executor checks left unrun. */
  mode?: TaskMode;
  packageScripts?: Readonly<Record<string, string>>;
  packageDependencies?: ReadonlySet<string>;
  /** Configuration used to decide whether a SpecDojo subcommand applies to its target project. */
  specdojoConfig?: SpecDojoConfig | null;
  /**
   * Project the run targets. A SpecDojo subcommand without `--project` is judged against this
   * project instead of the one selected for the working tree, and product repositories are looked up in it.
   */
  projectId?: string;
  /** package.json facts of the project's product repositories, keyed by repository name. */
  productPackageManifests?: Readonly<Record<string, PackageManifestFacts>>;
  /**
   * Repository-relative paths the executor changed, excluding runner-managed records. When set,
   * `catalog validate` applies only if a change reaches the project documents
   * (`docs/ja/projects/`, or the project's `base_path` outside it), matching the validation table
   * of the plan's common conventions.
   */
  changedPaths?: readonly string[];
  /**
   * Repository-relative paths modified during the executor attempt. Used to distinguish an
   * existing `exec/plans/` or `exec/results/` file that the executor itself edited from the
   * current run's runner-written plan and result files.
   */
  executorAttemptPaths?: ReadonlySet<string>;
  /**
   * Root used to read changed YAML files for their `specdojo-schema` directive. Defaults to the
   * current working directory.
   */
  repoRoot?: string;
  /** Language of the runner-derived reasons (`output_locale`); `ja` when omitted. */
  locale?: OutputLocale;
};

export type ReporterEvidence = ExecEvidence & {
  /** Runner-derived facts supplied only to the reporter; they are not persisted in evidence.json. */
  runner_context?: {
    mechanically_not_applicable: Array<{ command: string; reason: string }>;
    runner_managed_attempt_changes: Array<{ path: string; status: string }>;
  };
  /**
   * Project the run targets, resolved by the runner. Not persisted in evidence.json; it lets
   * deriveReporterFacts judge validations against the same project as evidenceForReporter.
   */
  runner_scope?: { project_id: string };
};

export type ReporterEvidenceScope = {
  /** Root of the primary project repository. */
  repoRoot: string;
  /** Root used when evidence change paths were collected. */
  worktreePath: string;
  /** Resolved project execution path in the primary repository. */
  executionPath: string;
  /** Result path in the evidence worktree. */
  resultPath?: string;
  /** Resolved project register and derived-view paths in the primary repository. */
  registerPaths?: readonly string[];
  /** Project the run targets. Derived from `executionPath` and the configuration when omitted. */
  projectId?: string;
  /** Injectable repository facts used by tests and non-default runners. */
  factOptions?: ReporterFactOptions;
};

/**
 * Finds the single configured project whose execution directory is `executionPath`. Returns
 * undefined when no project or more than one project matches, so ambiguity never picks a project.
 */
function projectIdForExecutionPath(
  config: SpecDojoConfig | null,
  repoRoot: string,
  executionPath: string,
): string | undefined {
  if (!config) return undefined;
  const target = resolve(executionPath);
  const matches = Object.keys(config.projects)
    .sort()
    .filter((projectId) => {
      const project: unknown = config.projects[projectId];
      if (!isProjectConfig(project)) return false;
      return resolve(repoRoot, getProjectExecutionPath(project)) === target;
    });
  return matches.length === 1 ? matches[0] : undefined;
}

function repoRelativePath(root: string, path: string): string {
  return relative(root, path).split(sep).join("/").replace(/^\.\//u, "");
}

function pathIsWithin(path: string, root: string): boolean {
  return path === root || path.startsWith(`${root}/`);
}

function isRunnerManagedChangePath(path: string, scope: ReporterEvidenceScope): boolean {
  const normalized = path.replaceAll("\\", "/").replace(/^\.\//u, "");
  // exec/ 配下（evidence・plans・results・events・.locks など）はすべて runner の記録であり、
  // executor の成果物ではない。
  const execRoot = repoRelativePath(scope.repoRoot, join(scope.executionPath, "exec"));
  const managedRoots = [
    execRoot,
    ...runnerRecordPrefixes(repoRelativePath(scope.repoRoot, scope.executionPath)).map((path) =>
      path.replace(/\/$/u, ""),
    ),
    ...(scope.registerPaths ?? []).map((path) => repoRelativePath(scope.repoRoot, path)),
  ];
  const resultPath = scope.resultPath
    ? repoRelativePath(scope.worktreePath, scope.resultPath)
    : undefined;
  return managedRoots.some((root) => pathIsWithin(normalized, root)) || normalized === resultPath;
}

function isRunnerManagedChange(
  change: ExecEvidence["changes"][number],
  scope: ReporterEvidenceScope,
): boolean {
  // A rename can contain two repository-relative paths. Exclude the entry only when every side
  // is runner-managed so a move between a managed location and a deliverable remains visible.
  return change.path.split(" -> ").every((path) => isRunnerManagedChangePath(path, scope));
}

/**
 * Builds the bounded evidence view used by the reporter and result renderer. Runner-owned
 * bookkeeping remains in the persisted evidence, but it is not presented as executor output.
 */
export function evidenceForReporter(
  recorded: ExecEvidence,
  scope: ReporterEvidenceScope,
): ReporterEvidence {
  // Failures already replaced by a revalidation must not reach the result as current ones.
  const evidence = { ...recorded };
  delete evidence.superseded_failures;
  const changes = evidence.changes.filter((change) => !isRunnerManagedChange(change, scope));
  const attemptChanges = evidence.attempt_changes?.filter(
    (change) => !isRunnerManagedChange(change, scope),
  );
  // `attempt_changes` excludes lifecycle changes that existed before the executor started. Its
  // removed entries therefore tell the reporter that the executor really touched runner-owned
  // bookkeeping, without putting those paths back into the authoritative deliverable list.
  const runnerManagedAttemptChanges = (evidence.attempt_changes ?? []).filter((change) =>
    isRunnerManagedChange(change, scope),
  );
  const factOptions = scope.factOptions ?? {};
  const config =
    factOptions.specdojoConfig === undefined ? defaultSpecdojoConfig() : factOptions.specdojoConfig;
  const projectId =
    scope.projectId ??
    factOptions.projectId ??
    projectIdForExecutionPath(config, scope.repoRoot, scope.executionPath);
  const resultPath = scope.resultPath
    ? repoRelativePath(scope.worktreePath, scope.resultPath)
    : undefined;
  const executorAttemptPaths =
    factOptions.executorAttemptPaths ?? executorAttemptPathsForEvidence(evidence, resultPath);
  const scopedFactOptions: ReporterFactOptions = {
    ...factOptions,
    ...(projectId ? { projectId } : {}),
    changedPaths: changes.map((change) => change.path),
    ...(executorAttemptPaths ? { executorAttemptPaths } : {}),
    repoRoot: scope.worktreePath,
  };
  const mechanicallyNotApplicable = evidence.validations.flatMap((validation) => {
    if (validation.source === "runner" || validation.status !== "not_run") return [];
    const reason = mechanicallyNotApplicableReason(validation.command, scopedFactOptions);
    return reason === undefined ? [] : [{ command: validation.command, reason }];
  });
  const filtered =
    changes.length !== evidence.changes.length ||
    attemptChanges?.length !== evidence.attempt_changes?.length;
  const scoped: ReporterEvidence = projectId
    ? { ...evidence, runner_scope: { project_id: projectId } }
    : evidence;
  const selected: ReporterEvidence = filtered
    ? {
        ...scoped,
        changes,
        ...(attemptChanges ? { attempt_changes: attemptChanges } : {}),
        diff_summary: {
          files_changed: changes.length,
          summary: changes
            .map((change) => `${change.status} ${change.path}`)
            .join("\n")
            .slice(0, MAX_TEXT_LENGTH),
        },
      }
    : scoped;
  if (mechanicallyNotApplicable.length === 0 && runnerManagedAttemptChanges.length === 0) {
    return selected;
  }
  return {
    ...selected,
    runner_context: {
      mechanically_not_applicable: mechanicallyNotApplicable,
      runner_managed_attempt_changes: runnerManagedAttemptChanges,
    },
  };
}

/**
 * Derives result facts only from runner-owned evidence. Reporter prose is deliberately absent
 * from this decision so an LLM cannot change paths or turn a failed run into a completed one.
 */
export function deriveReporterFacts(
  evidence: ReporterEvidence,
  options: ReporterFactOptions = {},
): ReporterFacts {
  const changedFiles = evidence.changes.map(({ path, status }) => ({ path, status }));
  if (evidence.stage.status !== "succeeded" || evidence.stage.exit_code !== 0) {
    const blockReason =
      evidence.block_reason ||
      (evidence.stage.status === "rate_limited"
        ? "executor rate limit reached"
        : evidence.stage.exit_code === null
          ? "executor failed without an exit code"
          : evidence.stage.exit_code !== 0
            ? `executor exited with code ${evidence.stage.exit_code}`
            : "executor stage failed");
    return { outcome: "blocked", changed_files: changedFiles, block_reason: blockReason };
  }

  const completionFailure = executorCompletionFailure(evidence);
  if (completionFailure) {
    return { outcome: "blocked", changed_files: changedFiles, block_reason: completionFailure };
  }

  const validationFailure = failedParentValidationReason(evidence.validations);
  if (validationFailure) {
    return {
      outcome: "blocked",
      changed_files: changedFiles,
      block_reason: validationFailure,
    };
  }
  const packageScripts = options.packageScripts ?? defaultPackageScripts();
  const packageDependencies = options.packageDependencies ?? defaultPackageDependencies();
  const specdojoConfig =
    options.specdojoConfig === undefined ? defaultSpecdojoConfig() : options.specdojoConfig;
  const projectId = options.projectId ?? evidence.runner_scope?.project_id;
  const executorAttemptPaths =
    options.executorAttemptPaths ?? executorAttemptPathsForEvidence(evidence);
  const applicabilityOptions: ReporterFactOptions = {
    packageScripts,
    packageDependencies,
    specdojoConfig,
    ...(projectId ? { projectId } : {}),
    ...(options.productPackageManifests
      ? { productPackageManifests: options.productPackageManifests }
      : {}),
    changedPaths: options.changedPaths ?? evidence.changes.map((change) => change.path),
    ...(executorAttemptPaths ? { executorAttemptPaths } : {}),
    ...(options.repoRoot ? { repoRoot: options.repoRoot } : {}),
  };
  const passedCommandsByRepo = new Map<string, Set<string>>();
  const runnerPassedCommandsByRepo = new Map<string, Set<string>>();
  const addPassedCommand = (
    target: Map<string, Set<string>>,
    repo: string,
    command: string,
  ): void => {
    const commands = target.get(repo) ?? new Set<string>();
    commands.add(command);
    target.set(repo, commands);
  };
  // sandbox で実行できない検証を executor が not_run（親 runner へ委譲）または
  // not_applicable と記録し、runner が同じリポジトリで同じコマンドを実行して通した場合は、
  // 親検証の結果を正として満たされたものと扱う。executor の failed は runner の結果で
  // 打ち消さない（PJR-2GZE、PJR-7AW0）。
  for (const validation of evidence.validations) {
    // runner が変更の種類で流さなかった検証（PJR-T01P）も、委譲先として済んだものと扱う。
    if (validation.source === "runner" && validation.status === "not_applicable") {
      addPassedCommand(
        runnerPassedCommandsByRepo,
        validation.repo ?? PARENT_VALIDATION_PROJECT_REPO,
        normalizeValidationCommand(validation.command),
      );
      continue;
    }
    if (validation.status !== "passed") continue;
    if (validation.source === "runner") {
      const repo = validation.repo ?? PARENT_VALIDATION_PROJECT_REPO;
      const command = normalizeValidationCommand(validation.command);
      addPassedCommand(runnerPassedCommandsByRepo, repo, command);
      addPassedCommand(passedCommandsByRepo, repo, command);
      continue;
    }
    const command = normalizeValidationCommand(validation.command);
    // どのリポジトリで通したかを確定できない成功は、ほかの検証を満たす根拠に使わない。
    if (possibleProductTargets(command, applicabilityOptions, specdojoConfig).length > 0) continue;
    const manifest = commandManifest(command, applicabilityOptions, specdojoConfig);
    addPassedCommand(
      passedCommandsByRepo,
      manifest.repoName ?? PARENT_VALIDATION_PROJECT_REPO,
      manifest.command,
    );
  }
  // `npm run check` のような合成コマンドを executor が not_run（親 runner へ委譲）とした場合は、
  // 対象リポジトリの package.json の script を展開し、構成する各コマンドが同じリポジトリの
  // 親検証か executor 自身の検証で通っていれば満たされたものとして扱う（PJR-SDWF）。
  type ValidationTarget = {
    command: string;
    repo: string;
    scripts: Readonly<Record<string, string>>;
  };
  const validationCommandAndRepo = (command: string): ValidationTarget => {
    const manifest = commandManifest(
      normalizeValidationCommand(command),
      applicabilityOptions,
      specdojoConfig,
    );
    return {
      command: manifest.command,
      repo: manifest.repoName ?? PARENT_VALIDATION_PROJECT_REPO,
      scripts: manifest.scripts,
    };
  };
  const isPassedParentValidation = (command: string): boolean => {
    const target = validationCommandAndRepo(command);
    return (runnerPassedCommandsByRepo.get(target.repo) ?? new Set<string>()).has(target.command);
  };
  const isDelegatedTargetSatisfied = (target: ValidationTarget): boolean => {
    if ((runnerPassedCommandsByRepo.get(target.repo) ?? new Set<string>()).has(target.command)) {
      return true;
    }
    const passedCommands = passedCommandsByRepo.get(target.repo) ?? new Set<string>();
    const components = compositeComponents(target.command, target.scripts);
    return (
      components !== undefined &&
      components.every((component) =>
        isComponentSatisfied(component, passedCommands, target.scripts),
      )
    );
  };
  // 対象を示さないコマンドがプロダクトのものでありうるときは、候補のすべてで満たされた場合だけ
  // 満たしたものとする。1 つでも通っていなければ、流していない検証を見逃さないよう block する。
  const isDelegatedValidationSatisfied = (command: string): boolean => {
    if (isDelegatedTargetSatisfied(validationCommandAndRepo(command))) return true;
    const candidates = possibleProductTargets(
      normalizeValidationCommand(command),
      applicabilityOptions,
      specdojoConfig,
    );
    return (
      candidates.length > 0 &&
      candidates.every((candidate) =>
        isDelegatedTargetSatisfied({
          command: candidate.command,
          repo: candidate.repoName ?? PARENT_VALIDATION_PROJECT_REPO,
          scripts: candidate.scripts,
        }),
      )
    );
  };
  // runner が担う検証（index build）の executor 側の not_run / not_applicable は満たしたものとする。
  // runner の再生成が失敗した場合は worktree の準備で run が止まり、runner の記録に失敗が残れば
  // 上の failedParentValidationReason で block するため、ここまで到達しない。
  const executorValidationFailures = evidence.validations.filter((validation) => {
    if (validation.source === "runner") return false;
    if (validation.status === "passed" || validation.status === "requires_human") return false;
    // review executor の任意確認は verdict の判断材料であり、未実施・適用外そのものを
    // pipeline の失敗にしない。実行して失敗した確認だけは mode にかかわらず block する。
    if (
      options.mode === "review" &&
      (validation.status === "not_run" || validation.status === "not_applicable")
    ) {
      return false;
    }
    // review の grade の鮮度の確認は、最新でない評価があると出力ありとして failed に記録されうる。
    // 鮮度は verdict（grade-stale など）で判断するため、それだけで block にしない（PJR-PP4X）。
    if (
      options.mode === "review" &&
      validation.status === "failed" &&
      isGradeFreshnessCheck(validation.command)
    ) {
      return false;
    }
    if (
      (validation.status === "not_run" || validation.status === "not_applicable") &&
      runnerOwnedValidationReason(validation.command) !== undefined
    ) {
      return false;
    }
    if (
      (validation.status === "not_run" || validation.status === "not_applicable") &&
      isPassedParentValidation(validation.command)
    ) {
      return false;
    }
    // 親検証をまとめて書いた 1 行は、挙がった検証がすべて親 runner で通っていれば満たす（PJR-Q2AT）。
    if (
      (validation.status === "not_run" || validation.status === "not_applicable") &&
      isAggregatedParentValidationSatisfied(validation.command, evidence.validations)
    ) {
      return false;
    }
    if (validation.status === "not_applicable") {
      return !isValidNotApplicableValidation(
        validation.command,
        validation.reason,
        applicabilityOptions,
      );
    }
    return !(
      validation.status === "not_run" &&
      (isDelegatedValidationSatisfied(validation.command) ||
        mechanicallyNotApplicableReason(validation.command, applicabilityOptions) !== undefined)
    );
  });
  if (executorValidationFailures.length > 0) {
    return {
      outcome: "blocked",
      changed_files: changedFiles,
      block_reason: `executor validation failed or not run: ${executorValidationFailures
        .map((validation) => validation.command)
        .join(", ")}`,
    };
  }
  return { outcome: "complete", changed_files: changedFiles, block_reason: "" };
}

export function buildReporterPrompt(opts: {
  plan: string;
  evidence: ReporterEvidence;
  mode: TaskMode;
  validationError?: string;
}): string {
  const correction = opts.validationError
    ? `\nThe previous response failed validation: ${opts.validationError}\nReturn a corrected JSON value.\n`
    : "";
  // 言語の設定を途中で変えても読めるよう、executor が使いうる語をすべて挙げる。
  const unverifiedScope = execMessageTexts("review.unverifiedScope")
    .map((text) => `"${text}"`)
    .join(" or ");
  const reviewGuidance =
    opts.mode === "review"
      ? `\n\nFor review mode, the executor did not re-grade the deliverable; it judged task completion
from the stored grade result. Record that judgement in verdict and put unmet items and improvement
instructions in improvements. If evidence.final_message identifies ${unverifiedScope},
record that scope in rationale or improvements and reflect it in the verdict.`
      : `\n\nThe runner preserves evidence.handoff mechanically in the result's handoff section, even when
your handoff is empty, except structured finding notes already represented in findings (matched
by No and stage in the kata-guide format). Other notes, including validation results and reasons
requiring human judgement, are preserved. Do not omit, reinterpret, or contradict those executor
notes. Use your handoff only for additional notes supported by evidence; do not repeat evidence.handoff.

When the plan asks for review findings (No, stage, location, finding, fix, basis, mark), put each
finding from evidence in the optional findings array as one object and omit findings otherwise.
The runner renders findings as one Markdown table after the summary, so do not write a table or
the findings again in summary or handoff. Use "-" for an empty fix or mark.`;
  return `You are the reporter stage of a SpecDojo executor/reporter pipeline.
Use only the supplied plan and bounded executor evidence. Do not edit or inspect files. Do not
invent facts that are absent from evidence. Return exactly one JSON object matching the supplied
JSON Schema, without Markdown fences or commentary. The runner owns frontmatter, outcome,
block_reason, the authoritative changed-file list, and Markdown rendering. It derives those facts
mechanically from evidence; your response supplies prose associated with evidence paths.

The runner renders your free-text JSON fields as Markdown. Wrap every identifier or field name
containing an underscore in inline code (for example, \`depends_on\`) so Markdown parsers do not
misread it as emphasis. Write a URL as an autolink (for example, \`<https://example.com/page>\`),
not as a bare URL. Do not start or end inline code with a space; describe a separator such as a
comma and a space in words instead of putting it in inline code.

The plan below was written as generic instructions for a single agent that both edits the
deliverable and records its own result. In this pipeline, those two responsibilities are split:
the executor already completed the deliverable edit and intentionally left the result file
untouched because the runner writes it from your prose and machine facts. For edit mode, explain
what was changed in each file in changed_files, especially deliverables (docs/), source files (src/),
and test files (tests/). Identify each changed_files summary with the exact path from its evidence.changes
entry. The runner matches descriptions by path: order does not matter, missing descriptions are filled
with Git change metadata by the runner, and paths absent from evidence are discarded. Do not include
statuses. An empty changes list requires an empty changed_files list. Validation entries with source="runner" were executed by the parent
process and remain authoritative machine facts. Do not turn them into outcome or block_reason
fields. When runner_context is present, it contains additional authoritative facts: do not ask for
a command in mechanically_not_applicable to be run, because the runner already determined that it
does not apply and will preserve that handoff itself. Paths in runner_managed_attempt_changes were
materially changed during the executor attempt but are intentionally absent from changed_files;
do not request confirmation solely because the executor mentions one of those changes while the
path is absent from changed_files.${reviewGuidance}${correction}
<specdojo_plan>
${opts.plan.trimEnd()}
</specdojo_plan>

<specdojo_executor_evidence>
${JSON.stringify(opts.evidence, null, 2)}
</specdojo_executor_evidence>

<specdojo_reporter_output_schema mode="${opts.mode}">
${JSON.stringify(reporterOutputSchemaForMode(opts.mode), null, 2)}
</specdojo_reporter_output_schema>
`;
}

export type ReporterInvocation = (prompt: string) => Promise<{
  result: "success" | "failure" | "rate_limit";
  stdout: string;
  stderr: string;
}>;

export type ReporterInvocationOutput = {
  stdout: string;
  stderr: string;
};

async function checkReporterAttempt(
  stdout: string,
  opts: {
    mode: TaskMode;
    validateOutput?: (output: ReporterOutput) => Promise<string | undefined>;
  },
): Promise<{ output: ReporterOutput; error?: undefined } | { output?: undefined; error: string }> {
  const parsed = parseReporterOutput(stdout, opts.mode);
  if (!parsed.output) return { error: parsed.error ?? "unknown schema validation error" };
  const repaired = repairReporterOutput(parsed.output);
  const outputError = await opts.validateOutput?.(repaired);
  return outputError ? { error: outputError } : { output: repaired };
}

export async function runReporterWithFormatRetry(opts: {
  plan: string;
  evidence: ExecEvidence;
  mode: TaskMode;
  invoke: ReporterInvocation;
  maxFormatAttempts?: number;
  /**
   * Checks a schema-valid output before the runner writes it (for example, markdownlint on
   * the rendered result). A returned message is fed back as a format retry within the same
   * attempt limit.
   */
  validateOutput?: (output: ReporterOutput) => Promise<string | undefined>;
  /**
   * Invoked once with the last format error when the format attempts are exhausted
   * (a different reporter agent). Not used for rate limits or exit failures.
   */
  fallbackInvoke?: ReporterInvocation;
}): Promise<
  | {
      result: "success";
      output: ReporterOutput;
      formatAttempts: number;
      usedFormatFallback?: true;
      /** Raw streams of every invocation, kept so the runner can record stderr (PJR-B0TV). */
      invocationOutputs: ReporterInvocationOutput[];
    }
  | {
      result: "failure" | "rate_limit";
      reason: string;
      formatAttempts: number;
      invocationOutputs: ReporterInvocationOutput[];
    }
> {
  const maxAttempts = opts.maxFormatAttempts ?? REPORTER_FORMAT_ATTEMPTS;
  let validationError: string | undefined;
  const invocationOutputs: ReporterInvocationOutput[] = [];
  for (let formatAttempts = 1; formatAttempts <= maxAttempts; formatAttempts++) {
    const attempt = await opts.invoke(
      buildReporterPrompt({
        plan: opts.plan,
        evidence: opts.evidence,
        mode: opts.mode,
        ...(validationError ? { validationError } : {}),
      }),
    );
    invocationOutputs.push({ stdout: attempt.stdout, stderr: attempt.stderr });
    if (attempt.result !== "success") {
      return {
        result: attempt.result,
        reason: attempt.stderr.trim() || `reporter exited with ${attempt.result}`,
        formatAttempts,
        invocationOutputs,
      };
    }
    const checked = await checkReporterAttempt(attempt.stdout, opts);
    if (checked.output) {
      return { result: "success", output: checked.output, formatAttempts, invocationOutputs };
    }
    validationError = checked.error;
  }
  if (opts.fallbackInvoke) {
    const attempt = await opts.fallbackInvoke(
      buildReporterPrompt({
        plan: opts.plan,
        evidence: opts.evidence,
        mode: opts.mode,
        ...(validationError ? { validationError } : {}),
      }),
    );
    invocationOutputs.push({ stdout: attempt.stdout, stderr: attempt.stderr });
    if (attempt.result !== "success") {
      return {
        result: attempt.result,
        reason: attempt.stderr.trim() || `fallback reporter exited with ${attempt.result}`,
        formatAttempts: maxAttempts + 1,
        invocationOutputs,
      };
    }
    const checked = await checkReporterAttempt(attempt.stdout, opts);
    if (checked.output) {
      return {
        result: "success",
        output: checked.output,
        formatAttempts: maxAttempts + 1,
        usedFormatFallback: true,
        invocationOutputs,
      };
    }
    validationError = checked.error;
  }
  return {
    result: "failure",
    reason: `reporter output invalid after ${maxAttempts} format attempts: ${validationError ?? "unknown validation error"}`,
    formatAttempts: maxAttempts,
    invocationOutputs,
  };
}
