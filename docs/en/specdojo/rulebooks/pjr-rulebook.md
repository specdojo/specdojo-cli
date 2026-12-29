---
specdojo:
  id: specdojo:pjr-rulebook
  type: rulebook
  deliverable_type: project
  status: draft
  target_format: markdown
  recipe: not-needed
  sample: not-needed
  template: not-needed
  based_on:
    - specdojo:rulebook-authoring-standard
  supersedes:
    - pjr-index-rulebook
  translated_from:
    locale: ja
    source_hash: bdd2a464a2f820e46038cc81c43c15307f8e5f4c5fd8e68596d5a8d40466f4fa
    date: "2026-12-28"
---

# Project Register Rulebook

These rules cover how to write the individual register items of the project register (`pjr-XXXX-<topic>.md`), the event log of each item, and the list and derived views generated from them.

## 1. General policy

- Every register item (epic, todo, question, risk, issue, change request, decision, note, or handoff) has exactly one ticket.
- The current values in the ticket frontmatter are the only authoritative source for the item type, item status, priority, owner, dates, conclusion, and origin.
- `events/pjr-XXXX.yaml` is the authoritative source for the audit history of filing, status transitions, and updates. Do not use it to recalculate the current values; validate that it is consistent with the current values in the ticket.
- The H1 of the ticket is the authoritative source for the title, and the body is the authoritative source for the description, basis, history, and response.
- Generate `generated/pjr-index.md` and all derived views (including `controls/generated/`) from the tickets with `register build`. Do not edit them directly, and do not add details of your own or manual corrections to them. Correct the ticket, and run `register build` again.
- `<project-id>:pjr-index` is the document ID of `generated/pjr-index.md`. Include `controls/**/generated/` in the limited scan targets of the doc-index, and run `index build` after `register build`.
- When this document refers to the classification of a register item, it writes `item_type`, to distinguish it from `type` (`project`), which is the document type. `--type` of the CLI specifies `item_type`.
- The ticket template differs by `item_type`, and `register add` chooses it according to the table in `Content requirements`. Because `template` in the frontmatter can declare only one template, set it to `not-needed`; that table is authoritative for the mapping.
- `docs/specdojo/schemas/v1/register-item-frontmatter.schema.yaml` (tickets) and `docs/specdojo/schemas/v1/register-events.schema.yaml` (events) are the authoritative sources for value types and enums, and the [[specdojo:register-operation-guide|Register Operation Guide]] is the authoritative source for how to choose commands and for examples. Do not restate them in this document.
- **Common operation**: Follow the member definitions of the adopting project for role assignments, and the [[specdojo:document-metadata-standard|Document Metadata Standard]] for approval, revision and retirement, and carrying unresolved matters over to the register. Register commands update the `status` of a ticket according to `Transition criteria for the ticket status`. Handle document formatting and lint in the validation of the repository, and do not include them in the done criteria of a ticket.

## 2. File naming and IDs

### 2.1. ID conventions

- Make the display ID of a register item `PJR-XXXX`. For `XXXX`, use four characters from the digits and letters, excluding
  `I` / `L` / `O` / `U`. Example: `PJR-AB12`.
- Make the document ID of a register item `<project-id>:pjr-XXXX-<topic>`. Example: `prj-0001:pjr-ab12-auth-boundary`.
- Make the file name of a register item `pjr-XXXX-<topic>.md`, and make the file name without the extension match the local part of the document ID.
- Write `XXXX` in lowercase in document IDs and file names.
- Start `<topic>` with a lowercase letter or a digit, and use only lowercase letters, digits, and single hyphens;
  do not end it with a hyphen or include consecutive hyphens. Choose a short name that identifies the subject area or the open question.
- Make the event file name `pjr-XXXX.yaml`, without the topic. Use the lowercase form of the ID.

### 2.2. Location conventions

- Place tickets directly under `docs/ja/projects/<project-id>/controls/project-register/`.
- Place the event log of each item under `events/` in the same directory, with one file per ticket.
- Generate the list of register items at `docs/ja/projects/<project-id>/controls/project-register/generated/pjr-index.md`.
- Generate the auxiliary lists by status, by priority, and by owner, and the list that traces from an original item to the items derived from it, under the same `generated/`.
- Generate the management views of all controls by `item_type` under `controls/generated/`. Do not create copies of generated files under other names.

## 3. Recommended frontmatter

