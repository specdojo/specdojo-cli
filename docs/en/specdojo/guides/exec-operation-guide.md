---
specdojo:
  id: specdojo:exec-operation-guide
  type: guide
  status: draft
  translated_from:
    locale: ja
    source_hash: 6a390a94fe452738e49d1cd0371b89aeffc7aee96442c2e6a9d622a8f047bbbf
    date: "2027-01-02"
---

# exec Operation Guide

This guide explains the concerns of the three execution paths that `specdojo exec` handles (schedule / register / routine) and how to choose among them, interruption, correction, and re-execution, and the handling of human tasks. See the [[specdojo:command-reference|CLI Command Reference]] for the list of commands.

**Audience**

- Developers and operators who have people or agents execute, and who monitor, the tasks of schedules and the register

**What you will learn from this document**

- How to choose an execution path, status transitions, returning from blocked, re-execution, and the handling of human tasks

**What to read next**

- See the [[specdojo:schedule-operation-guide|Schedule Execution Operation Guide]] for automatic and manual execution of schedule tasks.
- See the [[specdojo:register-operation-guide|Register Operation Guide]] for operating the register and register execution.
- See the [[specdojo:routine-operation-guide|routine Operation Guide]] for regular execution by a routine.

## 1. Basics of exec

This section shows the concerns that exec handles, how to choose an execution path by where the task comes from, and representative use cases.

### 1.1. Concerns of exec

`exec` handles the following concerns separately.

| Concern         | Content                                                                          | Representative commands                        |
| --------------- | -------------------------------------------------------------------------------- | ---------------------------------------------- |
| plan generation | Creates work instructions from the schedule, catalog, register tickets, and Jobs | `exec plan` / `exec run`                       |
| State tracking  | Records events such as claim / complete / reopen / block                         | `exec claim` / `exec complete` / `exec reopen` |
| Isolation       | Isolates changes to deliverables in the task worktree                            | `exec run --worktree` / `exec worktree`        |
| Scheduling      | Chooses the next task from Ready and CPM and claims it                           | `exec scheduler` / `exec run --auto`           |

The default `exec run --task` executes once in the current repository, and creates neither state events nor a worktree.

Execution records remain as they are in the normal run directory. `exec run --archive-on-success` and `exec archive` (without `--delete`) for saving are deprecated; they are accepted, but warn that they have no effect. `exec archive --delete` deletes only the plan as before and does not give this warning. See the [[specdojo:plan-result-lifecycle-guide|plan/result Life Cycle Guide]] for where they are saved and how they are handled at re-execution.

### 1.2. Choosing an execution path

The paths for having an agent execute tasks are register, which handles the starting point of the business, the approval to start, and the decision on completion, and schedule, which handles the progress in between based on the deliverable catalog. They are not two paths of equal rank, but are in a hierarchy with register as the parent and schedule as the child. A routine is a trigger layer that fires them on time conditions, and has no execution mechanism itself. “What to execute” (an item of the register / a task of the schedule) and “when to execute” (started by a human / started regularly by a routine) can be chosen independently.

| Viewpoint               | register execution (parent: starting point, approval, completion)                                                     | schedule execution (child: progress in between, dependency execution)       | routine (trigger layer)                                                  |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| Role                    | Starting point of the business, approval to start, decision on completion, one-off investigation and response         | Progress management and execution based on the dependencies of deliverables | Regular start and scheduling                                             |
| Execution target        | Items of `generated/pjr-index.md` (such as todo / issue / change-request)                                             | Tasks of `sch-track-*.yaml` (dependency graph)                              | Definitions of `rtn-*.yaml` (the substance is the two paths on the left) |
| Representative commands | `exec run --register`                                                                                                 | `exec run --task` / `exec run --auto`                                       | `routine run --due`                                                      |
| Start                   | A human, or a routine (`job-register-sweep`)                                                                          | A human, or a routine (`job-exec-auto`)                                     | An external scheduler (cron / CI)                                        |
| State tracking          | Transitions of register (in-progress / review / waiting)                                                              | exec events (claim / complete / block)                                      | Only the record of `last_run`                                            |
| Isolation               | Chosen with `run.register_execution` or the CLI                                                                       | worktree (`--worktree` / `--auto`)                                          | - (delegated to the execution path)                                      |
| Handling of the end     | A human checks and runs `register close` (a human also decides on an epic)                                            | `complete` event (finalized by human finalize)                              | - (only the record of firing)                                            |
| Typical use             | Issues and decisions, filing the epic of a track, catalog and strategy planning, unplanned response and investigation | Creation, review, and finalization of a planned set of deliverables         | Regular execution such as a daily sweep or a night batch                 |

When in doubt, decide by the following.

- Use register for the starting point of the business, the approval to start, the decision on completion, unorganized issues and decisions, one-off response and investigation, and the planning of catalogs and strategies (register with `register add`, and use `exec run --register` for types an agent can execute. File an `epic` for each track for a large piece of work. See the [[specdojo:register-operation-guide|Register Operation Guide]] for the steps).
- Use schedule execution for work that expands the deliverable catalog and dependencies under an `epic` and proceeds while managing the progress in between (`exec run --auto` / `--task`. See the [[specdojo:schedule-operation-guide|Schedule Execution Operation Guide]] for the steps).
- Use a routine when you want to repeat any of the above on a fixed time condition (define `rtn-*.yaml` and call `routine run --due` from an external scheduler. See the [[specdojo:routine-operation-guide|routine Operation Guide]] for the steps).

register execution does not record exec events, so it does not affect the Ready, CPM, or phase gate of the schedule. For a large piece of work, file an `epic` for each track, proceed with creating the catalog (`catalog-planning`) and strategy (`strategy-planning`) in its child todos, and expand it into the schedule. The schedule holds the progress in between, and when the track is completed, a human decides on the completion of the `epic` and closes it.

See the [[specdojo:register-operation-guide|Register Operation Guide]] for operating the register, such as deciding what to register, choosing a type, and creating tickets. See the [[specdojo:deliverable-authoring-guide|Deliverable and Kata Authoring Guide]] for the steps for creating and revising deliverables and kata by specifying `approach` in a `todo` of register.

#### 1.2.1. Repeatable Jobs

Creating a weekly report or translating updated documents needs a new execution unit for each period or range of revisions, rather than re-executing the same completed Schedule task. Also, continuing to file the execution history of routine work in the register blurs its responsibility as a ledger of issues and decisions.

For this reason, a Job is used as an origin of execution targets separate from Schedule/Register. A Job is a reusable work definition, and a job run is a one-time execution unit with its inputs determined; agent execution after plan generation shares the existing exec foundation. Use `exec run --job <job-id> --input key=value` for manual execution, and `action.kind: job` of a routine for scheduled starts. See the [[specdojo:job-definition-standard|Job Definition Standard]] for how to write a definition, and “exec run --job” in the [[specdojo:command-reference-exec|CLI Command Reference (exec)]] for the behavior of the command.

### 1.3. Choosing by use case

| What you want to do                                                     | Representative command               | State tracking          | worktree             |
| ----------------------------------------------------------------------- | ------------------------------------ | ----------------------- | -------------------- |
| Execute 1 task lightly in the current tree                              | `exec run --task`                    | None                    | None                 |
| Execute 1 task in the current tree and reflect it in the progress       | `exec run --task --track-state`      | Yes                     | None                 |
| Execute 1 task in isolation                                             | `exec run --task --worktree`         | Yes                     | Yes                  |
| Execute automatically in Ready order                                    | `exec run --auto`                    | Yes                     | Yes                  |
| Have an agent execute an item of the register                           | `exec run --register`                | Transitions of register | Depends on settings  |
| Execute a deliverable or kata with approach from a todo of the register | `exec run --register <PJR-ID>`       | Transitions of register | Depends on settings  |
| Execute multiple items of the register in the specified order           | `exec run --register PJR-A PJR-B`    | Transitions of register | Depends on settings  |
| Execute after checking the plan                                         | `exec plan` -> `exec run --plan`     | Optional                | Optional             |
| Have a human check each stage of the worktree                           | `exec worktree prepare` to `remove`  | Manual                  | Yes                  |
| Compare multiple agents with the same plan                              | `exec trial run`                     | None                    | Per agent            |
| Schedule and run an order that mixes grade, `exec run`, and build       | `exec queue add` -> `exec queue run` | Schedule file           | Depends on the stage |

The scheduled order remains in `<execution_path>/queues/<queue-id>.json`; check its content, progress, and the stage where it stopped with the reason in `exec queue status` and in `queues:` at the end of `exec status`. Resuming a task of the schedule (`exec resume --task <task-id>`) can also be placed in a stage. To stop a running queue at a break and continue it later, use `exec stop --queue <queue-id>` (see “Stopping a running automatic execution at a break”). Cutting the output of `exec queue status` with `head` does not make it fail with EPIPE. See “exec queue” in the [[specdojo:command-reference-exec|CLI Command Reference (exec)]] for the format of stages and the handling of failures.

#### 1.3.1. Handling of the working tree at commit and integration

`exec run --register ... --register-commit` makes the formatting diff by hooks after the commit of each ID converge into the same commit, and verifies that no target diff remains. The register, derived views, and the plan/result concerned are treated as paths managed by the runner, and other user changes that existed before the execution are not committed. When past uncommitted plans/results are detected, it warns without mixing them into the current ID.

When there are staged changes in the index of the root at the time of creating the checkpoint of the worktree, only paths that overlap the plan, result, events, and register records to be checkpointed are a reason to stop. For staged changes that do not overlap, it shows the paths in a warning and continues the execution while keeping them. Also when the checkpoint or the runner commit of register fails, only the paths that the runner targeted are unstaged, and unrelated staged changes are not changed.

Uncommitted changes to the sidecars of grade results, done criteria, and unfinished stages (`execution_path/grade/results/`, `criteria/`, `pipeline/`) are also included in the checkpoint. The worktree reads the evaluation results from before the branching and integrates the sidecars it updated. When the same sidecar is updated in the root after the branching, it stops the integration so as not to overwrite it with an old evaluation. Check the evaluation targets and contents of both sides, and then resume.

The worktree integration of register and schedule does not include in the commit changes of the root that do not overlap the merge targets, and keeps their staged and unstaged contents.

When running grade alongside a run, choose from the following according to the situation.

| Situation                                            | What to specify                                                                                                              |
| ---------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Also record the results and criteria                 | `grade run --commit`                                                                                                         |
| Do not want to write the results to the working tree | `grade run --worktree` (or `run.grade_execution: worktree`). It evaluates in a dedicated worktree and merges once at the end |
| Evaluate multiple documents in a night queue         | One `grade run --worktree` with repeated `--path`. Do not line up a stage per document                                       |

- It does not make integration wait while the evaluation is running, and takes the same lifecycle slot as recording in the register and integration only for the section of reflecting and committing.
- When updates to the same sidecar overlap, the check above is necessary.

See “grade” in the [[specdojo:command-reference-grade|CLI Command Reference (grade)]] for details.

The evaluation before the review of schedule starts `grade run` of the same package. It reuses the latest evaluation results, and for the evaluations needed, takes over the entity name and startup settings of the selected review agent. No development scripts need to be placed. On failure, it shows the target documents and reasons in the review plan, and the review decides on the freshness and usability of the evaluation results. In a project without `viewpoints_path`, it refers to the bundled `specdojo:pm-review-viewpoints`; if project-specific differences are needed, generate a template at the configured path with `config scaffold --viewpoints --project <id>`.

#### 1.3.2. Choosing the execution location and the target track

Choose the location of register execution with `run.register_execution` or `--worktree` / `--in-place` of the CLI. The explanation of `run.register_execution` in “Difficulty routing of register” in the [[specdojo:exec-config-guide|exec Configuration Guide]] is the authoritative source for the default of the setting and the order of priority.

