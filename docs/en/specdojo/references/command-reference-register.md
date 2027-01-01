---
specdojo:
  id: specdojo:command-reference-register
  type: reference
  status: draft
  part_of:
    - specdojo:command-reference
  translated_from:
    locale: ja
    source_hash: 0b6059d1e4d241472d62cbf54c6afcf339e25c7dfe1eb277e261262022c51e84
    date: "2027-01-01"
---

# CLI Command Reference (register)

This document describes the uses, typical examples, and main options of `register`.

**Scope**

- The subcommands of `register`

**What you can look up here**

- The use and execution examples of each subcommand, the main options, the values accepted and the conditions for refusal, and the operations on the dedicated branches

**Where to find details**

- See the [[specdojo:command-reference|CLI Command Reference]] for the common options, the stability categories, and where the other commands are described.
- See the guides listed in “Related guides” for operational decisions and procedures.

## 1. register

`register` handles the project register, whose authoritative source is the register tickets, and its generated views.

| Command                   | Use                                                                          | Example                                                                             |
| ------------------------- | ---------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| `register scaffold`       | Initializes the register directory and the generated views                   | `specdojo register scaffold --project prj-0001`                                     |
| `register add`            | Adds an item such as an issue / todo / question                              | `specdojo register add --project prj-0001 --type issue --title "Matter to confirm"` |
| `build --only register`   | Generates the list of register items and the derived views from the tickets  | `specdojo build --only register --project prj-0001`                                 |
| `register update`         | Updates a register item                                                      | `specdojo register update --project prj-0001 --id PJR-001 --owner PM`               |
| `register start`          | Changes an item to in-progress                                               | `specdojo register start --project prj-0001 --id PJR-001`                           |
| `register wait`           | Changes an item to the waiting status                                        | `specdojo register wait --project prj-0001 --id PJR-001`                            |
| `register review`         | Changes an item to the review status                                         | `specdojo register review --project prj-0001 --id PJR-001`                          |
| `register close`          | Sets an item to done, and promotes the ticket to `ready`                     | `specdojo register close --project prj-0001 --id PJR-001`                           |
| `register reject`         | Sets an item to rejected, and makes the ticket `deprecated`                  | `specdojo register reject --project prj-0001 --id PJR-001`                          |
| `register defer`          | Sets an item to deferred                                                     | `specdojo register defer --project prj-0001 --id PJR-001`                           |
| `register reopen`         | Reopens a finished item                                                      | `specdojo register reopen --project prj-0001 --id PJR-001`                          |
| `register triage`         | Records the triage of an item in the register inbox                          | `specdojo register triage --id PJR-001 --note "Reason" --by <actor>`                |
| `register changes`        | Counts and lists the changes in the register since it was last read          | `specdojo register changes --project prj-0001`                                      |
| `register renumber`       | Moves a duplicate or colliding PJR-ID to an unused ID                        | `specdojo register renumber --project prj-0001 --id PJR-0137 --to PJR-0140`         |
| `register history`        | Reconstructs the changes from the append-only events and the old Git history | `specdojo register history --project prj-0001 --since 2026-08-01`                   |
| `register log`            | Lists the changes in one line per item, without the bookkeeping              | `specdojo register log --project prj-0001 --since 2026-08-01`                       |
| `register show`           | Shows the latest ticket of one item and the commits that refer to it         | `specdojo register show --project prj-0001 --id PJR-001`                            |
| `register branch-merge`   | Merges the dedicated branches into the current branch in one direction       | `specdojo register branch-merge --project prj-0001`                                 |
| `register branch-guard`   | Detects direct changes to the files to be synchronized                       | `specdojo register branch-guard --project prj-0001 --staged`                        |
| `register branch-check`   | Checks the commits to push to a dedicated branch                             | `specdojo register branch-check --project prj-0001 --commit <sha>`                  |
| `register branch-push`    | Creates, pushes, and recovers the dedicated branches                         | `specdojo register branch-push --project prj-0001`                                  |
| `register branch-refresh` | Merges the integration branch into the dedicated branches                    | `specdojo register branch-refresh --project prj-0001`                               |

Main options:

| Option                                       | Use                                                                                                                                            | Target                                     |
| -------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| `--type <type>`                              | The type of the item (required). The values that can be specified are described later                                                          | `add`                                      |
| `--title <text>`                             | The title of the item (required for `add`)                                                                                                     | `add` / `update`                           |
| `--description <text>`                       | The content and background (the default for `add` is `_TODO_`)                                                                                 | `add` / `update`                           |
| `--priority <priority>`                      | The priority: `high`, `medium`, or `low` (the default for `add` is `medium`)                                                                   | `add` / `update`                           |
| `--owner <role>`                             | The owner (the default for `add` is `_TODO_`)                                                                                                  | `add` / `update`                           |
| `--due <date>`                               | The due date: `YYYY-MM-DD`, `-` (none), or `_TODO_` (the default for `add` is `_TODO_`)                                                        | `add` / `update`                           |
| `--status <status>`                          | For `add`, the item status at filing (default `open`); for `close`, `done` or `decided` (determined from the type when omitted)                | `add` / `close`                            |
| `--input <text>`                             | Records the premises in the ticket (can be repeated; update replaces the list; `-` alone deletes everything)                                   | `add` / `update`                           |
| `--difficulty <difficulty>`                  | The difficulty: `hard`, `medium`, or `easy` (for `update`, `-` deletes it). Used for the difficulty routing of agents in `exec run --register` | `add` / `update`                           |
| `--from <PJR-ID>`                            | Records the item from which this item was filed in `derived_from` (can be repeated; `update` replaces the list; `-` deletes it)                | `add` / `update`                           |
| `--depends-on <PJR-ID>`                      | Records a preceding item in `depends_on` (can be repeated; `update` replaces the list; `-` alone deletes it)                                   | `add` / `update`                           |
| `--batch <file>`                             | Combines multiple items listed in YAML into one recording operation and one commit                                                             | `add` / `update`                           |
| `--track <track>`                            | The track that the epic is responsible for (required for an epic; replaced by update; cannot be deleted)                                       | `add` / `update`                           |
| `--domain <domain>`                          | The target domain of the epic (specified repeatedly; update replaces the list; `-` alone deletes it)                                           | `add` / `update`                           |
| `--start-on <YYYY-MM-DD>`                    | The planned start date of the epic (an existing calendar day; `-` omits or deletes it)                                                         | `add` / `update`                           |
| `--to <PJR-ID>`                              | Specifies the destination PJR-ID                                                                                                               | `renumber`                                 |
| `--registered <datetime>`                    | The date and time of filing (RFC 3339 with a time zone). The execution time when omitted                                                       | `add`                                      |
| `--completed <datetime>`                     | The date and time of completion or rejection (RFC 3339 with a time zone). The execution time when omitted                                      | `close` / `reject`                         |
| `--by <actor>`                               | Records in the append-only event an actor in the rosters or the reserved list                                                                  | `add` / update / transition commands       |
| `--reason <text>`                            | Records the reason for the event (for `wait`, `block_reason` is also updated)                                                                  | `add` / update / transition commands       |
| `--allow-owner-mismatch`                     | Outputs no warning when an actor without the owner's role sets an item to `decided`, and notes it in the event reason                          | `add` / `close`                            |
| `--origin-project <id>`                      | Records the project from which the item was filed in `origin_project` of the add event                                                         | `add`                                      |
| `--origin-repository <name>`                 | Records the repository from which the item was filed in `origin_repository`                                                                    | `add`                                      |
| `--conclusion <text>`                        | Records or updates the conclusion at the end (for `update`, `-` deletes it)                                                                    | `add` / `update` / commands for ending     |
| `--block-reason <text>`                      | Updates the reason for `waiting` (`-` deletes it)                                                                                              | `update`                                   |
| `--autopilot <approval>`                     | The approval for execution in the night queue. `approved` grants it, and `-` cancels it (todos and issues only)                                | `update`                                   |
| `--approval-ref <ref>`                       | The approved plan that is the basis of `--autopilot approved` (`<project>:PJR-XXXX`)                                                           | `update`                                   |
| `--approach <approach>`                      | Specifies the approach of the ticket (for `update`, `-` deletes it)                                                                            | `add` / `update`                           |
| `--target <target>`                          | Specifies the ID of a target document (can be repeated; for `update`, `-` deletes it)                                                          | `add` / `update`                           |
| `--target-path <path>`                       | The repository-relative path of the deliverable (for `update`, `-` deletes it)                                                                 | `add` / `update`                           |
| `--target-rulebook <doc-id>`                 | The rulebook ID of the deliverable (for `update`, `-` deletes it)                                                                              | `add` / `update`                           |
| `--source <ref>`                             | Specifies an authoring source for kata authoring (can be repeated; for `update`, `-` deletes it)                                               | `add` / `update`                           |
| `--commit-type <type>`                       | Specifies the type of Conventional Commits (for `update`, `-` deletes it)                                                                      | `add` / `update`                           |
| `--commit-scope <scope>`                     | Specifies the scope of Conventional Commits (for `update`, `-` deletes it)                                                                     | `add` / `update`                           |
| `--read-only` / `--no-read-only`             | Declares that the item only investigates and changes nothing / removes the declaration (`--no-read-only` is for `update` only)                 | `add` / `update`                           |
| `--topic <slug>`                             | Specifies or updates the topic part of the ticket file name and the document ID                                                                | `add` / `update`                           |
| `--section <name>`                           | The name of the ticket section to replace (the name without the heading number; can be repeated)                                               | `add` / `update`                           |
| `--section-file <path>`                      | The path of the Markdown file that contains the body of the paired section (can be repeated)                                                   | `add` / `update`                           |
| `--append <text>` / `--append-file <path>`   | Adds text to the end of the section in the paired `--section` (cannot be used together with `--section-file`)                                  | `update`                                   |
| `--work-row <No>` / `--work-add <work item>` | Updates a row of the “Work items” table / adds a row to its end                                                                                | `update`                                   |
| `--commit`                                   | Records, regenerates, and commits (and pushes if the synchronization setting is enabled)                                                       | `add` / `update` / `renumber` / transition |
| `-m, --message <message>`                    | Overrides the commit message of `--commit` (can be repeated)                                                                                   | `add` / `update` / `renumber` / transition |
| `--dry-run`                                  | Displays what would change without writing                                                                                                     | `add` / `update` / `renumber` / transition |
| `--since <date>`                             | The start date of the target commits (`YYYY-MM-DD`, including that day)                                                                        | `history`                                  |
| `--until <date>`                             | The end date of the target commits (`YYYY-MM-DD`, including that day)                                                                          | `history`                                  |
| `--id <PJR-ID...>`                           | Limits the items to output (multiple items can be separated by spaces or commas)                                                               | `history`                                  |
| `--status-only`                              | Outputs only additions, deletions, and status transitions                                                                                      | `history`                                  |
| `--limit <count>`                            | The limit on the number of commits to scan                                                                                                     | `history`                                  |
| `--json`                                     | Outputs the events as JSON                                                                                                                     | `history`                                  |

