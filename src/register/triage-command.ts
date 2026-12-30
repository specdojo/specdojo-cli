// `register triage`: 受信箱の項目に仕分けを記録する（PJR-H9JD）。個票の「入力」へ仕分けの
// 1 行（優先度の案・理由・起票した question / handoff）を足し、`triage` event を残す。
// 状態・priority・autopilot は変えない。二重の仕分けと受信箱に無い項目は拒否する。
import type { Command } from "commander";
import { basename } from "node:path";
import { readRegisterFile as readFileSync } from "./file-reader.js";
import { atomicWriteFile, prepareRegisterEventFile } from "./core.js";
import type { RegisterCommandDependencies } from "./command-types.js";
import { buildRegisterEvent } from "./events.js";
import { applyRegisterTriage, readRegisterItemEvents } from "./inbox.js";
import { PJR_ID_RE, VALID_PRIORITIES } from "./item.js";
import { todayInTimeZone } from "./date.js";
import { writeDerivedViews } from "./views.js";

function collect(value: string, previous: string[] | undefined): string[] {
  return [...(previous ?? []), value];
}

// `--created PJR-XXXX:question` の形で、仕分けで起票した項目を受け取る。
export function parseTriageCreated(values: readonly string[] | undefined): {
  id: string;
  type: string;
}[] {
  return (values ?? []).map((value) => {
    const match = /^(PJR-[0-9A-Z]{4}):(question|handoff)$/.exec(value.trim());
    if (!match) {
      throw new Error(
        `Invalid --created: "${value}". Use <PJR-ID>:question or <PJR-ID>:handoff (triage creates only these types).`,
      );
    }
    return { id: match[1]!, type: match[2]! };
  });
}

export function registerTriageCommand(
  reg: Command,
  dependencies: RegisterCommandDependencies,
): void {
  const {
    addProjectOption,
    addRegisterCommitOptions,
    assertRegisterItemCommitTargetsClean,
    loadItemForUpdate,
    registerEventActor,
    runRegisterMutation,
  } = dependencies;

  const cmd = reg
    .command("triage")
    .description(
      "Record the triage of an inbox item (an open item from another project): a priority proposal, a note, and created question/handoff items",
    );
  addProjectOption(cmd);
  cmd.requiredOption("--id <id>", "Inbox item to triage (PJR-XXXX)");
  cmd.requiredOption("--note <text>", "Why the item was triaged this way");
  cmd.option(
    "--priority-proposal <priority>",
    `Proposed priority written to the ticket input: ${VALID_PRIORITIES.join(" | ")} (the priority field is not changed)`,
  );
  cmd.option(
    "--created <id:type>",
    "Item created by this triage, as <PJR-ID>:question or <PJR-ID>:handoff (repeatable)",
    collect,
  );
  cmd.option("--by <actor>", "Actor recorded in the append-only register event");
  cmd.option("--dry-run", "Print the ticket input line without writing", false);
  addRegisterCommitOptions(cmd);
  cmd.action(async (opts) => {
    let created: { id: string; type: string }[];
    try {
      if (!PJR_ID_RE.test(opts.id)) throw new Error(`Invalid ID: "${opts.id}"`);
      created = parseTriageCreated(opts.created);
    } catch (error) {
      dependencies.printCommandError(error);
      return;
    }
    await runRegisterMutation("triage", opts, (context) => {
      const { paths } = context;
      const view = loadItemForUpdate(paths, opts.id);
      const ticketPath = view.ticketPath!;
      const actor = registerEventActor(opts);
      const beforeContent = readFileSync(ticketPath, "utf8");
      const content = applyRegisterTriage({
        paths,
        view,
        events: readRegisterItemEvents(paths, view.id),
        content: beforeContent,
        record: {
          date: todayInTimeZone(paths.registerDateTimeZone),
          by: actor,
          currentPriority: view.item.priority,
          ...(opts.priorityProposal !== undefined
            ? { priorityProposal: String(opts.priorityProposal).trim() }
            : {}),
          note: opts.note,
          created,
        },
      });
      if (opts.dryRun) {
        process.stdout.write(`Would triage ${view.id} in ${ticketPath}\n`);
        return { id: view.id, title: view.item.title };
      }
      const event = buildRegisterEvent({
        beforeContent,
        afterContent: content,
        filename: basename(ticketPath),
        timeZone: paths.registerDateTimeZone,
        action: "triage",
        actor,
        reason: `inbox triage: ${String(opts.note).trim().replace(/\s+/g, " ")}`,
      });
      if (!event) throw new Error(`Triage of ${view.id} did not change the ticket.`);
      assertRegisterItemCommitTargetsClean(context, view);
      const eventWrite = prepareRegisterEventFile(paths.projectRegisterPath, view.id, event);
      atomicWriteFile(ticketPath, content);
      atomicWriteFile(eventWrite.path, eventWrite.content);
      process.stdout.write(`Triaged: ${ticketPath} (${view.id})\n`);
      process.stdout.write(`Updated: ${eventWrite.path}\n`);
      for (const written of writeDerivedViews(paths, "all")) {
        process.stdout.write(`Generated: ${written.path}\n`);
      }
      return { id: view.id, title: view.item.title };
    });
  });
}
