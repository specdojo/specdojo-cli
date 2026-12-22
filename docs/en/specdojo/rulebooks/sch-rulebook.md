---
specdojo:
  id: specdojo:sch-rulebook
  type: rulebook
  deliverable_type: project
  status: draft
  target_format: yaml
  recipe: not-needed
  sample: not-needed
  template: not-needed
  based_on:
    - specdojo:rulebook-authoring-standard
  translated_from:
    locale: ja
    source_hash: fdfd2716fe06fe5011139e307e1f895803e0dece227f5b9534d7c34f580432f5
    date: "2026-12-22"
---

# Schedule Rulebook

This document defines the rules for creating and updating schedules (`sch-*.yaml`) with a consistent level of detail and naming.
A schedule is the layer that defines “when, by whom, and in what order the work is done”; the scope and done criteria of the deliverables (WHAT / DONE) are managed in the deliverable catalog (`dct-<domain>.yaml`).
This document defines the naming and ID rules and the writing norms that a schema cannot express; the schema is the authoritative source for the structure and required keys, and the [[specdojo:schedule-design-guide]] is the authoritative source for the design approach and the generation mechanism.

## 1. General policy

- Manage schedules divided into four kinds: `sch-milestones.yaml` / `sch-defaults.yaml` / `sch-track-<track>.yaml` / `sch-strategy-<track>.yaml`.
- Expand the `kind: work` entries of the deliverable catalog into execution tasks, and give them durations, owners, and dependencies. The catalog manages deliverable paths and done criteria (see `Division of responsibilities with the deliverable catalog` in the [[specdojo:schedule-design-guide]]).
- In a track where `sch-strategy-<track>.yaml` exists, treat the strategy and the deliverable catalog as the SSOT, and treat `sch-track-<track>.yaml` as a generated file that `specdojo schedule build` can regenerate. Do not edit the generated track directly.
- To update the strategy, use `schedule strategy generate`.
- Write only Role codes in the `owner` of a schedule; manage the mapping to human actors in `pm-members.yaml` and the mapping to agents in `.specdojo/agent-members.yaml`.

## 2. Term definitions

| Term          | Meaning                                                                                                                  |
| ------------- | ------------------------------------------------------------------------------------------------------------------------ |
| task          | A task on the schedule, made by breaking an entry of the deliverable catalog down into units of execution                |
| milestone     | A gate, approval, or release point with zero duration                                                                    |
| track         | A management track of schedules. The first element of a Task / Milestone ID                                              |
| depends_on    | An array of the IDs of prerequisite tasks or milestones                                                                  |
| duration_days | The work duration in working days (decimals allowed, e.g. 0.5 days)                                                      |
| execution     | The execution type of a phase or task. `agent` (executed by an agent) or `human` (executed by a human)                   |
| phase         | A stage of the tasks that `sch-strategy-<track>.yaml` generates for each deliverable (such as draft / review / finalize) |

## 3. File naming and IDs

### 3.1. Schedule file names

- Name the milestone plan of the whole project `sch-milestones.yaml`.
- Name the default settings common to the project (such as the calendar and start date) `sch-defaults.yaml`.
- Name the schedule of each track `sch-track-<track>.yaml`, and the task generation strategy `sch-strategy-<track>.yaml`.
- Make `<track>` a stable identifier that represents the management track of the schedule, and make it correspond to `<TRACK>` in Task / Milestone IDs.
- Examples: `sch-milestones.yaml`, `sch-track-launch.yaml`, `sch-strategy-launch.yaml`

### 3.2. `id` of a Task

- Make the basic form `T-<TRACK>-<local_id>-<phase_suffix>`, and append `-C<cycle>` / `-I<iteration>` at the end only when repeating (in the order `C`, `I`; only when the number of repetitions is 2 or more, zero-padded to at least two digits starting from `01`).
- Only for cross-deliverable tasks of `cross_deliverable_passes`, use `T-<TRACK>-<pass_id>-<phase_suffix>`, and trace the target set of deliverables with `target_local_ids`.
- For a newly generated task whose basic form exceeds 28 characters, follow the shortening rules in the [[specdojo:schedule-design-guide|Schedule Design Guide]] and write the `id` explicitly in the YAML. For a short new normal task, omit the `id` and leave it to automatic derivation. For a cross-deliverable task, write the `id` explicitly regardless of its length.
- On regeneration, carry over existing IDs regardless of their length. For an existing task without an `id`, carry over the ID derived in the basic form and write it explicitly in the YAML.
- Example: `T-LAUNCH-prj-overview-010`; example with repetition: `T-LAUNCH-prj-overview-010-C01-I02`
- Pattern: `^[A-Za-z0-9][A-Za-z0-9_-]{1,127}$` (128 characters at most; a schema constraint)
- See `Task ID` and `Repetition of phase_sets` in the [[specdojo:schedule-design-guide]] for the derivation rules and the approach to repetition.

