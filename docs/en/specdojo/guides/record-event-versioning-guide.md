---
specdojo:
  id: specdojo:record-event-versioning-guide
  type: guide
  status: draft
  based_on:
    - specdojo:exec-operation-guide
    - specdojo:register-operation-guide
    - specdojo:command-reference
  translated_from:
    locale: ja
    source_hash: 06fdee3a10cfd36a9e5c65cb9694e62425279226f6ac264dd7b2fe0ed0b4971a
    date: "2026-12-30"
---

# Record Event Versioning and Migration Guide

This guide explains, for exec events and register events, the authoritative source of their format and its checks, how the old formats kept within v1 are read, the migration path when raising the version (`v`), and how to compare records before and after moving them to another repository. It also explains the rules for raising the version (`schema_version`) of execution evidence (`evidence.json`) and pipeline state (`pipeline-state.json`), and the version (`version`) of the queue records of `exec queue`.

**Audience**

- Developers who change the format of events, evidence, pipeline state, or queue records in the SpecDojo CLI, and operators who move records to another repository

**What you will learn from this document**

- The authoritative source of the event format and the commands that check it, the old formats that v1 still reads, the range of old formats to keep reading when raising the version, the migration tools, the migration notice, the steps for comparing the number and content of events before and after a move, and the conditions for raising the version of evidence, pipeline state, and queue records and how old records are handled

**What to read next**

- See the [[specdojo:exec-operation-guide|exec Operation Guide]] for the storage granularity of events and their status transitions, and the [[specdojo:register-operation-guide|Register Operation Guide]] for register events.
- See `Migration notices (notice)` in the [[specdojo:command-reference-setup|CLI Command Reference (Setup and Settings)]] for the definition of migration notices and the commands for them.

## 1. Target records and the authoritative source of their format

| Record             | Location                                                                                                                                        | Version             | Authoritative source of the format                        | Check                                                                                                                 |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------- | ------------------- | --------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| exec events        | `<execution_path>/exec/events/<task_id>/*.json` (one file per event)                                                                            | `v: 1`              | `docs/specdojo/schemas/v1/exec-event.schema.yaml`         | `specdojo exec validate --records-only` (`--commit <rev>` checks the tree of the commit)                              |
| Register events    | `<project_register_path>/events/pjr-XXXX.yaml` (an array for each item)                                                                         | `v: 1`              | `docs/specdojo/schemas/v1/register-events.schema.yaml`    | `register branch-check`, `build --only register`, and the schema check by the modeline at the beginning of the file   |
| Execution evidence | `<execution_path>/runs/<origin>/<item>/<run>/evidence.json` (the copies of earlier attempts, `evidence.attempt-<n>.json`, have the same format) | `schema_version: 1` | `docs/specdojo/schemas/v1/exec-evidence.schema.yaml`      | Loading by the CLI at resume and integration (only the version and the main keys)                                     |
| Pipeline state     | `<execution_path>/runs/<origin>/<item>/<run>/pipeline-state.json` (the copies, `pipeline-state.attempt-<n>.json`, have the same format)         | `schema_version: 1` | `docs/specdojo/schemas/v1/pipeline-state.schema.yaml`     | Loading by the CLI at resume and integration, and `npm run validate:schema:pipeline-state` in the SpecDojo repository |
| Queue records      | `<execution_path>/queues/<queue-id>.json` (one file per queue)                                                                                  | `version: 1`        | `QueueRecord` in `src/exec/queue.ts` (there is no schema) | Loading by the CLI in `exec queue`, `exec status`, and so on (`parseQueueRecord` in `src/exec/queue.ts`)              |

- `v1` in `schemas/v1/` is the version of the set of schemas, and is counted separately from `v` of an event and `schema_version` of evidence and pipeline state. Even when you raise the version of a record, separate the format of each version within the same schema file (see “Migration path when raising the version” and “Rules for raising the version of evidence and pipeline state”).
- `exec validate --records-only` reports, for each exec event, schema violations as `[invalid-event]` and file name violations as `[event-filename]`, with exit code 1. The “Check execution record layout” step in CI and the pre-push check (`--commit`) run the same check.

### 1.1. Location and file names of exec events

Events are placed at `exec/events/<task_id>/<ts>-<random>.json` (PJR-G2CC). As with `runs/<origin>/<item ID>/<UTC>-<random number>/` for execution records, the time and a random number are lined up under the directory of the item. `by` and `type` are held only in the content of the file, and are not included in the name. The path from `exec/events/` is the identifier of the event, and is also used for comparison.

- For `<task_id>`, spaces are replaced with `-` and characters other than `A-Za-z0-9._-` with `_`, and the result is cut to at most 80 characters.
- `<ts>` is the value of `ts` with `-` and `:` removed (e.g. `20261201T165439Z`).
- `<random>` is 8 lowercase hexadecimal digits. If the same name already exists, `-1`, `-2`, and so on are appended.

