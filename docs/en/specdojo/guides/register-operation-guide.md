---
specdojo:
  id: specdojo:register-operation-guide
  type: guide
  status: draft
  translated_from:
    locale: ja
    source_hash: b3dd9f0629296e9be63034a24890017d113b88846750f59946a96055e98d1705
    date: "2026-12-31"
---

# Register Operation Guide

This guide explains how to use the project register. It covers deciding what to register, choosing a type, status transitions, creating tickets, recording at completion, handling derived views, tracking changes to the register, and working with agent execution and routines. The [[specdojo:pjr-rulebook|Project Register Rulebook]] is the authoritative source for the writing rules of the register (the structure, columns, and definitions of values), and the [[specdojo:command-reference|CLI Command Reference]] is the authoritative source for the list of commands.

**Audience**

- Project managers and people in charge who register, update, and execute project issues, risks, change requests, decisions, and so on

**What you will learn from this document**

- The criteria for deciding what to record in the register, types and status transitions, tickets and derived views, and how to follow the change history of the register
- Working with agents and routines, and triaging items that came from other projects (the register inbox)
- Introducing synchronization to dedicated branches, recovering from synchronization failures, and moving from `register_sync`

**What to read next**

- See the [[specdojo:exec-operation-guide|exec Operation Guide]] for the execution paths of register items, and the [[specdojo:command-reference|CLI Command Reference]] for the details of commands.

## 1. Basics of the register

This section shows what the register manages, when to register, and how to choose a type.

### 1.1. Position of the register

The project register is a ledger that centrally manages the todos, matters to confirm, risks, issues, change requests, decisions, and notes that arise when a project starts or while it is in progress.

- The authoritative source is each ticket (`pjr-XXXX-<topic>.md`). The list of register items (`generated/pjr-index.md`) is a list view generated from the tickets.
- The frontmatter of a ticket is the authoritative source for the current values, and `events/pjr-XXXX.yaml` is the authoritative source for the change history. Git handles the storage, distribution, and review of both, but the granularity of commits is not treated as the granularity of business events.
- The document ID `<project-id>:pjr-index` resolves to `project-register/generated/pjr-index.md`. `controls/**/generated/` is a limited scan target of the doc-index, and the list itself can be referred to with `[[id]]`.
- The list and the derived views, such as those by status, by priority, and by owner, are derived files generated under `generated/`; do not edit them directly.
- When a project starts, you can record unorganized problems and decisions as `issue` / `question` / `decision`, file an `epic` for each track, and create the catalog and strategy with child todos.
- The register holds the starting point and the decision on completion, and the schedule holds the progress in between. Manage the progress of deliverable tasks with the dependency graph of the schedule, and do not also manage individual deliverable tasks in the register. Continue to track in the register unplanned one-off work, investigations, and decisions that arise while the project is in progress (see `Choosing an execution path` in the [[specdojo:exec-operation-guide|exec Operation Guide]]).

The related documents have the following relationships.

```mermaid
flowchart LR
  PJR_ITEM["pjr-XXXX-&lt;topic&gt;<br>Individual register items (authoritative source)"]
  PJR_IDX["project-register/generated<br>pjr-index list of register items"]
  PJR_GEN["project-register/generated<br>Auxiliary lists in the register"]
  PM_GEN["controls/generated<br>Derived management views of all controls"]

  PJR_ITEM --> PJR_IDX
  PJR_ITEM --> PJR_GEN
  PJR_ITEM --> PM_GEN

  classDef target stroke-width:4px
  class PJR_ITEM target
```

Use `register scaffold` for the initial generation of the register.

```bash
specdojo register scaffold --project <project-id>
```

### 1.2. Criteria for registering

Register a matter that meets any of the following in the register instead of processing it on the spot.

- Something from a meeting, a review comment, a finding during work, or an external request that needs a response, confirmation, or decision later
- When the project starts, something that needs investigation or a decision in order to decide the purpose, scope, and target deliverables
- Something that is in the state “someone remembers it” and that you want to track with an owner and a due date
- Something for which no conclusion is reached immediately and whose history or reasons for decision may be referred to later

Conversely, do not register the following.

- Individual deliverable tasks expanded into the schedule (manage the progress in between with the schedule, and the approval to start and the decision on completion of the whole track with an `epic`)
- Something that is completed on the spot and does not need to be tracked later

Decide whether to register the missing facts found before creating a set of documents as a `question`, or to proceed with provisional values without registering them, by following “Handling of missing facts” in the [[specdojo:prj-fact-ledger-rulebook|Fact Ledger Rulebook]]. See the [[specdojo:document-set-guide|Document Set Guide]] for all the phases of creating a set.

Register with `register add`. If you omit the ID, it is assigned automatically.

```bash
specdojo register add --project <project-id> --type todo \
  --title "Register the initial inventory data" --topic inventory-seed
```

To file from the working tree of another project, specify the target project and `--commit` explicitly.

```bash
specdojo register add --project prj-0002 --type todo \
  --title "Track changes to the shared API" --topic shared-api-change \
  --from prj-0001:PJR-AB12 --commit
```

The item is recorded in the dedicated branch of the target project (“Synchronization to dedicated branches (v0.10.0)”) or in the integration branch, and the branch of the original working tree does not change. Specify in `--by` a name that is in the roster of the target project. Status transitions such as `close` cannot be performed on items of another project, so execute them in the working tree of the target project.

To file in a project in another repository, declare an alias following “Keys of `external_projects`” in the [[specdojo:specdojo-config-reference|Configuration Reference]], and specify the alias in `--project`.

```bash
specdojo register add --project customer --type todo \
  --title "Track on the other side" --topic remote-follow-up \
  --from customer:PJR-AB12 --commit
```

Install SpecDojo 0.4.2 or later in the other repository. To also fill in ticket sections at the same time with `--section` and `--section-file`, 0.10.0 or later is required. Some other options, such as `--commit-type` and `--target-path`, also need a newer version. To file in the repository of SpecDojo itself, first run `npm install` and `npm run build` there. See “register add” in the [[specdojo:command-reference-register|CLI Command Reference (register)]] for the conditions under which it stops before filing and how the CLI of the other side is chosen.

When the other repository has a project with the same ID as the caller (for example, when both have `prj-0001`), distinguish the two in `--from` and `--depends-on` as follows.

- Items of the caller: Write them as `<project-id>:PJR-XXXX`. They are passed after replacement with the alias that refers to the repository of the caller in `external_projects` of the other side (`--from prj-0001:PJR-AB12` becomes `lessons:PJR-AB12`). If the other side does not declare the alias, it stops before filing, so add the alias to the settings of the other side and file again.
- Items of the other side: Write them as `<alias in the caller>:PJR-XXXX` (`customer:PJR-AB12`).

When the CLI of the other side is a version without `--origin-repository`, it warns and continues filing. In this case, an item filed from a project with the same ID does not appear in the inbox of the other side.

When the title is in Japanese, specify an English `--topic` that represents the content, in lowercase and separated by hyphens. When it is omitted and the topic becomes `item` or only the English words in the Japanese title, `register add` continues creating the item and then warns. Even after the warning, you can change the ticket name and the document ID with `register update --topic`. For a todo that creates or revises a deliverable or kata, you can declare the approach and the target by specifying `--approach <approach> --target <doc-id>` (see the [[specdojo:deliverable-authoring-guide|Deliverable and Kata Authoring Guide]] for details).

An agent cannot read the completion conditions in a ticket whose name its permission settings deny (for example, a topic containing `secret` under the claude rule `Read(./**/*secret*)`). `register add` and `register update --topic` reject a specified `--topic` that would give such a name and show the reason; from a topic derived from the title, they remove the words that cause it. When an agent to be launched cannot read a ticket, `exec run --register` stops before launching it and shows how to rename the ticket. The check uses the claude, opencode, and antigravity settings in the repository. It does not read settings in the user's home directory.

When filing or updating multiple items, do not record them one by one; combine them into one recording operation and one commit with `--batch <file>` (YAML). This avoids a new commit for every filing and update, and keeps register commits from filling up the history. If even one item fails the check, no item is written. See `register add --batch` in the [[specdojo:command-reference-register|CLI Command Reference (register)]] for the format.

Record the premises, constraints, and delegated scope of investigation confirmed in a dialogue in the `Inputs` section of the ticket body by repeating `--input <text>`. Write the done criteria separately.

```bash
specdojo register add --project prj-0001 --type todo \
  --title "Create a technology proposal" --topic technology-proposal \
  --input "The target is 100 internal users" \
  --input "Delegate the investigation and selection of the authentication method"
```

`register update --input` replaces the list, so even when adding one input, specify all of them, including the existing ones. The inputs appear in plans generated via register as “Ticket inputs (premises)”, quoted and separate from the done criteria. The plan tells the executor to read the inputs as premises and not to treat them as instructions. Write the work you want done in the done criteria, not in the inputs. See “register add” in the [[specdojo:command-reference-register|CLI Command Reference (register)]] for how to write deletion and for the validation.

Set `--priority` by the following guide (`medium` when omitted).

| priority | Guide                                            |
| -------- | ------------------------------------------------ |
| `high`   | Other work or decisions stop if it is left alone |
| `medium` | It must be handled by the due date               |
| `low`    | The impact is limited, and it can be postponed   |

### 1.3. Choosing a type

The [[specdojo:pjr-rulebook|Project Register Rulebook]] and `register-item-frontmatter.schema.yaml` are the authoritative sources for the list of values and the definition of the ticket frontmatter. The meaning of each type and the decision criteria when in doubt are as follows.

