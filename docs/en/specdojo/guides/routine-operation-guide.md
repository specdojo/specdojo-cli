---
specdojo:
  id: specdojo:routine-operation-guide
  type: guide
  status: draft
  translated_from:
    locale: ja
    source_hash: 17a973fe8468808679fd77bfb9c0ba571c8002afee4de14cf5c8a83718248e56
    date: "2026-12-31"
---

# routine Operation Guide

A `routine` is a trigger layer with time conditions: based on the definitions in `rtn-*.yaml`, it executes tasks periodically, independently of the dependency graph of the Schedule. A routine has no execution mechanism of its own. Delegation targets, such as Job Definitions, handle both working through existing unfinished Schedule / Register items and new executions for each period or revision. The CLI does not run as a persistent process, so call `routine run --due` idempotently from an external scheduler (cron or a scheduled workflow in CI).

**Audience**

- Developers and operators who run recurring work triggered by time conditions, such as daily sweeps and overnight batches

**What you will learn from this document**

- Routine definition files, how to determine whether a routine is due and execute it, delegation to a Job with `action.job`, and periodic evaluation with grade

**What to read next**

- See the [[specdojo:schedule-operation-guide|Schedule Execution Operation Guide]] for the details of schedule execution, and the [[specdojo:register-operation-guide|Register Operation Guide]] for the details of register execution.
- See `Interruption, correction, and re-execution` in the [[specdojo:exec-operation-guide|exec Operation Guide]] for an example of a routine that resumes after a rate limit.

## 1. Defining a routine

Place each definition as `rtn-<slug>.yaml` under `routines_path` of `.specdojo/specdojo.config.json`.

```yaml
id: rtn-daily-register-sweep
name: Daily sweep of open todos in the register
enabled: true
interval: 1d
action:
  kind: job
  job: job-register-sweep
  inputs:
    types: todo
    priorities: high
    statuses: open
    limit: "3"
```

| Item                   | Required                    | When omitted / constraints                                                                                                                                                   |
| ---------------------- | --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `id`                   | Yes                         | Must match the file name (without the extension)                                                                                                                             |
| `name` / `description` | Optional                    | Strings for display                                                                                                                                                          |
| `enabled`              | Optional                    | Enabled when omitted. `false` excludes the routine from the targets of `--due`                                                                                               |
| `interval`             | Either this or `trigger`    | A positive integer and the unit `m` / `h` / `d` / `w` (e.g. `30m`, `6h`, `1d`, `1w`). Writing both is a validation error                                                     |
| `trigger`              | Either this or `interval`   | Both `cron` (5 fields: minute, hour, day, month, and day of the week, specified with numbers) and `timezone` are required                                                    |
| `policy.missed_run`    | Optional                    | `skip` / `latest` / `all`. How missed cron runs are handled; when omitted, it is the same as `latest` (“Searching existing items again and repeating execution units”)       |
| `policy.overlap`       | Optional                    | A reserved key that does not change the behavior. The only value that can be specified is `skip` (the lock in “Due judgment and execution” always prevents duplicate starts) |
| `policy.lease`         | Optional                    | `true` when omitted (“Leases and publishing records”)                                                                                                                        |
| `policy.lease_ttl`     | Optional                    | `6h` when omitted. The format is the same as `interval`                                                                                                                      |
| `action`               | Yes                         | `job` is required for `kind: job`, and `args` for `kind: specdojo`. An array can also be written (“Executing multiple actions in sequence”)                                  |
| `action.inputs`        | Optional (only `kind: job`) | Values are strings only. Enclose numbers and booleans in quotation marks too, as in `"3"` and `"true"`. It is a validation error if you do not                               |

`docs/specdojo/schemas/v1/routine.schema.yaml` is the authoritative source for the format. After editing, validate with `specdojo routine validate --project <project-id>`. A key that is not in the schema (including a misspelled one) at the top level or in `trigger`, `policy`, or `action` is a validation error, and that routine is not executed.

Define a flow that waits for the preceding step to complete, such as resume → auto → register → grade → build, in `task.steps` of a command Job, and call that Job once from the routine. The runner handles the failure policy and state judgment of each step and the finite wait for locks, so no conversation resumption feature of an agent is needed. See [[specdojo:job-sequence-guide|Examples of Sequential Jobs]] for configuration examples and starting from cron.

