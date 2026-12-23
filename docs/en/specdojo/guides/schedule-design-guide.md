---
specdojo:
  id: specdojo:schedule-design-guide
  type: guide
  status: draft
  supersedes:
    - specdojo-deliverables-to-schedule-guide
  translated_from:
    locale: ja
    source_hash: 612bbd07ae831064627f347ab5c10822ae8f22a1ea86d7f6fdd9066361ace643
    date: "2026-12-24"
---

# Schedule Design Guide

This guide explains the role of the Schedule, the expansion from `sch-strategy` to `sch-track`, the level of detail of tasks, dependencies, and the idea of CPM. See the [[specdojo:command-reference|CLI Command Reference]] for brief usage of the commands.

**Audience**

- Project planners and Schedule authors who expand deliverables into execution tasks and design their order, repetition, and dependencies

**What you will learn from this document**

- The responsibilities of the Schedule files, the generation flow, task IDs and level of detail, execution requirements, dependencies, and CPM

**What to read next**

- See the [[specdojo:schedule-operation-guide|Schedule Execution Operation Guide]] for the execution steps, the [[specdojo:exec-config-guide|exec Configuration Guide]] for the exec settings, the [[specdojo:ryu-guide|Ryu Guide]] for how to choose an `approach`, and the [[specdojo:approach-reference|approach Reference]] for the kata reference policy of each value.

## 1. Basics of the Schedule

This section shows the responsibilities that the Schedule handles and the roles of the files divided by responsibility.

### 1.1. Role of the Schedule

The Schedule is the layer that defines “when, in what order, and by whom work is executed”. The deliverable catalog holds the paths and done criteria of deliverables, and the Schedule refers to deliverable IDs and expands them into execution tasks.

| What is defined           | File responsible                   |
| ------------------------- | ---------------------------------- |
| WHAT / DONE               | Deliverable catalog (`dct-*.yaml`) |
| WHEN / ORDER              | Schedule (`sch-*.yaml`)            |
| Agent definitions         | `.specdojo/agent-members.yaml`     |
| Common execution settings | `.specdojo/exec-defaults.yaml`     |

#### 1.1.1. Division of responsibilities with the deliverable catalog

The deliverable catalog handles “what is managed, where it is created, and what must be met for it to be done”, and the Schedule handles “when, by whom, and in what order the work is done”. The responsibilities of the two are divided as follows.

| Viewpoint                     | Deliverable catalog                                             | Schedule                                                                                |
| ----------------------------- | --------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| Main purpose                  | Logical definition of deliverables and definition of done units | Execution plan                                                                          |
| Question                      | What must be completed, and where                               | Who does what, and when                                                                 |
| Unit                          | Deliverable                                                     | Execution task                                                                          |
| Deliverable ID                | Defines it                                                      | Refers to it                                                                            |
| Location and deliverable path | Held in `path` of `kind: work`                                  | Not held in principle                                                                   |
| Done criteria                 | Held in `done_criteria` of `kind: work`                         | Not held in principle                                                                   |
| action                        | Not held                                                        | Held                                                                                    |
| Date                          | Not held                                                        | Held                                                                                    |
| Person in charge              | Not held in principle                                           | Held                                                                                    |
| Dependencies                  | Only to the extent of the basis between deliverables            | Dependencies of the execution order                                                     |
| status                        | Held as the state of the catalog definition document            | Not held (the execution records are authoritative for the execution state of the tasks) |

The flow of definitions from the deliverable catalog to the Schedule is as follows.

```mermaid
flowchart LR
    START(( )) -->|Define managed deliverables, path,<br/>and done_criteria| A["Deliverable catalog"]
    A -->|Refer to deliverable IDs and<br/>add action, dates, and owners| C["Schedule"]
    C --> END(( ))
```

The rulebook of each layer is the authoritative source for its detailed rules.

- Deliverable catalog: [[specdojo:dct-rulebook|Deliverable Catalog (by Domain) Rulebook]]
- Schedule: [[specdojo:sch-rulebook|Schedule Rulebook]]

### 1.2. Content classification axis and execution management axis

Deliverables and the management of their execution can be organized along the following two axes.

```text
[Content classification axis] (does not include time; static)
  Domain (a grouping of deliverables by area)
    └─ Deliverable ── (conceptual system: needs/requirements/specifications/design/implementation)

[Execution management axis] (includes time and order; dynamic)
  Schedule
    └─ Track (determines the scope of target deliverables)
        └─ Execution phase / pass (a template of a work stage, or cross-cutting processing)
            └─ Task (the execution atom of deliverable × phase)
```