`register add` automatically enters `registered_at` (the date and time of filing) in the ticket frontmatter, and `register close` / `register reject` enter `completed_at` (the date and time of completion or rejection). The values are RFC 3339 in UTC with second precision (e.g. `2026-08-09T14:08:51Z`), and do not depend on the `TZ` environment variable of the OS / container. `register reopen` deletes `completed_at`.

`--by` of `register` accepts only the nickname of a person in `pm-members.yaml` of the project, the nickname or alias of an agent in `.specdojo/agent-members.yaml`, and the reserved actors `SpecDojo`, `specdojo-orchestrator`, `night-orchestrator`, and `coordinator-orchestrator`. The operations allowed for `coordinator-orchestrator` are narrowed. Only the following pass: `add` to other projects (todo, question, and note); updates that change only `--autopilot approved` and `--autopilot -` (and `--approval-ref`) in `update`; and `add` of epics, decisions, todos, questions, and notes and `update` of epics, decisions, and todos within the coordinator project (a project with `coordinator` in its settings). close, reject, defer, reopen, and so on are refused with exit code 1 before recording. All operations are allowed for the other reserved actors. An agent alias is recorded in the event under the actual name of the agent, and an unknown value is refused before writing. When omitted, it is `SpecDojo`. For a decision or approval, specify the nickname of the person themselves, not a Role code such as `PO` or a reserved actor.

When a `question` or `decision` is recorded as `decided` (`close` and `add --status decided`), `WARN:` is output to standard error if the owner (`owner`) is a role and the actor in `--by` does not have that role in the roster of the project where the item is recorded. The recording is not stopped, and the exit code does not change. The same warning is output with `--dry-run`. A reserved actor is treated as an actor without roles. For an intended recording, such as one delegated by the PO, add `--allow-owner-mismatch`: no warning is output, and the fact is left at the end of the event reason in the form `(--allow-owner-mismatch: owner PO)`. The check is not made when `--by` is omitted, when the owner is the name of a person or agent or is undecided, or when no person in the roster has the role.

This warning prevents careless recording; it is not a mechanism that guarantees authority. Because `--by` is self-declared, guaranteeing authority is left to the protection of the integration branch and pull request reviews in multi-person operation.

Specify in `--registered` / `--completed` an RFC 3339 value with a time zone (`2026-08-09T14:08:51Z` or `2026-08-09T23:08:51+09:00`); it is normalized to UTC when saved. A value without a time zone is not accepted, because its interpretation depends on the execution environment. The due date (`--due`) stays `YYYY-MM-DD`, because it is not an instant but a calendar day.

`--commit` of the recording commands acquires the same `register lifecycle` slot of the project as a worktree execution of register, and then performs the recording, the validation and regeneration of derived views equivalent to `register build`, and a commit with a limited pathspec. What is committed is only the tickets, events, and referring documents that the command newly changed; other changes that existed before it started are not included. When the target tickets, events, or referring documents have uncommitted changes from before the start, it stops before recording, to avoid mixing with the existing diff. The default subject is `docs(register PJR-XXXX): <command> <title>`. The default subject of `update` shows the names of the changed sections and fields (for example, `docs(register PJR-XXXX): updated Done criteria, Work items: <title>`). The default subject of a status transition (`start`, `review`, `wait`, `close`, `reject`, `defer`, and `reopen`) has the form that puts what happened first (for example, `docs(register PJR-XXXX): ready for review: <title>`), and the body holds the `Status:`, `Reason:`, `Register-Event:`, and `Refs:` lines (see “Subject and body of recording commits” in the [[specdojo:register-operation-guide|Register Operation Guide]] for the list). Both can be overridden with `-m` / `--message`. As with `git commit -m`, `-m` can be repeated, and each value becomes a paragraph separated by a blank line (the first is the subject, and the second and later are the body). When the commit fails or is interrupted because of a hook and so on, only the files changed by that command and the unfinished commit are returned to the state before it started, the findings of git and the hook (such as the file, line, and rule; up to 20 lines) and the files that were returned are written to standard error, and it ends with exit code 1. When they could not be returned, the files to check and how to fix them are shown. The files that the hook of the commit formatted and staged are returned from the index to HEAD after the commit, and are not left staged. Integration of a schedule task takes the same slot, so an integration that starts in the middle of a recording commit waits for the commit to end instead of failing on the staged files of the recording. `--dry-run --commit` only displays the planned changes, and neither acquires the slot nor commits. With `--commit`, the derived views are not rebuilt each time an item is written; this is combined into one regeneration before the commit. The validation and the derived views in this regeneration share a single reading of the tickets.

With `sync.enabled: true`, recording commands (`add`, `update`, status transitions, `renumber`, and `triage`) read tickets and events from the newer of the local register sync branch and its remote-tracking ref during `--dry-run`. This also applies to `--batch` and `--dry-run --commit`, so items can be checked before intake into the working tree. No files, branches, or dedicated worktrees are changed, and no fetch is performed. Remote changes made since the last fetch are not included. If the refs have diverged, the command stops and asks you to synchronize with `register branch-push --project <id>` first. If neither sync ref exists, or sync is disabled, it reads the current working tree as before. View generation with `build --only register --dry-run` continues to use the current working tree.

“Registered” and “Completed” in the list and derived views are display values derived by converting the saved date and time to `run.register_date_timezone` in the config (an IANA time zone name, default `UTC`).

To have an agent execute a register item, use `exec run --register` (see “exec run” in the [[specdojo:command-reference-exec|CLI Command Reference (exec)]]).

### 1.1. register add

When the ID is omitted, `register add` assigns it automatically, and for the current project it creates a ticket for the type in the current working tree. When another project is specified with `--project` and `--commit` is added, the filing, regeneration, and commit are completed in the worktree that has the integration branch of the target project checked out, or in a temporary worktree that the CLI creates. The ID has a random part of 4 characters from a 32-character set of uppercase letters and digits excluding ambiguous characters (`I` / `L` / `O` / `U`) (e.g. `PJR-4B7K`). The ticket frontmatter is the authoritative source for the type, item status, priority, owner, dates, and conclusion, and `register build` generates the list and derived views from the tickets. All `register` commands write normal output on success to standard output, and error messages to standard error.

When a `todo` is filed and the agent member list (`agent_members_path`, default `.specdojo/agent-members.yaml`) or the settings for running agents (`run.exec_defaults`, default `.specdojo/exec-defaults.yaml`) does not exist, one line on standard error shows the missing files and the command that creates them (`init --exec`). The result of the filing and the exit code do not change. With `--batch`, it is one line however many items there are. Nothing is shown for `--dry-run`, a failed filing, or a filing from another repository.

`--start-on` records the planned start date in `start_on` of an epic. Specifying it for anything other than an epic, and an invalid date, are refused before recording. In `update`, the value is kept when it is not specified, and `-` deletes it. Even when `start_on` is after `due_on`, the record is kept, but `register build` warns, and the period in the overall plan is treated as undecided. See the [[specdojo:register-operation-guide|Register Operation Guide]] for the order of priority of the start date.

`--input <text>` records the premises, constraints, and delegated scope obtained in a dialogue in the `Inputs` section of the ticket body, in the order specified. In `update`, they are kept when it is not specified, and the list is replaced when it is specified. To add to them, specify all of them again including the existing ones; `--input -` alone deletes everything. `-` in add, an empty string, and mixing deletion with other values are refused. When an existing ticket has no such section, it is added at the update. `input` in the event keeps the JSON arrays before and after the change, and an empty one is represented by `-`. A plan generated from register, whether or not it has an approach, contains the inputs in “Ticket inputs (premises)”, separately from the done criteria, only when there are inputs. They are quoted, with a note to read them as premises and not as instructions.

