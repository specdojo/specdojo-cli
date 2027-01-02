---
specdojo:
  id: specdojo:review-guide
  type: guide
  status: draft
  translated_from:
    locale: ja
    source_hash: ab351499fd993df0b4fe54a469dff2da6092731fc5a356f1a1aff5b5638056e6
    date: "2027-01-02"
---

# Review Guide

This guide explains how to proceed with review in SpecDojo, and how review and grade divide the work. Review is the work of receiving, as established facts, the quality of the deliverable that grade evaluated, and deciding whether this task may be completed.

**Audience**

- People in charge and agents who execute SpecDojo review plans, and quality managers

**What you will learn from this document**

- The division between grade and review, the inputs of review, the composition of the review plan and result, recording the verdict, handling instructions for improvement, and the conditions for making a deliverable ready

**What to read next**

- See the [[specdojo:ryu-guide|Ryu Guide]] for how to use kata in review, and the [[specdojo:plan-result-lifecycle-guide|plan/result Life Cycle Guide]] for the life cycle common to plans and results.

If you are executing a review for the first time, reading `Position of review`, `Review plan and review result`, and `Completion and finalization` is enough to perform it. See `Viewpoints that grade evaluates` for the definitions of the viewpoints that grade evaluates, `Recording review results` for deciding whether to copy instructions for improvement, and `Templates of instructions to agents` for the wording when you request a review from an agent by hand.

## 1. Position of review

This section shows what review judges, what it takes as input, and how it divides the work with grade and machine validation.

### 1.1. Role of review

grade and review judge different targets. The two are not overlapping evaluations; they answer different questions.

| Path   | Assessment target  | Output                                                                 | Question                              |
| ------ | ------------------ | ---------------------------------------------------------------------- | ------------------------------------- |
| grade  | Deliverable        | grade (verdict and score) and findings                                 | What is the quality of this document? |
| review | Result of the task | verdict (whether it can be completed) and instructions for improvement | May this work be completed?           |

Even when the quality is low, the work may be complete within the scope of the current task; and even when the quality is sufficient, the task cannot be completed if what it required has not been done. Review judges this difference.

- Do not evaluate the same target twice by the same criteria. grade evaluates the quality of a deliverable, such as completeness, consistency, validity, verifiability, and traceability, for each viewpoint.
- Review does not redo the judgment for each viewpoint, and does not raise again the findings that grade has already detected. If you have doubts about the evaluation record, record what the doubts are and why re-evaluation is necessary in the instructions for improvement.
- For the done criteria of the task, `done_criteria` defined in the deliverable catalog of the target project is authoritative. When the evaluation record contains the judgment of whether they are satisfied, use it as fact.

### 1.2. Inputs of review

Review treats the following as its inputs. The documents used for checking are limited to those listed in the review plan.

| Input                | Authoritative file                                   | Role                                                                                                              |
| -------------------- | ---------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Evaluation record    | grade result sidecar                                 | The verdict and score of grade, the level for each viewpoint, and the findings. Also presented in the review plan |
| review plan          | `execution/runs/schedule/<task-id>/<run-id>/plan.md` | Fixes the target deliverable, the evaluation record, the done criteria, and how to proceed                        |
| Execution record     | result of the preceding edit task                    | What was changed, and which validations were executed                                                             |
| Target deliverable   | -                                                    | The Markdown / YAML / JSON or other files whose changes are checked                                               |
| Deliverable catalog  | `dct-*.yaml`                                         | Defines the deliverables, the dependencies, and `done_criteria` (text / roles / viewpoint)                        |
| Related deliverables | -                                                    | `depends_on` deliverables and the project context                                                                 |
| Register             | `generated/pjr-index.md`                             | Where unresolved matters, issues, risks, change requests, and decisions are copied to                             |

### 1.3. Division among grade, machine validation, and review

Settle what a machine can check, and the quality of the deliverable, before the decision of review.

| What is checked                    | Main method                           |
| ---------------------------------- | ------------------------------------- |
| Required keys of YAML / JSON       | JSON Schema                           |
| Types, enums, and ID formats       | JSON Schema                           |
| Basic structure of Markdown        | lint, custom validator                |
| Links and references               | custom validator                      |
| Uniqueness of IDs                  | custom validator                      |
| Synchronization of generated files | generate command, diff                |
| Quality of the deliverable         | grade (evaluation for each viewpoint) |
| Whether the task can be completed  | review (verdict)                      |
| Responsibility for the decision    | human approver                        |

Correct a deliverable that failed machine validation before the review.

### 1.4. Common viewpoints and project differences

The common authoritative source for viewpoints is the [[specdojo:pm-review-viewpoints|Common Review Viewpoints]]. `viewpoints_path` of a project is not a full copy of the common authoritative source; it holds only the following differences.

- It inherits the common authoritative source, one level only, with `extends: specdojo:pm-review-viewpoints`. Multi-level inheritance is not performed.
- For `categories`, `coverage_types`, `severity_levels`, `verdict_definitions`, and `viewpoints`, an item with the same `id` is overwritten as a whole; for `role_viewpoint_sets`, an item with the same `role` is overwritten as a whole; and new keys are added.
- `disabled` excludes common items or added items from the resolved result. Upserting and disabling the same key cannot be declared at the same time.
- The resolution order is fixed as “common authoritative source → project upsert → `disabled`”.