Normally, choose worktree, which can isolate the changes at failure and use `--resume` / `--force-restart`. Use `--in-place` only when the time to prepare a worktree is not worthwhile for the work time, the target of the change is small, and the diff left in the working tree at failure can be cleaned up on the spot. In in-place, `--resume` / `--force-restart` / `--join` and `--parallel` cannot be used. `--register-commit` has meaning only in in-place, and worktree always creates a checkpoint and an integration commit. In in-place, `--register-commit` commits every change to files that had no changes before the start, without telling who changed them. Files that already had changes before the start are not committed, including what the agent changed in them. Do not touch files in the same working tree during the execution, and commit your own changes first.

See the [[specdojo:schedule-operation-guide|Schedule Execution Operation Guide]] for the concrete steps of automatic and manual execution of schedule tasks, and the [[specdojo:routine-operation-guide|routine Operation Guide]] for defining and executing routines.

To limit automatic execution to one track, use `exec run --auto --track <track>`. It can be used together with `--parallel`, `--loop`, and `--dry-run`, and does not choose tasks of other tracks even after a failure. For example, `specdojo exec run --project prj-0001 --auto --track data-flow-uc-rewrite --parallel 3` chooses up to 3 tasks from that track. `--track` takes a single value, and using it without `--auto` or specifying a track that does not exist is an error. When omitted, all tracks are targets.

### 1.4. Execution lock per project

`exec run` holds `execution_path/exec/.locks/exec-run.lock` of the target project throughout the run. Manual execution, routines, and `exec run` in CI for the same project do not proceed at the same time, and only the `--parallel` workers within one run work in parallel (except when joining a register worktree execution with `--join`; see “Joining a running register worktree execution later” below). `exec resume` also participates in the same lock, so resumption and new execution do not overlap either. `exec cycle` holds the series of steps of resumption, regeneration of old tracks, state recalculation, and the `--auto` loop within this single lock, and guarantees that no other execution interrupts between steps.

The lock is updated by the heartbeat of a separate process. It is released in `finally` at a normal end; when the process ends abnormally and the heartbeat becomes stale, a subsequent run safely takes over the lock.

Choose the behavior when busy with `--if-busy <skip|wait|fail>`. The default is `fail`.

```bash
# Default for manual execution: end with an error if busy
specdojo exec run --project <project-id> --auto

# If busy, end normally without executing
specdojo exec run --project <project-id> --auto --if-busy skip

# Wait until the lock is free, and then execute
specdojo exec run --project <project-id> --auto --if-busy wait
```

#### 1.4.1. Joining a running register worktree execution later

To run another item in parallel while a worktree execution of register is running, add `--join` to the run started later. A run with `--join` obtains a slot of `exec/.locks/exec-run-join/` instead of `exec-run.lock`, and starts without waiting for the running run to end. A run without `--join` behaves as before and follows `--if-busy` when busy.

```bash
# Join another item PJR-00QV to the running run (PJR-T3NN)
specdojo exec run --project <project-id> --register PJR-00QV --worktree --join
```

Only worktree executions of register can join each other. Worktree execution controls the resources shared across processes as follows, so running in parallel does not cause collisions.

| Resource                                                                                   | Method of control                                                                                                                                             | Location of the lock               |
| ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------- |
| Number of agents running at the same time                                                  | Counts `max_concurrency` of the provider across processes                                                                                                     | `exec/.locks/provider-<provider>/` |
| Status transitions, regeneration of generated files, and the integration stage in the root | Executes the start transition, checkpoint, merge into develop, wait commit, and regeneration of derived views one at a time                                   | `exec/.locks/exec-lifecycle/`      |
| Validation by the parent runner (`parent_validations`)                                     | Counts `pipeline.parent_validation_concurrency` across processes                                                                                              | `exec/.locks/parent-validation/`   |
| Items whose ranges of changes overlap                                                      | Reserves the range before creating the worktree, and prepares the next item after the preceding item is integrated                                            | `exec/.locks/change-scopes/`       |
| Double execution of the same item                                                          | Prevented by the start transition of register as before. The transition is performed within the serialization above, so two runs do not pass at the same time | -                                  |

- The number of runs that can run at the same time is determined by `run.max_concurrent_runs` in `exec-defaults.yaml` (4 by default, including the first run). Setting it to `1` disables `--join`.
- When the joining slots are full, it follows `--if-busy`. When started from a routine with `--if-busy skip`, it is recorded as skip as before.
- Runs other than worktree executions of register, such as `--auto`, `--task`, `exec cycle`, and `exec resume`, are treated as busy while a joined run remains.
- Each run holds the results of its own items. When a preceding item failed without being integrated, a subsequent item whose range of changes overlaps is not started, and it prompts you to resume the preceding item.
- Waiting for a slot is output to the log of the run as `Waiting for <provider> slot held by another exec run`, `Waiting for the register lifecycle lock held by another exec run`, or `Waiting for parent validation slot held by another exec run`.

You can read the time taken by each validation and the end of failed output in `evidence.json` (see “Reading times and causes of failure from the evidence” in the [[specdojo:exec-outcome-guide|exec Outcome Guide]]). To investigate a timeout of parent validation further, check `parent-validation-metrics.jsonl` in the same directory as `evidence.json` of the run. For a trial, it is saved in `exec/trials/<item ID>/<comparison-id>/<trial-id>/`. These metrics do not go into commits and exist only in the environment where the run was executed. The file is also appended to at resumption, so narrow it down by `batch_id` and the `id` and `repo` of the validation when reading.

| Record                                | How to read it                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| ------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `gate-queued` / `gate-acquired`       | Times of requesting and obtaining the slot. `local_wait_ms` is the time within the same process, and `shared_wait_ms` is the time taken to obtain the shared lock. `gate_wait_ms` of each validation is the waiting time of the whole batch, not the total of the waits per validation                                                                                                                                                               |
| `validation-start` / `validation-end` | `at` is the recorded time in UTC, `started_at` is the start time, and `duration_ms` is the execution time measured by a monotonic clock. Check the end state with `status`, `exit_code`, and `timed_out`                                                                                                                                                                                                                                             |
| `validation-timeout`                  | Saved when the limit is reached, before the request to end. `active_test_files` is the test files with a start notification but no end notification, `output_tail` is the most recent 16 Ki characters of standard output, `stage` is the npm script that started last, and `timer_lag_ms` is how late the timeout timer was (the time the event loop of the runner was stopped). Also refer to the conventional failure log for the detailed output |
| `validation-timeout-stop`             | Saved when the validation has been stopped after a timeout. `survivors_after_term` shows whether descendants remained after the grace period of SIGTERM (10 seconds), `kill_sent` shows whether SIGKILL was sent, and `pipes_closed: false` shows that the direct child did not close even after SIGKILL and it returned without waiting                                                                                                             |
| `load`                                | PSI of CPU, memory, and I/O in Linux (`pressure`), `loadavg`, and memory and swap usage from `/proc/meminfo` (bytes). `avg10` and so on of PSI are ratios of waiting, and `total` is the accumulated waiting time (microseconds). Check the differences between start, end, and timeout                                                                                                                                                              |
| `activity`                            | `scope: project-locks` is the number and PIDs of primary / join runs of the same project, and the child PIDs and worktree names of running executors. Reporters and finished executors are not counted. An execution without a shared lock counts only its own process as `scope: process`                                                                                                                                                           |

The standard output and standard error of parent validation are written to a temporary file instead of a pipe, and read after the end. This is because the event loop of a `--parallel` runner stops during the preparation and integration of other tasks (such as `npm ci` and `specdojo build`), and with a pipe a validation with a lot of output would stop on writing. The block reason of a timeout includes the elapsed time and stage, as in `validate-schema (timed out after 649s (stage: validate:schema:glossary))`, and `elapsed` and `stage` are also left in the failure log.

The Vitest configuration of this repository issues file start and end notifications only when `SPECDOJO_PARENT_VALIDATION_METRICS=1`, which parent validation passes. When validations in other repositories have no such notification, `active_test_files` is empty and the running files are not identified. Do not interpret the completed files shown in the recent output as running. There may also be no notification for a stop before the initialization of a test.

The load is the value that `/proc` of the host shows, and may not match the limit of the cgroup. The number of runs is a snapshot of the slots whose heartbeat is valid. The number of executors covers the processes started by the runner of this version, and does not include other projects, runners of old versions, or manually started tests. The records of executors are placed in `exec/.locks/metrics-executors/` and removed at the end; even if they remain after an abnormal end, they are not counted unless the PID is alive.

Load items that cannot be obtained are omitted, and a failure to write to the measurement destination does not affect whether the validation passes either. Measurement is performed only at the request and acquisition of waits and at the start, end, and timeout of validations; no continuous process scan or I/O benchmark is performed. Use the records for isolating the cause; the number at the same time and the time limit are not changed automatically.

You can check the limits, the slots currently in use, and the reserved ranges of changes with `exec slots`. It does not obtain a lock, so you can run it at any time during execution.

```bash
specdojo exec slots --project <project-id>
```

```text
max concurrent runs: 4
exec run (primary): 1/1
  exec-run (pid 1234, since 2026-09-28T10:00:00Z, joinable)
exec run (--join): 1/3
  slot-1: exec-run (pid 5678, since 2026-09-28T10:05:00Z)
register lifecycle: 0/1
provider opencode: 1/1
  slot-1: provider:opencode PJR-00QV executor (pid 5678, since 2026-09-28T10:05:10Z)
parent validations: 0/1
change scope reservations: 1
  PJR-00QV: running (pid 5678)
    reserved: project:docs/design.md
    waiting: PJR-00QW — project:docs/design.md <> project:docs/design.md (since 2026-09-28T10:06:00.000Z)
```

#### 1.4.2. Waiting in order for items whose ranges of changes overlap

Worktree execution of register (`--parallel` in the same run and `--join` in another run) and `--auto` of schedule reserve the target range before creating the worktree. An item that has the same file, or for which a directory of one contains a path of the other, is prepared from the HEAD after the preceding item is integrated. The reservation is not released only by the end of the agent or a commit. Items that do not overlap proceed in parallel.

The range is obtained as the union of the following.

| Input                                                                 | Estimated range                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `targets` of the ticket or existing plan, `target_path` of the ticket | Resolves the doc ID to a path with the document index, and a deliverable not yet created with the catalog. `target_path` is used even before creation                                                                                                                                                                                                                                                                                                                                                                                            |
| Body of the ticket or existing plan                                   | Files and directories in backticks (excluding ref names of Git and words of code), and relative paths written in the body such as `src/exec/run.ts`. For a ticket, the “Results” section, related documents, and later are excluded. For a plan, only the sections specific to the item, such as the targets, input, done criteria, and work content, and the findings are used; the common approach, completion steps, abnormal end conditions, and conventions are excluded. Paths of execution records specific to the item are also excluded |
| Deliverables of the schedule                                          | Target documents of the plan derived from `local_id` / `target_local_ids` and approach                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| Default of the approach                                               | Normally the target deliverable. bootstrap, bootstrap-finalize, and maintenance also include the individual kata files resolved from `targets`. For authoring, only the output at the beginning of `targets` is used, and the reference materials that follow are not included. The whole kata directory for permitting changes is not added automatically. catalog-planning is the catalog directory including the shared index, and strategy-planning is the strategy / track files of the target track                                        |

Write a directory as in `src/exec/`. `app:src/main.ts` represents a declared product repo, and an unqualified path is distinguished as the project repo. `./` and `..` are normalized, and line numbers and `#function name` are widened to the file. A glob reserves the whole directory before the first wildcard. Reference paths in the body are also included on the safe side, so items may wait because of a shared read-only material. It does not statically predict undeclared changes or alias paths.

When a word extracted from the body matches the name of a Git ref of the project repo or a declared product repo (a local branch, a remote tracking branch (with or without the remote name), or a tag), and no file or directory with that name exists in the project repo or in the matching product repo, it is excluded from the range with or without backticks. Product repos that are not available locally are skipped. When a same-named path exists or refs cannot be listed, the existing path rules apply. Explicit `targets` / `target_path` are not subject to this exclusion. A root `name.extension` that does not contain `/` is included only when the file exists or the extension is one often used for source, documents, settings, and so on (such as `md`, `ts`, `json`, `yaml`, and `sh`); words of code such as `it.fails` and `vi.mock` are not included.