The [[specdojo:document-metadata-standard|Document Metadata Standard]] and `deliverable-frontmatter.schema.yaml` are the authoritative sources for the types and allowed values of the common fields (such as `id`, `type`, and `status`), and for which fields are required.

| Field             | Value                                        | Required          | Description                                                                                                                                                                                                                           |
| ----------------- | -------------------------------------------- | ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `type`            | `project`                                    | Yes               | Document type                                                                                                                                                                                                                         |
| `rulebook`        | `specdojo:pjr-rulebook`                      | Yes               | Declares the ID of this rulebook                                                                                                                                                                                                      |
| `part_of`         | Array that contains `<project-id>:pjr-index` | Yes               | The list the item belongs to                                                                                                                                                                                                          |
| `item_type`       | Classification of the register item          | Yes               | Classification of the register item                                                                                                                                                                                                   |
| `track`           | Identifier of a track                        | Required for epic | The track the epic is responsible for. Do not specify it for any other `item_type`                                                                                                                                                    |
| `domains`         | Array of domain strings                      | Optional          | The domains the epic covers. Do not specify it for any other `item_type`                                                                                                                                                              |
| `item_status`     | Item status                                  | Yes               | Processing status of the register item                                                                                                                                                                                                |
| `priority`        | Priority                                     | Yes               | Priority of the response                                                                                                                                                                                                              |
| `difficulty`      | Difficulty                                   | Optional          | Difficulty of the work, used to route it to an agent. When omitted, the agent is chosen automatically                                                                                                                                 |
| `owner`           | Main person in charge or role                | Optional          | Main person in charge or role                                                                                                                                                                                                         |
| `registered_at`   | Date and time of filing                      | Optional          | Date and time of filing                                                                                                                                                                                                               |
| `due_on`          | Date                                         | Optional          | Due date of the response or decision                                                                                                                                                                                                  |
| `start_on`        | Date                                         | Optional          | Planned start date of the epic. Do not specify it for any other `item_type`                                                                                                                                                           |
| `completed_at`    | Date and time                                | Conditional       | Date and time of completion, rejection, or decision                                                                                                                                                                                   |
| `block_reason`    | Reason                                       | Optional          | Most recent reason for moving to `waiting`                                                                                                                                                                                            |
| `conclusion`      | Summary of the conclusion                    | Optional          | Summary of the conclusion when the item ends                                                                                                                                                                                          |
| `derived_from`    | Array of register item IDs                   | Optional          | Register items that led to the filing of this item                                                                                                                                                                                    |
| `depends_on`      | Array of register item IDs                   | Optional          | Preceding register items that must be completed before execution                                                                                                                                                                      |
| `approach`        | Approach                                     | Optional          | Approach used to create or correct the target                                                                                                                                                                                         |
| `target_path`     | Path relative to the repository root         | Optional          | Path of a deliverable created without a catalog                                                                                                                                                                                       |
| `target_rulebook` | Rulebook ID                                  | Optional          | Rulebook ID of the target deliverable                                                                                                                                                                                                 |
| `targets`         | List of doc IDs                              | Optional          | List of the doc IDs of the documents to change                                                                                                                                                                                        |
| `sources`         | Array of document IDs and paths              | Optional          | Read-only documents and files used as examples to follow with `*-authoring`. Do not specify it with any other `approach`                                                                                                              |
| `autopilot`       | `approved`                                   | Optional          | Approval to run the item in the night queue with its stated done criteria. When omitted, the item is not put in the night queue                                                                                                       |
| `commit_type`     | Conventional Commits type                    | Optional          | Type of the commits made from the item. When omitted, it is decided from `item_type` and the configuration                                                                                                                            |
| `commit_scope`    | Conventional Commits scope                   | Optional          | Scope of the commits made from the item. Omit it when no scope applies                                                                                                                                                                |
| `read_only`       | `true`                                       | Optional          | Declares that the item only investigates and changes no file other than its ticket. Omit it for an item that changes files, and do not specify it together with `approach`, `targets`, `target_path`, `target_rulebook`, or `sources` |

## 4. Content requirements

### 4.1. Individual register items

- Make the H1 `PJR-XXXX <title>`.
- Include in the body all the sections of the template for the `item_type` (the required sections), in this order. Do not delete a section with nothing to write; write `-`.
- The required sections count as filled in when no `_TODO_` remains outside code (inline code and code blocks) in the body. `register close` uses this check to decide whether to promote the ticket to `ready`.