The standard roles are PO, PM, BA, ARC, DEV, QE, UX, and OPS. A project that uses its own role defines the Role code in `pm-roles.yaml` in the shape given in “Add project-specific roles” of the [[specdojo:people-and-organization-definition-standard|People and Organization Definition Standard]], and then adds `viewpoints` and `role_viewpoint_sets` for the same role to the project differences. The existing full format can be read as compatible input, but what `config scaffold --viewpoints` newly generates is the difference format.

## 2. Viewpoints that grade evaluates

A viewpoint is a definition with which grade evaluates a deliverable. This section shows from which direction a viewpoint traces the deliverables, and what type of thing it checks.

### 2.1. Basic passes of evaluation

Viewpoints are evaluated in three passes.

#### 2.1.1. From higher to lower

Check whether the purpose, needs, and constraints of the higher-level deliverables are expanded into the lower-level deliverables.

What is mainly detected

- There are no requirements or specifications corresponding to a higher-level need
- An important constraint is not reflected in the design or operations
- The viewpoint of non-functional aspects, exceptions, operations, or audit has disappeared in the lower-level deliverables

#### 2.1.2. From lower to higher

Check whether functions, specifications, or design decisions without a higher-level basis are mixed into the descriptions of the lower-level deliverables.

What is mainly detected

- Additions to the specification without a basis
- Design decisions outside the scope
- Functions added by the guesswork of an agent
- Constraints or exceptions not explained between deliverables

#### 2.1.3. Cross-cutting viewpoints

Regardless of the type of deliverable, check across the viewpoints that are easily missed.

What is mainly checked

- Stakeholders
- Usage situations
- Business events
- Exceptions and abnormal cases
- Permissions and responsibilities
- Status transitions
- Inputs, outputs, and data
- External integration
- Non-functional needs
- Operations and maintenance
- Audit and evidence
- Acceptance criteria
- Traceability

### 2.2. How to use coverage_types

`coverage_types` is the vocabulary that expresses “what type of thing a viewpoint checks”.

`coverage_types` is not the viewpoint itself but an axis of exploration in evaluation. For example, `vp-ba-requirements-completeness` checks for omissions across several types such as `stakeholder`, `exception_case`, `non_functional`, and `traceability`. `coverage_types` in a viewpoint definition is used in the evaluation by grade, and is not recorded in the review result.

### 2.3. Evaluating needs, requirements, and specifications

Omissions and errors in needs, requirements, and specifications are hard to detect from a single deliverable alone. Viewpoints check the correspondence with adjacent deliverables. [[specdojo:needs-to-implementation-philosophy|Needs to Implementation Philosophy]] is the authoritative source for the definition of each concept (need / requirement / specification / design / implementation) and for typical failures such as missing traces of Why → What → How and mixed levels of detail, and it is the foundation of the evaluation viewpoints.

| Target        | Main checks                                                                                                                                        |
| ------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Need          | Whether the business purpose, users, business events, constraints, success conditions, non-functional needs, and operational needs are all covered |
| Requirement   | Whether the needs are expanded into functions, non-functional aspects, permissions, data, and acceptance criteria                                  |
| Specification | Whether the screens, APIs, states, business rules, exceptions, data, and verification conditions for the requirements are clear                    |
| Design        | Whether the structure, constraints, responsibilities, data, external dependencies, and operation methods that realize the specification are clear  |
| Operations    | Whether the handling of changes, inquiries, incident response, audit, and maintenance after release is clear                                       |

### 2.4. Evaluation attributes and rubric shared with grade

viewpoint is the authoritative source for the continuous quality assessment `specdojo grade`, and all viewpoints are targets of grade. Because the review plan also judges which done criteria apply from the same viewpoint definitions, no separate viewpoint IDs are created only for grade. The following attributes of each viewpoint determine the path of judgment and what it applies to.

| Attribute        | What it determines                                                                                  | When omitted                          |
| ---------------- | --------------------------------------------------------------------------------------------------- | ------------------------------------- |
| `evaluation`     | Where the criterion for judgment is located. Used only to choose the execution path of the judgment | Cannot be omitted                     |
| `grade_targets`  | Major classification of the evaluation path (`kata` / `deliverable`)                                | Applies to both kata and deliverables |
| `document_kinds` | Fine classification of document types by rulebook ID                                                | Applies to all types                  |

When both `grade_targets` and `document_kinds` are specified, only documents that satisfy both are targets. The declaration of `document_kinds` is used by both the grade plan and the review plan. The old field `continuous` has been removed, and loading gives an error if it remains in a viewpoint definition.

`evaluation` is classified not by “where the basis needed for the judgment is” but by “where the criterion that decides what is correct is”. When adding a viewpoint, judge by whether the wording of `check` states what to compare with.

