---
specdojo:
  id: specdojo:job-sequence-guide
  type: guide
  status: draft
  translated_from:
    locale: ja
    source_hash: ab8ce42d46eb1ff54c4851305c5b0a5d50244f7dd66e8d62c138a971598215c4
    date: "2026-12-24"
---

# Examples of Sequential Jobs

This is an example in which the runner runs, in order, resuming a stopped Schedule task → the auto loop of a track → the next register item → grade → docs build. Copy `docs/ja/specdojo/samples/job-sequence.yaml` to the project's `jobs_path` and use it. See the [[specdojo:job-definition-standard|Job Definition Standard]] for value constraints and the record format.

**Audience**

- Developers and operators who run exec, grade, and checks sequentially in one batch, such as overnight

**What you will learn from this document**

- An example definition of a sequential Job, starting it by hand and from routine / cron, checking the results, and retrying

**What to read next**

- [[specdojo:job-definition-standard|Job Definition Standard]]
- [[specdojo:routine-operation-guide|routine Operation Guide]]

## 1. Running by hand

1. Copy the sample to `jobs_path`. The `docs-build` step calls `docs:build` of SpecDojo itself, so in another repository, replace it with a check that is already installed.
2. Following the table below, set the input values to targets that actually exist.

   | Input             | What to specify                                                                                                                                  | Steps that use it      |
   | ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------- |
   | `resume_task`     | ID of a Schedule task that is stopped and can be resumed with `exec resume`. The step succeeds when its state becomes `done`                     | `resume`               |
   | `track`           | Track to advance with the auto loop                                                                                                              | `auto-track`           |
   | `track_end_task`  | ID of the task used to judge that the auto loop is complete (the task that finishes last in the track). The step succeeds if its state is `done` | `auto-track`           |
   | `schedule_state`  | `generated/state.json` in `execution_path`. `exec refresh` at the end of each step brings it up to date, and the task state is read from it      | `resume`, `auto-track` |
   | `register_item`   | ID of the register item to run                                                                                                                   | `register`             |
   | `register_ticket` | Path of the ticket of the same item as `register_item`. The state of the ticket is used to judge the step                                        | `register`             |
   | `grade_path`      | Path of the deliverable to evaluate                                                                                                              | `grade`                |

3. Validate the definition, and check the resolved steps and the state references with a dry run.

   ```bash
   specdojo job validate --project prj-0001
   specdojo exec run --project prj-0001 --job job-sequence \
     --input resume_task=T-EXAMPLE-document-020 track=example \
     track_end_task=T-EXAMPLE-document-090 \
     schedule_state=docs/ja/projects/prj-0001/execution/generated/state.json \
     register_item=PJR-XXXX \
     register_ticket=docs/ja/projects/prj-0001/controls/project-register/pjr-xxxx-example.md \
     grade_path=docs/ja/product/example.md --dry-run
   ```

4. Remove `--dry-run` and run it.

In addition to the exit code, resume and auto check the task state after refresh, and register checks the state of the ticket. grade exits with a non-zero code if the pipeline of the selected document does not complete, so its exit code is used. The example shows `on_failure: continue`, which tries build even after grade fails, but the Run as a whole stays failed.

## 2. routine and cron

Refer to the same Job from the routine's `action`. Put `rtn-sequence.yaml` in `routines_path`, and match the inputs to the targets in the same way as in the manual example. Check the execution targets and agent settings before operating it.

The inputs in the following example are fixed values. In rounds after `resume_task` becomes `done`, the `resume` step fails and the whole run stops, so update inputs such as `resume_task` and `register_item` for each run. If you do not want to fix the resume target in a daily periodic run, use a definition in which `--task` in the `resume` step is replaced with `--due` (resuming tasks that were deferred by a usage limit and are now due), and `completion` of that step and `resume_task` (in both `inputs` and `run.idempotency_key`) are removed.

```yaml
id: rtn-sequence
name: Overnight sequential run
enabled: true
trigger:
  cron: "0 1 * * *"
  timezone: Asia/Tokyo
action:
  kind: job
  job: job-sequence
  inputs:
    resume_task: T-EXAMPLE-document-020
    track: example
    track_end_task: T-EXAMPLE-document-090
    schedule_state: docs/ja/projects/prj-0001/execution/generated/state.json
    register_item: PJR-XXXX
    register_ticket: docs/ja/projects/prj-0001/controls/project-register/pjr-xxxx-example.md
    grade_path: docs/ja/product/example.md
policy:
  missed_run: latest
  overlap: skip
```

cron only moves to the repository and starts `routine run --due`. For example, call `cd /path/to/repository && specdojo routine run --project prj-0001 --due` every 5 minutes. The runner itself waits, starts each step, and judges completion, so it does not depend on the conversation features of Claude Code, Codex, and so on.

## 3. Results and retries

Check success, failure, or deferral, the exit code, the reason, and the reference to each command evidence in `attempts[].steps` of the job run JSON. The upper limit on waiting to acquire the project lock is the 3600 seconds set in the definition. grade's own lock is also waited for with `--if-busy wait`. `timeout_seconds: 7200` in the grade step is the upper limit of the run time, including waiting and processing; when it is exceeded, the process is stopped and the step is deferred.

When you rerun with the same `--scheduled-at` (`scheduled_at` in the Run JSON) and inputs, the next attempt of the failed Run runs from the beginning. The same run slot of a completed Run is not run twice. However, `exec resume --task` returns exit code 1 for a task in a state that cannot be resumed (such as `done`). Therefore, recover as follows.

1. If the `resume` step has not succeeded, check that the task is in a state that can be resumed with `exec resume`, and rerun with the same `--scheduled-at` and inputs.
2. If the `resume` step succeeded and a later step failed or was deferred, rerunning stops at the first step. From the resolved `command` entries in `task.steps` of the Run JSON, run by hand, in order, those of the steps that have not succeeded; the user checks the state. If grade is run with the recorded `--run-id` (derived from `job_run_id`) as is, the same evaluation is resumed.

A new `--scheduled-at` becomes a new Run, which also starts from the `resume` step, so change `resume_task` to a task that can be resumed. Follow the [[specdojo:routine-operation-guide|routine Operation Guide]] for the failure and deferral history of the routine itself and the handling of run slots.

## 4. Writing steps for Windows

A step's `command` runs with `/bin/sh -eu -c` on Linux and macOS, and with `cmd.exe /d /s /c` on Windows (including when started from Git Bash). A routine's `action.kind: job` also runs the same steps.

Unlike the steps, the agent commands (`command_template`) that `exec run` and so on start from within a step run with `bash.exe` of Git for Windows on Windows (“Startup on Windows” in the [[specdojo:exec-config-guide|exec Configuration Guide]]). The following cautions apply only to the `command` of a step. Write steps that run on both kinds of OS as follows.

- Put multiple commands on one line and join them with `&&`. If a `|` block has line breaks, `cmd.exe` runs only the first line. Lines folded with `>-` become one line, so they can be used as is. The `resume` and `auto-track` steps in the sample are two lines with `|`, so when using them on Windows, rewrite them as one line joined with `&&`.
- Use double quotes. POSIX shell syntax such as single quotes, `$(...)`, `$VAR`, and `<<EOF` does not work in `cmd.exe`. Pass environment variables through SpecDojo inputs (`{{inputs.<name>}}`).
- `{{specdojo}}` is expanded to a quoted invocation of the CLI for the shell of that platform.
- For a step that really needs POSIX shell syntax, state in the description of the definition that it cannot be used on Windows, and run it on Linux, macOS, WSL, or a Dev Container.