| `item_type`      | template                               | Required sections                                                                                          |
| ---------------- | -------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `epic`           | `specdojo:pjr-epic-template`           | Overview, Scope (track and domains), Done criteria, Child items, Results, Related documents                |
| `todo`           | `specdojo:pjr-todo-template`           | Overview, Inputs, Done criteria, Work items, Results, Related documents                                    |
| `question`       | `specdojo:pjr-question-template`       | Question, Inputs, Background, Candidate answers, Answer and conclusion, Approval, Related documents        |
| `decision`       | `specdojo:pjr-decision-template`       | Background, Options considered, Decision, Rationale, Approval, Impact and follow-up, Related documents     |
| `note`           | `specdojo:pjr-note-template`           | Notes, Background and context, Follow-up, Related documents                                                |
| `handoff`        | `specdojo:pjr-handoff-template`        | From and to, Valid approval scope, In progress, Awaiting decisions, Cautions, Related documents            |
| `risk`           | `specdojo:pjr-risk-template`           | Risk, Inputs, Impact assessment, Response, Monitoring, Related documents                                   |
| `issue`          | `specdojo:pjr-issue-template`          | Issue, Inputs, Impact, Response, Results, Related documents                                                |
| `change-request` | `specdojo:pjr-change-request-template` | Change request, Inputs, Impact assessment, Review and decision, Implementation tracking, Related documents |

- In the `Inputs` section, record as a bullet list the premises, constraints, and delegated scope obtained in a dialogue, and write `-` when there are none. Keep them separate from the done criteria and from the conditions for settling an answer, and do not copy them into the done criteria. An existing ticket without this section can still be read; the section is added the first time its inputs are updated.
- In the approval section, record the approver, approval method, and evidence. Follow the Register Operation Guide for how to choose the approval method.
- For an `epic`, record the domains and boundaries in the scope, the conditions for judging the child items and the schedule in the done criteria, and the basis on which a person judged the epic complete in the results.
- File child todos from the epic, and record the epic in `derived_from`. The view by epic shows only direct children; statuses are not aggregated and the epic is not closed automatically.
- For a `handoff`, build the in-progress section from the register and `exec status` (`specdojo orchestrator handoff` builds and files it), and in the section on awaiting decisions, write only references to items filed separately, such as a `question`. Move the parts of the valid approval scope and the cautions that apply for a long time to the playbook or to the inputs of a ticket.
- In the related documents, show the basis, the affected documents, and where follow-up is tracked by document ID.
- When a result or conclusion is still undecided before the item ends, use `-` or a common label, and do not mix it with content that has been decided.

### 4.2. Generated list and derived views

| Generated file                       | Content                                                       |
| ------------------------------------ | ------------------------------------------------------------- |
| `generated/pjr-index.md`             | List of all tickets, including `depends_on`                   |
| `generated/pjr-views-by-status.md`   | Auxiliary list by status                                      |
| `generated/pjr-views-by-priority.md` | Auxiliary list by priority                                    |
| `generated/pjr-views-by-owner.md`    | Auxiliary list by owner                                       |
| `generated/pjr-derived-items.md`     | List of original items and the items derived from them        |
| `generated/pjr-epic-items.md`        | Direct child items of each epic and their statuses            |
| `generated/pjr-handoffs.md`          | Handoffs waiting to be received and handoffs already received |
| `generated/pjr-dependent-items.md`   | List for looking up subsequent items from a preceding item    |
| `generated/pjr-inbox.md`             | Open items that came from elsewhere and have not been triaged |
| `controls/generated/pm-*.md`         | Management views by `item_type`                               |

- Make the standard columns of the list ID, status, title, description, type, priority, owner, registered date, due date, completed date, conclusion, ticket, and `depends_on`.
- Generate the title from the H1 of the ticket, the description from the body, and the other columns from the frontmatter. Derive the registered and completed dates according to `When to use timestamps and dates`.

### 4.3. Meaning and relationships of structured fields

