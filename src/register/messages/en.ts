import type { TranslatedMessages } from "../../shared/messages.js";
import type { ja } from "./ja.js";

export const en = {
  "common.none": "None",
  "common.listSeparator": ", ",

  "column.type": "Type",
  "column.status": "State",
  "column.title": "Title",
  "column.priority": "Priority",
  "column.owner": "Owner",
  "column.registered": "Registered date",
  "column.sourceItem": "Source item",
  "column.derivedItem": "Derived item",
  "column.predecessor": "Predecessor",
  "column.successor": "Successor",
  "column.origin": "Origin",
  "column.childItem": "Child item",

  "epic.summary": "track: {track} / State: {status}",
  "epic.noChildren": "No child items",

  "triage.entry": "Triage ({date}, {by}): {body}",
  "triage.sentenceSeparator": ". ",
  "triage.priority": "Proposed priority: {proposal} (currently {current})",
  "triage.reason": "Reason: {note}",
  "triage.created": "Items added: {items}",
  "triage.createdItem": "{id} ({type})",
  "triage.only": "Triaged only",

  "origin.repository": "Recording {name} as the name of the origin repository.",
  "origin.repositoryFromDirectory":
    "Recording {name} (the directory name) as the name of the origin repository. To record another name, set repository_name in .specdojo/specdojo.config.json.",

  "execSettings.missing":
    "Settings for running agents are missing: {files}. Before leaving work to an agent, create them with `{command}`.",

  "owner.mismatch":
    "The owner role of {id} is {owner}, but {actor} given by --by has the roles {roles}. The record is not stopped. If this is intended, add {flag} to silence this warning and note it in the event reason.",
  "owner.noRoles": "(none)",

  "work.section": "Work items",
  "work.noReason": '{row} is "{state}" without a reason in Notes',
  "work.mismatch":
    "the Work items table of {id} does not match the work done: {issues}. Set each row to done, or write why it remains in Notes.",

  "push.scopeHeading":
    "Some commits contain files outside the scope of {branch} (<commit>: <path>):",
  "push.scopeFix": "How to fix: {branch} may contain only files under {scope}.",
  "push.scopeSeparator": " and ",
  "push.scopeFixDetail":
    "Take those files out of the commits (split them with git rebase -i), and bring them into develop through a feature branch and a PR.",
  "push.shapeHeading":
    "Some tickets or events have an invalid shape (<file>: <detail> under {path}/):",
  "push.shapeFix":
    "How to fix: do not edit tickets by hand; make the transition with `specdojo register update|start|...` so that the event is appended again.",
  "push.shapeFixDetail":
    "When an event is missing or does not match, align events/pjr-XXXX.yaml of that PJR-ID with item_status in the ticket.",

  "commit.start": "started: {title}",
  "commit.review": "ready for review: {title}",
  "commit.wait": "on hold: {title}",
  "commit.close": "closed: {title}",
  "commit.decide": "decided: {title}",
  "commit.reject": "rejected: {title}",
  "commit.defer": "deferred: {title}",
  "commit.reopen": "reopened: {title}",
  "commit.runReview": "ran, ready for review: {title}",
  "commit.runWait": "run stopped: {title}",

  "commit.update": "updated {changes}: {title}",
  "commit.nameSeparator": ", ",
  "commit.moreNames": "{names} and {count} more",
  "commit.field.id": "topic",
  "commit.field.status": "status",
  "commit.field.title": "title",
  "commit.field.description": "Overview",
  "commit.field.input": "Inputs",
  "commit.field.type": "type",
  "commit.field.track": "track",
  "commit.field.domains": "domains",
  "commit.field.priority": "priority",
  "commit.field.difficulty": "difficulty",
  "commit.field.owner": "owner",
  "commit.field.registered": "registered date",
  "commit.field.start_on": "start date",
  "commit.field.due": "due date",
  "commit.field.completed": "completed date",
  "commit.field.conclusion": "conclusion",
  "commit.field.block_reason": "waiting reason",
  "commit.field.approach": "approach",
  "commit.field.targets": "targets",
  "commit.field.sources": "sources",
  "commit.field.target_path": "target path",
  "commit.field.target_rulebook": "rulebook",
  "commit.field.derived_from": "source items",
  "commit.field.depends_on": "dependencies",
  "commit.field.autopilot": "night approval",
  "commit.field.commit_type": "commit type",
  "commit.field.commit_scope": "commit scope",
  "commit.field.read_only": "read-only",

  "option.section":
    "Name of the ticket section to replace (without heading numbers, e.g., 'Done criteria'; repeatable, paired in order)",
  "option.workRow": "Update the row with this No in the Work items table",
  "option.workAdd": "Add a row with this title to the Work items table",
  "option.workTitle": "New Work cell for --work-row",
  "option.workOwner": "New Owner cell for --work-row, or owner of --work-add",
  "option.workStatus": "New State cell for --work-row, or state of --work-add (default open)",
  "option.workMemo": "New Notes cell for --work-row, or memo of --work-add (default -)",
} as const satisfies TranslatedMessages<typeof ja>;
