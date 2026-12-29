import { type Command } from "commander";
import type { GradeTarget, GradeVerdict } from "./core.js";

export function collectPathOption(value: string, previous: string[]): string[] {
  return [...previous, value];
}

export function collectKataOption(value: string, previous: string[]): string[] {
  return [
    ...previous,
    ...value
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean),
  ];
}

export function requireTarget(value: string): GradeTarget {
  if (value !== "kata" && value !== "deliverable")
    throw new Error("--target must be kata or deliverable");
  return value;
}

export function requireGradeVerdict(value: string): GradeVerdict {
  if (value !== "pass" && value !== "needs-work" && value !== "fail") {
    throw new Error("--verdict must be pass, needs-work, or fail");
  }
  return value;
}

export function requireMaxFindings(value: string): number {
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 0) {
    throw new Error("--max-findings must be a non-negative integer");
  }
  return parsed;
}

export function requireMinScore(value: string): number {
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 0 || parsed > 100) {
    throw new Error("--min-score must be an integer between 0 and 100");
  }
  return parsed;
}

export function requirePositiveInteger(value: string): number {
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 1) {
    throw new Error("value must be a positive integer");
  }
  return parsed;
}

export function requireNonNegativeInteger(value: string): number {
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 0) {
    throw new Error("value must be a non-negative integer");
  }
  return parsed;
}

export function requirePipelineStatus(value: string): "passed" | "failed" | "complete" {
  if (value !== "passed" && value !== "failed" && value !== "complete") {
    throw new Error("--status must be passed, failed, or complete");
  }
  return value;
}

export function commandError(error: unknown): void {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
}

/** Options of `grade list` and `grade run`, which must select the same documents. */
export function addGradeUnionOptions(command: Command): Command {
  // No default values: `grade run` hashes the given options to recognize the run it resumes.
  return command
    .option(
      "--any",
      "Select documents that meet at least one of the selection conditions instead of all of them; without a condition, select every document",
    )
    .option(
      "--exhausted",
      "With --any: also select documents whose consecutive failure limit was reached; grade run reports them without grading",
    )
    .option(
      "--limit <count>",
      "Maximum number of selected documents (0: no limit)",
      requireNonNegativeInteger,
    );
}

export function addGradeSelectionOptions(command: Command): Command {
  return command
    .requiredOption("--target <target>", "kata or deliverable")
    .option("--project <projectId>", "Project id in specdojo.config.json")
    .option(
      "--path <path>",
      "Grade only the given Markdown or YAML document; repeat to select several in one run",
      collectPathOption,
      [],
    )
    .option(
      "--kata <name>",
      "Grade the kata whose name (rulebook prefix, e.g. cdfd) matches exactly; no partial or prefix match (repeatable); rulebook and sample unless --kind is given",
      collectKataOption,
      [],
    )
    .option("--changed-only", "Select documents changed since their latest grade", false)
    .option(
      "--dependency-changed",
      "Select documents whose dependencies have been graded more recently",
      false,
    )
    .option(
      "--rulebook-changed",
      "Select documents whose declared rulebook has been graded more recently",
      false,
    )
    .option(
      "--unreviewed",
      "Select ungraded or changed documents that do not have a schedule task",
      false,
    )
    .option(
      "--verdict <verdict>",
      "Select documents with this latest verdict: pass, needs-work, or fail",
      requireGradeVerdict,
    )
    .option(
      "--min-score <score>",
      "Select graded documents with at least this score (0-100)",
      requireMinScore,
    )
    .option(
      "--max-findings <count>",
      "Select graded documents with at most this many findings",
      requireMaxFindings,
    )
    .option("--ungraded", "Select documents without a stored grade", false)
    .option("--incomplete", "Select documents with a retryable incomplete pipeline", false)
    .option(
      "--rubric-outdated",
      "Select graded documents whose stored result was not graded with the current rubric",
      false,
    )
    .option(
      "--doc-type <type>",
      "Deliverable only: select documents whose specdojo.type matches (repeatable or comma-separated, e.g. guide,standard); deprecated documents are excluded",
      collectKataOption,
      [],
    )
    .option(
      "--standard-changed",
      "Deliverable only: select graded guide, philosophy, standard, and reference documents whose <type>-authoring-standard changed since their grade",
      false,
    );
}
