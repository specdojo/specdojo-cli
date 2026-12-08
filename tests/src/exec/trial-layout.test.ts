import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  comparisonPath,
  isComparisonId,
  legacyComparisonDir,
  newComparisonId,
  resolveComparisonPath,
  trialRecordDir,
} from "../../../src/exec/trial.js";

const roots: string[] = [];
function executionFixture(): string {
  const root = mkdtempSync(join(tmpdir(), "specdojo-trial-layout-"));
  roots.push(root);
  return join(root, "execution");
}
function writeJson(path: string, value: unknown): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`, "utf8");
}
function legacyIdOf(path: string): string | undefined {
  const record = JSON.parse(readFileSync(path, "utf8")) as { legacy_comparison_id?: string };
  return record.legacy_comparison_id;
}
afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

describe("trial record layout", () => {
  it("names a new comparison <UTC>-<rand> below the item ID without a nested trials directory", () => {
    const execution = executionFixture();
    const comparisonId = newComparisonId("2026-12-06T12:03:32.456Z", "314db765");

    const recordPath = comparisonPath(execution, "prj-0001:PJR-4N8Z", comparisonId);
    const pairDir = trialRecordDir(dirname(recordPath), "claude-executor-claude-reporter");

    expect(comparisonId).toBe("20261206T120332Z-314db765");
    expect(relative(execution, recordPath).split(/[\\/]/)).toEqual([
      "exec",
      "trials",
      "PJR-4N8Z",
      "20261206T120332Z-314db765",
      "comparison.json",
    ]);
    expect(relative(execution, pairDir).split(/[\\/]/)).toEqual([
      "exec",
      "trials",
      "PJR-4N8Z",
      "20261206T120332Z-314db765",
      "claude-executor-claude-reporter",
    ]);
  });

  it("rejects a comparison id that is not <UTC>-<8 hex digits>", () => {
    expect(isComparisonId("wje6-gemma31")).toBe(false);
    expect(() => comparisonPath(executionFixture(), "PJR-4N8Z", "wje6-gemma31")).toThrow(
      /Comparison id must be <UTC>-<8 hex digits>: wje6-gemma31/,
    );
  });

  it("resolves a comparison in the new layout by id and by <item ID>/<id>", () => {
    const execution = executionFixture();
    const path = comparisonPath(execution, "PJR-4N8Z", "20261206T120332Z-314db765");
    writeJson(path, { comparison_id: "20261206T120332Z-314db765" });

    expect(resolveComparisonPath(execution, "20261206T120332Z-314db765", legacyIdOf)).toBe(path);
    expect(resolveComparisonPath(execution, "PJR-4N8Z/20261206T120332Z-314db765", legacyIdOf)).toBe(
      path,
    );
  });

  it("still reads a comparison that remains in the legacy layout", () => {
    const execution = executionFixture();
    const path = join(legacyComparisonDir(execution, "wje6-gemma31"), "comparison.json");
    writeJson(path, { comparison_id: "wje6-gemma31" });

    expect(resolveComparisonPath(execution, "wje6-gemma31", legacyIdOf)).toBe(path);
  });

  it("finds a moved comparison by its legacy id", () => {
    const execution = executionFixture();
    const path = comparisonPath(execution, "PJR-WJE6", "20261018T044417Z-1a2b3c4d");
    writeJson(path, {
      comparison_id: "20261018T044417Z-1a2b3c4d",
      legacy_comparison_id: "wje6-gemma31",
    });

    expect(resolveComparisonPath(execution, "wje6-gemma31", legacyIdOf)).toBe(path);
  });

  it("asks for the item ID when the same comparison id exists below two items", () => {
    const execution = executionFixture();
    for (const item of ["PJR-AAAA", "PJR-BBBB"]) {
      writeJson(comparisonPath(execution, item, "20261206T120332Z-314db765"), {});
    }

    expect(() => resolveComparisonPath(execution, "20261206T120332Z-314db765", legacyIdOf)).toThrow(
      /ambiguous; use <item ID>\/20261206T120332Z-314db765/,
    );
  });

  it("reports a missing comparison with the requested id", () => {
    expect(() => resolveComparisonPath(executionFixture(), "missing", legacyIdOf)).toThrow(
      /Comparison not found: missing/,
    );
  });
});
