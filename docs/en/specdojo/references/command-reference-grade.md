---
specdojo:
  id: specdojo:command-reference-grade
  type: reference
  status: draft
  part_of:
    - specdojo:command-reference
  translated_from:
    locale: ja
    source_hash: ad697b0e09e300a31e962cc3031ca1b5ee4b5430f5cfc028be51bc55943826d5
    date: "2027-01-02"
---

# CLI Command Reference (grade)

This document describes the uses, typical examples, and main options of `grade`.

**Scope**

- The subcommands of `grade` (including the internal ones)

**What you can look up here**

- The use and execution examples of each subcommand, the conditions for selecting targets, the exit codes, and where the evaluation records are saved and what they contain

**Where to find details**

- See the [[specdojo:command-reference|CLI Command Reference]] for the common options, the stability categories, and where the other commands are described.
- See the guides listed in “Related guides” for operational decisions and procedures.

## 1. grade

`grade` continuously evaluates kata (rulebook / recipe / sample / template) or deliverables with the same common viewpoints and category rubric as review. It does not make the agent search files directly or calculate scores; plan generation and applying the results are separated.

The documents that can be evaluated are Markdown and YAML (`.yaml` and `.yml`). YAML is evaluated when it has `id`, `type`, `status`, and `rulebook` at the root or in `x-spec-meta`; YAML without them is skipped with a warning. Specifying another format, such as JSON, with `--path` is an error. Evaluate guide, philosophy, standard, and reference documents with `--target deliverable`. If they are listed in the deliverable catalog, they are selected by the automatic search, and `--doc-type` can select them together by type (see “Selecting targets”).

The authoritative source of the evaluation records is saved in YAML sidecars. For a document in this repository, it is `<execution_path>/grade/results/<document-id>.yaml`; for a document in a repository declared in `project.repos`, it is `<execution_path>/grade/results/<repo-name>/<document-id>.yaml`. In the filename, `:` in the ID is replaced with `.`, and `<repo-name>` is `repos[].name` (the same name as in `--source <repo>:<path>`). Even when documents with the same ID are in different repositories, the save destinations and the loading of previous results are separated. `grade plan`, `apply`, the resumption of `run`, the display, validation, and translation of results, and the dashboard use this location. When a deliverable in the catalog is `<repo>:<path>`, the document found is also read in that repository, and the result is recorded in the same per-repository save destination. `--path` also accepts `<repo>:<path>`. The existing results of this repository can be read in their previous location. Results of product repositories saved directly under the old location are not reused automatically; re-evaluate the documents to create per-repository results.

| Command       | Use                                                                                         |
| ------------- | ------------------------------------------------------------------------------------------- |
| `grade list`  | Outputs the paths of the selected documents, one per line, without saving plans             |
| `grade run`   | Performs evaluation and applying for each document, and resumes the same run                |
| `grade prune` | Lists the records of deprecated or renamed documents, and removes them after you check them |

The following commands are internal commands that `grade run`, the runner, jobs, and the orchestrator call as components. They are not shown in the list of the help, but calls to them work as before.

| Command                  | Use                                                                                                                      |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------ |
| `grade plan`             | Saves the executor / reporter evaluation plans for each document                                                         |
| `grade apply`            | Mechanically converts the declarations of the executor into a GradeSubmission and applies it to the authoritative source |
| `grade translation-plan` | Creates a translation plan for Japanese display from findings whose authoritative text is in English                     |
| `grade localize`         | Validates the translations one by one, and updates `message_ja` of the findings that pass                                |
| `grade validate`         | Validates the content hash and the number of findings in the sidecars                                                    |
| `grade result`           | Shows a saved grade result by the path of the document                                                                   |
| `grade state`            | Shows and records the pipeline state of each document (`--exhausted`)                                                    |

When `output_locale` in the settings is `en`, the text of the findings that the CLI adds (structure checks, leftovers such as `_TODO_`, and size metrics) and the list of results of `grade run --kata` are written in English ([[specdojo:specdojo-config-reference|SpecDojo Configuration Reference]]). The field names and the form of the values in the sidecars do not change. The instructions to the grader (the plan) are written in the same language, and ask the grader to write the basis for the judgment and the findings in that language. The text of existing results is switched the next time the document is graded. Size-metric findings are read as previous results whichever language the record was written in.

### 1.1. Selecting targets

In the target selection of commands such as `grade list` and `grade run`, when `--path` and `--kata` are not specified and the search in the catalog (`--target deliverable`) or in the kata in `docs/ja/specdojo/` (`--target kata`; `docs/<locale>/specdojo/` takes priority when `base_path` is under `docs/<locale>/projects/`) finds 0 targets, the command stops with exit code 1. This is to distinguish errors in the settings, such as a catalog path that does not resolve or a declared repository that is not available locally, from a success with no documents to evaluate. When narrowing such as `--changed-only` leaves 0 targets, it is a success, as before. When searching from the catalog, documents without SpecDojo metadata (`specdojo:` in the frontmatter), such as `.github/instructions/*.md` listed in the catalog, are skipped with `grade: skipped <path>: ...` output to standard error, and the rest are selected. Documents whose grade result, needed for narrowing, cannot be read are skipped in the same form with the reason. If any document was skipped, the count is output at the end. When such a document is explicitly specified with `--path`, the command stops with an error, as before. If there is a catalog that cannot be read (broken YAML, or no `groups`), the command outputs the count, the file names, and the reasons, and stops with exit code 1. This is to avoid evaluating with targets or completion criteria missing.

Documents under a declared `project.repos` can be specified from the project repository, as in `../product/docs/document.md`. References to undeclared repositories, and references outside the range through a symlink, are rejected.

`--kata <name>` is only for `--target kata` and can be specified repeatedly. Specify the name of a kata (the prefix of the rulebook, such as `pjr` or `sld`); only exact matches are selected. A partial string is not matched as a prefix. For each specified kata, the corresponding pair of rulebook and sample is evaluated in order in one execution. When `--kind` is also specified, only that kind (`rulebook` / `recipe` / `sample` / `template`) is evaluated, and `all` evaluates all four kinds. The recipe and template are resolved from the declarations in the rulebook frontmatter (if there are none, from filenames such as `<name>-recipe`); a kind that the kata does not have (such as `not-needed`) is not evaluated, and this is output to standard error. Names of kata that do not exist are reported together as an error before execution. A failure or rate limit of one kata does not cause the remaining kata to be skipped, and at the end the result of each kata (completed, failed, or not executed) is listed. The exit code is 2 when completions and failures are mixed, and 75 when a rate limit was hit. It cannot be used with `--path`.

`--target` is `kata` or `deliverable`. `--path` can be specified repeatedly and targets only the explicitly specified documents. However, generated documents whose path elements include `generated`, and documents moved aside whose path elements include `trash`, are excluded from the automatic search, and are rejected as an input error even when explicitly specified with `--path`. `--changed-only` compares `content_hash` in the grade result sidecar with the SHA-256 of the whole current deliverable file. `grade apply` updates only the sidecar, so writing the evaluation record does not itself make the deliverable count as changed.

If only the document’s own status changes between `draft`, `ready`, and `deprecated`, the previous grade is reused. This is `specdojo.status` in Markdown frontmatter, or the root `status` or `x-spec-meta.status` in YAML. The rule applies to `kata confirm`, deliverable confirmation, and manual edits, without rewriting existing sidecars. The `content_hash` format stays the same; comparison tries replacing only the status value. Changes to the body, other metadata, statuses inside templates or items, comments, and formatting are still detected. The same comparison applies to `--unreviewed`, result validation, reuse before review, lists, and summaries. Status-only changes to individual comparison-source files, dependencies, rulebooks, and authoring standards also do not trigger grading again. Catalog entries and aggregate schedule-directory hashes retain their existing comparison, as do the rules for excluding deprecated documents.

With `--target kata`, documents with `status: deprecated` (including kata in YAML) are not selected unless they are named with `--path` or `--kata`. This is because deprecated kata are not used as models and are not corrected. Specifying only `--kind`, or narrowing such as `--changed-only` and `--verdict`, does not count as naming. If any document was left out, one line on standard error shows the count before narrowing and how to name the documents. When leaving out deprecated documents results in 0 targets, it is a success.

In addition to documents whose body has changed, `--changed-only` also selects documents whose comparison sources have changed. The comparison sources are those declared in `comparison_sources` by the viewpoints for continuous evaluation that apply to the target document. `grade apply` records the SHA-256 of the comparison sources at the time of the evaluation in `source_hashes` of the sidecar, and `--changed-only` selects documents for which even one recorded value differs from the current value. The comparison sources that can be declared, and the keys of `source_hashes`, are as follows.