### 3.3. `id` of a Milestone

- Make the form `M-<TRACK>-<name>`, and use for `<name>` a slug that shows the target domain or gate.
  - Example: `M-LAUNCH-project-definition`
- Use the same form for milestones generated from `phase_gates` / `group_milestones` in `sch-strategy`.
- Refer to the project completion milestone with `settings.finish_milestone_id`.

## 4. Recommended frontmatter

Because these are standalone YAML files, place the metadata at the root without the `specdojo:` namespace. The [[specdojo:document-metadata-standard|Document Metadata Standard]] is the authoritative source for the meaning of the common fields (such as `id`, `type`, and `status`), and the schema of each file shown in the table of “Content requirements” is the authoritative source for the types and allowed values, and for which fields are required.

| Field        | Value                                       | Required                   | Description                                                              |
| ------------ | ------------------------------------------- | -------------------------- | ------------------------------------------------------------------------ |
| `type`       | `project`                                   | Yes                        | Document type                                                            |
| `rulebook`   | `specdojo:sch-rulebook`                     | Yes                        | Declares the ID of this rulebook in every one of the four kinds of files |
| `kind`       | kind in the table of “Content requirements” | Yes                        | Represents the kind of file                                              |
| `title`      | Document name                               | Yes                        | Becomes the heading of the generated display page                        |
| `version`    | Integer of 1 or more                        | Yes (except strategy)      | Version of the data. Do not place it in strategy                         |
| `project_id` | Project ID (e.g. `prj-0001`)                | Yes (milestones and track) | Target project. Do not place it in defaults or strategy                  |
| `track`      | Identifier of the management track          | Yes (track and strategy)   | Target management track. Do not place it in milestones or defaults       |

## 5. Content requirements

A schedule is a YAML deliverable without a Markdown section structure, and the following schemas are the authoritative sources for the root keys, required keys, and types. Do not duplicate the list of keys other than metadata in this document.

| File                        | kind         | schema                                                |
| --------------------------- | ------------ | ----------------------------------------------------- |
| `sch-milestones.yaml`       | `milestones` | `docs/specdojo/schemas/v1/sch-milestones.schema.yaml` |
| `sch-defaults.yaml`         | `defaults`   | `docs/specdojo/schemas/v1/sch-defaults.schema.yaml`   |
| `sch-track-<track>.yaml`    | `track`      | `docs/specdojo/schemas/v1/sch-track.schema.yaml`      |
| `sch-strategy-<track>.yaml` | `strategy`   | `docs/specdojo/schemas/v1/sch-strategy.schema.yaml`   |

- When making a schema change that breaks compatibility (such as adding a required key, changing a type, or tightening a constraint), raise the version and check the impact on all existing schedule files.

## 6. Writing guidance

This section defines only the writing norms that a schema cannot validate by machine. See the [[specdojo:schedule-design-guide]] for the design approach (phase design, repetition, level of detail of tasks, dependencies, and the information expanded into tracks).

### 6.1. Correspondence between the deliverable catalog and tasks

- Make one deliverable entry one task in principle. It may be split only when there is a reason in execution management, such as review, approval, or waiting for an external party.
- For cross-deliverable processing that would duplicate the same work if split into single deliverables, such as choosing the authoritative source among multiple deliverables, define one task per set of deliverables with `cross_deliverable_passes`.
- Make the task name (`name`) a verb phrase that contains the `local_id` of the deliverable, and keep it traceable to the catalog (e.g. “Review `prj-overview`”).
- Express actions such as `create` / `modify` / `review` / `approve` in the task name, and do not write them in the `done_criteria` of the deliverable catalog (the catalog covers WHAT / DONE, and the schedule covers HOW / WHEN).

### 6.2. depends_on and duration_days

- Write `depends_on: []` explicitly also for tasks and milestones without prerequisites.
- `depends_on` may refer not only to IDs in the same file but also to IDs in `sch-milestones.yaml` and other `sch-track-<track>.yaml` files. Tools validate the consistency (checking that IDs exist and detecting circular references).
- `duration_days` is in working days, may have decimals, and must not be zero (use a Milestone for a zero duration).
- Consolidate the calendar and start date in `sch-defaults.yaml`, and override only the differences with `calendar` in individual files.

### 6.3. execution and owner