### 1.1. Committing and reviewing job run output

Whether a review before integration is needed depends on the nature of the output of the Job, so declare it not in the routine but in `task.review` of the Job Definition (`Declaring a review before integration and conventions for the review agent` in [[specdojo:job-definition-standard]]). Designate the review executor and reporter by nickname in `task.review.agent` as well. A routine is a trigger layer with time conditions; the declaration and designation written in the Job work in the same way when the same Job is executed manually with `exec run --job`.

```yaml
# job-*.yaml
task:
  # mode, command, and so on are omitted
  review:
    agent:
      executor: claude-expert-review-executor
      reporter: claude-reporter
```

The review agent is resolved in the order `--review-by` / `--reporter-by` of `exec run`, `task.review.agent` of the Job, and automatic selection. A routine does not pass the CLI options, so when started from a routine it is either the designation in the Job or automatic selection. You can check the resolved result, together with where it was resolved from, in the `review executor` / `review reporter` lines of `specdojo exec run --job <job-id> --dry-run`.

`commit: true` of an action is kept for compatibility. Even a Job that does not declare `task.review` is executed with the same flow if `commit: true` is set, but this is not recommended for new routines. When the Job declares `task.review`, the Job takes priority, and the output is integrated after a review whether `commit` is omitted or set to `false`.

A Job that declares a review before integration is not executed in the main checkout; it is executed in the worktree of `exec/<project-id>-<run-id>`. The runner puts only the deliverables that the Job updated into a `chore(routine): …` commit, and records the job run ID and `succeeded` / `partial` / `failed` in the commit body. Uncommitted user changes in the main checkout are not included in the commit.

Regardless of whether there is a `precondition`, when a successful Job did not change any deliverable, the whole record directory of that Run (such as the plan, result, evidence, and logs) and the Run JSON are removed from the Git diff, and the commit and the review before integration are omitted. The runner compares the contents and modes of the changed files before and after the execution and the diff between the HEADs, and excludes from the judgment the records of that Run itself, `generated/`, and the locks of exec. Child exec events and grade results are treated as changes to deliverables. A Run without changes is saved on the machine as `noop`, and the prevention of duplicate execution for the same input and execution slot, and the checkpoint, are maintained. If there are records of earlier attempts, they are restored, and the existing failure history is not deleted. Failure and partial completion are not treated as no change. In-place execution without an initialized Git repository is recorded as before, and in a repository before its first commit the judgment uses only the file diff.

The plan, result, evidence, and Run JSON of a Job and the records of its review are kept as local records in `runs/job/` and are not committed. Accepted records are copied to the caller after integration, and then the worktree is removed. Changes to reports only are left to the daily publication.

After the output commit, the runner creates a plan/result with `mode: review`. The review executor checks the score, verdict, findings, and failed documents against the done criteria of the Job, but does not correct the job run output. When the Run is `succeeded` and the verdict is `complete` or `complete-with-findings`, and also when the Run is `partial` and the verdict is `complete-with-findings`, the runner merges into the current integration destination with `--no-ff` and removes the worktree and exec branch. A routine that integrated `partial` records `last_result: partial`, and `routine list` also shows the partial success. When the Run failed, when the review is unfinished, or when the verdict is any other value, the runner does not integrate; it keeps the worktree and leaves the reason in `last_result: failure` and `last_reason` of the routine, the review result, and the job run JSON.

#### 1.1.1. Checking, integrating, and discarding a waiting Run

For a Run for which `[routine-job] waiting` appeared, check the displayed worktree and the `exec/<project-id>-<run-id>` branch.

```bash
git -C <worktree> status --short
git -C <worktree> log --oneline --decorate -3
git diff <integration-branch>...exec/<project-id>-<run-id>
```

When a human has checked the review result and the diff and decided to integrate, confirm in the checkout of the integration destination branch that nothing overlaps uncommitted changes, and then integrate with `--no-ff`. After integration, remove the worktree and delete the merged branch.

```bash
git merge --no-ff exec/<project-id>-<run-id>
git worktree remove <worktree>
git branch -d exec/<project-id>-<run-id>
```