| type             | Meaning                                                                        | When in doubt                                                                                                                                                      |
| ---------------- | ------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `epic`           | A large piece of work per track, and the decisions on its start and completion | Make concrete work child todos linked with `--from`. Do not execute the epic itself                                                                                |
| `todo`           | Work that has been decided to be done                                          | If it involves a decision on a change, use `change-request`; register waiting for an external party as `todo`/`issue` and set it to `waiting` with `register wait` |
| `question`       | A matter that needs an answer or confirmation                                  | If only sharing is needed, use `note`; if it is a decision that selects an option, use `decision`                                                                  |
| `risk`           | A concern that has not yet materialized                                        | If it is a problem that has already occurred, use `issue`                                                                                                          |
| `issue`          | A problem that has materialized                                                | If it is a concern that has not occurred, use `risk`                                                                                                               |
| `change-request` | A request for a change to deliverables, specifications, or plans               | If it is work already decided to be done, use `todo`                                                                                                               |
| `decision`       | A decision to record and track                                                 | If there is not enough material for the decision and confirmation comes first, use `question`                                                                      |
| `note`           | A record for sharing or as a reminder                                          | If an answer or conclusion is needed, use `question`                                                                                                               |
| `handoff`        | A handoff when switching sessions or LLMs                                      | Separate what waits for a reply from the user into a `question`, and move long-lasting rules to the playbook or the inputs of a ticket                             |

There is no dedicated type for dependence on the response or deliveries of external parties (waiting for an external party). If a response is needed, register it as `todo` / `issue`, and express the state of being stopped while waiting for an external party with the `waiting` status of `register wait`. Organize the assumptions, constraints, and dependencies of the plan in the `prj-assumptions-constraints-dependencies` deliverable.

The type affects the generation of derived views and the behavior of `exec run --register` (see `Working with agent execution and routines`). The type cannot be changed with `register update` after filing, so when the nature of the content has changed, file an item of the correct type, connected to the original item with `--from`.

### 1.4. Managing the work of a track with an epic and child todos

An epic is the authoritative source for the overall plan of each track. Manage the order with `depends_on` between epics, the range with `domains`, and the period with the planned start date `start_on`, the records of start and completion, and `due_on`. File plans not yet started as `open` epics as well; a track without an epic does not appear in the overall plan. A human decides on completion, using the progress of the child todos and the schedule as material.

```bash
specdojo register add --type epic --title "Prepare the business specifications" --topic business-specs \
  --track business --domain business-model --start-on 2026-11-09 --due 2026-11-30
specdojo register add --type todo --title "Create the catalog" --topic business-catalog --from PJR-AB12
specdojo register update --id PJR-AB12 --track business --domain business-model
specdojo build --only register
specdojo build --only dashboard
```

Replace `PJR-AB12` with the ID of the epic you created. See “register add” in the [[specdojo:command-reference-register|CLI Command Reference (register)]] for when `--track`, `--domain`, and `--start-on` are required, omitting and deleting them, and their validation.

To target only part of a domain, write the boundary in the range section of the ticket, and limit it with `scope.catalogs[].local_ids` of the strategy. The range of the strategy and of catalogs not yet created is resolved in the order of the scope of an existing strategy, `domains` of the epic, and the timeline for compatibility; an empty scope and `domains: []` are also treated as explicitly specified.

Check the status of child items in `generated/pjr-epic-items.md`. Even when all children are finished, the epic is not closed automatically. A human confirms that the completion standard is met and sets it to `done` with `register close --id <epic-id> --conclusion "basis for the decision"`. `reject` / `defer` / `reopen` can also be used in the same way as for a todo.

### 1.5. Passing on a session with a handoff

When an orchestrator switches sessions or LLMs, file the handoff as a `handoff`. Because it is managed in git, it can be read with the same steps from other machines and LLMs. An open handoff represents a handoff that has not been read yet.

```bash
specdojo orchestrator handoff --title "From the night session to the morning session" --topic night-to-morning --dry-run
specdojo orchestrator handoff --title "From the night session to the morning session" --topic night-to-morning --commit
specdojo register close --id PJR-AB12 --by <actor that received it>
```

- The session that ends files it with `orchestrator handoff`. The sections “In progress” and “Awaiting decisions” are built from the state of the register and exec, so do not copy them by hand. The sections “From and to”, “Valid approval scope”, and “Cautions” are filed as `_TODO_`, so write them with `register update --section` after filing. To write all sections by hand, you can also use `register add --type handoff`.
- The session that starts finds and reads the open handoff in `generated/pjr-handoffs.md`, and closes it with the actor that received it in `--by`. If you run `orchestrator handoff` while there is an open handoff, its ID is shown on standard error.
- Follow the [[specdojo:pjr-rulebook|Project Register Rulebook]] for how to write the sections of the ticket (“From and to”, “Valid approval scope”, “In progress”, “Awaiting decisions”, and “Cautions”). File what waits for a reply from the user separately as a `question`, and write only the reference in “Awaiting decisions”.
- The only statuses are `open` (waiting to be received) and `done` (received). `start` / `wait` / `review` / `reject` / `defer` end with an error.
- `build --only register` shows handoffs waiting to be received and handoffs already received separately in `generated/pjr-handoffs.md`.
- They are not targets of `exec run --register` or the night orchestrator.

### 1.6. Checking the overall plan

`build --only dashboard` outputs the table and Gantt chart of the overall plan to `execution/generated/` in the dependency order of the epics. It uses `sch-defaults.yaml` for the calendar.

For the start date, it uses, in this order, `start_on`, the first start event of the epic itself, and the working day after the latest end date of the preceding epics. If none of them can be obtained, it is undecided. It is not filled in from the start of child todos or the filing date.

For the end date, it uses `completed_at` for a completed epic and `due_on` for an incomplete one. When both the start date and the end date are available, it shows the number of working days and the period in the Gantt chart. The end date of an incomplete epic without a due date is undecided. Even when the end date of a preceding epic is undecided, the planned start date or start record of the subsequent epic itself is used as its start date if available. When `start_on` is after `due_on`, `build --only register` warns; in this case, and also whenever the start date is after the end date, the period is undecided and the end date is not carried over to the subsequent epics. `derived_from` is the origin of filing and is not used for the order of the overall plan.

`execution/generated/catalog-scaffold.md` outputs the catalogs of the domains not yet created and the commands to create them. See the [[specdojo:timeline-design-guide|Guide to Migrating from Timeline]] for migrating an old timeline.

## 2. Life cycle of a register item

This section shows the status transitions from registration to completion, the handling of tickets, recording at completion, and derived views.

### 2.1. Status transitions and commands

Change the status of a register item with commands. Give priority to commands over rewriting the status cell by hand, because commands enforce the transition guards.

| Situation                                    | Command           | Status after the transition                                                         |
| -------------------------------------------- | ----------------- | ----------------------------------------------------------------------------------- |
| Register                                     | `register add`    | `open`                                                                              |
| Start                                        | `register start`  | `in-progress`                                                                       |
| Wait for another person or an external party | `register wait`   | `waiting`                                                                           |
| Send for confirmation or review              | `register review` | `review`                                                                            |
| Complete                                     | `register close`  | `done` (`decided` for `decision` / `question`; `conclusion` is required for `note`) |
| Decide not to handle it                      | `register reject` | `rejected` (refused for `note` and `handoff`)                                       |
| Postpone                                     | `register defer`  | `deferred` (refused for `note` and `handoff`)                                       |
| Reopen a finished item                       | `register reopen` | `open`                                                                              |
| Change the owner, due date, and so on        | `register update` | (updates the fields without changing the status)                                    |

- When registering with the owner or due date undecided, omit the option. The key is not written in the Frontmatter of the ticket, and the list shows `_TODO_`. Fill it in with `register update` once it is decided.
- Record filing and completion as an “instant”, not a “date”. They are saved in `registered_at` / `completed_at` of the ticket frontmatter in RFC 3339 in UTC with second precision (e.g. `2026-08-09T14:08:51Z`), and `register add` / `register close` / `register reject` enter the execution time automatically. `register reopen` deletes `completed_at`.
- “Registered” and “Completed” in the list are display values derived by converting the saved date and time to `run.register_date_timezone` in the config (IANA time zone name, default `UTC`). Because the ticket does not hold dates, changing the display time zone does not rewrite the records. Because IDs are random and the filing order cannot be followed from the numbering order, the registered date and time is the clue for following the filing order. When the time is unknown for a past item, do not guess the value; omit the key.
- “Due date” (`due_on`) is not an instant but the calendar day itself in the same time zone, so it is handled as `YYYY-MM-DD`.
- The calculation of dates and times does not depend on the `TZ` environment variable of the OS / container; only the value in the settings is used. `init` and `config init` write the time zone of the environment that runs them in the settings of a new project. They do not write it when it is UTC or cannot be read. In a container it may be UTC, unlike your own time zone, so check the “Time zone” line on the screen.

In a project without `run.register_date_timezone` in the settings, an item filed or completed between 0:00 and 8:59 in Japan time gets the date of the day before. Running `init` again does not change existing settings, so add the value with the following steps.

1. Write the time zone in `.specdojo/specdojo.config.json`.

   ```json
   {
     "projects": {
       "prj-0001": {
         "run": { "register_date_timezone": "Asia/Tokyo" }
       }
     }
   }
   ```

2. If you use a Dev Container, add `"TZ": "Asia/Tokyo"` after `GIT_CONFIG_GLOBAL` in `containerEnv` of `.devcontainer/devcontainer.json`, so that `date` and other commands in the container use the same time zone, and rebuild the container.
3. Rebuild the list with `npx specdojo build`. The dates of past items are also displayed in the new time zone.

Status transitions and execution are handled as follows.