All the events of one task can be found by looking at its directory. Because the names start with the time, the order of `ls` is almost chronological. Check the order of events in the same second, and the state, with `exec status`.

```sh
ls docs/ja/projects/prj-0001/execution/exec/events/PJR-G2CC/
git log --oneline -- docs/ja/projects/prj-0001/execution/exec/events/PJR-G2CC/
```

CLI versions before PJR-G2CC wrote events directly under `exec/events/` as `<ts>_<by>_<task_id>_<type>_<random>.json`. This old location continues to be read during v1 (see “Old formats that v1 still reads”), and events in it can be moved to the new location with the steps in “Moving from the old location”. To look up the events in the old location for a particular task, filter by `_<task_id>_` in the name (e.g. `ls docs/ja/projects/prj-0001/execution/exec/events/ | grep '_PJR-G2CC_'`).

### 1.2. Moving from the old location

When you have upgraded SpecDojo, move the events in the `events` stage of `node node_modules/specdojo/dist/migrations/migrate-records.js --project <project-id>`, the single entry point for migrating records (see “Migrating existing records” in the [[specdojo:plan-result-lifecycle-guide|plan/result Life Cycle Guide]] for the steps). The stage is the same as `specdojo exec move-events --project <project-id>`: it moves the events with old names directly under `exec/events/` to `<task_id>/<ts>-<random>.json`, and stages both the source and the destination of the move. It does not commit.

- `--dry-run` shows, in `moves` and `skipped` of the `events` stage, the sources and destinations, and the files that will not be moved with the reasons (the name does not match the old naming rule, or the destination already exists), and writes nothing. The result is the same no matter how many times you run it, and after the move the number of files to move is 0.
- `<random>` and the sequence number are carried over as they are, so names with a 4-digit random number can also be moved. The content is not rewritten, so Git shows a rename with identical content (`R100`).
- For events in the same second, the reader uses the same order in both locations: the order of the old names. The state of tasks and the order of events therefore do not change before and after the move.
- In a project that has enabled the dedicated branch for exec-events (`sync`), moving events on the integration branch makes `register-branch-guard` stop the commit. On the integration branch, the entry point does not perform the move of the `events` stage and instead shows the steps in `deferred`; it performs the move of the `events` stage only when run in the worktree of the dedicated branch. `exec move-events`, even when run on the integration branch, moves and stages in the worktree of the dedicated branch; if there is no worktree, it moves nothing, shows the command to create one (`register branch-push --sync exec-events`), and stops. Commit in that worktree, send it with `register branch-push --sync exec-events`, and merge it into the integration branch with `register branch-merge` (see “Projects with dedicated branches enabled” in the plan/result Life Cycle Guide for the steps). Until it is merged, the old location continues to be read.

### 1.3. Status transitions and meta for each type

`ExecEventType`, `ClaimMeta`, `BlockMeta`, `UnblockMeta`, and `ReleaseMeta` in the schema are the authoritative sources for the status transition of each `type` and for the types of the keys that the CLI writes in `meta`. `--meta key=value` can add any key as a string, so `meta` also accepts keys that are not in the schema.

## 2. Old formats that v1 still reads

The v1 reader reads the following old formats with their current meaning. The counts are the values for the 4,001 events of prj-0001 (2026-12-06), and a test (`tests/src/exec/event-records.test.ts`) lists the targets and pins them down. The current CLI does not write any of these anew, so the counts do not increase.

| Old format                             | Target                                                                           | How it is read                                                                       | Count in prj-0001 |
| -------------------------------------- | -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ | ----------------- |
| `cancel` from doing or blocked         | `cancel` from before `release` was introduced (before 2026-06-29)                | Returns the task to todo, the same as `release` (the fold in `src/exec/events.ts`)   | 10                |
| 4-digit `<random>`                     | File names from before the random number was widened to 8 digits (until 2026-09) | Treated as an identifier in the same way as 8 digits                                 | 700               |
| `take_over` with the string `"true"`   | `unblock` written with `--meta take_over=true`                                   | Treated the same as the boolean `true`                                               | 0                 |
| Multiple events in the same second     | Events whose `ts`, which has a precision of seconds, is the same                 | Ordered so that the status transitions are valid, not in the order of the file names | -                 |
| Location directly under `exec/events/` | Events written before PJR-G2CC                                                   | Read in the same way as events in the directory of the task (0 after they are moved) | 4,001             |

For register events, the only such reading is reconstructing, from the Git history, tickets that have no events ([[specdojo:register-operation-guide|Register Operation Guide]]).

## 3. Migration path when raising the version

Raise the version of exec events and of register events with the same steps. For evidence and pipeline state, follow “Rules for raising the version of evidence and pipeline state”.

### 3.1. Changes that raise the version and changes that do not