`--commit-type <type>` and `--commit-scope <scope>` record the type and scope of Conventional Commits in `commit_type` and `commit_scope` of the ticket frontmatter. In `update`, they are kept when not specified, and `-` deletes them. The values that can be specified in `commit_type` are the types of Conventional Commits (`feat`, `fix`, `docs`, `refactor`, `test`, `chore`, `perf`, `build`, `ci`, `style`, and `revert`). In `commit_scope`, specify lowercase letters, digits, and hyphens (`^[a-z0-9][a-z0-9-]*$`). A worktree execution of register puts the resolved values in `{type}` and `{scope}` in the templates for the working branch name and the commit and merge messages of the product repository. They are not used for recording in the repository that holds the SpecDojo records.

For an item without `commit_type`, the type is resolved from the settings and the default mapping when it is used, and is not written to the ticket. See “Keys of `repos`” in the [[specdojo:specdojo-config-reference|Configuration Reference]] for the order of priority, the default mapping, and how to write the templates.

`--read-only` declares that the item only investigates and writes the findings in the ticket, without changing any other file, and records `read_only: true` in the ticket frontmatter. Use it for an item that reads documents or code and judges them. In `update`, the declaration is kept when it is not specified, and `--no-read-only` removes it. It cannot be used together with `--approach`, `--target`, `--target-path`, `--target-rulebook`, or `--source`, which express what to change; the combination is refused before recording. `exec run --register` of a declared item works as follows.

- The paths written in the ticket are not read as the range of changes. The run neither waits for the runs of other items that name the same places nor makes them wait.
- It does not stop because there are no product changes.
- When the “Results” section of the ticket (for a `change-request`, the implementation results in “Implementation tracking”) is not written, it stops with the reason `read-only item did not write the results in its ticket`, and the item is set to `waiting`. This applies to `todo`, `issue`, and `change-request`.
- When the agent changed a file other than the ticket and the run records of the item, it stops before integration with the reason `read-only item changed files outside its ticket and run records`, and shows the changed files (up to 50 files and the number of the rest; a product file has the form `<repo>:<path>`). Restore the changes and resume, or, if the item does need to change files, remove the declaration with `register update --id <id> --no-read-only --commit` and then resume.
- The plan and the guidance to the agent state that the item only investigates and changes nothing, and which files may be written.

When you specify `--approach`, the approach and the target are written in the ticket frontmatter. The target to specify in `--target` for each approach is as follows.

| Approach                                 | `--target`                       | How the target is resolved                                                                                                                                                                                                                  |
| ---------------------------------------- | -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Creating or correcting a deliverable     | One document ID of a deliverable | It is resolved with priority given to the deliverable catalog. Even without a catalog, an existing document can be resolved from the document index and the frontmatter, and a new document from the explicitly specified path and rulebook |
| `cross-deliverable-check`                | Two or more existing documents   | As in the description of `cross-deliverable-check` below                                                                                                                                                                                    |
| Maintaining a kata (`*-maintenance`)     | One document ID of a kata        | It is resolved from the document index, and whether it matches the kata type corresponding to the approach is also validated before writing                                                                                                 |
| Creating a kata (`*-authoring`)          | One new kata ID                  | Specify 0 or more authoring sources in `--source`. They are read-only, and are saved in `sources` of the ticket frontmatter                                                                                                                 |
| `catalog-planning` / `strategy-planning` | One `domain:<id>` / `track:<id>` | Specify a unit of work instead of a document ID (described below)                                                                                                                                                                           |

The old input for creating a kata that treats the second and later `--target` as authoring sources is deprecated. This version accepts them as authoring sources in the same way as `--source`, and shows an example of replacing them with `--source` on standard error. The old form in saved tickets is read without a warning.

`sample-maintenance` does not look at `type`; it judges by whether the target `id` ends with `-sample`. The same rule applies to samples of a user's authority. Maintenance of recipes, templates, and rulebooks validates that `type` matches, as before. See the [[specdojo:document-metadata-standard|Document Metadata Standard]] for the conventions on `type` of samples.

The approaches for deliverables that can be used without a catalog are `fully-guided`, `condense`, `recipe-guided`, `freeform`, `retrofit`, `bootstrap`, `finalize`, and `bootstrap-finalize`. `cross-deliverable-dedup` needs a catalog.

`cross-deliverable-check` is an edit that reads a set of documents through before the grading and checks for inconsistencies between the documents. Repeat `--target` to specify two or more existing documents. Write each target as a doc id or as `<repo>:<repository-relative path>`; it is resolved from the index and the path even without a catalog. Specifying only one document, a document that has not been created, or a kata stops the command. Inconsistencies that have a basis are corrected, and those that have no basis are not corrected and are left in the result as candidates for a `question`.

```bash
specdojo register add --project prj-0001 --type todo --title "Cross-check the overview, scope, and success criteria" --owner ARC --approach cross-deliverable-check --target prj-0001:prj-overview --target prj-0001:prj-scope --target prj-0001:prj-success-criteria-and-acceptance-criteria
```

`condense` is an edit that corrects the redundancy of one existing deliverable. It can be resolved from the index and `specdojo.rulebook` even without a catalog. A document that has not been created cannot be specified. See [[specdojo:plan-result-lifecycle-guide]] for the record format and the routing to kata maintenance.

```bash
specdojo register add --project prj-0001 --type todo --title "Reduce the redundancy of the overview" --owner ARC --approach condense --target prj-0001:prj-overview
specdojo exec run --project prj-0001 --register <PJR-ID> --worktree
```

- For a new document, specify `--target-path <repository-relative path>` and `--target-rulebook <rulebook-id>`. They are saved in `target_path` and `target_rulebook` of the ticket. For an existing document, the ID in `--target` is looked up in the index, and its path and `specdojo.rulebook` are used. When the explicit specification contradicts the existing document, it stops.
- A path outside the repository, a symbolic link that points outside, and an existing file with a different ID are not accepted. The same validation is performed at an update, and each specification can be deleted with `--target-path -` and `--target-rulebook -`.
- The recipe, sample, and template are resolved from the rulebook frontmatter. A kata that is `not-needed` is not listed in the plan. When the full set needed for `fully-guided` or the recipe for `recipe-guided` does not exist, the missing kata are shown and the filing is refused.
- `bootstrap` requires both the path and the new rulebook ID, and `kata_authority` in the settings. An existing rulebook is refused. From `<authority>:<stem>-rulebook`, it derives `<authority>:<stem>-recipe`, `-sample`, and `-template`, and puts the candidates to be created, `docs/ja/specdojo/<kind>s/<authority>/<stem>-<kind>.md`, in the plan. A collision with an existing ID or path is also refused.
- `finalize` and `bootstrap-finalize` refuse a deliverable that has not been created. They turn the done criteria of the ticket into a checklist. The target to finalize is the deliverable for the former, and the deliverable and the full set of kata followed from its frontmatter for the latter.
- A plan without a catalog states explicitly that there are no `done_criteria` of a catalog, and uses the done criteria of the ticket and the rulebook. For the input of the implementation investigation in `retrofit`, state the paths in the ticket.
- When a catalog is set and the target is not registered in it, the same resolution as without a catalog is used only when both the path and the rulebook are explicitly specified. If they are not specified, it stops with the same error as before. For a target in the catalog, the declaration in the catalog takes priority.

The types are `epic` / `todo` / `question` / `risk` / `issue` / `change-request` / `decision` / `note` / `handoff`. The differences for each type are as follows.

- `handoff` uses only `open` and `done`, and `register close` sets it to `done`. `start` / `wait` / `review` / `reject` / `defer` end with an error before writing the ticket and the event. `register build` displays the handoffs waiting to be received and those already received in `generated/pjr-handoffs.md`.
- For `epic`, file the work of each track with `register add --type epic --track <track>`. It uses the same statuses as a todo; the normal end is `done`, and the exceptional ends are `rejected` / `deferred`. Registration in the old timeline is not needed.
- The track of an epic is saved in `track` of the frontmatter, and replaced with `update --track`. It must be an identifier of lowercase letters, digits, and hyphens (starting with a lowercase letter or a digit); deleting it and specifying it for other types are refused. add, update, and build refuse duplicate tracks among epics, and build also detects circular dependencies.
- The optional `domains` of an epic are specified with `--domain`, which can be repeated; specifying it for other types is refused.
- Associate a child todo of an epic with `register add --type todo --from <epic-id>`. `register build` displays the direct child items of each epic and their statuses in `generated/pjr-epic-items.md`, and identifies children in other projects by project-qualified IDs. An epic without children is also displayed; grandchildren are not displayed recursively, and an epic is not closed automatically. A human decides on completion, using the child items and the schedule as material.

`register add --batch <file>` and `register update --batch <file>` combine multiple items into one recording operation (one lock and one `register build`) and one commit. `<file>` is YAML, and the items are listed in `items`. The format is as follows; when it does not conform to the schema, the defects of all items are reported together and nothing is written.

