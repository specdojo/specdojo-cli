---
specdojo:
  id: specdojo:track-design-guide
  type: guide
  status: draft
  translated_from:
    locale: ja
    source_hash: fb7ba1fdbe5213963aeeb7a09edc8e3913d574bbecd1d48c455007e144fb1b5c
    date: "2026-12-23"
---

# Track Design Guide

SpecDojo groups the creation and update of related deliverables, and the activities that produce them, into streams of work and manages them as tracks.

The following shows the standard track structure that SpecDojo assumes. Tracks are not phases; they can be executed in parallel with each other and repeatedly. The order in the table is an example that shows representative dependencies, and does not fix the actual execution order.

**Audience**

- Project owners and planners who design the streams of work of a project and plan the starting order, parallelism, and repetition of deliverables
- Deliverable authors who check which track their work belongs to and which deliverables it takes as input

**What you will learn from this document**

- The structure of the standard tracks that SpecDojo assumes, and the range that each track handles
- The correspondence between tracks and domains (`dct-<domain>.yaml`) and deliverable categories
- How to build the execution order according to the development approach, and the points to note when starting a subsequent track before its input sources

**What to read next**

- See the [[specdojo:deliverables-reference|Deliverables Reference]] for the purpose and recommended file name of each deliverable and navigation links to its writing rules.
- See `Managing the work of a track with an epic and child todos` in the [[specdojo:register-operation-guide|Register Operation Guide]] for the steps for filing an `epic` for each track and recording its scope, order, and period in the overall plan.
- See the [[specdojo:schedule-design-guide|Schedule Design Guide]] for how to expand tracks into execution tasks.

**What this document does not cover**

- The purpose, writing rules, and Frontmatter conventions of individual deliverables
- The classification of documents, the directory structure, and the rules for file names and IDs
- How to define the level of detail of tasks, owners, dates, and dependencies on the Schedule
- The distinction between needs, requirements, specifications, design, and implementation as content

## 1. Standard track structure

| id                  | Track                                   | Overview                                                                                               |
| ------------------- | --------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| launch              | Launch track                            | Defines the purpose, scope, premises, and team structure of the project                                |
| business-specs      | Business specifications category        | Defines the business specifications of the product. Divided into tracks by domain                      |
| current-state       | Current state track                     | Clarifies the current business operations, systems, and operations, and their issues and constraints   |
| external-interfaces | External interface specifications track | Defines the interface contracts with external systems                                                  |
| impact-analysis     | Impact analysis track                   | Clarifies the impact of introduction and changes on business operations, systems, and operations       |
| architecture        | Architecture track                      | Defines the structure of the whole product, the execution platform, and the technology selection       |
| system-design       | System design track                     | Designs the structure of the implementation, critical flows, and cross-cutting policies                |
| quality-specs       | Quality specifications category         | Defines quality criteria, acceptance criteria, and verification methods. Divided into tracks by domain |
| migration-planning  | Migration planning track                | Plans data migration, cutover, rehearsals, and the transfer to operations                              |
| operations-design   | Operations design track                 | Designs the policy, team structure, and procedures of ongoing operations                               |
| implementation      | Implementation track                    | Implements the business operations and systems based on the specifications and design                  |
| testing             | Testing track                           | Verifies conformance to the requirements, specifications, and design                                   |
| migration           | Migration track                         | Migrates to the production environment based on the migration plan                                     |
| operations          | Operations track                        | Operates the business and systems and improves them continuously                                       |

Product documents always represent “what is correct now”, so do not add `to-be` to standard track IDs. Only the state before the change is handled in `current-state`, as a project-specific baseline for comparison. Also, `specifications` is written as `specs` in paths and machine identifiers. Track IDs are embedded in the task IDs of the Schedule, so name them within 21 characters (see `Task ID` in the [[specdojo:schedule-design-guide|Schedule Design Guide]]).

`business-specs` and `quality-specs` handle many domains, and the creation workflow and the completion decision differ for each domain. Therefore, treat them as **categories** rather than single tracks, and manage their concrete instances on the schedule as **tracks by domain**.

### 1.1. Tracks by domain for business and quality specifications

Tracks and schedule strategies (`sch-strategy-<track>.yaml`) correspond one to one. Therefore, making tracks by domain lets you define the domain-specific phase structure, phase gates, and cross-deliverable work (`cross_deliverable_passes`) individually. Make the `track` id of each track by domain match the domain name if it is within 21 characters; if it exceeds that, give it a short id within 21 characters.

