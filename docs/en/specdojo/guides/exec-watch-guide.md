---
specdojo:
  id: specdojo:exec-watch-guide
  type: guide
  status: draft
  translated_from:
    locale: ja
    source_hash: fd0c41c7c9d811a3e2375325a6ff891bd0b895fc123c31dd9494a350535d94e3
    date: "2026-12-30"
---

# Execution Watch Guide

This guide explains how to use the watch (`orchestrator watch-scan`), which periodically finds stopped runs, sorts them by reason, and records and reports them. It also covers automating fixed remedies, coexisting with work that is being done by hand, and diagnosis proposals for stops that need a decision.

**Audience**

- Operators who run schedules, the register, and the exec queue unattended and deal with what stops, and people who use the orchestrator

**What you will learn from this document**

- Starting the watch, the states treated as stopped, the kinds of reasons, and how to read the records and the morning report
- The range of remedies applied automatically, pausing and resuming the watch, and handling diagnosis proposals

**What to read next**

- See the [[specdojo:exec-config-guide|exec Configuration Guide]] for the settings of remedies and diagnosis.
- See the [[specdojo:routine-operation-guide|routine Operation Guide]] for operating the routine that starts the watch periodically.
- See the [[specdojo:exec-operation-guide|exec Operation Guide]] for the steps to resume a stopped run by hand.

## 1. Watching for stopped runs

Start `specdojo orchestrator watch-scan` periodically from a routine to find what has stopped and sort it by the kind of reason. The routine definition is not included in the distribution, so create it under `routines_path` as follows.

```yaml
id: rtn-exec-watch-scan
interval: 30m
policy:
  lease: false
action:
  kind: specdojo
  args: [orchestrator, watch-scan]
```

After creating it, check it with `specdojo routine validate --project <project-id>`. See “Defining a routine” in the [[specdojo:routine-operation-guide|routine Operation Guide]] for the format.

The watch writes records and reports, and applies remedies only to the kinds selected in `watch` in exec-defaults (“Applying remedies to stopped runs”). If none are selected, it does not claim, resume, or release, and in no case does it commit. It runs with cron and a routine alone, and does not depend on the kind of agent used for the orchestrator. Because it is `action.kind: specdojo`, which does not take the exec execution lock, it keeps watching during overnight runs. Change the watch interval with the routine's `interval`.

The targets watched are as follows. `--stale-after` (default `2h`) is the time after which a running state is treated as interrupted when there is no execution lock.

| Target               | State treated as stopped                                                                                                                            |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| schedule task        | `blocked` (a postponement due to a usage limit is shown as `deferred`), and `doing` with no execution lock and an update older than `--stale-after` |
| register item        | `waiting` and `review`, and `in-progress` with no execution lock and a last event older than `--stale-after`                                        |
| exec queue (`queue`) | `stopped`, and `running` with no queue lock and an update older than `--stale-after`                                                                |

The reason is sorted by looking, in order, at the limit meta of the event, the wording of the record of entering the state (the `msg` of a block event, the `reason` of a register event, the stage where the queue stopped), and the run logs. Of the run logs, only the last failed attempt of the parent validation and `integrate.log` are read. Logs exist only in the environment where the run was executed, so a run executed in another environment is sorted by the wording of the records alone. `executor.log` is not read, because it contains the body of the plan and deliverables and its wording would cause wrong sorting. Wording about usage limits and load (such as `overloaded`) is matched only against the wording of the records, so that test names do not cause wrong sorting. When a failure that needs a decision and a timeout appear in different logs, the one that needs a decision, which rerunning does not fix, is taken.

| Kind of reason (`category`) | Example details (`detail`)                                                                                                         | Example wording it is sorted from                                                                |
| --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `usage_limit`               | `quota_exhausted`, `rate_limit`, `session_limit`                                                                                   | `limit_kind` in meta, `rate limit reached`                                                       |
| `load_timeout`              | `load_timeout`, `git_index_lock`, `overloaded`                                                                                     | `timed out: yes`, `Test timed out in 5000ms`, `index.lock`                                       |
| `needs_target_sync`         | `target_ahead`                                                                                                                     | `unknown option '--reserve'` from a hook (new commits in the integration destination are needed) |
| `needs_decision`            | `kata_rule`, `protected_config`, `out_of_commit_scope`, `git_state`, `merge_conflict`, `manual_block`, `review_pending`, and so on | `sidebar kata menus`, `agent-config-write`, `commit-scope: skipped non-target changes`           |
| `interrupted`               | `stale_doing`, `stale_in-progress`, `stale_running`                                                                                | No execution lock and an old update                                                              |
| `unknown`                   | `unknown`                                                                                                                          | Matches no rule                                                                                  |

