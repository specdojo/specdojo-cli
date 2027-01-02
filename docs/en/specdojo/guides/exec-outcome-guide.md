---
specdojo:
  id: specdojo:exec-outcome-guide
  type: guide
  status: draft
  translated_from:
    locale: ja
    source_hash: abfcd371f137244fa9deaa6957c5370929a06b326550e53ff3e9c0c917c57ca3
    date: "2027-01-02"
---

# exec Outcome Guide

This guide explains how the runner records and judges the outcome of an executor / reporter pipeline, under which conditions it stops a run, and from where the run resumes. Read it when investigating why a run stopped as blocked or incomplete, and when checking the result.

**Audience**

- Developers and operators who check the outcome of a pipeline, investigate the cause of a stopped run, and resume it

**What you will learn from this document**

- The information left in the evidence and logs and the range of masking, the judgment of validation results, the conditions for stopping as incomplete, how the result is created, and how the executor and reporter resume

**What to read next**

- See the [[specdojo:exec-operation-guide|exec Operation Guide]] for the response to a failure at each stage and the commands to resume.
- See the [[specdojo:exec-config-guide|exec Configuration Guide]] for the composition of the pipeline and the settings of parent validation.

## 1. Policy for passing evidence and logs

The output of the executor is not passed to the reporter as is; it is organized into evidence per run and saved. “Executing and recovering the executor / reporter pipeline” in the [[specdojo:exec-operation-guide|exec Operation Guide]] is the authoritative source for where it is saved and the content of each file. The stdout / stderr of a failed parent validation remains in `parent-validation-attempt-<n>-<id>.log` in the same directory.

### 1.1. Information passed to the reporter

- Only the plan, the content of `evidence.json`, and the output JSON Schema are passed to the reporter. The body of logs and raw diffs are not passed. The judgment of the runner is passed in `runner_context`, which is only for the reporter. `runner_managed_attempt_changes` contains the paths and states of the runner-managed records that actually changed during the attempt of the executor; the reporter does not ask for confirmation merely because the final message of the executor mentioned such a change and it is not in `changed_files`. `mechanically_not_applicable` lists the validations that the runner established as not applicable; the reporter does not ask in the handoff for the same validation to be executed.
- Logs appear only as references (path, number of bytes, and whether truncated) in `log_refs` of `evidence.json`. It is humans who read the body of logs.

### 1.2. Saving logs and masking confidential values

- The stderr of the executor and reporter is left in the execution record regardless of the exit code. The stderr of the executor is saved in `executor.log` together with stdout, and the stderr of a successful reporter is saved in `reporter-attempt-<n>.stderr.log` only for attempts in which it is not empty, with the same masking and size limits as the evidence applied.
- Limits are applied before saving. `executor.log` is limited to 64KiB as a whole, and for the logs of a failed reporter, each file of stdout / stderr is limited to 64KiB. For a failed parent validation, up to 1MiB each of stdout / stderr is obtained, and both are saved in one log. For a stream that exceeds 1MiB, the beginning and end are kept and the middle is omitted. The final message and the diff summary are limited to 4,000 characters each, validation results to 50 entries, and changed files to 1,000 entries. The fact that the excess was truncated is left in `log_refs.truncated`.
- Confidential values are masked before saving. The targets are `Bearer`, keys and tokens of OpenAI, Anthropic, GitHub (including fine-grained), AWS, Google, and Slack, JWTs, whole PEM blocks of private keys, credentials in URLs, and named values such as `api_key` / `access_token` / `password` / `secret` / `token`. Prefixed names such as `DB_PASSWORD` and `client_secret` are included. The value of `token` is a target only when it has 8 or more characters, and references and placeholders such as `${NAME}` and `<value>`, as well as the lock tokens in execution records, are not targets. This applies to the evidence and to the logs of the executor, the reporter, the parent validations, and the integration. Terminal control codes for colors and positions are removed before masking, so they do not remain in the saved records. For a private key that was cut off, everything up to the end of the output may be masked.
- When the reporter failed with a non-zero exit or a format error, each format attempt within the same reporter stage is saved in `reporter-attempt-<n>.stdout.log` and `reporter-attempt-<n>.stderr.log`. When the same run is resumed and fails again, these files and `log_refs` are replaced with the content of the most recent failure.
- For parent validation, the output is saved only on failure, and only a summary and the times are recorded on success. The failure log is referred to from `log_refs` as `parent-validation-output`. In resumption of the same run and revalidation at the integration stage, the attempt number is increased and a new log is added, and the previous failure logs are not overwritten. The summary of parent validation keeps the beginning and end within 1,000 characters, so you can check from the evidence the names and number of the failed cases that appear at the end.
- Logs (`*.log`) and metrics (`parent-validation-metrics.jsonl`) do not go into commits and remain only in the environment where the run was executed. This is the same even when `.gitignore` has no line for them. The files that `log_refs` point to do not exist in another clone or another environment.
- Before a worktree is removed (after integration, with `exec worktree remove`, on a redo such as `--force-restart`, and on the adoption or discard of a trial), the logs and metrics are copied to the same place in the integration destination. When the integration destination has a log of the same name with different content, the log is appended to it. When a log cannot be copied, a warning with the reason (`could not keep ...`) is shown in standard error, and the integration does not fail.
- Logs that Git already tracks, such as those of a run started before 0.23.1, still go into commits as before. See “Untracking logs and metrics from Git” in the [[specdojo:plan-result-lifecycle-guide|plan/result Life Cycle Guide]] for how to untrack them.
- Known patterns are masked before saving, but considering that secrets of unknown formats may remain, check the content before sharing logs externally.