| Category         | ids of the tracks by domain                                                                         |
| ---------------- | --------------------------------------------------------------------------------------------------- |
| `business-specs` | `data-flow`, `data-model`, `business-model`, `user-interface-model`, `system-functions`, `glossary` |
| `quality-specs`  | `business-acceptance`, `non-functional`, `system-acceptance`, `test-specs`                          |

Not every domain in a category has to be a separate track. Domains that are small in scale and share a creation workflow may be combined into 1 track; see `How to divide domains` for the decision criteria for dividing them. In the tables below, `business-specs` and `quality-specs` are used as abbreviations for the categories (all the tracks by domain under them).

## 2. Relationship between tracks, domains, and deliverable categories

This section shows which domains' deliverable catalogs each track targets and which deliverable categories it handles. See the [[specdojo:deliverables-reference|Deliverables Reference]] for the purpose and recommended file name of individual deliverables and navigation links to their writing rules.

### 2.1. Three layers: tracks, domains, and deliverables

Tracks, domains, and deliverables each handle a different unit and have a different authoritative source.

| Layer       | Unit                                                             | Authoritative source                                                    |
| ----------- | ---------------------------------------------------------------- | ----------------------------------------------------------------------- |
| Track       | A stream of work that groups related deliverables and activities | This guide (standard structure) and `sch-strategy-<track>.yaml`         |
| Domain      | Unit of management of the deliverable catalog                    | `dct-<domain>.yaml`                                                     |
| Deliverable | Individual document or definition file                           | The rulebook of each type (see the Deliverables Reference for the list) |

The three layers are connected by the Schedule definitions. `sch-strategy-<track>.yaml` declares the track with `track`, and selects the target `dct-<domain>.yaml` and deliverables with `scope.catalogs` (and `local_ids` as needed). The deliverable catalog manages the definition and location of deliverables, and selection by the Schedule does not change the domain to which a deliverable belongs. See `Schedule files` and `Generation flow` in the [[specdojo:schedule-design-guide|Schedule Design Guide]] for how to specify them and the flow of generation.

### 2.2. Correspondence by track

The standard combinations of domains and deliverable categories that each track targets are as follows. The deliverable categories correspond to the section titles of the [[specdojo:deliverables-reference|Deliverables Reference]]. The domain names are examples; decide the actual division for each project.

| id                   | Examples of assumed domains                | Main deliverable categories handled                                                                                         | Involvement |
| -------------------- | ------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------- | ----------- |
| launch               | `project-definition`, `project-management` | Launch, project definition, and project management                                                                          | Defines     |
| data-flow            | `data-flow`                                | Business specifications (data flow)                                                                                         | Defines     |
| data-model           | `data-model`                               | Business specifications (data model)                                                                                        | Defines     |
| business-model       | `business-model`                           | Business specifications (business model)                                                                                    | Defines     |
| user-interface-model | `user-interface-model`                     | Business specifications (user interface model)                                                                              | Defines     |
| system-functions     | `system-functions`                         | Business specifications (system functions)                                                                                  | Defines     |
| glossary             | `glossary`                                 | Business specifications (glossary)                                                                                          | Defines     |
| current-state        | `current-state`                            | Current state (a snapshot of the necessary product deliverable categories)                                                  | Defines     |
| external-interfaces  | `external-interface-specs`                 | External interface specifications                                                                                           | Defines     |
| impact-analysis      | `impact-analysis`                          | Impact analysis                                                                                                             | Defines     |
| architecture         | `architecture`                             | Architecture                                                                                                                | Defines     |
| system-design        | `system-design`                            | System design                                                                                                               | Defines     |
| business-acceptance  | `business-acceptance-criteria`             | Business acceptance criteria                                                                                                | Defines     |
| non-functional       | `non-functional-requirements`              | Non-functional requirements                                                                                                 | Defines     |
| system-acceptance    | `system-acceptance-criteria`               | System acceptance criteria                                                                                                  | Defines     |
| test-specs           | `test-specs`                               | Testing                                                                                                                     | Defines     |
| migration-planning   | `migration-planning`                       | Migration plan                                                                                                              | Defines     |
| operations-design    | `operations`                               | Operations                                                                                                                  | Defines     |
| implementation       | `system-design`                            | Implementation (coding conventions) and system design (navigation links to the definition files and code that are the SSOT) | Carries out |
| testing              | `test-specs`                               | Testing                                                                                                                     | Carries out |
| migration            | `migration-planning`                       | Migration plan                                                                                                              | Carries out |
| operations           | `operations`                               | Operations                                                                                                                  | Carries out |