- Common keys: `title`, `description`, `topic`, `priority`, `difficulty`, `owner`, `due`, `start_on`, `track`, `domain`, `approach`, `target`, `source`, `target_path`, `target_rulebook`, `commit_type`, `commit_scope`, `read_only`, `from`, `depends_on`, `input`, and `id`. `domain`, `target`, `source`, `from`, `depends_on`, and `input` are arrays of strings. `read_only` is a boolean, and `false` in `update` removes the declaration.
- `sections`: a mapping whose key is a section name (without the number) and whose value is the body (Markdown that contains no headings other than `###`). In `add`, these are the sections at filing; in `update`, they replace the sections.
- In an `add` item, `type` and `title` are required, and everything except `status` gets the same default value as when specified individually. In an `update` item, `id` is required, and a duplicate of the same `id` is refused. Only `update` can have `conclusion`, `block_reason`, and `autopilot`.
- Another item in the same batch cannot be referred to (an error when `depends_on` or `from` points to an `id` in the same batch). File it first, and then refer to it.
- Using `--batch` together with an individual option for each item (such as `--title`) is refused. `--project`, `--by`, `--reason`, `--dry-run`, `--commit`, and `-m` are common to all items.

In `{id}` in the commit subject and in `Refs:` with `--commit`, all the target item IDs are entered, separated by commas. In a project with the dedicated branch of the register (`sync`) enabled as well, there is one commit. Even without `--commit`, all items are first checked with a dry-run, and then written. With `--dry-run`, the ID to be assigned (provisional) and the ticket to be generated are displayed for each item.

```yaml
items:
  - type: todo
    title: Reduce the redundancy of the overview
    topic: overview-condense
    priority: high
    owner: ARC
    due: 2026-12-10
    input:
      - The target is only the overview
    sections:
      Done criteria: |
        - Remove the duplication
  - type: question
    title: Confirm the authentication method
    topic: auth-question
```

```bash
specdojo register add --project prj-0001 --batch tmp/items.yaml --commit \
  -m "docs(register): add {id}" -m "Refs: {id}"
```

`--section` and `--section-file` can also be specified in `register add`, and fill in the sections of the ticket created from the template at the same time as the filing. Both can be specified repeatedly, and are paired in the order specified. When the numbers do not match, or when a section name not in the template, a file that cannot be read, or a file that contains Markdown headings is specified, it is an error and the ticket is not created. They can also be used in `register add` to an external project (see the description of `external_projects` below for the conditions).

`register add --from <ID>` records the register item from which this item was filed in `derived_from` of the ticket frontmatter. `--from` can be specified multiple times; use `PJR-XXXX` for an item of the same project, and `<project-id>:PJR-XXXX` for an item of another project. `register update --from <ID>` replaces the list, and `--from -` deletes it. Use this relationship to track what follows also when filing a todo from a decision.

Whether an item of another project exists is checked by reading the Git tree of that project. Projects in the same repository and projects in `external_projects` are read in the same way.

- What is read is `integration_branch` (`project/<project-id>/develop` when omitted). When that project has `sync` enabled, the dedicated branch of the register (local and remote-tracking) is also read, so that tickets not merged yet can be checked.
- The working tree is not read, because it is unknown which branch it has checked out.
- For an item given by an alias or `project_id` in `external_projects`, the other repository is found with the same resolution as `register add --project <alias>` (including the replacement of `path` in the local settings), and the settings of the other side are read.

How a problem with the referenced item is handled differs by command.

| Case                                                                                                                                     | `register add` / `update`                                            | `register build` (creating the list)       |
| ---------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- | ------------------------------------------ |
| A reference to itself                                                                                                                    | Refused before writing                                               | Stops with an error                        |
| A project that is not in the settings (nor in `external_projects`) is pointed to                                                         | Refused before writing                                               | Stops with an error                        |
| An item of the same project does not exist                                                                                               | Refused before writing                                               | Stops with an error                        |
| An item of another project does not exist, or, for a project in the same repository, none of the branches to read exists                 | Refused before writing                                               | Outputs `WARN:` for each one and continues |
| An item in `external_projects` cannot be checked, for example because the other repository does not exist or its settings cannot be read | Not refused; a warning showing the item and `derived_from` is output | Outputs `WARN:` for each one and continues |

`register build` generates `generated/pjr-derived-items.md`, so that the derived items can be looked up in reverse from the original item.

`--depends-on <ID>` of `register add` / `update` records preceding items in `depends_on`, separately from `derived_from`, which shows the origin of the filing. Specifying it repeatedly sets or replaces the list, and `--depends-on -` alone deletes it. The format and the check of existence in other projects (reading the integration branch and the dedicated branch of the register) are the same as in `--from`. An ID that does not exist, a reference to itself, and a cycle, including one across projects, are refused before recording and in `register build`, and changes are recorded in the event. However, in `register build`, when an item of another project is not found or cannot be read, `WARN:` is output, that preceding item is skipped, and creating the list continues. When a project that is not in the settings is pointed to, it is an error in `register build` too. Execution is permitted only when all preceding items are `done` / `decided`, and does not proceed with `rejected` / `deferred`. A direct `exec run --register` displays the IDs and statuses of the incomplete preceding items and stops; the sweep of a routine (`--register-filter`) and the night queue skip the item and output the reason. The reason at night is also left in the morning report, and the status is not automatically changed to `waiting`. A skip is not counted toward the limit on the number of items. After the preceding items are completed, the item is selected again in the next execution. You can check the relationships in the `depends_on` column of `generated/pjr-index.md` and in the reverse lookup view `generated/pjr-dependent-items.md`.

When an alias declared in `external_projects` is passed as in `register add --project <alias> --commit`, `node_modules/.bin/specdojo` of the other repository is started, and the item is filed under the declared real project ID. The format of the other register, its rosters, `integration_branch`, and the commit are left to the CLI of the other side, and the caller does not directly change files of the other side. `--from <alias>:PJR-XXXX` is passed to the other side as `<real project ID>:PJR-XXXX`, so the CLI of the other side validates its existence, and the real project ID also remains in `derived_from`. When `--source` is used in filing to another project, SpecDojo of the other side must be 0.4.5 or later.

When `--section` and `--section-file` are used in `register add` to an external project, SpecDojo of the other side must be 0.10.0 or later. A relative path in `--section-file` is resolved from the cwd of the caller. The caller checks the pairing, the files, and the version of the other side, and the CLI of the other side checks the section names against its template. If any of them has a problem, it stops with an error and nothing is written to the other register.

In `register add` to an external project, SpecDojo of the other side must be 0.4.7 or later to use `--target-path` and `--target-rulebook`, 0.6.0 or later to use `--commit-type` and `--commit-scope`, and 0.23.0 or later to use `--read-only`. For an older one, it stops before filing and shows the required version. The CLI of the other side checks the values, and `--target-path` is treated as a path relative to the other repository.

`register add --batch` to an external project needs `--commit` and SpecDojo 0.12.0 or later on the other side. The caller validates the YAML, replaces the aliases in the targets of `from` and `depends_on` of each item with the real project IDs, and delegates them all at once. The other side combines them into one commit, and replaces `{id}` in `-m` with the IDs of all items.

For the approaches exclusive to register that create a catalog or strategy, specify a unit of work instead of a document ID. The scope is the project at execution, so documents not yet created and physically divided domains can also be handled in one todo. `--source`, `--target-path`, and `--target-rulebook` are not used.

```bash
specdojo register add --project prj-0001 --type todo --from PJR-AB12 \
  --title "Create the catalog" --topic catalog-planning \
  --approach catalog-planning --target domain:data-model
specdojo register add --project prj-0001 --type todo --from PJR-AB12 \
  --title "Create the strategy" --topic strategy-planning \
  --approach strategy-planning --target track:data-model
```

- `catalog-planning`: needs `catalog_path`. The plan refers to the existing catalogs, the kata of DCT, and the template for each domain, and expands as done criteria the judgment by the agent following `catalog plan prompt`, `catalog plan scaffold --from`, `catalog plan validate`, `catalog scaffold --plan`, and `catalog validate`. When upstream material is insufficient, state it explicitly with `--input`, and do not fill in undecided matters by guessing.
- `strategy-planning`: needs `catalog_path` and `schedule_path`. An epic that is responsible for the target track is required. The range is resolved in the order of the scope of an existing strategy, `domains` of the epic, and the timeline for compatibility. The plan refers to the existing catalogs and the kata of Schedule, and expands as done criteria the declaration of `scope.catalogs` and of the intent and owner in `approach_rules` in `sch-strategy-<track>.yaml`, and the success of `schedule strategy generate` and `schedule build --track`.
- The target is exactly one `domain:<id>` / `track:<id>`, respectively. The ID consists of lowercase letters, digits, and hyphens, starts with a lowercase letter or a digit, and has at most 63 characters. The additional done criteria in the ticket are also taken into the plan. Neither approach can be specified for a deliverable task of the schedule.

`--source` is interpreted in the following order. If the part before the colon matches `repos[].name` of the target project, it is `<repo>:<path>`; if it does not match and the value has `/` or an extension, it is a path in the project repository; the rest is a doc id resolved from the document index. A path can be a file, a directory, or a glob. Directories and globs are expanded to files, and it stops when the total without duplicates exceeds 100. This limit prevents a pattern that is too broad from enlarging the range that is read and the plan. An authoring source in a product repository appears in the plan as `$SPECDOJO_REPO_<NAME>/<path>`. A catalog is not required, and when the value is not found in any of the forms, it shows the reason and stops, both at filing and at execution.

The authority of the new ID, the ending for each type, and duplication with existing IDs are also validated at filing and at execution. For an existing ID, use the corresponding `*-maintenance`. When an authoring source is a deliverable in the catalog and its reference is `undecided` or not written, it is updated to the new ID in the same run. When it is another ID or `not-needed`, it is not overwritten and is handed off in the result; for authoring sources outside the catalog and in a product repository, neither the source nor the reference is changed. `--target` without `approach` can be specified multiple times, and can be used as before as the declaration of the targets for the validation of target coverage. `register update` performs the same validation.