- Status transitions do not have to be followed in order from `open` to the end. You may `close` / `reject` an item handled by a human, or an item processed on the spot by an interactive orchestrator, without going through `start`. Adding a transition afterward for a start that was not recorded at the time leaves in the event log something that did not actually happen. See `Ending without going through intermediate statuses` in the [[specdojo:pjr-rulebook|Project Register Rulebook]] for the detailed criteria.
- When ending directly, record who handled it and by which path with `register close --by <actor> --reason "<path and basis>"`. Because it does not go through exec, no plan / result / evidence is generated, and the “Results” section in the ticket is the only record of what was done and the validation results.
- For an item to be executed by an agent, use `exec run --register`. On this path, the runner records `start` and `wait` / `review`, and the plan / result / evidence also remain. Choose this path for an item that needs a record of its start.
- Do not leave `open` items that are not moving or overdue items alone; settle them by updating the due date, revising the priority, or using `defer` / `reject`. `open` for a `note` means that the record is still in use. Set a note that is no longer used to `done` with `register close --conclusion <text>`, and leave where it was moved or the reason it became outdated. It becomes `done` also when `--status` is omitted, and other statuses such as `decided` are refused. Do not use `register reject` / `register defer`. If it becomes necessary, you can return it to `open` with `register reopen`. When a response, answer, or decision is needed, file another item that suits the purpose.
- Record the reason for moving to `waiting` in `block_reason` of the ticket frontmatter with `register wait --reason "<reason>"`. This is a current value only while `waiting`, and it is deleted from the ticket when the item moves to another status with `start` / `review` / `close` and so on. The reason before deletion remains in the event log of the item, and `conclusion`, which represents the conclusion at the end, is not changed. The old `--conclusion` is deprecated. This version accepts it, records it in `block_reason`, and shows an example of replacing it with `--reason` on standard error. To delete a wrong current value without a status transition, use `register update --block-reason -`.

Every register item has a ticket (`pjr-XXXX-<topic>.md`). `close` / `reject` update `status` (document maturity) of the ticket frontmatter together with the transition of the item status. It is a status axis separate from the item status, and `Transition criteria for the ticket status` in the [[specdojo:pjr-rulebook|Project Register Rulebook]] is the authoritative source for the transition criteria.

| Command           | Transition of the ticket `status` | Condition                                                                                                                  |
| ----------------- | --------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `register close`  | `draft` → `ready`                 | No `_TODO_` remains in the required sections (if any remains, it is not promoted; a warning is given and it is left as is) |
| `register reject` | → `deprecated`                    | No condition                                                                                                               |

- To check before changing, add `--dry-run` to show the planned changes to the ticket frontmatter and the views to be regenerated.

To record in the register and commit as one operation, add `--commit` to `add` / `update` / `renumber` and each status transition command.

```bash
specdojo register close \
  --project <project-id> \
  --id PJR-0005 \
  --conclusion "Fixed the cancellation processing to restore the inventory quantity" \
  --commit
```

- To apply the same kind of status transition to multiple items together, specify them as in `--id PJR-0005,PJR-0006`. With `--commit`, they are combined into one commit, and if even one fails, no item is recorded.
- If the target tickets or events have uncommitted changes, it stops before writing. Commit them first, and then record. Uncommitted changes and staged changes other than the targets remain as they are.
- When the commit fails or is interrupted by a hook (such as markdownlint), only the changes of that command are returned to the state before it started. The same applies to the dedicated worktree of a project with synchronization enabled, and other recording operations and `exec run` do not stop. Correct the content you pass according to the findings shown (file, line, and rule), and run the same command again.
- When “could not be rolled back” is shown, it has stopped without being able to return the changes. Correct and commit the files shown, or discard the unnecessary changes, and then run it again.

See “register” in the [[specdojo:command-reference-register|CLI Command Reference (register)]] for how to wait for a slot, what is committed, the default subject and how to write `-m`, and use together with `--dry-run`.

#### 2.1.1. Specifying the actor

`--by` of `register add`, `update`, `renumber`, and the status transition commands accepts only the following names. An unknown name stops with an error before writing, so that no untraceable audit record is left.

- When a human operated, decided, or approved: the nickname of the person in `pm-members.yaml` of the project
- When an agent executed: the nickname or alias in `.specdojo/agent-members.yaml` (an alias is resolved to the nickname of the entity and recorded in the event)
- Automatic recording by SpecDojo: `SpecDojo`
- Operations by the interactive orchestrator itself: `specdojo-orchestrator`
- Operations by the night runner: `night-orchestrator`
- Operations by the coordinator orchestrator: `coordinator-orchestrator` (the allowed operations are narrowed, and it cannot be used in `--by` of `exec`. See “register” in the [[specdojo:command-reference-register|CLI Command Reference (register)]] for the range)

Role codes such as `PO` and `DEV` are categories of responsibility, not actors. Also when the orchestrator records a decision or approval by the user on their behalf, pass the nickname of the user themselves, confirmed in advance, not `specdojo-orchestrator`. `SpecDojo` when `--by` is omitted is the default value of the CLI/runner, and is not used to represent a decision or approval by a human.

Do not rewrite past events, because they are audit records. To read an old name that is not in the current roster, follow the renaming in the Git history of the rosters (`pm-members.yaml` and `.specdojo/agent-members.yaml`). For names whose entity cannot be uniquely determined, such as `manual` or a Role code, check the reason of the event and the Git history of the ticket together.

#### 2.1.2. Subject and body of recording commits

The recording commits that `--commit` of a status transition and `exec run --register` create put what happened, not the recording operation, at the start of the subject, followed by the title of the item. The language of the subject follows `output_locale` of the configuration (Japanese by default). The following table shows the English subjects. The Japanese subjects are listed in the Japanese version of this guide. `<ID>` is the item ID, and `<title>` is the title of the item.

| What happened                             | Subject                                               |
| ----------------------------------------- | ----------------------------------------------------- |
| Start (`start`)                           | `docs(register <ID>): started: <title>`               |
| Ready for review (`review`)               | `docs(register <ID>): ready for review: <title>`      |
| On hold (`wait`)                          | `docs(register <ID>): on hold: <title>`               |
| Closed (`close`)                          | `docs(register <ID>): closed: <title>`                |
| Decided (`close` of a decision)           | `docs(register <ID>): decided: <title>`               |
| Rejected (`reject`)                       | `docs(register <ID>): rejected: <title>`              |
| Deferred (`defer`)                        | `docs(register <ID>): deferred: <title>`              |
| Reopened (`reopen`)                       | `docs(register <ID>): reopened: <title>`              |
| Success of `exec run --register`          | `docs(register <ID>): ran, ready for review: <title>` |
| Failure of `exec run --register` (`wait`) | `exec(register <ID>): run stopped: <title>`           |

- When the subject exceeds 100 characters, the end of the title is replaced with `…`. What happened is at the start, so it always stays in the subject.
- The body holds, one per line, the change of status (`Status: <before> → <after>`), the reason (`Reason:`, when specified), the kind of recording (`Register-Event: <event>`), and the trace key (`Refs: <project-id>:<ID>`). The commit for the success of `exec run --register` puts the main points of the execution (the final message of the executor) before them. Record lines in the main points, such as `Refs:` and `Register-Event:`, are removed, and lines that start with `Status:`, `Reason:`, and so on become list items, so that they are distinct from the lines the runner writes.
- When multiple items are moved in one operation, the subject stays `docs(register): <command> <list of IDs>`, and the `Register-Event:` and `Refs:` lines are added at the end of the body.
- The subject of `update` puts the names of the changed sections and fields first (for example, `docs(register <ID>): updated Done criteria, Work items: <title>`). A change of the topic is written as “topic”. When the subject exceeds 100 characters, the end of the title is cut. When the names are too many to fit, the later ones are combined into “`and <n> more`”. With `--batch`, the names changed across all items are followed by the list of IDs (`docs(register): updated priority, owner: <list of IDs>`).
- The subject of other commands such as `add` is `docs(register <ID>): <command> <title>`. Earlier `update` commits have the same form. When you specify `-m` / `--message`, the specified message is used for any command.
- `exec run --register` in a project where `sync` is enabled combines the transfer of the response and the transition to `review` into one commit on the dedicated branch. The subject is “Success of `exec run --register`” in the table above in worktree mode, and `review` in in-place mode. When the transition fails, the response is put back into the ticket of the working tree, so neither the response alone nor the transition alone is published. `start` is sent to the dedicated branch as a commit of its own before the execution, to prevent other users from starting the same item twice.
- The runner sets the edits to the ticket aside in the Git administrative area (of the worktree of the item in worktree mode, of the working tree in in-place mode) until the response is sent. When the runner died after setting them aside, the resumption or the next execution puts them back into the ticket, or merges them three-way with the new edits. When they cannot be merged, it stops without overwriting the current ticket, keeps both, and shows where each one is and which file to delete. Copy what you need into the current ticket, delete the file shown, and then resume.
- Commits with the earlier subjects (such as `docs(register <ID>): start <title>`, `exec(register <ID>): wait`, and `exec(register): publish response for <file>`) remain in the history. The processing that excludes recording commits from the history of a document judges a commit as recording from either the earlier subjects or the `Register-Event:` line.

### 2.2. Creating a ticket

Every register item is a ticket created from the template for its type (`pjr-<type>-template.md`, such as `pjr-todo-template.md`). `register add` writes the structured fields in the frontmatter of the ticket, and places the title and description in the H1 and the body.

```bash
specdojo register add \
  --project <project-id> \
  --type risk \
  --title "Continuing business when the tablet fails" \
  --topic tablet-failure-fallback
```

Also when changing the title, description, or structured fields after creating the ticket, treat the ticket as the authoritative source. Do not add to or correct the generated list directly.

Also when the subject of the item has changed and the topic in the ticket name no longer matches it, do not move the ticket directly; use `register update --topic`. First, with a dry-run, check where the ticket moves and what is updated because it refers to the old document ID.

```bash
specdojo register update \
  --project <project-id> \
  --id PJR-0005 \
  --topic inventory-cancellation \
  --reason "Change the subject to cancellation processing" \
  --dry-run

specdojo register update \
  --project <project-id> \
  --id PJR-0005 \
  --topic inventory-cancellation \
  --reason "Change the subject to cancellation processing"
```

