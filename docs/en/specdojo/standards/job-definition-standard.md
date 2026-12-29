---
specdojo:
  id: specdojo:job-definition-standard
  type: standard
  status: draft
  translated_from:
    locale: ja
    source_hash: 816a93209245151ed99c5a7b753c78f42c53959aec27a4a2e1d484f507243826
    date: "2026-12-29"
---

# Job Definition Standard

This standard defines the boundary of the responsibilities that `job-*.yaml` takes on, and the conventions for describing `task`, designating agents, and validation. A Job defines either deterministic commands that the runner executes directly, or decisions to delegate to an agent.

## 1. Purpose and scope of application

- Target: All `job-*.yaml` placed under `jobs_path` of a project.
- Purpose: Separate deterministic execution from decisions delegated to an agent, so that the judgment of the agent is not spent on assembling commands.
- Position: This standard defines the norms for Job Definitions (`job-*.yaml`). It delegates the design of the execution model (job run, idempotency, and checkpoint) to [[sysd-job-execution|Job Execution Design]], and the operating procedures to the [[specdojo:routine-operation-guide|routine Operation Guide]] and the [[specdojo:command-reference|CLI Command Reference]].
- Terms: Resolving the inputs and template values of a Job Definition and creating a job run (hereinafter “Run”), which is a unit executed only once, is called materializing. A Run holds the resolved content, which does not change even if the Job Definition is changed later (it is frozen). Evidence refers to the record of commands and results that the runner leaves, and a checkpoint refers to values that a successful Run passes to the next Run.
- Machine validation: `docs/specdojo/schemas/v1/job.schema.yaml` is the SSOT for the required fields, types, formats, ranges of values, and permitted keys; do not define them twice in this document.

## 2. Basic policy

- Assign procedures to the runner and decisions to the agent. Follow “Criteria for separating decisions from procedures” for how to separate them. Set a Job that the runner executes to `mode: command` (hereinafter “command Job”), and write the entry point in `task.command`, or in `task.steps` when multiple entry points are executed in order.
- `task.command` is resolved at materialization and frozen into the Run, and the runner executes it directly outside the sandbox of the agent.
- A command Job that involves selecting targets may evaluate the selection first with the optional `task.precondition`. When the skip condition is met, neither a Run nor its accompanying files are created.
- When a command Job calls `specdojo exec` of the same project as a child process, the token of the project execution lock that the runner holds is inherited by the child. The child skips acquiring the lock again only when it has verified that the owner token matches, so the scope of mutual exclusion for the whole Job is maintained.
- Only for a command Job that needs a decision (interpreting observed results, isolating the cause of a failure, or proposing the next action), specify the reporter agent and the content of the decision in `task.analysis`.
- An `edit` / `review` Job delegates work to an agent; give the instructions in `task.description`.
- Designate the agent to delegate to by nickname. Use indirect specification with `capabilities` / `proficiency` only when designation is unnecessary.
- `task.proficiency` accepts `low` / `normal` / `high` / `expert` / `frontier`. The highest level, `frontier`, becomes a candidate only when you designate the agent with `task.agent` or explicitly specify `task.proficiency: frontier`. Follow the [[specdojo:exec-config-guide|exec Configuration Guide]] for the startup settings of the provider.
- So that the same Run can be created for the same logical execution, the values that can be referred to in templates are limited to the following table.

| Template value                                                                                                                          | Where it can be referred to                                                                  |
| --------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| `inputs.<name>`, `job_id`, `project_id`, `scheduled_at`, `checkpoint.<key>`, `specdojo` (the entry point of the same CLI as the runner) | `task`, `run.idempotency_key`, `checkpoint`                                                  |
| `repo` (name), `repo_root` (absolute path of the root)                                                                                  | Same as above. Can be used only in a Job that has `repo` at the top level                    |
| `job_run_id`                                                                                                                            | `task`, `checkpoint`. Not allowed in `run.idempotency_key`, from which the Run ID is derived |

### 2.1. Criteria for separating decisions from procedures

Do not write a description that falls under “Procedure” in the following table in `task.description`; move it to `task.steps` or a script / CLI.

