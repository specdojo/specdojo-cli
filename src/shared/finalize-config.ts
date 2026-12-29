// `projects.<id>.finalize.require_approval`: whether a human finalize task may be completed only
// when its result records an approval. Off by default, so that the existing flow of projects that
// complete such a task without a finalize result does not change.

/** `projects.<id>.finalize`. */
export type SpecDojoFinalizeConfig = {
  /**
   * Stop `exec complete` of a human finalize task unless the judgement in its result is read as
   * an approval. Defaults to false: only a send back stops the completion.
   */
  require_approval?: boolean;
};

const FINALIZE_KEYS = new Set(["require_approval"]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Problems of `projects.<projectId>.finalize`, one message each (empty when valid). */
export function validateFinalizeConfig(projectId: string, finalize: unknown): string[] {
  if (finalize === undefined) return [];
  const at = `projects.${projectId}.finalize`;
  if (!isRecord(finalize)) return [`${at} must be an object with require_approval`];
  const errors = Object.keys(finalize)
    .filter((key) => !FINALIZE_KEYS.has(key))
    .sort()
    .map((key) => `${at}: unknown key "${key}"`);
  if (finalize.require_approval !== undefined && typeof finalize.require_approval !== "boolean") {
    errors.push(`${at}.require_approval must be true or false`);
  }
  return errors;
}

/** Whether the project stops the completion of a human finalize task that is not approved. */
export function finalizeRequiresApproval(
  project: { finalize?: SpecDojoFinalizeConfig } | null | undefined,
): boolean {
  return project?.finalize?.require_approval === true;
}