kata authoring is exclusive to register. A task of Schedule starts from its target deliverable, so it cannot be represented without breaking the target contract of “a new kata ID + 0 or more authoring sources”. When it is specified in a phase of a strategy, it stops at plan generation.

`register add` to another project requires `--commit`. When the register of the target project has uncommitted changes, or when the integration branch does not exist locally, it stops with exit code 1 without writing anything. The original worktree and branch are not changed. Status transitions of another project, such as `close` and `reject`, are not accepted, and it guides you to run them in the worktree of the target project.

Filing to another repository also requires `--commit`. For the CLI to start, `node_modules/.bin/specdojo` of the other side takes priority. When it does not exist and `name` in `package.json` of the other side is `specdojo`, `node <other side>/dist/specdojo.js` is started with the same Node.js as the caller. For a clone of SpecDojo itself, run `npm install` and `npm run build` first. When there is no `dist/specdojo.js`, it guides you to `npm run build` and stops. When any of the other repository, the CLI to start, and a version of 0.4.2 or later cannot be confirmed, it stops without changing the other side. When the filing on the other side fails, the standard output, standard error, and exit code of the other side are taken over as they are, and no push is performed. Status transitions of an external project, such as `close`, are not delegated, so run them in the other repository shown in the guidance.

### 1.2. register update

Autopilot with approval: `register update --autopilot approved --approval-ref <project>:PJR-XXXX` grants autopilot on the basis of an approved execution plan of the coordinator (a decision set to `decided` with `coordinator plan approve`), and leaves the reference in `approval_ref` of the update event. It is required when granting `--autopilot approved` with `--by coordinator-orchestrator`. `--approval-ref` can be combined only with `--autopilot approved`, `--by`, `--reason`, and the specification of the commit. `<project>` is the coordinator seen from the target project, and must be the same value as `coordinated_by.project` in the settings (the project ID for the same repository, and the alias in `external_projects` for another repository). Before recording, the following are checked, and if any of them does not hold, all the reasons are output together and the operation is refused with exit code 1.

- The target is a todo or issue, is `open`, and is not blocked by a dependency.
- The settings of the target project have `coordinated_by`, and `<project>` in the reference is the same as that.
- What is referred to is the decision of a plan and is `decided`, the actor of the close is a person in the roster of the coordinator project, the digest at the beginning of `--reason` matches the current table in “Decision”, and the plan is within its period, which lasts until the end of the date in the title.
- The table of the plan has a row with the `ref` of the target seen from the coordinator (`<value in manages>:PJR-XXXX`) and the `repository`. A project with the same ID in another repository is not confused, because the repository is different.

The plan referred to is read by looking up the Git refs of the coordinator's register (the integration branch and the register branch) from the declaration of `coordinated_by`. The form is the same for the same repository and for another repository. An `update` that points to another project with `--project` is accepted only when it is an update of autopilot alone by `--by coordinator-orchestrator` (`--commit` is required). For the same repository, it is recorded in the integration branch of the target; for another repository (an alias in `external_projects`), it is delegated to the CLI of the other side, as in `register add`. `<project>` in the reference is rewritten to the alias in `external_projects` of the other side that points to the coordinator in the caller's repository, and then passed; if there is no such alias, it stops. When the CLI of the other side does not have `--approval-ref`, it warns, does not pass the grant itself, and ends with exit code 1 (in `coordinator grant`, that item is `refused`). Other `update` operations are refused as before.

`register update --topic <slug>` changes the file name of the ticket and the document ID in the frontmatter at the same time, updates the references to the old document ID under `docs/ja`, and then regenerates the generated views. The change is recorded in an event with `action: update` as a change of the document ID. The form is limited to lowercase letters and digits separated by single hyphens, and when the destination file exists, it stops before writing.

`register update --section <section name> --section-file <path>` replaces the body of one section of the ticket with the content of the specified Markdown file. Specify the section by its name without the heading number (such as `Done criteria` and `Work items`). The section is found by its English name in a Japanese ticket as well, and by its Japanese name in an English ticket. The `Done criteria` section can also be specified by its former English heading, `Completion criteria`. The heading line of the specified section (such as `## 3. Done criteria`) is left as it is, and only the body up to the next heading of the same depth (or shallower) is replaced. The other sections and the frontmatter are not changed. The body of the section can include subsection headings one level deeper than the section (`###`). A file that includes section headings (`##` or shallower) or headings of `####` or deeper is refused. When a section name that does not exist in the ticket, a file that cannot be read, or a file that includes Markdown headings other than `###` is specified, it is an error and the ticket is not changed. The change is recorded as `field: section` in an event with `action: update`, and when used together with `--commit`, only the changed ticket and the event file are committed.

`register update` can also handle the rows of the “Work items” table in the ticket and appending to the end of a section. The columns of the table are looked up by the names in the header (`No`, `Work item`, `Owner`, `State`, and `Notes`; the Japanese names in a Japanese ticket), so it works even when the columns are in a different order. `\|` inside a cell is not treated as a column separator.

- `--work-row <No>` updates the selected rows. Repeat it or use commas (`--work-row 1,2 --work-row 3`) to select multiple rows; the same column values apply to all selected rows. Specify the columns with `--work-title`, `--work-owner`, `--work-status`, and `--work-memo`; at least one is required. Empty or duplicate row numbers are rejected.
- `--work-add <work item>` adds a row to the end of the table. No is the number after the largest existing No, and `--work-owner`, `--work-status` (default `open`), and `--work-memo` (default `-`) can be specified at the same time.
- `--section <section name> --append <text>` (or `--append-file <path>`) adds a paragraph to the end of the section without deleting its body. You can mix `--section-file`, `--append`, and `--append-file`: section names and body arguments are paired in their respective order of appearance. Section replacements run first, followed by work-row edits, then appends. Appends run in their specified order.
- When the row, column, or section pointed to does not exist, when `--work-row` and `--work-add` are specified at the same time, and when they are specified at the same time as `--topic`, it stops with an error without rewriting the ticket.
- A rewritten table is written with aligned column widths, and the other rows and sections are not changed. `--dry-run` shows the rows that would change with `-`/`+` and does not write. The changed rows and the sections appended to are recorded in an event with `action: update` as `field: section` (such as `Work items row 1: State` and `Results appended`), and can be read with `register history`.
- In a `--batch` item, combine `sections` (a mapping from section names to replacement bodies), `appends` (a mapping from section names to appended text), and either `work_rows` (`no`, and `title`, `owner`, `status`, and `memo`) or `work_adds` (`title`, and `owner`, `status`, and `memo`). Write the row number as `no: 1`; the key works the same with or without quotation marks. A batch may contain just one item and can assign different values to each row.

A combined update rewrites the ticket and adds just one event in one command. With `--commit`, it also creates just one commit. If any section, row, or column is missing, or an argument is invalid, neither the ticket nor the event is changed.

```sh
specdojo register update --project prj-0001 --id PJR-AB12 \
  --section "Done criteria" --section-file tmp/new-criteria.md \
  --section Results --append-file tmp/result-note.md \
  --work-row 1,2,3 --work-status done --commit
```

```sh
specdojo register update --project prj-0001 --id PJR-AB12 \
  --work-row 1 --work-status done --work-memo "Implemented"
specdojo register update --project prj-0001 --id PJR-AB12 \
  --work-add "Check" --work-owner specdojo-orchestrator
specdojo register update --project prj-0001 --id PJR-AB12 \
  --section Results --append-file tmp/result-note.md
```

Both `--section` and `--section-file` can be specified repeatedly; they are paired in the order specified, and multiple sections are replaced in one recording operation (one event and one commit). In the event, `field: section` is recorded for each section whose body changed, in the order specified. When the numbers do not match, when the same section is specified twice, or when any of the pairs falls under the above errors, it is an error and no section is written.

```bash
# Replace the body of the Done criteria section from a file
specdojo register update --project prj-0001 --id PJR-AB12 \
  --section "Done criteria" --section-file tmp/new-criteria.md

# Replace the body of the Work items section and commit
specdojo register update --project prj-0001 --id PJR-AB12 \
  --section "Work items" --section-file tmp/new-tasks.md --commit

# Replace the Work items and Results sections in one recording operation and commit
specdojo register update --project prj-0001 --id PJR-AB12 \
  --section "Work items" --section-file tmp/new-tasks.md \
  --section Results --section-file tmp/new-results.md --commit
```

### 1.3. register start / wait / review / close / reject / defer / reopen

`register close --complete-work` marks the remaining work-table rows `done` before checking whether the item can close. The table changes and status transition share one event and commit. Notes and existing `done` rows are preserved; with multiple `--id` values, this applies to every item. Specify it only after checking the work. Without it, unfinished rows without a reason still block closing. Rows containing `_TODO_`, tables missing the No or State column, empty or duplicate row numbers, and rows with the wrong number of cells are rejected without writing, even with this option. Tickets without a work table have no rows changed. `--dry-run` shows the rows that would change without writing the ticket or event.

```sh
specdojo register close --project prj-0001 --id PJR-AB12 \
  --complete-work --conclusion "All work checked" --commit
```