| Category   | Assessment criteria                                                                                          | Where to write it                                  | Example                                                                                               |
| ---------- | ------------------------------------------------------------------------------------------------------------ | -------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| Procedure  | The conditions and order are determined before execution, and the result is uniquely determined by the input | `task.steps`, or a script / CLI and `task.command` | Enumerating the target documents, controlling the order of steps, and executing the CLI for each item |
| Procedure  | The same operation is repeated for each target                                                               | A script / CLI and `task.command`                  | Looping over all items, and branching when there are 0 targets                                        |
| Decision   | Interprets observed results and chooses which of several explanations is valid                               | `task.analysis.description` or `task.description`  | Isolating whether a failure is a rate limit or a failure of the agent                                 |
| Decision   | Decides the next action (resuming, revising, or escalating) from the facts                                   | `task.analysis.description` or `task.description`  | Deciding whether a threshold needs revision and whether execution can be resumed                      |
| Delegation | Which agent to leave it to                                                                                   | `task.analysis.agent` or `task.agent`              | Designating the nickname of the reporter / executor                                                   |

## 3. Normative rules

### 3.1. Conventions for task.description

- In `task.description`, write the decisions that the agent must make and the inputs on which it bases them (command output and generated files).
- For events that the agent cannot judge, require it not to fill the gaps with guesses, but to report the observed facts and the unconfirmed range separately.
- Describe the handling when there are 0 targets (no-op).

### 3.2. Conventions for designating agents

- In `task.agent.executor`, write the nickname of the agent that is in charge of editing and validating the deliverables and executing commands.
- In a setup in which the executor does not write the result (a pipeline member with `stage_role`), write the nickname of the reporter in `task.agent.reporter`. A Run for which both are designated is executed in two stages, executor → reporter, and the reporter writes the result.
- When `task.agent.reporter` is omitted, the executor also fills in the result of the Run. An agent that does not write the result must not be designated alone.
- The nickname must exactly match a member registered in `.specdojo/agent-members.yaml`. `job validate` checks only the format, so check whether the nickname is registered with the method in “Maintenance and revision rules”.
- `exec run --by` is a one-time substitution as execution by a single agent, and `--executor-by` / `--reporter-by` are substitutions per stage; both take priority over the designation in the Job. A per-stage substitution takes effect only when both the executor and the reporter are determined by combining the options with `task.agent`, and it does not take effect when used together with `--by`. In a Job that declares `task.review`, `--executor-by` is not passed to the Run, so change `task.agent.executor` to substitute the executor.
- When a command Job needs a decision, specify a nickname with `stage_role: reporter` in `task.analysis.agent`. It can be substituted with `--reporter-by`, but execution by the runner cannot be replaced with an agent by `--by` / `--executor-by`.

### 3.3. Conventions for command mode

- `task.command` must call only one entry point (a script or the CLI), and its arguments must be resolved from the template values listed in “Basic policy”. Move any procedure other than assembling the arguments (selecting targets, repeating, and processing results) to the script or CLI of the entry point.
- `task.precondition` can be used only in a command Job. The runner resolves the template values, including `job_run_id`, and then executes the precondition before saving the Run for the first time.
- `skip_when: empty-output` treats the case as a skip when the exit code is 0 and stdout is empty after leading and trailing whitespace is removed. When an integer is specified in `skip_when`, that exit code is treated as a skip. Any other non-zero exit is treated as a failure of the precondition.
- On a skip by the precondition, no Run, plan, result, or evidence is created, and neither the analysis reporter nor `task.command` is started. When started from a routine, `skipped` is returned to the routine, and only the routine side updates `last_run` / `last_result`.
- A retry of an existing Run does not execute the precondition again, in order to maintain the saved targets and resumption state. `--dry-run` does not execute the precondition; for a Job that does not declare `task.review`, it shows the resolved command and the skip condition.
- Use the template value `{{project_id}}` to specify the target project from a command, and `{{specdojo}}` to call the same CLI as a child process. Do not directly call `specdojo` of another checkout on the PATH.
- When a script requires an ID for resuming after an interruption, pass `{{job_run_id}}`. Do not assemble a resumption key from `inputs` such as the period.
- In a POSIX environment, the runner executes the command with `/bin/sh -eu`. Exit code 0 is `succeeded`, the non-zero code stated in `task.partial_exit_code` is `partial`, and any other non-zero code is `failed`.
- Specify `task.partial_exit_code` only in a command Job in which completed processing and retryable failures are mixed in the same Run and need to be left to a review. Normalize exit codes so that preprocessing or the like within the command does not happen to return the same exit code; a generic error exit must not be reinterpreted as a partial success.
- The runner saves the command, the exit code, the standard output, and the standard error in the evidence with secrets masked. The limit for each of stdout / stderr is 64 KiB; the excess is truncated, keeping the beginning, and `truncated: true` is recorded in the evidence. This content goes into both the audit log and the evidence itself.
- `task.analysis` is optional. When it is omitted, the state is determined by the exit code alone; when it is specified, the evidence is passed to the reporter agent after a command that `succeeded` or was `partial`.
- For generated files used as the basis of the analysis, have the command output them to stdout in an amount that fits within the limit. The reporter reads only the stdout / stderr in the evidence itself, and does not additionally inspect referenced logs or files in the working tree.