The content classification axis is the static classification of the nature of deliverables held by the deliverable catalog, and does not fix the execution order. The execution management axis is the dynamic management structure held by the Schedule, which determines when, and grouped in what units, deliverables are worked on. See the [[specdojo:needs-to-implementation-philosophy|Needs to Implementation Philosophy]] for the differences between needs, requirements, specifications, design, and implementation.

### 1.3. Schedule files

The Schedule is managed in four kinds of files by use.

| File                        | Role                                                                  |
| --------------------------- | --------------------------------------------------------------------- |
| `sch-milestones.yaml`       | Milestone plan of the whole project                                   |
| `sch-defaults.yaml`         | Defaults common to all Schedules, such as the calendar and start date |
| `sch-strategy-<track>.yaml` | Automatic generation rules of the track schedule                      |
| `sch-track-<track>.yaml`    | Expanded Task / Milestone definitions                                 |

`sch-strategy-<track>.yaml` is the generation input of `schedule build`, and can be updated with `schedule strategy generate` from the DCT, epic (formerly Timeline), `approach_rules`, Kata grade, and standard profiles. After `schedule build`, `sch-track-<track>.yaml` is what is executed.

Specify the scope of a strategy at two levels: catalog and deliverable. When `scope.catalogs[].local_ids` is omitted, all deliverables that match `include_kinds` in that catalog are targets, as before. When it is specified, only the intersection with the matching deliverables is the target, and `approach_rules` and `owner_rules` must cover that subset completely without duplicates. A `local_id` that does not exist in the catalog, a rule for something outside the selection, and a missing or duplicate rule are errors.

```yaml
scope:
  catalogs:
    - id: prj-0001:dct-data-flow
      path: /docs/ja/projects/prj-0001/010-deliverables-catalog/dct-data-flow.yaml
      local_ids: [cdfd-project-config, cdfd-register]
  include_kinds: [work]
```

Multiple strategies may select the same deliverable. The generated task IDs are separate for each track (see “Task ID” for the shortening rules), so `exec refresh` and the dashboard handle the creation, review, and completion states of each track separately. The track that defines the deliverable catalog is the track with `catalog_status: primary`. `catalog_status` is derived from the register: it becomes `primary` when all of the catalog plans for each domain of the track (todos with `approach: catalog-planning`) are `done`. When it disagrees with the value in the old `tml-index.yaml`, the value derived from the register is used and a warning is output. Rework in another track does not change that definition responsibility or the domain to which the deliverable belongs. `schedule strategy generate` keeps the `local_ids` of each catalog in the existing strategy, and generates neither rules nor tasks for deliverables outside the selection.

In a project that puts planning deliverables on the Schedule, use a dedicated `planning` domain and `planning` track. Register in the catalog the planning inputs that people or agents update as `kind: work`, and the tracks and milestones as `kind: generated`. However, make `sch-strategy-planning` itself `kind: control`, or place it outside the planning scope, to avoid a cycle in which a strategy generates the task that creates itself. Do not make `dct-<domain>.yaml` itself or the generated files for display under `generated/` targets of the Schedule.

## 2. Generating sch-track

This section shows the generation flow from strategy to track, the information that is expanded, repetition, and how task IDs are derived.

### 2.1. Generation flow

As a rule, do not write `sch-track-<track>.yaml` by hand; generate it with the following flow.

```text
Deliverable catalog (dct-*.yaml) + epic (formerly Timeline) + approach_rules of the strategy + Kata grade
  -> specdojo schedule strategy generate --track <track>
  -> sch-strategy-<track>.yaml
  -> specdojo schedule build --track <track> --force
  -> sch-track-<track>.yaml
  -> specdojo exec refresh
  -> generated/ready.json, cpm.md, gantt-chart.svg, and so on
```

The commands to run are as follows.

```bash
specdojo schedule build --project <project-id> --track <track> --force
specdojo exec refresh --project <project-id>
```

For a track that is new or has been reassessed, run the following first.

```bash
specdojo schedule strategy generate --project <project-id> --track <track> \
  --default-owner <role> --gate-owner <role> --milestone-owner <role> --dry-run
specdojo schedule strategy generate --project <project-id> --track <track> \
  --default-owner <role> --gate-owner <role> --milestone-owner <role>
```