Words in the body that are only a top-level directory such as `docs/` or `src/`, and the root `./` of a repo, are excluded from the range, and `[scope] warning: ignored broad prose path ...` is output before the reservation. The same rule is used for the judgment after repo qualification and normalization of `..`, and individual files and lower directories written together are kept. When changing a whole top-level directory, state it explicitly in `targets` / `target_path`, or write a glob such as `docs/**/*.md`. These broad ranges are kept, and `[scope] warning: broad change scope ... retained ...` tells you that other items may wait. When the range becomes empty by excluding only top-level directories, it follows the policy for an unknown range below.

Paths under `generated/` and paths that Git ignores in the project repo (such as derived lists) are excluded even when they are explicit targets. When the judgment by Git fails, the candidates other than `generated/` are kept. In addition to the common text of the generated plan, paths in a clause in the body specific to the item that states explicitly that they are not changed, as in “do not change protected settings” or “do not change `CHANGELOG.md`, and”, are also excluded. Targets of changes written in another clause of the same sentence or in another condition, and explicit `targets` / `target_path`, are kept.

For an item with `read_only: true` in its ticket (an item declared with `register add --read-only` that only investigates), the paths in the body are not included in the range. It neither waits for other items nor makes them wait, and is not serialized even with `--unknown-scope serialize`. When an item that only reads documents or code would wait because its ticket names the places to read, add this declaration instead of removing the path notation.

When the range is empty or some of the target doc IDs cannot be resolved, it is treated as unknown. `--unknown-scope parallel` (default) judges the overlap only by the range that could be estimated, and permits parallel execution of the unknown part as before. `--unknown-scope serialize` serializes an unknown item with other items. Specify it, for example, as `exec run --auto --parallel 2 --unknown-scope serialize`. `--if-busy` is the waiting policy for the project / join slots and is separate from this waiting for a range. dry-run does not reserve ranges.

When waiting, it outputs `[scope] waiting: <item> — <preceding item>: <overlapping range>`, and appends the date and time, both items, and the reason to `execution_path/exec/.locks/change-scopes/waits.jsonl`. For an item that could be started, it is also recorded in “Waiting for execution due to the range of changes” of the generated plan, which is integrated and kept. Non-loop execution of schedule executes at most `--parallel` tasks as before, and delays the preparation of an overlapping item until after the previous integration.

When it fails during preparation, such as plan generation, it releases the reservations and locks that the run obtained. In the automatic choice of schedule, it releases them when the run finishes processing the running tasks and ends, in order to make overlapping subsequent tasks in the same run wait. When the preparation of a re-execution fails, the unintegrated reservation of the previous run is kept. A reservation whose execution or integration failed after the preparation was completed, and a reservation whose heartbeat has stopped, make subsequent items an error as an unintegrated failure only when the range still overlaps after the handling of the reservation of a stopped run described next, and they do not keep waiting indefinitely. Resume or re-execute the preceding item shown, integrate it, and then run the subsequent items. Follow the existing resumption steps for resolving conflicts in a kept worktree. Failures of removal after integration and of post-review do not prevent the release of the reservation.

When the next run checks reservations, it handles the reservation of a stopped run (one whose heartbeat has stopped, or one left by a failure) according to what is left.

| What is left                                                                                                                                                                                                                                      | Handling of the reservation                                                                                                                                                           |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Nothing: the process of the owner has ended, there is neither a worktree nor a task branch (including those of product repos), and the state is not running or stopped (`doing` or `blocked` in schedule, `in-progress` or `waiting` in register) | Releases the reservation, shows `[scope] released: <item>`, and proceeds                                                                                                              |
| A reservation left by a failure, of an item that has ended in register (`done`, `decided`, `rejected`, or `deferred`)                                                                                                                             | `exec run --register` releases the reservation and proceeds                                                                                                                           |
| A worktree or a task branch                                                                                                                                                                                                                       | Narrows the reserved range to the files with changes that are not integrated (committed, uncommitted, and new). Files that the ticket only mentions do not make subsequent items wait |
| Only a stopped state, with neither a worktree nor a branch; or the state or the changes cannot be determined                                                                                                                                      | Keeps the whole reserved range                                                                                                                                                        |

A subsequent item that overlaps the narrowed range is not started, and the preceding item to resume and what is left of it are shown. When the stopped item is resumed, it reserves the whole estimated range again.

Check a remaining reservation as follows.

1. In `change scope reservations` of `specdojo exec slots --project <project-id>`, see what is left, the waiting items (`waiting:`), and the next operation (`next:`) for each reservation.
2. Resume or re-execute an item for which `next:` shows resumption, and integrate it.
3. A task that is no longer in the schedule cannot be resumed. Confirm that its worktree and branch have no changes you need, and release the reservation with the command shown.

```bash
specdojo exec slots --project <project-id> --release-scope <item>
```

This command releases only the reservation and does not delete the worktree or the branch. It does not release the reservation of a running item or of a stopped item that can be resumed. A reservation that is not released automatically because its process number has been reused by another process can also be released with this command when nothing is left. Do not delete the reservation files by hand.

#### 1.4.3. Specifying the executor for each item executed in parallel

When executing multiple register items in parallel in worktrees, you can fix the executor for each item by passing `PJR-ID=nickname` separated by commas to `--executor-by`. The conventional `--executor-by <nickname>` remains a common specification for all items. A specification per item must specify all of the items to start; when there is an ID that is not to be started or an item is missing, it is an error before the status transition and the creation of the worktree. With `--dry-run`, you can check the resolved executor and command for each item.

```bash
specdojo exec run \
  --project <project-id> \
  --register PJR-0001 PJR-0002 PJR-0003 \
  --executor-by PJR-0001=codex-expert-executor,PJR-0002=claude-expert-executor,PJR-0003=sonnet-executor \
  --reporter-by gemma-reporter \
  --worktree \
  --parallel 3 \
  --dry-run
```

The executor and reporter of a parallel pipeline use a slot of `max_concurrency` set for their respective providers only while the agent process is running. A stage whose provider's slots are full waits, and if another provider has room, that one proceeds in parallel. Therefore, for example, you can distribute executors to multiple cloud providers while keeping the reporter of a local provider at `max_concurrency: 1`.

### 1.5. Storage granularity of execution events

State events of a Schedule task are saved in `execution_path/exec/events/<task ID>/` as one JSON file per event. The file name is the UTC time and a random number to avoid collisions, and the actor and event type are held only in the content of the file. Reading processes such as `exec refresh` line up all events in chronological order and fold them to reconstruct the current state. See the [[specdojo:record-event-versioning-guide|Record Event Versioning and Migration Guide]] for the format of events (`docs/specdojo/schemas/v1/exec-event.schema.yaml`), the rules for file names, how old formats are read, and the migration when raising the version.

The purpose of this granularity is not to increase the parallelism. There are the execution lock per project and the claim of tasks, so exclusion could be designed even with one file per task. The reason for keeping one JSON per event is to express a state change as the addition of a new file rather than a read-modify-write of an existing file, and to preserve the following.

- One state transition can be confirmed as the addition of one file in Git, without changing existing events.
- A malformed event can be identified per file, and implicitly folding it into the whole history can be prevented.
- A correction by `reopen` or `release` can be left as a subsequent event rather than a rewrite of past events.

Aggregation per task is technically possible, but it is a change incompatible with the current format. It would need support for mixed formats on the reading side, a migration that preserves the chronological order of existing events, and verification that the fold results before and after the migration match. In the measurement at the time of this decision (2026-09-01, target project), there were 606 files, the total of the JSON bodies was 227,784 bytes, and JSON is out of the scan targets of the doc-index. No operational problem caused by the number of files, such as validation time, Git operations, or storage, has been confirmed, so they are not aggregated at present. If a measurable problem arises in the future, decide in a separate change, with the impact indicators and the match of the fold results at migration as the acceptance criteria, not the number of files.

### 1.6. Comparing agents with the same plan

`exec trial run` passes the same content of an existing plan to multiple agents, without regenerating it, and tries it in independent worktrees. A trial does not update Schedule events or status transitions of register, so it does not move the original task to completion, review, or waiting.

```bash
specdojo exec trial run \
  --project <project-id> \
  --plan <existing-plan-path> \
  --base <commit-before-completed-work> \
  --agent <agent-a> <agent-b> \
  --reporter-by <shared-reporter> \
  --parallel 2
```

You can specify a commit-ish in `--base`, and HEAD is used when it is omitted. If you specify the commit before the integration of a completed todo, you can retry the same plan from the state before the work. The specified value is resolved to a full commit, and the HEAD at the start of the execution is saved as the reference commit of the integrated work. It also checks in advance whether base is an ancestor of that HEAD, and whether the repository-relative paths in the plan exist in the starting tree. The results and warnings are recorded in `base` of `comparison.json` and can also be checked with `status`. Even if the plan file itself does not exist at the old starting point, the current plan content specified in the command is passed to all trials.

To compare pairs of executor and reporter, specify them as follows instead of `--agent` / `--reporter-by`.

```bash
specdojo exec trial run \
  --project <project-id> \
  --plan <existing-plan-path> \
  --base <commit-before-completed-work> \
  --pair <executor-a>=<reporter-a> <executor-b>=<reporter-b>
```

With only `--agent`, there is no reporter; with `--agent` and `--reporter-by`, all trials use the same reporter; with `--pair`, each trial uses its own reporter. `reporter_mode` in the comparison record saves `none` / `shared` / `paired`, respectively.

#### 1.6.1. Location of comparison records and migration of old records

Comparison records are consolidated in `execution_path/exec/trials/<item ID>/<comparison-id>/comparison.json`, and the record of each pair of executor and reporter is placed in `<trial-id>/` directly under it. `<comparison-id>` has the same form as a run ID, `<UTC>-<random number>` (e.g. `20261206T120332Z-314db765`); use this form also when specifying it with `--comparison`.

Records in the old location `exec/trials/<comparison-id>/trials/<trial-id>/` can also be read with `status` and so on. Move them to the new location with the `trial-records` stage (`migrate-trial-records.js`) of the entry point for migrating records, `node node_modules/specdojo/dist/migrations/migrate-records.js --project <project-id>` (see “Migrating existing records” in the [[specdojo:plan-result-lifecycle-guide|plan/result Life Cycle Guide]] for the steps). Check the destination with `--dry-run`; the actual run moves them with `git mv` and goes as far as staging, without committing. A moved record leaves the old ID in `legacy_comparison_id`, and can be looked up also by passing the old ID to `--comparison`.

#### 1.6.2. Recorded items and parent validation

| Category              | Recorded items                                                                                                                                                                                                                        |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Input                 | SHA-256 of the plan and the actual prompt, base commit, and compatibility check                                                                                                                                                       |
| Time taken            | Separates the executor, parent validation, and the whole trial (so that the time of parent validation is not mixed into the comparison of agents)                                                                                     |
| Execution result      | Exit code, changed files, validation results, structured output of the executor                                                                                                                                                       |
| Number of validations | Separates the executor report and the parent runner execution. For the executor, saves `passed` / `failed` / `not_run` / `requires_human` and the total reported, and a shortage in the number reported can be compared as unreported |
| reporter              | Whether the structured output succeeded, number of format attempts, number of format retries, result, reason for failure, failure classification (`evidence_blocked` / `invalid_output` / `invocation_failure` / `rate_limit`)        |

Of the validation statuses, `not_run` is used when an applicable check was not executed, and `requires_human` for a check that a human performs outside the sandbox. For a check that does not apply, record `not_applicable` and the reason in the validation results.

When `pipeline.parent_validations` is set, a trial also executes parent validation in each worktree after the executor succeeds and before the reporter starts, in the same way as a normal pipeline. The results are appended to the evidence as `source: runner`, and a failed trial does not become an adoptable `succeeded`. Also when the executor failed and could not proceed to parent validation, it is shown in the comparison record and `trial status` as `parent_validation.status: not_run`. This lets you confirm missing parent validation before adoption.