### 1.3. Reading times and causes of failure from the evidence

Even without the log and metrics files at hand, you can trace the time taken by parent validation and the cause of a failure from `evidence.json`. The results with `source: runner` in `validations` have the following fields.

| Field          | How to read it                                                                                                                                                                                           |
| -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `started_at`   | UTC time when the validation started                                                                                                                                                                     |
| `duration_ms`  | Run time of the validation in milliseconds. The wait for the slot is not included                                                                                                                        |
| `gate_wait_ms` | Time waited for the slot in milliseconds. This is the wait of the whole batch of validations, and every validation of the same batch has the same value. Do not add them up                              |
| `output_tail`  | End of `stdout` and `stderr` of a failed validation (including a timeout). Each is limited to 4KiB and cut after confidential values are masked. A leading `…` shows that the part before it was omitted |

The following examples list the validations from the slowest, and read the output of the failed validations.

```sh
jq -r '.validations[] | select(.duration_ms) | [.duration_ms, .gate_wait_ms, .repo // "project", .id, .status] | @tsv' evidence.json | sort -rn
jq -r '((.superseded_failures // []) + .validations)[] | select(.output_tail) | "## \(.id) \(.started_at)", .summary, .output_tail.stdout // empty, .output_tail.stderr // empty' evidence.json
```

- Validations that were not executed, such as those not run because of `paths`, and evidence recorded before these fields existed do not have them. A validation that failed without any output has no `output_tail`, so read its `summary`.
- When validations are run again on a resume from the reporter or integration stage, the earlier failures move to `superseded_failures`. The latest 20 are kept, and they are not used for the judgment or by the reporter. When the run was resumed from the executor stage, the evidence of the earlier attempt remains in `evidence.attempt-<n>.json`.
- When the end of the output does not show the cause, read the failure log in `log_refs`. For the time of each test file and the load, check `parent-validation-metrics.jsonl`, described in “Joining a running register worktree execution later” in the [[specdojo:exec-operation-guide|exec Operation Guide]].

## 2. Report of the executor

- When the executor returns a structured final report, it outputs JSON (`final_message`, `validations`, and the optional `completion_status` and `handoff`) in the `<specdojo_executor_evidence>` tag on standard output. `validations[].status` is one of `passed` / `failed` / `not_run` / `not_applicable` / `requires_human`. Use `not_applicable` when the repository does not meet the conditions of application of the check, and always record the reason in `reason`. Use `requires_human` only for a check that cannot be executed from the sandbox of the agent, such as starting an actual agent CLI, an operation that consumes a usage quota or incurs charges, or an operation that needs credentials or is on the host side. Do not use it for a validation that could be executed but was omitted; record that as `not_run`. When there is no tag, the rest of standard output is treated as the final message.

## 3. Judging validation results

The executor prompt states explicitly the IDs set for parent validation and the corresponding commands. The executor does not execute those commands or versions limited to the target in the sandbox, and may leave them out of validations. The results of parent validation are saved in the same `validations` array with `source: runner` and the `id` of the allowlist.

