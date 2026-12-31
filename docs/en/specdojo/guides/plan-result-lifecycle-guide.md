---
specdojo:
  id: specdojo:plan-result-lifecycle-guide
  type: guide
  status: draft
  translated_from:
    locale: ja
    source_hash: 5c0ce5d9b0aa341a4dbb899f61414ab25dfd5393db2d598d7262873e65e7ec32
    date: "2026-12-31"
---

# plan/result Life Cycle Guide

This guide explains the generation, naming, re-execution, and archiving of the plans and results that `exec plan` / `exec run` / `exec claim` handle. See the [[specdojo:exec-operation-guide|exec Operation Guide]] for the steps for executing exec.

**Audience**

- Developers and execution managers who operate or maintain the generation, storage, and re-execution of exec plans and results

**What you will learn from this document**

- The roles, location, naming, resolution of a specified deliverable (“Resolving a deliverable specification”), generation rules, status, templates, archiving, and handling at re-execution of plans and results
- Checking the location of execution records (“Checking the location”), and migrating records when raising the version (“Migrating existing records”)
- The steps for removing the records of closed items from the tree, and how to read removed records (“Removing the records of closed items from the tree”)

**What to read next**

- See the [[specdojo:exec-operation-guide|exec Operation Guide]] for the execution steps, and the [[specdojo:ryu-guide|Ryu Guide]] for when to use which of the materials a plan refers to.

## 1. Basics of plan and result

This section shows the roles of plan and result, and the location of each.

### 1.1. Roles of plan and result

| File   | Role                                                                                                                      | When it is generated      |
| ------ | ------------------------------------------------------------------------------------------------------------------------- | ------------------------- |
| plan   | Work instructions passed to an agent                                                                                      | `exec plan` / `exec run`  |
| result | Record of the execution result. For human, the authoritative source for the work instructions and the confirmation record | `exec claim` / `exec run` |

Treat plans and results as normal files managed by git. They are not regenerated files such as those in `generated/`.

`targets` (the list of the target documents, in principle doc ids) is written into the frontmatter of the plan / result as a required item. In a normal task, the first entry is the doc id corresponding to the location of the target deliverable (`<local-id>` for a product document, `<project-id>:<local-id>` for a project document), and the entries after it are the doc ids of the kata to be changed or finalized according to `approach`. For an existing deliverable, `specdojo.id` in the frontmatter is the authoritative source; for a deliverable not yet created, the form of the ID is determined from the location resolved in the catalog. `bootstrap` / `bootstrap-finalize` include the rulebook / recipe / sample / template, and `<kind>-maintenance` includes the one target type; kata that cannot be resolved are not included. `cross-deliverable-dedup` and `cross-deliverable-check` list only the several deliverables corresponding to `target_local_ids` of the schedule, and do not include kata as targets of change. `cross-deliverable-check` run from the register lists the two or more documents written in `targets` of the ticket. Doc ids can be resolved to paths with the doc-index (`index lookup`). A deliverable of a repository declared in `repos` (whose path in the catalog is `<repo>:<path>`) is written as `<repo>:<path>` instead of a doc id. `<path>` is relative to the root of that repository. Because the plan is authoritative for agent and the result is authoritative for human, the target documents can be obtained mechanically without depending on the schedule or on file naming conventions.

The body of an edit plan of `bootstrap` and `<kind>-maintenance` states, in addition to the path of the deliverable, the repo-relative paths and states of the kata resolved from the declarations in the rulebook frontmatter. The state is one of three values: `existing`, in which an existing document is edited; `missing`, in which a document is newly created at the declared path; and `unresolved`, in which the path cannot be resolved from the declaration and the premises need to be confirmed. When it is `unresolved`, do not guess the target from the naming rules.

### 1.2. Location

One execution is put together in `execution/runs/<origin>/<item ID>/<run ID>/`. `src/shared/run-records.ts` is the authoritative source for how the location is determined.

```text
execution/
  runs/<origin>/<item ID>/<run ID>/
    plan.md
    result.md
    evidence.json
    pipeline-state.json
    executor.log
    reporter-attempt-<n>.stdout.log
    reporter-attempt-<n>.stderr.log
```

The notation of a name is determined by what it is the name of.

- The file name of a document matches the id of the document (kebab-case in lowercase).
- The directory names and file names of execution records match the notation of the identifier they represent. An item ID is as written (`PJR-ZXC8`, `T-...`, `job-...`), and a time is in the ISO 8601 basic format (`20261206T064502Z`). They are not changed to lowercase.

Logs are saved according to the stages that were executed, and the logs of parent validation and integration are also placed in the same directory. Logs (`*.log`) and metrics (`parent-validation-metrics.jsonl`) do not go into commits and remain only in the environment where the run was executed. Before a worktree is removed, they are copied to the same place in the integration destination. The only reporter logs are `reporter-attempt-<n>.stdout.log` and `reporter-attempt-<n>.stderr.log` for each failed format attempt; the logs of a successful reporter are not kept. A human execution has only the result. The storage location does not change on completion. The versions of the common conventions are kept in `execution/conventions/`, and the evaluation record of each deliverable in `execution/grade/results/`. The JSON of the state of a Job is placed in `job-run.json` in the directory of the run (see “List of record locations and names”).

### 1.3. Checking the location

`exec validate` checks the location of execution records together with the schedule and events, and reports missing records with `WARN:`. If records are only missing, the exit code is 0. To check only the records without examining the schedule, such as in CI, and make missing records an error as well, use the following. In addition to the location of execution records, `--records-only` also checks the schema, location, and file names of exec events.

```bash
specdojo exec validate --project <project-id> --records-only
```

The following records are not made an error or warning in either the normal check or `--records-only`.

- Before the introduction of evidence: a run that has both `plan.md` and `result.md`, and has neither `pipeline-state.json` nor `evidence.json`.
- An earlier attempt whose plan and result were consolidated by the migration: a run that has `pipeline-state.json` and `evidence.json`, lacks both the plan and the result, and for which another run of the same origin and item has a pair of plan and result.
- An old Job run whose attempt records are in another directory: a run under `runs/job/` that has only `job-run.json`, in which any of `plan_ref`, `result_ref`, and `attempts[].result_ref` points to an existing file in another run of the same Job. Before PJR-NKM7, the run directory was separate for each attempt, so moving the JSON of the state produces this form. Because the JSON of the state is looked up from the run ID, it is not moved to the directory of the attempt.
- A run that stopped and was not integrated: a run that has `plan.md`, `result.md`, and `pipeline-state.json`, lacks `evidence.json`, and in whose `pipeline-state.json` some stage is `blocked` or `failed` and no stage is `running`. When the state cannot be read or its form is different, the run is not excluded.
- A run that has not started: a run that has only the `plan.md` created by `exec plan`, with `run_state: not_started` in its frontmatter. `exec plan` adds this mark, and it is removed when a run starts from the plan (when the result is created). Plans created by `exec run` do not have it.
- A run of which only the logs remain on this machine: a run whose directory has nothing but logs and metrics, such as logs copied from a discarded worktree or logs of a run whose records have not been merged.
- The old location: under `execution/exec/plans/`, `results/`, and `evidence/`. These are excluded from the targets of the check even when evidence or a paired record is missing.

In addition, a result that states `execution: human` is regarded as normal on its own. Any other run that lacks `plan.md`, `result.md`, or `evidence.json` is reported normally as a warning, and with `--records-only` as `ERROR:` with exit code 1. This includes a run in which `exec run` stopped while starting and left only the plan, and an interrupted run. Logs and checkpoints are optional records according to the stages executed, and attempts moved aside can also be kept in the same run.

For the location of execution records, everything other than missing records of a run is handled the same in both modes. Only `--records-only` checks the schema, location, and file names of exec events.