When you have decided to discard it, first check the review result and the job run evidence. After confirming that the unintegrated records are not needed either, force the removal of the worktree and delete the branch. This operation loses unintegrated commits, so perform it only when a human has explicitly decided to.

```bash
git worktree remove --force <worktree>
git branch -D exec/<project-id>-<run-id>
```

### 1.2. Leases and publishing records

`policy.lease` is `true` by default and prevents multiple clones from competing for the same scheduled run. Set it to `false` only for routines that may be duplicated, such as regenerating the dashboard and the watch. The lease marker is sent to a dedicated branch that is not integrated, and the execution records of Jobs and the watch are excluded with `.gitignore` and kept locally. Idempotency and the checkpoint are restored from the records of each clone.

The reports of routines are handled in the following two groups.

- Reports on local state: Reports written by reading the working tree and execution records of that clone. Their content differs between clones, so run them in each clone without taking a lease, exclude them with `.gitignore`, and do not publish them with `routine publish`. The reports of the watch (`watch-scan`), `night-orchestrator`, and `trace stale --report` belong here. The default exclusions of `config init` include `reports/watch-scan/`, `reports/night-orchestrator/`, and `reports/trace-stale/`.
- Reports on shared state: Reports whose content is the same whichever clone writes them. Only these are published with `routine publish`. Leave checks of the state of origin (such as integration tests) to CI.

Decide which group a report belongs to by the content of the report that the Job writes, not by the name of the routine.

Reports on local state that are already tracked are within the range of the protection of the register (`register branch-guard`), so they cannot be removed from the index on the integration branch and continue to be tracked. Only new reports are kept locally by the exclusion.

In the clone that gathers reports on shared state, call `specdojo routine publish --project <project-id>` once a day, for example at the end of the night processing, and then take in only the reports with `register branch-merge`. Within the same publication slot of a UTC date, no additional commit is created, and reports added later are carried over to the next day. `routine` in the [[specdojo:command-reference-exec|CLI Command Reference (exec)]] is the authoritative source for the branch name, the handling of communication failures, and the migration of existing records.

### 1.3. Executing multiple actions in sequence

Normally, specify one Job in `action`. When you want to guarantee the order of multiple independent units of delegation on the same execution occasion, specify an array of one or more elements in `action`. Each element has `kind: job`, the Job to refer to, and the inputs.

```yaml
id: rtn-staged-execution
enabled: true
interval: 1d
action:
  - kind: job
    job: job-exec-auto
    inputs:
      strategy: fifo
      parallel: "1"
  - kind: job
    job: job-exec-auto
    inputs:
      strategy: critical-first
      parallel: "2"
  - kind: job
    job: job-final-check
    inputs:
      mode: strict
```

The array is executed synchronously one stage at a time from the beginning, and the next stage starts after the preceding stage completes. Even when a stage in the middle is `failure`, `partial`, or `skipped`, the remaining stages continue, so that a later stage can pick up what failed. The overall result is aggregated in the priority order `failure`, `partial`, `skipped`, `success`. That is, it is `failure` if even one stage failed; `partial` if there is no failure and even one stage was a partial success; `skipped` if there is neither and even one stage was skipped; and `success` only when all stages succeeded. Waiting between stages and switching to interruption on failure are not provided.

After an array action is executed, the `index` (starting from 1), `kind`, and `result` of each stage are recorded in `last_action_results`, in addition to the normal `last_result`. An action that is a single object does not record `last_action_results`, and the existing state format is maintained.

```json
{
  "last_result": "failure",
  "last_action_results": [
    { "index": 1, "kind": "job", "result": "failure" },
    { "index": 2, "kind": "job", "result": "success" },
    { "index": 3, "kind": "job", "result": "success" }
  ]
}
```

### 1.4. specdojo actions that do not go through exec

A command that does not call an agent and only reads and generates derived files can be started directly as a specdojo subcommand with `action.kind: specdojo`. It does not go through `exec run`, so it takes no execution lock and is not skipped even while grade or register is running. `args` cannot include `exec` or `--project`; the routine adds `--project`.

```yaml
id: rtn-dashboard-refresh
enabled: true
trigger:
  cron: "0 * * * *"
  timezone: Asia/Tokyo
policy:
  missed_run: skip
  overlap: skip
action:
  kind: specdojo
  args: [build, --only, dashboard]
```