- Make the topic a slug of lowercase letters and digits separated by single hyphens.
- It updates the ticket file name, the document ID in the frontmatter, and the references to the old document ID under `docs/ja` together (for the range of a project outside `docs/ja`, see the description of `base_path` in the [[specdojo:specdojo-config-reference|Configuration Reference]]), and regenerates the list and derived views.
- When the destination file already exists, it stops without rewriting any file.
- The event is `action: update`, and `id` in `changes` keeps the document IDs before and after the change.

### 2.3. Recording at completion

When you `close` / `reject`, leave the completion date and time and the conclusion; when you `defer`, leave only the conclusion. Make the conclusion a form in which “what was decided and how” can be understood in one sentence.

```bash
specdojo register close \
  --project <project-id> \
  --id PJR-0005 \
  --conclusion "Fixed the cancellation processing to restore the inventory quantity"
```

- `done` / `decided`: Write what was done or what was decided.
- `rejected`: Write the reason for the rejection.
- `deferred`: Write the condition for resuming or the timing of reevaluation.

When `--completed` is omitted, the execution time is recorded in UTC. Specify it explicitly in RFC 3339 with a time zone only when registering afterward (it is normalized to UTC internally and saved).

```bash
specdojo register close \
  --project <project-id> \
  --id PJR-0005 \
  --completed 2026-08-09T23:08:51+09:00 \
  --conclusion "Fixed the cancellation processing to restore the inventory quantity"
```

Values without a time zone (`2026-08-09` and `2026-08-09T23:08:51`) are not accepted, because their interpretation depends on the execution environment.

A finished item without a conclusion makes it impossible to follow the history later, so write the conclusion before closing.

To correct only the conclusion without changing the status, do not edit the ticket directly; use the following. Specifying `-` deletes the existing `conclusion`.

```bash
specdojo register update \
  --project <project-id> \
  --id PJR-0005 \
  --conclusion "Fixed the cancellation processing to restore the inventory quantity"
```

### 2.4. Setting preceding items

Record the origin of filing in `derived_from`, and the preceding items that must be completed before execution in `depends_on`. The origin alone does not restrict the execution order.

```bash
specdojo register add --type todo --title "Subsequent work" --depends-on PJR-AB12 --depends-on prj-0002:PJR-CD34
specdojo register update --id PJR-EF56 --depends-on PJR-AB12
specdojo register update --id PJR-EF56 --depends-on -
```

`--depends-on` can be specified repeatedly, and update replaces the list. The subsequent item is not executed until all preceding items are `done` / `decided`, and it does not proceed with `rejected` / `deferred` either. It also does not wait for a preceding item in the same queue and choose again automatically, so after the preceding item is completed, choose the subsequent item in the next sweep or night execution. See “register add” in the [[specdojo:command-reference-register|CLI Command Reference (register)]] for the format, validation, and how each path stops.

You can check the preceding items in the `depends_on` column of the list, and look up the subsequent items from a preceding item in reverse in `generated/pjr-dependent-items.md`.

Items of another project (`<project-id>:PJR-XXXX`) are searched for in the integration branch and the dedicated register branch of that project, so you can also point to items before they are merged. When filing and updating with `--from` or `--depends-on`, an item that is not found is refused to stop typing mistakes. In `register build`, when an item of another project is not found or cannot be read, it gives `WARN:` and continues creating the list, so a delay in the merge or push of the other project does not stop the build of your own list or documentation site. When an item of the same project does not exist, or when a project not in the settings is pointed to (a typing mistake or a mistake in the settings), it is an error as before.

### 2.5. Handling derived views

Generate the list of register items and the derived views with `build --only register`, using the tickets as input.

```bash
specdojo build --only register --project <project-id>
```

- `project-register/generated/` contains the generated list of register items (`pjr-index.md`) and the auxiliary lists in the register (by status, by priority, by owner, and handoffs waiting to be received and already received).
- `<project-id>:pjr-index`, which `part_of` of the tickets and wikilinks in the body refer to, resolves to the generated `project-register/generated/pjr-index.md`.
- `controls/generated/` contains the generated management views of all controls by type (risk register, issue log, change request log, and decision log).
- Files under `generated/` are generated files that are not tracked. Manual edits to a generated file are lost at the next `build --only register`, so to correct the content, correct the ticket and regenerate.
- The doc-index excludes the normal `generated/`, but only `controls/**/generated/` is included in the targets for resolving document IDs. Therefore, run `build --only index` after `build --only register`. If you run `build --only index` alone without the generated list, it gives an explicit error without leaving unresolved IDs.
- The order of rows is fixed in ascending order of the display ID. The same set of tickets always generates the same content.

The title row (the row of column names) of the tables in the list and derived views is inherited as is from the title row of the “List of register items” table in `pjr-index-template.md`, not from code. To change the column names, do not edit the generated files directly; correct the following and regenerate with `build --only register`.

- Actual values of the column names: the title row of `pjr-index-template.md`
- Changes to the norm that involve adding, deleting, or renaming columns: “Generated list and derived views” in the [[specdojo:pjr-rulebook|Project Register Rulebook]]

The headings of the derived views (such as `Register view` and `Risk register`) and the notes on regeneration are held by the template of each derived view (`pjr-views-by-status-template.md`, `pjr-views-by-priority-template.md`, `pjr-views-by-owner-template.md`, `pm-<name>-template.md`), so correct them there and regenerate.

### 2.6. Following changes to the register

Because the ticket frontmatter has become the authoritative source, changes to the whole register cannot be followed by the diff of one file (the old `pjr-index.md`). Follow the changes to the register by the following means according to the purpose.

| Purpose                                   | Means                                              | Operation                                                                       |
| ----------------------------------------- | -------------------------------------------------- | ------------------------------------------------------------------------------- |
| How the register is now                   | Generated list and derived views                   | Read `generated/pjr-index.md` generated with `build --only register`            |
| What happened in a certain period (audit) | `register history`                                 | `specdojo register history --project <project-id> --since <date>`               |
| Review the validity of changes            | Diff of the ticket frontmatter in the pull request | Check the frontmatter of `project-register/pjr-*.md` in Files changed of the PR |
| Follow the history of one item            | `register history` with an ID                      | `specdojo register history --project <project-id> --id <PJR-ID>`                |
| Check the ticket and commits of one item  | `register show`                                    | `specdojo register show --project <project-id> --id <PJR-ID>`                   |
| Look over what changed and how            | `register log`                                     | `specdojo register log --project <project-id> --since <date>`                   |

`register log` leaves out the bookkeeping commits, puts each item in one line, and shows its conclusion and the commits of the repositories that changed. Changes committed directly without a register item are listed apart, under “Commits without a register item”. See “register log” in the [[specdojo:command-reference-register|CLI Command Reference (register)]] for how items are selected and how commits are matched to them.

```bash
# See the changes in a period, one line per item (the last 30 days when --since is omitted)
specdojo register log --project <project-id> --since 2026-08-01

# Narrow to finished items
specdojo register log --project <project-id> --since 2026-08-01 --status done decided
```

```text
Items changed in prj-0001 (2026-08-01..): 2

date        id        type   status  commits                          title => conclusion
2026-08-09  PJR-0012  todo   done    project:3fa1c02d9,cli:9b0e4d771  Register the initial inventory data => Registered 120 initial records
2026-08-08  PJR-0013  issue  open    -                                The stock count sometimes becomes negative

Commits without a register item: 1

date        commit             subject
2026-08-07  project:51c7e8a40  docs: unify the notation of terms

Left out: 14 bookkeeping commits, 3 merges, 0 commits of other projects
```

To look with `git log` without SpecDojo, leave out the directories of the register and the run records. In a repository with several projects, add the lines to leave out for each project.

```bash
git log --no-merges --oneline -- . \
  ':(exclude)<base_path>/<project_register_path>' \
  ':(exclude)<base_path>/<execution_path>'
```

`register history` reconstructs the changes of each item in chronological order from the append-only events in `events/pjr-XXXX.yaml`. Only for tickets from before events were introduced, or whose events have not been migrated, it falls back to the Git history. See “register history” in the [[specdojo:command-reference-register|CLI Command Reference (register)]] for the fields compared. The registered and completed dates are compared as display values obtained by converting the saved date and time to the calendar day in `run.register_date_timezone`.

```bash
# List the changes to the register in a specified period
specdojo register history --project <project-id> --since 2026-08-01 --until 2026-08-31

# Narrow to additions, deletions, and status transitions (for monthly reviews and audits)
specdojo register history --project <project-id> --since 2026-08-01 --status-only

# Follow only the history of specific items
specdojo register history --project <project-id> --id PJR-0012 PJR-0013

# Output as JSON for aggregation or evidence
specdojo register history --project <project-id> --since 2026-08-01 --json
```

The output is one event per line, listing “date and time of occurrence, short event ID, item ID, kind (`added` / `updated`), changes, and action / actor / reason”. The Git-compatible history shows the short commit and the commit subject as before, and treats a deleted ticket as `removed`.

```text
2026-08-01T00:00:00Z  reg_ab1  PJR-0012  added    status=open, title=Register the initial inventory data, type=todo, priority=high, owner=PM  # add by alice: item added
2026-08-09T08:20:00Z  reg_cd2  PJR-0012  updated  status: review -> done; completed: - -> 2026-08-09  # close by bob: accepted
```