- Put in a ticket the fields defined by the schema, as shown in the table in “Recommended frontmatter”. When the owner, due date, completion time, or conclusion is undecided, do not save a placeholder (such as `_TODO_`); omit the key (only when there is explicitly no due date, write `due_on: null`).
- `status` is the document maturity (`draft` / `ready` / `deprecated`), and `item_status` is the processing status of the item. Do not treat them as the same axis.
- An `epic` is the authoritative source for the overall plan of its track, and is not executed itself. Make `track` an identifier of lowercase letters, digits, and hyphens that starts with a lowercase letter or a digit. Do not use the same track for more than one epic in a project; the `track` of an epic cannot be deleted. Only when `domains` is omitted is the scope resolved from the timeline kept for compatibility; an empty array explicitly means that there are no target domains.
- Derive the order of the overall plan from `depends_on` between epics, the scope from `domains`, and the period from `start_on`, the records of start and completion, and `due_on`. Do not make dependencies between epics circular. Follow `Checking the overall plan` in the Register Operation Guide for how start and end dates are determined.
- Use `block_reason` for the most recent reason for waiting or failure while the item is `waiting`, and `conclusion` for the conclusion when the item ends. When the item moves from `waiting` to another status, `block_reason` is deleted from the current values, and the deleted reason remains in the event log.
- In `derived_from`, record an original item in the same project as `PJR-XXXX`, and one in another project as `<project-id>:PJR-XXXX`. Do not use a self-reference, an item that does not exist, or a project that is not configured. The local integration branch of the other project is authoritative for whether its item exists.
- `depends_on` expresses the execution order, and `derived_from` expresses where the item was filed from. Do not infer one from the other or copy between them. Use the same reference format and existence check as for `derived_from`; IDs that do not exist, self-references, and circular dependencies, including those across projects, are refused before recording and in `register build`. However, `register build` only gives a `WARN:` when an item in another project is not found or cannot be read.
- Allow execution only when all preceding items are `done` / `decided`. `rejected` / `deferred` do not satisfy a dependency. Do not change the status to `waiting` automatically because of a dependency.

### 4.4. When to use timestamps and dates

- Record filing and ending by completion, decision, or rejection as instants, and save them in `registered_at` / `completed_at` in UTC, in RFC 3339 with second precision (`YYYY-MM-DDTHH:MM:SSZ`). `deferred` has no `completed_at`.
- The planned start date and the due date are not instants but calendar days in the project time zone, so keep `start_on` and `due_on` as `YYYY-MM-DD`. Omit `start_on` when it is undecided.
- “Registered” and “Completed” in the list and derived views are display values derived by converting the saved date and time to the register time zone of the project. Do not save them again as dates in the ticket.
- Register commands record the date and time; a value entered afterward must also have a time zone, and is converted to UTC before it is saved.

### 4.5. Register events and boundaries of responsibility

- Git handles storage, distribution, and diff review, but do not make Git commits the authoritative source for reconstructing the history.
- Make the root of an event file a YAML array, and append events from oldest to newest. Place one file per item, so that parallel updates of different items do not conflict in a shared log.
- Follow the register-events schema for the fields and actions of an event. Link each event to the one before it with the `item_status` before and after the transition and the ID of the previous event.
- As the actor, record the nickname of the person who made or approved the decision, the agent that executed the work, or a reserved actor. Do not use a Role code such as `PO` as the actor, and do not substitute `specdojo-orchestrator` for the person who made the decision. Follow the Register Operation Guide for the accepted names.
- When the same operation is run again on the same current values, do not add a new event. Do not resolve duplicates by replacing or deleting existing events.
- `register build` validates the one-to-one correspondence between tickets and event files, the uniqueness of event IDs, chronological order, references to the previous event, the chain of statuses before and after each transition, and agreement between the status in the latest event and `item_status` in the ticket. Do not ignore an invalid event and generate the list.

## 5. Writing guidance

### 5.1. Writing a ticket

- In the background, write the facts that made registration necessary, the constraints, and the due date of the decision or response.
- For assessments and options, write comparable viewpoints and the basis for them; do not fix only the conclusion first.
- In the response or decision, write the scope that was carried out or adopted, and the scope explicitly excluded.
- In the results or conclusion, write the basis for judging the item complete, and the follow-up.
- When you find a problem or follow-up work during execution and file another register item for it, always record the originating item in `derived_from`. Use the same relationship when filing a todo from a decision, and do not also write where the follow-up is tracked in the body of the decision. Do not rewrite follow-up references in existing bodies just for migration.
- When you know which documents will definitely change, declare their document IDs in `targets`. `targets` is used to verify during agent execution that all of them were covered (target coverage). Omit it when the documents are unknown or when you do not want to fix the targets.
- When you declare `approach`, exactly one entry in `targets` is normally required. For `cross-deliverable-check`, two or more entries are required. For `*-authoring`, write the ID of the new kata as the one entry, and put the examples to follow in `sources`. Resolve a target deliverable from the catalog first; for a new document not in the catalog, record both `target_path` and `target_rulebook`. For `*-maintenance`, make the target the doc ID of a kata of the type that corresponds to the name. Do not use an ID that cannot be resolved, or a target whose type does not match the `approach`. Follow `Proceeding without a deliverable catalog` in the [[specdojo:ryu-guide|Ryu Guide]] and the [[specdojo:command-reference-register|CLI Command Reference (register)]] for how each approach is resolved without a catalog and when it is refused.

