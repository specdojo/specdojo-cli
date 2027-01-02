---
specdojo:
  id: specdojo:command-reference-exec
  type: reference
  status: draft
  part_of:
    - specdojo:command-reference
  translated_from:
    locale: ja
    source_hash: 8e3872391b67161129ca4de9fd6eeceb0b2393bb160a2fd581bf4f5b7d7e77ce
    date: "2027-01-02"
---

# CLI Command Reference (exec)

This document describes the uses, typical examples, and main options of `exec`, `exec worktree`, `job`, `routine`, and `agent`.

**Scope**

- The commands `exec`, `exec worktree`, `job`, `routine`, and `agent`

**What you can look up here**

- The use and execution examples of each command, the main options, and the deprecated and internal commands

**Where to find details**

- See the [[specdojo:command-reference|CLI Command Reference]] for the common options, the stability categories, and where the other commands are described.
- See the guides listed in “Related guides” for operational decisions and procedures.

## 1. Run

`exec` handles executing tasks based on the schedule, tracking their state, generating plans and results, and isolated execution in worktrees.

| Command                 | Use                                                                                                                                                                                                                                                                                                                                                        | Example                                                                                                 |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `where exec`            | Shows the paths related to execution                                                                                                                                                                                                                                                                                                                       | `specdojo where exec --project prj-0001`                                                                |
| `exec validate`         | Validates the schedule, events, the location of execution records, and the Git exclusion of locks (`--records-only` covers only the location and the schema and file names of exec events; `--schedule-only` covers only the schedule and events; the two cannot be used together)                                                                         | `specdojo exec validate --project prj-0001`                                                             |
| `exec refresh`          | Recalculates the state, Ready, CPM, and gantt-chart                                                                                                                                                                                                                                                                                                        | `specdojo exec refresh --project prj-0001`                                                              |
| `exec claim`            | Sets a task to `doing`. For a task with `execution: human` and a task without a plan, creates the result at `runs/<origin>/<item ID>/fixed/result.md`; claiming again reuses the same result. When the path of the result to create exceeds 160 characters from the repository root, stops with exit code 1 without writing either the event or the record | `specdojo exec claim --project prj-0001 --task <task-id> --by agent-1`                                  |
| `exec complete`         | Sets a task to `done` (`--task` may be omitted if the actor has exactly one `doing` task)                                                                                                                                                                                                                                                                  | `specdojo exec complete --project prj-0001 --by agent-1`                                                |
| `exec reopen`           | Returns a task completed by mistake from `done` to `todo`                                                                                                                                                                                                                                                                                                  | `specdojo exec reopen --project prj-0001 --task <task-id> --by indie --msg "completion criteria unmet"` |
| `exec block`            | Sets a task to `blocked`                                                                                                                                                                                                                                                                                                                                   | `specdojo exec block --project prj-0001 --task <task-id> --by agent-1 --msg "waiting"`                  |
| `exec unblock`          | Returns `blocked` to `doing`                                                                                                                                                                                                                                                                                                                               | `specdojo exec unblock --project prj-0001 --task <task-id> --by agent-1 --msg "resume"`                 |
| `exec release`          | Returns `doing` / `blocked` to `todo`                                                                                                                                                                                                                                                                                                                      | `specdojo exec release --project prj-0001 --task <task-id> --by agent-1`                                |
| `exec cancel`           | Sets `todo` to `cancelled`                                                                                                                                                                                                                                                                                                                                 | `specdojo exec cancel --project prj-0001 --task <task-id> --by agent-1 --msg "scope removed"`           |
| `exec run`              | Generates a plan and executes an agent                                                                                                                                                                                                                                                                                                                     | `specdojo exec run --project prj-0001 --task <task-id>`                                                 |
| `exec handoff`          | Checks the proposed diff of protected settings that was blocked, applies it to the integration destination, and commits it                                                                                                                                                                                                                                 | `specdojo exec handoff apply --project prj-0001 --register PJR-0012`                                    |
| `exec resume`           | Resumes, in the existing worktree, a task that is `doing`, a task that stopped at the reporter or integration stage, or a task deferred by a usage limit that is due                                                                                                                                                                                       | `specdojo exec resume --project prj-0001 --due`                                                         |
| `exec cycle`            | Executes in sequence, within a single lock, the resumption of deferred tasks, the rebuild of the doc-index, the regeneration of old tracks, the state recalculation, and the `--auto` loop                                                                                                                                                                 | `specdojo exec cycle --project prj-0001 --loop`                                                         |
| `exec status`           | Shows the execution state                                                                                                                                                                                                                                                                                                                                  | `specdojo exec status --project prj-0001 --state blocked`                                               |
| `exec queue`            | Schedules an order that mixes grade, `exec run`, and post-integration processing, and runs it in order (see “exec queue”)                                                                                                                                                                                                                                  | `specdojo exec queue add 20261206-nightly --project prj-0001 --step "exec run --register PJR-XXXX"`     |
| `exec stop`             | Stops a running `exec run --auto`, `exec cycle`, or exec queue after the running tasks or stage finish. For `grade run`, interrupts the agent that is evaluating, takes in the finished evaluations, and stops (see “exec stop”)                                                                                                                           | `specdojo exec stop --project prj-0001 --msg "Change exec-defaults"`                                    |
| `exec watch`            | Waits until an event of a specified kind is newly added to the watch records, outputs its content, and ends (see “exec watch”)                                                                                                                                                                                                                             | `specdojo exec watch --project prj-0001 --event stalled --timeout 2h`                                   |
| `exec plan`             | Generates only the plan                                                                                                                                                                                                                                                                                                                                    | `specdojo exec plan --project prj-0001 --task <task-id>`                                                |
| `exec archive`          | Deletes the plan with `--delete`. The save operation (without `--delete`) is deprecated and has no effect                                                                                                                                                                                                                                                  | `specdojo exec archive --project prj-0001 --task <task-id> --delete`                                    |
| `exec shorten-run-dirs` | Moves old run directory names that repeat the item ID to the short form, and rewrites the paths in the records (`--dry-run` shows the count and the longest path)                                                                                                                                                                                          | `specdojo exec shorten-run-dirs --project prj-0001 --dry-run`                                           |
| `exec move-events`      | Moves events with old names directly under `exec/events/` to `exec/events/<task_id>/` and stages them (does not commit; `--dry-run` shows the sources and destinations)                                                                                                                                                                                    | `specdojo exec move-events --project prj-0001 --dry-run`                                                |
| `exec records prune`    | Removes the execution records of items closed a given number of days ago from the working tree and Git tracking, and stages the removals (does not commit; `--dry-run` shows the targets and the reasons for keeping)                                                                                                                                      | `specdojo exec records prune --project prj-0001 --older-than 90 --dry-run`                              |
| `exec records audit`    | Compares the current content with a base commit, and shows the tickets and events that were rewritten or deleted without the CLI, and the changes without a record (read-only; see “exec records audit”)                                                                                                                                                   | `specdojo exec records audit --project prj-0001 --base v1.2.0`                                          |

In addition to the people and agents in the rosters, `--by` of the recording commands such as `exec claim`, `release`, `block`, `unblock`, `complete`, `reopen`, and `cancel` accepts the same reserved actors as `register` (`SpecDojo`, `specdojo-orchestrator`, and `night-orchestrator`). `coordinator-orchestrator` does not execute anything itself, so it is refused in `--by` of `exec`. `exec refresh` and `exec status` read events recorded by a reserved actor as they are. A name that is neither in the rosters nor a reserved actor stops with an error before recording. `reopen` and `--take-over` are limited to human actors.

For `--owner` of `exec claim` and `exec scheduler` (and the environment variable `SPECDOJO_OWNER`, and the first role in the roster), give a standard role or a Role code in the role definition of `roles_path` (`pm-roles.yaml`). The value is changed to upper case before it is compared, and a code that is in neither stops the command with the usable codes and how to fix it. The command also stops when a code in the role definition does not have the decided shape.

`exec complete` checks the actor in `--by` against the owner of the task. The same check is made with `--dry-run`.

- Mismatch with the owner's role: When the actor in `--by` does not have the role in the task's `owner` in the roster, `WARN:` is output to standard error. The recording is not stopped, and the exit code does not change. For an intended recording, add `--allow-owner-mismatch`: no warning is output, and the fact is left at the end of `msg` of the event in the form `(--allow-owner-mismatch: owner PO)`. The handling of reserved actors and the owners that are not checked are the same as for `register close` ([[specdojo:command-reference-register|CLI Command Reference (register)]]). The check is not made when an agent in the roster completes a task with `execution: agent`.
- Completing a human task on someone's behalf: `--msg "<reason>"` is required when a task with `execution: human` is completed in the name of an agent or a reserved actor. If it is omitted, is blank, or is the fixed message `complete task` that is recorded when omitted, the command stops with exit code 1 without recording. The reason is left in `msg` of the event. The warning about a mismatch with the owner's role is output even when a reason is given.

Neither check applies to completion that the runner, such as `exec run`, records automatically.

The title, table columns, and progress summary of the Gantt chart that `exec refresh` and `exec claim` create, and the headings, notes, and handoff that `exec run` writes in the result, are written in the language selected with `output_locale` in the settings. The plan, result, and review documents that `exec plan` and `exec run` create are also created from the template in the selected language. If there is no template in that language, they are created from the Japanese template, and this is reported to standard error. Plans, results, and tickets are read in either language, so you can resume from where you left off even after switching the setting ([[specdojo:specdojo-config-reference|SpecDojo Configuration Reference]]).

The following are internal commands that the runner, jobs, and the orchestrator call as components. They are not shown in the help list, but calling them works as before.

| Command          | Use                                                                                                                                                                                                                                                                                          | Example                                                                            |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| `exec scheduler` | Selects the next task automatically and claims it (`--dry-run` only selects)                                                                                                                                                                                                                 | `specdojo exec scheduler --project prj-0001 --by agent-1`                          |
| `exec slots`     | Shows the limits and the number in use of the slots that exec runs of the same project share (such as `--join`, providers, and parent validation), and the reserved ranges of changes with the items waiting for them. `--release-scope <item>` releases a reservation left by a stopped run | `specdojo exec slots --project prj-0001`                                           |
| `exec trial`     | Tries the same plan in isolation with multiple agents, and manages comparison, evaluation, and adoption                                                                                                                                                                                      | `specdojo exec trial run --project prj-0001 --plan <path> --agent agent-a agent-b` |

Whether `--msg` of a state event is required or may be omitted depends on the event type.