### 3.4. Responsibility boundary and level of detail

- Make one Job correspond to one unit of delegation. A Job must not be split in order to repeat the same processing under different conditions. Represent differences in conditions with `inputs`.
- The execution order must not be expressed by splitting Jobs. `task.steps` or a script / CLI holds the order, and the `action` array of a routine is used only for a sequence of independent units of delegation.
- A Job has no start time. A routine or an external scheduler holds the time conditions.
- A Job has no engine for executing agents. Leave plan generation, agent selection, results, worktrees, and commits to the `exec` execution infrastructure.

### 3.5. Declaring a review before integration and conventions for the review agent

- Whether to review the output of a Run before integration is determined by the nature of the output of the Job, so declare it in `task.review` of the Job. Do not write it in `action.commit` of the routine.
- A Job that has `task.review` follows the same flow regardless of where it was started from (a routine or manual `exec run --job`): execution in an exec worktree, commit by the runner, review, and integration according to the verdict. The Job holds only the declaration, and the `exec` execution infrastructure takes on the worktree, commit, review, and integration.
- `task.review` can be written in any mode. An empty mapping (`review: {}`) makes only the declaration, without designating a review agent.
- Designate the review agent by nickname in `task.review.agent.executor` (the review executor) and `task.review.agent.reporter` (the reporter).
- The review agent is resolved in the order `--review-by` / `--reporter-by` of `exec run` → `task.review.agent` → automatic selection. A review task has no capability requirements, so automatic selection may not result in the agent that the user intended. Designate the agent in a Job for which you want to fix the quality of the review.
- `task.review.agent` is independent of the agent of the Run itself (`task.agent` / `task.analysis.agent`). `--reporter-by` substitutes both the reporter of the Run and the reporter of the review, as before.
- `action.commit: true` of a routine is read for compatibility, and even a Job that does not declare `task.review` is executed with the same flow. When the Job declares `task.review`, the Job takes priority, and the output is integrated after a review regardless of whether `action.commit` is present or what its value is.

### 3.6. inputs and idempotency

- Place in `inputs` only values that determine what is executed or displayed (the period, the kind of target, and the maximum number of items).
- For string / integer / boolean, the allowed values can be limited with `enum`, and for list, the allowed values of each element can be limited with `enum`. Limit the range of an integer with `minimum` / `maximum`. Apply the same constraints to default values as well.
- Do not make a nested mapping an input; split it into flat inputs that can be validated independently. For example, represent a register filter with the lists `types` / `priorities` / `statuses` and the integer `limit`.
- Include in `run.idempotency_key` the execution conditions that identify the same logical execution. For a Job that processes each execution slot, include `scheduled_at`, so that duplicate starts for the same execution slot become the same Run and the next execution slot becomes a separate Run.
- Do not use a `period` that is only for display in the idempotency key or a resumption key. Include in the idempotency key the `inputs` that change what is executed.
- Manual starts and routine starts that explicitly specify the same `scheduled_at` are deduplicated as the same execution slot. A manual start that omits `scheduled_at` is a new execution slot each time.
- In a Job that processes the difference from the previous time, write the values to pass to the next Run in `checkpoint.values` in the form `<key>: <template>`, and receive them with `from_checkpoint: <key>` of an input. The checkpoint advances only when the Run ends in a state listed in `checkpoint.advance_on` (`succeeded` and `noop` when omitted), and does not advance on `partial` or `failed`.