When you change `phase_sets`, `cycles`, `iterations`, the addition or deletion of phases, `phase_suffix`, dependencies, or gates, run `schedule build` first and then `exec refresh`.

`--track` specifies the `sch-track-<track>.yaml` to generate or overwrite. In contrast, `sch-milestones.yaml` is the authoritative source for the whole project, so it is rebuilt every time from all `sch-strategy-*.yaml` files in the same `schedule_path`. The milestones of other tracks are kept, and only the milestones of deleted strategies, or those no longer generated from the definitions, are removed.

When it is rebuilt, the order of the milestone IDs remaining in the existing file is maintained, and newly generated IDs are added at the end. The content of existing items is replaced entirely from the latest strategies, so definition changes are reflected while the display order stays stable. At the first generation, when there is no existing file, the order follows the strategy file names.

`status` of `sch-milestones.yaml` is not changed when an existing file is rebuilt. Regardless of the `status` of the target track or other strategies, the state that a human promoted or demoted is kept. Only at the first generation is it set to `draft`, and it is not promoted automatically because a build succeeded.

When any of the strategies has a validation error, a project ID mismatch, or a duplicate milestone ID, `schedule build` stops without writing an incomplete `sch-track-<track>.yaml` or `sch-milestones.yaml`. `--dry-run` also evaluates all strategies and displays the result of generating the milestones of the whole project.

### 2.2. Information expanded into the track

In the expansion from `sch-strategy-<track>.yaml` (generation input) to `sch-track-<track>.yaml` (generated file), only the execution information determined per task is expanded.

| Expanded information | Reason                                                                                                                                                 |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `name`               | Needed for the executing party to identify the work                                                                                                    |
| `description`        | Phase instructions that agents and humans refer to at execution                                                                                        |
| `target_local_ids`   | Passes the group of deliverables targeted by a cross-deliverable task to the plan / commit scope                                                       |
| `owner`              | Needed to decide who executes the task                                                                                                                 |
| `duration_days`      | Needed for the CPM calculation                                                                                                                         |
| `depends_on`         | Needed to decide the execution order. Expanded in a form already resolved to task IDs                                                                  |
| `agent`              | Designation resolved from `agent` of the phase and `owner_rules[].phase_overrides[].agent`. Lets you confirm who executes the task from the plan alone |

Generation rules and design intent common to the whole track stay in the strategy.

| Information kept in the strategy   | Reason                                                                                                                                                                                                                                                                                |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Definition of `phase_sets`         | The strategy is the SSOT for the phase structure. The whole definition is not duplicated in the track                                                                                                                                                                                 |
| `owner_rules`                      | Rules for who is in charge of which `local_id`. Not expanded into the track                                                                                                                                                                                                           |
| `cross_domain_dependencies`        | Design intent of the dependencies. Reflected in the track as resolved `depends_on`. A `local_id` that is neither in any catalog nor among the completed deliverables is an error of `schedule build`, and a deliverable outside the scope is a warning (it does not affect the order) |
| `phase_gates` / `group_milestones` | Generation logic. Already expanded into the track as milestones                                                                                                                                                                                                                       |

`agent` is also expanded into the track, but the strategy is authoritative for the resolution at execution, and the value in the track does not override it. To change a designation, correct the strategy and rebuild with `schedule build --track <track> --force`. If you edit the track directly, `exec validate` and `exec run --auto` warn about the difference from the result rebuilt from the strategy.

`description` is expanded into the track so that agents and humans can execute the task by reading only the plan file. A method that makes them refer to the strategy would require two files at plan generation and impair self-containment.

For repeated tasks, `phase_set`, `phase_id`, and `phase_suffix`, which represent the generation source, and the applicable `cycle` and `iteration` are expanded, so that execution does not depend on parsing the task ID string.

A cross-deliverable task generated from `cross_deliverable_passes` does not have a `local_id` per deliverable, but has multiple explicitly stated `target_local_ids`. This lets the targets of one cross-deliverable task be expanded in the same order into `targets` of the plan frontmatter and into the commit scope.

### 2.3. Repetition of phase_sets

The repetition of an individual `phase_set` and the repetition of the whole `phase_sets` sequence are handled as separate levels.