| Value of `comparison_sources` | Key of `source_hashes`   | What is hashed                                                                    |
| ----------------------------- | ------------------------ | --------------------------------------------------------------------------------- |
| `catalog-entry`               | `catalog-entry`          | The item of the target document itself in the deliverable catalog                 |
| `dependencies`                | `dependency:<local_id>`  | Dependencies in `depends_on` on deliverables of the catalog that can be evaluated |
| `schedule`                    | `schedule`               | Files under `schedule_path` (excluding `generated`)                               |
| `members`                     | `members`                | The file of `members_path`                                                        |
| `roles`                       | `roles`                  | The file of `roles_path`                                                          |
| `deliverable:<local_id>`      | `deliverable:<local_id>` | The file of the specified catalog deliverable                                     |

`--changed-only` does not detect the following. To update the evaluation for these changes, explicitly specify the targets with `--path`, or re-evaluate everything without filters.

- Changes to documents not declared in `check` or `comparison_sources` of the viewpoints.
- Changes to the rubric and the viewpoint definitions themselves that are used for the evaluation. `--rulebook-changed` handles changes to rulebooks, and `--rubric-outdated` handles changes to the version of the rubric. `grade apply` also records the SHA-256 of the viewpoints and the rubric that apply to the document in `viewpoints` of `source_hashes`, but `grade list` does not use it for its judgment; only the freshness check before a review ([[specdojo:review-guide|Review Guide]]) does.
- Changes to the authoring standards (`<type>-authoring-standard.md`). Guides and similar documents do not declare a `rulebook`, so `--rulebook-changed` does not select them either. `--standard-changed` handles them.
- Changes to generated files (`generated`). Generated files are detected as changes to their generation sources.

A sidecar without `source_hashes` (an evaluation from before the recording of comparison sources was introduced) is treated as changed when a viewpoint that declares comparison sources applies, and is selected just once by the next `--changed-only`.

`--dependency-changed` covers only deliverables, and selects documents for which the current content of a `depends_on` target differs from `dependency:<local_id>` in `source_hashes`. The date and time when the dependency was evaluated are not used for the judgment, so merely re-evaluating a dependency does not select the document. `grade apply` records the hashes of the dependencies of a deliverable regardless of the declarations of comparison sources.

`--rulebook-changed` selects documents for which the content of the rulebook declared in `rulebook` of the frontmatter has changed after the evaluation. `grade apply` records the SHA-256 of the rulebook at the time of the evaluation in `rulebook` of `source_hashes` in the sidecar, and it is compared with the current content. Merely re-evaluating the rulebook does not select the document. The rulebook used is the one in the repository using SpecDojo or, if it is not there, the one in the declared repository of SpecDojo itself; rulebooks bundled in the npm package are not covered. In either repository, `docs/<locale>/specdojo/` takes priority over `docs/ja/specdojo/` when `base_path` is under `docs/<locale>/projects/`. A result without this record (an evaluation from before the recording started) is selected, as before, when the rulebook was evaluated later than the document. The recorded SHA-256 of the rulebook is not used in the judgment of `--changed-only`.

`--doc-type <type>` covers only deliverables, and selects only documents whose `specdojo.type` is a specified type. Several types can be specified by repetition or separated by commas, and documents with `status: deprecated` are not selected. It is combined with other selection conditions by AND. For example, `--doc-type guide,standard,reference,philosophy --changed-only` selects, among these types, the documents whose body has changed and the documents without an evaluation record, without listing them one by one with `--path`.

`--standard-changed` covers only deliverables, and selects, among guide, philosophy, standard, and reference documents, those for which the content of the authoring standard (`docs/ja/specdojo/standards/<type>-authoring-standard.md` in the repository using SpecDojo or, if it is not there, in the declared repository of SpecDojo itself; as with `--rulebook-changed`, `docs/<locale>/specdojo/` takes priority when `base_path` is under `docs/<locale>/projects/`) has changed after the evaluation. For documents of these types, `grade apply` records the SHA-256 of the standard at the time of the evaluation in `authoring-standard` of `source_hashes` in the sidecar. The freshness of a result without this record (an evaluation from before the recording started) cannot be confirmed, so it is selected as changed the first time. Documents without an evaluation record, deprecated documents, and the standards themselves (`--changed-only` handles changes to the standards themselves) are not selected. The recorded SHA-256 of the standard is not used in the judgment of `--changed-only`.

`--rubric-outdated` selects documents for which `rubric` in the grade result sidecar differs from `grade_rubric.id` in the resolved viewpoint definitions (the default is `grade-rubric-v3`). A result with an empty `rubric` is selected as an old version, because the version it was graded with cannot be confirmed. Documents without a sidecar are not selected; `--ungraded` handles them. For this reason, using it with `--ungraded` is an input error. Results of different versions have different categories and viewpoints, so their scores cannot be compared. When the rubric is revised, use this condition to list the results of the old version and evaluate them again. The number of output lines of `grade list --rubric-outdated` is the number of documents for which a result of the old version remains. If the viewpoint definitions have no `grade_rubric.id`, the command ends with an input error.

You can narrow the documents by their saved assessment results: with `--verdict <pass|needs-work|fail>` to those with that latest verdict, with `--min-score <score>` to those whose overall score is at or above the specified value, and with `--max-findings <count>` to those whose total number of findings of all severities is at or below the specified count. Specify the score as an integer from 0 to 100. `--ungraded` selects only documents for which there is no grade result sidecar, and `--incomplete` selects only documents for which the evaluation of the same body with the configured number of stages is not complete and the consecutive failure limit has not been reached. `--unreviewed` selects, among the documents to which no schedule task is assigned, only those that have not been evaluated or for which `content_hash` in the grade result sidecar does not match the current content. The schedule is read from `schedule_path` in the settings. If there is no schedule, documents are treated as not assigned; if there is a schedule that cannot be read, the command outputs the file name and the reason, and stops. Several selection conditions are applied by AND, and can also be used with `--path` and `--changed-only`. Using `--ungraded` with any of `--verdict`, `--min-score`, and `--max-findings`, which presuppose a saved grade, is an input error. `grade list` is a machine-readable entry point for using these selection rules without generating plans or updating documents, and outputs only repository-relative paths to standard output in lexicographic order.

With the following options, `grade list` and `grade run` accept a union of conditions and a maximum number of documents. With the same options, both select the same documents. A periodic re-evaluation that selects the changed, not evaluated, incomplete-stage, and old-rubric documents together can do so in one call with these options.

| Option            | Behavior                                                                                                                                                                                                                                                                                                                                                                 |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `--any`           | Selects the documents that meet at least one of the specified conditions among `--changed-only`, `--dependency-changed`, `--rulebook-changed`, `--unreviewed`, `--ungraded`, `--incomplete`, `--rubric-outdated`, and `--standard-changed`. When no condition is specified, it selects everything in the range                                                           |
| `--exhausted`     | Used with `--any`; also adds to the selection the documents that have reached the consecutive failure limit (those that `grade state --exhausted` returns). `grade list` outputs them in the same form as the other documents. `grade run` does not evaluate them, reports `retry exhausted: <path>`, and does not change the exit code. It cannot be used with `--kata` |
| `--limit <count>` | Narrows the selection to the specified number of documents from the beginning. 0 means no limit. Documents added by `--exhausted` are also counted                                                                                                                                                                                                                       |

- With `--any`, `--path`, `--kata`, `--kind`, and `--doc-type` still specify the range, and the union is taken within that range. Using it with `--verdict`, `--min-score`, or `--max-findings` is an input error. `--ungraded` and `--rubric-outdated` can be used together only with `--any`.
- The order with `--any` is the byte order of the output paths (the same as `LC_ALL=C sort`). Documents of declared repositories (`../<repo>/...`) come before `docs/...` of this repository. `--limit` applies to this order.
- When neither `--path` nor `--doc-type` is specified, `--exhausted` also adds documents that are not selected automatically, such as deprecated kata, if they have reached the limit.
- With `--kata`, `--limit` is an input error for `grade list`. `grade run` evaluates all the kata specified with `--kata` and does not apply `--limit`.

### 1.2. grade list

```bash
specdojo grade list --target kata --changed-only --project prj-0001
specdojo grade list --target deliverable --changed-only --project prj-0001
# Count the guides and similar documents whose authoring standard has changed
specdojo grade list --target deliverable --standard-changed --project prj-0001 | wc -l
# Count the documents for which a result graded with a rubric other than the current one remains
specdojo grade list --target kata --rubric-outdated --project prj-0001 | wc -l
# Select up to 15 kata that are changed, not evaluated, stage incomplete, or old rubric, or that have reached the consecutive failure limit
specdojo grade list --target kata --project prj-0001 \
  --any --changed-only --ungraded --incomplete --rubric-outdated --exhausted --limit 15
```

### 1.3. grade run