`open` of `item_type: note` represents a record that can continue to be updated. Set a note that is no longer used to `done` with `register close --id <id> --conclusion <text>`. `--conclusion` is required; write where the content was moved or the reason it became outdated. It becomes `done` also when `--status` is omitted; other statuses such as `decided` and omitting the conclusion are refused with exit code 1. `register reject` / `register defer` are also refused with exit code 1, with guidance to set a note that is no longer used to done with close. In the list by status of `register build`, a done note is removed from the open list, and if it becomes necessary, it can be returned to `open` with `register reopen`. When a response, answer, or decision is needed, file it under another `item_type` that suits the purpose, such as `todo` / `question` / `decision`. You can use `register update` to add to or correct the body.

The status transitions `close`, `reject`, `defer`, `reopen`, `start`, `wait`, and `review` accept multiple items by repeating `--id` or separating with commas (`--id PJR-AAAA,PJR-BBBB`). The other options use the same values for all items, and specifying the same ID twice stops with exit code 1 without writing. With `--commit`, all items go into one commit (and one push in a project with synchronization enabled); the default subject is `docs(register): <command> PJR-AAAA, PJR-BBBB`, and the body has one line `- <ID>: <title>` per item, followed by the `Register-Event:` and `Refs:` lines at the end. `{id}` in `-m` is replaced with the list of IDs separated by commas. When the validation, writing, or regeneration fails for any of the items, the tickets and events that were written are returned to HEAD, and it stops with exit code 1 without committing any item. Without `--commit`, the items are written in the order specified, and it stops at the first failure. The old `--conclusion` of `wait` is a deprecated alias of `--reason`. This version accepts it, and shows an example of replacing it with `--reason` on standard error. `--conclusion` of the commands for ending, such as `close`, is a regular option.

### 1.4. register triage

The register inbox between projects: `register add --project <another project>` automatically leaves the project of the filing side in `origin_project` of the add event (it can also be stated explicitly with `--origin-project <id>`; the ID of the receiver itself is not left). In filing to an external project, it is passed only when SpecDojo of the other side is 0.17.0 or later; for an older one, it is not passed and a warning is given. If the other side is in another repository, the name of the repository from which the item was filed is also left in `origin_repository` (it can also be stated explicitly with `--origin-repository <name>`). When it is not stated explicitly, `repository_name` in the settings is used, or the directory name if that is not set either, and the name to be recorded is shown in one line on standard error. Before filing from a private repository to a public register, we recommend setting `repository_name` to a name that may be published (“Keys of `external_projects`” in the [[specdojo:specdojo-config-reference|Configuration Reference]]). For a filing with `origin_repository`, the origin is left even when the filing is from a project with the same ID as the receiver. When the CLI of the other side does not have `--origin-repository`, a warning is given and it is not passed. Among the `open` items that have `origin_project`, or whose `derived_from` points to an item of another project (`<project>:PJR-XXXX`), `register build` displays those without a `triage` event in `generated/pjr-inbox.md`, oldest filing first. `register triage --id <ID> --note <text> [--priority-proposal high|medium|low] [--created <ID>:question|handoff] --by <actor>` adds one line of triage (the proposed priority, the reason, and the filed items) to the `Inputs` section of the ticket, and leaves a `triage` event. It does not change the status, `priority`, or autopilot. An item that is not in the inbox (it did not come from elsewhere, is not `open`, or is already triaged) is refused with exit code 1. Another project cannot be specified in `--project`; run it in the workspace of the receiver. See `orchestrator inbox-triage` in “orchestrator” in the [[specdojo:command-reference-orchestrator|CLI Command Reference (Orchestrator)]] for the triage that starts an agent.

### 1.5. register changes

`register changes --project <id> [--format table|json] [--only requests] [--no-ack]` counts and lists the changes in the register after the position last read (the cursor). What is counted is new items (`add` events), status transitions (the events of `start`, `wait`, `review`, `close`, `reject`, `defer`, and `reopen`, and an `update` that changes the status), and items newly listed in the inbox. An `update` that only rewrites fields, `triage`, and so on are not counted. It reads not from the working tree but from the same Git refs as `coordinator collect` (the integration branch and, for a project with `sync` enabled, the register branch, both local and remote-tracking), and does not run `git fetch`. For a project whose ref commits are the same as in the cursor, the events are not read. When `--project` is a coordinator project with `coordinator.manages`, all the managed projects are read with the same key (`(project_id, repository)`) and label (`<label>:PJR-XXXX`) as in `coordinator collect`.

- The cursor is placed in `<git-common-dir>/specdojo/register-changes/<project_id>.json`, and there is one across worktrees. It is not committed, and nothing is written to `.specdojo/`. The first time, when there is no cursor, and for a project whose position is not in the cursor, the current position is only remembered and no changes are counted.
- Unless `--no-ack` is added, the cursor is advanced to the position that was read. `--no-ack` only looks at the changes, and does not write the cursor.
- When the path of a cursor file is passed in the environment variable `SPECDOJO_REGISTER_CHANGES_CURSOR`, `register` commands with `--commit` write the events they committed themselves in that cursor as read. `register changes` does not count them (so that the orchestrator is not notified of its own filings and transitions).
- The exit code is 0 when everything could be read, regardless of whether there are changes; 2 when there is a project that could not be read (the reason is output as `unreadable`, and the position of that project in the cursor is kept); and 1 for an error in the declaration or arguments. The JSON has `counts` (`total`, `new`, `transition`, and `inbox`), `projects` (for each project, the status and the commits of the refs that were read), and `changes` (for each change, `ref`, `kind`, and the event).
- `--only requests` lists only the requests, and shows only the counts of the other changes in one line. Requests are the items newly listed in the inbox (filings from other projects) and the items newly filed by other people in the same project. The `source` column shows whether it is from the inbox (`inbox from <origin>`) or a filing by another person (`other author`). An item that falls under both is one item, and is counted in `inbox`. The cursor also advances past the changes that were not listed, so add `--no-ack` when you want to look at them later.
- A filing by another person is distinguished by the email of the author of the commit that added the ticket being different from `user.email` of the local Git. A filing by an agent that runs on your own machine is regarded as your own. If you commit with a different email yourself (such as when editing on the screen of the hosting service), you are regarded as another person. When there is no `user.email`, one line of guidance is output to stderr, and only the items in the inbox are counted. The email and name are left neither in the output nor in the cursor.
- The JSON of `--only requests` has `only`, `counts` (`total`, `inbox`, and `other_author`), `other_changes` (`total`, `new`, and `transition`), `projects` (`author_check` is whether filings by other people could be distinguished), and `requests` (for each item, `ref`, `sources`, `origins`, and so on).
- See “Notification of register changes” in the [[specdojo:coordinator-orchestrator-guide|Coordinator Orchestrator Design Guide]] for the design.

### 1.6. register history

`register history` reads `events/pjr-XXXX.yaml`, and outputs the additions (`added`) and changes (`updated`) of each ticket in the order they occurred. Only for periods before events were introduced or not yet migrated, it reads the Git history, and merges it with the conventional history, which includes deletions (`removed`). An event keeps the date and time of occurrence, the actor, action, and reason, the statuses before and after the transition, and the changed fields, so the granularity is not lost even when multiple transitions are combined into one commit. What is compared is the columns of the list of register items, and `block_reason`, `approach`, `targets`, `sources`, `target_path`, `target_rulebook`, `derived_from`, and `depends_on`.

When the CLI does not recognize a field name in `changes[].field`, it excludes that field from display and aggregation and continues reading. It writes a `WARN:` to standard error with the field name and event file, once per file and field name within the same process. Appending and merging preserve the values of unknown fields. When both the events and the ticket conflict in the integration of `exec run`, an unknown field of the ticket follows the side that changed it last in the events, and a field that the integration destination removed last is removed from the ticket too. Validation of other shapes, types, timestamps, and status transitions remains unchanged, and the CLI cannot write a new event with an unknown field. The write schema remains strict.

Execution requires understanding what the fields mean. `exec run --register` (including `--resume` and `--dry-run`), `exec plan --register`, and night autopilot refuse an item before starting an agent if the latest event values still contain an unknown field. The refusal identifies the item ID, field names, and event file, and explains how to update with `npm install --save-dev specdojo@latest` (or `npm install -g specdojo@latest` for a global installation). Retry with a version that recognizes the fields. Multiple IDs, `--register-filter`, and night runs skip only the affected items and continue the others. A field cleared by a later event to an empty string, `-`, or `_TODO_` does not block execution. Values such as `false` and `0` are not empty.

`exec run --plan` and `exec trial run --plan` with an existing register-origin plan, and `exec smoke --register`, apply the same check. `exec resume` is for schedule tasks; resume register items with `exec run --register <ID> --worktree --resume`. Passing an item with unknown fields to `exec resume --task <PJR-ID>` also refuses it with update guidance. Display, listing, filing, updates, status transitions, integration, and synchronization continue with the existing warnings, without this execution check. This protection applies from 0.22.5 onward and cannot prevent execution by earlier CLIs.

### 1.7. Operating the dedicated branches