- Raise `v` when you change the meaning or type of an existing key or whether it is required, or when you delete or rename a key.
- When you change only the rules for file names or locations without changing the format of the content, do not raise `v`; have the reader also read the old location, and add a stage that moves the files to the entry point for migrating records (the precedent is making `exec move-events` of PJR-G2CC the `events` stage of the entry point).
- When you only add optional keys or values of `type` or `action`, do not raise `v`; add them to the schema. An old CLI stops when it reads an event with an unknown `type`, so write in “Migration notes” of the CHANGELOG for the version that added it that everyone who handles the same project must bring their CLI to the same version.

### 3.2. Range of old formats to keep reading

1. In the version that starts writing the new version (`v: n+1`), the reader reads both `v: n` and `v: n+1`. In the schema, make `v` an `enum`, and separate the format of each version with `if`/`then`.
2. Keep reading `v: n` until the version placed in `versions.below` of the migration notice. Set `versions.below` to the next minor version, or later, after the version that started writing.
3. In the version of `versions.below`, remove the reading of `v: n` and its branch in the schema, and write this in “Migration notes” of the CHANGELOG for that version. After the removal, the CLI stops on `v: n` as `[invalid-event]`.
4. For each item in “Old formats that v1 still reads” in this guide, decide whether to convert it or to keep reading it when moving to `v: 2`, and write which was chosen in the same section.

### 3.3. Migration tools

- The only thing users run is `dist/migrations/migrate-records.js`, the entry point for migrating records in the npm distribution (PJR-0E58). The entry point runs the stages in a fixed order, shows `moves`, `updates`, `missing`, and `skipped` for each stage, and stops at a stage that fails.
- Create a new migration as a stage tool that has `--project <project-id>` and `--dry-run` (e.g. `dist/migrations/migrate-exec-events-v2.js`), and add it to `MIGRATION_STAGES` of the entry point (`src/migrations/migrate-records.ts`) at a position where it can rely on the results of the preceding stages.
- `--dry-run` of a stage shows the number of records it will rewrite, the number it will not change, and the number it cannot convert with the reasons. With only `--dry-run`, the result is the same no matter how many times it is run, and when it is run after the actual run, the number of records to rewrite is 0.
- Migration is the only occasion on which existing files of append-only events are rewritten. Do not change the file name, `ts` of exec events, or `id` of register events; put only the content into the new format.
- The tool confirms that the folded state (the state of each task for exec, and the latest state of each ticket for the register) matches before and after the rewrite, and writes nothing if it does not match. It does not commit; the user puts the changes together in one commit.

### 3.4. Migration notice

- Make one notice per version, and put together in it the conditions for the records to migrate in that version (the precedent is `templates/notices/records-migration-0-15.yaml` of 0.15.0). Place the version that started writing in `versions.min`, and the version that removes the reading of the old format in `versions.below`.
- `applies_when` can contain only declarative conditions, and can judge the content of files with regular expressions. Choose the conditions from: there is a file somewhere under a directory (`dir_has_files`), there is a file directly under a directory (`dir_has_direct_files`), there is a file whose name matches a pattern (`files_match`, a glob with `*`, `?`, `[...]`, and `**`), there is a file whose content matches a regular expression (`files_contain`), whether a path exists, and whether a configuration key exists. Write them so that they do not apply to a project that has finished migrating.
- In `steps`, write the `--dry-run` and the actual run of the entry point, and the caution that everyone who handles the same project must bring their CLI to the same version. In `verification`, write “when you run `--dry-run` again, the number of records to rewrite is 0 in every stage” and “`npx specdojo exec validate --project {project_id} --records-only` passes”.

## 4. Rules for raising the version of evidence and pipeline state

Raise `schema_version` of `evidence.json` and `pipeline-state.json` by the following rules (PJR-CD9K). Unlike events, old records are not converted to the new format, so do not create a migration tool.

- Changes that do not raise the version: Adding an optional key. Only add it to the schema.
- Changes that raise the version: Changing the meaning or type of a key or whether it is required, and deleting or renaming a key.
- Writing and reading: A CLI with the raised version writes the new version, and reads both the old and the new versions. A run that stopped with the old version can also be resumed and integrated.
- Period for reading the old version: Keep reading the old version until at least the next minor version after the version that started writing the new one.
- Old records: Do not rewrite the records of finished runs. Even after removing the reading of the old version, keep its format in the schema so that old records do not fail the checks.

### 4.1. Work needed when raising the version

The current CLI treats records whose `schema_version` is not `1` as invalid, so include the following work in a change that raises the version.

