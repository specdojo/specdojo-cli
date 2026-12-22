import type { EvidenceValidation } from "./evidence.js";
import { parentValidationLabels, recordedParentValidationLabel } from "./parent-validation.js";
import { recordedRunValidations } from "./pipeline-state.js";
import { PROJECT_REPO_NAME, productContentFingerprint } from "./repo-integration-git.js";

/**
 * One element of `pipeline.commit_hook_skips` in exec-defaults (PJR-T01P). The runner's
 * integration commit skips the Git hook command `hook` when every parent validation in
 * `covered_by` (`<id>` or `<repo>:<id>`) passed for the integrated changes. The labels also name
 * the repository whose hook is skipped (PJR-C7XK): `<repo>:<id>` covers the commit to that
 * product, `<id>` the commit to the project repository.
 */
export type CommitHookSkip = {
  hook: string;
  covered_by: string[];
};

// LEFTHOOK_EXCLUDE はコンマ区切りのため、hook のコマンド名にコンマや空白を許さない。
const HOOK_NAME_PATTERN = /^[A-Za-z0-9_.-]+$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function labelRepo(label: string): string {
  const separator = label.indexOf(":");
  return separator < 0 ? PROJECT_REPO_NAME : label.slice(0, separator);
}

/**
 * Skips that apply to the hooks of `repo`: those covered only by validations of that repository.
 * An entry mixing repositories applies to none, since it does not say whose hook it covers.
 */
export function commitHookSkipsForRepo(
  skips: readonly CommitHookSkip[],
  repo: string,
): CommitHookSkip[] {
  return skips.filter((skip) => skip.covered_by.every((label) => labelRepo(label) === repo));
}

/** Validates `pipeline.commit_hook_skips` against the configured parent validations. */
export function resolveCommitHookSkips(
  value: unknown,
  parentValidationEntries: readonly unknown[] | undefined,
): CommitHookSkip[] {
  if (value === undefined) return [];
  if (!Array.isArray(value)) {
    throw new Error("pipeline.commit_hook_skips in exec-defaults must be an array");
  }
  const labels = new Set(parentValidationLabels(parentValidationEntries));
  const seen = new Set<string>();
  return value.map((entry: unknown, index) => {
    const where = `pipeline.commit_hook_skips[${index}] in exec-defaults`;
    if (!isRecord(entry)) throw new Error(`${where} must be { hook, covered_by }`);
    const unknownKeys = Object.keys(entry).filter((key) => key !== "hook" && key !== "covered_by");
    if (unknownKeys.length > 0) {
      throw new Error(`${where}: unknown key(s) ${unknownKeys.sort().join(", ")}`);
    }
    if (typeof entry.hook !== "string" || !HOOK_NAME_PATTERN.test(entry.hook)) {
      throw new Error(`${where}.hook must match ${String(HOOK_NAME_PATTERN)}`);
    }
    const coveredBy = entry.covered_by;
    if (
      !Array.isArray(coveredBy) ||
      coveredBy.length === 0 ||
      !coveredBy.every((label) => typeof label === "string")
    ) {
      throw new Error(`${where}.covered_by must be a non-empty array of parent validation ids`);
    }
    const unknownLabels = coveredBy.filter((label: string) => !labels.has(label));
    if (unknownLabels.length > 0) {
      throw new Error(
        `${where}.covered_by is not in pipeline.parent_validations: ${unknownLabels.join(", ")}`,
      );
    }
    // 同じ名前の hook も、覆うリポジトリが違えば別の hook なので並べて書ける（PJR-C7XK）。
    const repos = [...new Set((coveredBy as string[]).map(labelRepo))].sort().join(", ");
    const key = `${entry.hook} (${repos})`;
    if (seen.has(key)) throw new Error(`${where}: duplicate hook ${key}`);
    seen.add(key);
    return { hook: entry.hook, covered_by: [...(coveredBy as string[])] };
  });
}

/**
 * Hook commands the integration commit may skip: those whose every covering parent validation
 * is recorded by the runner as `passed`. A validation skipped by change type (`not_applicable`)
 * does not cover the hook, so the hook still runs when its own glob matches.
 */
export function integrationCommitHookExclusions(
  skips: readonly CommitHookSkip[],
  validations: readonly EvidenceValidation[],
): string[] {
  const passed = new Set(
    validations
      .filter((validation) => validation.source === "runner" && validation.status === "passed")
      .map(recordedParentValidationLabel),
  );
  return skips
    .filter((skip) => skip.covered_by.every((label) => passed.has(label)))
    .map((skip) => skip.hook);
}

/** Environment for the integration commit; merges with an inherited LEFTHOOK_EXCLUDE. */
export function lefthookExcludeEnvironment(
  hooks: readonly string[],
  inherited: string | undefined = process.env.LEFTHOOK_EXCLUDE,
): Record<string, string> | undefined {
  if (hooks.length === 0) return undefined;
  const names = [
    ...new Set([
      ...(inherited ?? "")
        .split(",")
        .map((name) => name.trim())
        .filter(Boolean),
      ...hooks,
    ]),
  ];
  return { LEFTHOOK_EXCLUDE: names.join(",") };
}

type RunCommitHookParams = {
  pipeline: { parent_validations?: readonly unknown[]; commit_hook_skips?: unknown } | undefined;
  /** Project worktree, which holds the run's pipeline state and evidence. */
  worktreePath: string;
  pipelineStatePath: string | undefined;
};

function configuredSkips(params: RunCommitHookParams, repo: string): CommitHookSkip[] {
  return commitHookSkipsForRepo(
    resolveCommitHookSkips(params.pipeline?.commit_hook_skips, params.pipeline?.parent_validations),
    repo,
  );
}

/** Hook commands to skip in a run's project commit, from its recorded parent validations. */
export function integrationCommitSkipHooks(params: RunCommitHookParams): string[] {
  const skips = configuredSkips(params, PROJECT_REPO_NAME);
  if (skips.length === 0) return [];
  return integrationCommitHookExclusions(
    skips,
    recordedRunValidations(params.worktreePath, params.pipelineStatePath),
  );
}

/** `kept`: hooks whose validations passed, but for other content than the one being committed. */
export type ProductCommitHooks = { skipped: string[]; kept: string[] };

/**
 * PJR-C7XK: hook commands to skip in a run's commit to `product`. Only validations of that
 * repository count, and only while the worktree still holds the content they checked (a sync with
 * the integration target on resume, for example, changes it).
 */
export function productCommitHooks(
  params: RunCommitHookParams & { product: { name: string; path: string } },
): ProductCommitHooks {
  const skips = configuredSkips(params, params.product.name);
  if (skips.length === 0) return { skipped: [], kept: [] };
  const validations = recordedRunValidations(params.worktreePath, params.pipelineStatePath);
  const passed = integrationCommitHookExclusions(skips, validations);
  if (passed.length === 0) return { skipped: [], kept: [] };
  const content = productContentFingerprint(params.product.path);
  const skipped = integrationCommitHookExclusions(
    skips,
    validations.filter(
      (validation) => content !== undefined && validation.content_fingerprint === content,
    ),
  );
  return { skipped, kept: passed.filter((hook) => !skipped.includes(hook)) };
}
