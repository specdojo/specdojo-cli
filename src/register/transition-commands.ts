import { Option, type Command } from "commander";
import { writeFileSync } from "node:fs";
import { basename, dirname } from "node:path";
import { readRegisterFile as readFileSync } from "./file-reader.js";
import { mergeRegisterTicketResponse, readRegisterTicketResponse } from "./ticket-response.js";
import { warnDeprecated } from "../shared/deprecation.js";
import { inlineCodeAnglePlaceholders } from "../shared/text.js";
import { nowUtcTimestamp } from "./date.js";
import { CELL_NONE, type PjrItem } from "./item.js";
import type {
  RegisterCommandDependencies,
  RegisterMutationContext,
  RegisterMutationOptions,
  RegisterMutationResult,
} from "./command-types.js";
import { addOwnerMismatchOption, checkDecisionOwner } from "./owner-mismatch.js";
import { registerWorkTableIssueMessage, registerWorkTableIssues } from "./work-table.js";
import { applyWorkEdit, completeWorkEdit } from "./ticket-edit.js";

const ID_OPTION_DESCRIPTION =
  "Item ID (PJR-XXXX); repeat or separate with commas to record several items in one commit";

// `--id A --id B` と `--id A,B` のどちらでも複数の項目を受け取る（PJR-8AT2）。
export function collectRegisterIds(value: string, previous: string[] | undefined): string[] {
  const ids = value
    .split(",")
    .map((id) => id.trim())
    .filter((id) => id !== "");
  return [...(previous ?? []), ...ids];
}

export function uniqueRegisterIds(ids: readonly string[] | undefined): string[] {
  const list = ids ?? [];
  if (list.length === 0) throw new Error("--id requires at least one item ID");
  const seen = new Set<string>();
  const duplicates = list.filter((id) => (seen.has(id) ? true : (seen.add(id), false)));
  if (duplicates.length > 0) {
    throw new Error(
      `--id lists the same item more than once: ${[...new Set(duplicates)].join(", ")}`,
    );
  }
  return [...list];
}

type Mutation = (context: RegisterMutationContext) => RegisterMutationResult;