- What is made an error: plans, results, evidence, checkpoints, and logs outside a run, except for the exceptions above, and an invalid origin or depth.
- What is excluded from the check as an independent format: `exec/events/` and `exec/trials/`, the versions of the conventions, `grade/results/` and `grade/generated/`, the job states in the old location (`jobs/runs/`), the seeds of Job checkpoints (`jobs/seeds/`), generated files, the failure records of routines, and the stop records. `job-run.json` in the directory of a run is not excluded, and is handled as a normal file in the run.
- lock: It is checked with `git check-ignore`, and exit code 1 is returned when there is a runtime lock that is tracked or not ignored, and when this cannot be checked with Git. The old `routines/.locks/` in the configured routine directory is also checked. A lock directory without files is out of scope.

The check does not rewrite records and does not generate missing files. When using `--records-only` in CI, target a revision in which the executions have ended and the records are complete.

Interrupted runs and empty directories may remain in the working tree, so the check before a push targets the tree of a commit. With `--commit <rev>`, it writes the tree of `<rev>` out to a temporary directory and runs the same check, and uncommitted records are not targets. The pre-push hook (`tools/check-run-record-layout-push.mjs`) checks the tip commit of each ref to be pushed in this form, and stops before the push the same missing records as Check execution record layout in CI.

```bash
specdojo exec validate --project <project-id> --records-only --commit <rev>
```

The prior validation of `exec run` and `exec cycle` examines only the schedule and events with `exec validate --schedule-only`. Runs being generated or interrupted, and runtime locks being held, do not obstruct execution or resumption. `--schedule-only` and `--records-only` cannot be used together.

### 1.4. List of record locations and names

Records outside runs are also placed by the same rule as execution records (`<UTC>-<random number>` under a directory for each item, with the time in the ISO 8601 basic format down to the second and the random number in 8 hexadecimal digits). `<random number>` is in the position that corresponds to `<identifier>` of a run ID. Only in the run ID of a Job, `<identifier>` is not a random number but the first 12 digits of the SHA-256 of the idempotency key. The locations are relative to `execution/`.

| Record                       | Location and form of the name                                    | Content                                                                                                                                                | Old location (still read)                                                                  |
| ---------------------------- | ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------ |
| State of a Job               | `runs/job/<Job definition ID>/<UTC>-<identifier>/job-run.json`   | State, attempts, and checkpoint of the run (schema of `job-run`)                                                                                       | `jobs/runs/<run ID>.json`. For a run that is there, the continuation is also written there |
| Morning report               | `reports/<type>/<type>-<UTC>.md`                                 | Document. The id of a newly written one is `<project>:<type>-report-<UTC in lowercase>`. The id of a moved record keeps its value from before the move | With milliseconds (`...T142811594Z`), and date only (`...-20261206`)                       |
| Morning report of watch-scan | `reports/watch-scan/watch-scan-<UTC of the start of the day>.md` | One per day, in the time zone of the register dates, is rewritten                                                                                      | `watch-scan-<YYYYMMDD>.md`                                                                 |
| Failure of a routine         | `routines/failures/<routine-id>/<UTC>-<random number>.json`      | History of failed times. `run_id` is the same as the file name                                                                                         | `<routine-id>/<UUID>.json`                                                                 |
| Stop record                  | `exec/stops/<target>/<UTC>-<random number>.json`                 | Target, reason, and stop time of `exec stop`                                                                                                           | `exec/stops/<UTC>-<target>.json`                                                           |
| Event of the watch           | `watch/events/<UTC>-<random number>[-<sequence number>].json`    | One event (such as `stalled`, `cleared`, and `paused`)                                                                                                 | `watch/watch-events.jsonl` (appended one per line)                                         |
| Confirmation of kata         | `kata/confirmations/<UTC>-<random number>.json`                  | Person, time, basis, and files confirmed with `kata confirm`                                                                                           | None                                                                                       |
| Exec queue                   | `queues/<queue ID>.json`                                         | Stages and state of the queue                                                                                                                          | IDs from before the naming of IDs are also used as they are                                |

- `<target>` is `project`, `track-<name>`, `queue-<ID>`, or `grade-<run ID>`.
- The sequence number of a watch event is the order of writing within the same second (the first has none, and from the second it is `-2`, `-3`, ...). When reading, they are lined up in the order of time, sequence number, and random number, and the lines of the old `watch-events.jsonl` are read before them. `exec watch` remembers the files that existed when it started waiting and the end of the old record, and returns only the events added after that.
- Make the ID of a new queue `<YYYYMMDD>-<topic>` (e.g. `20261206-night-grade`). `exec queue add` creates the queue even with an ID that does not match the form, and suggests on standard error an ID with the date at the beginning. Do not change the IDs of existing queues.
- Records in the old locations can be read without moving them. To move them, use `migrate-records.js`, the single entry point in “Migrating existing records”.

The following records do not follow the rule of time and random number, because one record per target is rewritten, or the name is decided from the content.

| Record                             | Location and form of the name                                                                    | Content                                                                                             |
| ---------------------------------- | ------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------- |
| Version of the common conventions  | `conventions/<SHA-256>.txt`                                                                      | Body of the expanded common conventions. The name is the SHA-256 of the body (see “plan templates”) |
| Diagnosis of the watch             | `watch/diagnoses/<SHA-256 of the stall key>[.retry].json`                                        | State and proposal of the diagnosis of one stall. A re-diagnosis is a separate file with `.retry`   |
| Details of the grade done criteria | `grade/criteria/<document name>-<first 10 digits of the SHA-256 of the path>-done-criteria.yaml` | Judgment of the done criteria of each deliverable. Overwritten at every re-evaluation               |
| State of the grade pipeline        | `grade/pipeline/<document name>-<first 12 digits of the SHA-256 of the path>.json`               | State for resuming the grade of each deliverable                                                    |
| Seed of a Job checkpoint           | `jobs/seeds/<Job definition ID>-<UTC (down to milliseconds)>.json`                               | Checkpoint recorded by a human. Used in the same way as the checkpoint of a successful run          |

- `<document name>` is the file name of the document without its extension. For the state of the grade pipeline, characters other than alphanumerics, `.`, `_`, and `-` are changed to `-`; for the details of the grade done criteria, it is changed to lowercase, and characters other than alphanumerics and `-` are changed to `-`. The path is relative to the root of the repository. When a document is moved, the name also changes, so the next evaluation deletes the record for the previous place (see “When the location of a document has changed” in the [[specdojo:command-reference-grade]]).
- The seeds of Job checkpoints are read in the order of their names. They keep their old names and are not moved.

### 1.5. exec events

exec events are also, like runs, lined up by time and random number under the directory of the item (PJR-G2CC). The location is `exec/events/<task ID>/<UTC>-<8-digit random number>[-<sequence number>].json`, and `by` and `type` are held only in the content of the file. All the events of one task can be found in `exec/events/<task ID>/`.

The earlier `exec/events/<UTC>_<by>_<task ID>_<type>_<random number>.json` can also be read as is, and can be moved to the new location through the single entry point in “Migrating existing records”. The [[specdojo:record-event-versioning-guide|Record Event Versioning and Migration Guide]] is the authoritative source for the naming rules, how to look up the events of each task, and the steps for moving them.

### 1.6. Markers for paths in records

In the records that the runner writes under `execution/` (such as `evidence*.json`, each log, `pipeline-state.json`, `job-run.json`, `exec/events/`, `exec/trials/`, and the events and diagnoses in `watch/`), it does not write absolute paths of the PC. Before writing, it replaces the following roots with markers.

| Marker          | Root to be replaced                                                               |
| --------------- | --------------------------------------------------------------------------------- |
| `<worktree>`    | Root of the task worktree (the worktree of each trial in `exec trial`)            |
| `<repo>`        | Root of the main working tree (this is also the place of work of an in-place run) |
| `<repo:<name>>` | Each repository in `repos` (the main checkout and the task worktree)              |
| `<specdojo>`    | Root of the package of the running SpecDojo                                       |
| `~`             | Home of the user                                                                  |