| `evaluation`    | Where the criterion is located                                                                               | Example wording of `check`                                                                    | Execution path in grade                                             |
| --------------- | ------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| `deterministic` | A machine-readable rule (schema, lint)                                                                       | Is it consistent with the schema; is it consistent with the documentation system              | Judged by code                                                      |
| `referential`   | Another document, a declared definition (such as `done_criteria`), or a criterion that `check` itself states | Does it not contradict ...; does it satisfy `done_criteria`                                   | Passed to an agent. What to compare with is instructed              |
| `discretionary` | Brought in by the one who judges. The documents have no criterion                                            | Is it stated to the extent necessary; is it at a usable level of detail; is it understandable | Passed to an agent. The stability of the judgment is not guaranteed |

Even a viewpoint that includes words of sufficiency such as “necessary and sufficient” or “an appropriate level of detail” is `referential` if `check` states the criterion for judgment. A `discretionary` viewpoint can be moved to `referential` by writing the criterion in `check`. `evaluation` does not express the executing party. The old values `agent` / `human` have been removed, and loading them fails with an error that shows the new values.

`specdojo.rulebook` in the frontmatter is the authoritative source for the type of a document. Because the type is resolved from its own `specdojo.id` for a rulebook document and from `frontmatter_template.specdojo.rulebook` for a template document, the rulebook / recipe / sample / template / deliverable that belong to the same kata are judged by the same rulebook ID. `rulebook: none`, not set, `undecided`, and `not-needed` are unclassified.

Each item of `document_kinds` works as follows.

- `include`: Applies only to the listed types. It cannot be specified together with `exclude`.
- `exclude`: Excludes the listed types.
- `unclassified`: The handling of unclassified documents. By default the viewpoint applies to them, and only viewpoints that state `unclassified: exclude` exclude them.
- `confirmed_default`: A record that it was decided to leave a rulebook not listed in `include` / `exclude` with the default result. It does not change the judgment of application. The same rulebook cannot be written here and also in `include` / `exclude`.

For a viewpoint that lists rulebook IDs in `include` or `exclude`, make sure that the handling of every rulebook has been decided. A viewpoint that declares only `unclassified` is out of scope. For updates when a rulebook is added or renamed and for the validation of missing decisions, follow `Maintenance rules` in the [[specdojo:rulebook-authoring-standard|Rulebook Authoring Standard]].

The score and verdict of a document are determined as follows from `grade_rubric` in the common authoritative source (the current version is `grade-rubric-v3`).

- The score of a viewpoint is `level × 25`. Levels 0-4 are shared across categories.
- The score of a document is the weighted average of the score of each category (average level of the viewpoints × 25) by the weights in `weights`. The weights are held separately for kata and deliverables, and a category with no viewpoint applied to the document is excluded from the weighted average.
- The verdict of a document is `fail` if there is a blocker, `needs-work` if there is a major or the score is below `pass_score` (75), and `pass` otherwise. 75 corresponds to the score of level 3 (minor issues).
- A rubric with no weight for the category of a viewpoint fails with an error when grade is executed.

The scores and verdicts of grade results with different rubric versions cannot be compared. Before using results of an old version as the basis for the current quality or for comparing trends, list them with `grade list --rubric-outdated` and re-evaluate them. `--changed-only` does not detect differences in the rubric.

grade is the latest snapshot of continuous monitoring, and the review result is the history of forming agreement at completion. The grade of kata is used for deriving the approach in the schedule strategy, but does not substitute for forming agreement at completion or for final approval.

#### 2.4.1. Responsibility boundary between deliverable grade and review result

For the current quality of a deliverable and its re-evaluation after changes, `grade run --target deliverable` (`grade list --target deliverable` if you only choose the targets) is authoritative. grade also judges whether each of the `done_criteria` in the deliverable catalog is satisfied, independently of the score.

Do not use the following results as the basis for the current quality.

- A grade whose saved `content_hash` does not match the hash of the whole current deliverable file.
- A grade for which, although the body has not changed, another document that the viewpoint compares with (such as the deliverable catalog or the member definition) changed after the evaluation.
- A review result whose deliverable was changed after the review was executed.

You can choose these grades with `grade list --target deliverable --changed-only`. Refer to “grade” in the [[specdojo:command-reference-grade|CLI Command Reference (grade)]] for the detection mechanism and the changes that are not detected.

A document based on the implementation (a document that declares `evidence_refs` in the deliverable catalog) also becomes outdated through changes to the implementation. For a document that appears in the list of `trace stale`, use edit and grade if it needs correction; if it does not need correction, update the record with `trace confirm`, leaving the reason. Read the warning of `trace touched` from the commit hook and CI as a signal to “check that document again after this commit”. Refer to “trace” in the same reference for the mechanism and how to use the commands.

A review result is an immutable history that records who checked what and which agreement was made at a particular point in time. Existing review results are neither deleted nor migrated, and are not used for judging the latest state. The task of the completed-version review that the standard flow of the Schedule places before finalization (phase set `review-pass`; see the [[specdojo:schedule-design-guide|Schedule Design Guide]]) and its gate `G-*-review-pass` are kept as the gate for forming agreement and final approval by people, and grade is responsible for the re-evaluation of continuous quality. This removes the need to synchronize the two results as the same latest state.