`Involvement` shows whether the track writes the deliverables or works following existing deliverables. For a `Defines` track, the deliverables themselves are the main product. A `Carries out` track takes as input the deliverables of the corresponding `Defines` track, executes the work, and leaves execution records and updated results (`implementation` also includes defining coding conventions before the implementation). They form pairs: for testing, the viewpoints and conditions are defined in `quality-specs` and carried out in `testing`; migration is planned in `migration-planning` and executed in `migration`.

Do not make traceability an independent track or an independent deliverable domain. The ID references held by each deliverable are the authoritative source, and tables that map needs to specifications and tests, and coverage, are generated as derived views as needed.

### 2.3. How to divide domains

The same deliverable category appears in multiple tracks, so domains and tracks do not correspond one to one. Use the following as a guideline for the division.

- One track may target multiple domains. Multiple deliverable catalogs may be specified in `scope.catalogs` of `sch-strategy-<track>.yaml`.
- When the creation workflow, phase gates, or completion decision differ for each domain, or when the scale is large, divide the category into multiple tracks by domain (see `Tracks by domain for business and quality specifications` for the reason).
- Multiple tracks may refer to one domain. For example, `implementation` and `testing` refer, as input, to the deliverables created in the tracks by domain of the business specifications.
- Multiple tracks may divide the work on, or rework, the deliverables of one domain. In that case too, decide on exactly one track that defines and manages the deliverable catalog, and use `scope.catalogs[].local_ids` for the selection by other tracks (see `Schedule files` in the [[specdojo:schedule-design-guide|Schedule Design Guide]] for the handling of state management and definition responsibility).
- When the same deliverable type is handled for both the current state and what is correct now for the product, distinguish them by the directories `current-state` and `product`, and do not mix them in the same catalog.
- A domain is the unit of management of the deliverable catalog, so dividing domains at a granularity where the owner and the completion decision stay together makes the expansion into the Schedule straightforward.

## 3. Standard execution order of tracks

Tracks are not phases, so the execution order changes with the development approach. For two representative approaches, this section shows standard examples of where to start, what to run in parallel, and where to place boundaries. The `epic` of the register is the authoritative source for the actual order and period between tracks, and `sch-track-<track>.yaml` for the order, dates, and owners per task.

Regardless of the approach, the following flow of information exists between tracks. This table shows which tracks' deliverables are used as input, and does not fix the starting order.

| Track                | Main input source tracks                                 | Information received                                                            |
| -------------------- | -------------------------------------------------------- | ------------------------------------------------------------------------------- |
| All                  | `launch`                                                 | Scope, team structure, and deliverable catalog                                  |
| `impact-analysis`    | `current-state`, `business-specs`, `external-interfaces` | The current situation, and the specifications after the introduction or change  |
| `architecture`       | `business-specs`, `external-interfaces`                  | Business specifications, and contracts with external parties                    |
| `system-design`      | `business-specs`, `external-interfaces`, `architecture`  | Business specifications, contracts with external parties, and overall structure |
| `quality-specs`      | `business-specs`, `external-interfaces`                  | Requirements and specifications                                                 |
| `migration-planning` | `impact-analysis`, `system-design`                       | Impact and response, and the design of the migration destination                |
| `operations-design`  | `system-design`                                          | Structure of the business operations and systems after they go live             |
| `implementation`     | `system-design`                                          | Design                                                                          |
| `testing`            | `quality-specs`, `implementation`                        | Viewpoints and conditions, and what is verified                                 |
| `migration`          | `migration-planning`, `testing`                          | Migration plan, and verification results                                        |
| `operations`         | `operations-design`, `migration`                         | Operations design, and migration results                                        |

No fixed flow of information is placed between `current-state` and the tracks of the product specifications. You can consider the product specifications first, to avoid specifications unduly influenced by the current situation, or investigate `current-state` first, to grasp the constraints of the current situation early.

### 3.1. For agile development

Divide the scope into small parts, and repeat `business-specs` through `testing` as 1 cycle. The tracks do not disappear; only the range handled changes in each cycle.

| Stage              | Tracks mainly active                                                      | Range handled                                                                                       |
| ------------------ | ------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| Launch             | `launch`                                                                  | The whole project. Revised as needed in later cycles                                                |
| Each cycle         | `current-state`, `business-specs`, `external-interfaces`, `quality-specs` | Investigation and definition limited to the range handled in that cycle                             |
| Each cycle         | `architecture`, `system-design`, `implementation`, `testing`              | Design, implementation, and verification of the same range                                          |
| Before the release | `impact-analysis`, `migration-planning`, `operations-design`              | Impact on what exists, migration method, and operation method for the range handled in that release |
| After the release  | `migration`, `operations`                                                 | Performing the migration, and ongoing operations. Runs in parallel with later cycles                |