What the watch finds is added as JSON, one entry per file, to `execution/watch/events/<UTC>-<random>[-<sequence>].json` (lines of the old `execution/watch/watch-events.jsonl` are also read as earlier records). The same stop is identified by a `key` that combines the target kind, ID, state, and the time the state was entered, and it is not added again while it is open. In the round where the stop is no longer seen, one `cleared` line is added. If the same target stops again with a new event, it is added as a different `key`.

| Field         | Content                                                                                                                                                                                                                                                  |
| ------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `v`           | Version of the record. `1`                                                                                                                                                                                                                               |
| `ts`          | Time the line was added (UTC)                                                                                                                                                                                                                            |
| `event`       | `stalled` (a stop was found), `cleared` (the stop is no longer seen), `remedy` and `remedy_stopped` (“Applying remedies to stopped runs”), `paused` and `resumed` (pausing and resuming the watch; “Coexisting with an orchestrator that stays running”) |
| `key`         | Key that identifies the same stop                                                                                                                                                                                                                        |
| `target`      | Kind of target (`schedule-task`, `register-item`, `queue`) and ID                                                                                                                                                                                        |
| `state`       | For `stalled`, the state that looks stopped; for `cleared`, the state after it was resolved (such as `done`; `gone` if the target is not found)                                                                                                          |
| `since`       | Time of the record of entering that state (`stalled` only)                                                                                                                                                                                               |
| `category`    | Kind of reason (`stalled` only)                                                                                                                                                                                                                          |
| `detail`      | Details of the reason (`stalled` only)                                                                                                                                                                                                                   |
| `basis`       | Basis for the sorting. The path of the record (`source`) and the matching line (`excerpt`)                                                                                                                                                               |
| `next_action` | Next action (`stalled` only)                                                                                                                                                                                                                             |
| `by`          | Party that wrote it. `watch-scan`; for pausing and resuming, the party that paused or resumed                                                                                                                                                            |
| `reason`      | Reason for pausing or resuming (only when specified with `paused` or `resumed`)                                                                                                                                                                          |

The morning report is rewritten every time as one document per day, in the same time zone as the register's dates, at `watch-scan/watch-scan-<UTC start of that day>.md` under `execution/reports/`, the same place as the morning report of overnight runs (for example, for 2026-12-06 in the time zone `Asia/Tokyo`, `watch-scan-20261205T150000Z.md`). It contains the count per kind in “1. Summary”; the target, state, reason, basis, next action, and the time first found, per kind, in “2. Stalled”; targets that were not touched and the reasons in “3. Excluded from the watch”; the remedies applied that day, the remedies stopped, and what is waiting for a limit to be lifted in “4. Remedies”; “5. Cleared on this day”; and “6. Records that could not be read”. In the morning, read first what needs a decision and the remedies that were stopped, and decide on resuming, filing a fix, or closing according to the next action. The watch records and the morning report are local state for each clone, so they are not put in Git and are not published by `routine publish` either (“Leases and publishing records” in the [[specdojo:routine-operation-guide|routine Operation Guide]]).

## 2. Applying remedies to stopped runs

Only for the kinds whose remedy is selected in `watch.remedies` in exec-defaults, the watch starts an existing resume command with fixed arguments. See “Remedies of the watch” in the [[specdojo:exec-config-guide|exec Configuration Guide]] for how to write the setting keys. No remedy is applied to what needs a decision (`needs_decision`), to interruptions, to what could not be sorted, or to the exec queue.