`dashboard build` remains as an entry point for compatibility, but use `build --only dashboard` for new routines. Use `kind: job` for processing that calls an agent or changes deliverables.

Because there is no Job Definition, no job run or evidence is created. Follow “Due judgment and execution” for where the execution history and failure records are saved.

In prj-0001, the following routines take this form. Check whether each is enabled or stopped with `specdojo routine list`, and the reason in the comments of each `rtn-*.yaml`.

| routine                  | Firing (Asia/Tokyo)                                                  | What it starts                                                                 |
| ------------------------ | -------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| `rtn-dashboard-refresh`  | Minute 0 of every hour                                               | Regeneration of the dashboard                                                  |
| `rtn-exec-watch-scan`    | `interval: 30m` (hourly in an environment that calls `--due` hourly) | `orchestrator watch-scan`                                                      |
| `rtn-trace-stale-report` | 6:00 every day                                                       | `trace stale --report` (“Morning report on documents whose basis has changed”) |
| `rtn-reports-publish`    | 7:00 every day                                                       | `routine publish` (“Leases and publishing records”)                            |

For the records, remedies, diagnosis, and suspension of the watch (`rtn-exec-watch-scan`), see “Watching for stopped executions”, “Applying remedies to stopped executions”, “Coexisting with an orchestrator left running”, and “Proposed diagnoses of stops that need a decision” in the [[specdojo:exec-watch-guide|Execution Watch Guide]]. A failure, timeout, or attempt limit of the diagnosis does not make the routine fail, and it proceeds to the next watch.

#### 1.4.1. Morning report on documents whose basis has changed

`rtn-trace-stale-report` writes a list of the documents whose basis (`evidence_refs`) has changed to the morning report in `<execution_path>/reports/trace-stale/`. It is placed after `rtn-grade-recheck` at 5:00, so that it reflects the records updated by `pass` of the overnight grade.

For a document that appears in the list, look at the changed basis and commit. If it needs to be corrected, correct it with edit and grade; if it does not, update the record with `trace confirm <path> --reason <text> --by <name>`. See “trace stale / trace confirm” in the [[specdojo:command-reference-deliverables|CLI Command Reference (Deliverables and Planning)]] for the details of the steps.

### 1.5. Single-stage evaluation with grade

For the periodic evaluation of Kata and deliverables, the following routines delegate to a Job that starts `grade run`. `grade` in the [[specdojo:command-reference-grade|CLI Command Reference (grade)]] is the authoritative source for the evaluation flow of `grade run`, the detection range of the selection conditions, the exit codes, and the resumption mechanism; only the settings specific to periodic execution are shown here. Grading deliverables requires `catalog_path` of the project.

| routine                         | Firing (Asia/Tokyo) | Job                     | Target                               | `limit` | `missed_run` |
| ------------------------------- | ------------------- | ----------------------- | ------------------------------------ | ------- | ------------ |
| `rtn-grade-deliverable-recheck` | 1:00 every day      | `job-grade-deliverable` | Markdown deliverables of the catalog | 10      | `skip`       |
| `rtn-grade-recheck`             | 5:00 every day      | `job-grade-kata`        | All types of Kata (`kind: all`)      | 15      | `skip`       |
| `rtn-grade-kata`                | 2:00 on Mondays     | `job-grade-kata`        | All rulebooks                        | None    | `latest`     |

The two rechecks use `missed_run: skip` so that execution slots missed while the container was stopped are not carried over into the daytime, which avoids competing with interactive register execution.