| Field        | Meaning                                                                    | When omitted |
| ------------ | -------------------------------------------------------------------------- | ------------ |
| `iterations` | Total number of executions of an individual `phase_set`                    | `1`          |
| `cycles`     | Total number of executions of all the `phase_sets` specified in `sequence` | `1`          |

```yaml
default_phase_sets:
  cycles: 2
  sequence:
    - phase_set: first-pass
      iterations: 2
    - phase_set: finalize-pass
```

This example is expanded in the following order.

```text
cycle 1: first-pass #1 -> first-pass #2 -> finalize-pass
cycle 2: first-pass #1 -> first-pass #2 -> finalize-pass
```

When there is no repetition, the array form can also be used as before.

```yaml
default_phase_sets: [first-pass, finalize-pass]
```

`cycles` and `iterations` are the total number of executions, not the number of additional ones.

### 2.4. Task ID

A task ID is based on `T-<TRACK>-<local_id>-<phase_suffix>`, with `-C<cycle>` and `-I<iteration>` added at the end only for repetition. For a new normal task whose basic form is 28 characters or less, omit `id:` and let it be derived automatically.

A newly generated task that exceeds 28 characters is shortened to `T-<TRACK>-<4-character random string>` (e.g. `T-KATA-WAVE-6-PROJECT-8CX4`), and `id:` is written explicitly in the YAML. The random string uses the same character set as the item IDs of the register (`0123456789ABCDEFGHJKMNPQRSTVWXYZ`), and is drawn again if it collides with an existing or retired ID in the track. If the track name is so long (more than 21 characters) that the ID does not fit in 28 characters even when shortened, change it to a shorter name before adding new combinations. `task_suffix` is maintained as metadata of the phase.

Even with `schedule build --force`, the saved ID is carried over if the deliverable and phase (`local_id`, `phase_suffix`, `phase_set`, `phase_id`, `cycle`, and `iteration`) are the same. When an existing task has no `id:`, the ID derived by the conventional rules is carried over and written explicitly in the regenerated YAML. A cross-deliverable pass is identified by `phase_id`. Deleted IDs are left in `retired_task_ids` of the track and are not reused. Do not delete this history by hand. When IDs are duplicated in a track, `schedule build` and `exec validate` give an error. The lists of `exec status`, ready, and CPM show the deliverable and phase next to the ID.

Long old IDs and old hash IDs are also maintained at regeneration, preserving their correspondence with old events, execution records, and states. Shortening is applied only to newly added combinations. See the [[specdojo:plan-result-lifecycle-guide|plan/result Life Cycle Guide]] for the guideline on the path length of records and the exclusion of past records.

```text
# Basic form (shortened when it exceeds 28 characters)
# No repetition
T-LAUNCH-prj-overview-010

# Only the whole phase_sets repeated
T-LAUNCH-prj-overview-010-C01

# Only an individual phase_set repeated
T-LAUNCH-prj-overview-010-I01

# Both repeated
T-LAUNCH-prj-overview-010-C01-I01

# Cross-deliverable task
T-LAUNCH-project-definition-dedup-060
```

`C` is added only when `cycles` is `2` or more, and `I` only when `iterations` is `2` or more. When both are used, the order is `C`, `I`.

A cross-deliverable task is `T-<TRACK>-<cross_deliverable_pass.id>-<task_suffix>`. It does not use the `local_id` of a deliverable as a representative value, so refer to `target_local_ids` instead of guessing the target group from the task ID.

#### 2.4.1. Serial pass across a group of deliverables

To edit an explicitly stated group of deliverables together just once, without duplicating the phases per deliverable, use `cross_deliverable_passes`.

```yaml
cross_deliverable_passes:
  - id: project-definition-dedup
    name: Choosing authoritative sources and removing duplication in the project definition
    task_suffix: "060"
    duration_days: 0.5
    owner: ARC
    after_gate: G-LAUNCH-bootstrap-pass
    before_phase_set: refine-pass
    execution: agent
    mode: edit
    approach: cross-deliverable-dedup
    proficiency: expert
    scope:
      catalogs:
        - prj-0001:dct-project-definition
```

Each entry is expanded into one task, regardless of the number of deliverables in the scope. That task depends on `after_gate`, and the first task of `before_phase_set` in the scope depends on the cross-deliverable task. This prevents duplicate generation of the cross-deliverable work while keeping the order completion gate → cross-deliverable task → phases per deliverable.

