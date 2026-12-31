import { gitResult } from "./git.js";
import { validateCommitMessageTemplate } from "./commit-message-template.js";

/** Work branch of the SpecDojo project repository, and of product runs started before PJR-7VTQ. */
export const DEFAULT_BRANCH_TEMPLATE = "exec/{project}-{id}";
/** Work branch of a product repository without `repos[].branch_template` (PJR-7VTQ). */
export const DEFAULT_PRODUCT_BRANCH_TEMPLATE = "feature/{topic}";

/**
 * A `{topic}` for the default product branch that is always a valid, non-empty ref component.
 * Characters Git rejects become `-`. Only the default template uses it: a configured
 * `branch_template` keeps its values as written and stops on an invalid name.
 */
export function defaultBranchTopic(topic: string, fallback: string): string {
  const clean = (value: string): string =>
    value
      .normalize("NFKC")
      .trim()
      .replace(/[^\p{L}\p{N}._-]+/gu, "-")
      .replace(/\.{2,}/g, ".")
      .replace(/-{2,}/g, "-")
      .replace(/(?:\.lock)+$/i, "")
      .replace(/^[-.]+|[-.]+$/g, "");
  return clean(topic) || clean(fallback) || "task";
}

export type BranchVariables = Record<
  "project" | "id" | "topic" | "type" | "scope" | "title",
  string
>;

const branchNameValidity = new Map<string, boolean>();

/**
 * Whether Git accepts the branch name. The answer is kept for the life of the process: every
 * config load validates the declared branches, and a command may load the config per document.
 * `@{...}` names are resolved against the repository, so they are always asked again.
 */
export function isValidBranchName(cwd: string, branch: string): boolean {
  const cached = branchNameValidity.get(branch);
  if (cached !== undefined) return cached;
  const branchResult = gitResult(cwd, ["check-ref-format", "--branch", branch]);
  const refResult = gitResult(cwd, ["check-ref-format", `refs/heads/${branch}`]);
  const valid = branchResult.status === 0 && refResult.status === 0;
  // Git が起動できなかったときの結果は名前の性質ではないため、覚えない。
  if (!branchResult.error && !refResult.error && !branch.includes("@{")) {
    branchNameValidity.set(branch, valid);
  }
  return valid;
}

export function validateBranchTemplate(value: unknown, at: string, cwd: string): string[] {
  if (value === undefined) return [];
  const errors = validateCommitMessageTemplate(value, at);
  if (typeof value !== "string") return errors;
  if (!/\{(?:id|topic)\}/.test(value)) errors.push(`${at} must contain {id} or {topic}`);
  if (/\{(?:branch|target)\}/.test(value))
    errors.push(`${at}: {branch} and {target} are not supported`);
  const sample = value.replace(/\{[^{}]*\}/g, "value");
  if (!isValidBranchName(cwd, sample)) {
    errors.push(`${at} is not a valid Git branch template`);
  }
  return errors;
}

export function expandBranchTemplate(template: string, variables: BranchVariables): string {
  return template.replace(
    /\{([^{}]+)\}/g,
    (_placeholder, key: keyof BranchVariables) => variables[key],
  );
}
