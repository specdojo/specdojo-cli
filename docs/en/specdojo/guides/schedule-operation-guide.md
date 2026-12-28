---
specdojo:
  id: specdojo:schedule-operation-guide
  type: guide
  status: draft
  translated_from:
    locale: ja
    source_hash: d4d89f1e9e6357c0407f99fcaa96e1ec8a6bcb1e2a5ff2d5fdd3c2fb753499e1
    date: "2026-12-28"
---

# Schedule Execution Operation Guide

This guide explains the steps for executing, automatically or manually, the tasks generated from the Schedule (`sch-track-*.yaml`). See the [[specdojo:exec-operation-guide|exec Operation Guide]] for a comparison of the three execution paths (schedule / register / routine) and how to choose among them, and the [[specdojo:schedule-design-guide|Schedule Design Guide]] for the design of the Schedule itself.

**Audience**

- Developers and operators who execute the tasks of the Schedule automatically or manually

**What you will learn from this document**

- The flow of automatic execution and its cautions, each step of manual execution, and how to check the plan before executing it

**What to read next**

- See the [[specdojo:exec-config-guide|exec Configuration Guide]] for the agent settings.
- See the [[specdojo:exec-worktree-guide|exec worktree Operation Guide]] for performing worktree isolation in separate steps.
- See the [[specdojo:plan-result-lifecycle-guide|plan/result Life Cycle Guide]] for the naming of plans / results and re-execution.

## 1. Automatic execution

This is the path in which `exec run --auto` chooses Ready tasks and executes them with worktree isolation and state tracking.

### 1.1. Automatic execution flow

```text
exec refresh
  -> output the Ready tasks to ready.json
exec run --auto [--loop]
  -> choose a Ready task
  -> resolve the agent from the phase requirements and .specdojo/agent-members.yaml
  -> generate the plan / result
  -> claim
  -> create the task worktree
  -> checkpoint commit on the exec branch
  -> run the agent command
  -> success: commit the result and deliverables / integrate as 1 commit on the integration destination / complete
  -> failure: update the result to blocked / block / keep the worktree
exec refresh
  -> update the next Ready tasks
end of the run
  -> combine the events that the runner wrote and the records of the run into 1 recording commit
```

With `--loop --parallel <n>`, up to `n` tasks are started first; after that, each time one agent finishes, the runner completes integration in the root, runs `exec refresh`, and puts the next Ready task into the free slot. It does not wait for the other running tasks to complete, so even when long and short tasks are mixed, the slots of the short tasks can be used continuously. Without `--loop`, only the up to `n` tasks chosen at the start are executed, and then it ends.

When a critical task (slack 0) fails, regardless of `--loop`, no new tasks are started, and it ends after waiting for the running tasks to end. It ends even if Ready tasks remain, so resolve the failure and then start it again.

Representative commands:

```bash
# Execute 1 batch and end
specdojo exec run --project <project-id> --auto --parallel 5

# Execute continuously until there are no Ready tasks
specdojo exec run --project <project-id> --auto --loop --parallel 5

# Execute in FIFO order
specdojo exec run --project <project-id> --auto --strategy fifo

# Choose up to 3 tasks only from the specified track (check before execution)
specdojo exec run --project <project-id> --auto --track data-flow-uc-rewrite --parallel 3 --dry-run

# Execute continuously until the same track has no Ready tasks
specdojo exec run --project <project-id> --auto --track data-flow-uc-rewrite --parallel 3 --loop
```

`--track <track>` limits automatic selection to one track. See “Choosing the execution location and the target track” in the [[specdojo:exec-operation-guide|exec Operation Guide]] for the conditions for combining it and the handling of wrong specifications. Specify the track name as in the file name `sch-track-<track>.yaml` (or `.yml`), case-sensitively; an error in the specification appears before the claim. If the target track has no Ready tasks, it ends normally. The order by the strategy is maintained, and dependencies and Ready are still calculated for the whole project.

See “Selection strategy” for `--strategy`, which changes the selection order.

`--loop` displays, in each round, the reasons and counts of waiting for change range reservations and for free provider slots, and in the round after a running task ends, it updates Ready and chooses again. Even when there is an unintegrated reservation, tasks can be chosen again once that reservation is released. When there are no running tasks and only waiting items remain, it ends without continuing to wait, so start it again after the external run completes or the unintegrated item is resumed. An item whose preparation or execution was actually attempted is not executed repeatedly in the same process.

### 1.2. Cautions during auto execution

`--auto` and `--loop` repeatedly make an integration commit per task on the current branch of the root (checkpoint commits are placed on the exec branch side, and copies of the plan / result / claim event remain uncommitted in the root until integration; copies that remain without being integrated are committed at the end of the run following `Recording execution records`). When you work by hand in the same working tree in parallel, note the following safety guards.