| Kind                | Setting                | schedule task                                                                                                                                                      | register item (`waiting`)                                                                     |
| ------------------- | ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------- |
| `usage_limit`       | `wait`                 | After the time the limit is lifted has passed, `exec resume --task <id> --due` (without `--due` for a pipeline stage that has no automatic-resume mark)            | After the time the limit is lifted has passed, `exec run --register <id> --worktree --resume` |
| `usage_limit`       | `fallback`, long limit | `exec resume --task <id> --executor-by … --reporter-by …`. Moves the claim to the substitute agent                                                                 | `exec run --register <id> --worktree --resume --executor-by … --reporter-by …`                |
| `load_timeout`      | `rerun`                | `exec resume --task <id>`. Resumes from the stopped stage and reruns the failed parent validation                                                                  | `exec run --register <id> --worktree --resume`                                                |
| `needs_target_sync` | `sync`                 | `exec resume --task <id>` for the integration stage, adding `--resume-from executor` for other stages. Both continue after bringing in the integration destination | `exec run --register <id> --worktree --resume` (brings it in before resuming)                 |

The watch adds `--project` and `--if-busy skip` to every command. For the time the limit is lifted, it uses `limit_resume_at` in the block meta for a schedule task and `resume_at=` in the reason for a register item; if that cannot be read, it uses the time of the stop plus `unknown_resume_wait`. With `wait`, if the time the limit is lifted is later than `switch_after` and a substitute agent is written, the watch reruns with the substitute agent without waiting. The agent can be switched only for a schedule task that has a stopped pipeline stage and for a register item. If there is a conflict with the integration destination, the resume command stops and returns the item to block or `waiting`, and the next watch reports it as something that needs a decision (`merge_conflict`).

A remedy is a resume command that takes the execution lock, so while another run holds the execution lock, nothing is started and it is left to the next round. One watch starts only one remedy, for the item with the oldest stop time. The command is started detached from the watch and writes its output to `execution/watch/remedies/<time>-<ID>.log`. The watch does not wait for it to finish. If the same target remains stopped after `max_attempts` remedies within `attempt_window`, the watch stops applying remedies to it, adds a `remedy_stopped` line only once, and shows it in the morning report. The worktree and branch are not removed.

Before applying a remedy, the watch adds a `remedy` line to its records. For a schedule task, it also leaves a `note` event with `watch-scan` as the actor, so it is visible in `exec status`. The `note` has no meta, so that the limit and pipeline marks needed for resuming are kept.

| Field      | Content                                                                                                      |
| ---------- | ------------------------------------------------------------------------------------------------------------ |
| `action`   | `resume_due`, `resume`, `switch_agent`, `rerun_checks`, `sync_target` (`remedy` only)                        |
| `summary`  | Description of the remedy (`remedy` only)                                                                    |
| `argv`     | Arguments of the `specdojo` command started (`remedy` only)                                                  |
| `attempt`  | Which attempt this is for the target within `attempt_window`. Shown alongside `max_attempts` (`remedy` only) |
| `log`      | Path of the command output (`remedy` only)                                                                   |
| `attempts` | Number of attempts before stopping (`remedy_stopped` only)                                                   |
| `reason`   | Reason for stopping (`remedy_stopped` only)                                                                  |

`key`, `target`, `category`, and `by` are the same as in the `stalled` line. With `--no-remedy`, only recording and reporting are done even if remedies are configured. `--dry-run` shows the remedies that would be started and starts nothing.

## 3. Coexisting with an orchestrator that stays running

Neither the watch nor the remedies touch a target that is in the middle of a run, resume, or fix started by hand by the orchestrator or a person. The watch treats a target that matches any of the following as “excluded from the watch”: it does not add it to the records, does not resolve its open stop, and does not apply remedies even for kinds selected in `watch.remedies`. The reason is shown in “Excluded from the watch” in the morning report, and in a round after the target has been let go, the watch records it again and makes it a remedy candidate.

| How it is identified                  | Matching targets                                                                                                                                                    |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Excluded-from-watch mark              | Targets marked with `orchestrator watch-pause --id <ID>`                                                                                                            |
| Claim by a person or the orchestrator | schedule tasks claimed by a person with `type: human` in the roster or by `specdojo-orchestrator`, and `in-progress` register items that they moved last            |
| Running process                       | Processes that name the target ID in their arguments (such as `exec resume --register <ID>`), and processes running inside the target's worktree (`<project>-<ID>`) |
| Execution lock                        | `doing` and `in-progress` while the execution lock is alive (not treated as interrupted)                                                                            |