If even one parent validation is `failed`, the run is blocked. The validations recorded by the executor of an edit are judged with the following table, and if even one of them falls under blocked, the run is blocked.

| Record of the executor       | Condition                                                                                                     | Judgment                                                                                                                                                                                                                                                  |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `failed`                     | None                                                                                                          | blocked. It is not canceled out by the success of parent validation or a judgment of not applicable                                                                                                                                                       |
| `requires_human`             | None                                                                                                          | Does not block. The command and summary are appended to the handoff as “needs human confirmation”. The item proceeds to review, and is closed after a human confirms it                                                                                   |
| `not_run` / `not_applicable` | The parent validation of the same command in the same repository succeeded, or was not run because of `paths` | Satisfied. The result of parent validation is authoritative                                                                                                                                                                                               |
| `not_run` / `not_applicable` | `specdojo index build` (regardless of the form of startup)                                                    | Satisfied. The agent cannot write `.specdojo/doc-index.json`, and the runner regenerates it when preparing the worktree and before integration (if this fails, the run stops). `not_run` is appended to the handoff as “validation handled by the runner” |
| `not_run`                    | It is a composite command, and each command that composes it has passed                                       | Satisfied                                                                                                                                                                                                                                                 |
| `not_run`                    | The runner can establish that it is not applicable                                                            | Does not block. It is appended to the handoff as “validation not applicable (judged by the runner)”                                                                                                                                                       |
| `not_run`                    | None of the above applies                                                                                     | blocked                                                                                                                                                                                                                                                   |
| `not_applicable`             | There is a reason, and the runner cannot establish that it applies                                            | Does not block. The command and reason are appended to the handoff as “validation not applicable”                                                                                                                                                         |
| `not_applicable`             | There is no reason, or the runner can establish that it applies                                               | blocked as a false declaration                                                                                                                                                                                                                            |

A review judges completion with the verdict, so `not_run` and `not_applicable` of the executor are not made a reason for a block.

The conditions under which the runner establishes that a check is not applicable are as follows. A check without a condition on the kind of change, such as `typecheck`, is judged only by whether the script exists.

| Command                                                                                                           | Condition for establishing that it is not applicable                                                                                                                                                                     |
| ----------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `npm run <name>`, `npm test`                                                                                      | There is no corresponding script. The placeholder `test` script that `npm init` creates is regarded as absent                                                                                                            |
| `npx <package>`                                                                                                   | The package is not in `dependencies` / `devDependencies`                                                                                                                                                                 |
| `npm run validate:schema:file`                                                                                    | There is no change to `*.yaml` / `*.yml`. YAML with a mark that skips the schema check is not counted                                                                                                                    |
| Prettier                                                                                                          | There is no change to `*.md` / `*.ts` / `*.js` / `*.json` / `*.yaml` / `*.yml`                                                                                                                                           |
| `npm run lint:md`, markdownlint (including `markdownlint-cli2`)                                                   | There is no change to `*.md`                                                                                                                                                                                             |
| `validate:history-links` (including `specdojo-docs-lint history-links`)                                           | There is no change to history files. The targets are tickets (`pjr-*.md` excluding `pjr-index.md`), and `plan.md` and `result.md` that the executor itself changed (including the old `exec/plans/` and `exec/results/`) |
| `specdojo catalog validate` (including `npm run validate:catalog` and `tools/catalog-validate-if-configured.mjs`) | The target project has no `catalog_path`, or the changes do not reach `docs/ja/projects/`                                                                                                                                |

The ranges used for the judgment are decided as follows.

- Range of changes: Management records that the runner generates and updates, such as those under `exec/`, are excluded. For a rename, both before and after the change are looked at. A command of a product repository is judged only by the changes in that repository.
- Target repository: A command that contains any of a `<repo>:<path>` argument, `--prefix <value>` (the repository name, `path` in the settings or the absolute path it resolves to, the absolute path of the task worktree or `../<repo>`, or `$SPECDOJO_REPO_<NAME>`), or `$SPECDOJO_REPO_<NAME>` / `${SPECDOJO_REPO_<NAME>}` is judged by `package.json` of that repository declared in `repos` of the target project.
- A command that names no repository: When the project repository has the script or package, the command is judged as the project's. When the project does not have it and a product repository that the run changed does, the target is not established. `not_run` is then satisfied only when parent validation satisfies it in every such product, and is blocked otherwise.
- Target project: Decided in the order `--project <id>` of the command, the target project of the run. When there is neither, it is selected in the same order as for a command without `--project` (`SPECDOJO_PROJECT`, the name of the current branch, `current_project`, and the first of `projects`).
- Subcommands of SpecDojo: `specdojo`, `npx specdojo`, and direct startup of the source or the distributed CLI are treated as the same. They are not judged by whether the package exists.
- When it cannot be established: When the settings cannot be read, the target project cannot be identified, or the subcommand has no defined conditions of application, whether it applies is not established. `not_run` is blocked, and `not_applicable` with a reason follows the declaration of the executor.