1. Move the writers and types (`src/exec/evidence.ts` and `src/exec/pipeline-state.ts`) to the new version.
2. Make the readers (`isPipelineState` and `isExecutorEvidence` in `src/exec/pipeline-state.ts`) accept both versions. Also confirm that the places that read `evidence.json` without checking the version (such as `src/exec/run/register-post-review.ts`) can read the old version.
3. In the schema, make `schema_version` an `enum`, and separate the format of each version with `if`/`then`.
4. Add tests for resuming and integrating a run that stopped with records of the old version, and for the schema check of records of both versions.
5. Write in “Migration notes” of the CHANGELOG that everyone who handles the same project must bring their CLI to the same version, because an old CLI cannot read records of the new version.

In the version that removes the reading of the old version, write in “Migration notes” of the CHANGELOG that runs stopped with the old version must be finished before the update.

## 5. Rules for raising the version of queue records

Raise `version` of a queue record under the same conditions as in “Rules for raising the version of evidence and pipeline state”. The period for reading the old version, and not converting old records, are also the same. An old CLI ignores keys it does not know and runs the queue, so when you add a key or a value, decide as follows by how an old CLI handles the record.

| Change                                                                                                                                                 | What an old CLI does                                                   | Version    |
| ------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------- | ---------- |
| Adding an optional key that is safe to ignore (e.g. `parallel`, the limit on lanes run at the same time; when it is ignored, stages run one at a time) | Ignores it and runs the queue                                          | Not raised |
| Adding a value to a key that takes one of a fixed set of values (e.g. `removed` for `status` of a stage)                                               | Refuses only the records that contain the value, and does not run them | Not raised |
| Adding a constraint that is dangerous to ignore (e.g. a condition that keeps a stage from starting until an approval or a time)                        | Ignores the constraint and runs the queue                              | Raised     |
| Changing the meaning or type of an existing key or whether it is required, and deleting or renaming a key                                              | Misreads the record or cannot read it                                  | Raised     |

- Even when a constraint is added as an optional key, it changes the meaning of the existing stages from “run when their turn comes”, so treat it as a change of meaning.
- In “Migration notes” of the CHANGELOG for the version that added a value, write that an old CLI cannot run queues that contain the value.
- A CLI with the raised version writes the new version only for queues it newly creates. It keeps writing existing version 1 queues as version 1, both when running them and when appending stages, and does not retroactively raise the version of queues created up to 0.23.0. It refuses to add the constraint that caused the raise to a version 1 queue, and tells the user to create a new queue.

### 5.1. Errors for unknown versions and values

A record whose `version` is greater than the version the CLI knows causes an error that starts with `Queue record is newer than this specdojo CLI` and shows the version of the record, the version the CLI can read, and guidance to update the CLI. The queue does not run, and appending or removing stages and cancelling the queue are also refused, so the record does not change. `exec status` shows queues it cannot read as warnings on standard error.

When a version 1 record has an unknown value in `state`, or in `kind`, `status`, or `on_failure` of a stage, `Invalid queue record` is followed by the value and guidance to update the CLI if a newer CLI wrote the queue. In both cases, CLI versions up to 0.23.0 show `Invalid queue record` without guidance.

### 5.2. Work needed when raising the version of queue records

1. Move `QUEUE_RECORD_VERSION` and `QueueRecord` in `src/exec/queue.ts` to the new version, and make `parseQueueRecord` accept both versions.
2. Confirm with tests (`tests/src/exec/queue-version.test.ts`) that running a version 1 queue and appending stages to it keep writing version 1, and that records newer than the version the CLI knows are refused.
3. Write in “Migration notes” of the CHANGELOG that everyone who handles the same project must bring their CLI to the same version.

## 6. Comparing before and after moving to another repository

When you move records to another repository (such as in PJR-S3PZ), do not put the move in the same commit as a migration that raises the version; move them without changing the content. If the following two match before and after the move, the number and the content are the same.

- exec events: the set of pairs of the path from `exec/events/` (the identifier) and the ID of the blob.
- Register events: the set of pairs of the file name of `events/pjr-XXXX.yaml` and the ID of the blob. When the content changes, for example because the files are divided differently, compare the set of `id` of the events (`reg_` and 32 hexadecimal digits, unique across all events) and the number of events for each item.

```sh
# Run in each of the repositories before and after the move, and compare the output (use the values before and after the move for the location paths)
git ls-tree -r HEAD -- docs/ja/projects/prj-0001/execution/exec/events \
  | awk '{ n = split($4, p, "/"); print $3, p[n-1] "/" p[n] }' | sort > tmp/exec-events-before.txt
git ls-tree -r HEAD -- docs/ja/projects/prj-0001/controls/project-register/events \
  | awk '{ n = split($4, p, "/"); print $3, p[n] }' | sort > tmp/register-events-before.txt
diff tmp/exec-events-before.txt tmp/exec-events-after.txt
diff tmp/register-events-before.txt tmp/register-events-after.txt
```

Also confirm that `npx specdojo exec validate --project <project-id> --records-only` passes in the repository after the move.