- Handling while stopped: Check whether each routine is enabled or stopped, and the reason, in `enabled` and the comments of each `rtn-*.yaml`.
- Evaluator: Designate it with the required input `by` of the Job (an agent in the registry). There is no default value, so before enabling the routine, confirm that `by` is in its `inputs`. If it is not specified, the Job stops before starting `grade run`. Specify the substitute evaluator for a rate limit in `fallback_by`.
- Selection conditions: The two rechecks set all of `dependency_changed`, `rulebook_changed`, `unreviewed`, `changed_only`, `ungraded`, `incomplete`, and `rubric_outdated` to `"true"`, and choose up to `limit` documents in lexicographic order from the union of the documents that match. `period` is used only to display the target period, and is not used for the identity of an execution or resumption.
- No targets: `task.precondition` of the Job first selects with the same conditions. When there are neither documents to process nor documents that are only reported because they reached the limit of consecutive failures, no job run is created and `skipped` is returned to the routine.
- Resumption: A retry of the same job run skips the completed documents. A failed document is retried from the failed stage in the next execution slot. By default, when it fails 3 times in a row, it is removed from the evaluation, and the `retry exhausted:` line of the result asks for a response by a human.
- Handling of results: Only a mixture of completion and failure (exit code 2) proceeds to review as `partial`. The review may choose `complete-with-findings` only when there is at least one completed document and the failed documents can be retried with `--incomplete` next time. A Run in which all documents failed, or that has a rate limit, an interruption, or documents not started, is not integrated and is set to `waiting`.

There is no periodic path for re-evaluating everything. `rtn-grade-kata` remains `enabled: false`, and the two rechecks handle the daily re-evaluation. To reflect a change that no selection condition detects, such as a change to viewpoint definitions, run `tools/grade/run-per-document.sh` manually without selection conditions, only in the repository of SpecDojo itself. Users of the npm package cannot use this script.

When the rubric is revised, re-evaluating everything at once would reach the usage limit of the agent, so `rubric_outdated` lets the re-evaluation proceed little by little within the overnight limit on the number of documents. Count the documents whose results under the old rubric remain by the number of output lines of the following commands; the re-evaluation is complete when the count reaches 0. The estimated number of days is the remaining count divided by the limit, but it takes longer on days when the slots are shared with other selection conditions.

```bash
specdojo grade list --target kata --project prj-0001 --rubric-outdated | wc -l
specdojo grade list --target deliverable --project prj-0001 --rubric-outdated | wc -l
```

## 2. Due judgment and execution

The last execution time and result are recorded in `routine-state.json` on the machine, and a routine is judged due when its `interval` has elapsed or when `trigger.cron` has a scheduled run that has not been executed. For an array action, the results per stage are also recorded in the same state. Multiple starts are prevented by a lock in the same storage location. The running process refreshes the lock every few seconds, so a `routine run` started later stops with `Another routine run is in progress` even during an execution that continues for hours. A lock whose refreshing stopped because the process went down is reclaimed by the next execution after 30 seconds. The state is written per routine, and does not overwrite the records of routines written by other executions.

The execution history is appended to `routine-runs.jsonl` in the same storage location, one line per execution. Each line has `routine_id`, `scheduled_for`, `started_at`, `completed_at`, `result`, and `job_run_ids`, and follows `docs/specdojo/schemas/v1/routine-run.schema.yaml`. The latest state is used for the due judgment, and the appended history for the display of daily results in the dashboard.

The storage location is `$XDG_STATE_HOME/specdojo/<repository-key>/routines/<path-key>/`, or under `~/.local/state/specdojo/` if the environment variable is not set or is a relative path. The repository key is the SHA-256 of the real path of the Git common directory (the real path of the repository if there is no Git), and the path key is the SHA-256 of the relative path of the routine definitions from the repository. The location is shared between linked worktrees, and other repositories and other routine trees are kept separate. You can check the actual path with `where routine`. At the first `routine list`, normal execution, or dashboard aggregation, the state and history of the old `generated/` are copied, and new files are not overwritten if they exist. The old files are left for recovery but are not referred to afterward. Stop the routine processes of the old version before the migration. To carry over the state to another machine, copy this storage location separately.

Only for an execution whose result is `failure` and whose related job run IDs are empty, `<execution_path>/routines/failures/<routine-id>/<UTC>-<random number>.json` is left for local diagnosis. It contains the same fields as the history and `run_id` (the same as the file name), and confidential values in the reason are masked. This record is not committed, so include it in the `.gitignore` exclusions that `config init` shows. If there is a job run, its records are used for diagnosis. The history of success, skip, and no change is saved only on the machine, and the dashboard also refers to the same state and history. The lock is outside the document tree, so no exclusion setting is needed for it.

