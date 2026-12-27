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

export function isValidBranchName(cwd: string, branch: string): boolean {
  return (
    gitResult(cwd, ["check-ref-format", "--branch", branch]).status === 0 &&
    gitResult(cwd, ["check-ref-format", `refs/heads/${branch}`]).status === 0
  );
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