#### 1.6.3. Scoring and adoption

Do not mix the quality of judgment, the quality of writing, and adherence to the scope with mechanical indicators; record 1 to 5 and notes with `exec trial rate`.

```bash
specdojo exec trial status --project <project-id> --comparison <comparison-id>
specdojo exec trial rate \
  --project <project-id> \
  --comparison <comparison-id> \
  --trial <agent> \
  --judgment-quality 4 \
  --writing-quality 3 \
  --scope-adherence 5 \
  --notes "human review notes"
```

After the evaluation, adopt only one successful trial. `adopt` merges the selected branch into the current branch and discards the remaining worktrees and branches. When a merge is in progress in the current working tree, it stops without touching that merge. Before adoption, check the parent validation status in `trial status`, and the total reported, the number of `not_run`, and the number of `requires_human` of the executor. You can check the reason for each in `executor.validations` of `comparison.json`. The central comparison record and the evidence per agent remain after discarding. Use `discard` when adopting none of them.

```bash
specdojo exec trial adopt \
  --project <project-id> \
  --comparison <comparison-id> \
  --trial <agent>

specdojo exec trial discard --project <project-id> --comparison <comparison-id>
```

Do not automatically change `.specdojo/agent-members.yaml` from one comparison alone. A human checks the objective indicators and the subjective evaluation, and updates priority and capabilities when the tendency is reproduced across multiple tasks. This decision policy is also saved in `agent_selection` of the comparison record.

When an agent is started, it does not inherit `GIT_DIR` and so on derived from hooks, and resolves the Git repository from the cwd of each trial. When the HEAD of the agent worktree or the monitored local config changed before and after a trial, that trial fails with `agent-git-state-write:` and cannot be adopted. Transition commits of the runner performed in another worktree, and display metadata of branches created by the runner, are not included in the detection. Because all worktrees share the local config, the creation and deletion of tracking branches and the addition of a remote (`git remote add`), which parallel work changes, are not included either. All other changes, such as hooks, aliases, the user name, URL rewriting, and changes to an existing remote, are detected. Moves of shared branches and tags, a stash pushed from the agent worktree, hook files, and changes to the global config are detected in the same way. For the criteria for stopping and the range that cannot be told apart from parallel work, “Guard against changes to settings used by the parent runner and to the Git state” in the [[specdojo:exec-config-guide|exec Configuration Guide]] is authoritative. A normal exec run uses the same criteria.

## 2. Interruption, correction, and re-execution

This section covers how to return when an execution stopped midway, when correcting the judgment of completion itself, and when interrupted by a usage limit. Use the commands in this chapter as follows, depending on the kind of execution.

- Schedule tasks: `exec resume`, `exec unblock`, `exec release`, `exec cancel`, and `exec reopen` record exec events and return the state.
- Register items: They have no exec events, so the five commands above cannot be used. Resume a stopped run with `exec run --register <PJR-ID> --worktree --resume` in “Resuming a register execution”, and add `--force-restart` instead of `--resume` to discard it and start over from the beginning. Correct or cancel the status of the item with the register commands, such as `register reopen` and `register reject`.

How to investigate the cause of a stop and the handling of usage limits are common to both kinds of execution.

### 2.1. Recovering when a Git state change is detected

When `agent-git-state-write:` appears, or when it is suspected that a test in a hook changed the real repository, keep the worktree without integrating it and check the cause. First, identify the repository shared by all worktrees with `git rev-parse --git-common-dir`, and record any contamination of `core.bare` and the fixture identity with `git config --local --list --show-origin`. When `git status` gives `fatal: this operation must be run in a work tree`, the administrator of the repository checks the range of impact and then runs `git config --local core.bare false` on the shared repository. For `user.name` / `user.email`, check the values with `git config --local --get-all <key>`, and remove only the values added by accident with `git config --local --unset-all <key> '<value-regex>'`. Legitimate local settings must not be deleted all at once. Finally, confirm that the repository has recovered with `git status` and `git fsck`.

When `fields` contains `git-dir`, or when a later command stops with `worktree-git-pointer:`, do not run Git inside that worktree (including `git status` and `git rev-parse`), because the commands in the settings of the location `.git` points to would be executed. Check the content of `.git` and what it points to from the state before and after in the handoff, copy the files of the work that is needed to another place, delete the directory of the worktree, run `git worktree prune` in the main working tree, and start again in a new worktree. To write `.git` back to its original content and resume instead, first also check `commondir` and `config.worktree` in the Git directory it points to.

For `fields=HEAD`, identify the contaminating commit and the HEAD before the change with `git reflog`, `git log --oneline --decorate <HEAD before start>..HEAD`, and `git show --stat <commit>`. After `git fetch origin`, check `git branch -r --contains <commit>` and `git tag --contains <commit>`, and discard it only after establishing that it has not reached a remote branch or tag. If the work is not needed, discard the exec / trial worktree concerned and delete the unintegrated branch. If necessary work is included, do not merge the contaminated branch directly; apply only the diff of the permitted files to a new worktree, and take it in as a commit managed by the runner. If it has already reached the remote, do not rewrite the history; the administrator performs a revert and notifies the people concerned. Do not reset or force push shared history.

When `fields` contains `branches`, `tags`, `stash`, `hooks`, `info`, `index`, or `global-config`, start checking from the targets recorded in the handoff of the result. When the cause turns out to be parallel work, such as an operation by a person or a dependency update, resume with `--resume` without reverting anything. Revert a change made by the agent as follows, and then resume.

| Field              | How to check                                                                                                                                                                                                                                                                                   | How to revert                                                                                                                                                                                      |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `branches`, `tags` | The operation that moved it, from the commits before and after in the handoff and `git reflog show <branch>`                                                                                                                                                                                   | The administrator reverts it with `git update-ref <ref> <commit before the change> <current commit>`. For a checked-out branch, use `git reset --keep <commit before the change>` in that worktree |
| `stash`            | The entry in the handoff, with `git stash list --format='%H %gs'`                                                                                                                                                                                                                              | If the change belongs in the worktree, restore it with `git stash apply <commit>`; check the position of the entry and remove it with `git stash drop`                                             |
| `hooks`            | The files in the handoff, in the directory given by `git rev-parse --git-path hooks`                                                                                                                                                                                                           | Install the hooks again with the hook manager (`npx lefthook install` and so on). Check the content of an unmanaged file and remove it                                                             |
| `info`             | The files in the handoff (`attributes`, `exclude`), in the directory given by `git rev-parse --git-path info`                                                                                                                                                                                  | Check the content and remove the unintended lines. Remove a file that did not exist before                                                                                                         |
| `index`            | The paths in the handoff whose line in `git ls-files -v`, run in the agent worktree, starts with a lowercase letter (assume-unchanged) or `S` (skip-worktree)                                                                                                                                  | Clear the flag with `git update-index --no-assume-unchanged <path>` or `--no-skip-worktree <path>`, and check the changes that appear in `git status`                                              |
| `global-config`    | Values are not recorded, so the user opens both `~/.gitconfig` and `$XDG_CONFIG_HOME/git/config` (`~/.config/git/config` by default), and the files they `include`, in an editor; or the file that `GIT_CONFIG_GLOBAL` names when it is set. Until then, do not run other Git commands or runs | The user removes an unintended setting in the editor                                                                                                                                               |

A run stopped with `global-config`, or with `local-config` or `info`, runs no Git afterwards, including in child processes such as `exec block` and `register wait`. In a project with `sync` on, recording the stop needs Git as well, so the task stays `doing` and the register item stays `in-progress`, and standard error shows the commands for the missing record and for the resume. Continue in this order.

1. Stop what follows in the same environment, such as `exec queue` and routines.
2. Check the settings as in the table, and remove the unintended ones in an editor. If `.git` changed too (`fields` contains `git-dir`), also follow the steps for `git-dir` above.
3. Run the command for the record shown in standard error (`specdojo exec block ...` or `specdojo register wait ...`).
4. Run the command for the resume shown after it (`specdojo exec resume --task ...` or `specdojo exec run --register ... --worktree --resume`). If the run stopped in a stage that cannot be resumed, start over as in the table of “Executing and recovering the executor / reporter pipeline”.

A register run in place has no worktree to resume, so step 4 shows the command that runs the item again from the start with the same agents (`specdojo exec run --register ... --in-place`). The changes that the agent of the stopped run wrote remain in the working tree; before you run the item again, check whether to keep or remove them. With `sync` on, when an edit of the ticket remains, the run stops at the intake of the register and does not start. Record the sections you need with `specdojo register update --section <section name> --section-file <file> --commit`, put the ticket back with `git restore <ticket>`, and then run the item again.

In a project with `sync` off, the stop is already recorded in the files. For a register run, standard error shows that the records are not committed, and the command for step 4. After restoring the settings, check the uncommitted records with `git status`, commit them, and continue from step 4.

The same `fields` also appear at the comparison made again right before a commit and an integration, not only when an agent ends. When the line in standard error contains `found before the commit` or `found before the integration`, the settings changed between the start of the run's first agent and that commit or integration. The work of the agent remains in the worktree, and the commit or the integration was not made. Remove settings that an agent of a parallel run wrote with the steps above. For a setting you changed yourself (a change to the global config, for example), skip the revert in step 2 and do steps 3 and 4. The resumed run reads the settings as they are then and compares with them.

### 2.2. Returning a blocked task

`blocked` represents a failure that needs a human decision or a response from an external party. Use the following commands according to the situation.

`release` and so on performed by the orchestrator can be recorded with `--by specdojo-orchestrator`. `--by` of `exec` accepts people and agents in the rosters, and the same reserved actors as `register` (`SpecDojo`, `specdojo-orchestrator`, and `night-orchestrator`). `coordinator-orchestrator` is only for `register`, and is refused in `--by` of `exec`.

| Situation                                                                                                                     | Command                                          | Result                                                                                          |
| ----------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------ | ----------------------------------------------------------------------------------------------- |
| Remains `doing` after an interruption                                                                                         | `exec resume`                                    | Continues on the existing worktree                                                              |
| `blocked` at the reporter of the pipeline                                                                                     | `exec resume --task <id>`                        | Resumes from the executor evidence                                                              |
| Redoing from the executor a pipeline that is `blocked` at the reporter or integration stage, or `doing` after an interruption | `exec resume --task <id> --resume-from executor` | Takes over the existing worktree and changes, and re-executes executor → reporter → integration |
| `blocked` at the integration stage of the pipeline                                                                            | `exec resume --task <id>`                        | Resumes only the integration (see “Resuming only the integration stage”)                        |
| Resolve the failure and continue the same attempt                                                                             | `exec unblock`                                   | `blocked -> doing`                                                                              |
| Discard the attempt and start over from the beginning                                                                         | `exec release`                                   | `blocked -> todo`                                                                               |
| Permanently cancel a task before it is started                                                                                | `exec cancel`                                    | `todo -> cancelled`                                                                             |

`release` discards an attempt that is `doing` / `blocked` and returns it to `todo`. `cancel` is an operation that puts a `todo` task in an end state.

In the executor / reporter pipeline, the state of each stage (executor / reporter, and the integration stage `integrate` handled by the runner), the agents, the number of attempts, and the evidence / result references are saved in `<execution_path>/runs/<origin>/<item ID>/<run ID>/pipeline-state.json` per run. The block event of an executor interruption has `pipeline_stage=executor`, a reporter failure has `pipeline_stage=reporter`, and an integration failure has `pipeline_stage=integrate`; in every case, the same run is resumed from `pipeline_state_ref`. `exec resume --task <task-id>` resumes from the unfinished stage according to the state, and does not execute a completed agent stage twice.

To have the executor fix a shortage in the deliverables, add `--resume-from executor` to `exec resume`. This specification needs `--task` and cannot be used together with `--due`.

It can be used for a pipeline that stopped in either of the following ways.