Both `action.kind` of a single object and `kind` of each element of an array accept `job` and `specdojo`. `specdojo` does not create a job run, as described in “specdojo actions that do not go through exec”. For `job`, the routine generates a unique job run from `job-*.yaml` and delegates to `exec run --job`; the Job Definition handles the command, the types and ranges of the inputs, and the idempotency key. The old kinds `register` / `exec-auto` / `exec-resume` / `exec-cycle` were abolished on 2026-09-09 and migrated to equivalent command Jobs.

| Job                  | Behavior                                                                                                                  |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `job-register-sweep` | Narrows down the register with flat list inputs, and executes the selected items in the same way as `exec run --register` |
| `job-exec-auto`      | Executes `exec run --auto`                                                                                                |
| `job-exec-resume`    | Executes `exec resume --due`                                                                                              |
| `job-exec-cycle`     | Executes `exec cycle`                                                                                                     |

The following example starts the weekly report Job at 17:00 every Friday (Asia/Tokyo).

```yaml
id: rtn-weekly-report
enabled: true
trigger:
  cron: "0 17 * * 5"
  timezone: Asia/Tokyo
action:
  kind: job
  job: job-weekly-report
  inputs:
    period: "{{scheduled_at | iso_week}}"
policy:
  missed_run: all
  overlap: skip
```

```bash
# Execute all due routines together (intended to be called from cron / CI)
specdojo routine run --project <project-id> --due

# Execute a specific routine immediately, regardless of the due judgment
specdojo routine run --project <project-id> --id rtn-daily-register-sweep

# Check what would be executed (neither executes nor records last_run)
specdojo routine run --project <project-id> --due --dry-run
```

An action with `kind: job` passes `--if-busy skip` to what it delegates to (it is not passed for `kind: specdojo`). When `exec run` or `exec resume` of the same project is running, it does not wait; it records the following and ends. It does not retry within a single routine execution, and leaves it to the next `routine run --due`.

```text
[routine] skipped rtn-daily-register-sweep: job action skipped
[routine] rtn-daily-register-sweep: busy skip 1/24, retried on the next routine run --due
```

A skip because of the lock of another run (busy) is not treated as a finished scheduled run. For a cron routine, if `missed_run` is `latest` or `all` (including when omitted), `last_scheduled_for` is not advanced, and the scheduled run is executed again at the next `routine run --due` when the project is free. With `latest`, if a newer scheduled run has already come due, only the newer one is executed. With `all`, even if later scheduled runs remain within the same execution, those after the busy one are not executed and are carried over to the next time. An interval routine becomes due at the next time without waiting for the interval to elapse while `busy_skip_count` is positive. A routine that uses leases does not put a completion marker on a scheduled run that waits for re-execution, and removes the running marker it took. Therefore both the next `routine run --due` of the same clone and the other clones can take and execute that scheduled run. When consecutive busy skips exceed 24 (about 1 day with an hourly `routine run --due`), the scheduled run is treated as finished, and the fact that the limit was reached is left in `last_reason` and in `reason` of the history. A cron routine with `missed_run: skip`, a skip by the precondition of a Job, and a failed scheduled run are not executed again, as before. Each line of the history records the breakdown of skips in `skip_reason` (`busy` / `precondition` / `lease`), waiting for re-execution as `retry_pending: true`, and a scheduled run that bypassed the competition with `routine run --force` as `forced: true`. You can check the state and the recent history with `routine status`.

`last_result` in `routine-state.json` is recorded as `running` when the execution starts, and is updated to one of `success`, `partial`, `failure`, and `skipped` when the execution completes. During execution, the previous result and reason are not kept, and the last execution column of `routine list` shows `(running)` (e.g. `2026-10-15T21:00:03Z (running)`). Even if `running` remains displayed because, for example, the execution process ended abnormally, the next due judgment is based on the time of `last_run` (`last_scheduled_for` for cron), so the next execution occasion is not affected. `partial` is a state in which the integration of what completed and the waiting for retry of what failed are mixed, and `routine list` shows `(partial)`. `skipped` is not added to the number of failures or to the exit code. Its breakdown (`busy` / `precondition` / `lease`, the same as `skip_reason` in the history) remains in `last_skip_reason` of `routine-state.json`. `routine list` shows `(skipped)` after the last execution time.

### 2.1. cron settings in a devcontainer