- The replacement works both on paths in the text of the output of tools (such as the output of lint, vitest, and schema checks in parent validation) and of agents, and on values in JSON (such as `worktree`, `cwd`, and `command`). Longer roots are replaced first, so a worktree under the home becomes `<worktree>`. Windows roots are replaced regardless of the separator (`\`, `/`) and of uppercase or lowercase.
- As with the masking of keys, the replacement is done before truncation. No fragments of absolute paths remain because of truncation.
- Values that are read back (`limit_worktree`, the commands and inputs in `job-run.json`, and the trial worktrees in `exec/trials/`) are saved with the markers as they are, and resolved to paths of the current PC when read. Absolute paths written before the markers were introduced can also be read as they are.
- Existing records are not rewritten. The behavior does not differ depending on whether it is inside a devcontainer.
- The bodies of plans, results, and tickets that people and agents write are not replaced. The commands, inputs, and target paths in the plan of a Job, which the runner generates, are written with markers.
- Because the markers contain angle brackets in Markdown, they are escaped as `&lt;` and `&gt;` when rendered in the result.

## 2. Naming rules

### 2.1. Origin and item ID

| Origin     | Item ID                       |
| ---------- | ----------------------------- |
| `register` | Register item ID (`PJR-XXXX`) |
| `schedule` | Task ID (`T-...`)             |
| `job`      | Job definition ID (`job-...`) |

A review is a separate run under the original item. `specdojo.id` in the frontmatter is the authoritative source for the document IDs of the plan and result, and they do not change when the files are moved.

### 2.2. run ID

For every origin, a run ID is `<item ID>-<UTC>-<identifier>`.

| Origin     | Example of a run ID                                           | `<UTC>`                             | `<identifier>`                                                           |
| ---------- | ------------------------------------------------------------- | ----------------------------------- | ------------------------------------------------------------------------ |
| `register` | `PJR-ZXC8-20261130T134900Z-6fa94ebb`                          | Time of assignment                  | 4-byte random number (8 hexadecimal digits)                              |
| `schedule` | `T-TEST-doc-010-20261130T134900Z-6fa94ebb`                    | Time of assignment                  | 4-byte random number (8 hexadecimal digits)                              |
| `job`      | `job-nightly-integration-tests-20261205T190000Z-21cc17f82b57` | Scheduled time (down to the second) | First 12 digits of the SHA-256 of the idempotency key (no random number) |

When a random number is duplicated within the same process, a sequence number is added. A Job without a scheduled time leaves the time it was first started in the JSON of the Job state (`scheduled_at` in `job-run.json`), and returns to the same run ID when it is continued with the same idempotency key. A review run of a Job has `-review` appended to the original run ID, and a review run after the integration of register has `-post-review`.

The document ID of a plan or result is `<project-id>:<prefix>-<run ID in lowercase>`. The prefix is determined by the kind and `mode`.

| `mode`   | plan  | result |
| -------- | ----- | ------ |
| `edit`   | `xep` | `xer`  |
| `review` | `xrp` | `xrr`  |

The directory name of a run (the `<run ID>` level in the location) is `<UTC>-<identifier>`, which is the run ID without the item ID at the beginning (e.g. `runs/register/PJR-ZXC8/20261130T134900Z-6fa94ebb/`, `runs/job/job-nightly-integration-tests/20261205T190000Z-21cc17f82b57/`). The item ID is not repeated because the parent directory holds it. A run ID that does not begin with the item ID, and a run ID whose remainder after the item ID is not in the form `<UTC>-<identifier>` (including a sequence number and `-review` of a Job), is used as the directory name as is. A review run after the integration of register falls under this, and the run ID including the item ID becomes the directory name (e.g. `runs/register/PJR-ZXC8/PJR-ZXC8-20261130T134900Z-6fa94ebb-post-review/`). `run_id` in the state and evidence remains the run ID including the item ID; to restore the run ID from the directory, `run_id` in `pipeline-state.json` of the run is used if it exists, and otherwise the item ID in the parent directory is added.

For a run with a fixed name whose run ID is the same as the item ID, the directory name is `fixed` (e.g. `runs/schedule/<task ID>/fixed/result.md`; PJR-XSZY). Because the task ID is not repeated, even a long task ID fits within the guideline for the length of the location. The `<run ID in lowercase>` part of the document ID is the task ID in lowercase. The records that go into `fixed` are as follows.

- The plan that `exec plan --task` creates. Running it again overwrites the same `plan.md`. The result of `exec claim` that points to this plan and the records of `exec run --plan` also go into the same run.
- The result that `exec claim` creates for a task with `execution: human` or a task without a plan. Claiming it again reuses the same result.

An old run in `<item ID>/<item ID>/` is used as is if there is no `fixed`, and can be moved to `fixed` with `exec shorten-run-dirs`. When the path of the result to be created exceeds the guideline, claim stops with exit code 1 without writing any events or records.

Records from before this rule can be read with their old run IDs. The lowercase `pjr-xxxx-<UTC>-<identifier>` of register is not moved, and is handled in the same way as current records in resumption, watch, dashboard, and `exec validate --records-only`. A `JBR-<slug>-<hash>` run of a Job (`runs/job/JBR-.../JBR-.../` and `attempt-<n>/`) can be continued in its original location until it is moved, and can be moved to the new location through the single entry point in “Migrating existing records”.

The guideline for the length of a location is **within 160 characters** from the root of the repository. Of the 259 characters of Windows excluding the terminator, 99 characters are left for the clone destination and the root of the exec worktree. For example, if the user name is 10 characters, the app name is `specdojo` (8 characters), the project is `prj-0001`, and task IDs are at most 28 characters, then `C:\Users\<name>\workspaces\specdojo-workspace\specdojo\` is 59 characters and `C:\Users\<name>\workspaces\specdojo-workspace\worktrees\prj-0001-<task>\` is 98 characters, so even the longest is `98 + 160 = 258` characters. When you use longer names, a deeper location, or worktrees of several repositories, make the location of the clone destination and the worktrees shallower according to the actual length of the root. `<UTC>` and `<identifier>` of the run ID and the file names of the logs are kept.

`exec validate` and `exec validate --records-only` check this guideline for the files in `runs/` and `exec/events/`, and report any excess with `[path-too-long]` and exit code 1. `--commit <rev>` also checks the same relative paths. Shorten a long new ID of the schedule by the rules in the [[specdojo:schedule-design-guide|Schedule Design Guide]].

Records from before 2026-12-01 00:00:00 UTC are excluded from the check of path length in order to preserve their IDs and references. The checks of location and missing records continue. The date and time of a record is determined by the following, and if it is unknown, the record is not excluded.

- run: The date in the directory name (including the old format with milliseconds). For runs without a date, such as human and job runs, `started_at` in `result.md`.
- Event: The date at the beginning of the file name.

You can check the number of excluded files in the output of `exec shorten-run-dirs --dry-run` (see “Directory names of runs and Job runs”). Long paths from the past remain, so when handling them on Windows, also check the settings for long paths in “Windows (Git Bash)” in the [[specdojo:environment-setup-guide|Environment Setup Guide]].

A run directory that repeats the item ID, created before the directory names were shortened (`<item ID>-<UTC>-<identifier>/`), can also be read as is. If there is no short directory for the same run ID and there is a directory with the old name, resumption, integration, and checks all use the directory with the old name.

The file names of the plan and result are `plan.md` and `result.md`, respectively. A new execution of the same task is saved in a separate run. In a resumption of the same run, the storage location is kept, and the state, evidence, and logs from before the executor is redone are moved aside to `*.attempt-N.*`.

The originals of the state and evidence are also kept, and the logs are moved to the destination of the files moved aside. `log_refs` in the evidence moved aside also point there. Logs referenced by carried-over evidence are also kept under their original names. In a resumption from the reporter, the attempt of the executor is not moved aside, and the evidence and logs are used as they are.

## 3. Resolving a deliverable specification

`--deliverable <local_id>` searches the whole deliverable catalog for the `local_id`.

| Number of matches | Behavior                                                         |
| ----------------- | ---------------------------------------------------------------- |
| 0                 | Error                                                            |
| 1                 | Targets that deliverable                                         |
| 2 or more         | Makes it an error, and prompts you to make the `local_id` unique |

It does not perform prefix matching or an implicit choice of domain. Make `local_id` unique in the whole project.

## 4. Migrating existing records

This section shows the steps for migrating records when raising the version has changed their locations or names, and how each stage is handled.

### 4.1. Entry point and steps for migration

When raising the version has changed the locations or names of records, run `dist/migrations/migrate-records.js` of the specdojo installed with npm in the target repository (PJR-0E58). It is not a subcommand of the CLI. The project is chosen in the order of `--project`, `SPECDOJO_PROJECT`, the name of the current branch, `current_project` in the settings, and the first project in the settings, and `.env` is not read.

```bash
node node_modules/specdojo/dist/migrations/migrate-records.js --project <project-id> --dry-run
node node_modules/specdojo/dist/migrations/migrate-records.js --project <project-id>
```

The entry point runs the following stages in a fixed order. Each stage gives the same result no matter how many times it is run, and a stage that has finished moving does nothing.

| Stage             | What it moves                                                                                                | Details of the stage                                                                                 |
| ----------------- | ------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------- |
| `run-records`     | The old `exec/plans`, `results`, and `evidence` to `runs/`                                                   | “Migrating from `exec/plans`, `results`, and `evidence`”                                             |
| `run-dirs`        | Run directories that repeat the item ID, runs named with the item ID as is (to `fixed`), and `JBR-` Job runs | “Directory names of runs and Job runs”                                                               |
| `item-named-runs` | None (because the earlier `run-dirs` stage moves runs named with the item ID as is to `fixed`)               | “Runs named with the item ID as is”                                                                  |
| `events`          | Events directly under `exec/events/` to the directories of the tasks                                         | [[specdojo:record-event-versioning-guide\|Record Event Versioning and Migration Guide]]              |
| `record-layout`   | States of Jobs, morning reports, failures of routines, stop records, and events of the watch                 | “Migrating record locations and names”                                                               |
| `trial-records`   | Comparison records in `exec/trials/<comparison>/` to `exec/trials/<item ID>/<UTC>-<random number>/`          | “Comparing agents with the same plan” in the [[specdojo:exec-operation-guide\|exec Operation Guide]] |

1. Align the specdojo CLI of everyone who handles the same project (people, CI, and other clones) to the same version. An old CLI treats the names of the moved events as `[event-filename]` in `exec validate --records-only`.
2. Stop `exec run`, `exec queue`, and the watch (`orchestrator watch-scan`) of the target project, and clean up the remaining exec worktrees with `exec worktree remove`. Make sure the source files are tracked by Git, and save any diffs of work in progress first.
3. In `stages` of the JSON of `--dry-run`, check for each stage `moves` (source and destination), `updates` (files whose content is rewritten), `missing` (files left in the original location because one or both of the plan and result are missing, and the reason), and `skipped` (records that cannot be moved, and the reason). Because each stage makes its estimate from the current working tree, the counts of later stages change when an earlier stage moves something (this appears in `notes`).
4. Remove `--dry-run` and run it. It moves each stage and goes as far as staging, without committing. The `run-dirs` and `item-named-runs` stages rename in the working tree, and then stage the moves and rewrites of files tracked by Git (logs excluded by `.gitignore` are only moved).
5. If a stage fails, it stops there. The stage where it stopped and the reason appear in `failed` of the JSON and in standard error (`blocked: stage <stage> failed: ...`), and the exit code is 1. The moves of the earlier stages remain staged, so clear the cause and run the same command again.
6. Run `--dry-run` once more, and confirm that `moves` and `updates` are empty in every stage and that `specdojo exec validate --project <project-id> --records-only` passes. Confirm with `git status --porcelain` that no state remains whose second character is not blank, and then commit.

The tools for each stage (`migrate-run-records.js`, `exec shorten-run-dirs`, `exec move-events`, `migrate-record-layout.js`, and `migrate-trial-records.js`) are also kept, and can be used to reexamine only one stage. The `item-named-runs` stage is run only by the entry point. For the migration when raising the version, use the entry point in order to keep the order of the stages.

### 4.2. Directory names of runs and Job runs

The `run-dirs` stage (`exec shorten-run-dirs`) moves run directories that repeat the item ID to short names. The CLI can read them without moving them, but if the paths remain long, cloning may not be possible on Windows. `exec shorten-run-dirs --dry-run`, which runs only the stage, shows the number of runs to move, the runs to skip, the number of records to rewrite, and from how many to how many characters the longest path under runs shrinks.

```text
[dry-run] run directories: <count> moved, <count> skipped; reference files updated: <count>
files under runs/: <count>; over 160 characters: <count before moving> -> <count after moving>
runs/ and exec/events/ path budget (before moves): <count> files; <count> errors; <count> historical over-budget files excluded
empty run directories left in place: <count>
sync branch files left unchanged (legacy references are read through): <count>
longest path: <characters before moving> -> <characters after moving> characters
  <longest path after moving>
skipped: <path of the run> (<reason>)
```

- When only the stage is run, it only renames in the working tree and does not change the Git index. The user performs the staging and commit. When run from the entry point, the entry point stages.
- Because it is a rename, files not managed by git (such as logs excluded by `.gitignore`) also move together with the run.
- It rewrites to the new names the references to `runs/<origin>/<item ID>/<run>` in `*.json`, `*.jsonl`, `*.md`, `*.yaml`, and `*.yml` under execution. It does not change the bodies of logs (`*.log`) or descriptions outside execution (such as tickets).
- It skips the runs of an item for which an exec worktree in progress remains, and runs whose destination already exists, and outputs the reason in `skipped:`. Do not run it while a run is being executed; clean up the worktree and then run it again.
- A run directory without files (the remains of a run that stopped midway) is not moved, and the count is output in `empty run directories left in place:`. `exec validate --records-only` treats an empty directory as an error of missing records, so confirm that it has no content, delete it, and then run the check.
- For an old run of a Job (`JBR-...`, `JBR-...-review`, and `attempt-<n>` under `runs/job/JBR-<slug>-<hash>/`), it derives the new run ID from `job_id` and `scheduled_at` in `jobs/runs/JBR-....json`, moves the run to `runs/job/<Job definition ID>/<UTC>-<identifier>[-review]/`, and renames the JSON of the state to the name of the new run ID as well. The ID items of the records, such as `id`, `task_id`, and `run_id`, are also rewritten to the new run ID, while the executed commands and the bodies of logs are not changed. A run whose state JSON cannot be read is left in place, with the reason output in `skipped:`. Also after the move, references to the old location that remain in events and elsewhere are read as the new location.
- From the second time on, there is nothing to move, and nothing is rewritten.

### 4.3. Runs named with the item ID as is

The `item-named-runs` stage (PJR-0E58) moves an old run of the schedule whose run ID is the same as the task ID (`runs/schedule/<task ID>/<task ID>/`) to `<UTC>-<identifier>`. It has nothing to move in the current entry point (see the table of stages in “Entry point and steps for migration”). Runs that this stage has already moved can be read with names that follow the rules below.

- For the time, `started_at` in `result.md` (or `completed_at` if it is absent) is converted to UTC in seconds. The identifier is the first 8 digits of the SHA-256 of the old name. Because neither a random number nor the clock is used, the name is the same in `--dry-run` and the actual run, no matter how many times it is run.
- The targets are the origins `register` and `schedule`. The `run-dirs` stage handles Job runs.
- The rewriting of references, the staging, the runs to skip (an exec worktree in progress, or a destination that already exists), and the handling of the range of the dedicated branches are the same as in the `run-dirs` stage. A run that has no `result.md` or whose time cannot be read is left in place, with the reason output in `skipped`.
- Paths with the old name (such as references that remain in events) are read as the destination. Reads that use the task ID as the run ID (such as `taskRecordPaths`) also return the destination.

### 4.4. Projects with dedicated branches enabled

In a project with the dedicated branches of the register (`sync`) enabled, changing files in the range of the dedicated branches (the exec events in `execution/exec/events/`) on the integration branch makes `register-branch-guard` stop the commit. For this reason, the entry point divides the stages by the current branch (PJR-0E58).

- On the integration branch (such as `project/<project-id>/develop`), it runs the stages other than `events`. If there is something to move in the `events` stage, it outputs the remaining moves in `moves`, and the name of the dedicated branch of events and the steps (`steps`) in `deferred`.
- In the worktree of the dedicated branch of events, it moves and stages only the `events` stage, and for the other stages it points to the integration branch in `deferred`.
- The `run-dirs` stage does not rewrite the references in events, and outputs the count in `sync branch files left unchanged` of `notes`. References to old locations that remain in events (such as `pipeline_state_ref` and `evidence_ref`) are read as the new locations, so resumption of `exec run`, `exec status`, and `exec watch` can read them both before and after the move.

The steps are as follows.

1. Confirm that no `exec run`, `exec cycle`, or exec queue is running, and clean up the remaining exec worktrees. Also keep stopped any runs that write events to the worktree of the dedicated branch.
2. Run `--dry-run` on the integration branch, and check the count of each stage and the steps in `deferred` of the `events` stage. Perform the actual run, commit, and push.
3. In the worktree of the dedicated branch of events, run it by pointing to the path of the entry point on the integration branch (e.g. `node <working tree of the integration branch>/node_modules/specdojo/dist/migrations/migrate-records.js --project <project-id>`). The steps in `deferred` show that path. Look for the worktree with `git worktree list`; if there is none, prepare it with `specdojo register branch-refresh --project <project-id> --sync exec-events`.
4. Commit in that worktree, and send it with `specdojo register branch-push --project <project-id> --sync exec-events`. Run `specdojo register branch-merge --project <project-id>` on the integration branch to merge it.
5. On the integration branch, run `specdojo exec validate --project <project-id> --records-only` and `--dry-run` once more, and confirm that there are 0 items to move and no stage is in `deferred`.

Instead of step 3, running `specdojo exec move-events --project <project-id>` on the integration branch also moves and stages in the worktree of the dedicated branch. When there is no worktree or a rebase is stopped, it stops with exit code 1 without moving anything. See “Moving from the old location” in the [[specdojo:record-event-versioning-guide|Record Event Versioning and Migration Guide]] for details.

### 4.5. Migrating from `exec/plans`, `results`, and `evidence`

Records in the old location that precedes the location that repeats the item ID (`exec/plans/`, `exec/results/`, and `exec/evidence/`) are not used in the normal search of the CLI. The migration command `exec migrate-records` was removed in 0.10.0. The constraints when they are not moved are as follows.

- `exec run --register ... --resume` and the executor resumption of the schedule take the checkpoints in `runs/` as candidates, so they do not find runs in the old `exec/evidence/`. The normal execution and integration resumption of the schedule do not refer to the old location in the normal search for plans and results either. There are paths that read explicit path references in saved events and checkpoints, but this is not a compatibility function that searches the old location automatically.
- The list of execution records and the counts of plans and results in `specdojo build --only dashboard` do not include records in the old location. `exec archive` and obtaining a plan or result from a task ID also search only `runs/`.
- `specdojo build --only register` creates derived views from tickets and events, and does not search for old records or migrate links. Existing links in tickets can be used as long as the original files remain, but success of the check does not mean that they are filled in or updated.

To return them to the targets of reading, move them to `runs/` with the `run-records` stage (`dist/migrations/migrate-run-records.js`). The handling of the stage is as follows.

- The stage fails and stops if there is a collision at the destination, a worktree of a target, a Git index that cannot be written, an untracked migration source, or a record that cannot be judged (`skipped`). If there is `skipped`, check the inconsistency of the name, frontmatter, and checkpoint, and try again.
- After a prior check of the whole, it moves the records to `runs/<origin>/<item>/<run>/` with `git mv`, and also stages with `git add` the files whose references were rewritten. The run name is the same short name as in SpecDojo itself. For a plan/result, explicit references in checkpoints take priority; a shared pair is assigned to the newest checkpoint, and the evidence of older checkpoints of the same pair is moved as separate runs. For a pair that cannot be tied uniquely, the stem of the original file name is kept as the run name.
- You can also check the moved records in the list of execution records of `specdojo build --only dashboard --project <project-id>`.

It rewrites to the destinations the reference fields in JSON, `path` in `log_refs`, the references in the frontmatter of the plan/result, and the references of job runs. The old relative links to the common conventions are also adjusted to the destination. It does not rewrite IDs, bodies, logs, `changes[].path` in the change history, exec events, or existing links in the register. Fix the existing links you need when you check the diff.

`missing` contains pairs whose item and run were determined but whose plan or result is missing, and groups of only evidence that is not tied to any complete pair (e.g. a run with only `integrate.log`; its `missing` is `plan-and-result`). This is because moving a group of only evidence to `runs/` would make `exec validate --records-only` stop on the missing plan, result, and evidence (PJR-0E58). Files that belong to `missing` (the remaining plan or result, and the evidence tied to it) are excluded from `moves` and `updates` and left in the old location. `missing` of the JSON outputs `stem`, the missing kinds (`missing`), the list of files left in the old location (`files`), and the reason they were left (`reason`). `--dry-run` and the actual run show the same `moves`, `updates`, and `missing`. It does not create the missing records, and does not stop the move of the other complete pairs.

The old location is out of the scope of the check by `exec validate --records-only`, so even if you perform the actual run with incomplete pairs left in the old location, the location check of the destination passes. In `--dry-run` at re-execution, `moves` is empty, and only the pairs left in the old location continue to appear in `missing`.

When `missing` appears, handle it in one of the following ways.

- Leave it in the old location as is: Move only the other complete pairs in the actual run. The constraint that records left in the old location do not appear in normal lists continues.
- When the missing records remain in the Git history or in the original worktree: Restore the actual files to the original location, make them tracked, confirm with another `--dry-run` that they are in `moves`, and then move them. Do not create a plan or change the record to `execution: human` in order to hide what is missing.

A record of `execution: human` with only a result is not made `missing` and is moved as is. See “Checking the location” for how it is handled after the move. If it stopped after the prior check because of a disk failure or the like, check the displayed list and the Git diff before recovering.

### 4.6. Checking installation from an npm tarball (orchestrator)

When you have changed a migration tool, pack it in the repository of the changed source, and install it in an empty temporary repository. These steps confirm that the build generates `dist/migrations/` and that it is included in `files` of npm.

```bash
# Run in the source repository of specdojo
pack_dir=$(mktemp -d)
npm pack --pack-destination "$pack_dir"
check_dir=$(mktemp -d)
cd "$check_dir"
git init
npm init -y
npm install --ignore-scripts "$pack_dir"/specdojo-*.tgz
mkdir -p .specdojo execution/exec/plans execution/exec/results
node -e 'require("node:fs").writeFileSync(".specdojo/specdojo.config.json", JSON.stringify({version:1,current_project:"smoke",projects:{smoke:{execution_path:"execution"}}}))'
printf '%s\n' '---' 'specdojo:' '  task_id: PJR-AB12' '---' 'plan' > execution/exec/plans/pjr-ab12-20260901T120000Z-a1-plan.md
printf '%s\n' '---' 'specdojo:' '  task_id: PJR-AB12' '---' 'result' > execution/exec/results/pjr-ab12-20260901T120000Z-a1-result.md
git add .specdojo execution
node node_modules/specdojo/dist/migrations/migrate-records.js --help
node node_modules/specdojo/dist/migrations/migrate-records.js --dry-run
git diff --cached --name-only
node node_modules/specdojo/dist/migrations/migrate-records.js --project smoke
npx specdojo exec validate --project smoke --records-only
node node_modules/specdojo/dist/migrations/migrate-records.js --dry-run
```

The first `--dry-run` displays the move of 2 files in the `run-records` stage, and keeps the original files and the index. After the actual run, confirm that the plan/result are in `execution/runs/register/PJR-AB12/20260901T120000Z-a1/`, that the location check passes, and that `moves` is empty in every stage of the last `--dry-run`. Clean up the temporary repository after the check.

### 4.7. Migrating record locations and names

The records in the old locations in “List of record locations and names” are moved to the new locations in the `record-layout` stage (`dist/migrations/migrate-record-layout.js`).

- In the JSON of the entry point, the files split from `watch-events.jsonl` also appear in `moves` one by one (`splits` when only the stage is run). If a destination already exists, the stage fails and stops.
- Tracked records are moved with `git mv` and untracked records with a rename, and the destinations are added with `git add`. `watch-events.jsonl` is split into one file per event and staged, and the original is removed with `git rm`.
- The state of a `JBR-` Job run is moved after the `run-dirs` stage renames it to the new run ID, so if you run only this stage first, it appears in `skipped` and is left in place.
- For morning reports, only the name is changed, and the id of the document keeps its value from before the move (the id does not change when the file name is changed, so wikilinks do not break). For a morning report of watch-scan with only a date, the start of that day in the time zone of `run.register_date_timezone` in the settings is converted to UTC.
- For failures of routines, `run_id` is aligned with the file name. The random number is decided from the hash of the source path, so the name is the same in `--dry-run` and the actual run.
- If `watch-events.jsonl` has a line that cannot be read, it is left without being split, and the line number is output in `skipped`.
- Old paths and document ids that remain in the bodies of logs, evidence, and tickets are not rewritten.

### 4.8. Catalog and grade results when separating repositories

On the day you separate the repositories, apart from the migration for raising the version, fix the paths of product documents in the catalog and the locations of grade results at once with `catalog rewrite-repo-paths` (PJR-8FC9). See “catalog / deliverable” in the [[specdojo:command-reference-deliverables|CLI Command Reference (Deliverables and Planning)]] for the declaration of `repos`, how to write `--map`, how to read `--dry-run`, and the records that are out of scope. After running it, confirm that `specdojo catalog validate --project <project-id>` passes, and then commit.

### 4.9. Untracking logs and metrics from Git

From 0.23.1, execution logs (`*.log`) and metrics (`parent-validation-metrics.jsonl`) do not go into commits. Logs committed by an earlier version stay tracked, so untrack them in the following order. Even if you do not, the logs of new runs do not go into commits.

1. Finish the runs that are in progress and those that stopped with their worktrees remaining. If you integrate a remaining exec branch later, it may conflict with the untracked logs.
2. Check the lines to be added with `specdojo config init --dry-run`, and add them to `.gitignore` with `specdojo config init`.
3. Check the list of files to be untracked, and then untrack and commit them. The files in your copy of this repository remain.
4. In other clones and working trees, merging this commit deletes the log files that were tracked. Before merging, copy the logs you need to a place outside the repository.

```bash
git ls-files -ci --exclude-standard -- '<execution_path>/*.log' '<execution_path>/*parent-validation-metrics.jsonl'
git ls-files -ci --exclude-standard -z -- '<execution_path>/*.log' '<execution_path>/*parent-validation-metrics.jsonl' | xargs -0 -r git rm --cached --quiet
git add .gitignore
git commit -m "chore: untrack execution logs and metrics"
```

Past commits are not rewritten. You can still read the logs with `git show <commit before untracking>:<path>`.

## 5. Generation and templates

This section shows which operation generates a plan / result, and how the template is chosen according to `mode` / `approach`.

### 5.1. Generation rules

| Operation                                                                              | plan                                                               | result                                                                                     | State event                                                      |
| -------------------------------------------------------------------------------------- | ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------ | ---------------------------------------------------------------- |
| `exec plan --task`                                                                     | Generated in the `fixed` run, and overwritten if it already exists | Not generated                                                                              | Not changed                                                      |
| `exec plan --deliverable`, `exec plan --register`                                      | Generated in a new run                                             | Not generated                                                                              | Not changed                                                      |
| `exec claim`                                                                           | Not generated                                                      | Scaffolded                                                                                 | Records `claim`                                                  |
| `exec run --task`, `exec run --deliverable`                                            | Generated in a new run                                             | Scaffolded, and status updated by the exit code                                            | Not changed                                                      |
| Execution of `exec run --task` with `--track-state` or `--worktree`, `exec run --auto` | Generated in a new run                                             | Scaffolded, and status updated by the exit code                                            | Records `claim` / `complete` / `block`                           |
| `exec run --register`                                                                  | Generated in a new run                                             | Scaffolded, and status updated by the exit code                                            | Not changed. The state is recorded in the events of the register |
| `exec run --job`                                                                       | Generated in the run of the Job                                    | Scaffolded, and status updated by the exit code                                            | Not changed. The state is recorded in `job-run.json`             |
| `exec run --plan`                                                                      | Uses the existing plan                                             | Scaffolded in `result.md` of the same run as the plan, and status updated by the exit code | Not changed                                                      |
| `exec resume`                                                                          | Uses the plan of the same run                                      | Uses the result of the same run, and status updated by the exit code                       | Records `unblock` / `complete` / `block`                         |
| `exec reopen`                                                                          | Not changed                                                        | Not changed                                                                                | Records `reopen`                                                 |
| `exec refresh`                                                                         | Not generated                                                      | Not generated                                                                              | Not changed                                                      |

Resume an item of the register not with `exec resume` but with `exec run --register <PJR-ID> --worktree --resume`, which uses the plan and result of the same run.

`exec refresh` concentrates on updating `generated/`, such as the state, Ready, and CPM, and does not generate or delete plans. The plan of an agent task is generated on demand by `exec plan` / `exec run`. A task with `execution: human` has no plan (`exec plan` gives an error), and uses the result that `exec claim` generates.

### 5.2. plan templates

A plan is generated from the template according to `mode` / `approach`.
The schema, this guide, and each template are the authoritative sources for the structure and generation rules of the plan, so `rulebook` in the generated frontmatter is `none`.
These are internal templates of the execution foundation placed in `docs/ja/specdojo/exec-templates/`, and are managed separately from the deliverable templates placed in `docs/ja/specdojo/templates/`.

| `mode`   | `approach` not specified | `approach` specified         |
| -------- | ------------------------ | ---------------------------- |
| `edit`   | `xep-template.md`        | `xep-<approach>-template.md` |
| `review` | `xrp-template.md`        | `xrp-<approach>-template.md` |

When there is no template for the `approach`, it falls back to the template of the same `mode` without a specification. See the [[specdojo:approach-reference|approach Reference]] for whether each `approach` has a template.

The common conventions combine `xp-common-conventions-template.md` (common to edit / review) with the one corresponding to `mode`, `xep-common-conventions-template.md` (only for edit) or `xrp-common-conventions-template.md` (only for review). In the prefixes, `x` stands for exec, `p` for plan, and `e` / `r` for edit / review. The parts between the `plan-essentials` markers of each file are expanded in order at the position of `_COMMON_CONVENTIONS_` in the plan, and the paths of both files are given in the guidance to read the details of the conventions. A local fragment without markers is expanded in full. The plan of grade does not use these conventions.

In a saved plan, the expanded common conventions are recorded at the end in the form `` `Common conventions sha256:<hash of the content>` `<path from the repository root>` ``. When `output_locale` in the settings is `ja`, the label is `共通規約` instead of `Common conventions`. When a plan is read, either label is accepted whatever the setting. The conventions themselves are saved in `<execution_path>/conventions/<SHA-256>.txt`, only once per version, in plain text so that formatting does not change the content.

Observe the following when editing or moving a plan.

- When adding instructions to a plan, place them before this reference.
- When using it in another checkout, carry over the conventions file to the same root-relative path as well.
- When moving a plan in the old format, which has `[共通規約 sha256:<hash of the content>](<relative path from the plan>)` at the end, keep the relative reference from the plan.

The conventions are read and written as follows.

- The version is calculated from the body after mode and schema are resolved (including the newline at the end). References from the body of the conventions to resources are written in the notation in the following table, so the version does not change with the absolute paths of the machine or the way SpecDojo is installed.
- Because the saved version is restored before being passed to the agent and reporter, the conventions as of that time are delivered even after the templates are updated or at resumption. The same applies to `exec run --plan` and `agent run --plan`.
- Only a reference in an independent paragraph at the end is restored; body text copied from a ticket and examples in code blocks are not read. Existing plans with embedded conventions and plans in the old format can also be read as they are.
- When the referenced file is missing or the hash does not match, it stops with an error that shows the version and path.

| Notation          | What it points to                                                    | When it is used                                                                                                                            |
| ----------------- | -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `docs/<path>`     | Path from the root of the using repository                           | Ejected resources. Resources when executing in the repository of SpecDojo itself                                                           |
| `<repo>:<path>`   | Path from the root of a repository declared in `repos` (e.g. `cli:`) | Kata of the working version of the declared repository (such as rulebook and sample). References in a plan whose target of editing is kata |
| `specdojo:<path>` | Path in the SpecDojo package (path from the root of the package)     | Resources bundled in the package of the running CLI                                                                                        |

The exec templates (`docs/ja/specdojo/exec-templates/`) and the schemas common to all languages (`docs/specdojo/schemas/`) are paired with the version of the CLI, so if there are no ejected ones, they are read from the package of the running CLI, not from the working version of the declared repository.

The form in which `specdojo:<path>` is passed to the agent and reporter is determined by the content of `node_modules/specdojo/<path>` in the working directory (including a worktree).

| Content of `node_modules/specdojo/<path>`                                                                                 | Form passed                                                                                                                             |
| ------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| The same as the same file of the running CLI (including npm link, symlinks of pnpm, and copies that a worktree took over) | The path changed to `node_modules/specdojo/<path>`                                                                                      |
| Different, or absent (including npx and global)                                                                           | The notation `specdojo:<path>` as is. The body of the file of the running CLI is put in “Body of the references” at the end of the text |

- Neither `node_modules` nor an absolute path is written in `specdojo:<path>`. Absolute paths that depend on the PC or folder names are not passed to the agent and reporter either.
- The copy of the conventions to be committed is saved with `specdojo:<path>` as is. Existing versions written with `cli:<path>` or `docs/<path>` are read as they are.
- The wikilink `[[specdojo:<id>]]` is a reference by document ID, and is separate from this notation.

The [[specdojo:exec-human-finalize-recipe|Human Finalize Execution Recipe]] is the authoritative source for the finalization steps of human, and the [[specdojo:exec-human-finalize-standard|Human Finalize Execution Standard]] is the authoritative source for the common conventions; the human result refers to them.

A plan of register for a deliverable without a catalog resolves the target from `target_path` and `target_rulebook` of the ticket, or from the index and frontmatter of the existing document. It states that there is no `done_criteria` of a catalog, and uses the done criteria of the ticket and the rulebook. For `bootstrap`, the plan contains the IDs and paths of the kata not yet created and the instruction for declaring the references; for `finalize` and `bootstrap-finalize`, it contains the confirmation check table of the existing deliverable and the targets to finalize. An actual agent does not promote to `status: ready`. See the [[specdojo:command-reference-register]] for the targets and the conditions for filing.

For `approach: retrofit`, `evidence_refs` declared in the DCT entry of the target deliverable are expanded into “Implementation evidence” of the edit / review plan. When it goes through a catalog and there are no `evidence_refs`, plan generation is made an error. Without a catalog, state in the ticket the paths of the implementation to investigate, as input to the investigation. Implementation evidence is input to the investigation, and is not added to `targets` in the frontmatter. The one who executes records in the result the paths actually referred to, the current behavior extracted, the matches with and divergences from the deliverable, and the range not confirmed.

`evidence_refs` are also expanded, as read-only, into the edit plans of `draft`, `fully-guided`, and `recipe-guided`. When they are not specified or there is no catalog, it shows “None” and does not refuse the generation. `depends_on` in these plans displays existing documents as wikilinks, and documents not yet created in inline code with “not created”. Do not guess the content of a dependency not yet created; leave it as `_TODO_` / `_ASSUMPTION_`, and do not stop the execution only because it does not exist. The plans of other approaches such as `condense`, and of review, remain as before.

See the [[specdojo:ryu-guide|Ryu Guide]] for the handling of kata.

#### 5.2.1. Records of condense

`condense` is an edit that targets one existing document, and in the standard flow it is placed after polishing and before review. The plan uses `xep-condense-template.md`, and the result uses `xer-condense-template.md`. The assessment criterion is `vp-arc-conciseness` in the [[specdojo:pm-review-viewpoints]], and the background, constraints, exceptions, and done criteria needed for decisions are kept, along with the meaning.

`specdojo.condense_records` in the result is a list of records of corrections and retentions. If there are no candidates, use `[]`, and write in the body the reason no change is needed. Each element has the following 5 items, and corresponds one-to-one to the table “Records of corrections and retentions” in the body.

| Item       | Content                                                                                                                                                                                     |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `location` | Heading, line, or quotation in the deliverable before correction                                                                                                                            |
| `category` | `repetition`, `table-prose` (table and body text), `figure-prose` (text that traces a figure), `unneeded-background`, and `canonical-restatement` (restatement of the authoritative source) |
| `action`   | `delete`, `merge`, `reference`, and `retain`                                                                                                                                                |
| `reason`   | The basis for saying the meaning was kept, or the reason it was retained                                                                                                                    |
| `cause`    | `FindingCause`: `{"type":"document"}`, or `{"type":"kata","kind":"recipe","location":"place that is the basis"}`. `kind` is rulebook / recipe / sample / template                           |

Treat a kata as the cause only when you can show the place in the declared kata. The schema refers from `condense-records.schema.yaml` to the common `finding-cause.schema.yaml`. The pipeline executor outputs `condense_records` in the final evidence, and the runner copies the same validated list into the frontmatter and the table. It is not omitted or changed by the summary of the reporter. When the executor does not output `condense_records` or its form is not correct, the reporter is not started, and the run is stopped as a failure of the executor stage (see “Conditions for stopping as incomplete” in the [[specdojo:exec-outcome-guide|exec Outcome Guide]]). Normal identification items are compared with the scaffold, and `condense_records` is validated as a variable item for recording. The records are kept also after status updates such as completion and block.

The kata maintenance plan expands records caused by kata from each deliverable’s latest completed `condense` result. It includes only records whose cause kind matches the kind of the target kata reachable from the deliverable’s declared rulebook, and distinguishes their origin from records derived from grade.

### 5.3. result templates

The result templates are also placed under `docs/ja/specdojo/exec-templates/`, the same as the plan templates.

| Condition                                             | Representative template                    |
| ----------------------------------------------------- | ------------------------------------------ |
| `mode: edit`                                          | `xer-template.md`                          |
| `mode: review`                                        | `xrr-template.md`                          |
| `mode: edit` + `approach: finalize`                   | `xer-human-finalize-template.md`           |
| `mode: edit` + `approach: bootstrap-finalize`         | `xer-human-bootstrap-finalize-template.md` |
| `mode: edit` + `approach: condense`                   | `xer-condense-template.md`                 |
| `mode: edit` + `approach: cross-deliverable-dedup`    | `xer-cross-deliverable-dedup-template.md`  |
| `mode: edit` + `approach: cross-deliverable-check`    | `xer-cross-deliverable-check-template.md`  |
| `mode: edit` + `execution: human` + `approach: draft` | `xer-human-draft-template.md`              |

`status` of a result expresses which state each execution attempt is in.

| status        | Meaning                                                               | Whether a response is needed                                        |
| ------------- | --------------------------------------------------------------------- | ------------------------------------------------------------------- |
| `in_progress` | An attempt whose scaffold has been created and that is being executed | Wait for the execution to end                                       |
| `complete`    | An attempt that ended normally and became the completion record       | None                                                                |
| `blocked`     | An attempt that stopped because of a failure or an unmet condition    | Resolve the reason, and resume or re-execute                        |
| `superseded`  | An earlier attempt that was replaced by a later new run and discarded | None. Keep it as history, and do not make it a target of resumption |

When the runner scaffolds a new result with a unique name, it updates to `superseded` the earlier results with the same `task_id` that are `in_progress` or `blocked`. It records the start time of the later run in `completed_at`, and removes `block_reason` from the earlier results. A `complete` result is not changed, because it is a completion record. `exec resume`, which continues the same run, does not create a new result, so it is out of the scope of this transition.

`doing` / `blocked` and so on of the Schedule, which `exec status` displays and aggregates, are task states derived from the event log, and are separate from the status of the result. For this reason, `superseded` results in the history are never added to the number being executed or to the number of blocked tasks waiting for a response.

The review plan has written into it `done_criteria` of the catalog and the evaluation record of the grade obtained before the review. The review result has no field for re-evaluating viewpoints, and records `Check of the evaluation record`, `Basis for the decision`, `Unmet items and instructions for improvement`, the checks according to `approach`, and the `verdict` with 6 values. The result of `finalize` / `bootstrap-finalize` has written into it a confirmation checklist of `done_criteria` (with annotations of roles / viewpoint) and a checklist of the targets to finalize (the targets whose `status` is promoted to `ready`). A human result has `execution: human` and `targets`, and has no `plan_ref`. The finalization steps, what is checked, the confirmation record, and the finalization decision are consolidated on the result side and kept as a permanent record.

When a result already exists, it is not overwritten, and the existing file is used. The agent or person records in the result what was executed, the validation results, and the remaining issues.

Even when the exit code of the agent is 0, if required placeholders remain in the body of the result, the runner treats it as block. The runner also keeps the scaffold from before the agent was started, and, when the agent finishes, checks the `specdojo` frontmatter to confirm that the required items are not empty and that the keys and values match the scaffold. When frontmatter is missing, renamed, has altered values, or is replaced with other items, it is also made block, and does not proceed to commit, merge, and complete. Changes in notation that do not change the values after parsing, such as YAML quotation marks and the order of keys, are treated as a match.

In `exec resume`, which reuses the worktree, the worktree result immediately before the resumption is the strict basis for comparison for that attempt. `status: blocked`, `completed_at`, and `block_reason`, which the runner attached after a rate limit, are allowed as differences from the original scaffold, but the comparison of invariant items with the original scaffold also continues. For this reason, a normal life cycle transition is not misjudged as an alteration of the frontmatter, while destruction of identification information or fixed values carried over from the previous attempt is blocked also after the resumption.

## 6. Archiving and re-execution

This section shows the handling of completed plans, and the records when a completed task is redone.

### 6.1. Archiving

Execution records remain as they are in the normal run directory, so no operation for saving is needed. `exec archive` (without `--delete`) and `exec run --archive-on-success` are deprecated. They are still accepted, but warn that they have no effect and that the records remain in the run directory without specifying them. The storage location does not change when `exec complete` or `exec run --track-state` succeeds, either.

You can delete unneeded plans with `exec archive --delete` as before, and the deprecation warning is not given. The result remains as an execution record. The retention period of the records does not change.

### 6.2. Re-execution

When a completed task is redone, `exec run` creates the plan / result of a new run. The plan of `exec plan --task` is overwritten when it is run again (see “run ID”), so to keep a plan to which you added instructions, commit it before running it again.

“Returning a completed task to todo” and “Re-executing a completed task” in the [[specdojo:exec-operation-guide|exec Operation Guide]] are the authoritative source for lightweight re-execution, the steps for canceling the judgment of completion with `reopen` and then redoing `claim`, `run`, and `complete`, and the conditions for `reopen`.

### 6.3. Removing logs and metrics of closed items

At the start, `exec run` removes the logs (`*.log`) and metrics (`parent-validation-metrics.jsonl`) kept on this machine for runs that were closed 7 or more days ago, and shows the number removed. The other records and `job-run.json` remain. Nothing is removed with `--dry-run`.

| Target                       | When the days start to count                                                 |
| ---------------------------- | ---------------------------------------------------------------------------- |
| Register item                | When the status became `done`, `decided`, or `rejected`                      |
| Schedule task                | At `complete` (or `cancel`)                                                  |
| Job run                      | When the run ended                                                           |
| Trial (under `exec/trials/`) | When the compared item was closed (a register item or a schedule task above) |

The following logs are kept.

- Files that Git tracks
- Items that are not closed (including `deferred`), and job runs that are running
- Runs that stopped with a stage of `pipeline-state.json` still `running`, `failed`, `blocked`, or `rate_limited`
- Items and runs whose worktree remains

`exec run --job` cleans up only job runs. Nothing is removed by a run with `--deliverable` or `--plan`, or by a run that specifies paths directly with `SPECDOJO_SCHEDULE_PATH`.

Change the number of days with `projects.<project-id>.run.log_retention_days`. With `false`, nothing is removed.

```json
{ "run": { "log_retention_days": 30 } }
```

### 6.4. Removing the records of closed items from the tree

Records such as the plan, result, and evidence are never removed automatically. When they have grown enough to slow down searches or checkouts, a person runs `exec records prune` to remove the records of items closed a given number of days ago from the working tree and from Git tracking. The removed records remain in the Git history.

Proceed in this order.

1. Confirm that no `exec run` is running. In a project with dedicated branches enabled, take in the dedicated branches of the register and events first. When records changed a product repository, have that repository checked out on its integration branch.
2. With `--dry-run`, look at the items and the number of files to remove, and at the items kept and why.
3. Run it with the same number of days. The removals are staged but not committed.
4. Check what was removed with `git diff --cached --stat`, and have a person commit it.

```sh
specdojo exec records prune --project prj-0001 --older-than 90 --dry-run
specdojo exec records prune --project prj-0001 --older-than 90
```

To cancel before committing, restore the records with `git restore --staged --worktree -- <path of the removed records>`.

The unit of removal is a register item or a schedule task, and all runs of the item are removed together. The days start to count at the same point as in “Removing logs and metrics of closed items”. The following items are kept, and the reason is shown.

| Item kept                                                                        | Reason shown                                         |
| -------------------------------------------------------------------------------- | ---------------------------------------------------- |
| It is not closed (including `deferred`)                                          | `not closed`                                         |
| No closing time is recorded                                                      | `no closing time is recorded`                        |
| The closing time cannot be read                                                  | `closing time cannot be read (...)`                  |
| The given number of days has not passed since it was closed                      | `closed less than N day(s) ago`                      |
| A dedicated branch has newer bookkeeping that is not taken in yet                | `newer bookkeeping on a sync branch is not taken in` |
| Its worktree remains                                                             | `a worktree remains`                                 |
| It has uncommitted changes                                                       | `uncommitted changes`                                |
| It has a record that cannot be read                                              | `a record cannot be read`                            |
| Its latest run stopped and can be resumed                                        | `a stopped run can be resumed`                       |
| It has the run that last wrote a document that exists now                        | `last recorded writer of a document that exists`     |
| It changed a repository that is not available here, so the writer is not certain | `changed a repository that is not available here`    |
| It has the latest condense result of a document                                  | `latest condense result of a document`               |

A “document that exists now” is a Markdown or YAML file that can be graded. Register tickets and execution records are not counted, because every run writes them and they are not graded. Grading looks up the writer in the evidence, so keeping these records means that the writer of a gradable document is the same after the removal.

The records of jobs, trials, and CBT, `exec/events/`, and `grade/` are not targets. Logs and metrics on this machine that Git does not track remain, and are removed at the time described in “Removing logs and metrics of closed items”.

Removing records changes the following.

- The removed runs disappear from the run list and counts of the dashboard.
- `exec handoff apply` cannot find the result of a removed item. Apply any handoff you need before the removal.
- A wikilink to a removed plan or result is shown as text instead of a link. The record paths held by events cannot be opened in the current tree either.
- The size of `.git` does not decrease, because the records remain in the history.

Read removed records from the Git history. Find the commit by the path of the record, and open the version just before the commit that removed it.

```sh
git log --oneline -- docs/ja/projects/prj-0001/execution/runs/register/<item>
git ls-tree -r --name-only <removing commit>^ -- docs/ja/projects/prj-0001/execution/runs/register/<item>
git show <removing commit>^:docs/ja/projects/prj-0001/execution/runs/register/<item>/<run>/result.md
```

To bring records back into the tree, use `git restore --source=<removing commit>^ -- <path>`.