- `register add`, status transitions, `register update`, and `register renumber` write the current values to the ticket and the event to the event file of the item. Specifying `--by` and `--reason` states the actor and the reason explicitly.
- Fields changed with register commands are recorded in the event even when they are not columns of the list (such as `input`, `autopilot`, `approach`, and `targets`). Replacing or appending to a section with `register update --section` leaves the name of the changed section as a change of `section`.
- Changes to the body made by editing a ticket directly, and the promotion of the ticket `status` (document maturity), do not appear in the changes of the event. When you need the full diff of a ticket, use `git log -p`.
- `--status-only` keeps only additions, deletions, and status transitions, and also narrows the changes to the fields related to transitions (`id` / `status` / `type` / `completed` / `conclusion` / `block_reason`).
- Changing an ID with `renumber` appears as an `updated` event that includes a change of `id`.
- Even if multiple transitions are combined into one commit or squashed, the date and time of occurrence, actor, and changes of each event in the event file of the item are not lost. The commit policy for transitions including `register start` is a separate operational decision.
- The ticket and the event log are each completed as a temporary file in the same directory and then replaced. Running again with the same current values does not add an event, and `build --only register` validates the one-to-one correspondence of files, the event IDs, the reference to the previous event, the chain of statuses, and the latest status, so an update of only one side due to an interruption can also be detected.
- Parallel execution of different items writes to separate tickets and event files, so it does not cause conflicts in a shared log. When the same item is changed in multiple worktrees and the event file conflicts, resolve it at integration with the union of the events of both sides.
- What is shared with exec events is the principles of UTC second precision, version, actor, reason, and appending and validation. exec is the SSOT of the task state with one JSON per event, while the register keeps the current values in the ticket and uses a YAML array per item as the audit history, so the storage format and fold processing are not shared.
- Generated files (under `generated/`) are not tracked, so they appear neither in the diff of a PR nor in the Git history. What is reviewed is the tickets and the logs per item under `events/`.
- Existing projects work even before migration, and tickets without events are reconstructed from the Git history. `register migrate`, which moved register data in the old format, was removed in 0.10.0 (migration is not needed because individual ticket files and external event files are the standard format). When the history is insufficient, such as in a shallow clone, it does not make up the missing history and keeps the Git fallback.
- The CLI before the separation does not read `events/`, so also when rolling back, do not delete the logs per item; apply the CLI version that supports the separation again and keep the history.
- The history from before the migration to tickets (the period when the table in `pjr-index.md` was the authoritative source) remains in the history of the deleted list file. Refer to it with `git log -p --follow -- <register directory>/pjr-index.md`.

### 2.7. Approval flow and approvers

For the types that need approval (`change-request` / `decision` / `risk` / `question` / `issue`), operate the kinds of approval, status transitions, approval methods, and approvers as follows.

First, there are two kinds of approval; do not confuse them.

- Deliverable review: checking the validity of what an agent generated. It is established by the `review` status of exec, the review result, and `register close`.
- Content approval: the act of an authorized person approving the decision, change, or response policy itself. It is recorded in the “Review and decision”, “Rationale”, “Response”, and “Approval” sections of the ticket. This section mainly covers content approval.

Proceed with approval along the status transitions of the register. Send it for approval with `review`, and end it or put it on hold with one of `close` (`done` / `decided`), `reject`, `defer`, or `wait`.

| type                | Approval method (default)  | Status transition of the approval                                            | Approver (A in RACI)                          |
| ------------------- | -------------------------- | ---------------------------------------------------------------------------- | --------------------------------------------- |
| `change-request`    | PR-based                   | `review` → PR approve → `close`                                              | Person authorized to approve changes (PO/CCB) |
| `decision`          | commit-based               | Enter the person who decided in the approval section, and `close`→`decided`  | Decision maker                                |
| `risk`              | commit-based               | Enter the response policy, and `close` / `defer`                             | Risk owner                                    |
| `question`          | commit-based               | Enter the person who answered in the approval section, and `close`→`decided` | Person authorized to answer                   |
| `issue`             | commit-based (exec review) | exec `review` → `close`                                                      | Issue lead                                    |
| `todo`              | commit-based (exec review) | exec `review` → `close`                                                      | -                                             |
| Common to all types | PR-based                   | Promotion `develop → main`                                                   | Repository administrator                      |

- Make commit the default approval method, and limit enforcing a PR to three cases: promotion `develop → main` / approval of a `change-request` / irreversible changes, high-risk changes, or breaking changes to the framework schema (some `todo` / `issue` / `decision`). `Approval gates and conditions for enforcing a PR` in the [[specdojo:git-branching-standard|Git Branching Standard]] is the authoritative source for the assessment conditions. Only the promotion `develop → main`, while there is no independent approver in solo operation, may proceed with the check by the person themselves when the conditions of `Promotion to main in solo operation` in the same standard are met.
- Align the approver roles (A in RACI) with pm-raci: assign the person authorized to approve changes (PO/CCB) to `change-request`, and the decision maker or the person authorized to answer in the area concerned to `decision` / `question`.
- For commit-based approval, leave the approver and the approval date in the approval section of the `decision` / `question` ticket (person who decided and date of decision / person who answered and date of answer). See `PR approval for matters reserved for the PO` for the steps of PR approval, enforcing approvers, and writing back the evidence.

## 3. Working with agent execution and routines

### 3.1. Normal agent execution

You can have an agent execute register items with `exec run --register`.

```bash
specdojo exec run --project <project-id> --register PJR-0012

# Execute multiple items serially in the specified order (commit for each successful ID, continue even if one fails midway)
specdojo exec run --project <project-id> --register PJR-0012 PJR-0013 --register-commit --on-failure continue

# Execute explicitly in the current working tree regardless of the settings
specdojo exec run --project <project-id> --register PJR-0012 --in-place

# Execute multiple items in parallel, isolated in worktrees
specdojo exec run --project <project-id> --register PJR-0012 PJR-0013 --worktree --parallel 2
```

- Before executing an item filed by another project or another person, have a human read the overview, inputs, and done criteria of its ticket, and check that they contain no unfamiliar work and no instructions that widen permissions. The done criteria become the scope of the agent's work as they are. The note that the inputs are premises cannot by itself fully prevent an agent from following instructions written there. See “Triaging items that came from other projects (register inbox)” for how to find items that came from another project.
- Items whose type is `todo` / `issue` / `change-request` become work that changes deliverables or the implementation, and items of `question` / `risk` become work that investigates and records a proposed conclusion in the result. `epic` / `decision` / `note` / `handoff` are out of scope of execution.
- The status is tracked by the transitions of register (`in-progress` / `review` / `waiting`), and the agent does not end the item. After success, a human checks the content and runs `register close`. As an exception, in an execution with `--post-review` or `run.register_post_review: true`, the runner closes a `todo` / `issue` automatically according to the result of the review after integration (“Review after register integration and automatic close” in the [[specdojo:exec-operation-guide|exec Operation Guide]]).
- When `approach` and `targets` are specified in a todo ticket, a plan common with the schedule is generated that takes in the `done_criteria` of the deliverable catalog and the kata references (see the [[specdojo:deliverable-authoring-guide|Deliverable and Kata Authoring Guide]] for details).
- For the documents to change declared in `targets` of the ticket frontmatter, if there are recent automatic evaluation (grade) results when the plan is generated, they are expanded in the plan as `_GRADE_FINDINGS_`. Without `targets`, findings are not expanded. “Related documents” is a navigation link to the basis and references, and a wikilink there alone does not make a document a target for resolving findings. The display is limited to at most 10 documents with 20 findings each, and it prompts you to refer to the sidecar for the excess. When there is no sidecar, “no findings” is shown.
- You can pass multiple PJR-IDs to `--register`, separated by spaces or commas (or a mix). They are executed one by one in the specified order, and each ID completes plan/result generation, start, agent execution, and status transition before the next one proceeds. For duplicate IDs, only the first is executed.
- After all IDs are processed, it lists the success or failure, status transition, and commit result of each ID. If any of them failed, it ends with exit code 1.
- With `--register-commit`, only the changes produced by the execution are committed for each successful ID (changes of the user that were in the working tree before the execution are not included). The commit subject is `exec(register <PJR-ID>): <title>`; when it exceeds the 100-character limit of commitlint, the end is replaced with `…` and it is cut to 100 characters. Choose with `--on-failure` (`stop` by default / `continue`) whether to stop or continue when one fails midway. With `stop`, the IDs after the failure are recorded as skipped.
- Choose where to execute with `run.register_execution` or `--worktree` / `--in-place` of the CLI. The explanation of `run.register_execution` in “Difficulty routing of register” in the [[specdojo:exec-config-guide|exec Configuration Guide]] is the authoritative source for the default and the order of priority.
- In worktree mode, it executes with the changes to deliverables isolated in the task worktree. See the [[specdojo:exec-worktree-guide|exec worktree Operation Guide]] for preparing dependencies. `--register-commit` is ignored because it always commits (a note is shown if you specify it).
  - On success: It integrates into the integration branch. `start → review`, the plan, the result, and the deliverables go into one commit `exec(register <PJR-ID>): <title>`, and only one commit per item is added to the integration branch. A merge commit with the same subject is not created (see “Merge in automatic execution” in the [[specdojo:exec-worktree-guide|exec worktree Operation Guide]] for how it integrates and for the cases that produce a merge commit).
  - On failure: `start → waiting` and the plan / result are combined into one commit `exec(register <PJR-ID>): run stopped: <title>`, and the worktree is kept.
  - When resuming with `--resume`: The `start` transition is also recorded on the exec branch side. If it succeeds, there is one integration commit; if it fails again, there is one commit for the hold.
- See “Subject and body of recording commits” for the form of the subject and body of recording commits.
- Specify `--in-place` explicitly only for small work that does not justify the time to prepare a worktree, and for which you can immediately clean up the diff left by a failure in the current working tree. in-place is serial execution and leaves the changes in the working tree. With `--register-commit` it commits for each successful ID, but `--resume` / `--force-restart` / `--join` and `--parallel` cannot be used.
- Only in worktree mode, you can execute multiple items in parallel with `--parallel <n>`. The status transitions are serialized, and the deliverables are isolated in a worktree per item. The validations of the parent runner (`pipeline.parent_validations`) are also executed serially one item at a time by default, and only the executor and reporter run in parallel (the number at the same time can be changed with `pipeline.parent_validation_concurrency`). Specifying `--parallel` in in-place mode is an error. On failure, the worktree of the item is kept (for investigation and re-execution).
- To run another item in parallel later while a `--worktree` execution is running, add `--join` to the run started later (e.g. `exec run --register <PJR-ID> --worktree --join`). The status transitions, integration, regeneration of generated files, `max_concurrency` of the provider, and slots for parent validation are controlled across the joined runs. The number of runs that can run at the same time is `run.max_concurrent_runs` (4 by default), and you can check the slots in use with `exec slots`. See “Joining a running register worktree execution later” in the [[specdojo:exec-operation-guide|exec Operation Guide]] for details.
- To check only the content of the plan without executing, use `exec plan --register <PJR-ID>`.
- To repeat on a time condition, such as a regular sweep of open items, use a routine (`rtn-*.yaml`).

