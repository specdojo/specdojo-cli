import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  createPipelineState,
  recordedRunCommitSubjects,
  updatePipelineStage,
  writePipelineState,
} from "../../../src/exec/pipeline-state.js";
import {
  checkReportedCommitSubject,
  usesReportedCommitSubject,
  withProductCommitSubjectPrompt,
} from "../../../src/exec/product-commit-subject.js";

describe("checkReportedCommitSubject", () => {
  it.each([
    ["Handle month ends", "Handle month ends"],
    ["  Handle \t month ends.\n", "Handle month ends"],
    ["月末の集計を直した。", "月末の集計を直した"],
    ["fix(api)!: feat: handle month ends", "handle month ends"],
    ["fixup! fix: handle month ends", "handle month ends"],
    ["Handle month ends (PJR-Z7GX)", "Handle month ends"],
    ["PJR-Z7GX: handle month ends", "handle month ends"],
    ["fix：月末の集計を直した", "月末の集計を直した"],
    ["PJR-Z7GX：月末の集計を直した", "月末の集計を直した"],
    ["月末の集計を直した（PJR-Z7GX）", "月末の集計を直した"],
    ["Handle month ends (run 3)", "Handle month ends"],
    ["Wait for the loader...", "Wait for the loader..."],
    // Ordinary product vocabulary is not an internal term.
    ["Show the ticket plan and its result", "Show the ticket plan and its result"],
    ["法人登録簿の検索を足す", "法人登録簿の検索を足す"],
  ])("accepts %j", (reported, title) => {
    expect(checkReportedCommitSubject(reported, "Add feature")).toEqual({ title });
  });

  it.each([
    [undefined, /reported no subject/],
    [" ", /empty/],
    ["fix: ", /empty/],
    ["Handle month ends\n\nAnd leap years", /several lines/],
    ["Finish PJR-Z7GX", /register ID/],
    ["対応pjr-z7gxの直し", /register ID/],
    ["Update plan.md", /internal term \(plan\.md\)/],
    ["Follow the SpecDojo review", /internal term \(SpecDojo\)/],
  ])("rejects %j with a reason", (reported, reason) => {
    const checked = checkReportedCommitSubject(reported, "Add feature");
    expect("reason" in checked && checked.reason).toMatch(reason);
  });

  it("allows a term of the repository, but no other term and no register ID", () => {
    const isRepositoryTerm = (term: string): boolean => term.toLowerCase() === "specdojo";
    const check = (reported: string) =>
      checkReportedCommitSubject(reported, "Add feature", isRepositoryTerm);
    expect(check("Speed up specdojo exec run")).toEqual({ title: "Speed up specdojo exec run" });
    expect(check("Let specdojo write plan.md")).toEqual({
      reason: "the reported subject has an internal term (plan.md)",
    });
    expect(check("Finish PJR-Z7GX in specdojo")).toEqual({
      reason: "the reported subject has a register ID",
    });
  });

  it("allows an internal term that the item title has too", () => {
    expect(checkReportedCommitSubject("Rename the SpecDojo menu", "Fix the specdojo menu")).toEqual(
      { title: "Rename the SpecDojo menu" },
    );
  });
});

describe("usesReportedCommitSubject", () => {
  it.each([
    [undefined, true],
    [{}, true],
    [{ commit_subject_source: "change" as const }, true],
    [{ commit_subject_source: "item" as const }, false],
    [{ commit_subject_template: "{type}: {title}" }, true],
    [{ commit_subject_template: "{type}: {topic}" }, false],
  ])("%j -> %j", (repo, expected) => {
    expect(usesReportedCommitSubject(repo)).toBe(expected);
  });
});

describe("withProductCommitSubjectPrompt", () => {
  it("leaves the prompt unchanged without requests", () => {
    expect(withProductCommitSubjectPrompt("plan\n", undefined)).toBe("plan\n");
    expect(withProductCommitSubjectPrompt("plan\n", [])).toBe("plan\n");
  });

  it("asks for the change of this run and lists the earlier subjects of a rerun", () => {
    const prompt = withProductCommitSubjectPrompt("plan\n", [
      { name: "app1", previousSubjects: ["fix: second", "feat: first"] },
      { name: "app2", previousSubjects: [] },
    ]);
    expect(prompt).toContain('`{"repo":"<name>","subject":"<text>"}`');
    expect(prompt).toContain("what this run actually changed");
    // PJR-SQKP: 題名の書き出しは、そのリポジトリの直近の題名に合わせる。
    expect(prompt).toContain("recent commit subjects start, including upper or lower case");
    expect(prompt).toContain("already has commits in `app1`");
    expect(prompt).toContain('```json\n[\n  "fix: second",\n  "feat: first"\n]\n```');
    expect(prompt).not.toContain("already has commits in `app2`");
  });
});

describe("recordedRunCommitSubjects", () => {
  const dirs: string[] = [];
  afterEach(() => {
    for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
  });

  const evidence = (subjects?: Array<{ repo: string; subject: string }>): string =>
    JSON.stringify({
      schema_version: 1,
      task_id: "PJR-Z7GX",
      run_id: "run-1",
      stage: { role: "executor", status: "succeeded", attempts: 1 },
      ...(subjects ? { commit_subjects: subjects } : {}),
    });

  function statePath(dir: string): string {
    const at = "2026-12-27T00:00:00.000Z";
    const state = updatePipelineStage(
      createPipelineState({ taskId: "PJR-Z7GX", runId: "run-1", updatedAt: at }),
      "executor",
      { status: "succeeded", artifact_ref: "evidence.json" },
      at,
    );
    const path = join(dir, "pipeline-state.json");
    writePipelineState(path, state);
    return path;
  }

  it("keeps the subject of an earlier attempt that a resumed attempt leaves out", () => {
    const dir = mkdtempSync(join(tmpdir(), "specdojo-commit-subjects-"));
    dirs.push(dir);
    writeFileSync(
      join(dir, "evidence.attempt-1.json"),
      evidence([
        { repo: "app1", subject: "First" },
        { repo: "app2", subject: "Kept" },
      ]),
    );
    writeFileSync(join(dir, "evidence.json"), evidence([{ repo: "app1", subject: "Second" }]));
    expect([...recordedRunCommitSubjects(dir, statePath(dir))]).toEqual([
      ["app1", "Second"],
      ["app2", "Kept"],
    ]);
  });

  it("is empty without a pipeline state or with unreadable evidence", () => {
    const dir = mkdtempSync(join(tmpdir(), "specdojo-commit-subjects-"));
    dirs.push(dir);
    writeFileSync(join(dir, "evidence.json"), "{oops}");
    expect(recordedRunCommitSubjects(dir, undefined).size).toBe(0);
    expect(recordedRunCommitSubjects(dir, statePath(dir)).size).toBe(0);
  });
});