State the scope explicitly as the union of `catalogs`, `groups`, and `local_ids`. It must resolve to at least two deliverables. Deliverables already registered in `initial_state` as having all phases completed are included in the target group and the plan targets, but subsequent phases are not blocked for them.

Write the phase that reads a set of deliverables through before the grading and checks for inconsistencies between the documents in the same `cross_deliverable_passes`. Its `approach` is `cross-deliverable-check`. If you place it after the completion gate of the polishing and before `condense-pass`, the documents can be condensed and graded after the inconsistencies are corrected.

```yaml
cross_deliverable_passes:
  - id: accounting-cross-check
    name: Cross-checking the accounting document set
    task_suffix: "075"
    duration_days: 0.5
    owner: ARC
    after_gate: G-LAUNCH-refine-pass
    before_phase_set: condense-pass
    execution: agent
    mode: edit
    approach: cross-deliverable-check
    proficiency: expert
    scope:
      catalogs:
        - prj-0001:dct-project-definition
```

`cross-deliverable-dedup` is the phase that chooses the authoritative source among duplicate descriptions and replaces the other with a reference, and `cross-deliverable-check` is the phase that finds inconsistent facts, conditions, and terms and aligns them with the correct side. Their purposes differ, so when both are needed, divide them into 2 entries. In a strategy that does not use `condense-pass`, specify the phase set of the grading (review) in `before_phase_set`.

`schedule strategy generate` does not add the cross-check phase automatically. This is because a person decides which documents to regard as one set. A cross-check entry written in the strategy remains even when the strategy is regenerated. For a set of documents that is not on the schedule, you can write `approach: cross-deliverable-check` and two or more `targets` in a todo in the register and run it. For the phases before and after the cross-check, and the phase to go back to after corrections, see the [[specdojo:document-set-guide|Document Set Guide]].

## 3. Execution requirements and phase resolution

This section shows how to define the execution requirements of each phase and how they are resolved at `exec refresh`.

### 3.1. Phases and execution requirements

You can define the execution type and work requirements for each phase of `sch-strategy-<track>.yaml`.

```yaml
phase_sets:
  first-pass:
    - id: enrich
      name: Investigate and enrich
      execution: agent
      task_suffix: "020"
      mode: edit
      capabilities: [web_search]
      proficiency: expert
```

| Field          | Use                                                                                                                 |
| -------------- | ------------------------------------------------------------------------------------------------------------------- |
| `execution`    | `agent` or `human`. `agent` when omitted                                                                            |
| `mode`         | `edit` or `review`. `edit` when omitted                                                                             |
| `approach`     | Chooses the way of working in the plan template                                                                     |
| `capabilities` | Shows the tools and capabilities needed                                                                             |
| `proficiency`  | Shows the proficiency needed. `frontier` becomes a candidate for automatic selection only when explicitly requested |
| `agent`        | Designates the executor / reporter by nickname                                                                      |

See the [[specdojo:approach-reference|approach Reference]] for the meaning of each value of `approach` and the reference policy for rulebook / recipe / sample / template. See the [[specdojo:exec-config-guide|exec Configuration Guide]] for the details of agent selection.

### 3.2. executor / reporter pipeline

To split the conventional flow, in which one agent handles everything from editing the deliverable to filling in the result, define the optional `agent_pipeline` in a phase with `execution: agent`. A pipeline is fixed to the 2 stages executor and reporter; you cannot change this order or omit either of them.

```yaml
phase_sets:
  first-pass:
    - id: enrich
      name: Investigate and enrich
      execution: agent
      task_suffix: "020"
      mode: edit
      agent:
        executor: codex-expert-executor
        reporter: gemma-reporter
      agent_pipeline:
        stages:
          - stage_role: executor
            capabilities: [web_search]
            proficiency: expert
          - stage_role: reporter
            proficiency: normal
```

| stage      | Order | Responsibility                                | Selection requirements                      |
| ---------- | ----- | --------------------------------------------- | ------------------------------------------- |
| `executor` | 1     | Edits and validates the deliverable           | `capabilities` / `proficiency` of the stage |
| `reporter` | 2     | Creates a structured result from the evidence | `capabilities` / `proficiency` of the stage |