export function registerTransitionCommands(
  reg: Command,
  dependencies: RegisterCommandDependencies,
): void {
  const {
    addProjectOption,
    addRegisterCommitOptions,
    applyItemUpdate,
    assertRegisterItemCommitTargetsClean,
    assertTerminalOperationAllowed,
    loadItemForUpdate,
    parseRegisterTimestampOption,
    registerEventActor,
    runRegisterMutation,
    updateTicketStatusForItem,
  } = dependencies;

  // Every transition applies the same options to each listed item, so a batch is one mutation per
  // ID and the shared runner commits and pushes them together.
  const runForIds = async (
    command: string,
    opts: RegisterMutationOptions & { id?: string[] },
    mutateOne: (id: string) => Mutation,
  ): Promise<void> => {
    let mutations: Mutation[];
    try {
      mutations = uniqueRegisterIds(opts.id).map(mutateOne);
    } catch (error) {
      dependencies.printCommandError(error);
      return;
    }
    await runRegisterMutation(command, opts, mutations);
  };

  // --- close ---
  const closeCmd = reg.command("close").description("Set item status to done or decided");
  addProjectOption(closeCmd);
  closeCmd.requiredOption("--id <id>", ID_OPTION_DESCRIPTION, collectRegisterIds);
  closeCmd.option("--status <status>", "done or decided (auto from item type if omitted)");
  closeCmd.option("--conclusion <text>", "Conclusion or resolution summary");
  closeCmd.option(
    "--complete-work",
    "Mark all remaining work-table rows done in the same event and commit; preserves notes and still rejects unresolved _TODO_",
    false,
  );
  closeCmd.option(
    "--completed <datetime>",
    "Completion date-time (RFC 3339 with time zone; defaults to now in UTC)",
  );
  closeCmd.option("--by <actor>", "Actor recorded in the append-only register event");
  closeCmd.option("--reason <text>", "Reason recorded in the append-only register event");
  addOwnerMismatchOption(closeCmd);
  closeCmd.option("--dry-run", "Print change without writing", false);
  addRegisterCommitOptions(closeCmd);
  closeCmd.action(async (opts) => {
    await runForIds("close", opts, (id) => (context) => {
      const { paths } = context;
      const view = loadItemForUpdate(paths, id, "require-active");
      const item = view.item;
      assertTerminalOperationAllowed(item, "close");
      let work: ReturnType<typeof completeWorkEdit>;
      if (view.ticketPath) {
        const content = readFileSync(view.ticketPath, "utf8");
        work = opts.completeWork ? completeWorkEdit(content) : undefined;
        const completed = work ? applyWorkEdit(content, work, paths.locale).content : content;
        const issues = registerWorkTableIssues(completed, paths.locale);
        if (issues.length > 0) {
          throw new Error(
            `Cannot close ${item.id}: ${registerWorkTableIssueMessage(item.id, issues, paths.locale)}`,
          );
        }
      }
      assertRegisterItemCommitTargetsClean(context, view);

      const targetStatus =
        opts.status ?? (["decision", "question"].includes(item.type) ? "decided" : "done");
      if (targetStatus !== "done" && targetStatus !== "decided") {
        throw new Error(`--status must be "done" or "decided" for the close command`);
      }
      if (item.type === "note") {
        if (targetStatus !== "done") {
          throw new Error(`Cannot close ${item.id}: item type "note" only allows "done" for close`);
        }
        const conclusion = opts.conclusion?.trim();
        if (!conclusion || conclusion === CELL_NONE) {
          throw new Error(
            `Cannot close ${item.id}: --conclusion is required for item type "note". ` +
              `Describe where the note was moved or why it became obsolete.`,
          );
        }
      }

      const completedAt =
        parseRegisterTimestampOption(opts.completed, "completed", CELL_NONE) ?? nowUtcTimestamp();
      if (completedAt === CELL_NONE) {
        throw new Error(
          `Invalid completed: "${opts.completed}". A completion date-time is required`,
        );
      }

      const updated: PjrItem = {
        ...item,
        status: targetStatus,
        completedAt,
        ...(opts.conclusion !== undefined ? { conclusion: opts.conclusion } : {}),
      };
      const eventActor = registerEventActor(opts);
      const eventReason = checkDecisionOwner({
        paths,
        item: updated,
        opts,
        actor: eventActor,
        reason: opts.reason?.trim() || opts.conclusion?.trim() || `closed as ${targetStatus}`,
      });
      applyItemUpdate({
        paths,
        view,
        updated,
        dryRun: opts.dryRun,
        eventAction: "close",
        eventActor,
        eventReason,
        ...(work ? { ticketEdits: { work } } : {}),
      });
      updateTicketStatusForItem({ paths, item, targetStatus: "ready", dryRun: opts.dryRun });
      return {
        id: item.id,
        title: item.title,
        transition: {
          from: item.status,
          to: targetStatus,
          reason: opts.conclusion?.trim() || opts.reason?.trim(),
        },
      };
    });
  });

  // --- reject ---
  const rejectCmd = reg.command("reject").description("Set item status to rejected");
  addProjectOption(rejectCmd);
  rejectCmd.requiredOption("--id <id>", ID_OPTION_DESCRIPTION, collectRegisterIds);
  rejectCmd.option("--conclusion <text>", "Reason for rejection");
  rejectCmd.option(
    "--completed <datetime>",
    "Rejection date-time (RFC 3339 with time zone; defaults to now in UTC)",
  );
  rejectCmd.option("--by <actor>", "Actor recorded in the append-only register event");
  rejectCmd.option("--reason <text>", "Reason recorded in the append-only register event");
  rejectCmd.option("--dry-run", "Print change without writing", false);
  addRegisterCommitOptions(rejectCmd);
  rejectCmd.action(async (opts) => {
    await runForIds("reject", opts, (id) => (context) => {
      const { paths } = context;
      const view = loadItemForUpdate(paths, id, "require-active");
      const item = view.item;
      assertTerminalOperationAllowed(item, "reject");
      assertRegisterItemCommitTargetsClean(context, view);

      const completedAt =
        parseRegisterTimestampOption(opts.completed, "completed", CELL_NONE) ?? nowUtcTimestamp();
      if (completedAt === CELL_NONE) {
        throw new Error(
          `Invalid completed: "${opts.completed}". A rejection date-time is required`,
        );
      }

      const updated: PjrItem = {
        ...item,
        status: "rejected",
        completedAt,
        ...(opts.conclusion !== undefined ? { conclusion: opts.conclusion } : {}),
      };
      applyItemUpdate({
        paths,
        view,
        updated,
        dryRun: opts.dryRun,
        eventAction: "reject",
        eventActor: registerEventActor(opts),
        eventReason: opts.reason?.trim() || opts.conclusion?.trim() || "item rejected",
      });
      updateTicketStatusForItem({ paths, item, targetStatus: "deprecated", dryRun: opts.dryRun });
      return {
        id: item.id,
        title: item.title,
        transition: {
          from: item.status,
          to: "rejected",
          reason: opts.conclusion?.trim() || opts.reason?.trim(),
        },
      };
    });
  });

  // --- defer ---
  const deferCmd = reg.command("defer").description("Set item status to deferred");
  addProjectOption(deferCmd);
  deferCmd.requiredOption("--id <id>", ID_OPTION_DESCRIPTION, collectRegisterIds);
  deferCmd.option("--conclusion <text>", "Reason for deferral");
  deferCmd.option("--by <actor>", "Actor recorded in the append-only register event");
  deferCmd.option("--reason <text>", "Reason recorded in the append-only register event");
  deferCmd.option("--dry-run", "Print change without writing", false);
  addRegisterCommitOptions(deferCmd);
  deferCmd.action(async (opts) => {
    await runForIds("defer", opts, (id) => (context) => {
      const { paths } = context;
      const view = loadItemForUpdate(paths, id, "require-active");
      const item = view.item;
      assertTerminalOperationAllowed(item, "defer");
      assertRegisterItemCommitTargetsClean(context, view);

      const updated: PjrItem = {
        ...item,
        status: "deferred",
        ...(opts.conclusion !== undefined ? { conclusion: opts.conclusion } : {}),
      };
      applyItemUpdate({
        paths,
        view,
        updated,
        dryRun: opts.dryRun,
        eventAction: "defer",
        eventActor: registerEventActor(opts),
        eventReason: opts.reason?.trim() || opts.conclusion?.trim() || "item deferred",
      });
      return {
        id: item.id,
        title: item.title,
        transition: {
          from: item.status,
          to: "deferred",
          reason: opts.conclusion?.trim() || opts.reason?.trim(),
        },
      };
    });
  });

  // --- reopen ---
  const reopenCmd = reg.command("reopen").description("Reopen a terminal-status item");
  addProjectOption(reopenCmd);
  reopenCmd.requiredOption("--id <id>", ID_OPTION_DESCRIPTION, collectRegisterIds);
  reopenCmd.option(
    "--status <status>",
    "Target status: open | in-progress | waiting | review",
    "open",
  );
  reopenCmd.option("--by <actor>", "Actor recorded in the append-only register event");
  reopenCmd.option("--reason <text>", "Reason recorded in the append-only register event");
  reopenCmd.option("--dry-run", "Print change without writing", false);
  addRegisterCommitOptions(reopenCmd);
  reopenCmd.action(async (opts) => {
    await runForIds("reopen", opts, (id) => (context) => {
      const { paths } = context;
      const view = loadItemForUpdate(paths, id, "require-terminal");
      const item = view.item;
      assertRegisterItemCommitTargetsClean(context, view);

      const validReopenStatuses = ["open", "in-progress", "waiting", "review"];
      if (!validReopenStatuses.includes(opts.status)) {
        throw new Error(`--status must be one of: ${validReopenStatuses.join(", ")}`);
      }

      const updated: PjrItem = { ...item, status: opts.status, completedAt: CELL_NONE };
      applyItemUpdate({
        paths,
        view,
        updated,
        dryRun: opts.dryRun,
        eventAction: "reopen",
        eventActor: registerEventActor(opts),
        eventReason: opts.reason?.trim() || `reopened as ${opts.status}`,
      });
      return {
        id: item.id,
        title: item.title,
        transition: { from: item.status, to: opts.status, reason: opts.reason?.trim() },
      };
    });
  });

  // --- start ---
  const startCmd = reg.command("start").description("Set item status to in-progress");
  addProjectOption(startCmd);
  startCmd.requiredOption("--id <id>", ID_OPTION_DESCRIPTION, collectRegisterIds);
  startCmd.option("--by <actor>", "Actor recorded in the append-only register event");
  startCmd.option("--reason <text>", "Reason recorded in the append-only register event");
  startCmd.option("--dry-run", "Print change without writing", false);
  addRegisterCommitOptions(startCmd);
  startCmd.action(async (opts) => {
    await runForIds("start", opts, (id) => (context) => {
      const { paths } = context;
      const view = loadItemForUpdate(paths, id, "require-active");
      const item = view.item;
      assertRegisterItemCommitTargetsClean(context, view);
      const updated: PjrItem = { ...item, status: "in-progress" };
      applyItemUpdate({
        paths,
        view,
        updated,
        dryRun: opts.dryRun,
        eventAction: "start",
        eventActor: registerEventActor(opts),
        eventReason: opts.reason?.trim() || "work started",
      });
      return {
        id: item.id,
        title: item.title,
        transition: { from: item.status, to: "in-progress", reason: opts.reason?.trim() },
      };
    });
  });

  // --- wait ---
  const waitCmd = reg.command("wait").description("Set item status to waiting");
  addProjectOption(waitCmd);
  waitCmd.requiredOption("--id <id>", ID_OPTION_DESCRIPTION, collectRegisterIds);
  waitCmd.option("--reason <text>", "Reason for waiting");
  waitCmd.option("--conclusion <text>", "Deprecated alias for --reason");
  waitCmd.option("--by <actor>", "Actor recorded in the append-only register event");
  waitCmd.option("--dry-run", "Print change without writing", false);
  addRegisterCommitOptions(waitCmd);
  waitCmd.action(async (opts) => {
    if (opts.conclusion !== undefined) {
      warnDeprecated(
        "register wait --conclusion",
        'Use --reason instead (e.g. `specdojo register wait --id PJR-XXXX --reason "<text>"`).',
      );
    }
    await runForIds("wait", opts, (id) => (context) => {
      if (opts.reason !== undefined && opts.conclusion !== undefined) {
        throw new Error("Specify only one of --reason or --conclusion");
      }
      const { paths } = context;
      const view = loadItemForUpdate(paths, id, "require-active");
      const item = view.item;
      assertRegisterItemCommitTargetsClean(context, view);
      const reason = (opts.reason ?? opts.conclusion)?.trim();
      if (reason !== undefined && reason === "") {
        throw new Error("Waiting reason must not be empty");
      }
      const updated: PjrItem = { ...item, status: "waiting" };
      applyItemUpdate({
        paths,
        view,
        updated,
        dryRun: opts.dryRun,
        ...(reason !== undefined
          ? { fieldUpdates: { block_reason: inlineCodeAnglePlaceholders(reason) } }
          : {}),
        eventAction: "wait",
        eventActor: registerEventActor(opts),
        eventReason: reason || "item waiting",
      });
      return {
        id: item.id,
        title: item.title,
        transition: { from: item.status, to: "waiting", reason },
      };
    });
  });

  // --- review ---
  const reviewCmd = reg.command("review").description("Set item status to review");
  addProjectOption(reviewCmd);
  reviewCmd.requiredOption("--id <id>", ID_OPTION_DESCRIPTION, collectRegisterIds);
  reviewCmd.option("--by <actor>", "Actor recorded in the append-only register event");
  reviewCmd.option("--reason <text>", "Reason recorded in the append-only register event");
  reviewCmd.option("--dry-run", "Print change without writing", false);
  // PJR-797D: `exec run --register` が、executor の対応結果の転記と review への遷移を 1 件の commit に
  // まとめるための受け口。利用者向けの操作ではないため help には出さない。
  reviewCmd.addOption(
    new Option(
      "--response-file <path>",
      "Merge an executor's pending ticket edit into the ticket in the same commit",
    ).hideHelp(),
  );
  reviewCmd.addOption(
    new Option("--skip-if-review", "Record no transition when the item is already in review")
      .default(false)
      .hideHelp(),
  );
  addRegisterCommitOptions(reviewCmd);
  reviewCmd.action(async (opts) => {
    await runForIds("review", opts, (id) => (context) => {
      const { paths } = context;
      const view = loadItemForUpdate(paths, id, "require-active");
      const item = view.item;
      assertRegisterItemCommitTargetsClean(context, view);
      const response =
        opts.responseFile && !opts.dryRun
          ? readRegisterTicketResponse(opts.responseFile)
          : undefined;
      if (response && view.ticketPath) {
        if (basename(response.path) !== basename(view.ticketPath)) {
          throw new Error(
            `--response-file holds a response for ${response.path}, not for ${item.id}`,
          );
        }
        const current = readFileSync(view.ticketPath, "utf8");
        const merged = mergeRegisterTicketResponse(dirname(view.ticketPath), current, response);
        if (merged !== current) {
          writeFileSync(view.ticketPath, merged, "utf8");
          process.stdout.write(`Updated: ${view.ticketPath} (${item.id} response)\n`);
        }
      }
      // 遷移の commit の後で止まった run の再開では、同じ遷移を二重に記録しない。
      if (opts.skipIfReview && item.status === "review") {
        process.stdout.write(`Unchanged: ${item.id} is already in review\n`);
        return { id: item.id, title: item.title };
      }
      const updated: PjrItem = { ...item, status: "review" };
      applyItemUpdate({
        paths,
        view,
        updated,
        dryRun: opts.dryRun,
        eventAction: "review",
        eventActor: registerEventActor(opts),
        eventReason: opts.reason?.trim() || "ready for review",
      });
      return {
        id: item.id,
        title: item.title,
        transition: { from: item.status, to: "review", reason: opts.reason?.trim() },
      };
    });
  });
}