`review` and `waiting` register items are recorded as stops waiting for a decision even if a person moved them last. The watch itself and `exec watch` processes are not counted even if they name the target. A resume command started as a remedy also names the target, so while it is running, no further remedy is stacked on the same target.

The watch can be paused at any time with `orchestrator watch-pause` and resumed with `orchestrator watch-resume`. Without `--id`, this applies to the whole watch; with it, to each target. While the whole watch is paused, the watch ends without recording, writing the morning report, or applying remedies. Pausing and resuming are left as `paused` and `resumed` lines in the watch records, so reading the records shows who paused it and when.

While another run holds the execution lock, remedies do nothing and are left to the next round. The watch itself only reads and records, so by default (`--if-busy scan`) it watches even when the lock is held. To stop the watch too while the lock is held, add `--if-busy skip`. When started from a routine, the routine reruns a busy round in the next round ([[specdojo:routine-operation-guide|routine Operation Guide]]).

An orchestrator that stays running can wait for watch events with `exec watch`. `exec watch` is a CLI that only reads the watch records, so it does not depend on the kind of agent used for the orchestrator, and the watch and remedies work without it.

- Run in the background and wake on notification: run `exec watch --event stalled,cleared,remedy_stopped --timeout 8h` as a background process of the agent, resume the conversation on the completion notification, and read the output. Exit code 124 means that nothing happened up to the time limit.
- Run in the foreground and wait: to wait until a milestone, run `exec watch --target <ID> --event stalled,cleared --state waiting,done --timeout 2h` in the foreground, and when it ends, decide the next action according to the output.
- When fixing by hand, first set the mark with `orchestrator watch-pause --id <ID>`, and when the fix is done, remove it with `orchestrator watch-resume --id <ID>`.

## 4. Diagnosis proposals for stops that need a decision

When `watch.diagnosis.by` is set, of the `needs_decision` stops other than those excluded from the watch, one per watch is diagnosed, starting from the oldest stop time. Prepare the settings, limits, and permissions as described in “Diagnosing stops that need a decision” in the [[specdojo:exec-config-guide|exec Configuration Guide]]. It runs from cron and the existing routine, and does not need MCP or an orchestrator that stays running. Even while another run holds the execution lock, a read-only diagnosis can be done with `--if-busy scan`.

The playbook (the destination printed by `where playbook`) and the reason for the stop, its basis, and the next action are passed on standard input. The agent returns the diagnosis, its basis, a proposed next action, and the points a person must decide on standard output, and the watch copies them as a quotation into “7. Diagnoses proposed by the agent” in the morning report. The agent does not claim, resume, release, commit, change settings, or record in the register. When the report is redrawn, the existing diagnosis section is kept, and before the agent starts, the saved proposals and this round's “Diagnosing” are written. The report is replaced from a temporary file, so if writing is interrupted, the previous report remains.

The diagnosis record is kept per stop in `execution/watch/diagnoses/<SHA-256 of the stop key>.json`. How each state of the record is handled is as follows.

| State               | What happens next                                                                                                                                  | What a person does                                                  |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| `running`           | Diagnosis is in progress. Other watches report the saved record without waiting. If it was cut off midway, the next watch sets it to `interrupted` | Wait                                                                |
| `proposed`          | The proposal is shown in the morning report. No diagnosis is requested again for the same stop                                                     | Read the proposal and decide the next action                        |
| `failed`, `timeout` | No diagnosis is requested again for the same stop                                                                                                  | Read the basis of the stop yourself and decide the next action      |
| `interrupted`       | Only the first time, it is diagnosed again once and recorded in `<SHA-256 of the stop key>.retry.json`                                             | If the rediagnosis is also interrupted, check the record and decide |

The first diagnosis and the rediagnosis each count toward the limit of the night they were started, and if the limit has been reached, they wait until the next night. Deleting the records loses the basis for preventing duplicates and for the counts, so keep them while in operation.

Diagnoses attempted that night and past proposals for targets that are still stopped are carried over even when the morning report is rewritten. The count limit, setting errors, and a missing playbook are left in the report and on standard error, and only the diagnosis is deferred. `--no-diagnosis` stops starting it even if it is configured, but still updates the state of interrupted records and the report. `--dry-run` and pausing the whole watch neither record nor start anything. `--no-remedy` stops only the fixed remedies, so to stop diagnosis as well, add both.