- `agent_pipeline` is an optional setting per phase. A phase that omits it runs with the conventional single-agent flow.
- A phase that specifies a pipeline is only for agent execution. It cannot be used together with `execution: human`.
- `mode` and `approach` apply to the whole phase; define the agent selection requirements of each stage with `capabilities` and `proficiency` in the stage.
- Normally, a member that matches `stage_role` and the execution requirements is selected automatically at execution. To plan the usage quota of providers per phase, specify nicknames in `.specdojo/agent-members.yaml` in `agent.executor` / `agent.reporter` of the phase.
- `agent` and `agent_pipeline` can be used together. They are resolved in the order `--executor-by` / `--reporter-by`, `owner_rules[].phase_overrides[].agent`, which overrides the designation per deliverable, `agent` of the phase, and automatic selection by `capabilities` / `proficiency` of the stage. The order is the same for rebuilding ready, displaying tasks, and execution, and in a track that has a strategy, the `agent` expanded into the track is not used (see “Information expanded into the track”).
- When an agent designated by name reaches a rate limit, it does not fall back to another agent automatically, and the task is put in a waiting state. The same agent is used at resumption, and only an urgent replacement is made with the stage override of the CLI.
- An item of the register (`exec run --register`) has no pipeline declaration per item, so the YAML definition of `agent_pipeline` is not used. Instead, specifying both `--executor-by <nickname>` and `--reporter-by <nickname>` executes it in the same two executor/reporter stages (including passing the evidence and rendering the result). See `exec run` in the [[specdojo:command-reference-exec|CLI Command Reference (exec)]] for details.

### 3.3. Phase order of `bootstrap` and `retrofit`

When the kata are not yet in place and deliverables are created or corrected from an existing implementation, do not mix `bootstrap` and `retrofit` in one phase. The following order is recommended.

1. `bootstrap`: Prepare the representative deliverable and the rulebook / recipe / sample / template as a set for the first time.
2. `retrofit` edit: Create or correct each deliverable from `evidence_refs` of the DCT.
3. `cross-deliverable-dedup`: Only when necessary, choose the authoritative sources and remove duplication between deliverables.
4. `fully-guided`: Polish the content in line with the prepared kata.
5. `cross-deliverable-check`: Only when necessary, read the set of deliverables through, and correct or leave the inconsistencies between the documents.
6. `condense`: Remove and record redundancy within one document while keeping the meaning and the information needed for decisions.
7. `retrofit` review: Assess where the completed version and the implementation evidence match, where they diverge, and what has not been checked.
8. `finalize` or `bootstrap-finalize`: A human finalizes the deliverable and the necessary kata.

For a deliverable that uses `retrofit`, declare `evidence_refs` in the DCT in advance. Implementation evidence references are inputs for investigation, not dependencies of the Schedule, so do not duplicate them in `depends_on` or `targets`.

### 3.4. Phase resolution at exec refresh

`exec refresh` takes the tasks of `sch-track-<track>.yaml` as input, resolves the phase information from the corresponding `sch-strategy-<track>.yaml`, and records it in `ready.json`. Plan files are not generated by `exec refresh`; `exec plan` or `exec run` generates them when needed.

```text
sch-track task
  local_id, phase_suffix, cycle, iteration
  -> resolve phase_set / phase of sch-strategy
  -> determine mode, approach, capabilities, and proficiency
  -> record in generated/ready.json
  -> exec plan / exec run generates the plan
```

When you changed only `mode`, `approach`, `execution`, `capabilities`, or `proficiency`, `exec refresh` can reflect the change. When the change alters the task structure, `schedule build --force` is required.

### 3.5. Declaring intent and deterministic derivation of approach

The `approach` written in a phase or owner rule is determined by the purpose of the task and by whether the kata are ready to use. `approach_rules` of the strategy is the authoritative source for the purpose, and the grade saved for the Kata is the authoritative source for their usability (the exception for bundled Kata is described below). The facts are collected and the approach is derived each time the strategy is generated.

| Stage                    | Authoritative source / responsible  | Output                                                                                     |
| ------------------------ | ----------------------------------- | ------------------------------------------------------------------------------------------ |
| Declaring the purpose    | `approach_rules` of the strategy    | 8 kinds of `intent` and the necessary target / scope                                       |
| Evaluating the quality   | `specdojo grade`                    | Saved `verdict` of the grade result sidecar                                                |
| Collecting the facts     | Code                                | Existence, declarations of need, broken references, and implementation evidence references |
| Applying the rules       | Code (`schedule strategy generate`) | approach of each deliverable                                                               |
| Generating the structure | Code (`schedule strategy generate`) | A strategy that has the scope, profile, owner, gates, dependencies, and milestones         |