In a project with `sync.enabled: true`, `--commit` records and pushes to the dedicated branch of the register, not to the current working tree, and the execution events of the schedule are synchronized to the exec-events branch. If `register_sync`, abolished in 0.19.0, remains in the settings, loading the settings stops with an error that shows the migration steps (“Abolition of `register_sync`” in the [[specdojo:specdojo-config-reference|Configuration Reference]]). Filing to another project and filing via `external_projects` also follow the settings of the target project. register operations without `--commit`, and `--dry-run --commit`, do not synchronize. See “Keys of `sync`” in the [[specdojo:specdojo-config-reference|Configuration Reference]] for the branch names and scopes, “Synchronization to dedicated branches (v0.10.0)” in the [[specdojo:register-operation-guide|Register Operation Guide]] for the locks, and “Recovering from synchronization failures” in the same guide for the limit on pushing again and recovery from failures.

| Option               | Use                                                                                                                                                                                                            | Target                           |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------- |
| `--sync <kind>`      | Processes only one of `register`, `exec-events`, and `routine` (the report branch). When omitted, they are processed one at a time in this order, and once it stops, it does not proceed to the later branches | `branch-push` / `branch-refresh` |
| `--dry-run`          | Changes nothing (neither locks nor fetches), and displays the plan and the results of the checks                                                                                                               | `branch-push` / `branch-refresh` |
| `--staged`           | Examines the index (for pre-commit). Exactly one of this and `--range` is required                                                                                                                             | `branch-guard`                   |
| `--range <range>`    | Examines the commits in the range (for pre-push and CI)                                                                                                                                                        | `branch-guard`                   |
| `--all-projects`     | Checks in order the projects in `projects` of the settings that have synchronization enabled. `external_projects` are out of scope, and it cannot be used together with `--project`                            | `branch-guard`                   |
| `--commit <commit>`  | The tip to push (required)                                                                                                                                                                                     | `branch-check`                   |
| `--base <commit>`    | The current tip of the push destination. When it is omitted or all zeros, only the commits not on the remote are examined                                                                                      | `branch-check`                   |
| `--remote-ref <ref>` | The ref to update. The commits are examined against the scope of the dedicated branch it points to, and if it is not any of the dedicated branches, nothing is done. When omitted, the register branch         | `branch-check`                   |

#### 1.7.1. register branch-merge

`register branch-merge` fetches the remote branches of `sync` in the order of register, exec-events, and the report branch of routine (`<branches.routine.branch>-reports`), and merges them into the current branch with `--no-ff`. The lease branch is not merged, so lease commits enter neither the integrated history nor the push range of the integration branch. If the report branch does not exist, it is skipped; the copies in the working tree that are the same as what has been published are cleaned up before the merge. When it collides with unpublished copies, only the merge of the reports is deferred (`deferred`, exit code 0), and it is run again after the daily publication.

The subject of the merge commit is `chore(register): merge <sync-branch> into <branch> (<targets>)`. `<targets>` names up to three of what the merged records are about (`PJR-XXXX` for register, the task ID for exec-events, and the file name for reports), and the rest is written as `+<count>`.

When the branch has already been merged, when on a dedicated branch, and when synchronization is disabled, nothing is done. Even when the dedicated branch has advanced, no merge commit is made when the merge would change no file (for example, when `register branch-refresh` only merged the integration branch into it). Staged changes, a merge in progress, uncommitted changes in the synchronization scope, a detached HEAD, and changes outside the scope of the branch stop it with exit code 1, and it does not proceed to later merges. On a conflict, it is aborted, but only conflicts in reports (including add/add) are resolved with the version on the synchronization side, which is shown in `Resolved conflicts with the <sync-branch> version ...`. The already integrated old records in `routines/leases/`, `watch/`, and `runs/job/` are kept, and the history is not rewritten. See `routine` in the [[specdojo:command-reference-exec|CLI Command Reference (exec)]] for leases, the daily publication, and how to move unintegrated reports at the introduction.

In a project with synchronization enabled, the following commands perform the same merge automatically before reading tasks and tickets.

| Command                                                          | When it merges                                                                                                                                                                                          |
| ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `exec run --register` (in-place)                                 | At the start of the execution                                                                                                                                                                           |
| `exec run --register --worktree` (including `--resume`)          | At the start of the execution, before creating the worktree of each item and before resuming (only when the records of that item or of an item it depends on have increased), and at the end of the run |
| `exec run --task` and `exec run --auto` (including `--parallel`) | At the start of the execution. With `--loop`, also each time the next round starts                                                                                                                      |
| `exec resume`, `exec cycle`, and `exec plan`                     | At the start                                                                                                                                                                                            |

- Before creating the worktree of each item and before resuming, it merges only when the tickets and events of that item and of the items in its `depends_on`, or files that cannot be tied to an item, have increased. The records of other items running in parallel, exec events, and routine reports are left (`left ... for a later intake`), and go in together at the end of the run or at the next merge. The ticket of the item itself always enters the worktree with the latest published content.
- The merge after a successful integration is made once, at the end of the run (each integration prints `left the sync branch intake of <ID> for the end of the run`). Until then, the `review` and the response of an integrated item are only on the dedicated branch. A run that uses post-review merges after each integration. When the merge at the end of the run fails, the command shows the cause and points to `register branch-merge` with exit code 1. The integration of the items and the records on the dedicated branch remain as they are.
- When the local dedicated branches (the local ref and the remote-tracking ref) hold records that have not been merged into the integration branch, rebuilding the register views (`build --only register`) and `guarded-push` of the integration branch (including `--dry-run`) write `Warning: ... holds bookkeeping that is not taken in yet` to standard error. They do not stop the processing. Nothing is fetched, so records that another user has just published are not covered. Run `register branch-merge` also before promoting the integration branch to `main`.
- When it fails, it stops with exit code 1 without starting an agent or making a claim, and shows the cause and how to fix it. The same applies when the remote cannot be reached. When it fails in the second or later round of `--loop`, it does not start new tasks, waits for the running tasks to end, and stops.
- Uncommitted changes that are not related to the merge are left as they are.
- `--dry-run` does not merge, and only shows the branches that would be merged (except for `exec plan`). `exec run --register <ID> --dry-run` looks for an item that is not available locally in the dedicated branch of the register (it performs only a fetch), and if it exists, shows that it will be found once merged. The agent and plan of that item are not displayed. For an item that is in neither, it stops with `Register item not found`.
- While another execution (except `exec run --register --worktree`) is running in the same working tree, `exec plan` does not merge, and reads the current files. An exec command called by an agent does not merge either. Both are to avoid moving HEAD of the working tree during an execution.
- `--deliverable`, `--plan`, and `--job` of `exec run`, and reference commands such as `exec status` and `register list`, do not merge. When you need the latest records, run `register branch-merge` first.

#### 1.7.2. register branch-guard

`register branch-guard` detects changes that directly changed the files to be synchronized (`project_register_path`, `execution_path/exec/events/`, and `execution_path/reports/` of a report branch that has been created) outside the dedicated branches, and outputs a list with exit code 1. A change is allowed only when it matches the content that a parent brought in by a merge received from the dedicated branch. The commits of the dedicated branch itself, and merges that entered a feature via develop, are also allowed. With `--range`, files in the scope of routine are not violations in a commit whose history does not include a merge of the routine branch (a merge that has a commit of the routine branch itself as its second or later parent), that is, a commit that entered before the routine branch was merged for the first time. The dividing line is determined by the history, not by the time of the commit, so records committed by hand after the routine branch received its first record are also excluded. Direct changes in commits after the merge are violations. `--staged` on any of the dedicated branches does nothing, and the scope is examined by `register branch-check`. In a project without synchronization set, nothing is checked.

#### 1.7.3. register branch-check

`register branch-check` checks the following two for the commits to push to a dedicated branch.

- Scope: Each commit from `--base` to `--commit` must not contain files outside the scope of the branch (`project_register_path` for the register branch, `execution_path/exec/events/` for the exec-events branch, and `execution_path/reports/` for the report branch of routine). However, merging the integration branch with `register branch-refresh` is allowed. Commits on the integration branch of the remote (the local `refs/remotes/<remote>/<integration_branch>`) are not examined, and a merge whose second parent is there is examined by its difference from the second parent. If a merge rewrote something outside the scope, that file is a violation.
- Form: On the register branch, the form of the tickets and events in the tree of the tip (the correspondence between tickets and events, the event schema, the uniqueness of IDs, the chain of statuses, and the correspondence between ticket IDs and file names) must pass the same validation as `register build`.

For a violation, the commit and file, the content, and how to fix it are output to standard error, and it stops with exit code 1. In a project without synchronization set, nothing is checked. Commits filed from another project via `external_projects` also enter the same branch, so they go through the same checks. The pre-push hook runs `tools/check-register-push.mjs`, and CI runs the same command with `--commit "$GITHUB_SHA" --base "<sha before the push>" --remote-ref "$GITHUB_REF"`.

#### 1.7.4. register branch-push

`register branch-push` pushes only to the dedicated branches of the configured `remote`. There is no argument that changes the push destination. The behavior for each state of the branch is as follows.

| Local          | Remote         | Behavior                                                                                                                                                                                                                                  |
| -------------- | -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Does not exist | Does not exist | Creates the branch from the tip of the integration branch on the remote (`integration_branch`, or `project/<project-id>/develop` when omitted), and pushes it. Commits of the integration branch that exist only locally are not included |
| Does not exist | Exists         | Only creates the local branch, and does not push                                                                                                                                                                                          |
| Exists         | Does not exist | Pushes the local branch as it is                                                                                                                                                                                                          |
| Exists         | Exists         | As a recovery, continues a stopped rebase, and runs again from `pull --rebase` to the push (see “Recovering from synchronization failures” in the Register Operation Guide for the limit on pushing again)                                |