`grade run` can be used from the npm package, and performs in a single stage the same target selection as `list`, the plan generation for each document, the execution of the agent, the mechanical conversion of the markers, and `apply`. To evaluate deliverables with `--target deliverable`, `catalog_path` must be set in the target project. When `viewpoints_path` is not set, the bundled `specdojo:pm-review-viewpoints` is used.

`--parallel <n>` is the upper limit on the number of documents evaluated at the same time. When `--by <nickname>` is repeated, graders are assigned to the workers in the specified order, and a free worker receives the next incomplete document. The number of slots can be specified by repeating the same nickname. When `--parallel` is omitted, the number of `--by` specifications is used (1 if there is none). When `--parallel` is larger than the number of specifications, the sequence of graders is repeated for the assignment; when it is smaller, it is an error before the start. When no grader is specified, the automatically selected grader is assigned to each worker. For example, the following is 5 slots: claude 3, codex 1, and agy 1 (match the nicknames to the actual roster).

```bash
specdojo grade run --target kata --run-id mixed-graders --parallel 5 \
  --by claude-grader --by claude-grader --by claude-grader \
  --by codex-grader --by agy-grader
```

What runs in parallel is the evaluation by the agents. Applying the results, done criteria, and retry state, and the commits, are done serially, and `grade/generated/run.lock` of the project protects the whole run. Another run is still refused as busy, and can wait with `--if-busy wait`. `providers.<provider>.max_concurrency` in `.specdojo/exec-defaults.yaml` is applied across nicknames, and workers over the limit wait for a free slot. The same limit is also applied to fallback graders. For example, when the limit of agy is 1, only one document at a time is evaluated even if 2 slots of agy are specified. The setting of the limit does not need to be changed.

`grade run` exits with exit code 2 when completed documents and failed documents are mixed, and with 1 when there are failures and no completed documents. When an agent returns a rate limit, the command stops evaluating new documents, takes in the results of the other documents under evaluation, and then stops with exit code 75; re-executing with the same `--run-id` resumes it. When `--fallback-by <nickname>` is specified, at the point when the grader of `--by` (automatically selected if not specified) hits a rate limit, the document of that worker at that point and its subsequent documents are continued by the fallback grader, with the same run ID. The graders of the other workers do not change. The fallback grader must be an active executor member and must differ from all of the specified original graders; a violation or an unknown nickname is an error. When the fallback grader also hits a rate limit, new evaluations are stopped, the results of the other documents under evaluation are taken in, and the command stops with exit code 75. A run with `--kata` continues evaluating the other documents, as before, and returns 75 at the end. Which grader evaluated a document is kept in `graded_by` of the grade result and in `actor` for each document in the run record (`run.json`). No default is taken from `exec-defaults.yaml`; only an explicit specification takes effect. `--target kata --reference-per-kind` compares each document with the `prj-overview-<kind>` document of the same kind (it cannot be used with `--reference`). The periodic jobs (`job-grade-kata` and `job-grade-deliverable`) evaluate through this path.

For several targets, the executor plans are processed with the specified degree of parallelism, the executor responses are saved, and then they are applied serially by processing equivalent to `grade apply --path <document> --analysis-from <executor-output>`. `grade run` handles this coordination, and keeps the grades already applied even if a later document fails. When you run the components separately, the caller handles saving and passing on the responses of the agents started with `agent run`. The saved executor plans can also be used for purposes such as passing the same input to several agents, for example with `exec trial`.

```bash
specdojo grade run --target kata --kind rulebook --run-id quality-check --dry-run
specdojo grade run --target kata --path <document.md> --run-id quality-check --by <executor-nickname>
# Switch to the fallback grader on a rate limit
specdojo grade run --target kata --path <document.md> --run-id quality-check --by <executor-nickname> --fallback-by <fallback-nickname>
# Specify a list of kata names, and evaluate the pairs of rulebook and sample together in order
specdojo grade run --target kata --kata pjr --kata sld --run-id kata-batch
# Re-executing the same command skips completed documents and resumes from the incomplete ones
specdojo grade run --target deliverable --project prj-0001 --changed-only --run-id deliverable-check
# Evaluate up to 10 guides and similar documents whose body has changed or that have not been evaluated
specdojo grade run --target deliverable --project prj-0001 --run-id framework-docs \
  --doc-type guide,standard,reference,philosophy --changed-only --limit 10
# Evaluate up to 10 deliverables that are changed, not evaluated, stage incomplete, or old rubric, and only report those that have reached the limit
specdojo grade run --target deliverable --project prj-0001 --run-id nightly-recheck \
  --any --changed-only --ungraded --incomplete --rubric-outdated --exhausted --limit 10
```

#### 1.3.1. Running and resuming an evaluation (grade run)

`--run-id` of `grade run` is required. The selected documents and their completion status are saved in `execution_path/grade/generated/runs/<run-id>/run.json`, and re-execution with the same arguments does not apply completed documents again. The selection is fixed the first time, so a run can be resumed even if `--changed-only` drops a document from the selection during execution. When the content of a target, the viewpoints, the done criteria, the comparison sources, or the arguments have changed, or when a saved result has been replaced, use a new run ID. When resuming, only `--parallel` can be changed, without changing `--by` (as long as it is at least the number of specified graders). The save destination can be changed with `--work-dir`. `--limit` limits the number of documents selected the first time. The documents reported by `--exhausted` are also fixed the first time, and are reported on every re-execution. When there are no documents to evaluate with `--any`, the command outputs `grade run: no documents to grade run_id=<run-id>` and ends with exit code 0.

`--isolate-pipeline-state` separates the retry state of each document from the shared `<execution_path>/grade/pipeline/` into `pipeline/` of the run's save destination. When `--work-dir` is also used, it is placed under that directory. The shared state is not used in the decision to resume; the number of consecutive failures and the retry limit are also managed only within the run, and the shared state is not updated or deleted. With the same arguments and run ID, the run resumes from the failed stage, and after success only its own state is deleted. The grade that a Schedule runs before review always specifies this option, so that updates of a failure state do not change the checkpoints of other runs. The separated state is not included in the shared state lists of `grade state --exhausted` and `grade list --incomplete`. The save destinations of the authoritative evaluation records and the done criteria details, and the exclusive control of grade per project, do not change.

When `--by` is omitted, an active review executor in the roster is selected by the existing priority rules. If there is none, a review agent in the old format is selected. When `exec-defaults.yaml` has `auto_select_providers`, only agents of the listed providers are candidates. Even when an alias is specified, the actual name is kept in `graded_by` of the sidecar and in the run record. `--exec-defaults` can carry over the startup settings. The old `--stage-1-executor` is a deprecated alias of `--by`. This version accepts it and outputs an example of the replacement with `--by` to standard error. If both are specified, the command stops with an error. `--dry-run` shows the selection and the actor, and does not start agents or update files. Grade executions in the same project are under exclusive control.

For documents specified with `--path`, `--target` is checked before an agent is started. In either of the following cases, a warning is output to standard error and the evaluation continues (`--dry-run` also warns). For a document that meets both, only the difference from the previous grade is shown.

- The `target` of the previous grade result differs from the current `--target`. The warning shows the previous and current targets. A document without a previous result is not warned about under this condition.
- `--target kata` is used for a document whose `specdojo.type` is `guide`, `philosophy`, `standard`, or `reference`. Documents under `rulebooks`, `recipes`, `samples`, and `templates` are excluded.

Evaluating a document in a kata directory with `--target deliverable` does not cause a warning like the second one, because samples and similar documents may be listed in the deliverables catalog and evaluated as deliverables.

Before starting an agent, `grade run` compares the grader with the agent that wrote the document. The agent that wrote it is taken from the run records under `<execution_path>/runs/` (the evidence of the executor): the last successful record that changed the document. The same subject means the same agent in the roster; an alias is regarded as its actual agent, and a match of the model alone is not regarded as the same subject. On a match, a warning is output to standard error, the evaluation continues, and the match is kept in `editor_match` of the sidecar (`editor`, and the `run_id` of that exec run). When `run.grade_same_agent` in `.specdojo/exec-defaults.yaml` is `stop` and any of the graders (including `--fallback-by`) matches, the command starts no agent, shows the document and the agent, and ends with exit code 1. In that case, run it again with another `--by`. `--dry-run` only shows the match and does not stop.

A document written by a person, a document without a run record, and a document written by an agent that is not in the roster are not compared. A manual edit that leaves no run record does not enter the judgment, so a document that a person corrected after an agent edited it is compared with the last agent in the records.

`--if-busy fail|wait` specifies the behavior when a grade of the same project is running. When omitted, and with `fail`, it is an immediate error; with `wait`, the command waits for the lock of the existing run to be released and then runs. The waiting policy is not included in the conditions for resuming the same run ID. The grade that a Schedule runs before review specifies `wait`.