### 5.2. Structured fields and generation

- Create new items with `register add`, and do not omit the ticket for any `item_type`.
- Change structured fields with `register update`, and the item status with the status transition commands.
- `register add`, status transitions, `register update`, and `register renumber` record the current values in the ticket and the event in the log of the item. There is no path for editing the list and reflecting it in the tickets.
- Change an ID with `register renumber`, and change `<topic>`, when the subject has changed, with `register update --topic`, so that the file name and document ID of the ticket, the references in other documents, and the generated views stay consistent.

### 5.3. Transition criteria for item_status

#### 5.3.1. Criteria for ending an item, by item_type

Use the normal terminal `item_status` when the purpose for which the item was registered has been achieved.

| `item_type`      | Normal end | Transition condition                                                                                            | What to leave in `conclusion`                             |
| ---------------- | ---------- | --------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| `epic`           | `done`     | A person judged, from the child items and the schedule, that the completion standard of the track is met        | Basis for the judgment and remaining issues               |
| `todo`           | `done`     | All the done criteria in the ticket are met                                                                     | What was done and the basis for confirming completion     |
| `question`       | `decided`  | The answer to the question has been confirmed, and it is possible to determine whether follow-up work is needed | The answer that was settled                               |
| `decision`       | `decided`  | The options, rationale, and impact have been recorded, and the necessary approval has been obtained             | The decision                                              |
| `note`           | `done`     | The content was moved to another item or document, or the note became outdated and is no longer used            | Where it was moved or why it is outdated (required)       |
| `handoff`        | `done`     | The next session, LLM, or person has read and received the handoff                                              | Summary of what was received                              |
| `risk`           | `done`     | The risk disappeared without materializing, or the response is finished and tracking is no longer needed        | Basis for its disappearance or for the completed response |
| `issue`          | `done`     | The problem has been resolved, and the necessary checks are finished                                            | How it was resolved and the results of the checks         |
| `change-request` | `done`     | The adopted change has been applied to its targets, and the necessary checks are finished                       | What was applied and the results of the checks            |

- An `epic` uses the same item statuses and exceptional endings as a todo. It is not a target of `exec run --register`, and filters and the night queue also skip it. Carry out the concrete work in child todos.
- File a `handoff` when switching sessions or LLMs, and use only the statuses `open` (waiting to be received) and `done` (received). Run `register close` with the actor that received it in `--by`. An open handoff is one that has not been read yet. It is not a target of `exec run --register`, and filters and the night queue also skip it.
- Do not leave a matter that awaits a reply from the user in the body of the handoff; file it separately as a `question`. Closing the handoff does not close the matters that are still waiting.
- `open` for a `note` does not mean that it has not been handled; it shows that the record can still be updated. When a response, answer, or decision becomes necessary, file another item that suits the purpose. Set a note that is no longer used to `done` with `register close --conclusion <text>`, and return it to `open` with `register reopen` if it becomes necessary. It also becomes `done` when `--status` of close is omitted; do not use other statuses such as `decided`.

#### 5.3.2. Ending tracking exceptionally

A `note` can be set to `done` with close, but do not use `rejected` or `deferred` for it. For items other than a `note` or `handoff`, tracking may be ended under the following conditions even when the normal end has not been reached.

| `item_status` | Condition for use                                                                                                                                               | What to record                                                                       |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| `rejected`    | It has been decided that the item is outside what will be handled, answered, or decided, that its premise does not hold, or that the change will not be adopted | Record the reason for not adopting it and, if necessary, where it is tracked instead |
| `deferred`    | Tracking is stopped for now, and a condition for resuming or a time for reevaluation has been set                                                               | Record the condition for resuming or the time for reevaluation                       |

