import { type Command } from "commander";
import { getOutputLocale, loadConfig } from "../shared/specdojo-config.js";
import { commandError } from "./command-shared.js";
import { gradeTranslator } from "./messages/index.js";
import { applyGradePrune, planGradePrune } from "./prune.js";

export function registerGradePruneCommand(grade: Command): void {
  grade
    .command("prune")
    .description(
      "List grade records of missing or deprecated documents, and remove them with --yes",
    )
    .option("--project <projectId>", "Project id in specdojo.config.json")
    .option("--dry-run", "Only list the records (the default)", false)
    .option("--yes", "Remove the listed records", false)
    .action((options: { project?: string; dryRun: boolean; yes: boolean }) => {
      try {
        if (options.dryRun && options.yes) throw new Error("--dry-run cannot be used with --yes");
        const entries = planGradePrune(options.project);
        const t = gradeTranslator(getOutputLocale(loadConfig().config));
        // stdout keeps only the removable records for scripts; the kept ones go to stderr.
        for (const entry of entries) {
          const line = `${entry.reason}\t${entry.record}\t${entry.document ?? "-"}\n`;
          if (entry.action === "remove") process.stdout.write(line);
          else process.stderr.write(`kept: ${line}`);
        }
        const count = entries.filter((entry) => entry.action === "remove").length;
        const kept = entries.length - count;
        if (options.yes) applyGradePrune(entries);
        process.stderr.write(
          `${t(options.yes ? "prune.removed" : "prune.found", { count, kept })}\n`,
        );
      } catch (error) {
        commandError(error);
      }
    });
}