`--commit` includes in the same commit, for each document, the result and criteria written this time and the tracked pipeline JSON of that document deleted on completion. The deletion of JSON that is not tracked is not part of the commit. After the evaluation agent has run, it takes the same lifecycle slot of the project as recording in the register and integrating runs, checks that the evaluation target did not change while waiting for the slot, and holds the slot until the applying, the commit, and the hook are complete. The pipeline JSON of other documents and other staged changes are not included in the commit. When it is omitted, the results are only applied to the working tree, as before. It can also be added when resuming the same run ID, and it records uncommitted results and deletions without evaluating again. If the commit fails because of a hook or another cause, the written results and criteria are left in the working tree, what was staged this time is unstaged, and the run can be resumed with the same run ID. Generated plans, responses, and remaining retry state are not included in this commit. When it is used with `--dry-run`, no commit is made either.

The subject is `chore(grade): record <run-id>`. Because it uses the `chore` type of Conventional Commits, there is no need to add a dedicated `grade` type even when the repository using SpecDojo uses the standard configuration of commitlint (`@commitlint/config-conventional`).

```bash
specdojo grade run --target deliverable --project prj-0001 --path <document.md> --run-id quality-check --commit
```

#### 1.3.2. Handling of previous findings

In a re-evaluation, the plan shows the previous findings and has the grader restate the remaining ones with the same text (see “grade plan” for what is shown). `grade run` checks restated findings as follows.

| State of the restatement                                                | Handling                                                                                                                                                                                                      |
| ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The quotation in `QUOTE` is in the current body                         | Carried over with the same text. If the severity is lighter than the previous one, it is returned to the previous value, and the level of the corresponding viewpoint is corrected down to the severity limit |
| There is no `QUOTE`, or the quotation is not in the current body        | Not included in this result. A warning to standard error shows the reason for each dropped finding and the count                                                                                              |
| 90% or more of the findings (when there are 5 or more) are restatements | A warning is output to standard error. The findings, verdict, and score are not changed                                                                                                                       |

- A finding is regarded as a restatement when it matches either the previous authoritative `message` or `message_ja`. For a finding restated in Japanese, that Japanese becomes the new authoritative text, and English authoritative text moves to Japanese with each re-evaluation.
- A restatement with only a line number is dropped as a restatement without a basis, because it cannot be confirmed that the body was read. A new finding that was not in the previous result is not dropped even without a quotation.
- Unless the recheck in the next item applies, the level of a viewpoint from which some of the findings were dropped is raised back by the amount that the dropped findings had lowered it, up to the severity limit of the remaining findings. Do not trust a result with many dropped findings as it is, even if it is `pass`; evaluate it again with another grader.
- A viewpoint from which all findings were dropped is kept as “recheck needed” (described later), because only the basis disappeared and it cannot be said that the problem was corrected. A viewpoint from which only some findings were dropped is also marked as needing a recheck, and its level is kept at the value before the drop, when a dropped finding was severe enough to limit the level lower than the remaining findings do.
- What can be confirmed is only that the quotation is in the body. Whether the quoted line matches the content of the finding is not judged, so when a warning appears, check it against the body.
- The counts are kept in `previous_findings` of the grade result. `shown` is the number of previous findings shown, `restated` is the number of restatements with the same text (including dropped ones), and `dropped` is the number of dropped restatements. If previous findings were not shown because their viewpoint does not apply, `not_applicable` keeps their number for each viewpoint. Nothing is recorded if there are no findings of either kind.

For a viewpoint that needs a recheck, `recheck` of the grade result records the `level` before the drop, and the `severity`, `reason` (`no-quote` means that there is no quotation, and `quote-not-found` means that the quotation is not in the body), and `message` of the dropped findings. The dropped findings are not counted in `findings` and `finding_counts`.

- The level is kept at the value before the drop, so the score does not rise because of the drop. The verdict is not made better than it would be if the dropped findings had remained, either (`fail` if there is a `blocker`, and not `pass` if there is a `major`). If there are only `minor` and `note`, the verdict can be `pass` depending on the score, but `evidence_baseline` is not updated.
- The recheck mark disappears when an evaluation that does not show the previous findings is finished. In addition to an evaluation with `--without-previous-findings`, an evaluation for which no findings to show remain in the previous result also counts. An evaluation that showed the previous findings carries the mark over together with the level before the drop.
- The viewpoints that need a recheck and the command for evaluating again are shown in the standard error of `grade run` and `grade list`, “Grade” in the dashboard, the review plan, and the grade summary on the documentation site. `recheck=<viewpoint>` is added to the `graded:` line in the standard output of `grade run`.
- `recheck` is an optional field, and earlier results without it can also be read as they are. Viewpoints that became level 4 in an earlier version are not retroactively made to need a recheck.

`--without-previous-findings` evaluates without showing the previous findings. Use it when you suspect that incorrect previous findings are being carried along, or when you change the grader to look at the document again independently. The plan is the same as for a first evaluation, and even if a finding with the same text happens to appear, the severity is not carried over, the basis is not checked, and no warning is given (`shown` is 0). For a run started with it, also add it when resuming.

```bash
specdojo grade run --target kata --path <document.md> --run-id independent-check \
  --by <executor-nickname> --without-previous-findings
```

#### 1.3.3. Execution location and interruption

As with `exec run --register`, select the execution location of `grade run` with `--worktree` / `--in-place`. When neither is given, it follows `run.grade_execution` (`worktree` / `in-place`) in `.specdojo/exec-defaults.yaml`; when that is not set, it is `in-place`, as before. Specifying both is an error. `--dry-run` shows the selected execution location as `[dry-run] execution=<mode>` and does not create a worktree.

With a worktree, a worktree of `exec/<project-id>-grade-<run-id>` is created from the current branch under `run.worktree_base` (when resuming the same run ID, the remaining worktree is used), and the evaluation is done in it. With or without `--commit`, the results, criteria, and pipeline records of each document are committed to the branch of the worktree. This is because, without a commit, the results would be lost when the worktree is removed. At the end of the run, the commits of the branch are squashed into one and merged once into the current branch. The subject is `chore(grade): record <run-id> (<count> documents)`, and the list of the evaluated documents is written in the body (for those beyond 20, only the count). If the current branch has not advanced since the worktree was created, the merge is a fast-forward; if it has advanced, it is a `--no-ff` merge with the same message. While the run is in progress, nothing is written to the current working tree except the run records that Git does not manage (such as `run.json`) and the lock.

When the run stops partway (a failure of the agent, the consecutive failure limit, a rate limit, or an interruption signal), the part of the finished documents is also merged before it stops with the original exit code, and the pipeline records of the failed documents are included in the same merge. After the merge, the worktree and the branch are removed and the run records are copied to the current working tree, so re-executing with the same `--run-id` resumes from the rest. If the merge is impossible because the same result was changed first at the integration destination, or if the process was forcibly terminated, the worktree is left without merging. In the former case, the remaining worktree and branch and the cleanup command (`git worktree remove --force <path> && git branch -D <branch>`) are output to standard error, and the command stops with exit code 1. When you re-execute with the same `--run-id` after resolving the cause, the merge is done from the remaining worktree.

In both a worktree and in-place, when `grade run` receives `exec stop`, SIGINT, or SIGTERM, it stops evaluating new documents and interrupts all agents under evaluation and all waits for a free slot of a provider. The results of finished evaluations are applied and integrated serially, and then the command stops with exit code 76. The remaining documents and the documents in the middle of evaluation are continued by re-executing with the same `--run-id`, and completed documents are not evaluated again.

| Signal                                   | Running evaluations                                                                                                                       |
| ---------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `exec stop --grade <run-id> --msg ...`   | Interrupts the agents under evaluation and the waits for a free slot, and takes in the completed results                                  |
| `exec stop --queue <queue-id> --msg ...` | Same as above. It arrives when the run is executed as a stage of an exec queue                                                            |
| SIGINT, SIGTERM (first time)             | Stops the process group of the agent; no result is kept for that document, and it is evaluated from the beginning when the run is resumed |
| SIGINT, SIGTERM (second time)            | Exits immediately with 130 or 143. If a merge is in progress, exits after finishing the merge                                             |

- The reason for the stop and the number of finished documents are written, with a worktree, in the body of the merge commit (`Stopped by <reason>` and `Graded <n>, remaining <m>`). In-place, they are kept in `<execution_path>/exec/stops/<date-time>-grade-<run-id>.json` (`stopped_by: grade-run`, `graded_documents`, and `remaining_documents`). Instructions to an exec queue are recorded by the runner of the queue.
- Instructions for the whole project (`exec stop --msg`) and with `--track` are for `exec run --auto` and `exec cycle`, and do not stop `grade run`.