### 3.7. Sequential execution in a command Job

When a non-empty `task.steps` is specified instead of `task.command`, the runner waits for the process of each step to end before executing the next. Make the `id` of each step unique within the Job. `command` is resolved at materialization and frozen into the Run, in the same way as `task.command`.

- `on_failure` of each step is what to do after the step itself fails or is deferred: `stop` (default) or `continue`. Even when execution continues, a failure that has already occurred is not reinterpreted as a success.
- A step succeeds with exit code 0, is deferred with 75, and fails with anything else (including a signal and failure to start). Subsequent steps that were not executed are also saved in `attempts[].steps` as `deferred` with the reason. The Run is `succeeded` only when all steps succeeded, and `failed` if any step failed or was deferred. The CLI returns 1 if any failure is included, and 75 if there are only deferrals.
- For a command whose completion cannot be represented by the exit code alone, always specify `completion`. `path` is a relative path within the repository (JSON, YAML, or Markdown frontmatter), `field` is a dot-separated key, `succeeded` is a list of success states, and the optional `deferred` is a list of deferral states. The step is a success only when, in addition to exit code 0, that field matches a success state. A missing or invalid file, a missing key, and a state that is not listed are failures. If the CLI needs to generate the latest state, refresh it at the end of the command of the same step. Do not judge completion from the wording of a log.
- A Job that uses `task.steps` waits until it exclusively acquires the project execution lock. `task.lock_wait_seconds` is the upper limit of the wait in seconds (3600 by default; 0 means an immediate judgment). The definition takes priority over `--if-busy` given outside this Job. When the limit is exceeded, the precondition, the steps, and the analysis are not executed, and all steps are recorded as deferred.
- The lock is held until all steps end, and child exec processes of the same project inherit the verified token. The logs of preceding processes and `pgrep` are not monitored. Simultaneous starts of the same Run are refused by a separate guard, so that the record of the waiting Run is not overwritten.
- The optional `timeout_seconds` of each step is the upper limit for the whole command, including the wait for the lock. Exceeding it is a deferral; on POSIX, the process group of the command is stopped before proceeding to the subsequent steps. When waiting for the lock specific to grade, use it together with `grade run --if-busy wait`.
- The state of each step is saved immediately, and the exit code, the times, and the reference to the command evidence are left for executed steps. A retry of the same execution slot executes all steps from the beginning as a new attempt. In the command of a step, use idempotent operations, the existing resume, or the resumption feature of grade.

See [[specdojo:job-sequence-guide|Examples of Sequential Jobs]] for examples and how to connect them to routine / cron.

### 3.8. The repository to examine and the checkpoint

- When the product is in a repository separate from the project repository, a Job that examines that repository must have, in the top-level `repo`, the name declared in `projects.<id>.repos`. Do not write the path of the repository directly in the command or description.
- In a Job that has `repo`, inputs with `resolve: git_head` and `git_revision: true` are resolved with the Git of that repository. An undeclared name, or a repository that is not on the local machine, is an error before the Run is created. Referring to `{{repo}}` in a Job that does not have `repo` is also an error.
- The Run records the examined repository in `repo`, and the checkpoint belongs to that repository. When `repo` of the Job differs from the repository of the latest checkpoint, execution stops without creating a Run. This is so that unprocessed items are not lost by reinterpreting an old revision in another repository or by starting over from the default value of the input.
- For a Job whose repository has been moved, record a new checkpoint with `specdojo job checkpoint seed` before resuming. To take over the unprocessed items from the checkpoint before the move, add `--carry-from`. See `job` in the [[specdojo:command-reference-exec|CLI Command Reference (exec)]] for the arguments and behavior.
- A Job for periodic grade passes the paths that `grade list` outputs (`../<repo>/...` for documents in a declared repository) to `--path` as they are. When narrowing down the paths by type or the like, let through both the paths of the repository in use and the paths that begin with `../<repo>/`.

## 4. Value constraints and assessment criteria