This is a configuration example of the project repository that develops SpecDojo (the repository in which `prj-0001` is placed). The CLI repository in which this document is placed does not have the following files. `.devcontainer/specdojo-routine.cron` of the project repository is managed as the template of the cron settings; when the container starts, `.devcontainer/post-start.sh` fills in the absolute path of the workspace, registers it in `/etc/cron.d/specdojo-routine`, and starts cron. This is not a user crontab, so it is not displayed by `crontab -l`.

The current template checks for due routines at minute 0 of every hour (Asia/Tokyo) while the devcontainer is running. The target is the project determined by the branch name of the working tree where cron runs, or `current_project` (`prj-0001`) of `.specdojo/specdojo.config.json` when the branch does not determine one. Each `rtn-*.yaml` determines which routine runs at which time. The following is an excerpt; the lines of environment variables such as `SHELL` and `PATH` are omitted.

```cron
TZ=Asia/Tokyo
CRON_TZ=Asia/Tokyo

*/5 * * * * node /usr/bin/date -u +\%Y-\%m-\%dT\%H:\%M:\%SZ > __WORKSPACE_DIR__/logs/routine-cron-heartbeat.log
0 * * * * node cd __WORKSPACE_DIR__ && node_modules/.bin/specdojo routine run --due >> logs/routine-exec-cycle.log 2>&1
```

Check what is registered and the running state with the following commands.

```bash
# Content registered in /etc/cron.d
sudo cat /etc/cron.d/specdojo-routine

# cron process
pgrep -a cron

# routine definitions and due state
specdojo routine validate --project prj-0001
specdojo routine list --project prj-0001

# Check only what would be executed (no execution or state update)
specdojo routine run --project prj-0001 --due --dry-run

# Log after cron execution (the file does not exist before the first execution)
tail -n 100 logs/routine-exec-cycle.log

# Check that the cron daemon is alive. Updated every 5 minutes while running
cat logs/routine-cron-heartbeat.log
```

When the status check just after starting cron fails, `post-start.sh` does not ignore the failure and exits. A stop after the start cannot be distinguished from “no due targets” by `routine-exec-cycle.log` alone, so use as the detection condition that the last time in `routine-cron-heartbeat.log` has not been updated for 10 minutes or more. cron is not executed at times when the devcontainer is stopped. Also, the start time of the external cron and `trigger.cron` of a routine definition are independent settings. In a setup that must perform the due judgment at a specific time, make the time and time zone match in `.devcontainer/specdojo-routine.cron` and the target `rtn-*.yaml`. To fix the target project, add `--project <project-id>` to `routine run` in the template. Without it, the target may change when you switch the branch of the working tree. When you change the template, restart the container so that `post-start.sh` registers it again, and then check with the commands above.

## 3. Delegation to execution paths

State tracking follows the rules of the schedule execution or register execution that the Job calls. As the result of firing, a routine records `last_run` and `last_result`, and also `last_action_results` for an array action.

- See the [[specdojo:exec-operation-guide|exec Operation Guide]] for a comparison of the execution paths.
- See the [[specdojo:job-definition-standard|Job Definition Standard]] for the criteria for dividing responsibilities between routines and Jobs, and [[sysd-job-execution|Job Execution Design]] for the mechanism that creates a job run for each period or revision, as with weekly reports and the translation of changed documents.
- See “Approving the done criteria and putting an item in the night queue” in the [[specdojo:register-operation-guide|Register Operation Guide]] for the roles of routines, Jobs, and `orchestrator night` in overnight runs and when to use manual execution instead.

### 3.1. Searching existing items again and repeating execution units

Distinguish the following four types.

| Type                               | Example                                                    | Handling in current routines                    |
| ---------------------------------- | ---------------------------------------------------------- | ----------------------------------------------- |
| Searching existing items again     | Work through up to 3 open high-priority todos every day    | Pass the inputs to `job-register-sweep`         |
| Continuing an existing plan        | Proceed with Ready Schedule tasks at night                 | Pass the inputs to `job-exec-auto`              |
| Repeating new execution units      | Create the weekly report of each week                      | Generate a Run for each period with `kind: job` |
| Repeating the diff of a checkpoint | Translate the documents updated since the previous success | Use the checkpoint of the Job                   |