When evaluating several documents in an overnight queue, do not line up a `grade run` for each document; repeat `--path` and run them in one run.

```bash
specdojo grade run --target kata --worktree --run-id bps-nightly \
  --path docs/ja/specdojo/rulebooks/bps-rulebook.md \
  --path docs/ja/specdojo/samples/bps-sample.md
```

What the native path handles is as follows.

- It handles `--stages 1` and the machine reporter. The experimental 3-stage configuration of the development shell script is outside the scope of the CLI.
- `--reference` and `--embed-documents` are reflected in the plan, and `--kind` selects `rulebook` / `recipe` / `sample` / `template` / `all` (the default) of the kata.
- It has no translation stage. Findings are written with Japanese as the authoritative text, so translation is normally not needed; only when English authoritative text of an old result is restated, create `message_ja` for display with `translation-plan` / `localize` as needed.

Failed documents and the reasons are kept in the run record, and until `--max-stage-failures` (default 3) is reached, an incomplete stage can be resumed. For the exit codes, see the explanation in “grade run” of when completed documents and failed documents are mixed.

When the output of the agent could not be read (a broken form of the output, such as an error in the markers of `$analysis`), only that document is redone once on the spot by the same grader.

- The number of times is fixed at one, and there is no setting for it. If the output still cannot be read after the redo, it counts as one failure.
- The fact that it was redone and one line about the first breakage are kept in the log (`grade run: retry <path> (1/1) after unreadable output from <actor>: <reason>`) and in `retries` for each document in the run record, and the first output is kept in `executor-output.attempt-1.txt` in the directory of the stage.
- Errors in the viewpoints of output that could be read (such as `unknown or non-applicable viewpoint`), and failures, timeouts, and rate limits of the agent, are not redone.
- The same applies with both `--worktree` and `--in-place`. With `--parallel`, only that worker redoes the work, and the evaluation of the other documents continues.

### 1.4. grade plan

`grade plan` generates two files for each target, an executor plan and a reporter plan, and by default saves them in `<execution_path>/grade/generated/plans/<target>/`. The files under `generated/` are derived files that can be regenerated, and are outside the scope of Git management and the document index. The save destination can be changed with `--out <directory>`. The filename is decided from the target path, and regenerating the same target overwrites the same file, so the history does not grow. The executor plan shows just one evaluation target with a repository-relative path, and also lists, as paths of reference materials, the corresponding documents resolved from the `rulebook` / `recipe` / `sample` / `template` references of the kata and their reverse references. When `specdojo.type` of the evaluation target is `guide` / `philosophy` / `standard` / `reference`, `<type>-authoring-standard.md`, looked up in the same order as for `--standard-changed`, is added to the reference materials, and the executor is instructed to use it as the yardstick for the section structure, descriptions, frontmatter, and prohibited content. When a standard itself is evaluated, it is not added to its own reference materials. If the standard is in none of those places, it is not added. When `--random-reference` is specified, one good example is selected at random from other documents of the same type with `status: ready`, and recorded as a reference for comparing the level of the descriptions. For kata, the candidates are of the same rulebook / recipe / sample / template type; for deliverables, they have the same `specdojo.type`. The example is not an evaluation target, and `ready` is not a guarantee of quality either. The example is selected again from the set of candidates at each regeneration, so only the example may change even in plans for the same target. When neither `--random-reference` nor `--reference` is specified, no reference is attached. The reporter plan has only the fixed facts of the target and the GradeSubmission template, and has no evaluation materials. The default pipeline does not use the reporter plan; it is used only when an LLM reporter is explicitly specified to compare the accuracy of transcription.

By default, the bodies of the target, reference materials, and example are not embedded in the plan. Only when `--embed-documents` is specified, their content at the time of plan generation is stored in the “Embedded materials” section of the executor plan. The frontmatter of Markdown is separated from the body as outside the line numbering, and the body is given line numbers starting from 1 that exclude the frontmatter. These numbers use the same basis as `line` of a finding, and normally the H1 is line 1. The upper limit of the embedded part is 100,000 characters. If the total of the evaluation target, reference materials, and example rendered with line numbers exceeds the limit, the CLI gives a warning and falls back to path references only for that plan. Within the limit, the executor is instructed to judge only from the embedded materials, without using file reading tools or search tools. Embedding increases the size of the plan and makes it stale when the target is updated, so the default remains path references.

The plan for a deliverable lists `done_criteria` of the deliverable catalog in order from `DC-001`, and passes the condition text, the Role code in charge, and the viewpoint to the executor. The executor declares each condition as `satisfied` / `unsatisfied` independently of the score, and `grade apply` converts that judgment and the reason for any shortfall as they are from the `[DONE_CRITERIA]` block into `done_criteria` of the GradeSubmission. `grade apply --target deliverable` validates that nothing is missing or extra, and updates the summary in the grade result sidecar and the detailed YAML in `<execution_path>/grade/criteria/` at the same time. There is one detail file per deliverable, and a re-evaluation overwrites the same file. After a document is moved, it is handled as described in “When the location of a document has changed”.

In a re-evaluation, `rule`, `severity`, `line`, and `message` from `findings[]` of the grade result sidecar are included in the plan as the previous findings.

- `line` is the position found again in the current body from the recorded text. The text of that line is not shown. This is because, if it were shown, it could be copied into the quotation without reading the body. For a finding whose text is not found, `line` is not shown; `location: changed-after-previous-grade` and the text as of the previous time (`previous_anchor`) are shown.
- `message` shows `message_ja` for display if there is one, and otherwise the authoritative `message`. Old records with English as the authoritative text are shown in Japanese if there is a Japanese translation.
- The previous levels, score, and verdict, and the history of resolution, are not carried over to the plan.
- With `--target kata`, findings from the old mechanical check, which made even `_ASSUMPTION_` major (the message is the Japanese text meaning “Unresolved `_TODO_` / `_ASSUMPTION_` remains.”), are not shown as previous findings. Findings attached by the mechanical check of `vp-qe-config-validity` are not shown for any target. Markers that still remain are pointed out again by the check of `grade apply`.
- Only the findings of the viewpoints that the agent evaluates this time are shown. Findings of viewpoints that do not apply to the current document are left out, and `grade plan`, `grade apply`, and `grade run` warn about their viewpoint, severity, and `message` on standard error (`left out a previous finding`). Even if a finding with the same text appears under another viewpoint, it is not regarded as a restatement. Findings of viewpoints that the CLI checks mechanically, such as the document structure, are not shown either, but there is no warning because the check points them out again.

The agent handles the previous findings as follows. See “Handling of previous findings” for how the returned restatements are checked.

- It checks whether each finding is still unresolved, and if it is, includes it in the findings of this time without changing a single character of the shown `message` (and without translating it even when it is shown in English), with a severity equal to or higher than the previous one and a `QUOTE` from the current body.
- When the previous problem has been resolved and only another, minor problem remains, it includes the basis for the lower severity in `message` of a new finding.
- So that the judgment is not swayed by the previous assignment of viewpoints, it evaluates each viewpoint independently on the current basis, and also detects problems not in the previous findings.

The applied result overwrites the latest sidecar, and the body of the deliverable is not changed.

Before judging, an executor with path references reads in full, with a file reading tool, the evaluation target, all reference materials, and the selected good example that the plan shows, and leaves the read operation of each path in the execution log. An executor that uses embedding reads only the same range embedded in the plan. The reference materials are used to compare the consistency between deliverables, and the good example is used to compare the concreteness of each section, the density of the basis, and what is missing or excessive; neither is an evaluation target. The executor does not mechanically carry over the expressions or defects of the example, and uses the rubric and viewpoints as the final assessment criteria. If the necessary materials cannot be read, the executor ends abnormally without guessing the content. The frontmatter of the grade plan and its section structure (“What to do in this task / Target item / How to proceed / Completion procedure / Conditions for abnormal termination”) conform to the exec plan. With `--target deliverable`, the mechanical check of `vp-qe-config-validity` makes major only the omissions that the author should fill in, out of the markers that remain in the body (see “Markers waiting for a decision” below), and with `--target kata` it makes only `_TODO_` major. This is because the standard for samples requires undecided matters to be made explicit with `_ASSUMPTION_` / `_UNDECIDED_`. For either target, markers in inline code and code blocks are regarded as explanations of the notation and are not counted.

Markers waiting for a decision: The check for `--target deliverable` separates the markers that remain in the body as follows. “Context markers” in the [[specdojo:document-metadata-standard|Document Metadata Standard]] is the authoritative source for how to write them.