For the following two viewpoints, which deal with the responsibility and the volume of a document, the criterion for judgment is placed in `check` in the [[specdojo:pm-review-viewpoints|Common Review Viewpoints]], and in operation they are handled as follows.

- `vp-arc-single-responsibility`: An index, catalog, or overview whose responsibility is itself to give directions to several topics is excluded with `document_kinds.exclude`, and exceptions are not mixed into the judgment text. grade does not create files or assign IDs; a human checks the candidate boundaries in the finding, and decides whether to adopt the split and whether to file a PJR. After filing, handle the changes to the new files, the deliverable catalog, the documents that refer to it, and the corresponding sample, recipe, and template as normal edit tasks.
- `vp-arc-conciseness`: In a Markdown document, when a size indicator measured by machine exceeds the limit in `grade_rubric.size_limits`, a finding that begins with “Size metrics:” is attached. The score is not reduced for length alone, and unless a finding of minor or higher shows a place that can be cut, the size finding is downgraded to note. The limit can be changed with `grade_rubric` in the viewpoint definitions of the project. Refer to “grade” in the [[specdojo:command-reference-grade|CLI Command Reference (grade)]] for the breakdown of the metrics.

## 3. Review plan and review result

A review in SpecDojo is performed after creating a review plan, and leaves a review result.

`specdojo exec plan` or `specdojo exec run` generates the review plan when it is needed. The review result is scaffolded at `specdojo exec claim` (including when `specdojo exec run` also performs the claim), and is updated in the form of frontmatter + Markdown by `specdojo exec run` or by the work of a person.

```text
edit task (creates or revises the deliverable)
  ↓
grade (evaluates the deliverable; not re-executed if the evaluation record is up to date)
  ↓
exec plan / exec run → review plan (execution/runs/schedule/<task-id>/<run-id>/plan.md; presents the evaluation record)
  ↓
human / agent review (decides whether the task can be completed)
  ↓
review result (execution/runs/schedule/<task-id>/<run-id>/result.md)
  ↓
Completion / re-evaluation / replanning
```

The review plan fixes “on what basis to decide whether this task can be completed”. The review result records “which evaluation record and execution record were compared, and which verdict was chosen”.

| Deliverable   | Role                                                                                                                                                                            |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| review plan   | Defines the target deliverable, the evaluation record (verdict and findings of grade), the done criteria, how to proceed, and the completion steps                              |
| review result | Records the check of the evaluation record, the basis for the decision, the unmet items and instructions for improvement, the checks according to the approach, and the verdict |

### 3.1. Aim of completion in an edit plan

An edit plan for normal editing of deliverables does not perform a self-review by viewpoint. Instead, it presents `done_criteria` as “the aim of completion” in a plain bullet list (without viewpoints or coverage), and the editor aims to satisfy it while writing in line with the rulebook / recipe / sample / template and “How to proceed”.

- The rulebook (required items and prohibited content), the recipe (how to write, review viewpoints, and final checks), the sample, and the template ensure quality.
- The subsequent grade performs the primary judgment of `done_criteria`.
- Maintenance approaches have different targets and assessment criteria, so the aim of completion is not presented.

An edit plan does not perform a self-review by viewpoint in order to avoid the side effect of inserting excessive descriptions into the deliverable in an attempt to satisfy each viewpoint. In a review task, do not correct the deliverable; judge from the standpoint of a third party.

### 3.2. grade before review

Before generating the plan of a task with `mode: review`, `specdojo exec run` has the runner itself execute grade on the evaluation target. The executor (the agent that performs the review) is not made to execute grade. This keeps the evaluation independent.

This automatic grade uses `grade run` of the same npm package. No development scripts need to be placed. It takes over the entity name and startup settings of the selected review agent, and performs plan generation, evaluation, and reflection in the sidecar for one target. The grade of a deliverable needs `catalog_path` of the project. See the [[specdojo:command-reference-grade|CLI Command Reference (grade)]] for running it alone and for the steps for each part.

The evaluation target and `--target` are determined as follows.

- The evaluation target is the deliverable. When `approach` is `rulebook-maintenance` / `recipe-maintenance` / `sample-maintenance` / `template-maintenance`, the revised kata itself is the evaluation target (`--target kata`).
- When the evaluation target is a kata document (under `rulebooks` / `recipes` / `samples` / `templates` of `docs/ja/specdojo/`), or the deliverable is in a deliverable catalog with `domain: kata` (such as `dct-kata`), it is evaluated with `--target kata` regardless of `approach`. “Target type of grade” in the review plan also has the same value. This is because there is one evaluation record sidecar per document: if the same document were evaluated as both `deliverable` and `kata`, the later evaluation would overwrite the earlier one, and the freshness check would always show that it is not up to date.

Execution and the handling of failures are as follows.