A composite command is a script that only connects npm scripts with `&&`, such as `npm run check`. It is expanded from `package.json` of the target repository, and is satisfied if each command that composes it has passed in the parent validation of the same repository or the validation of the executor itself. `npm test` is satisfied by both `npm run test:unit` and `npm run test:integration`. It is also satisfied when the executor directly executed and passed the content of the script of a command that composes it (differences in how `tsx` startup is written are normalized before comparison). A script that contains arbitrary shell is not expanded.

## 4. Conditions for stopping as incomplete

When the executor could not finish the work of the plan, it sets the optional field `completion_status` (`complete` / `incomplete`) to `incomplete`, and writes the reason in `final_message` and the remaining work in `handoff`. An existing report without the field is treated as `complete`, and a value that does not match these two values is saved as `incomplete`, on the safe side.

Regardless of exit code 0 or the success of parent validation, the runner stops as incomplete a run that falls under any of the following.

The following conditions apply to every execution of schedule, register, and Job.

- Declaration of incompleteness: `completion_status` is `incomplete`. `block_reason` records the gist of `final_message` with masking and the character limit applied.
- Missing items that the approach requires in the report: `condense_records`, which an edit of `condense` requires, is missing or its format is not correct. At present, this item is the only target. The reason and the operation to resume are left in `block_reason` and the result.
- Insufficient target declaration of a resumed executor: In a run resumed from the executor stage, `target_coverage` of the report has a missing target, a declared change that is not in the cumulative worktree diff, or a declared unchanged target without a reason. The missing targets are left in `block_reason`. A new run is not required to have `target_coverage`. “Resuming a register execution” in the [[specdojo:exec-operation-guide|exec Operation Guide]] is the source of truth for how the targets to check are decided.
- An edit that did nothing: No file was changed in this attempt, and `final_message` is also empty. `block_reason` starts with `executor produced no changes and no output`, and includes the line if there is a known stderr with which the provider shows that “there is no output” (such as `no output produced` of agy). When it was reported in `final_message` that no change was needed, it proceeds to the reporter.

The following two are checked only in the pipelines of register and Job, and do not apply to schedule tasks.

- An edit without product changes: Although the item targets a product repository, the worktree of that product has neither uncommitted changes nor commits on the exec branch. A product repository is regarded as a target when `<repo>:<path>` appears in `targets` of the plan or `target_path` / `targets` of the ticket, or when the body of a plan without an approach refers to `<repo>:<path>`. `block_reason` starts with `no product changes in <repo>`, and it also appears in the summary of the runner and in `warnings (no product changes):` at the end of `exec status`. It does not apply to a register item declared as investigation only (`read_only: true` in the ticket).
- An edit with a refusal by tool permissions: The output of the executor (excluding the inside of the report tag) contains `deny` of a permission rule of opencode, `Permission to use ... has been denied` of Claude Code, or the like. `Permission denied` of the shell is not a target.

For a register item declared as investigation only (`read_only: true` in the ticket), the following two are also checked, both in worktree execution and in in-place execution.

- Changes other than the ticket and the run records: The agent changed or committed, in the worktree of the project or a product, a file other than the ticket of the item, the records of the register, and the run records of the item. This is checked after the executor and the reporter, and immediately before the integration in worktree execution. `block_reason` starts with `read-only item changed files outside its ticket and run records`, and shows up to 50 of the changed files. In in-place execution, changes that existed before the run started are not counted.
- Results not written: `_TODO_` remains in the results of the ticket of a `todo`, `issue`, or `change-request`, or the section has no text. `block_reason` starts with `read-only item did not write the results in its ticket`.

The state of a stopped run is as follows.