The following table shows only the assessment criteria that the schema cannot check.

| Field                                                    | Assessment criteria                                                                                         |
| -------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `id`                                                     | Matches the file name without the extension                                                                 |
| `repo`                                                   | Is a repository name declared in `projects.<id>.repos`                                                      |
| `task.description`                                       | Contains no description that falls under “Procedure” in “Criteria for separating decisions from procedures” |
| `task.command`                                           | Does not become empty even after the template values are resolved                                           |
| `task.steps`                                             | Follows “Sequential execution in a command Job”                                                             |
| `task.partial_exit_code`                                 | Represents only partial success, and does not overlap a generic error exit                                  |
| `task.agent`, `task.analysis.agent`, `task.review.agent` | Designates a nickname registered in `.specdojo/agent-members.yaml`                                          |
| `task.agent.reporter`                                    | Is always designated in a setup in which the executor does not write the result                             |
| `inputs.*`                                               | `minimum <= maximum` holds, and the default value is within the allowed values and range                    |
| `run.idempotency_key`                                    | Is not resolved to an empty string, and uniquely identifies the same logical execution                      |
| `checkpoint.values`                                      | Contains the keys that `from_checkpoint` of the inputs reads                                                |

## 5. Example

The following grade Job is an example that evaluates changed Kata with `grade run`. Grading deliverables requires `catalog_path` of the project.

```yaml
id: job-grade-kata
name: Periodic evaluation of Kata
task:
  mode: command
  owner: ARC
  precondition:
    command: "{{specdojo}} grade list --target kata --changed-only --project {{project_id}}"
    skip_when: empty-output
  command: |
    {{specdojo}} grade run --in-place --run-id {{job_run_id}} --target kata --changed-only --project {{project_id}}
  analysis:
    agent: sonnet-reporter
    description: |
      From the command evidence and the output of grade run, decide whether any documents are incomplete,
      what caused each failure, and whether the thresholds need revision, and report it.
  paths:
    - docs/ja/specdojo/rulebooks
  review:
    agent:
      executor: opus-review-executor
      reporter: sonnet-reporter
run:
  idempotency_key: "{{job_id}}:{{scheduled_at}}"
```

This example declares a review before integration with `task.review` and designates the review agent. Whether it is started from a routine or `exec run --job` is executed manually, the output of the Run is committed in a worktree, goes through the review by `opus-review-executor` and `sonnet-reporter`, and is integrated only when the verdict is `complete` / `complete-with-findings`. `--in-place` of `grade run` prevents grade from creating yet another worktree in an environment with `run.grade_execution: worktree`.

## 6. Prohibited content

- Do not write in `task.description` a description that falls under “Procedure” in “Criteria for separating decisions from procedures”.
- Do not split a Job only to express the execution order (e.g. making the 1st, 2nd, and 3rd steps separate Jobs).
- Do not have a pipeline member selected only by the indirect specification of `capabilities` while `task.agent` is omitted. Auto selection covers only agents without a `stage_role`, so a pipeline member cannot be resolved without designation.
- Do not designate an agent that does not update the result without `task.agent.reporter`. The Run always fails with an unfilled result.
- Do not write credentials, private keys, or tokens in `task.description`.
- Do not expand unverified external input (environment variables or arbitrary code execution) in template expressions.

## 7. Maintenance and revision rules

- When you change a `job-*.yaml`, run `specdojo job validate --project <project-id>`.
- When you change the designation of an agent, check the resolved nickname and command with `specdojo exec run --job <job-id> --dry-run`. For a Job that declares `task.review`, all that the dry-run shows about agents is the nicknames of the review executor / reporter and where they were resolved from (`--review-by` / `--reporter-by`, `task.review.agent.*`, or `auto`). Compare the nicknames in `task.agent` and `task.analysis.agent` with what is registered in `.specdojo/agent-members.yaml`.
- When you merge or abolish Jobs, update the `action` of the routines that refer to them and the descriptions in the operation guides in the same change.
- When you move a procedure to a script or the CLI, describe its entry point and arguments in `command-reference`, and call only that entry point from the Job.
- When you add or change `task.precondition`, test both the skip with 0 selected items and the normal materialization with 1 or more items.