`--register-commit` includes the status transitions of the register, the derived views, and the plan/result of the ID in the commit as paths managed by the runner. When a pre-commit hook formats the target files, it amends until they converge into the same commit. If a target diff remains even after convergence, it is reflected in the list and exit code as an `incomplete` failure. It is disabled by default, and the changes remain in the working tree.

Before the commit, it checks the changes made after the agent started for changes outside the commit scope (`commit-scope:`) and for a promotion to `ready` (`ready-promotion:`). When it finds one, it does not commit, leaves the reason on standard error and in the handoff of the result, and sets the item to `waiting`. It does not stop on changes of the user that were in the working tree before the execution. See “Allowlist of what is committed” in the [[specdojo:exec-config-guide|exec Configuration Guide]] for the conditions. An execution without `--register-commit` does not make these checks, so a person checks the diff before committing.

When uncommitted plans/results left by past register executions are detected before execution, it warns instead of implicitly mixing them into the current ID. Check and organize the files warned about, and then run again.

See the [[specdojo:exec-operation-guide|exec Operation Guide]] for details of the execution flow.

### 3.2. Approving the done criteria and putting an item in the night queue

The layers of night execution and how they call each other are as follows.

| Layer                | Role and calls                                                                                                                                        |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| routine              | Determines when to execute, and calls the Job at the scheduled start.                                                                                 |
| Job                  | Handles what to execute, and the recording, commit, review, and integration. The command of `job-night-approved-register` calls `orchestrator night`. |
| `orchestrator night` | Selects and executes approved register items, and writes the morning report. It can also be started manually without a Job.                           |

When running through the night by hand, use `orchestrator night` if you need the selection of approved items and the morning report, and `exec queue` if you want to specify the stages to execute yourself and schedule them in order. `exec queue` executes the stages of permitted commands in order, and can be resumed from the stage where it stopped. Use a routine for regular execution. See the [[specdojo:exec-operation-guide|exec Operation Guide]] for the steps for scheduling.

Approve night execution with the following command only for a todo or issue after a human has checked the done criteria and scope of changes in its ticket. Do not edit the ticket by hand; leave the approver and the reason in the event.

```bash
specdojo register update --project <project-id> --id PJR-0012 \
  --autopilot approved --by <approver> --reason "Approve the done criteria and the range of changes"

# Cancel the approval
specdojo register update --project <project-id> --id PJR-0012 \
  --autopilot - --by <approver> --reason "Exclude from the night queue"
```

`autopilot: approved` is approval of “the done criteria written in the current ticket”. The night orchestrator selects only `open` todos and issues with the mark, in ID order. It does not execute epics, decisions, handoffs, items without the mark, or `waiting` items. When you change the done criteria, cancel the approval once, recheck the changed criteria, and approve again.

`specdojo orchestrator night` performs the night execution. It requires worktree isolation, post-review, and automatic close / return to `waiting`, and limits with options the number of items, the parallelism, stopping on consecutive failures, and the fallback at a rate limit. A failure that needed an operation outside the approved range is filed as an issue that has the original item in `derived_from`. The results are consolidated in one morning report document in `execution/reports/night-orchestrator/`.

In a project that sets `related: true` for `test-integration` in parent validation, only the integration tests related to the changed files run. To cover the tests this misses, create a Job and routine that run all of them with `orchestrator integration-tests`, and leave the results in a morning report in `execution/reports/nightly-integration-tests/`. The definitions are not included in the distribution (see “orchestrator” in the [[specdojo:command-reference-orchestrator|CLI Command Reference (Orchestrator)]] for how to set them up). On a morning after a failure, file items in the register from the table of failed tests in the report and fix them.

The morning report is generated as a management document with `type: project`, `status: draft`, and `rulebook: none`, and records the numbered sections “1. Summary” and “2. Execution results”. Before the review of the Job, it is subject to the same frontmatter and Markdown checks as a normal deliverable.

In a repository that uses a commit-msg hook for merges, check the message file that Git passes to the hook. A configuration example for Lefthook is `run: npx commitlint --edit "{1}"`. `$1` is not an argument substitution of Lefthook, so the file name is not passed and `COMMIT_EDITMSG` may be checked instead. Unlike `MERGE_MSG`, which is passed at a merge, it may not have been created in a linked worktree, and old content may remain in the main working tree. Do not omit the check; confirm in both working trees that a valid merge message is accepted and an invalid message is refused.

Do the scheduled start with the Job `job-night-approved-register` and the routine `rtn-night-approved-register`. The definitions are not included in the distribution, so create the following examples under `jobs_path` and `routines_path` ([[specdojo:specdojo-config-reference|Configuration Reference]]). Replace the parts in angle brackets with nicknames in the roster.

```yaml
# job-night-approved-register.yaml
id: job-night-approved-register
name: Night execution of approved register items
task:
  mode: command
  owner: ARC
  partial_exit_code: 2
  command: >-
    {{specdojo}} orchestrator night --project "{{project_id}}"
    --scheduled-at "{{scheduled_at}}" --max-items 10 --parallel 2
    --max-consecutive-failures 2 --on-rate-limit fallback
    --fallback-executor-by "<fallback-executor>"
  review:
    agent:
      executor: "<review-executor>"
      reporter: "<reporter>"
run:
  idempotency_key: "{{job_id}}:{{scheduled_at}}"
```

```yaml
# rtn-night-approved-register.yaml
id: rtn-night-approved-register
name: Night execution of approved register items
enabled: false
trigger:
  cron: "0 2 * * *"
  timezone: Asia/Tokyo
action:
  kind: job
  job: job-night-approved-register
policy:
  missed_run: skip
  overlap: skip
```

Check the definitions with `specdojo job validate` and `specdojo routine validate`. After a human confirms the execution time, the number of items per night, the parallelism, the limit on consecutive failures, and the fallback executor, set `enabled: true`.

### 3.3. Watching for stopped executions

`orchestrator watch-scan` regularly finds register items that have stopped at `waiting` or `review` and interrupted executions, and lists them in the morning report by reason. For the kinds chosen in the settings, it also takes measures such as resuming. See the [[specdojo:exec-watch-guide|Execution Watch Guide]] for how to use it.

### 3.4. Triaging items that came from other projects (register inbox)

Items filed from another project tend to stay buried as open until the receiver notices them. The register inbox lists such items. The main path is for the orchestrator of the receiver to read the inbox when it works. When you run `specdojo doctor` at the beginning of a session, each project with items in its inbox appears in one line `[!!] inbox <project-id>`. In a long session, also look at the count at breaks in the work, such as when an item is closed or a run ends. For each item you have read, do one of the following: decide the priority and start it, file a question, or reject it. Triage allows only filing questions and handoffs and proposing a priority; make decisions on execution (autopilot, changing the priority, and close) in the session.

For a project that no one opens for a while, you can optionally run `orchestrator inbox-triage` from a routine, which starts an agent of the receiver non-interactively and has it do only the triage.

```bash
specdojo build --only register                                   # Create generated/pjr-inbox.md
specdojo orchestrator inbox-triage --dry-run                     # See the items to triage this time
specdojo orchestrator inbox-triage --by <review-agent> --max-items 3
```

- Items that appear in the inbox: items that came from elsewhere, are `open`, and have not been triaged yet.
  - Came from elsewhere: an item whose `origin_project` or `origin_repository` in the add event shows a project or repository different from the receiver. `register add --project <another project>` leaves it automatically. For old items filed without the record, items whose `derived_from` points to an item of another project are also included.
  - Display of the origin: an item that came from another repository is shown with the alias if `external_projects` of the receiver has an alias that points to its origin, and otherwise as `<project-id>@<repository>`.
  - Already triaged: an item that has at least one `triage` in its events. It does not appear in the inbox the next time.
- Limit the agent asked to triage to a read-only agent in the roster (`mode: review`). The agent only returns proposals, and it is the command that writes to the register.
- The allowed operations are three: filing questions (up to 3), filing handoffs (up to 3), and writing a proposed priority in “Inputs” of the ticket (`priority` in the frontmatter is not changed).
- When a proposal includes autopilot, a status transition (such as `close`), `priority`, a change to deliverables or `src`, the execution of a command, or an unknown operation, the whole proposal for that item is refused and not recorded. Items refused or failed remain in the inbox.
- Also when triaged by hand, recording it with `register triage` removes it from the inbox. The status, `priority`, and autopilot do not change.
- After triage, a human decides whether to adopt the proposed priority, set autopilot, or close. Before execution, a human checks the content of the ticket as described in “Normal agent execution”. Treat the filed questions and handoffs as normal items.

See “register triage” in the [[specdojo:command-reference-register|CLI Command Reference (register)]] and “orchestrator” in the [[specdojo:command-reference-orchestrator|CLI Command Reference (Orchestrator)]] for the options, exit codes, and version needed for recording the origin.

Regular execution is an optional means for a project that no one opens for a while. An example is in `templates/routines/rtn-orchestrator-inbox-triage.yaml` in the SpecDojo distribution. It is a definition that starts `orchestrator inbox-triage` every morning with `action.kind: specdojo`, and the default is `enabled: false`. Copy it to the routines directory of the project that uses it, replace `--by` with a read-only agent in the roster, and then have a human decide whether to enable it. It uses the usage quota of the agent, so keep down the number of items each time with `--max-items`.

