// `coordinator plan` の登録。本体は `coordinator/plan-runner.ts`（src/commands はコマンドの登録だけを持つ）。
import { type Command } from "commander";
import {
  runCoordinatorPlanApprove,
  runCoordinatorPlanDraft,
  type CoordinatorPlanApproveOptions,
  type CoordinatorPlanDraftOptions,
} from "../coordinator/plan-runner.js";

export { runCoordinatorPlanApprove, runCoordinatorPlanDraft };

export function registerCoordinatorPlanCommands(coordinator: Command): void {
  const plan = coordinator
    .command("plan")
    .description("Draft the daily execution plan as a decision and record the user's approval");

  const fail = (error: unknown): void => {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 1;
  };

  plan
    .command("draft")
    .description("File the day's execution plan as a decision in the coordinator project")
    .requiredOption("--project <projectId>", "Coordinator project")
    .requiredOption("--date <date>", "Plan date (YYYY-MM-DD)")
    .requiredOption("--input <file>", "YAML file listing the chosen items (items: [{ref, reason}])")
    .option("--epic <id>", "Coordinator epic the plan derives from (default: the only open epic)")
    .option("--dry-run", "Validate and print the plan without writing", false)
    .option("--commit", "Commit the new decision", false)
    .action(async (opts: CoordinatorPlanDraftOptions) => {
      try {
        const code = await runCoordinatorPlanDraft(opts);
        if (code !== 0) process.exitCode = code;
      } catch (error) {
        fail(error);
      }
    });

  plan
    .command("approve")
    .description("Record the user's approval of a plan with its plan-digest")
    .requiredOption("--project <projectId>", "Coordinator project")
    .requiredOption("--id <id>", "Plan decision ID (PJR-XXXX)")
    .requiredOption("--by <person>", "Approver; a human nickname from the members roster")
    .requiredOption("--reason <text>", "Approval reason (the plan-digest is put in front)")
    .option(
      "--allow-owner-mismatch",
      "Approve on purpose without the owner's role: no warning, noted in the event reason",
      false,
    )
    .option("--dry-run", "Print the change without writing", false)
    .option("--commit", "Commit the approval", false)
    .action(async (opts: CoordinatorPlanApproveOptions) => {
      try {
        const code = await runCoordinatorPlanApprove(opts);
        if (code !== 0) process.exitCode = code;
      } catch (error) {
        fail(error);
      }
    });
}
