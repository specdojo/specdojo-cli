import type { Command } from "commander";
import { existsSync } from "node:fs";
import { collectRegisterHistoryEvents, formatRegisterHistoryEvents } from "./history.js";
import { registerEventFilePath, validateRegisterEventDocs } from "./events.js";
import { validateRegisterItemDocs } from "./item.js";
import { pendingSyncIntakeWarnings } from "../shared/register-merge.js";
import { specdojoRootDir } from "../shared/specdojo-config.js";
import type { BuildScope, RegisterCommandDependencies } from "./command-types.js";
import { validateRegisterDependencyDocs } from "./dependency.js";
import { registerEpicDateWarnings, validateRegisterEpicDocs } from "./epic.js";
import { validateDerivedFromDocs } from "./derivation.js";

export function registerMaintenanceCommands(
  reg: Command,
  dependencies: RegisterCommandDependencies,
): void {
  const {
    addProjectOption,
    addRegisterCommitOptions,
    generateDerivedViewFiles,
    loadItemForUpdate,
    parseHistoryIds,
    planRenumber,
    printCommandError,
    registerEventActor,
    renumberPjrItem,
    repoRelativePathspec,
    resolveRegisterPaths,
    runRegisterMutation,
    validBuildScopes,
    writeDerivedViews,
  } = dependencies;

  // --- build ---
  const buildCmd = reg
    .command("build", { hidden: true })
    .description("Internal compatibility entry for build --only register");
  addProjectOption(buildCmd);
  buildCmd.option("--scope <scope>", "Generation scope: register | controls | all", "all");
  buildCmd.option("--dry-run", "Print generated content without writing", false);
  buildCmd.action((opts) => {
    try {
      const paths = resolveRegisterPaths(opts);

      if (!existsSync(paths.projectRegisterPath)) {
        throw new Error(
          `Project register directory not found: ${paths.projectRegisterPath}\n` +
            `Run: specdojo register scaffold --project ${opts.project || paths.projectId}`,
        );
      }

      const scope = opts.scope as BuildScope;
      if (!validBuildScopes.includes(scope)) {
        throw new Error(
          `Invalid scope: "${opts.scope}". Must be one of: ${validBuildScopes.join(", ")}`,
        );
      }

      const validation = validateRegisterItemDocs(paths.projectRegisterPath);
      const derivationErrors = [
        ...validateDerivedFromDocs(paths),
        ...validateRegisterEpicDocs(paths),
        ...validateRegisterDependencyDocs(paths),
      ];
      const eventErrors = validateRegisterEventDocs(
        paths.projectRegisterPath,
        paths.registerDateTimeZone,
      );
      if (validation.errors.length > 0 || derivationErrors.length > 0 || eventErrors.length > 0) {
        throw new Error(
          `Invalid register item files:\n${[
            ...validation.errors,
            ...derivationErrors,
            ...eventErrors,
          ].join("\n")}`,
        );
      }

      for (const warning of registerEpicDateWarnings(paths)) {
        process.stderr.write(`Warning: ${warning}\n`);
      }
      const views = generateDerivedViewFiles(paths, scope);

      if (opts.dryRun) {
        for (const view of views) {
          process.stdout.write(`=== ${view.path} ===\n${view.content}\n\n`);
        }
        return;
      }

      for (const view of writeDerivedViews(paths, scope)) {
        process.stdout.write(`Generated: ${view.path}\n`);
      }
      // PJR-CRMQ: the views are built from the tickets of this branch; tell when the sync
      // branches hold newer bookkeeping. A failure to tell never fails the build.
      try {
        for (const warning of pendingSyncIntakeWarnings(paths.projectId)) {
          process.stderr.write(`Warning: the views do not show it yet: ${warning}\n`);
        }
      } catch {
        // Not a Git repository, or the sync remote is not configured: nothing to tell.
      }
    } catch (error) {
      printCommandError(error);
    }
  });

  // --- history ---
  const historyCmd = reg
    .command("history")
    .description("Show register item changes from append-only events and legacy Git history");
  addProjectOption(historyCmd);
  historyCmd.option("--since <date>", "Include commits on or after this date (YYYY-MM-DD)");
  historyCmd.option("--until <date>", "Include commits on or before this date (YYYY-MM-DD)");
  historyCmd.option(
    "--id <id...>",
    "Limit output to these item IDs (PJR-XXXX; space/comma separated)",
  );
  historyCmd.option(
    "--status-only",
    "Show only additions, removals, and status transitions",
    false,
  );
  historyCmd.option("--limit <count>", "Maximum number of commits to inspect");
  historyCmd.option("--json", "Print events as JSON", false);
  historyCmd.action((opts) => {
    try {
      const paths = resolveRegisterPaths(opts);
      const ids = parseHistoryIds(opts.id);
      const limit = opts.limit === undefined ? undefined : Number(opts.limit);

      const events = collectRegisterHistoryEvents({
        repoRoot: specdojoRootDir(),
        registerPathspec: repoRelativePathspec(specdojoRootDir(), paths.projectRegisterPath),
        since: opts.since?.trim() || undefined,
        until: opts.until?.trim() || undefined,
        limit,
        ids,
        statusOnly: Boolean(opts.statusOnly),
        timeZone: paths.registerDateTimeZone,
      });

      if (opts.json) {
        process.stdout.write(`${JSON.stringify(events, null, 2)}\n`);
        return;
      }
      if (events.length === 0) {
        process.stdout.write("No register item changes found for the given range.\n");
        return;
      }

      process.stdout.write(`${formatRegisterHistoryEvents(events)}\n`);
      const itemCount = new Set(events.map((event) => event.id)).size;
      const gitCommitCount = new Set(
        events.filter((event) => event.source !== "event").map((event) => event.commit),
      ).size;
      const storedEventCount = events.filter((event) => event.source === "event").length;
      process.stdout.write(
        `events=${events.length} items=${itemCount} stored=${storedEventCount} legacy_commits=${gitCommitCount}\n`,
      );
    } catch (error) {
      printCommandError(error);
    }
  });

  // --- renumber ---
  const renumberCmd = reg
    .command("renumber")
    .description("Resolve a random PJR-ID collision by moving one item to an unused ID");
  addProjectOption(renumberCmd);
  renumberCmd.requiredOption("--id <id>", "Current item ID (PJR-XXXX)");
  renumberCmd.requiredOption("--to <id>", "Target unused ID (PJR-XXXX)");
  renumberCmd.option("--by <actor>", "Actor recorded in the append-only register event");
  renumberCmd.option("--reason <text>", "Reason recorded in the append-only register event");
  renumberCmd.option("--dry-run", "Print planned changes without writing", false);
  addRegisterCommitOptions(renumberCmd);
  renumberCmd.action(async (opts) => {
    await runRegisterMutation("renumber", opts, (context) => {
      const { paths } = context;
      const source = loadItemForUpdate(paths, opts.id);
      const renumberPlan = planRenumber(paths, opts.id, opts.to);
      context.assertCommitTargetsClean([
        ...(renumberPlan.ticketRename
          ? [renumberPlan.ticketRename.from, renumberPlan.ticketRename.to]
          : []),
        ...renumberPlan.writes.map((write) => write.path),
        registerEventFilePath(paths.projectRegisterPath, opts.id),
        registerEventFilePath(paths.projectRegisterPath, opts.to),
      ]);
      renumberPjrItem({
        paths,
        fromId: opts.id,
        toId: opts.to,
        dryRun: opts.dryRun,
        actor: registerEventActor(opts),
        reason: opts.reason,
      });
      return { id: opts.to, title: source.item.title };
    });
  });
}