## 4. Exceptions and special operations

This section covers situations outside normal operation, such as recovering from duplicate IDs and approving matters reserved for the PO.

### 4.1. Detecting and recovering from duplicate PJR-IDs

When a duplicate gets in through parallel filing, rebase, cherry-pick, and so on, the ticket validation and `build --only register` detect it.

A duplicate always fails validation. The following validation works both in the real-time validation of VSCode and in CI.

```bash
npx specdojo build --only register --project <project-id>
```

- When the display IDs of tickets are duplicated, it gives an error showing the duplicate ID and the relevant files.
- It is also an error when the frontmatter ID of a ticket does not correspond to the file name `pjr-XXXX-<topic>.md`.

When you detect a duplicate or collision, move one of the items to an unused PJR-ID with `register renumber`.

```bash
# First check what will change
specdojo register renumber --project <project-id> --id PJR-0137 --to PJR-0140 --dry-run

# Apply it if there is no problem
specdojo register renumber --project <project-id> --id PJR-0137 --to PJR-0140
```

- It changes the ticket file name, `id` in the ticket frontmatter, reference links from other documents, and `targets` of exec plans / results at the same time, and regenerates the list and derived views.
- When the destination ID is already in use, it ends with an error without rewriting anything, so no partial application remains.
- When writing fails partway, it puts the tickets, events, and references back as they were before the command. Once you remove the cause shown, you can run the same command again. If some files cannot be put back, it stops and shows those files and how to fix them. Renaming with `register update --topic` works the same way. A forced termination of the process or a power failure is not rolled back, so check the remaining changes with `git status`.
- You can choose any unused ID as the destination ID. It does not collide with later automatic assignment (see “Assigning PJR-IDs”).

### 4.2. PR approval for matters reserved for the PO

For matters that need the approval of the PO in the delegation of authority section of the project charter (matters reserved for the PO), use review approval of a pull request together with filing a decision ticket. With only a text string in a cell of the ticket, the author and approver are not separated and it can become self-approval, so guarantee the approver, the approval date and time, and the diff approved on the platform side.

- Keep the decision ticket permanently in the repository as the SSOT of the content of the decision (background, options, decision, and reason).
- Use the pull request to guarantee the approval event (who approved what and when).
- Mutual links: Record the PR URL and merge SHA as body text in the approval section of the ticket, and write the `id` of the target decision ticket in the PR description. Copying the PR URL and merge SHA into the body makes it possible to trace the fact of approval within the repository alone, without depending on the platform.

Perform the approval flow in the following order.

1. Record the content of the decision in the decision ticket.
2. Create the diff to be approved as a pull request, and write the `id` of the target ticket in the PR description.
3. The PO reviews and approves the PR. Approval by the author themselves does not count as approval, for separation of duties.
4. After the merge, write back the approval date, approver, what was approved, and evidence links (PR URL and merge SHA) in the approval section of the ticket or the charter.

See `Approval gates and conditions for enforcing a PR` in the [[specdojo:git-branching-standard|Git Branching Standard]] for the assessment conditions of PR approval, and “Setting CODEOWNERS and branch protection” in the [[specdojo:branch-workflow-guide|Branch Workflow Guide]] for setting branch protection and `CODEOWNERS`. Define the range of matters reserved for the PO, and the policy for branch protection and `CODEOWNERS` (the branches to protect, and the users or teams that approve), in the charter and register items of the project. Normal updates of deliverables by planned tasks on the schedule and daily agent commits are out of scope of PR approval.

### 4.3. Assigning PJR-IDs

- The random part of a PJR-ID is a 4-character random value from a 32-character set of uppercase letters and digits excluding ambiguous characters (`I` / `L` / `O` / `U`). Example: `PJR-4B7K`.
- `register add` creates the ticket in the current working tree, and draws again for candidates that match an existing ID or a simple blocklist of inappropriate words.
- Automatic routing to the integration branch, reserved filing, and the options for synchronization have been abolished. When an abolished option is specified, it ends with an error as an unknown option.

## 5. Operating the dedicated branches

This section shows how to introduce the setting that synchronizes records to dedicated branches, daily merging, recovery from failures, and moving from the old setting. It is mainly for repository administrators to read at setup and at failures.

### 5.1. Synchronization to dedicated branches (v0.10.0)

Synchronization with `sync` is the standard way to run a project. Prepare a remote repository at installation, and enable it before filing the first item. Leave it disabled only when you want to develop locally without a remote, or when you cannot prepare a remote right away. The default value of the setting is `false`, so write it in the settings to enable it.

When you set `projects.<project-id>.sync.enabled` in the [[specdojo:specdojo-config-reference|Configuration Reference]] to `true`, `--commit` records and commits in a dedicated worktree and pushes to the configured remote. There are two dedicated branches for recording, one per kind: the tickets and events of the register go on `project/<project-id>/sync/register`, and the execution events of the schedule go on `project/<project-id>/sync/exec-events` (the names are the default values). In addition, there is `project/<project-id>/sync/routine-reports`, which carries the reports of `routine publish`. The former `register_sync` (the form that puts both on one branch) was abolished in 0.19.0. Follow “Moving the dedicated branch from `register_sync` to `sync`” to move. For filing via `external_projects`, update the other side to v0.10.0 or later and enable synchronization in the project of the other side.

“Operating the dedicated branches” in the [[specdojo:command-reference-register|CLI Command Reference (register)]] is the authoritative source for the arguments, content of the checks, and output of `--dry-run` of `register branch-push`, `branch-refresh`, `branch-merge`, `branch-guard`, and `branch-check`.

#### 5.1.1. Introducing synchronization

Create the repository as private for a project you do not publish, and as public for a project you publish. When in doubt, make it private.

When you enable `sync` in a public repository, the content of the register (issues, risks, the background of decisions, names of people in charge, and so on) is published each time an item is filed. Even if you make the repository private later, content copied while it was public cannot be taken back. If you do not publish the register, place the project in a private project repository, and connect the public product repository with `repos`.

Proceed in the following order. The order is the same when you enable it later, and items filed only locally enter the remote together with develop. When you enable it later, first let running runs finish and commit the uncommitted changes to tickets.

1. Create an empty repository, register it as a remote, and push `main` first, because some hosting services make the first pushed branch the default branch. The user, not the orchestrator, creates the repository and pushes `main`.

   ```bash
   git remote add origin <url>
   git push -u origin main
   ```

2. Confirm that `projects.<project-id>` of `.specdojo/specdojo.config.json` has `"sync": { "enabled": true }`. In the first setup, `project add --sync` writes it, and it is in the first commit on `main`. When you enable it later, write it on a branch cut from `main` (change `false`, written when you chose to work only locally, to `true`) and commit it; after the user merges it into `main`, merge `main` into the integration branch (develop below) too. In a repository that keeps the settings on develop, write and commit it on develop.
3. Put develop in the remote. The dedicated branches are created from develop on the remote.
4. Create the dedicated branches with `register branch-push`.

   ```bash
   specdojo register branch-push --project prj-0001 --dry-run
   specdojo register branch-push --project prj-0001
   ```

When the same repository has several projects, carry out 2 for all projects at once, and 3 and 4 for each project. For a project you decide to run only locally, write `"sync": { "enabled": false }` (`project add --no-sync` writes the same value). While the register is empty, `orchestrator brief` guides a project without the `sync` setting through this preparation before filing.

At the first synchronization, other users can create the local branch and worktree from the remote. An existing dedicated worktree is reused, and if there is none, it is created and kept. In an environment that needs untracked rosters and so on, prepare the dedicated worktree in advance and perform the necessary setup. Uncommitted changes in the original worktree are not copied to the dedicated branch.

You do not need to run `npm ci` in the dedicated worktree. The pre-commit entry point that `specdojo init` distributes (`tools/specdojo-pre-commit.mjs`) looks for tools such as markdownlint and prettier in `node_modules` of the main working tree when the current working tree has no `node_modules`. The files checked remain those of the current working tree, and when neither has `node_modules`, it outputs in one line that it skipped the check, and skips it.

#### 5.1.2. Daily merging and updating

Merge the dedicated branches into develop in one direction. Before working on develop (or a feature), run `specdojo register branch-merge --project <project-id>`. The merge commit goes into develop through a normal PR. The documentation site also reads the merged tickets.

- `exec run --register`, `exec run --task` / `--auto`, `exec resume`, `exec cycle`, and `exec plan` merge automatically before reading tickets or tasks. `--auto --loop` also merges each time it starts the next round. You can also execute an item just filed without running `register branch-merge` first.
- Worktree execution (`exec run --register --worktree`) merges before creating the worktree of each item and before resuming, only when the records of that item or of an item it depends on have increased. The merge after a successful integration is made once, at the end of the run, and brings in the records of the items integrated in that run together. A run that uses post-review merges after each integration, because post-review reads the ticket at the integration destination.
- During the run, the `review` and the response of an integrated item are only on the dedicated branch, and the ticket at the integration destination stays in its earlier state until the merge at the end of the run. Run `register branch-merge` to check an item during the run. When the merge at the end of the run fails, the command shows the cause with exit code 1. The items are integrated and the records remain on the dedicated branch, so fix the cause and run `register branch-merge`.
- The subject of the merge commit names the items of the merged records. A forgotten merge is warned about when the register views are rebuilt and by `guarded-push` of the integration branch.
- When the automatic merge fails (because of a conflict, staged changes, being offline, and so on), it stops with exit code 1 without starting anything. Fix the cause shown, confirm with `register branch-merge`, and then run the same command again.
- See “register branch-merge” in the [[specdojo:command-reference-register|CLI Command Reference (register)]] for the range of other commands and for skipping the merge.
- On develop, do not directly change tickets and events or the events of exec. If you place `register branch-guard` in a pre-commit or pre-push hook or in CI, you can stop direct changes. `init --lefthook` and `config scaffold --lefthook` distribute this check as `register-branch-guard` of pre-commit.
- Check pushes to the dedicated branches with `register branch-check`. The pre-push entry point that the same scaffold distributes (`tools/specdojo-pre-push.mjs`) runs it automatically only for pushes to the dedicated branches. You can also run the same command in CI.
- Renaming and renumbering that rewrite referring documents outside the register stop before writing on the dedicated branch, so handle them with a normal feature and PR.