- The 8 kinds of `TaskIntent` are `author-deliverable`, `draft-with-context`, `bootstrap-kata-set`, `reflect-implementation`, `deduplicate-across-deliverables`, `improve-kata`, `confirm-deliverable`, and `confirm-with-kata-set`. Even within the same track or owner rule, each deliverable can be assigned to a different rule.
- `author-deliverable` treats Kata whose grade is `pass` as usable, and derives `fully-guided` / `recipe-guided` / `freeform`. Bundled Kata resolved from the npm package (not ejected) are regarded as usable when there is neither a grade record of the project nor a grade in the frontmatter, and this is shown in a `WARN:` reason. Ejected Kata and Kata written by the project require a grade. Each of the other intents maps uniquely to the `bootstrap` / `retrofit` / cross-deliverable dedup / maintenance / finalize families by purpose.
- `bootstrap` requires `bootstrap_scope` (the kata judged necessary from the creation conditions and prepared as a set for the first time) and a statement of the reason. Kata that are `not-needed`, or kata that are all already usable, cannot be targets. `retrofit` requires at least 1 resolved `evidence_refs`.
- When an intent is missing or duplicated, a required grade or additional parameter is missing, or there is a broken reference, generation stops without using a provisional approach.
- The standard profiles map `bootstrap`, `retrofit`, `draft`, `fully-guided`, `recipe-guided`, `freeform`, the 4 kinds of maintenance, cross-deliverable dedup, and `finalize` / `bootstrap-finalize` to fixed phase IDs, suffixes, durations, execution, mode, and agent pipelines. No maintenance is generated for kata that are `not-needed`, and profiles that differ between deliverables are separated with `owner_rules[].phase_sets`.
- After the first preparation, `bootstrap-kata-set` goes through revisions in the order rulebook → recipe → sample → template, and then proceeds to polishing, removing redundancy, review against the implementation, and finalization. `kata_target: rulebook` of `improve-kata` also synchronizes the set of kata in the same order and then proceeds to review and finalization. When recipe / sample / template is specified directly, only that kata is revised. Phases that are `not-needed` at generation are omitted, and for a phase judged unnecessary before it is executed, nothing is changed and the reason is left in the result. The phases that prepare kata also include the Rulebook Authoring Standard, how thorough completed examples should be, and the policy of referring to the authoritative source for details.
- The owner is resolved in the order explicit option, existing strategy, and default owner. `done_criteria.roles` of the DCT is for review viewpoints, so it is not reused for the main owner.
- Before writing, the generator performs the equivalent of `schedule build --dry-run`. If there is a problem in the project IDs, references, schemas, or milestone IDs of any strategy, existing files are not overwritten.

See `schedule strategy (deterministic strategy generation)` in the [[specdojo:command-reference-deliverables|CLI Command Reference (Deliverables and Planning)]] for how to use the command, and the [[specdojo:approach-reference|approach Reference]] for how to proceed with each `approach`.

### 3.6. The `draft` profile that starts from human context

When a human wants to write the premises and the delegated scope of the investigation into the template and then leave the drafting to an agent, declare `intent: draft-with-context` for the target deliverable in the `strategy-planning` work. If the saved grades of the necessary Kata are all `pass`, the `draft` profile is generated. Kata that are `not-needed` are treated as unnecessary, and generation stops if a grade is unknown or kata are missing.

```yaml
approach_rules:
  - local_ids: [prj-overview]
    intent: draft-with-context
```

| Phase                                      | phase set       | suffix | execution | mode     | approach       |
| ------------------------------------------ | --------------- | ------ | --------- | -------- | -------------- |
| Creating the template and entering context | `context-pass`  | `010`  | `human`   | `edit`   | `draft`        |
| Drafting                                   | `guided-pass`   | `020`  | `agent`   | `edit`   | `draft`        |
| Polishing                                  | `refine-pass`   | `070`  | `agent`   | `edit`   | `fully-guided` |
| Removing redundancy                        | `condense-pass` | `080`  | `agent`   | `edit`   | `condense`     |
| Completed-version review                   | `review-pass`   | `090`  | `agent`   | `review` | `fully-guided` |
| Finalization                               | `finalize-pass` | `140`  | `human`   | `edit`   | `finalize`     |