| Situation                                                                                                  | Behavior                                                                   |
| ---------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| Staged changes in the root index overlap the checkpoint targets                                            | Stops before the checkpoint                                                |
| Uncommitted changes in the root (excluding the copies placed by the runner) overlap the paths to be merged | Stops before the merge                                                     |
| The agent fails and the task becomes `blocked`                                                             | Keeps the worktree, and excludes the task from the Ready selection of auto |
| `doing` remains because the process was interrupted                                                        | Resume with `exec resume`                                                  |

Changes in the root that do not overlap the merge targets, including staged ones, are not a reason to stop and are kept as they are (“Handling of the working tree at commit and integration” in the [[specdojo:exec-operation-guide|exec Operation Guide]]).

Even during parallel execution, the runner serializes claim, checkpoint, merge, complete, and `exec refresh`. Only the agent processes run in parallel; state updates on the root side and the recalculation of Ready are processed one at a time.

The grade that the runner executes before generating a review plan saves its retry state per run in `<execution_path>/grade/generated/runs/<grade-run-id>/pipeline/`. Even when the grade agent or the application of its response fails, the shared `grade/pipeline/` is not changed, and the integration check of other reviews is not obstructed. The details of the failure are passed to the review plan and used for the review judgment according to the freshness of the evaluation results. The checkpoint of the authoritative evaluation results and done criteria details, and the detection of changes before integration, are still performed.

If execution stops before the checkpoint or merge, resolve the overlap at the displayed paths and then try again. The runner does not automatically commit changes made by other tasks or by hand. How to resolve the overlap and try again depends on the stage where it stopped.

- Stop before the checkpoint: Commit the targets in the root, or run `git restore --staged -- <path>` for each path. The latter only unstages the file and leaves its content. The runner has canceled the claim and returned the task to `todo`, so you cannot resume with `exec resume`. Run the same `exec run` again. Only when a task resumed with `exec resume` stopped does it remain `doing`, so run `exec resume` once more.
- Stop before the merge: The overlap remains even if you unstage the changes, so commit the target changes in the root or move them outside the working tree. The task is `blocked` and the worktree remains, so for an executor / reporter pipeline, resume from the integration with `exec resume --task <task-id>`; for a task that is not a pipeline, run `exec unblock` and then `exec resume`.

After the agent succeeds, before proceeding to commit / merge / worktree removal, the runner reconstructs the task state from the latest event log and validates whether the task can be completed, in the same way as `exec complete`. When the task is not `doing`, or the execution actor does not match the claim actor, it cancels the integration and keeps the deliverables unintegrated in the worktree. This prevents a state in which only the deliverables are integrated while the Schedule remains `doing`, even when another actor is specified with, for example, `exec resume --by`.

When a human works in parallel with auto execution, create a worktree on a separate branch and edit there.

```bash
git worktree add ../specdojo-edit -b <edit-branch>
```

### 1.3. Recording execution records

Only the events up to that point (claim) and the records of the run go into the integration commit. The complete written after the integration, the block of a failure or deferral, the unblock, release, and claim of a resumption, and the copies of the plan / result in the root that correspond to a kept worktree do not go into the integration commit. At the end of `exec run` (`--auto` and `--task --worktree` of the Schedule), `exec resume`, and `exec cycle`, the runner combines them into one recording commit. Whether it ends in success, failure, deferral, or resumption, no execution records are left in the working tree. In a project where `sync` is enabled, each event is committed to the dedicated exec-events branch when it happens, and does not go into the recording commit at the end of the run.

| What goes into the recording commit | Condition                                                                                                                       |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `exec/events/**/*.json`             | `by` is an agent in `.specdojo/agent-members.yaml` (an event that the runner wrote)                                             |
| Under `runs/schedule/<task-id>/`    | The plan, result, evidence, pipeline-state, and logs of the task of the events above (including attempts that were moved aside) |
| Under `conventions/`                | When at least 1 of the run records above is included                                                                            |
| `exec/stops/**/*.json`              | Records that a run or a scheduled queue stopped by `exec stop`                                                                  |