- When the `content_hash` of the evaluation target matches the `content_hash` of the existing evaluation record sidecar, and the sources of the evaluation have not changed since the evaluation either, grade is not re-executed and the existing evaluation record is used. In either case, the evaluation is performed once.
- The sources of the evaluation are those recorded in `source_hashes` of the sidecar. The dependencies of the deliverable, the declared rulebook, the authoring standard, the viewpoints and the rubric that apply to the evaluation target, and the comparison sources declared by the viewpoints are compared by the hash of their content. Merely re-evaluating a dependency or a kata does not count as a change. A source without a record counts as changed, because its freshness cannot be confirmed. However, for an old result without a record of the viewpoints, only the version of the rubric is compared. Changes to rulebooks bundled in the npm package are not covered.
- grade is executed with `grade run --path <target-document>`, narrowed down to the one evaluation target. It is not executed when the evaluation target cannot be resolved or with `--dry-run`.
- When grade fails, it is tried up to 3 times in total, with a different run ID each time. Even if it still fails, the review is not stopped: the execution result and the freshness of the evaluation record are shown in the review plan, and the review records them as the verdict (such as `grade-stale` / `grade-unavailable`). However, the runner does not make the task done but makes it blocked, and leaves the reason for the failure and the next operation in the block reason and in `block_reason` of the result.
- When the target cannot be evaluated (grade still fails after the retries, or the verdict is `grade-unavailable`), the block reason also carries the stop scope as `scope=` and the person in charge of supplying what is missing as `owner=`. What is stopped is the completion of that review task and the tasks that depend on it. The person in charge is the `owner` of the task in the schedule; when there is none, `owner=undetermined` is written with the reason. The block reason stays free text, so earlier records without these two fields are read as before.
- At the review phase, even if the executor records the freshness check by `--changed-only`, `--dependency-changed`, `--rulebook-changed`, or `--standard-changed` of `grade list` as a failure, the runner does not block on that alone. The freshness is judged by the verdict of the review. Failures of other validations block.
- Also when resuming a review of the schedule (resuming from the reporter or the executor), the runner checks grade before the agent of the review. When the evaluation record sidecar in the worktree differs from the latest in the root, it creates a commit that merges it into the exec branch. The evaluation record section of the plan remains as of the previous execution, so the evaluation record as of the resumption is added to the instructions to the agent. In a resumption from the reporter in which such a merge occurred, the result of the executor judged with the old grade is not reused, and the run is redone from the executor.
- The automatic grade waits for the end of execution in the same project with `--if-busy wait`, and isolates the retry state in the run with `--isolate-pipeline-state`. An identifier of the target path is included so that run IDs do not collide even when several kata are evaluated in the same second.

When the intent of the Schedule is `improve-kata` / `bootstrap-kata-set`, regardless of the `approach` of the review, the rulebook and the declared sample, recipe, and template are also graded in order, in addition to the representative deliverable.

- When there are several samples, all of them are targets. If sample is `not-needed`, it is excluded.
- When the representative deliverable is the same document as a declared kata, it is evaluated only once.
- That the latest grade of every kata is `pass` is an additional done criterion. When it is not met, use the verdict in the following table; bypassing it with `complete-with-findings` is not possible. The runner also restricts the judgment of completion of the result by this condition.

| State of the grade of the kata                                                                                     | verdict             |
| ------------------------------------------------------------------------------------------------------------------ | ------------------- |
| `needs-work` / `fail`                                                                                              | `incomplete`        |
| Not evaluated, old result, or unresolved reference (not declared, `undecided`, or unresolved in `bootstrap_scope`) | `grade-stale`       |
| Unreadable                                                                                                         | `grade-unavailable` |

### 3.3. Comparing the subjects before recording completion

For a review of the schedule, and for a review plan executed in place (`exec run --task` / `--plan`), the runner takes the hash of the content of the subjects when the review starts, and compares it again before it records completion. It does not rely on what the reviewer reports.

- The subjects are the evaluation target of grade, all the deliverables when the task targets several, and, in a schedule that maintains kata, the rulebook and the declared sample, recipe, and template.
- It compares both the working tree of the integration destination and, in an isolated run, the task worktree. The same applies to documents in a product repository (`<repo>:<path>`). Uncommitted edits also count as a change.
- Because it compares only the files of the subjects, the result and the execution records that the review writes do not stop it. When a subject is a directory, the files that Git ignores and those under `execution_path` are excluded.

The runner checks in the following order, and once it finds a reason to stop, it does not check the rest. Even when several reasons apply, only the first one remains.

1. The review is on hold. This applies when grade failed, when the verdict is `grade-stale` / `grade-unavailable` / `changed-during-review`, when the verdict is `incomplete` and no human finalize task follows, and when the verdict cannot be read. The last two stop only tasks of the schedule.
2. A subject changed.
3. The result is not filled in, or its frontmatter was altered.

When a review stops at 1, the verdict is not rewritten to `changed-during-review`, even if a subject also changed.

In a schedule that maintains kata, before 1, the runner rewrites a verdict of `complete` or `complete-with-findings` according to the grade status of the kata. When a kata in the working tree where the review ran changes during the review, its grade also becomes out of date, so the verdict becomes `grade-stale` and that reason remains. When only the kata in the integration destination changed in an isolated run, the grade in the task worktree is still current, so 2 applies.