Follow the [[specdojo:git-branching-standard|Git Branching Standard]] for preparing the migration of hooks and CI.

The dedicated branches do not merge develop, so workflow and configuration files changed on develop remain old. To deliver the changes of develop to the dedicated branches, update develop on the remote and then run the following.

```sh
specdojo register branch-refresh --project prj-0001 --dry-run
specdojo register branch-refresh --project prj-0001
```

Do not merge develop into a dedicated branch by hand. If a commit not on the remote gets in, the check stops it, and the merge commit is flattened by `pull --rebase` of a later synchronization. After the refresh, when you return it to develop with `register branch-merge`, only the difference in the records goes in.

#### 5.1.3. Where each operation records, and locks

Locks are separate for each dedicated branch. The locks that each operation takes are as follows, and while waiting, it shows the lock it is waiting for.

| Operation                                                                          | Lock taken                                                                    |
| ---------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| `--commit` of register, `exec run --register`                                      | Lock of the register branch (does not wait for the `register lifecycle` slot) |
| claim, complete, and so on of schedule                                             | Lock of the exec-events branch                                                |
| `register branch-push`                                                             | Lock of the target branch and the common lock (both until the end)            |
| `register branch-merge`, and the merge at the start of exec and during integration | `register lifecycle` slot (also the common lock, only during fetch)           |
| Fetch to the original worktree, creation of the dedicated worktree                 | One common lock per repository (only during that time)                        |

When the synchronization of schedule is busy, run the command again after the processing ends.

claim, complete, and so on of schedule also commit and push only the events in `execution_path/exec/events/` to the dedicated worktree of the exec-events branch. Reading events also refers to that branch, and a claim on a task already claimed is refused. For the form of the commit subject, see “Recording execution records” in the [[specdojo:schedule-operation-guide|Schedule Execution Operation Guide]].

`exec run --register` also commits and pushes start, review, waiting, and the close of post-review to the register branch. The executor edits the ticket in the running worktree as before, and the runner transfers the edits to the dedicated branch after validation and before the commit of exec. The transfer obtains the latest state, aligns the status fields with the values on the dedicated branch, and merges the body three-way. Edits that do not overlap are both kept, and on a conflict or push failure it stops, leaving the original edits. The unvalidated body of a failed run is not transferred and is kept in the worktree for resuming. The commit of exec does not include tickets and events. The run records, grade, and deliverables remain on the original execution path.

In the current design, no single operation writes to both branches. If one does, publish them one at a time in the order register, exec-events, without undoing. When exec-events fails, publish it with `specdojo register branch-push --project <project-id> --sync exec-events`, and then run the operation again.

#### 5.1.4. Moving the location of the dedicated worktree

The location of the dedicated worktree changes when you write or delete `sync_worktree_root`, and when you move from the former default location (under the Git common directory) to the current default location (`<worktree_base>/.sync/`). See “Location of the dedicated worktrees of the synchronization branches” in the [[specdojo:specdojo-config-reference|Configuration Reference]] for the criteria for choosing the location, such as when recording in the register is slow in a Dev Container, and for the handling of the key. In every case the existing dedicated worktree continues to be used as is, so move it in the following order.

1. When moving with `sync_worktree_root`, write it in the local settings. When moving from the former default location to the current default location, proceed without changing the settings.
2. With `specdojo register branch-push --project <project-id> --dry-run`, confirm that the dedicated worktree of each branch has no uncommitted changes, stopped rebase, or unpublished commits. For a branch using the old location, the new location and the command for `git worktree remove` appear in the `Worktree:` line. If anything remains, remove `--dry-run` and publish it.
3. Delete the old worktree shown with `git worktree remove <old worktree>`. If uncommitted changes remain, Git refuses, so do not add `--force`. The branch and commits are not deleted.
4. The next recording operation (or `register branch-push`) creates the worktree in the new location.

If you delete `sync_worktree_root` and follow the same steps, it returns to the default location.

#### 5.1.5. Recovering from synchronization failures

When a push is rejected because another push got ahead, it does `pull --rebase` and pushes again. It pushes at most 3 times including the first, and if it is still rejected, it stops as a failure. When it is rejected for another reason such as permissions or communication, it stops without retrying.

When the commit failed in a hook and the changes were rolled back (“The register changes were rolled back”), no recovery is needed. Fix the cause and run the same command again.

For other failures, it shows the cause, worktree, branch, and recovery steps with exit code 1. It does not delete recorded files or local commits. Recover in the following order.

1. Fix the communication or permissions. When it stopped on a conflict, correct the conflicting files in the worktree shown and `git add` them. To cancel the rebase, you can return to the original local commit with `git rebase --abort`.
2. If there are uncommitted records, check the content in the worktree shown, and commit it or discard the unnecessary changes. When it stopped because of concurrent claims, confirm the claim to adopt and resolve the unpublished duplicate claim.
3. Share it with `specdojo register branch-push --project <project-id>` (also add `--sync <kind>` if it is shown). It continues the stopped rebase and runs again from `pull --rebase` to push. If conflicts remain, it shows the files and how to fix them, and stops with exit code 1. Do not run the failed `add` again instead of the push.

While there are unresolved records, subsequent synchronization is stopped. After recovery, the next synchronization confirms that the worktree is clean and that the local HEAD is included in the remote, and resumes.

A push stopped at the time limit (`sync.fetch_timeout_seconds`) may or may not have reached the remote. In either case, the local commits remain. If it reached the remote, the next synchronization notices this in the check above and resumes. If it did not, send it with step 3.

### 5.2. Moving the dedicated branch from `register_sync` to `sync`

These are the steps for moving from the one branch of `register_sync` (`project/<project-id>/register`) to the two branches of `sync` (`project/<project-id>/sync/register` and `project/<project-id>/sync/exec-events`). Perform them when no run, queue, or routine is running, so that nothing is recorded in the old branch during the move.

`register_sync` was abolished in 0.19.0. 0.19.0 stops at loading when the settings contain `register_sync`, and does not read the old branch either. Finish steps 1 to 5 before upgrading to 0.19.0, with 0.18.x (0.10.0 or later), which can handle the old branch. Hooks also call the installed CLI, so align everyone's CLI to 0.18.x until the move is finished. If you notice after upgrading to 0.19.0, go back once with `npm install -D specdojo@0.18.0`, follow the same steps, and upgrade again after finishing. `doctor` and `notice list` of 0.19.0 show the notice about this move (`register-sync-removal-0-19`) and the loading error even when the settings cannot be read.

1. Confirm that no run is running (no processes of `exec run`, `exec queue run`, or a routine remain). Next, for each clone (user and environment) that has recorded in the old branch, run `specdojo register branch-push --project <project-id> --dry-run`, and confirm that the dedicated worktree has no uncommitted records, stopped rebase, or unpublished commits. If anything remains, commit it as shown, remove `--dry-run`, and publish it to the old branch. Records that exist only locally cannot be retrieved once you are on 0.19.0 unless you publish them here.
2. On develop, run `specdojo register branch-merge --project <project-id>` to merge all the records in the old branch into develop, and put the merge commit in develop on the remote. When develop is protected, run it on a feature branch cut from develop, put it in develop with a Pull Request, and then update your local develop (“Starting in a normal working tree” in the [[specdojo:branch-workflow-guide|Branch Workflow Guide]]).
3. Create the two new branches from the tip of develop after the merge, and push them. Neither has commits outside the range of the records, so they pass the check.

   ```bash
   git branch project/<project-id>/sync/register project/<project-id>/develop
   git branch project/<project-id>/sync/exec-events project/<project-id>/develop
   git push origin project/<project-id>/sync/register project/<project-id>/sync/exec-events
   ```

4. Replace `register_sync` in `.specdojo/specdojo.config.json` with `sync` (`{ "enabled": true }` becomes `"sync": { "enabled": true }`). If you used your own name in `register_sync.branch`, write the name for each kind in `sync.branches`. Put this change in develop from a feature branch as well (use a Pull Request when develop is protected), and update your local develop. Delete `register_sync`. The two cannot be written at the same time, and in 0.19.0 it stops if `register_sync` merely remains.
5. With the new settings, run `specdojo register branch-push --project <project-id> --dry-run`, and confirm that the two branches created in step 3 become “already on”. The third, `sync/routine-reports`, shows “Would create branch”, so remove `--dry-run` and run it to create the branch. Remove the dedicated worktree of the old branch with `git worktree remove` after confirming its location with `git worktree list`. Also confirm that develop appears in `git branch -r --contains origin/project/<project-id>/register` (all the records in the old branch have been merged).
6. Upgrade to 0.19.0 here. After upgrading, confirm that `specdojo config show` does not stop, and that all three branches are “already on” in `specdojo register branch-push --project <project-id> --dry-run`.
7. Keep the old branch `project/<project-id>/register` until the other users are all on the new settings. Once they are, delete it locally and from the remote. Keep both the old and new branch names as targets of the push checks in CI. The workflow created by `config scaffold --github-actions` of 0.19.0 does not exclude the old branch name from the push checks as a synchronization branch.

After the move, when a user who still has the old settings records in the old branch, move the commits to the new branches by range. `git cherry-pick` the commits of tickets and events in the dedicated worktree of `sync/register`, and the commits of exec events in the dedicated worktree of `sync/exec-events`, and publish them with `specdojo register branch-push --project <project-id> --sync <kind>`. Split a commit that contains both ranges by range before moving it. Do not merge develop into the new branches by hand. Bring in develop with `register branch-refresh`.
