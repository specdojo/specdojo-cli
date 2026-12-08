import { randomUUID } from "node:crypto";
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { compactUtc, recordIdentity } from "../shared/run-records.js";
import { safeSlug } from "./shared.js";

/**
 * Comparison records (PJR-4N8Z) live at `exec/trials/<item ID>/<UTC>-<rand>/`, and each
 * executor/reporter pair keeps its files directly below that directory. Before PJR-4N8Z a
 * record lived at `exec/trials/<comparison ID>/` with pairs below an extra `trials/`; those
 * records stay readable until they are moved with `migrate-trial-records`.
 */
const COMPARISON_ID = /^\d{8}T\d{6}Z-[0-9a-f]{8}$/;

export function isComparisonId(value: string): boolean {
  return COMPARISON_ID.test(value);
}

export function newComparisonId(createdAt: string, random = randomUUID().slice(0, 8)): string {
  const id = `${compactUtc(createdAt)}-${random}`;
  if (!isComparisonId(id)) throw new Error(`Invalid comparison id: ${id}`);
  return id;
}

export function trialsRoot(executionPath: string): string {
  return join(executionPath, "exec", "trials");
}

export function trialItemId(taskId: string): string {
  const itemId = safeSlug(recordIdentity(taskId).itemId);
  if (!itemId || itemId === "." || itemId === "..") throw new Error(`Invalid task id: ${taskId}`);
  return itemId;
}

export function comparisonDir(executionPath: string, taskId: string, comparisonId: string): string {
  if (!isComparisonId(comparisonId)) {
    throw new Error(`Comparison id must be <UTC>-<8 hex digits>: ${comparisonId}`);
  }
  return join(trialsRoot(executionPath), trialItemId(taskId), comparisonId);
}

export function comparisonPath(
  executionPath: string,
  taskId: string,
  comparisonId: string,
): string {
  return join(comparisonDir(executionPath, taskId, comparisonId), "comparison.json");
}

/** Directory of one executor/reporter pair below a comparison directory. */
export function trialRecordDir(comparisonDirectory: string, trialId: string): string {
  return join(comparisonDirectory, safeSlug(trialId));
}

/** Directory of a comparison recorded before PJR-4N8Z. */
export function legacyComparisonDir(executionPath: string, comparisonId: string): string {
  return join(trialsRoot(executionPath), safeSlug(comparisonId));
}

export function legacyTrialRecordDir(comparisonDirectory: string, trialId: string): string {
  return join(comparisonDirectory, "trials", safeSlug(trialId));
}

function directories(path: string): string[] {
  if (!existsSync(path)) return [];
  return readdirSync(path, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();
}

/** Every comparison.json in the current layout, sorted by path. */
export function listComparisonPaths(executionPath: string): string[] {
  const root = trialsRoot(executionPath);
  return directories(root).flatMap((item) =>
    directories(join(root, item))
      .filter(isComparisonId)
      .map((comparison) => join(root, item, comparison, "comparison.json"))
      .filter((path) => existsSync(path)),
  );
}

/**
 * Resolve `--comparison` to a comparison.json. Accepts the current id (`<UTC>-<rand>`), the
 * `<item ID>/<UTC>-<rand>` form, a record that is still in the legacy layout, and the legacy id
 * of a record that was moved (`legacy_comparison_id`).
 */
export function resolveComparisonPath(
  executionPath: string,
  comparison: string,
  readLegacyId: (path: string) => string | undefined,
): string {
  const value = comparison.trim();
  if (!value) throw new Error("--comparison is required.");
  const root = trialsRoot(executionPath);
  const qualified = /^([^/\\]+)\/([^/\\]+)$/.exec(value);
  if (qualified && isComparisonId(qualified[2])) {
    const path = join(root, safeSlug(qualified[1]), qualified[2], "comparison.json");
    if (existsSync(path)) return path;
    throw new Error(`Comparison not found: ${value}`);
  }
  if (isComparisonId(value)) {
    const matches = directories(root)
      .map((item) => join(root, item, value, "comparison.json"))
      .filter((path) => existsSync(path));
    if (matches.length > 1) {
      throw new Error(`Comparison id is ambiguous; use <item ID>/${value}: ${matches.join(", ")}`);
    }
    if (matches.length === 1) return matches[0];
  }
  const legacy = join(legacyComparisonDir(executionPath, value), "comparison.json");
  if (existsSync(legacy)) return legacy;
  const moved = listComparisonPaths(executionPath).filter((path) => readLegacyId(path) === value);
  if (moved.length === 1) return moved[0];
  if (moved.length > 1) {
    throw new Error(`Legacy comparison id is ambiguous: ${value}: ${moved.join(", ")}`);
  }
  throw new Error(`Comparison not found: ${value}`);
}