- Checks: Before the push, it runs the same checks as `register branch-check`, and does not push if there is a violation.
- When the integration branch does not exist on the remote: It creates the branch from the tip of the local integration branch, and says so. If it stops because commits not on the remote are outside the scope, push the integration branch first.
- Dedicated worktree: It is created if it does not exist. When the existing worktree is in a different location from the settings, the location and the command for `git worktree remove` are added to the `Worktree:` line. See “Location of the dedicated worktrees of the synchronization branches” in the [[specdojo:specdojo-config-reference|Configuration Reference]] for the location.
- When it stops with exit code 1: Synchronization is disabled, or there is a violation in the checks, a conflict, or an uncommitted change. It outputs the reason, or the relevant files and how to fix them. It does not delete recorded files or local commits. `--dry-run` also returns exit code 1 when the actual execution would stop (a violation in the checks, a conflict, or an uncommitted change).
- Output: In a project with `sync`, a `[<branch name>]` line is output before the output of each branch.

#### 1.7.5. register branch-refresh

`register branch-refresh` merges the integration branch on the remote (`<remote>/<integration_branch>`) into the dedicated branches with `--no-ff` and pushes them (the subject is `chore(register): merge <integration_branch> into <sync-branch>`). The dedicated branches are only merged into develop in one direction, so use this command to deliver workflow and configuration files changed on develop.

Within the lock of the dedicated branch, it first publishes the local records with the same processing as `register branch-push`, fetches the integration branch, updates the remote-tracking ref (`refs/remotes/<remote>/<integration_branch>`), and then merges. If the branch already contains it, nothing is done. In a `register branch-merge` after this merge, only the difference in the records is merged if the local develop contains the develop of the remote.

It stops with exit code 1 in the following cases.

- When the dedicated branch does not exist yet, and when the integration branch does not exist on the remote. Only the report branch of routine is skipped if it does not exist yet.
- When the merge conflicts. It aborts the merge, and explains that the cause is that files to be synchronized were directly changed on the integration branch.
- When there is a violation in the same checks as `register branch-check`, and when the push is rejected. It removes the merge from the local branch. When the push is rejected, it prompts you to run it again (the merge commit is not flattened by `pull --rebase`).

### 1.8. register scaffold

```sh
specdojo register scaffold --project prj-0001
```

### 1.9. register views

Each writing command reflects the current values in the ticket and the event in the event file of the item. Running again an operation that results in the same current values does not add an event. `register build` validates the correspondence between tickets and event files, the event schema, the uniqueness of IDs, the chronological order, the reference to the previous event, the chain of statuses, and the match between the latest event and the current values.

When `output_locale` in the settings is `en`, the headings, table columns, and descriptions of the list and derived views, and the screen display and errors of `register`, are written in English ([[specdojo:specdojo-config-reference|SpecDojo Configuration Reference]]). Data such as titles is not translated. New tickets are also created from the English templates (`kata_locale` is not followed). The same applies to the tickets that `orchestrator handoff`, `notice apply`, and other commands file. The headings of existing tickets are not rewritten. The sections and the “Work items” table are read and written by either their Japanese or English names, so you can use a register in which tickets of both languages are mixed. The heading of the section that `--input` adds matches the language of the ticket. If you have ejected the templates into the adopting repository, also eject or prepare the English version (`docs/en/specdojo/templates/`). If only the Japanese version exists there, it is used.

```sh
specdojo build --only register --project prj-0001
```

### 1.10. register renumber

See the [Register Operation Guide](../guides/register-operation-guide.md) for operating the register, such as the steps for recovering from duplicate IDs with `renumber`, deciding what to register, choosing a type, status transitions, and creating tickets.

```sh
specdojo register renumber --project prj-0001 --id PJR-0137 --to PJR-0140
```

### 1.11. register log

`register log [--project <id>] [--since <date>] [--until <date>] [--status <status...>] [--limit <count>] [--json]` outputs the register items that changed in the period, one line per item and newest first, without the bookkeeping commits. One line lists the date, ID, type, current status, commits (`<repository>:<short hash>`, up to 3), title, and conclusion. After that, it outputs a list of the commits without a register item, and the numbers of commits left out. It is read-only, and does not run `git fetch` either. See “Following changes to the register” in the [[specdojo:register-operation-guide|Register Operation Guide]] for when to use it.

| Option                 | Purpose                                                                                                                                                                              |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `--since` / `--until`  | The period (`YYYY-MM-DD`, both ends included, calendar days in `run.register_date_timezone`). The default of `--since` is 30 days before `--until` or today                          |
| `--status <status...>` | Narrows the items by their current status (separated by spaces or commas). The commits without a register item are not narrowed                                                      |
| `--limit <count>`      | The maximum number shown for the items and for the commits without a register item, each (default 50). The totals are in the headings and in `counts` of the JSON                    |
| `--json`               | Outputs JSON: `items` (`commits` has all of them), `unregistered`, `counts`, and `repositories` (the ref and commit that were read, or the reason why a repository was not readable) |

- The items listed are those that were filed or changed status in the period, and those that had a commit of a deliverable in the period. Items whose fields were only rewritten are not listed. The date is the last day in the period on which the status or a deliverable changed. For the items selected, commits before the period are also shown.
- The values and events of the items are read from the same Git refs as `register changes` (the integration branch and, for a project with `sync` enabled, the register branch). When none of them exists, the current `HEAD` is read. Bookkeeping that is not committed does not appear.
- Commits are read from the integration branches of the project repository (shown as `project`) and of the product repositories in `repos`. When the branch does not exist, `HEAD` is read. Commits before integration do not appear.
- Whether a commit is bookkeeping is determined by the paths it changed, not by its subject. A commit that changed only `project_register_path` and `execution_path` of the projects in the same repository is bookkeeping. The commit column of an item that has only bookkeeping is `-`. A merge is shown only when the merge itself changed a deliverable.
- The item of a commit is determined in the order of `Refs:`, the range brought in by a merge that has `Refs:`, the paths of tickets, events, and run records, and the ID in the subject. An ID from before a renumbering is read as the current ID. Commits whose `Refs:` points to another project, or has the value of another repository, are only counted (for the forms that are read, see the description of `commit_subject_template` in the [[specdojo:specdojo-config-reference|SpecDojo Configuration Reference]]).
- The exit code is 0 when everything could be read, 2 when there is a product repository that could not be read (the rest of the result is output), and 1 for an error in the arguments or settings.

### 1.12. register show

`register show --id <PJR-ID> [--project <id>] [--section <section name>]... [--diff] [--json]` outputs the latest ticket of one item together with the commits that point to it with `Refs:`. Use it to check the result of a run before integration, or to look over an item before closing it. It is read-only, and does not run `git fetch` either. It can also be used in the executor and reporter environments.

```sh
# See every section of the ticket, and the commits with the files they changed
specdojo register show --project prj-0001 --id PJR-0012

# Narrow to the done criteria and the results, and also see the full diffs
specdojo register show --project prj-0001 --id PJR-0012 --section "Done criteria" --section Results --diff
```

| Option             | Purpose                                                                                                                                                                     |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `--id <PJR-ID>`    | The ID of the item (required). Lowercase is also accepted                                                                                                                   |
| `--section <name>` | The name of a section to output (without the heading number, can be repeated). Either the Japanese or the English name works. When omitted, every section is output         |
| `--diff`           | Also outputs the full diff of each commit                                                                                                                                   |
| `--json`           | Outputs JSON: the values of the item, `source` (where it was read), `sections`, and `repositories` (`integrated`, `branches`, `files`, and so on for each of the `commits`) |

- When `sync` is enabled, the ticket is read from the dedicated branch of the register, whichever of the local and remote-tracking branches is newer. When it is disabled, the ticket is read from the working tree, including changes that are not committed. The `read from:` line and `source` show which one was read. When `sync` is enabled but the dedicated branch does not exist, a warning is given and the working tree is read.
- Commits are read from all local and remote-tracking branches of the product repositories in `repos` and of the project repository (shown as `project`), and are output oldest first. A commit is shown as `in <integration branch>` when the integration branch contains it, and otherwise as `NOT in <integration branch>; on <branches that contain the commit>`. The integration branch is `integration_branch` in the settings or, when it is omitted for a product repository, the current branch. When it is not found, whether the commit is integrated is not determined.
- Commits are matched only by `Refs:` in the commit body. They are not inferred from the subject or the path of the ticket (unlike `register log`). The forms that are read are the same as for `register log`, and commits with the value of another repository are not output. Commits that point to an ID from before a renumbering are also output, unless another item uses that ID now.
- Merges that only bring in commits, and commits in the project repository that changed only the register and the run records, are not output; `left out` shows how many there are. For a commit that also changed deliverables, the files of the register and the run records are left out of the list and the diff.
- The screen shows up to 30 files per commit. `--json` contains all of them.
- The exit code is 0 when everything could be read, 2 when there is a repository that could not be read (the rest of the result is output), and 1 for an ID or section that does not exist or an error in the arguments or settings. For an ID that does not exist, similar IDs and how to search are shown.

## 2. Related guides

| Details                                     | See                                                               |
| ------------------------------------------- | ----------------------------------------------------------------- |
| Register operation                          | [Register Operation Guide](../guides/register-operation-guide.md) |
| exec operation (choosing an execution path) | [exec Operation Guide](../guides/exec-operation-guide.md)         |
