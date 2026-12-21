import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cpSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import type { ExecEvidence } from "../../../src/exec/evidence.js";
import type { EditReporterOutput } from "../../../src/exec/reporter-output.js";
import { runReporterWithFormatRetry } from "../../../src/exec/reporter.js";
import {
  lintResultMarkdown,
  resultMarkdownlintValidator,
} from "../../../src/exec/result-markdownlint.js";
import { scaffoldResult } from "../../../src/exec/results.js";
import { specdojoRootDir } from "../../../src/shared/specdojo-config.js";

function evidence(): ExecEvidence {
  return {
    schema_version: 1,
    task_id: "T-TEST-doc-010",
    run_id: "run-1",
    stage: {
      role: "executor",
      actor: "pipeline-executor",
      status: "succeeded",
      started_at: "2026-11-22T07:00:00.000Z",
      completed_at: "2026-11-22T07:01:00.000Z",
      exit_code: 0,
      attempts: 1,
    },
    changes: [{ path: "docs/test.md", status: "M" }],
    diff_summary: { files_changed: 1, summary: "" },
    validations: [],
    final_message: "文書を更新した。",
    log_refs: [],
  };
}

function output(overrides: Partial<EditReporterOutput> = {}): EditReporterOutput {
  return {
    schema_version: 1,
    mode: "edit",
    summary: ["文書を更新した。"],
    changed_files: [{ path: "docs/test.md", summary: "内容を追加した。" }],
    handoff: [],
    approach: "plan と evidence を照合した。",
    ...overrides,
  };
}

// The repository root carries .markdownlint.yaml and the docs-lint Chinese glyph rule.
const repoRoot = specdojoRootDir();

describe("resultMarkdownlintValidator", () => {
  let executionPath: string;
  let resultPath: string;

  beforeEach(async () => {
    executionPath = join(mkdtempSync(join(tmpdir(), "specdojo-result-lint-")), "execution");
    ({ resultPath } = await scaffoldResult({
      executionPath,
      taskId: "T-TEST-doc-010",
      mode: "edit",
      projectId: "prj-0001",
      planRef: "exec/plans/t-test-doc-010-plan.md",
      agent: "pipeline-executor",
      startedAt: "2026-11-22T07:00:00.000Z",
    }));
  });

  afterEach(() => {
    rmSync(dirname(executionPath), { recursive: true, force: true });
  });

  function validate(reporterOutput: EditReporterOutput): Promise<string | undefined> {
    const validator = resultMarkdownlintValidator({ repoRoot, resultPath, evidence: evidence() });
    if (!validator) throw new Error("expected a validator for an existing result path");
    return validator(reporterOutput);
  }

  it("accepts plain reporter prose without writing the result", async () => {
    const before = readFileSync(resultPath, "utf8");

    await expect(validate(output())).resolves.toBeUndefined();
    expect(readFileSync(resultPath, "utf8")).toBe(before);
  });

  it.each([
    {
      name: "a heading inside a bullet that ends with a full stop",
      overrides: { summary: ["### 確認した内容。", "#### 詳細。"] },
      rules: ["MD022", "MD026"],
      line: "- ### 確認した内容。",
    },
    {
      name: "a simplified Chinese glyph",
      overrides: { summary: ["一个の確認をした。"] },
      rules: ["MD061"],
      line: "- 一个の確認をした。",
    },
    {
      name: "a line that ends with braces read as docs site attributes",
      overrides: { summary: ["期待値は { kind: 'limited' }"] },
      rules: ["MD062"],
      line: "- 期待値は { kind: 'limited' }",
    },
  ])("reports the rule and rendered line for $name", async ({ overrides, rules, line }) => {
    const message = await validate(output(overrides));

    expect(message).toMatch(/^result Markdown notation violation before writing/);
    for (const rule of rules) expect(message).toMatch(new RegExp(`line \\d+ ${rule}/`));
    expect(message).toContain(JSON.stringify(line));
  });

  it.each([
    {
      name: "a bare URL in the reporter prose",
      overrides: { approach: "詳細は https://example.com/report を見た。" },
      handoff: [],
    },
    {
      name: "a code span padded with spaces in the reporter prose",
      overrides: { summary: ["区切りを `, ` にそろえた。"] },
      handoff: [],
    },
    {
      name: "a bare URL and a padded code span in the executor handoff",
      overrides: {},
      handoff: ["出典は https://docs.fly.io/docs/ で確かめ、区切りを `, ` にそろえた。"],
    },
  ])("accepts $name because the runner renders it lint-clean", async ({ overrides, handoff }) => {
    const validator = resultMarkdownlintValidator({
      repoRoot,
      resultPath,
      evidence: { ...evidence(), handoff },
    });
    if (!validator) throw new Error("expected a validator for an existing result path");

    await expect(validator(output(overrides))).resolves.toBeUndefined();
  });

  it("returns no validator when the result path is unavailable", () => {
    expect(
      resultMarkdownlintValidator({ repoRoot, resultPath: undefined, evidence: evidence() }),
    ).toBeUndefined();
  });
});