- Make `execution` either `agent` (default) or `human`. Specify `human` explicitly for phases and tasks that cannot be left to an agent, such as final approval and the decision on whether to publish.
- Use only Role codes defined in `pm-roles.yaml` for `owner`.
- Make the `owner` of a task that creates or updates a deliverable the Role code that bears the main responsibility for the actual work on that deliverable. When there is a RACI, make it match `R`; do not substitute the approval responsibility `A` or the reviewer `C`.

### 6.4. Writing the strategy

- Write `scope.catalogs[].path` as an absolute path with the repository root as `/`, and exclude `kind: control` / `generated` with `include_kinds: [work]`. To target only part of a catalog, specify in `local_ids` of that catalog the IDs of deliverables that exist in it, without duplicates. When `local_ids` is omitted, all deliverables of the target kind are selected.
- In `approach_rules` and `owner_rules`, cover the `local_id` of every `kind: work` selected by scope without duplicates, and do not include a `local_id` that is not selected.
- Multiple tracks may select the same deliverable. Keep the task IDs and states of each track independent, and do not move the place of the deliverable in the catalog, or the definition responsibility held by the track with `catalog_status: primary`, because of rework in another track.
- In `cross_domain_dependencies`, add only the cross-domain dependencies that are not included in `depends_on` of the catalog, and do not write the same dependency in both places.
- Place `cross_deliverable_passes` between a completed `after_gate` and a subsequent `before_phase_set`, and state the scope explicitly with `catalogs` / `groups` / `local_ids`.
- Because the reviewer roles are obtained from the `done_criteria` of each deliverable, do not write them redundantly in the strategy.

### 6.5. Declaring intent and owner

See “Declaring intent and deterministic derivation of approach” in the [[specdojo:schedule-design-guide]] for the mechanism that generates the strategy from the declarations; this section defines only the rules that the author declares by.

- Declare the purpose of the approach in `approach_rules` as an intent for each deliverable. Do not save the facts and the derived approach in a separate deliverable.
- Choose the value of intent from the enum in the schema of strategy. For `improve-kata`, also declare `kata_target`; for `bootstrap-kata-set` and `confirm-with-kata-set`, also declare `bootstrap_scope`.
- When a human writes the context into the template before drafting, declare `draft-with-context`. See “The `draft` profile that starts from human context” in the [[specdojo:schedule-design-guide]] for the conditions for using it and the phase structure.
- Declare `deduplicate-across-deliverables` for two or more deliverables, and use it only when the same track contains a deliverable that has a phase for creation or preparation before polishing.
- When `bootstrap-kata-set` and other intents are mixed in the same track, the other deliverables in the same catalog are placed after the representative bootstrap deliverable. Only when this order is not needed, specify `--no-bootstrap-ordering` explicitly at generation.
- State the main owner explicitly with `owner_rules` or the owner option at generation. `done_criteria.roles` is a viewpoint for review; do not use it as the basis for the main owner.

## 7. Prohibited content

| Prohibited content                                                                                                                                                        | Reason                                                                      |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| Writing deliverable paths directly in a schedule                                                                                                                          | The deliverable catalog manages the paths                                   |
| Writing done criteria (`done_criteria`) in a schedule                                                                                                                     | Done criteria are written in the deliverable catalog                        |
| Directly editing `sch-track-<track>.yaml` generated by `schedule build`                                                                                                   | It is treated as a generated file that can be regenerated from the strategy |
| Creating a task with `duration_days: 0`                                                                                                                                   | A Milestone is used for a zero duration                                     |
| Omitting `depends_on` (write `[]` explicitly even without prerequisites)                                                                                                  | Having no prerequisites cannot be distinguished from a missing entry        |
| Writing the `calendar` / `settings` of `sch-defaults.yaml` redundantly in each schedule file                                                                              | The calendar and start date are consolidated in `sch-defaults.yaml`         |
| Writing a Role code that does not exist in `pm-roles.yaml` in `owner`                                                                                                     | The role in charge cannot be resolved                                       |
| Using a relative path in `scope.catalogs[].path` of `sch-strategy-<track>.yaml` (an absolute path is required)                                                            | The catalog is resolved from the repository root                            |
| Writing the reviewer roles in `done_criteria` of the catalog redundantly in `owner_rules` of `sch-strategy-<track>.yaml`                                                  | The reviewer roles are obtained from `done_criteria`                        |
| Generating the strategy by filling in a missing or duplicate intent, missing required parameters, broken references, or a missing necessary grade with provisional values | Tasks would be generated with an approach that has no basis                 |
| Duplicating the IDs, suffixes, or durations of the standard phases managed by the generator in each track                                                                 | The profile centrally manages values such as duration                       |
