import { join } from "node:path";
import { type Command } from "commander";
import { discoverGradeTargets, selectGradeDocuments } from "./target-discovery.js";
import { writeGradePlans } from "./plan.js";
import { notApplicableFindingNotes } from "./previous-findings.js";
import {
  gradePendingSummary,
  gradeRecheckCommand,
  gradeRecheckSummary,
  readGradeResultForDocument,
  type GradeResult,
} from "./result.js";
import {
  loadViewpoints,
  resolveDeliverableDoneCriteria,
  resolveProject,
  workingRelativePath,
} from "./targets.js";
import { getOutputLocale, getProjectExecutionPath, loadConfig } from "../shared/specdojo-config.js";
import { errorSummary } from "../shared/text.js";
import { gradeTranslator } from "./messages/index.js";
import {
  addGradeSelectionOptions as addSelection,
  addGradeUnionOptions,
  commandError,
  requireTarget,
} from "./command-shared.js";

function gradeNoteLines(path: string, project?: string): string[] {
  let result: GradeResult | undefined;
  try {
    result = readGradeResultForDocument({ documentPath: path, project });
  } catch (error) {
    // Listing documents does not require a readable grade result, but say that the check was lost.
    return [
      gradeTranslator(getOutputLocale(loadConfig().config))("recheck.unreadableResult", {
        path: workingRelativePath(path),
        reason: errorSummary(error),
      }),
    ];
  }
  if (!result) return [];
  const recheck = gradeRecheckSummary(result);
  const pending = gradePendingSummary(result);
  return [
    ...(recheck
      ? [
          `recheck: ${workingRelativePath(path)}: ${recheck}; run: ${gradeRecheckCommand(result, project)}`,
        ]
      : []),
    ...(pending
      ? [`pending-decisions: ${workingRelativePath(path)}: ${pending}; verdict=${result.verdict}`]
      : []),
  ];
}

export function registerGradePlanCommands(grade: Command): void {
  addGradeUnionOptions(
    addSelection(
      grade
        .command("list")
        .description("Print selected document paths without writing grade plans"),
    ),
  )
    .option("--kind <kind>", "Kata kind: rulebook, recipe, sample, template, all")
    .action((options) => {
      try {
        // grade run evaluates every document of the named kata, so a shorter list would differ.
        if (options.limit && options.kata.length > 0)
          throw new Error("--limit cannot be combined with --kata");
        const { selected: paths } = selectGradeDocuments({
          any: options.any,
          exhausted: options.exhausted,
          limit: options.limit,
          target: requireTarget(options.target),
          project: options.project,
          paths: options.path,
          kata: options.kata,
          kind: options.kind,
          changedOnly: options.changedOnly,
          dependencyChanged: options.dependencyChanged,
          rulebookChanged: options.rulebookChanged,
          unreviewed: options.unreviewed,
          verdict: options.verdict,
          minScore: options.minScore,
          maxFindings: options.maxFindings,
          ungraded: options.ungraded,
          incomplete: options.incomplete,
          rubricOutdated: options.rubricOutdated,
          docTypes: options.docType,
          standardChanged: options.standardChanged,
        });
        // stdout keeps only the paths for scripts; rechecks and pending decisions go to stderr.
        for (const path of paths) {
          process.stdout.write(`${workingRelativePath(path)}\n`);
          for (const line of gradeNoteLines(path, options.project)) {
            process.stderr.write(`${line}\n`);
          }
        }
      } catch (error) {
        commandError(error);
      }
    });

  addSelection(
    grade
      .command("plan", { hidden: true })
      .description("Write reusable executor and reporter plans per selected document"),
  )
    .option("--out <directory>", "Write plans below this repository-relative directory")
    .option("--reference <path>", "Use this document as the comparison reference")
    .option(
      "--embed-documents",
      "Embed the target and reference documents in the executor plan",
      false,
    )
    .option(
      "--random-reference",
      "Select a comparison reference at random from ready documents",
      false,
    )
    .action((options) => {
      try {
        const target = requireTarget(options.target);
        const viewpoints = loadViewpoints(options.project);
        const { id: projectId, project } = resolveProject(options.project);
        const paths = discoverGradeTargets({
          target,
          project: options.project,
          paths: options.path,
          changedOnly: options.changedOnly,
          dependencyChanged: options.dependencyChanged,
          rulebookChanged: options.rulebookChanged,
          unreviewed: options.unreviewed,
          verdict: options.verdict,
          minScore: options.minScore,
          maxFindings: options.maxFindings,
          ungraded: options.ungraded,
          incomplete: options.incomplete,
          rubricOutdated: options.rubricOutdated,
          docTypes: options.docType,
          standardChanged: options.standardChanged,
        });
        if (options.reference && options.randomReference) {
          throw new Error("--reference and --random-reference cannot be combined");
        }
        // 比較リファレンスは既定で付けない。効果が未実証であり、付けると executor の
        // 読み込み対象が増えるためである。利用する場合は明示的に指定する。
        const referenceExampleCandidates = options.randomReference
          ? discoverGradeTargets({
              target,
              project: options.project,
              changedOnly: false,
              quietDeprecated: true,
            })
          : [];
        const outputDirectory =
          options.out ??
          join(getProjectExecutionPath(project), "grade", "generated", "plans", target);
        const plans = writeGradePlans({
          target,
          paths,
          referenceExampleCandidates,
          referenceExampleOverride: options.reference,
          viewpoints,
          projectId,
          outputDirectory,
          embedDocuments: options.embedDocuments,
          locale: getOutputLocale(loadConfig().config),
          doneCriteriaByPath:
            target === "deliverable"
              ? resolveDeliverableDoneCriteria(paths, options.project)
              : undefined,
        });
        for (const plan of plans) {
          for (const note of notApplicableFindingNotes(plan.notApplicableFindings)) {
            process.stderr.write(`warning: ${plan.target}: ${note}\n`);
          }
          // 無作為選定を求めたのに同種別の ready が無い場合は、種別を跨いで代用せず
          // リファレンスなしで続行する。種別が違うと記載水準の基準として誤りを招く。
          // 気づかないまま基準なしで評価し続けることを避けるため警告する。
          if (options.randomReference && !plan.referenceExample) {
            process.stderr.write(
              `warning: no ready reference of the same kind for ${plan.target}; grading without a reference\n`,
            );
          }
          if (options.embedDocuments && !plan.documentsEmbedded) {
            process.stderr.write(
              `warning: embedded documents for ${plan.target} would use ${plan.embeddingCharacterCount} characters and exceed the ${plan.embeddingCharacterLimit} character limit; falling back to path references\n`,
            );
          }
          process.stdout.write(`${plan.changed ? "written" : "unchanged"}: ${plan.path}\n`);
          process.stdout.write(
            `${plan.reporterChanged ? "written" : "unchanged"}: ${plan.reporterPath}\n`,
          );
        }
        process.stdout.write(`Planned: ${plans.length} document(s)\n`);
      } catch (error) {
        commandError(error);
      }
    });
}