describe("lintResultMarkdown", () => {
  it("ignores trailing whitespace that the commit check normalizes", async () => {
    const issues = await lintResultMarkdown(
      repoRoot,
      join(repoRoot, "tmp", "result.md"),
      "# 結果  \n\n本文。  \n\n\n",
    );

    expect(issues).toEqual([]);
  });

  it("applies the docs-lint rules installed as a package in the user's repository", async () => {
    const userRoot = mkdtempSync(join(tmpdir(), "specdojo-result-lint-user-"));
    try {
      cpSync(
        join(repoRoot, "packages/docs-lint/src"),
        join(userRoot, "node_modules/@specdojo/docs-lint/src"),
        { recursive: true },
      );

      const issues = await lintResultMarkdown(
        userRoot,
        join(userRoot, "result.md"),
        "# 結果\n\n成果物は <repo>: の形で書く。\n",
      );

      expect(issues?.map(({ lineNumber, rule }) => [lineNumber, rule])).toEqual([
        [3, "MD063/no-unbalanced-html-tags"],
      ]);
    } finally {
      rmSync(userRoot, { recursive: true, force: true });
    }
  });
});

describe("runReporterWithFormatRetry with the result lint", () => {
  const badOutput = output({ approach: "詳細は https://example.com/report を見た。" });

  it("asks the reporter to rewrite with the violation and accepts the corrected output", async () => {
    const prompts: string[] = [];
    const outputs = [badOutput, output()];

    const outcome = await runReporterWithFormatRetry({
      plan: "# Plan",
      evidence: evidence(),
      mode: "edit",
      validateOutput: async (candidate) =>
        candidate.approach.includes("https://")
          ? "line 30 MD034/no-bare-urls Bare URL used"
          : undefined,
      invoke: async (prompt) => {
        prompts.push(prompt);
        return {
          result: "success",
          stdout: JSON.stringify(outputs[prompts.length - 1]),
          stderr: "",
        };
      },
    });

    expect(outcome).toMatchObject({ result: "success", formatAttempts: 2, output: output() });
    expect(prompts[1]).toContain(
      "The previous response failed validation: line 30 MD034/no-bare-urls Bare URL used",
    );
  });

  it("fails with the violation after the same format attempt limit", async () => {
    let calls = 0;

    const outcome = await runReporterWithFormatRetry({
      plan: "# Plan",
      evidence: evidence(),
      mode: "edit",
      validateOutput: async () => "line 30 MD034/no-bare-urls Bare URL used",
      invoke: async () => {
        calls++;
        return { result: "success", stdout: JSON.stringify(badOutput), stderr: "" };
      },
    });

    expect(calls).toBe(3);
    expect(outcome).toMatchObject({
      result: "failure",
      formatAttempts: 3,
      reason:
        "reporter output invalid after 3 format attempts: line 30 MD034/no-bare-urls Bare URL used",
    });
  });
});