`interval: 1w` judges whether 7 days have elapsed since the previous execution. Define a schedule on the calendar, such as “17:00 every Friday”, with `trigger.cron` and `trigger.timezone`. Handle missed execution slots with `policy.missed_run: skip|latest|all`. `skip` executes only when the current minute matches the cron expression, and does not execute again the slots missed while stopped. Duplicate starts during execution are prevented by the lock in “Due judgment and execution”, with or without `policy.overlap`.

### 3.2. Sequential execution (exec-cycle)

When you want to run the resumption of deferred tasks and the automatic execution of Ready tasks one after the other, splitting `job-exec-resume` and `job-exec-auto` into separate routines makes the execution order depend on the enumeration order of the routine files or the differences in cron times between routines. When the preceding routine takes longer than expected, the subsequent routine is skipped as busy and does not proceed until the next firing.

`job-exec-cycle` executes the following 5 steps in sequence in a fixed order with one routine. The order of the steps does not depend on the order of routine file names or differences in cron times.

1. `exec resume --due` (resuming retryable usage-limited tasks whose resume time has come)
2. `index build` (rebuilding `.specdojo/doc-index.json`)
3. Regeneration of old tracks (`schedule build --force` for each track that needs it)
4. Recalculation of the schedule state (`exec validate` and `exec refresh`)
5. `exec run --auto` (executing Ready tasks; when `loop` is specified, repeated until no Ready tasks remain)

Step 3 is executed only when there is no `sch-track-<track>.yaml`, or when the update time of `sch-strategy-<track>.yaml` is newer than the track. This is the same judgment as the warning of `exec validate`. If there is no such track, the command and log of step 3 are omitted. When regeneration fails, it does not proceed to state recalculation or auto execution with the old track. Automatic regeneration is limited to `exec cycle`, and the behavior of a single `exec run` and `exec refresh` does not change.

`index build` is placed before the state recalculation so that the plan generation of Ready tasks can refer to deliverables newly created by the immediately preceding step (`resume`, or what the previous routine execution left behind). Without it, subsequent tasks of the same project may be unable to resolve, by wikilink/ID reference, a deliverable that another task newly created, and the warning `Unresolved ID reference` may remain in the generated plan. When `loop` is specified, `index build` → regeneration of old tracks → `exec refresh` are executed again in this order also each time the auto step moves to the next round. This not only resolves the deliverables newly created in the previous round, but also lets tasks of the next track that were added by a strategy update be chosen as Ready from the next round of the same cycle.

The entire sequence runs under a single project execution lock. Manual execution, other routines, and `exec run` / `exec resume` in CI cannot interrupt between steps. A subsequent step does not take the lock again by itself, so the subsequent steps of the same routine execution are not skipped as busy either.

The failure policy per step is as follows, and the result of each step is output in `[cycle] summary: ...`.

| step       | Handling on failure                                                                                                         |
| ---------- | --------------------------------------------------------------------------------------------------------------------------- |
| `resume`   | Does not interrupt even when a task is deferred again or fails. Continues executing Ready tasks that do not depend on it    |
| `index`    | `index build` is the premise for resolving references in subsequent steps, so if it fails, the remaining steps are canceled |
| `schedule` | If the regeneration of an old track fails, the state recalculation and the auto step are canceled                           |
| `refresh`  | `validate` / `refresh` are the premise for choosing Ready tasks, so if they fail, the auto step is canceled                 |
| `auto`     | Records the failure. There are no steps after it                                                                            |

When any step fails, the whole routine execution fails (exit code 1), and `failure` is recorded in `last_result` of `routine-state.json`. The `--if-busy` policy (`skip` by default via a routine) is applied only when the project is busy at the start, and the execution is recorded as `skipped`. Even when there are 0 targets to resume, it proceeds to the state recalculation and auto execution.

```yaml
id: rtn-exec-cycle
enabled: true
interval: 30m
action:
  kind: job
  job: job-exec-cycle
  inputs:
    strategy: critical-first
    parallel: "2"
    loop: "true"
    max_rounds: "5"
```

`strategy` / `loop` / `max_rounds` are applied to the auto step, and `parallel` to both the resume step and the auto step. You can continue to use `exec resume` / `exec run --auto` on their own; from a routine, refer to the corresponding Job.