Creating the template and entering the context are combined into one human phase. A human can check the template and enter the context on the spot, and hand it over to draft without adding a separate, empty waiting phase. Both the executor and reporter of `condense-pass` are `normal`. It is generated in every standard profile that includes `refine-pass`, as a phase after polishing and before review. Existing strategies are not updated automatically. Each phase depends on the phase immediately before it, and the agent does not start before the human completes. No agent pipeline is attached to a human phase.

1. Start with `specdojo exec claim --project <project-id> --task <context-task-id> --by <human>`. As with existing human tasks, no plan is generated, and the result created by the claim holds the work guidance and the entry fields.
2. Create the template of the target deliverable with `specdojo deliverable scaffold --project <project-id> --target <doc-id>`. An existing deliverable is not overwritten; do not specify `--force`.
3. In `_CONTEXT_:` of the target body, write the fixed premises, the constraints, and the scope of investigation and selection to delegate. Example: `_CONTEXT_: Keep the existing API, investigate candidate authentication methods, and propose one.` Follow “Context markers” in the [[specdojo:document-metadata-standard|Document Metadata Standard]] for the notation.
4. Leave the targets and what was entered in the result, and hand over to draft with `specdojo exec complete --project <project-id> --task <context-task-id> --by <human>`. draft reflects the instructions in the body, and leaves the original instructions and where they were reflected in the execution record. Then refine, condense, and review are performed, and finally a human claims / completes finalize to finalize the deliverable.

When there is no need to wait for the context to be entered, use the conventional `author-deliverable`. In the `fully-guided` profile, used when the necessary kata are available, `guided-pass`, which creates the draft, also has `approach: draft`. Even when there is no context or the deliverable has not been created, it uses the template as a skeleton and drafts only what the available evidence supports. It does not interpret the absence of context as delegation of investigation or selection, and defers decisions that have not been delegated. To update the phase definitions of an existing strategy, check the diff of `schedule strategy generate --force` and apply it; when the structure changes, run `schedule build --force`, and then run `exec refresh`.

## 4. Quality of task design

This section shows the level of detail of tasks, dependencies, CPM, and typical failure patterns.

### 4.1. Level of detail of tasks

Size each Task so that an AI Agent can complete it in one execution.

| Indicator               | Recommended    |
| ----------------------- | -------------- |
| `duration_days`         | `0.125` to `1` |
| Number of changed files | 1 to 5         |
| Responsibility          | 1              |

Split a Task that is too large, and merge Tasks that are too small to be completed independently.

`cross_deliverable_passes` is an exception that applies one responsibility for sorting out an open question to a group of deliverables, and gives priority to semantic cohesion over the number of changed files. Do not make the scope too wide; divide it into groups of deliverables among which authoritative sources can be chosen.

### 4.2. Dependencies

Keep dependencies to a minimum. The more dependencies there are, the fewer Ready tasks can be executed in parallel.

```text
Good example:
  migration -> repository -> api endpoint

Bad example:
  migration -> repository -> api -> test -> docs -> release
```

The guideline for the number of Ready tasks is 5 to 20 at the same time. If it stays below this, revise the dependencies.

### 4.3. CPM and the critical path

`specdojo exec refresh` calculates CPM (Critical Path Method) from the Schedule.

```text
generated/cpm.md
generated/critical-path.md
```

Tasks whose Slack is `0` are on the critical path. Their delay leads directly to a delay of the whole project, so give priority to making them Ready.

### 4.4. Anti-patterns

| Anti-pattern                                                                           | Problem                                                                                                                                                         |
| -------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Huge Task (1 day or more)                                                              | Hard to complete in one agent execution                                                                                                                         |
| Excessive dependency chain                                                             | Fewer Ready tasks, and less parallelism                                                                                                                         |
| Task with `duration_days: 0`                                                           | Use a Milestone for a zero duration                                                                                                                             |
| Omitting `depends_on`                                                                  | State `[]` explicitly even when there are no prerequisites                                                                                                      |
| Writing deliverable paths directly in the Schedule                                     | The deliverable catalog manages the paths                                                                                                                       |
| Writing agent definitions (such as the provider and startup command) in `sch-strategy` | The strategy holds only the work requirements and the designation by `agent` of the phase; agent definitions are consolidated in `.specdojo/agent-members.yaml` |