- Do not use `rejected` in place of completion or a decision; use it only when it has been decided not to carry out or adopt the item. When a `question` / `decision` has obtained an answer or decision, use `decided`; use `rejected` only when the question or decision itself is no longer needed.
- `deferred` is a terminal status in terms of transitions, but it does not mean completion. Use `register reopen` to resume.
- When a `risk` is accepted and monitoring ends, record the decision to accept it and the residual impact in `conclusion`, and then set it to `done`. When the premise of the risk was wrong, use `rejected`.

#### 5.3.3. Ending without going through intermediate statuses

A transition to a terminal status does not presuppose that the item has gone through `in-progress` / `waiting` / `review`. An item may be ended directly from `open`.

- For an item completed before a person or an interactive orchestrator recorded its start, do not record `start` retroactively. For an item run with `exec run`, the runner records `start`.
- When an item does not go through an intermediate status, record in `reason` of the terminal event who handled it and by which path, and leave what was done and the validation results in the results of the ticket (because there is no exec plan / result / evidence).

### 5.4. Transition criteria for the ticket status

| `status`     | Meaning                                                               | When the transition occurs                                                |
| ------------ | --------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| `draft`      | Just created. The required sections are not finalized                 | When `register add` generates the ticket                                  |
| `ready`      | The required sections are finalized, and no `_TODO_` remains          | When `register close` determines that the required sections are filled in |
| `deprecated` | Rejected or discarded, and its maturity no longer needs to be tracked | When `register reject` is run                                             |

- Follow `Individual register items` for the required sections and how they are checked.
- `reopen` does not erase past results; append the reason for reopening and the new state of the response to the body of the ticket.

### 5.5. Change requests and impact analysis

First write the impact of a change request in the table in `Impact assessment` of the ticket. For a small change that can be reviewed and decided from the table alone, do not create an impact analysis (`imp-*`). When any of the following applies, split off an impact analysis document for each area it applies to.

- Multiple targets are affected, and the need for change, degree of impact, and response must be judged separately for each.
- Coordination of multiple owners or due dates, data migration, or coordination with an integration partner is needed.
- There are unresolved matters to decide before starting, and they must be tracked with a due date and an owner.

When splitting off an impact analysis, do the following.

- Of the four kinds, business (`imp-business`), data (`imp-data`), interface (`imp-interface`), and operations (`imp-operations`), create only those needed.
- Create the impact analysis in a `todo` filed from the change request, and record the change request in `derived_from` of the `todo`.
- In the ticket of the change request, leave only the conclusion in the table in `Impact assessment`, and link to the impact analysis from `Related documents`.
- Follow `File naming and IDs` and `Recommended frontmatter` in the rulebook of each impact analysis (e.g. the [[specdojo:imp-business-rulebook|Impact Analysis (Business) Rulebook]]) for the location, file name, document ID, and how to write `based_on`.
- When you change `<topic>` of the ticket, also rename the directory of the impact analysis to match the file name of the ticket. Do not change the file names and document IDs of the impact analysis, because they do not contain the topic.

## 6. Prohibited content

| Prohibited content                                                                                                                                           | Reason                                                                                          |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------- |
| Introducing synchronization between the list and the tickets, writing back from the list to the tickets, or criteria for deciding whether to create a ticket | Every item has a ticket, and the list is generated in one direction from the tickets            |
| Managing structured fields redundantly in the body of the ticket or in another authoritative source                                                          | The current values in the ticket frontmatter are the only authoritative source                  |
| Using values not defined in the schema for `item_type` / `item_status` / `priority` / `difficulty`                                                           | The schema is the authoritative source for value types and enums                                |
| Saving in `registered_at` / `completed_at` a value with an offset other than UTC, a value without a time zone, or only a calendar day                        | Instants are recorded in UTC in RFC 3339 with second precision, and dates are derived from them |
| Omitting `<topic>` from the document ID of a ticket, or using a local ID that differs from the file name                                                     | The document ID and the file name no longer match, and references cannot be traced              |
| Moving an item to a terminal status while a required section is left empty with only its heading                                                             | The basis of the completion or conclusion can no longer be checked from the ticket              |
| Adding a status transition whose actor did not perform it, just to make the records look consistent                                                          | The audit history disagrees with what actually happened                                         |
| Adding, correcting, reordering, or deleting entries in `events/pjr-XXXX.yaml` by hand (use register commands also when the history must be corrected)        | It destroys audit events                                                                        |