When 2 applies, the runner does not record completion. It rewrites the verdict of the result to `changed-during-review` and makes the task blocked. The changed documents, where they changed, and the next operation remain in the block reason and in `block_reason` of the result. The exec branch still holds the content before the change, so you cannot continue with `exec resume`. Release the claim with `exec release`, and run the review from the start. When the review rewrote a subject in the task worktree, that change is not integrated, and it is saved before the next run.

### 3.4. Generating the review plan

The review plan is generated mechanically by `specdojo exec plan` or `specdojo exec run` (for tasks with `mode: review`). `exec refresh` updates execution states such as Ready, but does not generate a plan. `exec plan` does not execute grade, and presents the evaluation record at that point.

Main inputs

- `local_id`, `path`, `depends_on`, and `done_criteria` in the deliverable catalog
- The evaluation record sidecar of the evaluation target (grade result)
- `viewpoints` resolved from the common authoritative source and the differences in `pm-review-viewpoints.yaml` (used for judging which done criteria apply)
- The corresponding rulebook
- The `mode: review` phase declared in `sch-strategy-<track>.yaml`

The `Evaluation record` section of the review plan presents the following as established facts.

- The result of the grade execution by the runner (executed / omitted because the evaluation record is up to date / failed / not executed)
- Freshness (whether the `content_hash` of the evaluation target and the sources of the evaluation are the same as at the time of the evaluation). When the content differs, it states explicitly that the evaluation record presented is for the content before the change. When the sources differ, it shows the changed sources by their keys in `source_hashes` (such as `dependency:<local_id>` and `rulebook`)
- `verdict`, `score`, and `graded_at` of grade, and the number of findings
- The level and score of all viewpoints that grade judged. What is presented is not narrowed down by the classification of the viewpoint (`evaluation`)
- Findings (ID, severity, viewpoint, line, and content)

### 3.5. Location of the review plan

The review plan is generated in `<execution_path>/runs/schedule/<task-id>/<run-id>/plan.md` (`runs/register/<item ID>/<run ID>/plan.md` for post-review of register). `<execution_path>` refers to the execution directory of the project (e.g. `execution`).

Example

```text
execution/runs/schedule/T-LAUNCH-prj-overview-030/<run-id>/plan.md
```

### 3.6. Composition of the review plan

The review plan consists of the frontmatter and the sections of the body. `on_critical_path` is output as `true` only when the task is on the critical path, and the item is omitted otherwise.

```yaml
specdojo:
  id: <project-id>:xrp-<run-id>
  type: exec-plan
  rulebook: none
  task_id: <task-id>
  name: <phase name>
  mode: review
  status: ready
  project_id: <project_id>
  owner: <Role code>
  on_critical_path: true
  approach: <approach>
  targets:
    - <doc-id>
```

The value that `<run-id>` refers to differs depending on where it is used. “run ID” in the [[specdojo:plan-result-lifecycle-guide|plan/result Life Cycle Guide]] is the authoritative source for the rule.

- In document IDs (`xrp-<run-id>` / `xrr-<run-id>`), it is the run ID including the item ID, `<item ID>-<UTC>-<identifier>`, in lowercase. The id of the review result is also made from the same run ID as the review plan.
- In paths (`runs/schedule/<task-id>/<run-id>/`), it is `<UTC>-<identifier>`, which is the run ID without the item ID at the beginning.

| Section                     | Content                                                                                                                                          |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| What to do in this phase    | Description of the phase. What this task asked for                                                                                               |
| Target deliverable          | Target path, `depends_on`, rulebook, and path of the corresponding review result                                                                 |
| Evaluation record           | Evaluation target, `--target`, evaluation record sidecar, result of the grade execution by the runner, freshness, evaluated values, and findings |
| Done criteria               | A table for checking `done_criteria` as the done criteria                                                                                        |
| How to proceed              | The checks according to `approach`, and the range of documents that may be referred to                                                           |
| Completion steps            | Freshness check, choice of the verdict, and steps for filling in the review result                                                               |
| Conditions for abnormal end | Handling when the review itself cannot be completed                                                                                              |

`Decision procedure for review` in the common conventions injected into the plan is the authoritative source for the decision procedure and the definitions of the verdicts. When you do not have the plan at hand, you can read it in `docs/ja/specdojo/exec-templates/xrp-common-conventions-template.md` in the SpecDojo package.

### 3.7. Review execution

A person or agent reviews following the review plan. `<execution_path>/runs/schedule/<task-id>/<run-id>/result.md` (`runs/register/<item ID>/<run ID>/result.md` for post-review of register) is scaffolded at the time of `specdojo exec claim` (both for a manual claim and for a claim via `exec run`), so the agent or person fills in the result there.

When you have an agent review a task of the schedule, with `exec run --task <task-id>` the automatic grade of “grade before review” runs before the plan is generated. With `exec run --plan`, which passes an already generated review plan, no plan is generated, so the automatic grade does not run. When using `--plan`, execute the following in order to bring the evaluation record up to date first.

1. Evaluate the evaluation target with `grade run`. For a kata document, use `--target kata`.
2. With `exec plan`, generate a review plan that presents the latest evaluation record.
3. Specify the executor and reporter in `exec run --plan`, and execute the review in two stages.