| Command                                       | `--msg`        | Fixed message recorded when omitted                                         |
| --------------------------------------------- | -------------- | --------------------------------------------------------------------------- |
| `claim` / `complete` / `release`              | May be omitted | `claim task` / `complete task` / `release task`                             |
| `block` / `unblock` / `reopen` / `cancel`     | Required       | - (because the message itself states the reason or the basis for resuming)  |
| `complete` (a human task on someone's behalf) | Required       | - (because the message itself states the reason for acting on their behalf) |

### 1.1. exec plan

#### 1.1.1. What it does

Generates a plan for a Schedule task, a deliverable in the catalog, or a register item.

#### 1.1.2. Syntax and main options

`Usage: specdojo exec plan [options]`

```bash
npx specdojo exec plan --project prj-0001 --register PJR-0012
npx specdojo exec plan --project prj-0001 --deliverable prj-overview --mode review
```

Specify exactly one of `--task`, `--deliverable`, and `--register` as the target.

| Option                    | Use                                                                                                |
| ------------------------- | -------------------------------------------------------------------------------------------------- |
| `--project <projectId>`   | Specifies the target project                                                                       |
| `--task <taskId>`         | Targets a Schedule task                                                                            |
| `--deliverable <localId>` | Targets a deliverable in the catalog by its `local_id`                                             |
| `--register <pjrId>`      | Targets a register item. Unlike `exec run`, only one ID can be given                               |
| `--mode <mode>`           | Selects `edit` (default) or `review`. For `--deliverable`                                          |
| `--approach <approach>`   | Selects the approach template. For `--deliverable`                                                 |
| `--track <track>`         | Decides the owner role from `owner_rules` in the `sch-strategy` of this track. For `--deliverable` |
| `--out <path>`            | Changes where the plan is written                                                                  |

#### 1.1.3. Detailed behavior

For a plan that targets a deliverable in the catalog (`exec plan --task`, and schedule tasks of `exec run`), when the `local_id` is not found in the catalog, the command stops with exit code 1 without writing the plan. For a deliverable in a repository declared in `repos` (whose catalog path is `<repo>:<path>`), `targets` in the plan and result is set to `<repo>:<path>`, and the evidence and commits are also handled in the same repository (see `repos` in the [[specdojo:specdojo-config-reference|SpecDojo Configuration Reference]]).

### 1.2. exec run

#### 1.2.1. What it does

Generates a plan and executes an agent. The target can be a Schedule task, a register item, a saved plan, a deliverable in the catalog, or a Job.

#### 1.2.2. Syntax and main options

`Usage: specdojo exec run [options]`

Main options:

| Option                                  | Use                                                                                                                                                                                                                                                | Target                                                                                                      |
| --------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `--task <task-id>`                      | Specifies the target task                                                                                                                                                                                                                          | State transition commands / `run` / `plan`                                                                  |
| `--by <actor>`                          | Specifies the execution actor / agent nickname (also selects the agent for a manual target)                                                                                                                                                        | State transition commands / `run` / `resume` / `worktree agent`                                             |
| `--exec-defaults <path>`                | Specifies the exec-defaults to read. The old `--agent-config` is deprecated (this option takes priority when both are used)                                                                                                                        | `run`                                                                                                       |
| `--edit-by <nickname>`                  | Agent nickname used for edit tasks in an `--auto` batch                                                                                                                                                                                            | `run --auto` / `resume`                                                                                     |
| `--review-by <nickname>`                | Agent nickname used for `--auto` review tasks, or for the post-integration review of register                                                                                                                                                      | `run --auto` / `run --register --post-review` / `resume`                                                    |
| `--strategy <name>`                     | Switches the selection strategy (`critical-first` by default / `fifo`, the order in which tasks became Ready)                                                                                                                                      | `scheduler` / `run --auto`                                                                                  |
| `--auto` / `--loop`                     | Selects Ready tasks automatically / repeats until there are no Ready tasks                                                                                                                                                                         | `run`                                                                                                       |
| `--track <track>`                       | Limits the selection of `--auto` to one track. A track that does not exist is an error before the claim. When omitted, all tracks are targets                                                                                                      | `run --auto` (can be used with `--parallel` / `--loop` / `--dry-run`)                                       |
| `--parallel <n>`                        | Specifies the maximum number of agents running at the same time                                                                                                                                                                                    | `run --auto` / worktree mode of register                                                                    |
| `--unknown-scope <parallel\|serialize>` | How to handle a range of changes that cannot be estimated. The default is `parallel`. With either value, an item with a known overlap waits its turn until after the integration                                                                   | `run --auto` / worktree mode of register                                                                    |
| `--worktree`                            | Executes in isolation in a worktree                                                                                                                                                                                                                | `run --task` / `run --register` / `run --job`                                                               |
| `--in-place`                            | Executes a register item in the current working tree (overrides `run.register_execution`)                                                                                                                                                          | `run --register`                                                                                            |
| `--track-state`                         | Records the claim / complete state events                                                                                                                                                                                                          | `run --task`                                                                                                |
| `--archive-on-success`                  | Deprecated and has no effect. Execution records remain in the normal run directory even without it                                                                                                                                                 | `run`                                                                                                       |
| `--register <PJR-ID>`                   | Specifies register items (`run` accepts multiple IDs separated by spaces or commas, `plan` accepts only one; the default location is `run.register_execution`)                                                                                     | `run` / `plan`                                                                                              |
| `--register-filter`                     | Selects register items deterministically by the conditions of type / priority / status / limit                                                                                                                                                     | `run`                                                                                                       |
| `--register-commit`                     | For each successful ID, combines the changes made by that execution into one commit. Before the commit, it checks for changes outside the scope and for a promotion to `ready`, and stops on them (ignored in worktree mode, which always commits) | `run --register`                                                                                            |
| `--post-review`                         | Performs a completion review after the worktree integration, and sets a todo / issue to close or waiting according to the verdict                                                                                                                  | `run --register --worktree`                                                                                 |
| `--on-failure <stop\|continue>`         | Whether to stop or continue with the remaining IDs when one fails midway (the default is `stop`)                                                                                                                                                   | `run --register`                                                                                            |
| `--branch <repo>=<name>`                | Specifies the name of the product work branch for each run (repeatable)                                                                                                                                                                            | Worktree mode of register                                                                                   |
| `--integration-branch <repo>=<branch>`  | Specifies the integration destination of a product repository for each run (repeatable)                                                                                                                                                            | Worktree mode of register                                                                                   |
| `--resume`                              | Resumes the stage where the run stopped (executor / reporter / integration) with the existing worktree and checkpoint                                                                                                                              | Worktree mode of register                                                                                   |
| `--resume-from executor`                | Resumes, from the executor stage, a run that stopped at the reporter stage or at the integration stage with nothing integrated, while keeping the existing work                                                                                    | Worktree mode of register (used with `--resume`), `resume --task` of schedule (cannot be used with `--due`) |
| `--resume-note <text>`                  | Before resuming from the executor, adds resume instructions to the plan of the run, just before the reference to the common conventions (repeatable)                                                                                               | `run --register <PJR-ID> --resume --resume-from executor` (exactly one ID)                                  |
| `--force-restart`                       | Discards the worktree without saving it and re-executes the whole item even if the work of a resumable run remains                                                                                                                                 | Worktree mode of register                                                                                   |
| `--join`                                | Joins a running register worktree execution and runs in parallel without waiting for it to end (the limit is `run.max_concurrent_runs`)                                                                                                            | Worktree mode of register                                                                                   |
| `--executor-by <nickname>`              | Agent for the executor stage. For register, it can also be specified per item with `PJR-ID=nickname,...`                                                                                                                                           | `run --auto` / `resume` / `run --register` / `run --plan` / `run --deliverable`                             |
| `--reporter-by <nickname>`              | Agent nickname used for the reporter stage of the executor/reporter pipeline                                                                                                                                                                       | `run --auto` / `resume` / `run --register` / `run --plan` / `run --deliverable`                             |
| `--on-rate-limit <action>`              | What to do when a designated agent reaches its limit. `stop` / `wait` / `fallback`                                                                                                                                                                 | `run` / `resume`                                                                                            |
| `--fallback-executor-by <name>`         | Agent that takes over the executor stage only once, on `fallback` for a rate limit or when a connection cannot be made                                                                                                                             | `run` / `resume`                                                                                            |
| `--fallback-reporter-by <name>`         | Agent that takes over the reporter stage only once, on `fallback` for a rate limit or when a connection cannot be made                                                                                                                             | `run` / `resume`                                                                                            |

#### 1.2.3. Examples

Representative uses of `exec run`:

```bash
# Execute once in the current repository
specdojo exec run --project prj-0001 --task <task-id>

# Also record claim/complete
specdojo exec run --project prj-0001 --task <task-id> --by agent-1 --track-state

# Execute once, isolated in a worktree
specdojo exec run --project prj-0001 --task <task-id> --worktree

# Execute Ready tasks automatically
specdojo exec run --project prj-0001 --auto --parallel 5

# Execute continuously until there are no Ready tasks
specdojo exec run --project prj-0001 --auto --loop --parallel 5

# Execute only the specified track continuously
specdojo exec run --project prj-0001 --auto --track data-flow-uc-rewrite --loop --parallel 3

# Execute a register item (moves to in-progress at the start, review on success, and waiting on failure)
specdojo exec run --project prj-0001 --register PJR-0012

# Execute multiple items serially, explicitly in-place, and commit for each successful ID
specdojo exec run --project prj-0001 --register PJR-0012 PJR-0013 --in-place --register-commit

# Continue with the remaining items even if one fails midway (the default is to stop on failure)
specdojo exec run --project prj-0001 --register PJR-0012,PJR-0013 --on-failure continue

# Narrow the register by flat conditions, and execute in ascending order of ID
specdojo exec run --project prj-0001 --register-filter --register-types todo --register-priorities high --register-statuses open --register-limit 3

# Execute with the deliverables isolated in a worktree, and merge back into the integration branch
specdojo exec run --project prj-0001 --register PJR-0012 --worktree

# Set the integration destination of app1 to the local feature/login for this run only
specdojo exec run --project prj-0001 --register PJR-0012 --worktree --integration-branch app1=feature/login

# Perform a read-only review after the integration, and close a completed todo / issue automatically
specdojo exec run --project prj-0001 --register PJR-0012 --worktree --post-review

# Show the proposed diff that was blocked by protected settings, and commit it to the integration destination after confirmation
specdojo exec handoff apply --project prj-0001 --register PJR-0012

# Execute multiple items in parallel while isolated in worktrees
specdojo exec run --project prj-0001 --register PJR-0012 PJR-0013 --worktree --parallel 2

# Execute with the agents of both stages of the executor/reporter pipeline specified explicitly
specdojo exec run --project prj-0001 --register PJR-0012 --executor-by claude-expert-executor --reporter-by claude-reporter --worktree

# Assign a different executor to each item, and check the resolved result before executing in parallel
specdojo exec run --project prj-0001 --register PJR-0012 PJR-0013 --executor-by PJR-0012=codex-expert-executor,PJR-0013=claude-expert-executor --reporter-by gemma-reporter --worktree --parallel 2 --dry-run

# Resume an item that stopped midway from the stage where it stopped (executor, reporter, or integration)
specdojo exec run --project prj-0001 --register PJR-0012 --worktree --resume

# Resume from the executor in the existing worktree, to fix a parent validation failure on the deliverable side
specdojo exec run --project prj-0001 --register PJR-0012 --worktree --resume --resume-from executor

# Add resume instructions to the plan, and then resume from the executor in the existing worktree
specdojo exec run --project prj-0001 --register PJR-0012 --worktree --resume --resume-from executor --resume-note "Fix the document in done criterion 3 of the ticket first"

# Generate a Run for each period from a Job Definition and execute it
specdojo exec run --project prj-0001 --job job-weekly-report --input period=2026-W32
```

#### 1.2.4. Detailed behavior

When reserving the range of changes, words in the body that are too broad, such as `docs/`, `src/`, and `./`, are excluded with a warning. If the range is empty, `--unknown-scope` is followed. Explicit `targets` / `target_path` and globs that reserve a whole area are kept, and a warning that the range is broad is given before the reservation. When the preparation fails, the newly obtained reservation is released, and an unintegrated reservation that existed before the re-execution is kept. The automatic selection of schedule keeps the waiting between tasks in the same run, and releases the reservations when the run ends. The next reservation check releases the reservation of a stopped run when nothing of it is left, and narrows it to the files actually changed when a worktree or a branch remains. See “Waiting in order for items whose ranges of changes overlap” in the [[specdojo:exec-operation-guide|exec Operation Guide]] for the detailed rules on estimating ranges and reclaiming reservations.

`--plan` and `--deliverable` do not have the pipeline declaration of Schedule either, so they are executed in the two stages of executor/reporter only when at least one of `--executor-by` / `--reporter-by` is specified. The stage that was not specified is decided by automatic selection by `stage_role`. With `--plan`, the reporter fills in the scaffolded result, so a plan that has `task_id` in its frontmatter is required. Using them together with `--by` is an error. When an agent for pipelines that has `stage_role` is specified in `--by`, the run does not become blocked with an unfilled result; it is refused before execution with an error that directs you to use `--executor-by` / `--reporter-by`.

The default for the rate limit of a designated agent is `stop`. `wait` uses the reset / retry-after of the provider, and then `rate_limit_policy.cooldown_seconds`; if the wait is within `rate_limit_policy.pinned.max_wait_seconds` (8 hours by default), it resumes the same stage with the same agent. `fallback` switches only once, to the agent in the corresponding fallback flag or in `rate_limit_policy.pinned.fallback_executor_by` / `fallback_reporter_by`. When no fallback is specified, and when the fallback agent also reaches its limit, it stops. The CLI takes priority over `exec-defaults.yaml`. The execution lock of the project is held while waiting.

If a default fallback from configuration (including provider overrides and `routing`) resolves through aliases to the agent used for that stage, the CLI prints a one-line notice and proceeds without a fallback. On resume, it compares against the recorded agent. The action becomes `stop` when it was `fallback`; `stop` and `wait` stay unchanged. Explicitly selecting the same agent with a CLI fallback flag stops with an error.

A connection failure that matches `connection_error_detection` is handled independently of the value of `--on-rate-limit`: if there is a corresponding fallback flag or a fallback agent in the settings, it switches only once. When no fallback is specified, it stops as a normal failure and does not wait to resume with the same agent. The agents switched from and to, the time, and the cause are recorded through the same path of the pipeline state, evidence, and result as a switch for a rate limit.

Agents are specified only with the nicknames in the roster shared by the repository (`.specdojo/agent-members.yaml`). For manual targets (such as `--task` / `--register`), use `--by <nickname>`; for an `--auto` batch, use `--edit-by` / `--review-by` for each mode. Batches are started only with `--auto`. The order of priority for resolution is “single specification (`--by`) > specification per mode (`--edit-by` / `--review-by`) > automatic selection”.

Unless `--by` is specified, `--register` is executed in the same two stages of executor/reporter as `agent_pipeline` of a Schedule task (the phase settings in `sch-strategy-<track>.yaml`). An agent with `stage_role: executor` edits and validates the deliverables, and an agent with `stage_role: reporter` renders the result from the evidence. The agent is not selected from the owner or role. The agents are decided for each ticket in the following order.

1. A stage specified with `--executor-by` / `--reporter-by` uses that agent.
2. If `.specdojo/exec-defaults.yaml` has a `routing` that corresponds to the `difficulty` of the ticket, it fills in the agents of the stages that were not specified, the handling of limits, and the fallback. See “Difficulty routing of register” in the [[specdojo:exec-config-guide|exec Configuration Guide]] for the format.
3. If neither stage has been decided, the agents are selected automatically in `priority` order from those with `stage_role: executor` (with `mode: edit` or no `mode`) and those with `stage_role: reporter`. An agent without `stage_role` (such as one only for translation) is not a candidate.

In the following cases, it stops with an error before execution.

- When only one of the stages is decided even after combining 1 and 2. This includes specifying only one stage for a ticket that has no corresponding `routing`.
- When automatic selection finds no matching agent for one of the stages.
- When the `stage_role` of a specified agent does not match the stage.

For multiple items, you can also specify the executor per item, as in `--executor-by PJR-0001=exec-a,PJR-0002=exec-b`. A specification per item must include all of the selected items; an ID that is not a target and a missing item are errors before execution. With `--resume`, a stage without a specification reuses the agent recorded in the run.

See the [Schedule Execution Operation Guide](../guides/schedule-operation-guide.md) for the claim protection and selection strategy of `exec scheduler` and the slot management of `--auto --loop --parallel`, and the [exec Operation Guide](../guides/exec-operation-guide.md) for the conditions for running `exec reopen`.

Execution of register items (`--register` and `--register-filter`) works as follows.

- Selecting items
  - `--register` executes the items of the specified tickets.
  - `--register-filter` selects items by the comma-separated conditions of `--register-types` / `--register-priorities` / `--register-statuses` and by `--register-limit`, a positive integer. When the conditions are omitted, items that are open and of an executable type are the targets.
- Target types (the same for both ways of selecting)
  - Types that can be executed: `todo` / `issue` / `change-request` / `question` / `risk`
  - Types that are not targets: `epic` / `decision` / `note` / `handoff`
- How the execution location is decided
  - The default is chosen with `run.register_execution` (`worktree` / `in-place`) in `.specdojo/exec-defaults.yaml`. When it is not set, it is in-place for compatibility.
  - `--worktree` / `--in-place` override the setting. Specifying both is an error.
- Merge and commits (worktree mode)
  - It isolates the changes to deliverables, serializes the status transitions (`start` / `review` / `waiting`), and merges back on success.
  - At integration, the intermediate commits of the exec branch (such as the checkpoint of `start`, the deliverables, and `review`) are combined into one commit whose parent is the tip of the integration destination, and the integration destination moves forward by fast-forward. One successful execution puts one commit into the integration destination. In cases such as when a conflict has to be resolved, there are two commits as before: the folded commit and the merge commit (see “Merge in automatic execution” in the [[specdojo:exec-worktree-guide|exec worktree Operation Guide]]).
  - When the only conflicts with the integration destination are on the lines of the version of the source (`translated_from.source_hash` of a translation and the values in `docs/<locale>/translated-from.yaml`), the runner merges the integration destination into the exec branch, recomputes the version from the merged source, runs the parent validations again, and then integrates. For a conflict in the text of the source or of the translation, or in another file, it stops and shows the conflicting files and how to continue (see “Merge in automatic execution” in the [[specdojo:exec-worktree-guide|exec worktree Operation Guide]] for the conditions and the records).
  - Worktree executions of schedule tasks (`--auto`, `--track`, and `--task`) take the same form, and one commit goes into the integration destination. Events such as completion are recorded in a separate commit after the integration (see “Recording execution records” in the [[specdojo:schedule-operation-guide|Schedule Execution Operation Guide]] for the form of the subject).
- Review after the integration
  - When `--post-review` or `run.register_post_review: true` is specified, completion is judged after the merge back, and a todo / issue can be closed automatically.
- Specifying parallel execution
  - `--parallel <n>` can be specified only in worktree mode.

`--branch <repo>=<name>` overrides the name of the product work branch in the worktree mode of register. For example, specify `specdojo exec run --project prj-0001 --register PJR-0012 --worktree --branch app1=feature/login`. Repeat the option for multiple repositories. A repository that is not declared, a duplicate of the same repository, an empty value, and an invalid Git branch name are refused. When the name overlaps the branch of another item or a branch of the same name created by hand, it stops before start, so resolve it by changing the topic, with this specification, or with `repos[].branch_template`. No sequence number is added automatically. It does not apply to the branches SpecDojo uses for recording. `--resume` uses the recorded name, so the specification does not need to be repeated, and changing to another name is refused.

When `sync.enabled: true`, start, review, and waiting of `exec run --register` and the close of post-review are committed and pushed to the register branch. The edits to the ticket by the executor are set aside after validation, and the commit of exec does not include the ticket and events. The edits set aside are sent to the dedicated branch in the same single commit as the transition to `review`, so one successful item puts two commits on the dedicated branch: start and review (the same in in-place mode). When the transition fails, the edits are put back into the ticket of the working tree. In worktree mode, the commits of the dedicated branch enter the integration destination as one merge commit, made by the merge at the end of the run, so the commits created at the integration destination are one integration commit per item and one merge commit per run (a run that uses post-review has one merge commit per item). See “Subject and body of recording commits” in the [[specdojo:register-operation-guide|Register Operation Guide]] for the form of the subject and body. When synchronization fails, it stops while keeping the edits. See the [[specdojo:register-operation-guide|Register Operation Guide]] for setup and recovery. When it is not set, the behavior is as before.

The default name of a product work branch is `feature/{topic}`. In `repos[].branch_template`, you can set, for example, `{type}/{topic}` for GitHub flow or the earlier default `exec/{project}-{id}`. See “Keys of `repos`” in the [[specdojo:specdojo-config-reference|SpecDojo Configuration Reference]] for the default forms of commits and merge commits and for the settings that restore the earlier forms. Choose the form of integration with `repos[].integration_strategy`: `merge` (default), `ff`, or `branch-only`. `ff` integrates only when a fast-forward is possible, and stops if the branches have diverged. Neither an automatic rebase nor a synchronizing merge is performed.

`--integration-branch <repo>=<branch>` overrides the integration destination of the product repository `<repo>` for that run only, in the worktree mode of register. Repeat the option for multiple repositories. `<repo>` must be declared in `repos[].name`, and `<branch>` must be a valid local branch that exists in that repository; remote branches are not fetched and local branches are not created. A duplicate of the same `<repo>`, a repository that is not declared, and an empty value are refused before the status of register is changed. The order of priority for the integration destination is “specification of the run → `repos[].integration_branch` → current branch of that repository”. The integration destination is decided and recorded at the start of the run. Even if the settings or the current branch change midway or before resumption, the changes are integrated into the recorded integration destination.

When multiple items are executed with `--parallel`, the specification applies in the same way to each selected item run. When an interrupted run is resumed with `--resume`, the specification at the start is reused from `pipeline-state.json`, so the option does not need to be repeated. When a value is specified again at resumption, it must match the specification at the start; a specification that changes or adds an integration destination in the middle of a run is refused. The multi-repository trace in the result records the integration destination branches actually used and the commit snapshot after the integration.

`--resume` is only for the pipeline in the worktree mode of register. It resumes the latest run that stopped midway from the stage where it stopped, while keeping the existing worktree and the uncommitted work. The stage to resume is decided by the record in `pipeline-state.json`. To fix a parent validation or integration failure on the deliverable side, use it together with `--resume-from executor` to return a run that stopped at the reporter or integration stage to the executor stage. A run whose integration has succeeded or in which some repositories have been integrated, a run that stopped at the integration stage and whose worktree is in the middle of a merge, a specification without `--resume`, and a value other than `executor` are refused.

`--resume-note <text>` adds resume instructions to the plan of the run when returning with `--resume --resume-from executor`. Words in the instructions that contain angle brackets (such as `reporter-attempt-<n>`) are automatically enclosed in inline code. A specification without `--resume-from executor`, a specification where the number of IDs in `--register` is not one, use together with `--register-filter`, and an empty string stop with an error before the status of register is changed.

Executor and reporter fallback choices are also checked before appending instructions to the plan. If an explicit fallback is the same agent, is unknown, or has the wrong stage role, the command stops without appending the instructions. Retrying with corrected choices therefore does not duplicate the instructions.

When the records needed for resumption are insufficient, and when merging the integration destination before resumption causes a conflict, it stops with exit code 1 without changing the status of register or the work in the worktree. A conflict only on the lines of the version of the source is recomputed, and the resumption continues. When an item with resumable work remaining is executed without `--resume`, it also stops, to protect the unintegrated work. To discard it and start over from the beginning, specify `--force-restart`. See “Resuming a register execution” in the [[specdojo:exec-operation-guide|exec Operation Guide]] for how the stage is decided, the reuse of evidence, the merge of the integration destination, and the handling in each situation.

When `pipeline.post_integration` is set in `.specdojo/exec-defaults.yaml`, the parent runner runs fixed processing after the integration commit of a worktree execution (register, schedule, or job), while still holding the exec lock. The only ID that can be specified is `build-dist` (`npm run build`), and each element is `{ id, paths }`. It runs only when the diff of the integration commit (including deletions and both the old and new names of renames) matches a glob in `paths`. If it fails, the integration is not reverted; `dist/.specdojo-build-failed` is placed, and the next `exec` is stopped by the dist-freshness check. When it succeeds, the marker is deleted. The result (`passed` / `failed` / `skipped`) remains in `post-integration.log` (JSON Lines) in the records of the run and in the `[post-integration]` lines of standard output, and resuming the integration stage does not repeat processing that has already been recorded. See the [exec Configuration Guide](../guides/exec-config-guide.md) for how to write the settings.

When `--by` is specified, a single agent completes both the editing of the deliverables and the filling in of the result in one execution.

See the [Register Operation Guide](../guides/register-operation-guide.md) for what a register execution handles, its state tracking, and the handling of commits, and the [exec Operation Guide](../guides/exec-operation-guide.md) for the whole execution flow.

`exec run --register ... --resume` defaults to the `integration_branches` stored in the stopped run's `pipeline-state.json`. A different explicit `--integration-branch` is refused with both recorded and requested names before register intake, worktree synchronization, or agent startup.

### 1.3. exec queue

#### 1.3.1. What it does

`exec queue` keeps an order that mixes grade, `exec run` (register and schedule), and post-integration processing in a queue file, and the runner waits for each stage within a lane before starting the next. Use `--lane` to run several ordered lanes within one reservation. The queue remains in `<execution_path>/queues/<queue-id>.json` and does not disappear when the session of the orchestrator ends. The file is managed by Git, so the user or the orchestrator commits it, as with recording commits.

#### 1.3.2. Syntax and main options

`Usage: specdojo exec queue [options] [command]`

| Command                                         | Content                                                                                  |
| ----------------------------------------------- | ---------------------------------------------------------------------------------------- |
| `exec queue add <queue-id> --step <spec>...`    | Creates a queue. An ID that already exists is refused. See below for how to name the ID  |
| `exec queue append <queue-id> --step <spec>...` | Adds stages to an unfinished queue, including while it runs                              |
| `exec queue remove <queue-id> <index>`          | Removes a pending stage without renumbering indices                                      |
| `exec queue run <queue-id>`                     | Runs the queue in order. A stopped queue resumes from the stage where it stopped         |
| `exec queue status [queue-id]`                  | Shows the list of queues, or the state, exit code, and reason of each stage of one queue |
| `exec queue cancel <queue-id> --msg <text>`     | Cancels the queue. A running queue stops before it starts the next stage                 |

On `add` and `append`, `--lane <name>` selects the lane for subsequent stages and defaults. The implicit lane is `default`. Lane names use lowercase letters, digits and hyphens, up to 64 characters. Defaults apply only to `exec run` stages in that lane, not to grade, `exec resume`, or build stages. Default integration targets apply only to register stages, which also get `--worktree` unless they specify `--in-place`. A stage with `--by` does not get the default executor.

| Option                                                                    | Meaning                                                                              |
| ------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| `--executor-by <nickname>` / `--reporter-by <nickname>`                   | Default executor and reporter for the lane                                           |
| `--fallback-executor-by <nickname>` / `--fallback-reporter-by <nickname>` | Default fallback agents                                                              |
| `--on-rate-limit <stop\|wait\|fallback>`                                  | Default pinned-agent rate-limit policy                                               |
| `--integration-branch <repo=branch>`                                      | Default product integration target; repeat per repository                            |
| `add --parallel <n>`                                                      | Maximum concurrent lanes (1–32, default 1), also capped by `run.max_concurrent_runs` |
| `add --on-lane-failure <stop\|continue>`                                  | Stop other lanes on a stop-stage failure (default `stop`), or let them continue      |

Stage options override lane defaults; integration targets are overridden per repository. Defaults are saved in the reserved stage's argv, so changing defaults with `append` does not alter existing stages. Defaults omitted from `append` are inherited.

#### 1.3.3. Examples

```bash
specdojo exec queue add 20261206-nightly --project prj-0001 \
  --step "exec run --register PJR-AAAA PJR-BBBB" \
  --step-continue "grade run --kind rulebook --if-busy wait" \
  --step "post-integration build-dist"
specdojo exec queue run 20261206-nightly --project prj-0001
specdojo exec queue status 20261206-nightly --project prj-0001
```

Set agents and integration targets once per lane, then add or remove pending stages while the queue runs:

```bash
specdojo exec queue add 20261228-development --project prj-0001 \
  --parallel 2 --on-lane-failure continue \
  --lane docs --executor-by editor --reporter-by reporter \
  --fallback-executor-by backup --on-rate-limit fallback \
  --integration-branch cli=feature/docs \
  --step "exec run --register PJR-AAAA" \
  --step "exec run --register PJR-BBBB --executor-by specialist" \
  --lane code --executor-by coder --reporter-by reporter \
  --integration-branch cli=feature/code \
  --step "exec run --register PJR-CCCC"
specdojo exec queue run 20261228-development --project prj-0001
# From another terminal
specdojo exec queue append 20261228-development --project prj-0001 \
  --lane docs --step "exec run --register PJR-DDDD"
specdojo exec queue remove 20261228-development 2 --project prj-0001
```

#### 1.3.4. Detailed behavior

Use `<YYYYMMDD>-<topic>` (e.g. `20261206-nightly`) for the ID of a new queue. With the date at the beginning, the files in `queues/` line up in the order of the day they were created. `exec queue add` creates the queue even if the ID does not match this form, and suggests on standard error an ID with the date at the beginning. The IDs of existing queues can be used as they are.

Line up the stages in the specified order with `--step <spec>` (stops its lane if it fails) and `--step-continue <spec>` (goes on to the next stage even if it fails). `<spec>` is one of the following allowlist entries, and is split only on whitespace. Quotation marks and backslashes are refused, and it is passed to the specdojo CLI as argv without going through a shell. The project of the queue is added to a stage that does not have `--project`.

| Form of `<spec>`                   | What is executed                                                                                                                                                                                                                     |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `grade run ...`                    | `specdojo grade run ...`                                                                                                                                                                                                             |
| `exec run ...`                     | `specdojo exec run ...`. One of `--register`, `--register-filter`, `--auto`, and `--task` is required. `--job` and `--plan` are refused                                                                                              |
| `exec resume --task <task-id> ...` | `specdojo exec resume --task <task-id> ...`. The resumption of a schedule task can be placed in a stage of the queue. `--task` is required, and `--due` and `--dry-run` are refused                                                  |
| `post-integration build-dist`      | `build-dist` of the post-integration processing (the fixed argv of `npm run build`), run after waiting for and obtaining the exec lock of the project. The marker on failure is also handled in the same way as after an integration |

Within each lane, the runner waits for its child process to end before starting the next stage. Different lanes run up to `--parallel`. For concurrent register stages, the runner adds `--worktree` and uses a primary run plus `--join` runs, preserving existing run slots, provider caps, parent-validation slots, and lifecycle locks. Concurrent register stages reject `--in-place`. Concurrent stages default to `--if-busy wait` when unspecified. Schedule and build stages keep their existing exclusive locks and may wait even within a concurrent queue.

When a concurrent queue mixes schedule stages (`exec run --auto`, `exec run --task`, and `exec resume --task`) or `post-integration build-dist` with register stages, such a stage waits without a time limit until it can take the exec lock of the project exclusively. Register stages share that lock between the primary run and `--join` runs, so an exclusive stage does not start while register stages of other lanes keep following one another. To run an exclusive stage earlier, put it in a separate queue from the register stages, or place it before the register stages in the same lane. For a schedule stage that must not wait, write `--if-busy fail` or `--if-busy skip`. Either one records the stage as failed when the project is busy (a stage that ran nothing with `skip` does not count as succeeded either), and its lane follows `--on-lane-failure` and `--step-continue`.

`--on-lane-failure stop` drains other running stages without starting new ones. `continue` blocks only the failed lane's remaining stages. With `continue`, the queue stays `running` while stages are still running, with only `stopped_step` and `reason` recorded first, and becomes `stopped` when no stage is left running. `--step-continue` advances within its lane after failure. Run the same `exec queue run` command to retry failed stop-stages and unfinished work without repeating successful stages. `exec stop --queue` and cancellation affect all lanes.

`append` and `remove` share a short lock with stage claims and completion writes. A stage appended to an idle lane starts without waiting for other lanes when `--parallel` has room. `remove` marks only `pending` stages as `removed`; running or finished stages are refused. Finished queues reject additions and removals. Existing version 1 files work unchanged: without lane or concurrency fields, they run sequentially as before.

The runner waits for the child processes it started. It does not wait by searching for process names. The state of each stage (`pending`, `running`, `succeeded`, `failed`, or `removed`), its start and end times, and its exit code are written to the queue file stage by stage. The state of a queue ends as one of `succeeded`, `completed_with_failures` (only `--step-continue` stages failed), `stopped` (`stopped_step` and `reason` are recorded), and `cancelled`, and `exec queue run` returns exit code 0 only for `succeeded`. Only one runner runs the same queue at a time, by `exec/.locks/queue-<queue-id>.lock`. A queue that remains `running` because the runner crashed is shown as `running (runner not alive)` in `status`, and `exec queue run` redoes it from the stage in progress. Queues that have not ended are also shown one line each in `queues:` at the end of `exec status`. A queue of a newer version than the CLI is not run, and causes an error with guidance to update the CLI (see “Errors for unknown versions and values” in the [[specdojo:record-event-versioning-guide|Record Event Versioning and Migration Guide]]). For a queue with two or more lanes, `exec queue status` also shows each stage's lane. Even if the output of `exec queue status` or `exec status` is cut off midway with `head` or the like, it ends with exit code 0 without an EPIPE exception.

An `exec run` or `exec resume` stage that ran nothing is treated as a failure with exit code 75, and the reason is kept in `summary`. This happens when `--if-busy skip` avoided another run, and when every item selected by `--register-filter` waits for its dependencies. Outside a queue, the exit code is still 0. Use `--if-busy wait` to wait for the end of the other run, and `--step-continue` when the queue may go on even if nothing ran. A `--register-filter` stage that matches no item at all succeeds.

`exec queue cancel` does not stop the running stage. To stop after running the current stage to a break and continue the same queue later, use `exec stop --queue <queue-id>` (see “exec stop”).

### 1.4. job

#### 1.4.1. What it does

`job` handles the reusable `job-*.yaml` and the job runs materialized from those definitions. Use `exec run --job` for the execution itself.

#### 1.4.2. Syntax and main options

`Usage: specdojo job [options] [command]`

| Command               | Use                                                          | Example                                                                                               |
| --------------------- | ------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------- |
| `job list`            | Shows the Job Definitions and their last Runs                | `specdojo job list --project prj-0001`                                                                |
| `job validate`        | Validates `job-*.yaml`                                       | `specdojo job validate --project prj-0001`                                                            |
| `job checkpoint show` | Shows the latest checkpoint and the repository it belongs to | `specdojo job checkpoint show job-translate-updated-docs --project prj-0001`                          |
| `job checkpoint seed` | Records a checkpoint of the repository to examine            | `specdojo job checkpoint seed job-translate-updated-docs --project prj-0001 --carry-from ../specdojo` |
| `where job`           | Shows the paths of Job Definitions, Runs, and state          | `specdojo where job --project prj-0001`                                                               |

#### 1.4.3. Detailed behavior

When `repo: <name>` is written at the top level of a Job, the Job examines that repository, which is declared in `projects.<id>.repos`. Inputs with `resolve: git_head` and `git_revision: true` are resolved with the Git of that repository, and templates can refer to `{{repo}}` (the name) and `{{repo_root}}` (the absolute path of the root). The Run JSON and the checkpoint record the repository in `repo`; when the `repo` of the Job differs from the repository of the latest checkpoint, it stops without creating a Run.

### 1.5. job checkpoint seed

#### 1.5.1. What it does

Records the Git revision of the repository to examine as a checkpoint.

#### 1.5.2. Syntax and main options

`Usage: specdojo job checkpoint seed [options] <jobId>`

#### 1.5.3. Detailed behavior

`job checkpoint seed <job-id>` records in `<execution_path>/jobs/seeds/` a checkpoint in which the keys of the inputs that read a Git revision from the checkpoint (`from_checkpoint` and `git_revision: true`) are set to `--revision` (`HEAD` by default) of the repository to examine. When `--carry-from <path>` is added, it takes the content of `--path` (when omitted, the part of `task.paths` in the declared repository) from the revision of the current checkpoint in that repository (or from `--carry-revision`), and creates in the repository to examine a commit without a parent that overlays that content on the tree of the base point. Because that commit becomes the checkpoint, the diff of the next Run combines the unprocessed changes from the old checkpoint up to the time of the move with the changes after that. The commit is referenced from `refs/specdojo/job-checkpoints/<job-id>/<key>`, and branches, the index, and the working tree are not changed. `--dry-run` shows the content without creating either the record or the commit.

### 1.6. exec run --job

#### 1.6.1. What it does

Resolves the inputs of a Job Definition and executes the Job.

#### 1.6.2. Syntax and main options

`Usage: specdojo exec run [options]`

#### 1.6.3. Examples

```bash
# Check the resolved runner command / analysis reporter (does not execute)
specdojo exec run --job job-grade-kata --project prj-0001 --input period=2026-W37 --dry-run
```

#### 1.6.4. Detailed behavior

To execute multiple exec, grade, and check steps in sequence, specify `task.steps` instead of `task.command` in a command Job, and start it with the same `exec run --job`. For each step, you can specify `on_failure: stop|continue` (stop by default) and an optional `completion`, which judges by a state file. `task.lock_wait_seconds` (3600 seconds by default) is the maximum time to wait for the project lock, and takes priority over `--if-busy` outside this Job. The results of the steps remain in `attempts[].steps` of the Run JSON; the exit code is 1 if any step failed, 75 if there are only deferrals, and 0 if all steps succeeded. A retry executes from the beginning as a new attempt of the same scheduled run. See the [[specdojo:job-definition-standard|Job Definition Standard]] for the format, and [[specdojo:job-sequence-guide|Examples of Sequential Jobs]] for definitions and starting from cron.

`--input <key=value...>` of `exec run --job` specifies the Job inputs, and `--scheduled-at` is used when a routine or CI passes the logical scheduled run. `enum` in an input definition restricts a string / integer / boolean value, or each element of a list, and `minimum` / `maximum` of an integer restrict its range. In a command template, `{{project_id}}` refers to the resolved project ID, `{{specdojo}}` to the same CLI entry as the current runner, and `{{job_run_id}}` to the determined job run ID. `job_run_id` cannot be referred to in `run.idempotency_key`. A completed Run with the same idempotency key is not executed again, and a failed Run is executed as the next attempt of the same Run ID. By default, a job run is executed in the current working tree. If `--worktree` is added or the Job declares `task.review`, it is executed in a worktree and committed, and is integrated only when the verdict of the review is accepted.

Designate the agent to delegate to by nickname in `task.agent.executor` (and `task.agent.reporter` if needed). A Run that designates both is executed in two stages, executor → reporter, and the reporter writes the result. `--by` replaces them with execution by a single agent, and `--executor-by` / `--reporter-by` replace them stage by stage; all of these take priority over the designation. `job validate` checks only the format of nicknames, so confirm that they exist with `--dry-run`. See the [Job Definition Standard](../standards/job-definition-standard.md) for the boundaries of responsibility and the conventions for writing.

With `task.mode: command`, the runner directly executes the materialized `task.command`. The exit code, standard output, and standard error are recorded in the command evidence; if the exit code is not 0, the Run is set to failed without starting an agent. For stdout / stderr, the evidence body contains both references to logs that are redacted and limited to 64 KiB and the same bounded content, and for a Job that needs a decision, it is passed to `task.analysis.agent` on success. The analysis reporter does not additionally read the referenced logs or the working tree, and decides from this evidence body. The runner execution of the command cannot be replaced with agent execution by `--by` / `--executor-by`. Only the analysis agent can be replaced, with `--reporter-by`.

### 1.7. routine

#### 1.7.1. What it does

`routine` executes tasks regularly based on the definitions in `rtn-*.yaml`, independently of the dependency graph of the schedule. The CLI does not stay running; an external scheduler (cron / a scheduled workflow of CI) calls `routine run --due` idempotently.

#### 1.7.2. Syntax and main options

`Usage: specdojo routine [options] [command]`

| Command            | Use                                                                                                              | Example                                         |
| ------------------ | ---------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| `routine list`     | Shows the definitions, due state, and last execution                                                             | `specdojo routine list --project prj-0001`      |
| `routine status`   | Shows the state, scheduled runs waiting to be executed again after a busy skip, and the recent execution history | `specdojo routine status --project prj-0001`    |
| `routine validate` | Validates `rtn-*.yaml`                                                                                           | `specdojo routine validate --project prj-0001`  |
| `routine publish`  | Publishes the local reports in one commit per UTC date                                                           | `specdojo routine publish --project prj-0001`   |
| `routine run`      | Executes due routines and records `last_run`                                                                     | `specdojo routine run --project prj-0001 --due` |
| `where routine`    | Shows the paths related to routines                                                                              | `specdojo where routine --project prj-0001`     |

Main options:

| Option      | Use                                                                     |
| ----------- | ----------------------------------------------------------------------- |
| `--due`     | Targets only the routines judged to be due                              |
| `--id <id>` | Executes a specific routine immediately, regardless of the due judgment |
| `--dry-run` | Shows the targets without executing them or recording `last_run`        |
| `--force`   | Executes without competing for the lease on sync/routine                |

#### 1.7.3. Detailed behavior

See `Choosing an execution path` in the [exec Operation Guide](../guides/exec-operation-guide.md) for the criteria for choosing among schedule / register / job / routine.

### 1.8. routine run

#### 1.8.1. What it does

Executes the due routines or a specified routine.

#### 1.8.2. Syntax and main options

`Usage: specdojo routine run [options]`

#### 1.8.3. Examples

```bash
# Execute all due routines together (intended to be called from cron / CI)
specdojo routine run --project prj-0001 --due

# Execute a specific routine immediately, regardless of the due judgment
specdojo routine run --project prj-0001 --id rtn-daily-register-sweep

# Check what would be executed (neither executes nor records last_run)
specdojo routine run --project prj-0001 --due --dry-run
```

#### 1.8.4. Detailed behavior

`action` accepts a single object, or an array of one or more elements that are executed in order from the beginning. `action.kind` of a single object and `kind` of each array element accept `job` or `specdojo`. `job` leaves the content of the execution and the validation of inputs to the referenced Job Definition, and follows the execution lock through `exec run --job`. `specdojo` directly starts the specdojo subcommand written in `args` (e.g. `[dashboard, build]`) with `--project` added, and does not take the execution lock (it is only for reading and generating derived files without calling an agent; `exec` and `--project` cannot be written in `args`). The old kinds `register` / `exec-auto` / `exec-resume` / `exec-cycle` have been abolished. See the [routine Operation Guide](../guides/routine-operation-guide.md) for the location of definition files, the format of `interval` or `trigger.cron`, the failure policy for multiple actions, and the due judgment.

When the execution of each routine completes, separately from the latest state in `routine-state.json` on the local machine, one line per execution is appended to `routine-runs.jsonl` in the same location, with `routine_id`, `scheduled_for`, the start and end times, the result, and the job run ID (empty for a `specdojo` action and for a Job that changed nothing). This history is the authoritative source for “routine execution status (yesterday and today)” in the dashboard. The location is under `$XDG_STATE_HOME/specdojo/` (`~/.local/state/specdojo/` when not set), and can be checked with `where routine`. The old files in `generated/` are copied at the first use, and the new state takes priority. A failure without a job run is saved in `<execution_path>/routines/failures/` as a local diagnosis and is not committed. Also when a successful Job changed nothing, the Run record is not committed, and idempotency and the checkpoint are kept with a `noop` record on the local machine.

In a project where `sync` is enabled, `policy.lease` in the routine definition (boolean, `true` by default) selects whether clones compete for each scheduled run. Specify `false` for routines that may be duplicated between clones, such as regenerating the dashboard and the watch. Such a routine does not commit or push the markers for obtaining and completing a lease, and executes even if the remote cannot be reached. The routine execution lock within the same clone is still used.

- Location of the lease: `sync.branches.routine.branch` (`project/<project-id>/sync/routine` by default). The first execution with a lease creates it from the integration branch of the remote. The only commits newly sent here are the markers for obtaining and completing in `<execution_path>/routines/leases/<routine-id>/<scheduled run>.json`. It is not a target of `register branch-merge` or `branch-refresh`.
- Competition: Only the clone that fetches the markers, commits a running marker, and succeeds in pushing it without force executes. A clone that conflicted reads again, and skips if the lease has already been obtained. A scheduled run is the scheduled time for cron, and the start of the interval slot (counted from Unix time 0) for interval. A manual `--id` also takes the most recent scheduled run.
- Expiration: A running marker can be taken again after `policy.lease_ttl` (`6h` by default) has passed. A completion marker is not deleted by expiration, which prevents double execution of old scheduled runs too. A clone that lost its lease cannot overwrite the completion of another clone. A scheduled run that was skipped as busy and waits for re-execution gets no completion marker; its running marker is removed, and the next `routine run --due` or another clone can take it again.
- Communication failure: A scheduled run whose lease cannot be obtained leaves a `warning:` and, in the history on the local machine, `skip_reason: lease` and `retry_pending: true`, and is carried over to the next check with exit code 0. When the push of the completion, or the push that removes the marker of a busy skip, fails, a warning is left, and the lease can be taken again after it expires. `--force` skips obtaining the lease, and leaves `forced: true` in the completion marker and the history (with `policy.lease: false`, no marker is created).

The execution and review records of Jobs (`runs/job/`), the events, diagnoses, and control records of the watch (`watch/`), and the failure records of routines are saved in the working tree and are not put in Git. Reading them back, `exec watch`, and the idempotency and checkpoint of Jobs read these local records. A Job with a review commits and reviews only the deliverables, and removes the worktree after copying the records of the accepted execution to the caller. The records are not shared with a new clone, so use the lease of the routine to prevent double execution between clones.

### 1.9. routine publish

#### 1.9.1. What it does

Publishes the local unpublished reports on shared state, grouped by UTC date.

#### 1.9.2. Syntax and main options

`Usage: specdojo routine publish [options]`

#### 1.9.3. Detailed behavior

`routine publish --project <id> [--date YYYY-MM-DD]` commits and pushes together, from the unpublished files in the local `reports/`, only the reports on shared state. The reports of the watch, `night-orchestrator`, and `trace stale --report` are reports on local state and are excluded with `.gitignore` (the default exclusions of `config init`), so they do not appear in git status and are not published. Reports that are already tracked are within the range of `register branch-guard`, so they are not removed from the index and continue to be tracked. The date is the current day in UTC by default, and is a publication slot separate from the date that the body of the report covers. Call it once a day from an external scheduler, for example at the end of the night processing.

- The destination is a separate branch whose name is the lease branch name with `-reports` added (`project/<project-id>/sync/routine-reports` by default). It is newly created from the integration branch, so it does not bring in the unintegrated lease commits of the old routine branch either.
- The reports and `reports/.published/<UTC date>.json` are put in the same commit, and re-execution within the same day or execution from another clone does not create an additional commit. Reports added after the publication are carried over to the publication of the next day. If there are no changes, nothing is committed. When multiple clones conflict, the snapshot published first is adopted. Gather the necessary reports in the clone in charge of publishing before running it.
- `register branch-merge` merges the reports branch. When it collides with an unpublished copy, it becomes `deferred`; run it again after the publication of the next day. The routine range of `register branch-push|branch-refresh --sync routine` and of the guard is also this reports branch.
- When introducing it, follow the `.gitignore` that `config init` shows, and remove the tracked `watch/`, `runs/job/`, and `routines/failures/` from the index without rewriting the history. For unintegrated reports that remain only in the old routine branch, copy only the report files to the local side and publish them in the daily publication. Do not merge the whole old branch. Old lease, watch, and Job records that have already been integrated do not obstruct the merge or the range guard.

## 2. Stop, watch, and resume

### 2.1. exec stop

#### 2.1.1. What it does

`exec stop` instructs a running `exec run --auto` (including `--loop`) or `exec cycle` not to claim new tasks, and to exit after finishing the running tasks through integration (including the reporter and recording). Use it to change settings, integrate a feature branch, or rebuild dist at a break, without cutting off tasks midway. Unlike stopping with SIGTERM, no remedy with `exec resume` is needed.

#### 2.1.2. Syntax and main options

`Usage: specdojo exec stop [options]`

| Command                                                                          | Content                                                                                                                                                                                                           |
| -------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `exec stop --msg <text>`                                                         | Gives the instruction to stop to all auto runs of the project                                                                                                                                                     |
| `exec stop --track <track> --msg <text>`                                         | Gives the instruction only to auto runs started with `--track <track>`                                                                                                                                            |
| `exec stop --queue <queue-id> --msg <text>`                                      | Gives the instruction to the exec queue and to the auto run or `grade run` running as a stage of that queue                                                                                                       |
| `exec stop --grade <run-id> --msg <text>`                                        | Gives the instruction to the `grade run` running with `--run-id <run-id>` (see the description of interrupting `grade run` in “grade” in the [[specdojo:command-reference-grade\|CLI Command Reference (grade)]]) |
| `exec stop --cancel [--track <track> \| --queue <queue-id> \| --grade <run-id>]` | Cancels the instruction. A run that has not exited yet resumes claiming from the break when the next task ends                                                                                                    |

#### 2.1.3. Examples

```bash
specdojo exec stop --project prj-0001 --msg "Change providers in exec-defaults"
specdojo exec status --project prj-0001
# Can be canceled before the run exits
specdojo exec stop --project prj-0001 --cancel
# Stop an exec queue at a break, and continue the same queue after the work
specdojo exec stop --project prj-0001 --queue nightly --msg "Integrate the feature"
specdojo exec queue run nightly --project prj-0001
```

#### 2.1.4. Detailed behavior

- The instruction is placed in `exec/.locks/stop-requests/`, and a run reads it each time a task ends (and before preparing a task). A run that has seen the instruction outputs `[run] stop requested ...` and waits for the running tasks to end.
- A stopped run leaves a record of the stop in `<execution_path>/exec/stops/<target>/<UTC>-<random number>.json` (the target, the reason, and the times of the instruction and the stop), outputs `[run] stopped by exec stop ...`, and ends with exit code 76. Even if a task failed earlier, the exit code is 76, and the failure record of the task remains. `exec cycle` outputs `auto=stopped` in its summary and also ends with 76. The record is included in the recording commit at the end of the run.
- An instruction to an exec queue sets the queue to `stopped` at the break when the running stage ends (`reason` is `stopped by exec stop: <text>`). A stage that exited with exit code 76 is not treated as a failure and is returned to `pending`, so even a `--step-continue` stage is not skipped. The same `exec queue run <queue-id>` resumes from the stage that was stopped. When an instruction to a project or track stops the auto run of a stage, the queue also stops at that stage in the same way.
- Open instructions are shown in `stop requests:` at the end of `exec status` and in `stop=requested (<text>)` of `exec queue status`. After a run has seen the instruction, the tasks being waited for are shown as `draining: no new tasks; waiting for <n> running task(s) (<task-id>...)`.
- An instruction to a target that has no running auto run (for an exec queue, no runner of the queue) is refused with `Nothing to stop: ...`, and a second instruction to the same target with `A stop request ... already exists`; both end with exit code 1. `--cancel` for a target without an instruction also ends with exit code 1, with `No stop request for ...`.
- `exec-defaults` is read only once, when the run starts. After changing the settings, start a new run once the stopped run has ended.

### 2.2. exec watch

#### 2.2.1. What it does

`exec watch` reads the records of the watch (`orchestrator watch-scan`) in `execution/watch/events/` (and also the old `execution/watch/watch-events.jsonl`), and waits until an event of a specified kind is newly added. It outputs the matching lines and ends with exit code 0. It only reads the records, and does not change the records, states, or worktrees. It looks only at lines added after it started waiting, so add `--since` to pick up events that occurred earlier as well. Events are added in the rounds when the watch runs, so the granularity of the waiting time is determined by the interval of the watch. Follow “Watching for stopped runs” in the [[specdojo:exec-watch-guide|Execution Watch Guide]] for the records of the watch, and “Coexisting with an orchestrator that stays running” in the same guide for how the orchestrator uses it.

#### 2.2.2. Syntax and main options

`Usage: specdojo exec watch [options]`

| Option                    | Content                                                                                                                                                                                                                                                                                                             |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `--event <kinds>`         | Kinds of events to wait for (separated by `,`). `stalled` (stopped), `cleared` (the stop was resolved), `remedy` and `remedy_stopped` (a remedy was applied; remedies were stopped at the limit on the number of attempts), and `paused` and `resumed` (the watch was paused and resumed). The default is `stalled` |
| `--state <states>`        | Narrows by state. For `stalled`, the stopped state (such as `blocked`, `deferred`, `waiting`, `review`, and `stopped`); for `cleared`, the state after it was resolved (such as `done`)                                                                                                                             |
| `--category <categories>` | Narrows by the kind of reason of `stalled`, `remedy`, and `remedy_stopped` (e.g. `needs_decision`)                                                                                                                                                                                                                  |
| `--target <ids>`          | Narrows by the IDs of tasks, register items, and exec queues                                                                                                                                                                                                                                                        |
| `--since <time>`          | Also targets lines added at or after this time (ISO 8601)                                                                                                                                                                                                                                                           |
| `--timeout <duration>`    | Maximum time to wait. `<positive integer><s\|m\|h\|d>`. If nothing matches by the limit, it ends with exit code 124                                                                                                                                                                                                 |
| `--interval <duration>`   | Interval for reading the records. The default is `5s`                                                                                                                                                                                                                                                               |
| `--json`                  | Outputs the matching lines as the JSON of the records                                                                                                                                                                                                                                                               |

#### 2.2.3. Examples

```bash
# Wait until something stops or finishes (run it in the background, and wake on the completion notification)
specdojo exec watch --project prj-0001 --event stalled,cleared --timeout 8h
# Wait in the foreground until a register item run by hand becomes waiting or is cleared by done
specdojo exec watch --project prj-0001 --event stalled,cleared --state waiting,done --target PJR-XXXX --timeout 2h
```

#### 2.2.4. Exit codes

Matching lines are output to standard output, and the notices of starting to wait and reaching the limit are output to standard error. An abnormal condition such as an error in the arguments is exit code 1.

### 2.3. exec resume

#### 2.3.1. What it does

Resumes an interrupted Schedule task, continuing with the existing run and worktree.

#### 2.3.2. Syntax and main options

`Usage: specdojo exec resume [options]`

| Option  | Use                                                                |
| ------- | ------------------------------------------------------------------ |
| `--due` | Targets tasks deferred by a usage limit whose resume time has come |

For the options shared with `exec run`, see the rows whose target includes `resume` in the main options table of “exec run”.

#### 2.3.3. Detailed behavior

When `--task` is omitted, `exec resume` of schedule selects tasks that are `doing` and `blocked` tasks at the reporter or integration stage that have a reference to the pipeline state, and resumes them up to the limit of `--parallel`. `blocked` tasks at the executor stage are not selected automatically; specify them individually. `--due` selects only tasks deferred by a usage limit whose resume time has come.

`exec resume --task <task-id> --resume-from executor` of schedule re-executes, for example, a pipeline that stopped at a stage after the executor succeeded, in the order executor → reporter → integration, continuing with the existing worktree, the changes, and the same run. `--task` is required, it cannot be used together with `--due`, and a value other than `executor` is refused. See “Returning a blocked task” in the [[specdojo:exec-operation-guide|exec Operation Guide]] for the target states, the conditions for refusal, and the steps for editing the plan before resuming.

### 2.4. exec release

#### 2.4.1. What it does

Returns a claimed task to `todo`.

#### 2.4.2. Syntax and main options

`Usage: specdojo exec release [options]`

| Option             | Use                                                                                                           |
| ------------------ | ------------------------------------------------------------------------------------------------------------- |
| `--reset-worktree` | Discards the exec worktree and branch of the released task, after saving uncommitted and unintegrated changes |
| `--all-blocked`    | Returns all `blocked` tasks of the project to `todo` (`--task` is ignored)                                    |

#### 2.4.3. Detailed behavior

`--force` on the claim of another actor is limited to humans. However, `exec release --by specdojo-orchestrator --force` may also be used when the CLI can confirm that the process of the runner PID recorded in the claim has ended. When the run lock of the current project has a live PID, it is refused with the task and PID shown; when it cannot be judged, such as because the records of the PID or lock are insufficient or cannot be read, it is also refused with the reason shown. In that case, a human can release it with `--force`. An old claim and a manual claim without a runner have no information for the judgment, so this exception cannot be used for them.

When releasing, it obtains the run lock to prevent a race with a new execution or a resumption. When the lock of an ended run is still new, it is refused until the existing stale judgment is satisfied. `meta.release_stopped_claim_run` of a successful release event records the confirmed PID and lock token, and `meta.release_claim_owner` records the original owner. With `--all-blocked` too, the same conditions are checked for each task. When the orchestrator uses `--reset-worktree` or `--all-blocked`, continue the practice of obtaining the approval of the user.

### 2.5. exec handoff

#### 2.5.1. What it does

Checks the proposed diff of a worktree execution that stopped because of protected settings, and applies it to the integration destination.

#### 2.5.2. Syntax and main options

`Usage: specdojo exec handoff [options] [command]`

#### 2.5.3. Detailed behavior

`exec handoff apply --register <PJR-ID>` reads the proposed diff from the latest result of an item whose worktree execution became waiting because of `agent-config-write`, applies it to the integration destination, and commits it. The command always shows the diff, and changes nothing without explicit confirmation: `y` / `yes` in interactive use, or `--yes` in non-interactive execution. It stops before the commit when there is no proposed diff, when the diff is truncated, when its values are redacted with `[REDACTED]`, when it does not match the target paths in the handoff, when it contains a path that is not protected, when it cannot be applied to the integration destination, or when a target path already has changes. With multiple repositories, it commits the diffs separated by `# repo: <name>` to each declared integration destination, limited to those changes. When `package.json` was applied, check whether the dependency definitions were changed, regenerate and commit the corresponding lock file, and then run the `exec run --register ... --worktree --resume` that is shown.

### 2.6. exec unblock

#### 2.6.1. What it does

Returns a `blocked` task to `doing`.

#### 2.6.2. Syntax and main options

`Usage: specdojo exec unblock [options]`

| Option        | Use                                                                                |
| ------------- | ---------------------------------------------------------------------------------- |
| `--take-over` | Becomes the holder of the claim at the same time as unblocking (human actors only) |

## 3. Check

### 3.1. exec validate

#### 3.1.1. What it does

Validates the Schedule, events, the location of execution records, and the Git exclusion of locks.

#### 3.1.2. Syntax and main options

`Usage: specdojo exec validate [options]`

#### 3.1.3. Detailed behavior

`exec validate --all-projects --records-only` checks the `projects` in the settings in order, and returns exit code 1 if any of them has a violation. `--commit <rev>` can also be specified. `external_projects` are not targets, and it cannot be used together with `--project`.

What is checked and how the results are handled differ by mode.

| Mode              | What is checked                                                                                             | A run with only part of its records (missing records)                   | Any other location violation, a lock that Git does not ignore, and a failure of the Git check |
| ----------------- | ----------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| Normal            | The schedule and events, the location of execution records, and the Git exclusion of locks                  | Reported as `WARN:`. Exit code 0 if the only problem is missing records | Error (exit code 1)                                                                           |
| `--records-only`  | The location of execution records, the schema and file names of exec events, and the Git exclusion of locks | Reported as `ERROR:`. Exit code 1                                       | Error (exit code 1)                                                                           |
| `--schedule-only` | Only the schedule and events                                                                                | Not checked                                                             | Not checked                                                                                   |

The following are neither errors nor warnings, both in normal use and with `--records-only`.

- A run from before the introduction of evidence: it has both plan and result, and no state or evidence
- An earlier attempt after migration: it has only state and evidence, and another run of the same origin and item has the pair of plan and result
- A stopped run: it has plan, result, and state but no evidence, some stage in state is `blocked` or `failed`, and no stage is `running` (not excluded when state cannot be read or has a different form)
- An old Job run that kept its attempts in separate runs: it has no plan, result, state, or evidence, and its `job-run.json` points to a plan or result in another run of the same Job
- A run of work done by a human (the result has `execution: human`): it has only the result
- A run that has not started: it has only a plan created by `exec plan` with `run_state: not_started`
- Records in the old `exec/plans/`, `results/`, and `evidence/`
- `execution/grade/generated/` and empty lock directories

`--records-only --commit <rev>` checks the records in the tree of `<rev>` instead of the working tree. It does not target uncommitted runs or empty directories (it is used in the pre-push check).

In normal use and with `--records-only`, the path length of execution records and exec events is also checked, and a path that exceeds 160 characters from the repository root is reported as `[path-too-long]` with exit code 1. See the [[specdojo:plan-result-lifecycle-guide|plan/result Life Cycle Guide]] for the conditions for excluding past records and the calculation for locations on Windows.

`--records-only` checks each `*.json` in `<execution_path>/exec/events/` against `docs/specdojo/schemas/v1/exec-event.schema.yaml`, and reports a violation as `[invalid-event]`, and a location or file name that does not match the `task_id` directory and `ts` as `[event-filename]`, with exit code 1. Old names directly under `exec/events/` (names that contain `ts`, `by`, `task_id`, and `type`) also pass. With `--commit <rev>`, the content of the events in the tree of `<rev>` is checked. See the [[specdojo:record-event-versioning-guide|Record Event Versioning and Migration Guide]] for the format, the rules for file names, and how old formats are read.

Old events of tasks that are not in the current `sch-*.yaml` are skipped when the state is built, and are combined into a one-line warning that shows the number of events, the number of tasks, and only a few example tasks. Output the list of individual events with `specdojo exec validate --list-historical-events`.

### 3.2. exec trial

#### 3.2.1. What it does

`exec trial` passes the existing plan of the same task to multiple agents with the same content, and tries it in independent worktrees and branches whose names include the agent name. It does not change Schedule events or the status of register.

#### 3.2.2. Syntax and main options

`Usage: specdojo exec trial [options] [command]`

| Subcommand | Use                                                                                                  |
| ---------- | ---------------------------------------------------------------------------------------------------- |
| `run`      | Tries with two or more agents, and gathers the objective indicators in the central comparison record |
| `status`   | Shows the plan/prompt hashes and the indicators for each agent                                       |
| `rate`     | Records the human evaluation (1 to 5) of judgment, writing, and adherence to the scope, and notes    |
| `adopt`    | Merges a successful trial into the current branch, and discards the remaining worktrees/branches     |
| `discard`  | Discards all worktrees/branches without adopting any work, and leaves only the comparison record     |

#### 3.2.3. Examples

```bash
specdojo exec trial run \
  --project prj-0001 \
  --plan docs/ja/projects/prj-0001/execution/runs/schedule/<task-id>/<run-id>/plan.md \
  --base <commit-before-completed-work> \
  --agent agent-a agent-b \
  --reporter-by reporter-a \
  --parallel 2

# To compare pairs of executor and reporter
specdojo exec trial run \
  --project prj-0001 \
  --plan docs/ja/projects/prj-0001/execution/runs/schedule/<task-id>/<run-id>/plan.md \
  --base <commit-before-completed-work> \
  --pair executor-a=reporter-a executor-b=reporter-b

specdojo exec trial status --project prj-0001 --comparison <comparison-id>
specdojo exec trial rate --project prj-0001 --comparison <comparison-id> --trial agent-a --judgment-quality 4 --writing-quality 4 --scope-adherence 5
specdojo exec trial adopt --project prj-0001 --comparison <comparison-id> --trial agent-a
```

#### 3.2.4. Detailed behavior

`run` requires `task_id` / `mode` / `project_id` in the plan frontmatter. `--base` is the commit-ish that the worktrees start from, and is HEAD when omitted. Even if the plan itself does not exist at the starting point, the content of the specified current plan is passed to all trials in common.

`--agent` and the optional `--reporter-by` compare without a reporter or with one reporter common to all trials. `--pair <executor>=<reporter>...` specifies two or more pairs, and compares each executor and reporter as one pair. `--pair` cannot be used together with `--agent` / `--reporter-by`. Of the failure classifications of the reporter, `evidence_blocked` represents blocked as judged mechanically by the runner from the executor evidence, not as declared by the reporter.

See “Comparing agents with the same plan” in the [[specdojo:exec-operation-guide|exec Operation Guide]] for the compatibility check of `--base`, the items of the comparison record, the handling of parent validation, and the checks before adoption. The IDs that can be specified in `pipeline.parent_validations` and what they check are in “exec-defaults” in the [[specdojo:exec-config-guide|exec Configuration Guide]].

The records are stored in `<execution_path>/exec/trials/<item ID>/<comparison-id>/`, and `<comparison-id>` has the form `<UTC>-<random number>`. Pass one of `<comparison-id>`, `<item ID>/<comparison-id>`, and an ID in the old format to `--comparison` of `status`, `rate`, `adopt`, and `discard`. Applying the comparisons to agent selection is not automated; a human checks multiple comparisons and updates `.specdojo/agent-members.yaml`.

### 3.3. exec smoke

#### 3.3.1. What it does

`exec smoke` checks integrated items all at once, using a ticket for smoke tests that is specific to the project.

#### 3.3.2. Syntax and main options

`Usage: specdojo exec smoke [options]`

| Option                     | Content                                                                                          |
| -------------------------- | ------------------------------------------------------------------------------------------------ |
| `--project <id>`           | Target project. When omitted, it is resolved by the same rules as register                       |
| `--register <id>`          | ID of the ticket for checking (required; specified per project)                                  |
| `--targets <ids>`          | IDs of the items to check (required; separated by commas; tickets in review / done are required) |
| `--executor-by <nickname>` | executor (required; an alias can be specified)                                                   |
| `--reporter-by <nickname>` | reporter (required; an alias can be specified)                                                   |
| `--by <actor>`             | Actor for adding the targets and for reopen. The default is `specdojo-orchestrator`              |
| `--worktree-base <path>`   | Base directory of worktrees passed to exec run                                                   |
| `--dry-run`                | Validates the inputs and shows the steps. Does not write, commit, or start agents                |

#### 3.3.3. Examples

```bash
specdojo exec smoke --project prj-0001 --register PJR-AB12 \
  --targets PJR-CD34 --executor-by claude-executor --reporter-by gemma26-reporter
```

#### 3.3.4. Detailed behavior

Prepare a target list such as the following in one place in the body of the ticket for checking. An empty list can also be used. The Japanese format `（PJR-XXXX・PJR-YYYY）のうち` (“of PJR-XXXX and PJR-YYYY”) is also read.

```markdown
<!-- specdojo:smoke-targets -->

PJR-XXXX, PJR-YYYY
<!-- /specdojo:smoke-targets -->
```

The execution order is: adding the target IDs and committing; reopening the ticket for checking and committing; merging the dedicated branch for recording; `exec run --register --worktree`; and checking the start / review events added this time and the final status. The targets are added and committed within the existing register lifecycle lock, and smoke runs of the same project are serialized. Existing IDs are not added again. The ticket for checking must be an edit task in one of done / open / review; for open / review, reopen is omitted. When the ticket or events have existing uncommitted changes, it stops without overwriting them.

The merge stage (`[smoke:merge]`) runs only in a project where `sync` is enabled. reopen is committed to the dedicated branch, while `exec run` reads the ticket on the current branch, so the dedicated branch is merged into the current branch by the same processing as `register branch-merge` before `exec run` starts. In a project where it is not enabled, this stage is skipped and is not shown in `--dry-run` either. When the merge cannot be done, it stops without starting `exec run`.

#### 3.3.5. Exit codes

On success, it shows exit code 0 and the target IDs, the actual actor, and the start / review event IDs. The actor must match, in both events, the executor nickname that the alias resolves to. For the rate limit, it executes with `stop` specified. On failure, it outputs exit code 1, `[smoke:preflight|targets|reopen|merge|run|verify]`, and the reason, and does not execute the stages after that. Recording commits made up to that point remain. For a ticket for checking that became waiting / in-progress, examine the records of the run, resolve it with a normal `exec run --resume` or the like, and then run it again.

A human checks the done criteria of each item and closes it with `register close --commit`. When the runner itself was changed, rebuild it after the integration, and run smoke in a new process.

## 4. Maintenance of records and workspaces

### 4.1. exec worktree

#### 4.1.1. What it does

`exec worktree` is a set of split commands for executing a claimed task in isolation while checking each stage.

#### 4.1.2. Syntax and main options

`Usage: specdojo exec worktree [options] [command]`

| Subcommand | Use                                                                                              |
| ---------- | ------------------------------------------------------------------------------------------------ |
| `prepare`  | Makes a checkpoint commit of the plan, result, and claim event, and creates the task worktree    |
| `status`   | Shows the task state, actor, worktree, diff, and integration state                               |
| `agent`    | Executes the agent command once in the task worktree                                             |
| `commit`   | Commits the target result and the changes to deliverables to the exec branch                     |
| `merge`    | Merges the exec branch into the current branch                                                   |
| `remove`   | Removes an integrated task worktree                                                              |
| `prune`    | Audits exec branches without a worktree, and deletes only those integrated into the current HEAD |

#### 4.1.3. Examples

```bash
specdojo exec worktree prepare --project prj-0001 --task <task-id>
cd <worktree-path>
specdojo exec worktree agent --project prj-0001 --task <task-id>
specdojo exec worktree commit --project prj-0001 --task <task-id>
cd <merge-target-worktree>
specdojo exec worktree merge --project prj-0001 --task <task-id>
specdojo exec worktree remove --project prj-0001 --task <task-id> --delete-branch

# Check the orphaned branches, and then delete them safely
specdojo exec worktree prune --project prj-0001 --dry-run
specdojo exec worktree prune --project prj-0001
```

#### 4.1.4. Detailed behavior

See the [exec worktree Operation Guide](../guides/exec-worktree-guide.md) for the detailed safety conditions.

### 4.2. exec worktree prepare

#### 4.2.1. What it does

Prepares the checkpoint and the isolated worktree of a claimed task.

#### 4.2.2. Syntax and main options

`Usage: specdojo exec worktree prepare [options]`

#### 4.2.3. Detailed behavior

`prepare` runs `npm ci` in the root and in independent packages that have a tracked `package-lock.json`, and prepares a writable `node_modules` in the task worktree. If there is a shared symbolic link from the past, it is replaced with an actual directory without changing the link target. If the install fails, the agent is not started and the task worktree is kept.

### 4.3. exec worktree prune

#### 4.3.1. What it does

Audits orphaned exec branches without a worktree, and deletes those that have been integrated.

#### 4.3.2. Syntax and main options

`Usage: specdojo exec worktree prune [options]`

#### 4.3.3. Detailed behavior

`prune` excludes branches used by registered worktrees, and keeps an unintegrated branch as `kept (not merged)` even if it is orphaned. For deletion, it uses only the equivalent of `git branch -d`.

### 4.4. exec archive

#### 4.4.1. What it does

Deletes the plan of an execution record. Calling it without `--delete` has no effect.

#### 4.4.2. Syntax and main options

`Usage: specdojo exec archive [options]`

#### 4.4.3. Detailed behavior

`exec archive` (without `--delete`) and `exec run --archive-on-success` warn on standard error that they have no effect, and that execution records remain in the normal run directory even without them. The acceptance of the arguments and the existing processing results are kept. `exec archive --delete` deletes only the plan without a warning, and the result remains. The retention period of the records does not change.

### 4.5. exec shorten-run-dirs

#### 4.5.1. What it does

Moves old run directory names that repeat the item ID to the short form.

#### 4.5.2. Syntax and main options

`Usage: specdojo exec shorten-run-dirs [options]`

#### 4.5.3. Detailed behavior

Run `exec shorten-run-dirs` and `exec move-events` as stages of `migrate-records.js`, the entry point for migrating records, when you upgrade the version. See “Migrating existing records” in the [[specdojo:plan-result-lifecycle-guide|plan/result Life Cycle Guide]] for the steps in a project with dedicated branches enabled, and the [[specdojo:record-event-versioning-guide|Record Event Versioning and Migration Guide]] for the rules on event names.

### 4.6. exec move-events

#### 4.6.1. What it does

Moves exec events with old names to a directory for each task, and stages them.

#### 4.6.2. Syntax and main options

`Usage: specdojo exec move-events [options]`

### 4.7. exec records prune

#### 4.7.1. What it does

Removes the execution records of register items and schedule tasks closed a given number of days ago from the working tree and from Git tracking, and stages the removals. A person commits them.

#### 4.7.2. Syntax and main options

`Usage: specdojo exec records prune [options]`

| Option                | Description                                                                                                            |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `--older-than <days>` | Required. Targets items closed this many or more days ago (an integer of 0 or more)                                    |
| `--dry-run`           | Shows the items and number of files to remove, and the number of items kept for each reason, without changing anything |
| `--project <id>`      | The target project. The current project when omitted                                                                   |

#### 4.7.3. Examples

```sh
specdojo exec records prune --project prj-0001 --older-than 90 --dry-run
specdojo exec records prune --project prj-0001 --older-than 90
```

#### 4.7.4. Detailed behavior

- Items that are not closed, and items that still have a resumable run, a worktree, or uncommitted changes, are not removed.
- Items that have the run that last wrote a document that exists now, and items that have the latest condense result of a document, are also kept, because grading and the improvement of kata use them.
- Items whose closing time or conditions for keeping cannot be confirmed are kept, with the reason shown.
- The records of jobs, trials, and CBT, `exec/events/`, `grade/`, and logs on this machine that Git does not track are not targets.
- While `exec run` is running, it stops with exit code 1 without changing anything, except with `--dry-run`.
- It does not take in the dedicated branches. As far as the local clone knows, it keeps items with newer bookkeeping that is not taken in yet.

The removed runs disappear from the list and counts of the dashboard. To read a removed record, find the commit that removed it with `git log --oneline -- <path of the record>`, and open it with `git show <removing commit>^:<path of the record>`. See “Removing the records of closed items from the tree” in the [[specdojo:plan-result-lifecycle-guide|plan/result Life Cycle Guide]] for the list of reasons for keeping, the steps, and what changes after the removal.

### 4.8. exec records audit

#### 4.8.1. What it does

Compares the current working tree with a base commit, such as the previous release, in Git, and shows what was rewritten or deleted without the CLI and the changes that have no event. It only reads, and does not fetch either. You can use it for the check before a release.

#### 4.8.2. Syntax and main options

`Usage: specdojo exec records audit [options]`

| Option           | Description                                                                                          |
| ---------------- | ---------------------------------------------------------------------------------------------------- |
| `--base <ref>`   | Required. The commit, tag, or branch to compare with. The records at this point are taken as correct |
| `--json`         | Outputs the result as JSON                                                                           |
| `--project <id>` | The target project. The current project when omitted                                                 |

#### 4.8.3. Examples

```sh
specdojo exec records audit --project prj-0001 --base v1.2.0
```

#### 4.8.4. Detailed behavior

It shows one violation per line, in the order of the kind, the target ID, the file, and the difference, and outputs the counts at the end. It returns exit code 1 when there is a violation, when the base commit does not exist, and when the history cannot be read.

| Kind                | Meaning                                                                                               |
| ------------------- | ----------------------------------------------------------------------------------------------------- |
| `event-rewritten`   | The content of a register or exec event differs from what was recorded                                |
| `event-deleted`     | A register or exec event is gone                                                                      |
| `event-invalid`     | A new event lacks a required field or cannot be read                                                  |
| `event-chain`       | The links between the register events of an item, or the sequence of its states, do not match         |
| `ticket-deleted`    | A ticket is gone                                                                                      |
| `ticket-unreadable` | The fields of a ticket cannot be read                                                                 |
| `change-unrecorded` | A field that register events record (such as the status or the owner) changed without an event        |
| `run-event-missing` | A task has the stage records and the result of a run, but no event for its start, stop, or completion |

- It also examines the content that was committed in between after the base. It finds a rewrite that was put back later, and an event that was recorded after the base and then deleted.
- The `Register` and `Tasks` lines show the number of changes after the base (the denominator) and how many of them have no complete event (the numerator).
- Filing, updating, closing, and reopening, the migration of records, changes of an ID or a topic, the reordering of events by the sync, and `register branch-merge` are not counted as violations.
- In texts such as the title, the overview, and the input, differences only in spaces, inline code, escapes, and angle brackets around a URL are not counted as changes. When you edit the overview or the input without `register update`, it is shown as a change of the text.
- It does not examine changes in the sections whose values events do not record, such as the completion criteria, the work, and the response.
- It cannot find a missing record of a task change made without a run (such as a start, release, or reopening by hand), because there is nothing to compare with. It cannot find an event that was rewritten or deleted before it was committed either. The output states these two points every time in `Not covered`.
- Exec events that are recorded on the dedicated branch and not taken in yet are used for the comparison with runs, as far as the local clone knows.

## 5. Deprecated and internal

### 5.1. agent

#### 5.1.1. What it does

The `agent` commands are internal commands that `grade run`, the runner, and the command templates of exec-defaults call as components. They are not shown in the help list, but calling them works as before.

#### 5.1.2. Syntax and main options

`Usage: specdojo agent [options] [command]`

| Command        | Use                                                                              |
| -------------- | -------------------------------------------------------------------------------- |
| `agent run`    | Passes a plan to an agent on stdin, and saves the standard output to a file      |
| `agent launch` | Starts `agy` of Antigravity with permissions that match the role in the pipeline |

### 5.2. agent run

#### 5.2.1. What it does

`agent run` passes a saved plan to one specified agent and obtains its standard output. The agent is determined uniquely by the nickname in `.specdojo/agent-members.yaml`, so the assignee does not change from one execution to the next. It is a minimal component for keeping deterministic steps in a shell script or the CLI and leaving only the judgment to the agent.

#### 5.2.2. Syntax and main options

`Usage: specdojo agent run [options]`

#### 5.2.3. Examples

```bash
specdojo agent run --plan <plan.md> --by <nickname> --out <response.txt>
specdojo agent run --plan <plan.md> --by <nickname> --dry-run
```

#### 5.2.4. Detailed behavior

`--plan` is the file passed to the agent on standard input. When it does not exist or its content is empty, it is an error, and an empty prompt is not sent. `--by` is an agent nickname in `.specdojo/agent-members.yaml`; a duplicate, a member that is not `type: agent`, and a member with `disabled: true` are refused. It does not narrow candidates indirectly by `capabilities` or `proficiency`, so the assignee never varies because there are multiple candidates.

When `--out` is specified, the standard output is written to that file, and only the saved location is shown on the standard output of the parent process. When it is not specified, the output of the agent goes to the terminal as is. The parent directory of `--out` is created as needed. `--dry-run` only shows the resolved command and does not start the agent.

Unlike `exec run`, `agent run` does not record a claim or result. Use `exec run` for an execution that involves state transitions, and limit `agent run` to uses that handle only a plan and a response.

#### 5.2.5. Exit codes

The exit code is `0` for success, `1` for a failure of the agent, and `75` when a rate limit is detected. A rate limit must be distinguished from a normal failure. The caller can interrupt without recording the target as evaluated, and resume later. The detection conditions and cooldown are resolved for each provider from the same settings in `exec-defaults.yaml` as `exec run`.

### 5.3. agent launch

#### 5.3.1. What it does

Starts `agy` of Antigravity with permissions that match the role in the pipeline and the declared worktrees.

#### 5.3.2. Syntax and main options

`Usage: specdojo agent launch [options] [providerArgs...]`

#### 5.3.3. Detailed behavior

`agent launch --provider antigravity --role <edit|review|report> -- <agy arguments>` starts `agy` with per-session permissions created from the role and the declared worktrees. The only value that can be specified in `--provider` is `antigravity`, and it is required together with `--role`. See “Antigravity (agy) provider” in the [[specdojo:exec-config-guide|exec Configuration Guide]] for the content of the permissions and the handling in an environment where `--sandbox` does not work.

`--reference-dir <path>` passes to agy a repository that it is permitted only to read (repeatable). Writing to the location passed, and reading `.env`, `secrets/`, keys, and the like, are denied. The only location that can be specified is the root of a repository that is declared in `repos` of `--project <project-id>` (when omitted, `SPECDOJO_PROJECT`, the name of the current branch, `current_project`, and the first of `projects`, in this order) and that is outside the working tree. Any other location stops with an error (exit code 1) without starting `agy`. Write both options before `--`. `grade run` adds this argument automatically when the startup command of the evaluator goes through `agent launch`, so documents in the declared repositories can also be evaluated.

### 5.4. exec scaffold

#### 5.4.1. What it does

A deprecated compatibility entry point for migrating to `config scaffold`.

#### 5.4.2. Syntax and main options

`Usage: specdojo exec scaffold [options]`

#### 5.4.3. Detailed behavior

`config scaffold --viewpoints --project <project-id>` generates, at the `viewpoints_path` of the target project, an empty difference file that has `extends: specdojo:pm-review-viewpoints`. The common authoritative source is the [[specdojo:pm-review-viewpoints|Common Review Viewpoints]], and a full copy as of the scaffold is not created. Therefore, updates on the common side are reflected in the inheriting project the next time a review plan is generated. An existing file is kept by default, and is replaced with the difference template only when `--force` is specified. `--dry-run` does not write, and shows only the planned path. When `--project` is omitted, the project is selected in the order `SPECDOJO_PROJECT`, the name of the current branch, `current_project`, and the first project. In a project without `viewpoints_path`, nothing is generated, and it shows that the bundled common viewpoints are used.

See the [[specdojo:review-guide|Review Guide]] for the rules on upserting and disabling project differences and declaring custom roles. `exec scaffold` is a deprecated compatibility entry point. With `--provider <name>`, it generates the same files as `config scaffold --provider <name>`; when that is omitted, it generates the same file as `config scaffold --viewpoints`. It also outputs a warning on standard error that shows where to migrate. `exec scaffold` without a provider ignores `--dry-run` and writes, so use `config scaffold --viewpoints --dry-run` for checking.

## 6. Related guides

| Details                                  | See                                                                         |
| ---------------------------------------- | --------------------------------------------------------------------------- |
| Operation of exec (how to choose a path) | [exec Operation Guide](../guides/exec-operation-guide.md)                   |
| Operation of Schedule execution          | [Schedule Execution Operation Guide](../guides/schedule-operation-guide.md) |
| Operation of routines                    | [routine Operation Guide](../guides/routine-operation-guide.md)             |
| Isolated execution in worktrees          | [exec worktree Operation Guide](../guides/exec-worktree-guide.md)           |
| plan/result                              | [plan/result Life Cycle Guide](../guides/plan-result-lifecycle-guide.md)    |
| Agent settings                           | [exec Configuration Guide](../guides/exec-config-guide.md)                  |