- Only uncommitted files in the root are targets, and runner records left by the previous run are also picked up at the end of the next run.
- A run that would not have all of `plan.md`, `result.md`, and `evidence.json` after the commit (such as a run that stopped at setup or before the executor started and left only the plan) is not recorded; it is left in the working tree, and the directory and the next operation are output to standard error. This is because, if it were committed, `exec validate --records-only` would fail due to the missing files. Resume the run to complete the records, or delete the directory if the run stopped before the executor started. Also when retrying with result.md removed, the whole run is removed if HEAD does not have its result.md.
- Events that a human wrote with, for example, `exec claim`, `complete`, `block`, or `release` (those whose `by` is not an agent), and the run records of human tasks, are committed by the person who records them, as before.
- The commit is serialized with the same scheduler lock as the integration, and on a conflict of index.lock, it waits for the release and retries (`run.git_index_lock_wait_seconds` in the [[specdojo:exec-config-guide|exec Configuration Guide]] for the waiting time). The pre-commit hooks (formatting, markdownlint, and the credential check of execution records) run as usual, and when the commit is refused because of a notation violation in result.md, it is retried with result.md removed.
- If it still cannot commit, the exit code of the run is not changed, and the remaining files and the next operation are output to standard error. Fix the cause and commit, or let the next `exec run` / `exec resume` redo the recording.
- When a kept worktree is integrated later and the recorded plan / result conflicts with the same file updated on the exec branch side, the conflict is resolved with the exec branch side (the latest records), only for the run records of that task.

The subject of a commit that records events leads with what happened, followed by the name of the task. The commits on the dedicated branch and the recording commit at the end of a run have the same form. As with the recording commits of the register, the language of the subject follows `output_locale` in the configuration (Japanese by default). The following table shows the English subjects.

| Event      | Subject                                   |
| ---------- | ----------------------------------------- |
| `claim`    | `docs(exec <task-id>): started: <name>`   |
| `block`    | `docs(exec <task-id>): blocked: <name>`   |
| `unblock`  | `docs(exec <task-id>): resumed: <name>`   |
| `complete` | `docs(exec <task-id>): completed: <name>` |
| `reopen`   | `docs(exec <task-id>): reopened: <name>`  |
| `release`  | `docs(exec <task-id>): released: <name>`  |
| `cancel`   | `docs(exec <task-id>): cancelled: <name>` |

- `<name>` is the name of the task with the name of the deliverable added, such as `Review (Business rules)`, because the name of the task alone does not say which deliverable the work is for. The deliverable is not added when the name of the task already contains it. When the name cannot be read from the Schedule, the task ID is used.
- When the subject exceeds 100 characters, its end is replaced with `…`.
- The body holds the kind of the event (`Exec-Event: <event>`) and the trace key (`Refs: <project-id>:<task-id>`), one line each.
- When the recording commit at the end of a run holds several events of the same task, the subject says what happened last. When it holds several tasks, they are lined up as in `docs(exec): completed: <name>, <name> / blocked: <name>`, and the body lists the tasks one per line. When it holds no event (such as only the records of `exec stop`), the subject is `exec(run): record execution events and run records`.
- Commits with the earlier subjects (such as `docs(exec): claim <task-id>`) remain in the history.

### 1.4. Selection strategy

`exec scheduler` and `exec run --auto` switch the selection strategy with `--strategy` (`critical-first` / `fifo`). The default is `critical-first`. However, if the member definition of `--by` has `scheduler_strategy`, `exec scheduler` uses that first.

`fifo` orders tasks from the earliest time they became Ready. For a task with preceding tasks, it uses the execution event `complete` of the last preceding task; for a task returned from completion, it uses `reopen`. When there are both, it uses the later one. When the times are the same, the order is decided by `phase_suffix`, the order in the track, and the character code order of the IDs (UTF-16 code unit order). The ID comparison for ties in `critical-first` also uses the same character code order. When the CPM calculation is not possible, tasks are chosen by the rank of `fifo`.

A task without preceding tasks is regarded as Ready from the beginning, and is placed, in the order of the plan, before tasks that became Ready after waiting for preceding tasks to complete. No record of the time a task entered the track is needed, and `schedule build` and `exec refresh` do not add execution events. `fifo_rank` in `ready.json` is the number of this rank starting from 1, and is 0 when not ranked.

`exec run --auto` also validates `--strategy`. It judges in the following order of priority: a wrong strategy, a Ready derived view that has not been created or is broken, no candidates, and the alternative rank used when the CPM calculation is not possible. When anything other than `critical-first` or `fifo` is specified, it chooses nothing, shows the values that can be specified, and fails.

## 2. Manual execution

This is the path in which a human proceeds in order, checking each stage that automatic execution performs together.

### 2.1. Manual execution flow

To split the processing of `exec run --auto` by hand, run the following in order. If you may claim the next task as is without checking it, run `exec scheduler` without `--dry-run` once instead of steps 2 to 4 (it performs automatic selection and the claim together).

`exec scheduler` is a command for claiming the next task without specifying a task ID. The following protections work at the claim.