| Marker that remains in the body                                                                      | Handling in grading                                                                                                                                            |
| ---------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `_TODO_`                                                                                             | `major`. The lines are combined into one finding                                                                                                               |
| `_UNDECIDED_` and `_ASSUMPTION_` for which who decides or when is not written                        | `major`. They are combined into the same finding as `_TODO_`, which shows the incomplete markers and their lines                                               |
| `_UNDECIDED_` and `_ASSUMPTION_` for which who decides and when are written (waiting for a decision) | Not a finding, and does not lower the score or the verdict. The marker, the line, and the text of the line are left in `pending_decisions` of the grade result |

- The handling is the same whether the `status` of the document is `draft` or `ready`.
- Documents in which matters waiting for a decision remain are shown by `pending=<count>` in the `graded:` line, `pending-decisions: <path>: <count for each marker>; verdict=<verdict>` in the standard error of `grade list`, “Grade” in the dashboard, and the review plan. If the verdict is `pass`, only decisions remain; if it is `needs-work`, findings to correct also remain.
- `pending_decisions` is an optional field, and is absent from results without matters waiting for a decision and from earlier results. Existing results switch to the new handling the next time the document is graded.

The executor plan has no JSON contract. The executor encloses each viewpoint between `[VIEWPOINT <id>]` and `[END VIEWPOINT]`, and declares `LEVEL: <0-4>` and, as needed, `FINDING <severity> line=<line>: <message>`. The executor writes the basis for the judgment and `message` of new findings in the language of `output_locale` in the settings; proper nouns, identifiers, and quotations may keep their original text. The basis and the reasoning process between the markers are free text. With this lightweight form of declaration, even agents that cannot generate JSON reliably can complete the analysis.

`line` of a finding is the line of the subject of the finding itself (not the line immediately before it). In Markdown, it is counted from 1 in the body, excluding the frontmatter and the blank line immediately after it; in YAML, it is counted from 1 in the original file. A finding about something missing, which has no line of its own, shows the line of the heading of the section where it has to be added (in YAML, the parent key), and a finding about the whole document shows the line of the H1 (in YAML, `id` of the document).

```bash
specdojo grade plan --target kata --changed-only --project prj-0001
# Embed the evaluation target, reference materials, and comparison reference in the plan
specdojo grade plan --target kata --changed-only --embed-documents --project prj-0001
specdojo grade plan --target kata --verdict pass --min-score 96 --max-findings 1 --project prj-0001
specdojo grade plan --target kata --ungraded --project prj-0001
specdojo grade plan --target deliverable --changed-only --project prj-0001
```

### 1.5. grade apply

On the line after `FINDING`, a short quotation copied from the target line is declared with `QUOTE: <quotation>`. The quotation is optional, and a response without it is also accepted. However, a restatement of a previous finding is not included in the result unless it has a quotation. `grade apply` compares the quotation with the body and decides `line` and `anchor` (the text of that line) for the record as follows.

| Result of comparing the quotation         | Recorded position                                                                                                                        |
| ----------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| On only one line                          | That line. If it differs from the declared `line`, it is corrected                                                                       |
| On several lines                          | The line closest to the declared `line`                                                                                                  |
| Not in the body, or there is no quotation | The declared `line`. If the quotation is not in the body, a warning is output to standard error output and the quotation is not recorded |

When the declared `line` is a blank line, a table rule, or a code fence, the nearest following line with content in the same section is recorded or, if there is none, the nearest preceding line with content (including the section heading). A quotation that could be matched is kept in the optional field `quote`. Earlier records without `quote` can also be read as they are.

When `grade apply --analysis-from <executor-output>` is run without `--from`, it parses the markers in the final response of the executor, mechanically generates a GradeSubmission, passes it through the existing GradeSubmission validation, and then applies it. No LLM reporter is started. The severity, line, quotation, message, and the status and reason of done_criteria are copied as declared, and only the level is corrected downward when it exceeds the severity limit. Transcription errors and broken JSON syntax do not occur. When `--submission-out <path>` is specified, the generated GradeSubmission is saved to a path in the repository (it is not saved with `--dry-run`). Because the executor makes the judgment, `--by <executor-nickname>` validates that the nickname exists in `.specdojo/agent-members.yaml` and records it in `graded_by` of the sidecar.

When the response of the executor does not satisfy the contract, it is rejected under the same parsing and validation conditions as the previous fidelity validation, and the error shows the reason with a path that starts with `$analysis`. The conditions for rejection are: missing, nested, or duplicate `VIEWPOINT` / `END VIEWPOINT` / `DONE_CRITERIA`; missing, duplicate, or badly formatted `LEVEL`; badly formatted `FINDING`; viewpoints that do not apply, or missing or duplicate viewpoints; no finding at level 3 or below; missing, duplicate, or unknown IDs in done_criteria; and `unsatisfied` without the content of the shortfall. Only the severity limit does not cause rejection; the level is lowered. Converting a rejected response again does not change the result, so retry by re-executing the executor.

Minor variations in the format of marker lines are normalized and accepted. The variations covered are leading whitespace, the block quote `>`, list markers (`-` / `*` / `+` and a space), and `**` that encloses the heading part of a marker, `LEVEL`, `FINDING`, `QUOTE`, `CAUSE`, or `DC-NNN`. This is because the content of the judgment is the same even if the executor formats it as Markdown, and it is not worth the cost of rejecting and re-executing. The bodies of message and reason are not normalized and are recorded as they are, including decorations such as `**`. A `FINDING` buried in a sentence is not regarded as a declaration. This is because, if positions other than the beginning of a line were allowed, a word appearing in the explanation of the basis would be mistaken for a declaration. On the other hand, a declaration in a different format at the beginning of a line, such as `Finding major line=3:`, `[FINDING] major line=3:`, or `FINDING[major]`, is not silently dropped; it is rejected as a badly formatted `FINDING`.

When `--from <grade-result.json>` is also used, the JSON returned by an LLM reporter is mechanically compared with the executor markers; mismatches, omissions, and additions are rejected before it is applied. This is a path for comparing and validating the accuracy of the reporter's transcription.

In the fidelity comparison of findings, only for message, Unicode canonical equivalence (NFC), consecutive, leading, and trailing whitespace, whitespace around punctuation, and `、。！？：；` (including full-width `，．`) and the corresponding ASCII punctuation are normalized. This is the boundary that allows only the differences in notation that a reporter causes while keeping the content. The case of letters, full-width and half-width alphanumeric characters, parentheses and dashes, and paraphrases of words or sentences are not normalized. The severity, line, and quotation must always match exactly. On rejection, the error shows the changed severity, line, and quotation, and the original text of messages that differ even after normalization.

During the transition period, the previous one-stage configuration that omits `--analysis-from` and specifies only `--from` is also accepted. This is a compatibility path for applying existing saved plans and GradeSubmissions; for newly generated plans, specify `--analysis-from`. `graded_by` in an old GradeSubmission is also accepted for input compatibility, but is not used for the record.

The optional field `cause` of a finding represents the cause. The grade plan for a deliverable has the executor declare `CAUSE: <JSON>` in one line on the line after `QUOTE` of each finding, and `grade apply` saves that JSON in `cause` of the finding. It is not declared in the grade of the kata itself. The common definitions of the cause are `FindingCause` in `src/shared/finding-cause.ts` and `docs/specdojo/schemas/v1/finding-cause.schema.yaml`, and they can be reused in edit records too.

| Cause         | Form of `cause`                                                                                      | Basis for the judgment                                                                                 |
| ------------- | ---------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| This document | `{"type":"document"}`                                                                                | Also includes cases where the problem location in the kata cannot be shown                             |
| Kata          | `{"type":"kata","kind":"recipe","location":"## 2. Questions for going deeper, quotation of line 3"}` | Only when the location of the cause can be shown by a heading, line, or quotation in the declared kata |

`kind` is one of `rulebook` / `recipe` / `sample` / `template`, and `location` must not be empty. Old results without a cause are handled as `document`. A cause is attached for all viewpoints, not only for redundancy, and does not affect the score, the verdict, the level limit by severity, the carrying over of previous findings, or the Japanese translation. Additions, omissions, and changes of causes are also checked when going through a reporter. The edit plan for maintenance expands the findings caused by the declared kata concerned from the latest sidecars of deliverables that have not changed since the evaluation. The plan of `fully-guided` keeps all findings, with their causes. See “How to maintain kata” in [[specdojo:ryu-guide]] for the operation.

`apply` requires a finding for a level of 3 or below declared by the grader (in the record, only viewpoints that need a recheck can be at level 3 or below without a finding), and limits `blocker` to level 0, `major` to a maximum of level 2, and `minor` to a maximum of level 3. In the mechanical conversion of executor markers, values over the limit are only corrected downward. A handwritten GradeSubmission is not corrected and causes a validation error. The category score is the average of the viewpoint scores (`level × 25`), and the overall score is the weighted average for each type of target. The verdict is `fail` if there is a `blocker`, `needs-work` if there is a `major` or the overall score is below `pass_score` of the current rubric (75 in `grade-rubric-v3`), and `pass` otherwise.