The key points of this approach are as follows.

- Complete `launch` first with a minimum range, and start the cycles while leaving premises that are not decided as `_UNDECIDED_`.
- Proceed with `quality-specs` in the same cycle as the tracks of the product specifications, and define the acceptance criteria at the same time as the specifications. Doing it afterward leads to more rework.
- For `current-state`, target only the range handled in each cycle, and for `impact-analysis`, before the release, only the range changed in that release; do not finish investigating everything first.
- Express repetition on the Schedule side. See `Repetition of phase_sets` in the [[specdojo:schedule-design-guide|Schedule Design Guide]] for the meaning of `cycles` and `iterations` in `sch-strategy-<track>.yaml`.
- The cycles from the product specifications onward continue after the release, so `operations` keeps running in parallel with the other tracks.

### 3.2. For waterfall development

Arrange the tracks roughly in series, and place decision gates at the breaks. Tracks placed in the same stage can proceed in parallel.

| Stage                           | Tracks in parallel                                       | Information for the decision at the end of the stage                                  |
| ------------------------------- | -------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Launch                          | `launch`                                                 | Have the purpose, scope, and team structure been agreed on?                           |
| Requirements and specifications | `current-state`, `business-specs`, `external-interfaces` | Have the current state and the product specifications been settled?                   |
| Impact analysis                 | `impact-analysis`                                        | Have the impact and the response become clear?                                        |
| Design                          | `architecture`, `system-design`, `quality-specs`         | Have the realization method and the acceptance criteria been decided?                 |
| Migration and operations design | `migration-planning`, `operations-design`                | Have the cutover method and the operation method been decided?                        |
| Implementation                  | `implementation`                                         | Has it been built as designed?                                                        |
| Testing                         | `testing`                                                | Have the acceptance criteria been met?                                                |
| Migration                       | `migration`                                              | Has the production cutover been completed, and have the assessment criteria been met? |
| Operations                      | `operations`                                             | Have the completion conditions for stable operation been met?                         |

The key points of this approach are as follows.

- When you place a GO/NOT GO decision at stage boundaries, the representative candidates are the three points `Requirements and specifications` (when the intended state has been settled), `Impact analysis` (when the feasibility and the range of the response have become visible), and `Design` (when the workload and the duration can be estimated).
- Even when the stages are in series, running tracks that use the same input in parallel, such as `current-state` and the tracks of the product specifications, or `system-design` and `quality-specs`, reduces the waiting time.
- Decision gates are expanded as `phase_gates` and `group_milestones` on the Schedule side. The breaks between tracks and the gates do not need to correspond one to one.
- Later tracks depend more on the deliverables of earlier stages, so resolve the `_TODO_` and `_UNDECIDED_` left in an earlier stage by the end of that stage.

### 3.3. When starting a subsequent track before its input sources

The flow of information between tracks shown in `Standard execution order of tracks` is the direction of dependency, not the starting order. You can also choose to start from a subsequent track and, based on what is learned there, write the deliverables of the input source track afterward. This is more realistic when you handle an existing product or when the uncertainty of the realization method is large.

| Situation                                                                                   | Track to start first                                                       | Track to write afterward          |
| ------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- | --------------------------------- |
| The existing product has no documents                                                       | `operations`, `implementation` (checking what exists and its track record) | `current-state`                   |
| The uncertainty of the realization method is large                                          | `implementation` (prototype)                                               | `business-specs`, `system-design` |
| The expected behavior can be agreed on first                                                | `quality-specs` (acceptance criteria)                                      | `business-specs`                  |
| You want to settle the requirements of ongoing operations from the actual operation on site | `operations`                                                               | `operations-design`               |

The key points of this approach are as follows.

- Register the deliverables to be written afterward in `dct-<domain>.yaml` too, and give them done criteria. If you decide not to create one, leave that decision in a record.
- For a part that proceeded in reverse order, explicitly place at the end a task for making the input source and the subsequent track consistent. If you update both without deciding which is the authoritative source, discrepancies remain.
- Set `depends_on` of the Schedule according to the actual starting order. If you copy the input sources in the table of `Standard execution order of tracks` as they are, the resulting task order makes some tasks impossible to start.
- When a prototype or a check of what exists is performed first, its result is only an input. Except for `current-state`, which records the current situation, confirm that the deliverables written afterward do not copy the results of the check as they are but have been rewritten as the intended state.