- The executor is `succeeded`, and the pipeline stopped with the reporter unfinished or at the integration stage (commit, check, and merge).
- The runner treated the report of the executor as incomplete (`completion_status: incomplete`) and stopped it at the executor stage. This includes a report that lacks required items of the approach (such as `condense_records`).

In the following cases, it shows the reason and stops.

- A run whose integration has already succeeded, a run in which some repositories have been integrated, and a run whose exec branch has been merged. Whether a repository is integrated is checked with both the record (`merged` in `integrate.repos`) and the state of Git. A product without changes (`unchanged`) and a product only retained with `branch-only` are not counted as integrated.
- A run whose worktree is in the middle of a merge (because aborting it would lose staged changes).
- A run whose executor has not succeeded (except one stopped as incomplete, as above), and a run that is not a pipeline.
- When a value other than `executor` is specified for `--resume-from`.

The runner behaves as follows at the resumption.

- It increases the number of executor attempts of the existing run. Resumption from `blocked` records an `unblock` event.
- When returning from the integration stage, it merges the integration destination (for the project, the current branch of the root) into the exec branch and worktree before starting the executor. You can receive defects fixed at the integration destination without `git merge` in the worktree.
- Uncommitted changes and the records of the run are moved aside before the merge and put back. If they cannot be put back, it returns to the state before the merge and stops.

The block reason and result left when it stopped at the integration stage contain the message of the failed operation and two choices for the next operation: this resumption, and retrying only the integration with `exec resume --task <id>`.

To add to the instructions of the plan after a stop, resume by the following steps.

1. Check the remaining worktree with `specdojo exec worktree status --project <project-id> --task <task-id>`.
2. Edit `<execution_path>/runs/<origin>/<item ID>/<run ID>/plan.md` in that worktree, and write the additional instructions and an instruction to leave the reason for the change and the history up to the resumption in the handoff of the result.
3. Run `specdojo exec resume --project <project-id> --task <task-id> --resume-from executor` (for the register, `specdojo exec run --project <project-id> --register <id> --worktree --resume --resume-from executor`). It does not regenerate the plan in the root, and passes the edited plan in the worktree to the executor and reporter. It also takes over the existing deliverables and uncommitted changes, and at integration the corrected plan is included in the commit and remains in the history without being overwritten by the original plan.
4. Check the history and validation results in the result after the resumption. The executor of a pipeline does not edit the result directly; it writes the history in `handoff` of the report, and the reporter and runner reflect it in the result.

To specify the stage agents explicitly, do so as follows. When one is omitted, that stage is chosen automatically from the requirements and priority.

```bash
specdojo exec resume \
  --project <project-id> \
  --task <task-id> \
  --executor-by <executor-nickname> \
  --reporter-by <reporter-nickname>
```

When resuming from the executor stage (a resumption with `--resume-from executor`, or the resumption of a task that stopped at the executor stage), if you specify in `--executor-by` an executor different from the holder of the current claim, it records a `release` event of the original actor and a `claim` event of the new executor before execution, moves the claim to the new executor, and also records the `complete` event at completion (and the `block` event at interruption) with the new executor. When `--executor-by` is omitted or the same executor is specified, the existing claim is kept (`doing` continues as is, and `blocked` returns to `doing` with an `unblock` event). When resuming only the reporter stage or integration stage, the existing claim is kept.

```bash
specdojo exec release \
  --project <project-id> \
  --task <task-id> \
  --by <actor>

specdojo exec refresh --project <project-id>
```

Add `--reset-worktree` only when you also want to discard the worktree for investigation immediately.

```bash
specdojo exec release \
  --project <project-id> \
  --task <task-id> \
  --by <actor> \
  --reset-worktree
```

`--reset-worktree` saves uncommitted changes and unintegrated commits, and then discards the worktree and the exec branch. When a task whose worktree remains after a failure is claimed and executed next, its work is also saved in the same way before it is discarded. See “Saving before discarding” in the [[specdojo:exec-worktree-guide|exec worktree Operation Guide]] for how the saved work is handled.

When returning a task that another actor claimed, a human may use `--force`. `specdojo-orchestrator` may also use `--force`, only when the CLI can confirm the end of the runner PID recorded in the claim. It is refused when there is a running run, an old claim without the information for the judgment, or an unreadable lock. Check the reason for the refusal and hand it off to `--force` by a human. See the [[specdojo:command-reference-exec|CLI Command Reference (exec)]] for the detailed judgment conditions and the recording of events.

#### 2.2.1. Continuing and taking over when a human unblocks

Even when a human runs `exec unblock`, the holder of the claim does not change. The holder of the claim is the actor of the `claim` event, and does not move with `note` or with `unblock` by another actor. The case where a human removes the failure and lets the run of the agent continue, and the case where a human fixes and completes it themselves, are distinguished by the presence of `--take-over`.

| Intention                                                 | Command                                                       | Holder of the claim                | Afterward                                                                                                     |
| --------------------------------------------------------- | ------------------------------------------------------------- | ---------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Let the run of the agent continue                         | `exec unblock --task <id> --by <human> --msg ...`             | Remains the original actor (agent) | `exec resume --task <id>` resumes with the original agent, and `complete` / `block` of the runner also pass   |
| A human takes over, fixes it themselves, and completes it | `exec unblock --task <id> --by <human> --msg ... --take-over` | The person who unblocked           | The human completes it with `exec complete --task <id> --by <human>`. The run of the agent cannot complete it |

Only an actor with `type: human` in the roster may use `--take-over`. The `unblock` event of `--take-over` has `take_over=true`, and does not take over the resumption information of the pipeline (such as `pipeline_stage`). To check the holder of the claim, use `exec status --state doing`. The `by` column and the filter by `--by` represent the holder of the claim.

When the holder of the claim changes while an agent is running, the runner stops before integration and records a `block` in the name of the current holder. For a pipeline task, `exec resume --task <id>` proceeds through integration and completion as the current holder, without running the agents again.

### 2.3. Returning a completed task to todo

When correcting the judgment of completion itself, such as when you ran `complete` although the done criteria were not met, use `exec reopen`. When additional work has merely arisen, do not correct the completion history; plan it as a new schedule task.

```bash
specdojo exec reopen \
  --project <project-id> \
  --task <task-id> \
  --by <human-actor> \
  --msg "completion criteria unmet"

specdojo exec refresh --project <project-id>
```

`reopen` appends a `reopen` event and makes the transition `done -> todo`. The corresponding `complete` event is not deleted, so the history remains that “it was once judged complete and then reopened with the reason recorded”.

All of the following conditions must be met.

- The target is a task that exists in the schedule, and its current state is `done`.
- `--task`, `--by`, and `--msg` are specified explicitly.
- `--by` is a member with `type: human` in `pm-members.yaml`.
- None of the subsequent tasks that depend on the target are `doing`, `blocked`, or `done`.

When subsequent tasks are also completed, `reopen` them in order from downstream in the dependency graph. When a subsequent task is `doing` / `blocked`, first complete the same attempt or return it to `todo` with `exec release`. This prevents a state in which a subsequent task is in progress or completed on the premise of a dependency that is not completed.

`reopen` does not change or delete the plans and results of past runs, deliverables, or the Git history. A completed plan remains in the same run directory, and the next `exec run` creates a new run. `exec plan --task` does not create a new run and overwrites the plan of the run with a fixed name (`fixed`). Resume the continuation of the same run with `exec resume`.

After returning it to `todo`, perform `claim`, `run`, and `complete` explicitly to record it again as progress of the Schedule.

```bash
specdojo exec claim --project <project-id> --task <task-id> --by <actor> --msg "rerun"
specdojo exec run --project <project-id> --task <task-id>
specdojo exec complete --project <project-id> --task <task-id> --by <actor> --msg "rerun done"
```

### 2.4. Re-executing a completed task

To redo a completed (`done`) task, execute it as is with the default lightweight execution. No state event is added, and the changes remain in the working tree.

```bash
specdojo exec run --project <project-id> --task <task-id>
```

See “Returning a completed task to todo” for the handling when canceling the judgment of completion and when only additional work is needed.

### 2.5. Handling rate limits

When the rate limit of an AI model is reached, `exec run` follows `rate_limit_policy` in `.specdojo/exec-defaults.yaml`.

| Situation                                             | Representative response                                                                                                                                                                                                    |
| ----------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| There is a candidate of another provider / agent      | Switches to the next candidate, and independent Ready tasks continue                                                                                                                                                       |
| reset / retry-after can be obtained                   | Keeps the resume time and worktree, and resumes with `exec resume --due` or `--task`                                                                                                                                       |
| The time is unknown and there is an explicit cooldown | Records the resume time from the configured cooldown (not used for `quota_exhausted`)                                                                                                                                      |
| The time is unknown and there is no cooldown either   | Does not estimate the time, and leaves it to a human as normal blocked                                                                                                                                                     |
| `quota_exhausted`                                     | Resumes automatically after the resume time, as in the reset / retry-after row, only when the provider shows that time. Otherwise it does not resume automatically, and leaves it to a human if there is no other provider |

For a task whose resume time (due) is recorded, you can use both `exec resume --due`, which resumes all together, and `exec resume --task <task-id>`, which resumes the specified task immediately. You can choose `--due` for automatic recovery by scheduled execution, and `--task` for checking individual behavior or resuming early by hand.

When a resumption stops in the preparation before an agent starts, the task returns to `blocked` with the records of the usage limit and of the stage where it stopped. Check the reason in the `block`, fix the cause, and execute the same command again.

To start it on a schedule, refer to `job-exec-resume` from a routine. The due judgment and securing `blocked -> doing` are performed within the scheduler lock, so the same task is not executed twice even with multiple starts. See the [[specdojo:routine-operation-guide|routine Operation Guide]] for details.

```yaml
id: rtn-exec-limit-resume
enabled: true
interval: 15m
action:
  kind: job
  job: job-exec-resume
  inputs:
    parallel: "2"
```

When you also want to automatically execute Ready tasks following the resumption of deferred tasks, use `job-exec-cycle` instead of splitting `job-exec-resume` and `job-exec-auto` into separate routines. It executes resumption → doc-index rebuild → regeneration of old tracks → state recalculation → `--auto` loop in sequence within a single project execution lock, so the execution order does not depend on the order of routine file names or differences in cron times, and manual execution, other routines, and CI do not interrupt between steps.

For regenerating tracks, it uses the same freshness judgment as the warning of `exec validate`. Only when there is no `sch-track-<track>.yaml`, or when the update time of `sch-strategy-<track>.yaml` is newer than the track, does it run `schedule build --track <track> --force`. When regeneration is not needed, neither the command nor an additional log occurs. When regeneration fails, it stops the cycle without choosing Ready tasks with the old track. A single `exec run` and `exec refresh` do not regenerate automatically. Even when a target of resumption is deferred again, the execution of Ready tasks that do not depend on it continues. See sequential execution (exec-cycle) in the [[specdojo:routine-operation-guide|routine Operation Guide]] for details.

See the [[specdojo:exec-config-guide|exec Configuration Guide]] for `max_concurrency` per provider and agent selection.

When the designated executor / reporter cannot connect to the provider API or local LLM and it matches `connection_error_detection`, it switches only once if there is a corresponding fallback specification. This judgment is independent of `--on-rate-limit`, so the fallback for connection failure works even when the rate limit is set to `stop` or `wait`. When no fallback is specified, it stops as a normal failure.

### 2.6. Executing and recovering the executor / reporter pipeline

A task of a phase that has `agent_pipeline` is executed in two stages: the executor (editing and validating deliverables) and the reporter (composing the result from the evidence). The execution command is the same as before; add `--executor-by` / `--reporter-by` only when you want to fix the agents of the stages.

```bash
specdojo exec run --project <project-id> --task <task-id> --worktree
```