- It obtains a project-level lock, so multiple runners do not claim the same task at the same time.
- It checks the role consistency between `owner` and the actor, and does not choose tasks whose role in charge does not match.
- When the same actor still has a `doing` task, it refuses, to prevent multiple claims.

To check only the selection result before the claim, add `--dry-run`. See “Selection strategy” for the order in which tasks are chosen.

```bash
# 1. Bring Ready and CPM up to date
specdojo exec refresh --project <project-id>

# 2. Check the next task
specdojo exec scheduler --project <project-id> --by <actor> --dry-run

# 3. Check the execution command and the agent resolution result
specdojo exec run --project <project-id> --task <task-id> --dry-run

# 4. Claim (when --msg is omitted, the fixed message "claim task" is recorded)
specdojo exec claim \
  --project <project-id> \
  --task <task-id> \
  --by <actor>

# 5. Execute
specdojo exec run --project <project-id> --task <task-id>

# 6. Record the completion (when --msg is omitted, the fixed message "complete task" is recorded)
specdojo exec complete \
  --project <project-id> \
  --by <actor>

# 7. Update the next Ready tasks
specdojo exec refresh --project <project-id>
```

When step 5 fails and the work cannot be continued, do not run `complete`; do one of the following. See “Returning a blocked task” in the [[specdojo:exec-operation-guide|exec Operation Guide]] for how to return.

- When a human decision or an external response is needed: `specdojo exec block --project <project-id> --task <task-id> --by <actor> --msg "<reason>"`
- When discarding the attempt and starting over: `specdojo exec release --project <project-id> --task <task-id> --by <actor>`

`--task` may be omitted for `exec complete`. When the actor specified in `--by` has exactly one `doing` task, that task is resolved as the one to complete. When there are none, it is an error; when there is more than one, it requires `--task <task-id>` to avoid ambiguity.

See the [[specdojo:exec-worktree-guide|exec worktree Operation Guide]] for executing with worktree isolation while a human checks each stage.

### 2.2. Checking the plan before executing it

You can generate the plan first, check and edit its content, and then execute it. `exec run --plan` does not record claim or complete events, so make the records before and after it in the following order. If execution fails, follow the failure-handling instructions for step 5 of “Manual execution flow”.

```bash
# 1. Generate the plan, and check and edit its content
specdojo exec plan --project <project-id> --task <task-id>

# 2. Claim
specdojo exec claim --project <project-id> --task <task-id> --by <actor>

# 3. Execute the checked plan (the path appears in the output of step 1)
specdojo exec run --project <project-id> --plan <execution_path>/runs/schedule/<task-id>/fixed/plan.md

# 4. Confirm the success, record the completion, and update the next Ready tasks
specdojo exec complete --project <project-id> --task <task-id> --by <actor>
specdojo exec refresh --project <project-id>
```

When a plan is generated from a task of the schedule, the whole plan with the `description` of the phase expanded is checked with markdownlint before formatting by Prettier and writing to the file. For a problem such as a missing blank line before a bulleted list (MD032), it displays the task ID, the path of the plan, the line number in the generated content, and the rule name and stops, without overwriting the existing plan. The displayed line number is for the plan before formatting, not for the strategy YAML. Correct the description in the strategy, update the track with `schedule build --track <track> --force`, and then regenerate the plan.

The conditions of the check are as follows.

- markdownlint used: The one in the repository in use takes priority, and if there is none, the installation on the SpecDojo side is used. If neither has it, generation stops, so run `npm install --save-dev markdownlint-cli` in the repository in use.
- Rules: It reads `.markdownlint.jsonc` / `.markdownlint.json` / `.markdownlint.yaml` / `.markdownlint.yml` directly under the repository (the first one that exists, in this order) and `.markdownlintrc`, including those in parent directories, and also resolves `extends`. If there are no settings, the standard rules of SpecDojo are used.
- Out of scope: Settings specific to CLI2 and custom rules of hooks are not checked.
- Handling of ignore: Even if the generation history is included in `.markdownlintignore`, the check at generation is performed.

The same check also works in the plan generation of `exec run --auto`, before the claim, the checkpoint commit, and the start of the agent. `--dry-run` of `exec run` (with both `--auto` and `--task`) does not generate a plan, so it does not check. Use `exec plan --task <task-id>` to check in advance.

To create a plan directly from the catalog for a deliverable that is not in the schedule, use `--deliverable <local_id>`.

```bash
specdojo exec plan --project <project-id> --deliverable <local_id>
```

See the [[specdojo:plan-result-lifecycle-guide|plan/result Life Cycle Guide]] for the naming, re-execution, and archiving of plans / results.