```bash
# 1. Bring the evaluation record up to date
npx specdojo grade run --target deliverable --project <project-id> --path <target-document> --run-id <grade-run-id>

# 2. Generate the review plan
npx specdojo exec plan --project <project-id> --task <task-id>

# 3. Execute the review in two stages
npx specdojo exec run --project <project-id> --plan <execution_path>/runs/schedule/<task-id>/<run-id>/plan.md \
  --executor-by <executor-nickname> --reporter-by <reporter-nickname>
```

For what to check in the review according to `approach`, follow `How to proceed` in the plan and the [[specdojo:ryu-guide|Ryu Guide]]. Proceed with the decision in line with `Decision procedure for review` in the common conventions shown in `Composition of the review plan`. An agent does not bear final approval, the decision on whether to publish, or accountability.

### 3.8. Composition of the review result

The review result is generated and updated in `<execution_path>/runs/schedule/<task-id>/<run-id>/result.md` (`runs/register/<item ID>/<run ID>/result.md` for post-review of register).

```yaml
specdojo:
  id: <project-id>:xrr-<run-id>
  type: exec-result
  task_id: <task-id>
  mode: review
  status: in_progress | complete | blocked | superseded
  project_id: <project_id>
  plan_ref: runs/schedule/<task-id>/<run-id>/plan.md
  started_at: <ISO8601>
  completed_at: <ISO8601>
  agent: <member nickname>
  targets:
    - <doc-id>
```

| Section                                      | What to fill in                                                                                                                                                                                                                                  |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Check of the evaluation record               | The commands executed for the freshness check and their output, and `verdict` / `score` / number of findings of grade. When the evaluation record is not up to date or evaluation is not possible, that fact and the reason                      |
| Basis for the decision                       | The changes, plan, execution records, done criteria (`done_criteria`), and findings that were compared, and the reason for choosing the verdict. When it was judged complete although findings remain, the reason they do not prevent completion |
| Unmet items and instructions for improvement | What is lacking for the completion of this task, and what to do next. Also write the instructions for improvement when it was judged complete although findings remain. Do not copy the findings of grade                                        |
| Checks according to the approach             | What was checked according to `approach`                                                                                                                                                                                                         |
| decision                                     | `verdict` (6 values for whether the task can be completed. The list of values is as follows)                                                                                                                                                     |

`verdict` is one of `complete` / `complete-with-findings` / `incomplete` / `grade-stale` / `grade-unavailable` / `changed-during-review`. `verdict_definitions` in `pm-review-viewpoints.yaml` also defines the same 6 values. For the conditions for choosing each value, follow the table in the common conventions shown in `Composition of the review plan`. Even when the verdict is other than `complete`, end normally if the review result could be recorded. The runner proceeds to re-evaluation or replanning according to the verdict. For tasks of the schedule, a review of `grade-stale` / `grade-unavailable` / `changed-during-review` is made blocked, not done. A review whose result has no verdict line, or whose value is none of the 6 values, is also made blocked, and the reason for the block keeps the value that could not be read and the next operation.

How a review of `incomplete` is handled depends on whether a human finalize task follows it for the same deliverable. A human finalize task is a task that depends on the review directly or indirectly, with `execution: human` and an `approach` of `finalize` or `bootstrap-finalize`. A cancelled or completed one does not count.

| Human finalize task that follows | Handling of a review of `incomplete`                                                                                                                                                               |
| -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Exists                           | It is made done. A person decides how to handle the unmet items in the finalize task                                                                                                               |
| Does not exist                   | It is made blocked, not done. The reason for the block keeps the items to correct (the unmet items and improvement instructions of the review result) as `fix=`, and the next operation as `need=` |

For a review that stopped, correct the unmet items, release the claim, and run the review again. When the correction does not fit the task, register it with `specdojo register add`. The runner does not create register items automatically. The handling of `complete` and `complete-with-findings` does not change with whether a finalize task follows.

A review that is not in the schedule (such as a plan given to `exec run --plan`) can never be followed by a finalize task, so it is not made blocked even when it is `incomplete`. The person who ran the review reads the review result and decides how to handle the unmet items. The same applies when the verdict cannot be read. When the schedule cannot be read, the review is made blocked, because it cannot be confirmed that the review is not in the schedule.

### 3.9. Rules for using grade results as input to review

Divide the vocabulary of judgment by what is judged, and use a single vocabulary only for judging the same target.

| Vocabulary                                                                               | Assessment target                             | Values                                                   |
| ---------------------------------------------------------------------------------------- | --------------------------------------------- | -------------------------------------------------------- |
| Document `verdict` of grade                                                              | Quality of the deliverable                    | `pass` / `needs-work` / `fail`                           |
| Viewpoint level of grade                                                                 | Quality of the deliverable for each viewpoint | 0-4                                                      |
| `verdict` of the review result, and `verdict_definitions` of `pm-review-viewpoints.yaml` | Whether the task can be completed             | The 6 values shown in `Composition of the review result` |

Do not unify the vocabulary of grade into the vocabulary of review. The results of grade become input to review by the following rules.