A plan without `agent_pipeline` in the schedule (such as a review plan generated with `exec plan --deliverable <localId> --mode review`) is executed in the same two stages when you add `--executor-by` / `--reporter-by` to `exec run --plan` or `exec run --deliverable`. When only one is specified, the other is decided by automatic selection by `stage_role`. The reporter fills in the scaffolded result, so with `--plan`, a plan that has `task_id` in its frontmatter is needed. When an agent for pipelines that has `stage_role` is specified in `--by`, it does not become blocked with an unfilled result; it is refused before execution with an error that directs you to use `--executor-by` / `--reporter-by`.

```bash
specdojo exec run --project <project-id> --plan <execution_path>/runs/<origin>/<item ID>/<run ID>/plan.md \
  --executor-by <executor-nickname> --reporter-by <reporter-nickname>
```

The plan, result, evidence, logs, and state of a new run remain in `<execution_path>/runs/<origin>/<item ID>/<run ID>/`. The origin is `register`, `schedule`, or `job`. Look here to judge where it stopped and whether it can be resumed.

A run that has a checkpoint in the old location `<execution_path>/exec/evidence/<task-id>/<run-id>/` continues to be recorded with the same run ID and directory also after `--resume` (including `--resume-from executor`). When the executor is re-executed, the previous state, evidence, and logs are moved aside to `*.attempt-N.*` in the same place. At integration, the records of the current run, except the logs (`*.log`) and metrics (`parent-validation-metrics.jsonl`), are committed regardless of the location of the result. The records of other runs excluded from the commit are listed in standard output and `integrate.log` together with other changes that are not permitted.

| File                                                                  | What you can check                                                                                                                |
| --------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `pipeline-state.json`                                                 | State (`succeeded` / `failed` / `rate_limited`), actor, and number of attempts of each stage                                      |
| `evidence.json`                                                       | Changed files, diff summary, validation results, and final message of the executor, and log references of the executor / reporter |
| `executor.log`                                                        | Excerpt of the output of the executor (confidential values are masked, truncated at 64KiB)                                        |
| `reporter-attempt-<n>.stdout.log` / `reporter-attempt-<n>.stderr.log` | Raw output per format attempt of a failed reporter (confidential values are masked, each stream truncated at 64KiB)               |
| `integrate.log`                                                       | Full stdout / stderr of commit / merge failures at the checkpoint and integration stages (confidential values are masked)         |

The input to the reporter and how the result is made are as follows.

- Input to the reporter: The plan, the list of changes in `evidence.json` excluding the records managed by the runner, and an output schema of only the text fields and the paths for matching. Agent logs are a reference for humans to investigate and are not passed to the reporter.
- Mechanical generation of the result: The runner generates the changed paths, `outcome`, and `block_reason` from the evidence.
- Condition for blocked: It is blocked if the validations of the executor or parent runner include failed / `not_run`.

The details of the judgment follow the sources below.

- Judgment of `not_run`, `not_applicable`, and `requires_human` (when they are satisfied by the results of the parent runner, the conditions for establishing that a check does not apply, and appending to the handoff) and the information passed to the reporter: “Judging validation results” and “Information passed to the reporter” in the [[specdojo:exec-outcome-guide|exec Outcome Guide]] are the authoritative source.
- Conditions of application by the kind of changed file: They follow the table of checks in the common conventions.

The runner renders the result from the output of a reporter that passed the format check, and before writing it, checks it with the same markdownlint rules as the check before integration (`Result Markdown notation violation before commit`). The rules are the markdownlint settings of the repository, or the SpecDojo defaults if there are none. If the repository has `packages/docs-lint` or the custom rules of an installed `@specdojo/docs-lint` (MD061 for Chinese character forms, MD062 for `{...}` at the end of a line, which the documentation site reads as attributes, and MD063 for tags that stop the build of the documentation site), they are also added, as in `lint:md`. If there is a violation, it shows the rendered line, rule, and content and has the reporter rewrite it. A rewrite is counted in the same quota as a re-execution for an output format error (at most 3 times); if it is not corrected by the limit, the reporter becomes `failed` and the violating lines and rules are left in the reason. In an environment without markdownlint, this check is omitted, as with the check before integration.

When the cause is not clear from the summary of the failure reason alone, read `output_tail` (the end of the output of a failed parent validation) in the recorded `evidence.json`, and if that is not enough, check stdout / stderr individually from `log_refs`. The logs exist only in the environment where the run was executed: in the run directory of the worktree while it is failing, and in the same place in the integration destination after the worktree is removed. You cannot read the logs of a run executed in another environment (see “Saving logs and masking confidential values” in the [[specdojo:exec-outcome-guide|exec Outcome Guide]] for details).

The failures by stage and the responses are as follows. `exec resume` and `exec release` cannot be used for register items, so use the commands in the right column for them (see “Resuming a register execution” for details).

| Failure                                          | How the state looks                                                                                                                       | Response for a schedule task                                                                                                                                                                                  | Response for a register item                                                                                                                                 |
| ------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Abnormal end of the executor                     | executor is `failed`, reporter is `pending`                                                                                               | Resolve the cause and continue from the executor with `exec resume --task <task-id>`, or start over with `exec release`                                                                                       | `failed` cannot be resumed with `--resume`. Resolve the cause and execute from the beginning with `exec run --register <PJR-ID> --worktree`                  |
| Rate limit of the executor                       | executor is `rate_limited`, resume time in the block                                                                                      | Same as `Handling rate limits` (`exec resume --due`)                                                                                                                                                          | After the resume time, resume from the executor with `exec run --register <PJR-ID> --worktree --resume`                                                      |
| Process failure of the reporter                  | executor is `succeeded`, reporter is `failed`                                                                                             | Resume from the reporter with `exec resume --task <task-id>`                                                                                                                                                  | Resume from the reporter with `exec run --register <PJR-ID> --worktree --resume`                                                                             |
| Output format or notation error of the reporter  | `failed` after re-executing the reporter at most 3 times                                                                                  | Same as above (the executor is not re-executed)                                                                                                                                                               | Same as above (the executor is not re-executed)                                                                                                              |
| Validation failure of the parent runner          | `source: runner` in the evidence is `failed`                                                                                              | Resolve the cause and resume the reporter with `exec resume --task <task-id>` (only parent validation is re-executed)                                                                                         | Resolve the cause and resume the reporter with `exec run --register <PJR-ID> --worktree --resume` (only parent validation is re-executed)                    |
| Mechanical judgment of the evidence is blocked   | The result becomes `blocked` and the reason remains in `block_reason`                                                                     | Read the reason, and have the executor fix a shortage on the deliverable side with `exec resume --task <task-id> --resume-from executor`                                                                      | Read the reason, and have the executor fix a shortage on the deliverable side with `exec run --register <PJR-ID> --worktree --resume --resume-from executor` |
| Failure of commit / merge / removal              | executor and reporter are `succeeded`, integration is `failed`                                                                            | `exec resume --task <task-id>` (see “Resuming only the integration stage”)                                                                                                                                    | `exec run --register <PJR-ID> --worktree --resume` (see “Resuming only the integration stage”)                                                               |
| Change of a subject during the review            | verdict is `changed-during-review`, the result is `blocked`                                                                               | Cannot be resumed. Run from the start after `exec release` (see the [[specdojo:review-guide\|Review Guide]])                                                                                                  | Not applicable (occurs only in tasks of `mode: review`)                                                                                                      |
| Unmet review that no human finalize task follows | verdict is `incomplete`, the result is `blocked`, and `block_reason` holds the items to correct (`fix=`) and the next operation (`need=`) | Correct the unmet items, and run the review from the start after `exec release`. When the correction does not fit, register it with `specdojo register add` (see the [[specdojo:review-guide\|Review Guide]]) | Not applicable (occurs only in tasks of `mode: review` of the schedule)                                                                                      |

The display pages of YAML (`generated/<name>.md` at the same level) are not managed by git and are created when the worktree is prepared. Before parent validation, if there is a YAML newer than its page, or a changed YAML that has no page yet, the parent runner runs in the worktree the same generation as `specdojo build --only yaml-pages` to rebuild the pages. Both YAML changed by the executor and YAML merged from the integration destination at resumption are targets. In a run that does not change YAML, they are not rebuilt. When the rebuild fails, it records the changed YAML and the output of the generation as `failed` of `yaml-pages`, and treats it as a failure of parent validation. `lint-md-changed` and `lint-fm-changed` also include the display pages of changed YAML in the check. The pages do not go into the commit.

When `related: true` is set for `test-unit` and `test-integration` (`pipeline.parent_validations` in the [[specdojo:exec-config-guide|exec Configuration Guide]]), parent validation runs only the tests related to the change, so an oversight whose dependency cannot be traced may get into the integration destination. You can check the tests that were not run in `test_selection.omitted_tests` of the evidence. Run all of them outside the run as follows; if one fails, find the run that caused it with `test_selection` and fix it.

1. At night: Run `npm run test:integration` in the checkout of the integration destination (`npm test` if you also include unit tests). Put it on regular execution such as a routine or cron, and check the results in the morning.
2. Before a release: Run all the tests and checks (`npm run check:release` in the repository of SpecDojo itself), and proceed to the release steps after all of them pass. The same applies when `related: true` is not set.

A task that stopped at the reporter can be resumed for the reporter only, with the same claim. At resumption, it confirms that the task ID / run ID of `pipeline-state.json` and the executor evidence match; when they do not match or are missing, it does not reuse the evidence and executes again from the executor as a new run. “Resuming the reporter and parent validation” in the [[specdojo:exec-outcome-guide|exec Outcome Guide]] is the source of truth for whether the saved parent validations are used as they are or run again.

```bash
specdojo exec resume \
  --project <project-id> \
  --task <task-id> \
  --reporter-by <reporter-nickname>
```

#### 2.6.1. Resuming only the integration stage

For a run that stopped at the commit, merge, or worktree removal after the executor and reporter succeeded, resume only the integration from the `integrate` stage of `pipeline-state.json`. The worktree is removed only when the integration is completed, so if a worktree with a succeeded reporter remains, the integration is unfinished.

- Schedule task: `exec resume --task <task-id>`
- Register item: `exec run --register <PJR-ID> --worktree --resume`

When the reason of an integration failure shows where a backup of staged changes (`staged.patch`) is, restore the backup before resuming. For the steps, see “When it stops because a backup of staged changes is left” in the [[specdojo:exec-worktree-guide|exec worktree Operation Guide]].

The behavior at the resumption is as follows.

- Deliverables: It does not start an agent, and integrates as is the deliverables and the filled-in result remaining in the worktree.
- When the previous merge has been completed: It does not merge the exec branch again, and only performs the remaining worktree removal and the recording of completion. The recording of completion is, for schedule, `exec complete` after checking the lifecycle diff left by the runner, and for register, `register review`.
- With multiple repositories: It does not merge again a product already merged into the integration destination, and continues the integration from the repository that failed.
- Merging the integration destination and validating again: Before the integration commit, it merges the integration destination into the worktree. When new commits came in, it runs all the parent validations again even if the recorded ones succeeded, and does not integrate if one fails. The same applies when only the commit in which the runner recorded the previous stop came in. When there is nothing to merge and the recorded parent validations are all present and succeeded, they are not run again. In register, the order of the merge follows “Resuming a register execution”.
- When parent validation fails in schedule: The task becomes `blocked`, and the failed validations and the next operation remain in the block reason and the result. Fix a shortage on the deliverable side with `--resume-from executor`; fix a defect on the integration destination side there, and then resume only the integration. When the executor evidence is missing or does not match the run, validation is not possible, so it also stops as `blocked` before merging.
- Status of a register item: It returns to `in-progress` at the start of the resumption, and moves to `review` on success and to `waiting` on failure. Whether the retry succeeded remains in the status and events of the register.
- Records of the integration stage: The start and failure are recorded in `integrate` of `pipeline-state.json`. When a normal execution succeeds, `integrate.status=succeeded` remains; when it fails, `failed` and `pipeline_state_ref` of the block event remain.

### 2.7. Review after register integration and automatic close