`apply` measures the size of Markdown documents without using an LLM and records it in `size_metrics` of the grade result. What is recorded is the number of characters in the body (excluding whitespace, separator rows of tables, and finding comments), the ratio to the sample that the deliverable declares, the increase since the previous grade, and the proportion of sections on the operation and verification of the document. If the previous result has no `size_metrics`, the increase is not recorded. When a metric exceeds a limit in `grade_rubric.size_limits`, a finding is attached to `vp-arc-conciseness`. If the executor did not show what can be cut with a finding of minor or higher under the same viewpoint, the finding of the metric becomes a note and does not lower the score. Old results without `size_metrics` can also be loaded as they are.

For a document with more items than the sample, the limits on the ratio to the sample are raised to match the number of items. The following three kinds are counted as items, with no settings per type.

| Kind                   | What is counted                                                                                                                                     | Field in `size_metrics` |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------- |
| Table rows             | Data rows of tables with content in two or more cells. Repetitions of the same row count as one                                                     | `item_rows`             |
| Sections with an ID    | Sections whose heading starts with an ID such as `BAC-01` or `SAC-SEC-01`, or ends with an ID in parentheses. Sections without text are not counted | `item_blocks`           |
| Lines of diagram edges | Lines in Mermaid and D2 diagrams that contain an edge expressing a relation or a transition                                                         | `item_edges`            |

When the total number of items is larger than in the sample, the number of added items of each kind is multiplied by the average number of characters of one item in the sample, and the result is added to the characters of the sample. No more than the characters actually added is counted, and the base never exceeds 8 times the characters of the sample. Items of a kind that the sample does not have are not added. The adjusted base and ratio (`adjusted_sample_characters` and `adjusted_sample_ratio`), the numbers of items in the sample (`sample_item_rows` and so on), and the limits in characters (`sample_limit_minor_characters` and `sample_limit_major_characters`) are also recorded and shown in the grade plan. For a document whose total number of items is the same as or smaller than in the sample, neither the base nor the limits change.

In aggregating the sections on operation and verification, the headings of the main content are obtained from the `template` of the rulebook that the document declares, and sections that match them, ignoring section numbers and whitespace, are excluded. For example, “Acceptance criteria” in the success criteria and acceptance criteria is not counted. For a type that does not declare a template (such as `template: not-needed`), the section names in the required rows (`○` or `必須`) of the tables in the “本文要件” (Content requirements) section of the Japanese rulebook are used as the headings of the main content. For example, “測定・検証方法” (Measurement and verification methods) in the non-functional requirements is not counted. Only tables that have a section name column (`章タイトル`, `見出し`, or `章`) and a required column (`必須`, `必須・任意`, or `必須/任意`) are read. Even if they are in the template or in the tables of the content requirements, headings that express revision, amendment, abolition, change management, impact of changes, matters to confirm, unresolved matters, approval, or publication, or the verification, checking, or quality of the document, are not excluded. Each line is judged by its deepest heading, so a section on verification of the document added under the main content is also included in the aggregation. If the rulebook or the declared template cannot be resolved, or section names cannot be read from the tables of the content requirements, the previous aggregation by words in headings is kept. The thresholds and past grading records are not changed.

In documents of every `type`, sections that explain verification, approval, and so on as their subject or as business content are not counted. The sections counted are those whose heading names no object, such as “Review conditions” or “Operation and review rules”, those whose heading names the document itself, such as “Verification of this document”, and the subsections under them whose headings contain the words. A section whose heading names another object, such as “Judging verification results” or “What triggers publication”, and the section of an item with an ID, such as “scf-001: Approval of the promotion”, together with everything under it, are regarded as the subject. The examples here are English translations. The default words are Japanese and are matched against Japanese headings, so sections with English headings are not counted.

```bash
# Mechanically convert the markers in the final response of the executor into a GradeSubmission and apply it
specdojo grade apply --target kata --path <document.md> \
  --analysis-from <executor-output.txt> --by <executor-nickname>
```

#### 1.5.1. When the location of a document has changed

When a document is evaluated after being moved to another location, the records of the same document at the previous location are deleted, and only the records at the new location are kept. Whether it is the same document is determined by the document ID. With `--commit` and `--worktree` of `grade run`, the deletion is also included in the same commit as the new records.

| Record                                       | Records deleted                                                                                                                                                                                                                          |
| -------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Details of done criteria (`grade/criteria/`) | Those with the same document ID whose document is no longer at the recorded location                                                                                                                                                     |
| Evaluation records (`grade/results/`)        | Same as above. They remain only when the document was moved across repositories. The findings of the previous result are not carried over                                                                                                |
| Progress of stages (`grade/pipeline/`)       | Same as above. They are deleted when the evaluation is complete (not on failure). An earlier record without `document_id` is regarded as the same document only when the hash of its content is the same as that of the current document |

In the following cases, the records are regarded as those of another document, and are neither deleted nor overwritten.

- When a document with the same ID is still at the recorded location (such as a document in another repository or another language). In this case, `id` of the newly written done criteria details is created from the path rather than as `<document-id>-grade-criteria`, so that it does not overlap.
- When the repository of the recorded location is not available locally and whether the document exists cannot be confirmed. The handling of `id` is the same.
- When the done criteria details at the write destination belong to a document with a different ID. The new details are written under another name created from the path and the document ID.

When a document has no ID, the evaluation record cannot be saved, so the command stops with an error and changes no records. Old records of documents that are not evaluated are not deleted.

### 1.6. grade validate

```bash
specdojo grade validate --target kata --project prj-0001
```

### 1.7. grade state

The progress of the stages is saved in JSON for each document in `<execution_path>/grade/pipeline/`. The stage to resume from and whether the limit has been reached are judged from `stage_completed`, `stage_failed`, `stage_total`, `consecutive_failures`, and `max_failures`, and an old state whose `content_hash` differs from the current body is not used for resuming. `grade state --target <target> --project <id> --path <document>` returns the state valid for the current body as JSON, and `--exhausted` returns the paths of the documents that have reached the limit. The script that runs per document updates the state, and deletes the file when the pipeline is complete.

### 1.8. Evaluating one document with the npm package

Normally, evaluate with `grade run --path <document.md>`. This section is the procedure for combining the internal commands as components. The minimum procedure to evaluate one document with only the components is generating the plan, running the executor agent, and applying the markers. Prepare `.specdojo/agent-members.yaml` and the execution settings of the agent first. Specify the path of the executor plan shown in the output of `grade plan` as `<executor-plan.md>`, and pass the same executor nickname to `--by` of `agent run` and `grade apply`.

```bash
# 1. Generate an executor plan for just one document
npx specdojo grade plan --target deliverable --project <project-id> \
  --path <document.md>

# 2. Pass the displayed executor plan to the agent, and save the final response including the markers
npx specdojo agent run --project <project-id> --plan <executor-plan.md> \
  --by <executor-nickname> --out <executor-output.txt>

# 3. Mechanically convert the markers into a GradeSubmission and apply it to the grade result
npx specdojo grade apply --target deliverable --project <project-id> \
  --path <document.md> --analysis-from <executor-output.txt> \
  --by <executor-nickname>

# 4. Validate the content hash and the number of findings of the saved result
npx specdojo grade validate --target deliverable --project <project-id>
```

This example, which handles a deliverable, requires `catalog_path` of the project. To evaluate a kata, replace `--target deliverable` in each command with `--target kata`. Listing several documents, retries, translation, and managing intermediate states have to be combined on the user's side.

### 1.9. The per-document grade pipeline of the SpecDojo source repository

This section is not a procedure for using the npm package; it is for developers who maintain the source repository of SpecDojo itself. `tools/grade/run-per-document.sh` is not included in `files` of the npm package, so users of the published package cannot run it. To run the grade pipeline for each document in the source repository, run this script from the repository root. The default `--stages 1` is a single stage with codex, and `--stages 3` is the previous configuration kept for compatibility. With `--target kata`, specify one of `rulebook` / `recipe` / `sample` / `template`, or `all`, for `--kind`. With `--target deliverable`, the targets are the deliverables of the deliverable catalog, and `--kind` is not used. Repeating `--path` processes only the explicitly specified documents. When `--embed-documents` is specified, the option of the same name is passed to `grade plan` of each stage. The selected value is saved in the Run state, so it cannot be switched when resuming the same `run-id`. `--changed-only`, `--dependency-changed`, `--rulebook-changed`, `--unreviewed`, `--ungraded`, `--incomplete`, and `--rubric-outdated` use the selection results of `grade list`, and when several are specified, the union of the results is processed. Only when none of them is specified, everything in the target range is processed. The default target is `kata`, and the default kind is `rulebook`.

