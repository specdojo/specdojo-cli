import type { Command } from "commander";
import type { GradeAgentRuntime } from "../shared/agent-plan.js";
import { warnDeprecated } from "../shared/deprecation.js";
import {
  addGradeSelectionOptions,
  commandError,
  collectPathOption,
  requirePositiveInteger,
  requireTarget,
} from "./command-shared.js";
import { GradeRunIncompleteError, runGrade } from "./run.js";

export function registerGradeRunCommand(grade: Command, runtime?: GradeAgentRuntime): void {
  addGradeSelectionOptions(
    grade
      .command("run")
      .description(
        "Grade selected documents with the native single-stage pipeline; reuse run-id to resume",
      ),
  )
    .requiredOption("--run-id <id>", "Stable id for persisted selection and completed stages")
    .option("--kind <kind>", "Kata kind: rulebook, recipe, sample, template, all")
    .option("--by <nickname>", "Grading executor; repeat to assign workers", collectPathOption, [])
    .option("--parallel <n>", "Maximum parallel evaluations", requirePositiveInteger)
    .option("--fallback-by <nickname>", "Grader that takes over when --by hits a rate limit")
    .option("--stage-1-executor <nickname>", "Deprecated alias for --by")
    .option("--stages <count>", "Native pipeline stage count (1)", "1")
    .option("--work-dir <directory>", "Repository-relative run state directory")
    .option("--isolate-pipeline-state", "Keep retry state inside this run directory")
    .option("--if-busy <policy>", "Project grade lock policy: fail or wait")
    .option(
      "--commit",
      "In-place: commit each document's result and criteria under the lifecycle lock (worktree runs always commit)",
      false,
    )
    .option(
      "--worktree",
      "Grade in a dedicated worktree and integrate the results once at the end (overrides run.grade_execution; cannot be combined with --in-place)",
    )
    .option(
      "--in-place",
      "Grade in the current working tree (overrides run.grade_execution; cannot be combined with --worktree)",
    )
    .option("--reference <path>", "Comparison reference document")
    .option(
      "--reference-per-kind",
      "Kata only: compare each document with the same-kind prj-overview document",
      false,
    )
    .option("--embed-documents", "Embed target and reference contents", false)
    // 既定値を持たせない。持たせると、この版より前に始めた run を再開できなくなる。
    .option(
      "--without-previous-findings",
      "Grade independently without showing the findings of the previous grade",
    )
    .option("--max-stage-failures <count>", "Consecutive failure limit", requirePositiveInteger, 3)
    .option("--limit <count>", "Maximum number of documents", requirePositiveInteger)
    .option("--exec-defaults <path>", "Override exec-defaults.yaml")
    .option(
      "--dry-run",
      "Print selection and actual actor without writing or running an agent",
      false,
    )
    .action(async (options) => {
      try {
        if (options.stage1Executor !== undefined) {
          warnDeprecated(
            "grade run --stage-1-executor",
            "Use --by instead (e.g. `specdojo grade run --by <nickname> ...`).",
          );
        }
        if (!runtime) throw new Error("Grade agent runtime is not configured");
        if (options.stages !== "1") throw new Error("grade run supports --stages 1");
        if (options.by.length > 0 && options.stage1Executor)
          throw new Error("Use either --by or --stage-1-executor");
        if (options.worktree && options.inPlace)
          throw new Error("Specify either --worktree or --in-place, not both");
        const { worktree, inPlace, docType, standardChanged, ...rest } = options;
        await runGrade(
          {
            ...rest,
            // 指定のないときは run の要求（再開の照合）へ含めない。この版より前に始めた run を
            // 同じ --run-id で再開できるようにする。
            ...(docType.length > 0 ? { docTypes: docType } : {}),
            ...(standardChanged ? { standardChanged: true } : {}),
            execution: worktree ? "worktree" : inPlace ? "in-place" : undefined,
            target: requireTarget(options.target),
            paths: options.path,
            kata: options.kata,
            by:
              options.by.length > 0
                ? options.by.length === 1
                  ? options.by[0]
                  : options.by
                : options.stage1Executor,
            fallbackBy: options.fallbackBy,
            execDefaultsPath: options.execDefaults,
          },
          runtime,
        );
      } catch (error) {
        commandError(error);
        // Exit 2 marks a partial run and 75 a rate limit; scheduled jobs tell them apart.
        if (error instanceof GradeRunIncompleteError) process.exitCode = error.exitCode;
      }
    });
}