- `review_verdict` of `grade_rubric` is the starting point that the level of a viewpoint gives to the decision of review. Level 4 has `complete` as its starting point, level 3 has `complete-with-findings`, and levels 0-2 have `incomplete`.
- Review chooses the most restrictive starting point from the levels of the viewpoints related to the scope and done criteria of this task, and determines the verdict by comparing it with the changes, plan, execution records, and done criteria.
- When you choose a verdict different from the starting point, record the reason in the basis for the decision. For example, when a level 2 finding is outside the scope of this task and does not prevent completion, choose `complete-with-findings` and record the reason. Even when the starting point is `complete`, use `incomplete` if there are unmet items in the plan or the done criteria.
- `grade-stale` / `grade-unavailable` / `changed-during-review` are not determined from the level of grade, so they are not included in the mapping. Determine them by the freshness check and the judgment that evaluation is not possible.

Loading the old vocabulary fails with an error that shows the value to migrate to. The old values of `verdict_definitions` and `review_verdict` move as follows: `pass` → `complete`, `conditional_pass` → `complete-with-findings`, `changes_requested` → `incomplete`, and `blocked` → one of `grade-stale` / `grade-unavailable` / `changed-during-review`. The old `decision.recommendation` of the review result is replaced by `verdict`: `approve` moves to `complete` or `complete-with-findings`, and `revise` and `reject` move to `incomplete`.

## 4. Recording review results

This section covers what to leave in the review result and how, how to classify unmet items, and where to hand them off.

### 4.1. How to leave review results

Record the review result per task. Always make a review result correspond to a review plan, and refer to the plan with `plan_ref` in the frontmatter.

For what to write in each section, follow the table in `Composition of the review result`. State matters that need a PO decision in the basis for the decision, and connect them to a PJR.

### 4.2. Classifying unmet items

When writing unmet items and instructions for improvement, show their nature with the following types.

| Type             | Content                                                                                          |
| ---------------- | ------------------------------------------------------------------------------------------------ |
| missing          | A necessary need, requirement, specification, section, key, or reference is absent               |
| inconsistency    | There is a contradiction between deliverables                                                    |
| unsupported      | There is a description without a higher-level basis                                              |
| ambiguous        | The concreteness needed for decision, implementation, or verification is insufficient            |
| unverifiable     | Completion cannot be judged                                                                      |
| risk             | It may become a problem in follow-up work, publication, or operations                            |
| policy_violation | It violates prohibited content, approval responsibility, or the boundary of delegation to agents |

### 4.3. Copying to PJR

Do not copy all unmet items to PJR. Leave the details in the review result, and copy only what is subject to project management to PJR.

Conditions for copying to PJR

- A PO decision is needed.
- It affects subsequent deliverables, the Schedule, or the decision on publication.
- It affects the scope, the division of responsibilities, or the addition of deliverables.
- The review cannot be continued because of a serious contradiction.
- It needs to be monitored as a future risk.

## 5. Templates of instructions to agents

### 5.1. Single review

```text
Following the review plan, decide whether this task may be completed.
Do not re-evaluate the deliverable; receive the grade results shown in “Evaluation record” of the plan as facts.
First check the freshness of the evaluation record, compare the changes, plan, execution records, and done criteria, and record the verdict (complete / complete-with-findings / incomplete / grade-stale / grade-unavailable / changed-during-review) in the review result.
```

### 5.2. Re-review after replanning

Pass the following after the wording of `Single review`.

```text
Check whether the unmet items and instructions for improvement in the previous review result have been resolved by the current changes and the latest evaluation record.
Record, with the basis, the matters that were resolved, the matters that are unresolved, and the unmet items that newly arose.
```

### 5.3. When there are doubts about the evaluation record

Pass the following after the wording of `Single review`.

```text
If you have doubts about the content of the evaluation record, record what the doubts are, the finding or viewpoint concerned, and why re-evaluation is necessary in the unmet items and instructions for improvement.
```

## 6. Completion and finalization

This section covers the conditions for regarding a review as completed, and the conditions for promoting a deliverable to `ready`.

### 6.1. Done criteria

To complete a review, the following must be met.

- All sections shown in the table in `Composition of the review result` are filled in with the content shown there.
- The verdict is recorded as one of the 6 values.
- Matters that need a PO decision are connected to a PJR or decision.
- No agent is the final approver.

### 6.2. Conditions for making a deliverable ready

To make a deliverable the completed version or a candidate for `ready`, all of the following must be met.

- The review task of the target deliverable is completed with `complete` or `complete-with-findings`.
- There are 0 unresolved findings of `blocker` and `major`.
- The findings that remain in a review completed with `complete-with-findings` have been judged by the PO to be acceptable or already handled.
- When there is a related PJR, the response, the Role code of the owner, and the due date are recorded.
- The machine validation necessary for the target deliverable, such as the Markdown check (`npx specdojo-docs-lint markdownlint "docs/**/*.md"`), the necessary YAML schema validation, and the regeneration of generated files, is completed.
- A human `PO` bears final approval, the decision on whether to publish, and accountability.