In a project with `sync.enabled: true`, the status transitions of the runner and the validated edits to tickets are committed and pushed to the dedicated register branch. The commit of exec does not include tickets and events, and after success, the dedicated branches (in the order register, exec-events) are merged into the caller before post-review starts. See the section on dedicated branches in the [[specdojo:register-operation-guide|Register Operation Guide]] for the handling of transfer, conflicts, and recovery. When it is not set, the conventional recording path is used.

In the worktree execution of register, adding `--post-review` lets you execute a read-only review pipeline after integrating the work. The review executor can be changed with `--review-by`. The reporter is chosen from the candidates with `stage_role: reporter`, and when `--reporter-by` is specified for the edit pipeline, the same reporter is used.

```bash
specdojo exec run \
  --project <project-id> \
  --register <PJR-ID> \
  --worktree \
  --post-review
```

To enable it every time, use `run.register_post_review` in `.specdojo/exec-defaults.yaml`. The explanation of `run.register_post_review` in “Difficulty routing of register” in the [[specdojo:exec-config-guide|exec Configuration Guide]] is the authoritative source for the default of the setting and the default of the review executor. post-review targets the diff after integration, so it cannot be used in in-place execution.

The review executor checks the done criteria of the ticket, the edit plan/result, the validation results in the executor evidence, and the diff of the integration commit. If it changes deliverables or tickets, the runner treats it as `incomplete`. The runner performs the following transitions from the verdict and the type of the ticket, and leaves the review executor as the actor and the basis for the decision in the review result as the reason in the register event.

| Type of ticket | verdict                                                                                              | Transition                                  |
| -------------- | ---------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| todo / issue   | `complete` / `complete-with-findings`                                                                | Close to `done`                             |
| todo / issue   | `incomplete`                                                                                         | `waiting`                                   |
| Others         | `complete` / `complete-with-findings`                                                                | Remains `review` (not closed automatically) |
| All            | `incomplete`, review failure, unsupported verdict                                                    | `waiting`                                   |
| All            | The verdict is completion, but the “Work content” table of the ticket does not match the actual work | `waiting`                                   |

When post-review is redone, the `result.md` of the previous unfinished post-review becomes `superseded`, and goes, together with uncommitted records, into the commit that records the redone post-review.

The check of the “Work content” table takes priority over the other rows for a completion verdict. When there is a row in which `_TODO_` remains, or a row whose status is not `done` and that has no reason in “Notes”, it is judged not to match the actual work.

For an item that changed `src/`, `tools/`, `package.json`, or the lock file of the SpecDojo package itself, the running parent process cannot reload the new runner code even after integration. In this case, even when the verdict is completion, it is not closed automatically and is left in `review`. Smoke test an actual `exec run` in a new process, and then have a human close it.

### 2.8. Resuming a register execution

For a run that stopped at parent validation or integration and became `waiting`, the saved `evidence.json` is also included in the wait commit at the integration destination together with the plan, result, and `pipeline-state.json`. This keeps pushes of other commits from being stopped by missing records while it is waiting. CI and push hooks check the location and completeness of the records with the same conditions of `exec validate --records-only`, and make a missing required record an error also after integration. Passing this check does not mean that the run is completed; judge the stage to resume from the state and evidence.

When a register execution was run in worktree mode as an executor/reporter pipeline, a run that stopped midway can be resumed from the stage where it stopped. Because a register execution has no exec events, resume it with `--resume` of `exec run --register`, not with `exec resume`.

```bash
specdojo exec run \
  --project <project-id> \
  --register <PJR-ID> \
  --worktree \
  --resume
```

The stage to resume is decided automatically from `pipeline-state.json` of the latest run remaining in the target worktree. The options to specify are the same for every stage.

| Stage to resume | Target state                                                     | What is executed                                                                        |
| --------------- | ---------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| `executor`      | executor is `running` / `rate_limited` / `blocked`               | Re-executes with a new checkpoint, using the same plan/result and the existing worktree |
| `reporter`      | executor is `succeeded`, reporter is unfinished                  | Starts only the reporter, and proceeds to integration after success                     |
| `integrate`     | executor and reporter are `succeeded`, integration is unfinished | Performs only the integration (see “Resuming only the integration stage”)               |

To have the executor fix a failure of parent validation or integration, specify `--resume-from executor` for a run that stopped at the reporter stage, or a run that stopped at the integration stage (commit, check, and merge) with no repository integrated. The work in the worktree and the plan/result are kept, and the executor is re-executed with a new checkpoint. A normal `--resume` continues to resume from the stage that the state shows.

```bash
specdojo exec run \
  --project <project-id> \
  --register <PJR-ID> \
  --worktree \
  --resume \
  --resume-from executor
```

To pass to the executor instructions for which the handoff alone is not enough (such as the order of fixing and the range that must not be touched), add `--resume-note <text>`. Without editing the plan by hand or rewriting it with a script, it inserts a section `## Resume instructions (<date and time>)` before the reference to the common conventions in the plan of the run and resumes the executor. When specified repeatedly, they are lined up in one section, and the added instructions and the date and time remain in `resume_notes` of `pipeline-state.json`. When it is not accompanied by `--resume-from executor`, or when the ID in `--register` is not exactly one, it stops with an error before starting.

```bash
specdojo exec run \
  --project <project-id> \
  --register <PJR-ID> \
  --worktree \
  --resume \
  --resume-from executor \
  --resume-note "Fix the document in done criterion 3 of the ticket first" \
  --resume-note "Do not change anything under src"
```

The prompt of a forced executor hands off the IDs and summaries of the failed parent validations in the saved evidence. When resuming the executor normally from a block by a protection mechanism, it hands off the saved block reason. A run without a worktree and a run that cannot be resumed are refused without changing the status of register or the existing work.

The process result of the executor is saved in `executor.log` and `evidence.json` before the validation of the parent runner starts, and the executor in `pipeline-state.json` is updated to `succeeded`. When the process is interrupted during parent validation, `--resume` reuses the saved executor evidence, executes the missing parent validations, and then proceeds to the reporter. When the executor remains `running` because of an interruption during agent execution, it does not discard the existing worktree including uncommitted work, and re-executes from the executor with the same plan/result as input. When `--executor-by` / `--reporter-by` is omitted, it takes over each agent recorded in the state.

Whichever stage is resumed, the runner merges the latest of the integration destination branch into the exec branch and worktree with a merge commit before parent validation or starting an agent. This reflects in the executor and parent validation at resumption the defects fixed at the integration destination while waiting, the protected settings that a human applied to the integration destination, and the ticket records that went into the dedicated branch. In resuming an integration that has been merged and has only the worktree removal remaining, it does not merge.

The merge proceeds in the following order.

1. In a project with the dedicated register branch (`sync`) enabled, it first merges the dedicated branch into the integration destination. Publishing the ticket at the integration stage also merges three-way based on the latest ticket.
2. It merges the integration destination. In a project with multiple repositories, the order is the integration destination of each product in the order of declaration (`integration_branch`, or the current branch if not specified), and finally the integration destination of the project. Products already integrated (`merged` / `unchanged`) in `integrate.repos` of `pipeline-state.json` are not merged, and no merge commit is created on the exec branch. With `--resume-from executor`, however, `unchanged` products are also brought up to date, because the executor may change them. When only the lines of the version of the source (`source_hash`) conflict, it recomputes them from the merged source and continues the merge (see “Merge in automatic execution” in the [[specdojo:exec-worktree-guide|exec worktree Operation Guide]] for the conditions).
3. It puts back the uncommitted changes of the worktree moved aside before the merge.
   - The work of the executor, including untracked files, is temporarily moved aside and put back without restoring the index. Even in the same file, if the hunks do not conflict, the changes of both the integration destination and the executor are kept.
   - The execution records of the run being resumed (the run directory and the plan and result) are excluded from what is moved aside and put back as they are.
   - For the ticket, it aligns the status fields with the integration destination, and then merges three-way with the ticket after the merge.
4. When new commits came in with the merge, it validates again even if the recorded parent validation succeeded (see “Resuming the reporter and parent validation” in the [[specdojo:exec-outcome-guide|exec Outcome Guide]] for the conditions). When parent validation fails in resuming the `integrate` stage, it returns to `waiting` without integrating.

In the following cases, it refuses the resumption without changing the status of register, and shows the reason.

- When `--resume-from executor` is specified for a run whose integration has succeeded, in which some repositories have been integrated, or whose exec branch has been merged. Continue the remaining integration with `--resume` without `--resume-from`.
- When `--resume-from executor` is specified for a run at the integration stage whose worktree is in the middle of a merge (because aborting it would lose staged changes). Resolve or commit the merge in the worktree, then resume again.
- When the dedicated branch or the integration destination cannot be merged.
- When the body overlaps between the uncommitted changes to the ticket and the ticket after the merge and they cannot be merged. It shows the ticket concerned.
- When committed changes conflicted, or a conflict occurred when putting back the work moved aside. It rolls back the merge commit for synchronization and puts the work of the executor back in the original worktree.
- When `git stash` saves nothing, such as when the uncommitted changes are only inside a submodule. The working tree and the stashes pushed by users or parallel runs are not touched. Commit or revert the changes in that submodule, then resume.

When an interrupted executor is re-executed, the runner checks whether the report after the resumption handled all the targets. This is the same when the executor stage is resumed from a rate limit, a crash, or a manual stop.

The user does the following two things.

- When the item returned to `waiting` because targets were missing, check the missing targets in `block_reason` and resume with `--worktree --resume --resume-from executor`. The worktree and uncommitted work are kept, so do not discard them with `--force-restart`.
- Delete a file that an earlier attempt created by mistake, such as a build product created in a wrong output destination, before resuming. No declaration is required for a deleted file.

The runner checks as follows.

- It adds to the prompt the changed paths that existed in the worktree before the resumption, and instructs the executor to check the whole plan and all `targets` without regarding the existing diff as evidence of completion.
- The executor evidence after the resumption has `target_coverage` for each target. The runner checks that, for a changed target, the repo-relative `path` actually exists in the accumulated worktree diff, and that a target that did not need a change has a concrete `reason`.
- If there is even one missing target, declaration of a change not in the diff, or declaration of no change without a reason, it treats the report of the executor as incomplete (`completion_status: incomplete`), makes the executor stage `blocked`, and does not proceed to the reporter or integration. The register item returns to `waiting`, and the missing targets and the resume command remain in `block_reason`.

The targets it checks are those declared in `targets` of the plan, if declared. When a plan derived from register does not declare `targets`, the runner decides the lower limit as follows.

- It compares before and after the start of the first executor, and records the files substantially changed in that attempt in `attempt_changes` of the evidence. At resumption, it uses the first recorded `attempt_changes` as the lower limit, and requires `changed`, or `unchanged` with a reason, for each path.
- Even when the same run is resumed repeatedly, it reads the first set again from the evidence of the earlier attempts moved aside (`evidence.attempt-<n>.json`).
- When a path of the lower limit is neither in the working tree nor in the accumulated worktree diff (the diff from the integration destination) at the time of resumption, it removes the path from the lower limit and leaves the removed path and the reason in `excluded_coverage_targets` of the evidence.
- The lower limit is incomplete, containing only the targets known up to the interruption, and is not the upper limit of the range of work. The executor rereads the whole plan, including what is outside the lower limit, and checks the necessary deliverables.
- When it could not save the evidence and record the lower limit, such as because the process was forcibly terminated, it applies the recheck of the whole plan by the prompt.

The runner copies the reason for a target accepted as not needing a change to “Handoff” of the result that the reporter generates. This way, the absence of a file diff is not silently treated as success, and the basis for judging that no change is needed is left in the completion record. In a normal new run, `target_coverage` is not required, to maintain compatibility with existing executors, and this additional guard is limited to resuming the executor after an interruption.