```bash
# Only check the targets and the agent / reference
tools/grade/run-per-document.sh --run-id 20260901-rulebooks --limit 3 --dry-run

# Evaluate rulebooks in a single stage with codex. Re-executing with the same run-id resumes from where it was interrupted
tools/grade/run-per-document.sh --run-id 20260901-rulebooks --stages 1 --kind rulebook

# Embed the evaluation target and reference materials in the plan, and evaluate only with the embedded materials
tools/grade/run-per-document.sh --run-id 20261004-embedded --stages 1 --kind rulebook \
  --embed-documents

# Re-evaluate up to 15 kata (the 4 kinds) that are changed, not evaluated, stage incomplete, or old rubric
tools/grade/run-per-document.sh --run-id 20260908-recheck --kind all \
  --stages 1 --changed-only --ungraded --incomplete --rubric-outdated --limit 15

# Re-evaluate up to 10 deliverables that are changed, not evaluated, stage incomplete, or old rubric
tools/grade/run-per-document.sh --run-id 20260912-deliverables --target deliverable \
  --stages 1 --changed-only --ungraded --incomplete --rubric-outdated --limit 10

# Evaluate again up to 10 deliverables evaluated with an old rubric
tools/grade/run-per-document.sh --run-id 20260928-rubric-v2 --target deliverable \
  --stages 1 --rubric-outdated --limit 10
```

With `--stages 1`, the defaults of stage 1 are `codex-expert-executor` / mechanical conversion (`machine`) / no reference, and stages 2 and 3 are not run. `job-grade-kata` and `job-grade-deliverable`, which run periodically, use `grade run`, not this script.

The default reporter is `machine` in all stages. A stage with `machine` does not start a reporter agent; it converts and applies the markers of the executor with `grade apply --analysis-from <executor-output> --submission-out <grade-submission.json>`. When the declaration of the executor exceeds the level limit allowed by the severity of the findings, the mechanical conversion lowers the level to the limit, and the values before and after the correction are recorded in `level_corrections` of the grade result. When `grade apply` rejects a response, the rejected response is kept as `executor-output.rejected.txt` and the reason as `apply-rejection.log` in the directory of the stage, and the executor is re-executed only once and the conversion is done again. Only for a stage for which the nickname of an agent is specified with `--stage-<n>-reporter <nickname>`, an LLM reporter is started as before and the fidelity comparison of `--from` is performed; on rejection, the reporter is re-executed only once. Use an LLM reporter only to compare the accuracy of transcription.

After saving the authoritative grade result, the script uses `grade translation-plan` to create an array consisting only of the text of English findings. Findings are written with Japanese as the authoritative text, so English findings are limited to cases such as English authoritative text restated from old results. If there are 0, the translation stage (the translation agent and `grade localize`) is not run. Only if there is 1 or more, they are passed to the default `gemma26-translator` (can be changed with `--translation-by`). The plan requires returning a JSON string array of only the translations, with the same number and the same order, keeping every character of the original inline code unchanged, and not adding inline code or backquotes that are not in the original. English words and phrases outside inline code are translated into Japanese, except proper nouns and identifiers.

`grade localize` fails all items if the number does not match. If the number matches, it validates that each element is a string that is not empty, that it includes hiragana or katakana, and that the multisets of inline code in the original text and the translation match, and applies only the items that pass to `message_ja`. An item in which original inline code is missing fails with `missing-inline-code`, and an item with added inline code that is not in the original fails with `extra-inline-code`. The 0-based `translation_index`, the finding ID, and the reason of each failed item are output as JSON to the required `--rejections-out <path>`. For each of these indexes, the script retranslates only once with `grade translation-plan --translation-index <index>` and `grade localize --translation-index <index>`; if the item fails again, the authoritative `message` is also saved for display. Failures of the translation agent or the JSON also go to the same fallback, and the translation stage does not change the viewpoint, level, severity, line, score, or verdict.

With `--stages 3` for compatibility, the executor and reporter of each stage can be specified individually. The comparison reference of stage 1 is by default `docs/ja/specdojo/<kind-directory>/prj-overview-<kind>.md`, according to `--kind`. For example, with `--kind recipe`, it is `docs/ja/specdojo/recipes/prj-overview-recipe.md`. If the corresponding default document does not exist, a warning is given and stage 1 also continues without a reference. An explicit `--stage-1-reference` takes priority over the default value, but only `prj-overview` Markdown documents in the directory of the selected kind are accepted, and a different kind or `none` is an input error. By default, stage 2 has no reference, and stage 3 is a check by `codex-expert-executor` without a reference. Stage 3 is run only when stage 2 satisfies all three conditions: `pass`, a score of 96 or higher, and 1 finding or fewer. The resolved configuration can be checked in the `stage=<n>` lines of `--dry-run`.

The execution state within a Run is by default saved for each document and stage in `logs/grade/runs/per-document/<run-id>/documents/`; to change the save destination, specify it with `--work-dir`. The documents selected the first time are fixed in `selection.txt` of the same Run, so even if updates of grade change the selection result at resumption, the incomplete stages continue with the same targets. The progress across Runs is saved in the JSON for each document mentioned above, and a new Run resumes from `stage_failed` or `stage_completed + 1`. If `stage_total` of the saved state differs from the number of stages this time, the old evaluation is not carried over as complete; the state is deleted, and the document is re-evaluated from stage 1 with the current configuration. `grade state` does not return a state whose `content_hash` differs from the current body, so such a state is not subject to this reset. Plans are placed in `logs/` because the plans of each stage have the same document ID, and `index build` would fail with a duplicate ID under `docs/`. When an agent returns a rate limit, the script is interrupted with exit code 75, and that stage is not counted in the number of failures. Re-executing with the same arguments and `--run-id` continues from the incomplete stage without applying completed stages again. If the settings differ from the saved Run state, a new `--run-id` is required so that results under different conditions are not mixed.

At a normal end, the summary line `grade pipeline complete:` is output after the number selected and the number visited are compared. An end that does not reach the summary line outputs the rate limit, the signal, the failed command, the document being processed, and the documents not started to standard error, and exits with a value other than 0. When piping the output to `tail` or a similar command, the default exit code of the pipe is that of the last command, so save the exit code of the grade side with `pipefail` and `PIPESTATUS` of Bash.

```bash
set -o pipefail
tools/grade/run-per-document.sh --run-id 20260901-rulebooks --kind rulebook | tail -20
grade_status=${PIPESTATUS[0]}
exit "$grade_status"
```

The status, elapsed seconds, verdict, score, number of findings, executor, reporter, reference, and number of consecutive failures of each stage can be checked in `results.tsv` in the same directory. A normal failure of the agent or apply stops the processing of the document at that stage, keeps the preceding stages that succeeded, and is retried from the same stage the next time. The default limit of consecutive failures is 3, and can be changed with `--max-stage-failures`. A document that has reached the limit is removed from the targets of processing, but is included in `results.tsv` as a `retry_exhausted` row, so that the reporter can prompt human action.

### 1.10. grade prune

`grade prune` cleans up the evaluation records (`grade/results/`, `grade/criteria/`, and `grade/pipeline/`) left behind by deprecating, deleting, or renaming documents. By default (`--dry-run` is the same) it only lists them, and it removes them only with `--yes`. It does not commit after removing, so check the diff and commit it yourself. `--yes` is refused in the environment of an executor or reporter.

```bash
specdojo grade prune --project prj-0001        # check the list
specdojo grade prune --project prj-0001 --yes  # remove the listed records
```

The records to be removed are written to standard output as the reason, the record file, and the recorded document path, separated by tabs.

| Reason       | State                                                                                                                             |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------- |
| `missing`    | There is no document at the recorded place, and no document with the same ID in the current checkout or the declared repositories |
| `deprecated` | The document has `status: deprecated` or is under `trash`                                                                         |

The following records are not removed; they are written to standard error with `kept:`.

| Reason                 | State                                                                                                                                                |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `moved`                | A valid document with the same ID is at another place. The next evaluation cleans it up (see “When the location of a document has changed”)          |
| `other-checkout`       | The document exists only on another branch or work tree. A document deleted in the current history that remains on a branch behind it is not counted |
| `repository-not-found` | The repository is not available locally, or is not declared in `repos`                                                                               |
| `unreadable`           | The record cannot be read                                                                                                                            |

Branches that have not been fetched cannot be checked, so bring in the branches you need before removing records.

## 2. Related guides

| Details                                 | See                                                             |
| --------------------------------------- | --------------------------------------------------------------- |
| exec operation (how to choose the path) | [exec Operation Guide](../guides/exec-operation-guide.md)       |
| routine operation                       | [routine Operation Guide](../guides/routine-operation-guide.md) |
| Agent settings                          | [exec Configuration Guide](../guides/exec-config-guide.md)      |
