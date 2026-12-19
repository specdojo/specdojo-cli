import type { ConfigOperation } from "./notices.js";

export class ConfigEditError extends Error {}
export function applyConfigEdits(
  config: Record<string, unknown>,
  projectId: string,
  operations: readonly ConfigOperation[],
): Record<string, unknown>;
export function describeConfigOperation(operation: ConfigOperation): string;
export function serializeConfig(config: Record<string, unknown>): string;