- The evidence is `completion_status: incomplete`, and the executor of the pipeline is `blocked`. `stage.status` and `exit_code` of the evidence remain the actual process results.
- The item of register is set to `waiting`. In worktree execution, the changes and evidence are kept, and it is not integrated.

Resumption starts from the executor stage. The previous reason, `handoff`, and the changes made so far are handed off to the executor, and it proceeds to review and integration after completion is declared again and the necessary validations pass.

- schedule: `exec resume --task <id> --resume-from executor`
- register: `exec run --register <id> --worktree --resume --resume-from executor`
- When changing the agent, add `--executor-by`.
- A run that was recorded before the check of `condense_records` existed and stopped at the reporter stage is also returned to the executor stage by the same check at resumption.

## 5. Handoff and creating the result

- `handoff` is an array of strings in which the executor hands off the reasons for decisions, proposed changes to protected settings, next actions, and so on. Up to the first 100 entries of up to 4,000 characters each are masked and saved in the evidence, and empty strings and elements other than strings are excluded. Existing reports and evidence that omit it are also valid. This field is also passed to the reporter, and the runner mechanically copies it to “Handoff” of the edit result together with the additions of the reporter. Identical strings are not duplicated, and the records of the executor are kept even if the reporter omits them. When the done criteria of register require a record in the result, the executor of a pipeline writes it in both the “Results” section of the ticket and `handoff` of the report. Before close, check both the “Results” section of the ticket and the result.
- The output of the reporter is strictly validated with the JSON Schema. When the format is invalid, only the reporter is re-executed at most 3 times with the same plan and evidence, and the executor is not re-executed.
- The runner keeps the frontmatter of the result as it scaffolded it, and renders the body by combining the validated text of the reporter with facts derived from the evidence. The reporter does not write files.
- The paths in `changed_files` of the result are generated mechanically by the runner from `changes` of the evidence, excluding the runner-managed records (the evidence of execution, the project register and its derived views, and the result concerned).
- The descriptions of the changes of an edit are received from the reporter paired with the paths of the list of changes after the exclusion. The runner matches them by path, so the order of the descriptions does not matter. The description of a path not in the list is discarded. For a path that lacks a description, the change metadata of Git (addition, change, deletion, or rename, and the number of lines) is recorded, and when there are many changed files (more than 50), they are aggregated per directory.
- `outcome` and `block_reason` are generated mechanically from the state of the stages, the exit codes, the reasons saved by the protection mechanisms, and the judgment of the validation results. The JSON Schema of the reporter accepts only the text fields and the paths for matching, so the text of the reporter does not change the judgment.

## 6. Resuming the reporter and parent validation

A run resumed from the reporter stage uses the saved executor evidence and does not re-execute the executor. This chapter is the source of truth for whether the saved parent validations are used as they are or run again. The handling is the same for schedule and register.

| State of the saved parent validations                                                                                                                                      | Handling                                                                                               |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| They are all present in the same order as the current configuration, and each one succeeded or is a record of not being run because of `paths`                             | They are not run again and are passed to the reporter as they are                                      |
| There is a failure                                                                                                                                                         | The parent validations of the current configuration are run again                                      |
| Because of a configuration change or an interruption, the IDs, the pairs of ID and repository, or the order do not match the current configuration, or results are missing | The parent validations of the current configuration are run again                                      |
| In resuming register, new commits came in by merging the integration destination                                                                                           | Even if they succeeded, all of the current configuration is run again without narrowing by change type |

- Running again executes the validations of the fixed allowlist with the assignment of the current configuration, using the worktree of each repository as `cwd`.
- In the evidence, all the results of `source: runner` are replaced with the new results. Validations derived from the executor are neither re-executed nor replaced. Replaced failures are kept as described in “Reading times and causes of failure from the evidence”, and failure logs as described in “Saving logs and masking confidential values”.
- The results of running again are also judged by “Judging validation results”.
- Resuming from the `integrate` stage also validates again before the integration. When new commits came in by merging the integration destination, schedule is handled in the same way as register.

A configuration change or missing parent validation results does not make the run start over from the executor or refuse the resumption. See “Executing and recovering the executor / reporter pipeline” and “Resuming a register execution” in the [[specdojo:exec-operation-guide|exec Operation Guide]] for the handling when the executor evidence itself is missing or does not match the run, and for the order of merging the integration destination.