When `agent-config-write` or `agent-git-state-write` stopped the executor, the executor is recorded as `blocked`, in distinction from `failed`, which shows a normal implementation failure. After a human or the orchestrator applies the configuration change in the handoff to the integration destination, and the diff of protected targets and Git state changes derived from the agent are resolved from the worktree, run `--resume`. The runner merges the integration destination into the worktree and then resumes the executor with the existing work kept, so you do not need to merge by hand in the worktree. If the content of the protected target that a human applied to the integration destination is the same as the change of the agent remaining in the worktree, the synchronization resolves the diff on the agent side, and it is not blocked again because of that change. When the two differ and conflict in the same place, it rolls back the synchronization and refuses the resumption without changing the status of register, and keeps the content applied by the human at the integration destination and the content proposed by the agent in the worktree. When it is resumed with the diff of the protected target remaining and without applying the handoff, even if the executor completes, it is blocked again by the protection check before integration, and the worktree is kept.

The inputs for resuming the reporter stage are `pipeline-state.json` (the stage states and the plan / result references) and `evidence.json` (the changes, validation results, and final message of the executor). When `--reporter-by` is omitted, it takes over from the state the reporter agent used in that run. The conditions for running parent validation again follow “Resuming the reporter and parent validation” in the [[specdojo:exec-outcome-guide|exec Outcome Guide]]. After the resumption succeeds, on the same path as a normal execution, it proceeds through filling in the result and updating its status, committing the deliverables, merging into the integration branch, and `register review`.

When a change that is not to be committed, such as an addition that is not permitted, is found in the integration of register, it stops the commit and merge of the deliverables, sets the item to `waiting`, and keeps the worktree. It shows the number of uncommitted files, the paths of the first 3, and the location of `integrate.log` in the worktree in `block_reason`, and `uncommitted=<count>` in the final summary of the run. All the paths concerned remain in the log. Even when the deletion at the source of a move is permitted, the handling is the same if the destination is not permitted.

When the change is necessary, such as a move to a new top-level directory, check the log and the diff, and after the approval of the user, commit in the kept worktree with the target paths specified explicitly. The following is an example of a move from `<source>` to `<destination>`. Replace `<worktree-path>` with the location shown when it stopped.

```bash
git -C <worktree-path> status --short --untracked-files=all
git -C <worktree-path> diff -- <source>/
# Also check the content of the destination, and run this after obtaining the approval of the user
git -C <worktree-path> add -A -- <source>/ <destination>/
git -C <worktree-path> diff --cached --stat
git -C <worktree-path> commit -m "Archive documents approved by user"
```

After that, run the following from the worktree of the integration destination to resume only the integration stage and integrate the manual commit and the remaining deliverables. When they were unnecessary temporary files, remove only those in the worktree and then resume with the same command. Automatic permission of the new directory and discarding with `--force-restart` are not needed.

```bash
specdojo exec run --project <project-id> --register <PJR-ID> --worktree --resume
```

Even when the integration commit succeeds, if any of the files listed in commit-targets did not go into the commit, it stops the merge, sets the item to `waiting`, and keeps the worktree. The same applies when a commit hook (such as generation that rebuilds copies from the authoritative source) reverted the changes, all of them disappeared, and the commit became empty. It leaves in `block_reason` and `integrate.log` the files that did not go in and that a hook probably reverted them. A run whose commit-targets is empty (such as a run that only investigates) is success as before. When it stopped, the authoritative source must be fixed, not the copy, so do not resume only the integration stage; instruct the fix of the authoritative source with `--resume-note` and resume from the executor. If the authoritative source is a protected setting, a human or the orchestrator applies it to the authoritative source under approval.

When `repos` is declared in a project of `specdojo.config.json`, the integration stage integrates the product repositories in the order of declaration and finally the project repository, and records the state per repository (`pending` / `merged` / `unchanged` / `failed`) in `integrate.repos` of `pipeline-state.json`. If it fails midway, the integrated repositories are left as they are, the item is returned to `waiting`, and the worktrees of all repositories are kept. See “Resuming only the integration stage” for the behavior of the resumption, and “Failure and resumption of integrating multiple repositories” in the [[specdojo:multi-repository-guide|Multi-Repository Operation Guide]] for details of the order of integration and partial states.

The target of the resumption is the latest by the creation date and time in the run ID, chosen from the run directories of the plan, result, and state records on the integration branch and in the worktree. Even when records of the latest run are missing, it does not go back to an older run. A pipeline that stopped at preparing the worktree redoes the preparation from the `prepare` stage with the same run ID, and proceeds to executor → parent validation → reporter → integration. For an old run without a state record of the preparation stage, it restores from the preparation only when the unfinished plan/result are both present and there are no execution records of the executor and reporter.

The main conditions and handling at resumption are as follows. When it refuses the resumption, it outputs the reason and ends with exit code 1.

| Situation                                                                               | Handling                                                                                                                                                                                                            |
| --------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| There is no exec worktree of the item                                                   | If at the preparation stage, redoes the creation; otherwise, prompts for a normal re-execution                                                                                                                      |
| The worktree of a declared product repository is missing                                | If at the preparation stage, redoes the creation; otherwise, prompts for a normal re-execution                                                                                                                      |
| executor is `failed` (regardless of whether there is a record of the preparation stage) | Does not resume, and prompts for a normal re-execution (does not go back to an older run). A run in which the executor declared itself incomplete (`completion_status: incomplete`) resumes from the executor stage |
| There is no record of the preparation stage and executor is `pending`                   | Does not resume, and prompts for a normal re-execution (does not go back to an older run)                                                                                                                           |
| The preparation stage of the latest run is `running` / `failed`                         | Redoes the preparation (executor is `pending`, reporter is also not executed)                                                                                                                                       |
| The executor has not succeeded but the reporter is recorded as succeeded                | Shows the inconsistency of the records and stops, without integrating                                                                                                                                               |
| The executor of the latest run is `rate_limited` / `blocked`                            | Resumes from the executor stage of the existing worktree                                                                                                                                                            |
| `evidence.json` of a succeeded executor is missing or inconsistent                      | Refuses, because the records of the executor cannot be reused                                                                                                                                                       |
| The configured IDs of parent validation were changed or are missing                     | Re-executes parent validation with the current fixed allowlist and updates the evidence                                                                                                                             |
| The result cannot be restored from the worktree                                         | Refuses, because the inputs for the resumption are not complete                                                                                                                                                     |
| The resumed stage failed again                                                          | Returns to `waiting` while keeping the worktree and the work                                                                                                                                                        |

When you try to re-execute an item that has a resumable run without `--resume`, it is interrupted just before the worktree is discarded (protection so as not to lose unintegrated work). To discard it and start over from the beginning, specify `--force-restart` explicitly. When the worktree or exec branch of a run that cannot be resumed remains, its work is saved before the worktree is re-created (“Saving before discarding” in the [[specdojo:exec-worktree-guide|exec worktree Operation Guide]]). `--force-restart` does not save it.

`--force-restart` removes old runs of the same item with missing required records at the integration destination with a commit `exec(register <PJR-ID>): discard incomplete run records` before discarding the worktree. Also when only the plan, result, and pipeline-state were in the wait commit, this does not obstruct `exec validate --records-only` after re-creation. Complete past runs are kept, and earlier versions of the removed records remain in the Git history. When the records concerned have uncommitted changes at the integration destination, or when the commit of the deletion fails, it stops without discarding the worktree. The paths of the execution records to be discarded, such as evidence and logs that are only in the worktree, are listed in a warning before discarding. Perform the necessary investigation and moving aside first.

For an old run whose parent stopped midway and that was never committed, `plan.md`, `result.md` (`superseded`), and `pipeline-state.json` are made complete and committed at the checkpoint of the re-created run. The stage where it stopped is recorded as `failed`. When `plan.md` of the old run does not exist locally either, it shows the missing records in a warning and continues without including the records of that run in the commit.

```bash
# Discard everything including the work of the executor, and start over from plan generation
specdojo exec run --project <project-id> --register <PJR-ID> --worktree --force-restart \
  --executor-by <executor-nickname> --reporter-by <reporter-nickname>
```

### 2.9. Stopping a running automatic execution at a break

Perform work such as changing settings (such as `exec-defaults`), integrating a feature branch, or rebuilding dist after stopping a running `exec run --auto --loop`, `exec cycle`, or scheduled queue at a break. Stopping with SIGTERM cuts off the running task midway and requires a remedy with `exec resume`, so use `exec stop`.

```bash
# 1. Give the instruction to stop (--track for only a track, --queue for a scheduled queue)
specdojo exec stop --project prj-0001 --msg "Change exec-defaults"
# 2. Wait for the running tasks to end (the stop requests: line disappears, and the run exits with exit code 76)
specdojo exec status --project prj-0001
# 3. Do the work, and start the run again. A scheduled queue continues from the stopped stage with the same exec queue run
specdojo exec queue run nightly --project prj-0001
```

The run does not claim a new task, finishes the running tasks through integration and recording, and then exits. Before it exits, you can cancel with `exec stop --cancel`, and the run continues as is. See “exec stop” in the [[specdojo:command-reference-exec|CLI Command Reference (exec)]] for details of the targets of the instruction, the display, and the exit codes.

A `grade run` running on its own does not stop with an instruction for the whole project. Stop it with `exec stop --grade <run-id>` (if it is a stage of a scheduled queue, it stops with `--queue`). In both cases, it interrupts without waiting for the agent under evaluation to end, merges the part of the documents whose evaluation has finished, and exits with exit code 76. The results of the interrupted documents do not remain, and re-execution with the same `--run-id` evaluates the interrupted documents and the remaining documents. Ctrl-C (SIGINT) or SIGTERM also stops it in the same way. A second Ctrl-C or SIGTERM exits without waiting for the merge (except in the middle of the merge), but in that case too, re-execution with the same `--run-id` can merge and resume. See “grade” in the [[specdojo:command-reference-grade|CLI Command Reference (grade)]] for details.

## 3. Executing human tasks

A task with `execution: human` (such as finalize) does not start an agent. To force execution by an agent with `exec run` / `exec worktree agent`, specify the nickname of a registered agent explicitly in `--by`. A human uses the result as the entry point of the work, and performs the final check, correction, and finalization.

No plan is generated for a human task. When you claim the target task, `exec claim` scaffolds a result that has `execution: human`, `approach`, and `targets`. This result is the authoritative source for the work instructions and the confirmation record. See the [[specdojo:exec-human-finalize-recipe|Human Finalize Execution Recipe]] for the steps for finalizing, and the [[specdojo:exec-human-finalize-standard|Human Finalize Execution Standard]] for the common conventions.

State the scope of the finalization work explicitly with `approach`. `finalize` finalizes only the deliverable, and `bootstrap-finalize`, the counterpart of bootstrap, finalizes the deliverable and the kata (rulebook / recipe / sample / template) together. The confirmation checklist of done_criteria and the checklist of the targets to finalize are written into the result that claim scaffolds. Leave the record of confirmation and promotion in the checklists of this result.

Regardless of who executes it, record state events in order to reflect it in the progress (Ready, phase gate, and CPM).

```bash
# 1. Update Ready (a human plan is not generated)
specdojo exec refresh --project <project-id>

# 2. Claim and generate the result
specdojo exec claim \
  --project <project-id> \
  --task <task-id> \
  --by <actor> \
  --msg "finalize"

# 3. A human performs the final check and correction following the result, and updates status in the deliverable frontmatter to ready
#    Check the items of the confirmation checklist / targets to finalize in the result,
#    and enter the finalization decision (leave any reason for sending back or corrections in the remarks)

# 4. Record the completion
specdojo exec complete \
  --project <project-id> \
  --task <task-id> \
  --by <actor> \
  --msg "finalized"

# 5. Update the next Ready
specdojo exec refresh --project <project-id>
```

In `--by` of step 4, specify the person who finalized it. When you record it on their behalf in the name of an agent or a reserved actor, a reason in `--msg` is required, and a warning is output for an actor without the owner's role. See “Run” in the [[specdojo:command-reference-exec|CLI Command Reference (exec)]] for the conditions.

Only a human may promote the `status` of a deliverable to `ready`. In agent execution, a commit that promotes to `ready` is refused by the guard of exec.
