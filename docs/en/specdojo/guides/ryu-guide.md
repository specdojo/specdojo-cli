---
specdojo:
  id: specdojo:ryu-guide
  type: guide
  status: draft
  translated_from:
    locale: ja
    source_hash: 36dd77c4f00274a65c0e69f502483b8326a13e747bcf45da82d1c096149889e8
    date: "2026-12-26"
---

# Ryu Guide

Ryu (approach) is the way of working chosen for each task, specified by the value of `approach`. Kata are the documents that support “how to make it”, and Waza (technique) is the mechanism that handles “how to run it”; Ryu expresses “how closely to follow the kata when using Waza”. When in doubt, first consider `draft` if you are about to draft a deliverable, or `fully-guided` if you are polishing an existing deliverable or draft. If the kata you would base the work on are not all available, choose again with the diagram in `Choosing an approach`.

**Audience**

- People and agents who create, update, or review deliverables

**What you will learn from this document**

- How to choose an `approach`, the idea of Shu-Ha-Ri (follow, break away, transcend), when to use `draft` and `fully-guided`, where to put context, the common principles for using references, how to proceed without a catalog, how to maintain kata, and how to apply approaches in review

**What to read next**

- See the [[specdojo:approach-reference|approach Reference]] for the reference policy and the corresponding template of each value of `approach`.
- See `The three concepts and their roles` in the [[specdojo:specdojo-philosophy|SpecDojo Philosophy]] for the definitions of the terms kata, Waza, and Ryu, and the [[specdojo:kata-guide|Kata Guide]] for when to use which kata and the conditions for creating and revising them.
- See the [[specdojo:schedule-design-guide|Schedule Design Guide]] for how to set `approach` on a task and execute it with a schedule.

## 1. When to use this guide and the Kata Guide

This guide covers choosing a Ryu, maintaining kata, and applying approaches in review. The following table shows which of the Kata Guide, the approach Reference, and this guide to consult.

| What you want to know                                                                                | See                                                                       |
| ---------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| When to use rulebook / recipe / sample / template, and the conditions for creating and revising kata | [[specdojo:kata-guide\|Kata Guide]]                                       |
| How to choose an `approach` according to the purpose of the task and the readiness of the kata       | `Choosing by the readiness of the kata (approach)` in this guide          |
| Name of the Ryu, reference policy, and corresponding template of each value of `approach`            | [[specdojo:approach-reference\|approach Reference]]                       |
| Common principles for using references that apply regardless of `approach`                           | `Common principles for using references` in this guide                    |
| How to maintain kata (`*-maintenance`)                                                               | `How to maintain kata` in this guide                                      |
| How far to check against kata in review                                                              | `Applying approaches in review` in this guide                             |
| How to line up phases across tasks when you create connected documents together                      | [[specdojo:document-set-guide\|Document Set Guide]]                       |
| How to review the kata themselves in an agent phase                                                  | `Reviewing kata with an agent` in the [[specdojo:kata-guide\|Kata Guide]] |

## 2. Choosing by the readiness of the kata (approach)

An `approach` is a profile chosen according to the purpose of the task and how ready the rulebook / recipe / sample / template of the target deliverable are. The following table shows what is responsible for each decision. The same thinking applies to manual work and to schedule execution.

| Decision                                                                                                                  | Authoritative source / responsible  | Basis / output                             |
| ------------------------------------------------------------------------------------------------------------------------- | ----------------------------------- | ------------------------------------------ |
| Purpose of the task                                                                                                       | `approach_rules` of the strategy    | `intent` of each deliverable               |
| Whether the content can be trusted as the basis for creation and update                                                   | `specdojo grade`                    | `verdict` of the grade result              |
| Whether kata exist and are declared as needed, broken references, implementation evidence, and derivation of the approach | Code (`schedule strategy generate`) | phase `approach` in the generated strategy |

At execution, follow the `approach` generated from the strategy. See `Declaring intent and deterministic derivation of approach` in the [[specdojo:schedule-design-guide|Schedule Design Guide]] for the derivation rules.

### 2.1. Choosing an approach

The approach depends first on the purpose of the task: choose `draft` to investigate and draft within the scope delegated in the context, and `fully-guided` to polish an existing deliverable. For other creation and update of deliverables, it also depends on the readiness of the kata. `fully-guided` / `recipe-guided` / `freeform` express how closely the kata are followed. `retrofit` is the approach for investigating the current behavior when the implementation came first, and `bootstrap` / `cross-deliverable-dedup` / `cross-deliverable-check`, each `*-authoring`, each `*-maintenance`, the `finalize` family, `catalog-planning`, and `strategy-planning` are approaches chosen for their respective purposes. You can look up the reference policy and the corresponding template of each value in the [[specdojo:approach-reference|approach Reference]].

```mermaid
flowchart TD
  P{"Purpose of the task"}
  P -->|"Investigate and draft as delegated in the context"| DR["draft"]
  SC["Template → a human fills in the context"] --> DR
  DR --> FG["fully-guided<br/>Polish an existing deliverable"]
  P -->|"Polish an existing deliverable"| FG
  P -->|"Other creation and update of deliverables"| M{"Readiness of the kata"}
  M -->|"The necessary kata are all available and trustworthy"| FG
  M -->|"Only the recipe is usable"| RG["recipe-guided"]
  M -->|"Kata cannot be relied on"| FF["freeform"]
  FG --> CN["condense<br/>Remove redundancy in one document"] --> RV["Review → finalize (a human finalizes it)"]
  P -->|"Remove redundancy in one document"| CN
  RG --> W["Start from a template → write the content → review"]
  FF --> W
  P -->|"Update or create a deliverable whose implementation came first"| RF["retrofit<br/>Implementation → deliverable"]
  P -->|"Prepare a new deliverable and its kata together"| BS["bootstrap"]
  P -->|"Create only new kata from existing deliverables"| AU["*-authoring<br/>Deliverable → new kata"]
  P -->|"Remove duplication across deliverables"| DD["cross-deliverable-dedup"]
  P -->|"Cross-check a set of deliverables before the grading"| CK["cross-deliverable-check"]
  P -->|"Revise kata"| MT["*-maintenance<br/>Deliverable → kata"]
  P -->|"A human finalizes it"| FIN["finalize / bootstrap-finalize<br/>Promote status to ready"]
  P -->|"Create a catalog or strategy"| PL["catalog-planning / strategy-planning"]
```

`draft` is a phase for the investigation and drafting delegated in the context, and is not chosen automatically from the number of kata. Only the creation and update of deliverables (`fully-guided` / `recipe-guided` / `freeform`) branches on the readiness of the kata. `bootstrap` / `retrofit` / `condense` / `cross-deliverable-dedup` / `cross-deliverable-check` / each `*-maintenance` / the `finalize` family are phases for specific purposes, and are not chosen only by how many kata are available. In particular, do not choose `bootstrap` just because “even one kata is missing”; judge which kata are necessary, including `undecided` kata, against the creation conditions, and choose it only when preparing the deliverable and the necessary kata as a set for the first time. Declare unnecessary recipe / sample / template as `not-needed` in the rulebook frontmatter, and do not include them in what is created. Even when there are no kata to base the work on, the approach is `freeform` unless the task is this first-time preparation.

When `approach` is not specified, use all kata that exist (rulebook / recipe / sample / template) according to their respective roles. See the [[specdojo:schedule-design-guide|Schedule Design Guide]] for where to set `approach` in a schedule and how `exec refresh` resolves it.

### 2.2. The idea of Shu-Ha-Ri

Of the Ryu used to create and update deliverables, the three other than `draft` correspond to Shu-Ha-Ri, which expresses the relationship with kata. “Shu” (`fully-guided`) follows the kata as they are, “Ha” (`recipe-guided`) adapts while using the kata as the basis, and “Ri” (`freeform`) departs from the kata and builds the deliverable from the done criteria and the supporting evidence. Shu-Ha-Ri is not a ranking of quality; the three are names for choosing an approach according to the purpose of the task and the readiness of the kata.

### 2.3. When to use draft and fully-guided

`draft` and `fully-guided` are used in combination to finish, step by step, deliverables that have not been created or are at the draft stage. The basic flow is template → a human fills in the context → `draft` → `fully-guided` → `condense` → review → `finalize` (human).

| Viewpoint                            | `draft` (drafting)                                                                                                                           | `fully-guided` (polishing)                                                                                      |
| ------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| Purpose                              | Perform the investigation and technology selection delegated in the context, and create a draft                                              | Conform an existing draft to the kata, and polish its structure, terms, and consistency                         |
| Adding unsupported details           | **Allowed only within the delegated scope**. You may investigate external information (the web and official materials) and decide values     | **Strictly prohibited**. Correct and fill in only what the declared documents can support                       |
| External investigation and selection | Yes. Show the selected values as “proposals” in the deliverable, and leave the sources and reasons for the selection in the result           | No. Do not make new external searches or selections of your own; organize the existing descriptions             |
| Reference to the template            | Yes (create the section structure and initial descriptions from the template)                                                                | No (refer only to the kata, because a draft already exists)                                                     |
| Context marker `_CONTEXT_:`          | After reflecting the instruction in the body, delete the marker, and copy the original instruction and what was selected into the result     | Neither reflect nor delete it. Leave remaining instructions in the result as open questions (`_TODO_`)          |
| Main timing                          | When newly creating a deliverable, and in a phase that delegates to an agent the investigation and selection of a technology stack or method | After a draft is created by `draft`, or in a phase that revises an existing deliverable or improves its quality |

### 2.4. Where to put context

There are three places to pass context (premises, constraints, and instructions delegating an investigation) to an agent: `_CONTEXT_:` in the deliverable, `Inputs` of the ticket (`--input`), and `brief` of the catalog. Choose among them according to their characteristics and suitable uses.

| Place                              | How to specify                                                                                                                                                                        | Characteristics and suitable uses                                                                                                                                                                                                 | Life cycle and where it is reflected                                                                                                                                                                                                 |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `_CONTEXT_:` in the deliverable    | Write `_CONTEXT_:` at the beginning of the target paragraph of the deliverable (the first section for the whole document, or directly under the relevant heading for a specific item) | Instructions localized to a specific section or structure, and premises and investigation instructions you want to write in place while looking at the template                                                                   | `draft` deletes it after reflecting it in the body and records it in the result. If it remains, in the `finalize` family the human sends the deliverable back without approving it, and `lint:fm` gives an error for `status: ready` |
| `Inputs` of the ticket (`--input`) | Specify with `--input <text>` of `register add` / `register update`                                                                                                                   | Premises obtained from a dialogue with the orchestrator or people, one-off constraints, and the delegated scope of investigation and selection. Context you want to pass when filing without opening the deliverable file         | Recorded in the “Inputs” section of the ticket and, only when specified, expanded as a premise in plans generated via register                                                                                                       |
| `brief` of the catalog             | Write as `brief: \|` in the deliverable definition of the catalog (`dct-*.yaml`)                                                                                                      | Common premises you want to keep passing across the project or a set of deliverables (such as the adopted technology stack and platform conditions). Multiple deliverables can share it with YAML anchors (`&anchor` / `*anchor`) | Kept in the catalog, and expanded, only when specified, in the plans of `draft` (edit) and `fully-guided` (edit / review) via both schedule and register (it does not appear for other `approach` values)                            |

#### 2.4.1. Concrete example of creating with context (technology selection for a TSD)

For example, when creating a detailed technology stack definition (TSD) with the instruction “write it with the mainstream technology stack for static sites”, pass it as follows depending on where the context is placed.

- **Passing it with `brief` of the catalog (premise common to the project)**:
  When a static site configuration has been decided as the technical policy of the whole site, define `brief` in `groups[].deliverables[]` of the catalog (`dct-*.yaml`; see the [[specdojo:dct-rulebook|Deliverable Catalog (by Domain) Rulebook]] for the structure and required fields).

  ```yaml
  id: prj-0001:dct-architecture
  type: project
  status: draft
  title: Deliverable Catalog (Architecture)
  rulebook: specdojo:dct-rulebook
  project_id: prj-0001
  domain: architecture
  base_path: /docs/ja/projects/prj-0001/architecture
  groups:
    - deliverables:
        - local_id: tsd-frontend-site
          name: Frontend Technology Stack Definition
          kind: work
          overview: Defines the technologies adopted for the frontend and the policy for their settings
          brief: |
            Adopt a static site configuration. Base it on the mainstream technology stack (such as Astro), and emphasize build performance and extensibility.
          path: tsd-frontend-site.md
          rulebook: specdojo:tsd-rulebook
          done_criteria:
            - text: The adopted technologies and the reasons for their selection can be confirmed
              roles: [ARC]
              viewpoint: vp-arc-technical-constraints
  ```

- **Passing it with `Inputs` of the ticket (`--input`) (instruction delegated in a dialogue)**:
  When it has been decided in a dialogue that “the mainstream technology stack for static sites should be investigated and drafted”, pass the premise with the filing command without opening the deliverable file.

  ```bash
  specdojo register add \
    --project prj-0001 \
    --type todo \
    --title "Draft the frontend TSD" \
    --approach draft \
    --target prj-0001:tsd-frontend-site \
    --input "Investigate the mainstream technology stack for static sites (such as Astro), and draft the reasons for the selection and the configuration"
  ```

- **Passing it with `_CONTEXT_:` in the deliverable (local instruction for each section)**:
  First create the skeleton of the deliverable with `deliverable scaffold`. A deliverable in the catalog can be created by specifying just one with `--target`; for a deliverable not in the catalog, add `--target-path` and `--target-rulebook` (even for a rulebook without a template, a minimal skeleton that inherits `deliverable_type` is generated).

  ```bash
  # To create by specifying just one deliverable in the catalog
  specdojo deliverable scaffold \
    --project prj-0001 \
    --target prj-0001:tsd-frontend-site

  # To create a skeleton of a deliverable not in the catalog
  specdojo deliverable scaffold \
    --project prj-0001 \
    --target prj-0001:tsd-custom-tool \
    --target-path docs/ja/projects/prj-0001/architecture/tsd-custom-tool.md \
    --target-rulebook specdojo:tsd-rulebook
  ```

  After creating the skeleton, write it when you want to place an instruction directly in a specific section (such as the “Adopted technologies and settings” section).

  ```markdown
  ## 4. Adopted technologies and settings

  _CONTEXT_: Investigate the mainstream technology stack for static sites (such as Astro), and summarize in a table, as proposals, the adopted values, reasons for selection, and ways of applying the selected frameworks and libraries.
  ```

  `draft` reads this instruction and investigates external information, writes the selected values as “proposals”, deletes `_CONTEXT_:`, and records the sources, the reasons for the selection, and the original instruction in the result. The subsequent `fully-guided` polishes the draft to match the TSD kata.

### 2.5. Common principles for using references

The following table shows which references to use when creating and updating deliverables, how to handle existing descriptions, and when new details may be added. Except for `freeform`, do not search on your own for project documents not declared in the plan.

| `approach`      | References to use                                                                                                                                                                                                                                                                                           | Handling of existing descriptions                                                                                                            | Adding new details (such as paths, commands, and setting values)                                                                                                                         |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `draft`         | The target deliverable, the declared kata (including the template), `depends_on`, `based_on`, `project_context`, `Inputs` of the ticket, `brief` of the catalog, `_CONTEXT_:` in the deliverable, `evidence_refs` of edit, and the external information with sources needed for the delegated investigation | If not yet created, use the template as the skeleton; if there is an existing draft, respect it and add to it                                | Only within the delegated scope, decide values by external investigation, mark them as “proposals” in the deliverable, and leave the sources and reasons for the selection in the result |
| `fully-guided`  | The target deliverable, the declared rulebook (including rulebooks applied together with it), recipe, and sample, `depends_on`, `based_on`, `project_context`, `Inputs` of the ticket, `brief` of the catalog, and `evidence_refs` of edit (do not refer to the template or external information)           | Respect existing descriptions, and change only the places that meet the correction conditions or exceptions below                            | Only when it can be supported within the range of references excluding the sample                                                                                                        |
| `recipe-guided` | The target deliverable, the recipe, `depends_on`, `project_context`, `Inputs` of the ticket, and `evidence_refs` of edit (`brief` is not expanded)                                                                                                                                                          | Respect existing descriptions and add what is missing; limit corrections to places that contradict the latest decisions in `depends_on`      | Only when it can be supported within the range of references                                                                                                                             |
| Not specified   | The target deliverable, all kata that exist (including the template), `depends_on`, and `project_context` (→ [[specdojo:waza-guide\|Waza Guide]])                                                                                                                                                           | Apply the same correction conditions and exceptions as `fully-guided`                                                                        | Only when it can be supported within the range of references excluding the sample and template                                                                                           |
| `freeform`      | `depends_on`, the project context, actual examples of similar deliverables, and external information with sources as needed                                                                                                                                                                                 | Discard descriptions that contradict `depends_on` or the context or are outdated, and add to the valid descriptions while making use of them | Write on the basis of similar examples, the project context, and external information with sources                                                                                       |

The principles that apply in common are as follows.

- What takes priority when the kata conflict on how to write: `draft` / `fully-guided` / not specified give priority to the rulebook (the rules), and the rulebook is authoritative even when the section structure of the template differs. `recipe-guided` does not include the rulebook in its basis, so it gives priority to the recipe.
- Using the implementation as a basis in edit, and dependencies not yet created: in edit mode, `draft` / `fully-guided` / `recipe-guided` use `evidence_refs` as read-only references (they are outside `targets`, the range of changes, and commits; the task does not end abnormally when they are not specified or there is no catalog). The implementation is the basis for facts about the current behavior; the rulebook (the recipe in `recipe-guided`) is the basis for how to write; and `depends_on` and `Inputs` of the ticket are the basis for the intended specification. When the implementation diverges from the intended specification without approval, keep the intended specification and record the divergence in the result; do not infer business decisions or future policy from the implementation. A `depends_on` document not yet created is shown in the plan in inline code with “not created”; do not end abnormally, and leave `_TODO_` / `_ASSUMPTION_` with the missing basis and the next action. The reference policies of review and other `approach` values do not change.
- Respect for existing descriptions (conditions and exceptions for `fully-guided` / not specified):
  - Conditions for correcting: Minimally correct only the places that clearly contradict the latest decisions in `depends_on`, and missing required elements of the rulebook, conflicts with prohibited content, and nonconforming section structures; add and reinforce what is missing. Conform to the kata not by rewriting everything, but by moving the existing descriptions into the section structure while keeping them, and by adding the missing required elements.
  - Exceptions (consolidation and deletion): For duplicate descriptions in the same deliverable, choose one location as the authoritative source and consolidate the descriptions there; delete descriptions that contribute neither to the required elements of the rulebook nor to `done_criteria`; and record the basis for the decision in the result (consolidation and deletion do not apply to `recipe-guided`).
  - Conditions for not correcting: Do not correct a description only to improve completeness, consistency, or readability. Even when the rulebook allows multiple structures (such as by area or by group), do not rewrite into a more detailed structure just to look consistent with other sections.
- Prohibition of adding unsupported details:
  - Conditions for support: When a detail cannot be supported under the conditions in the table (`retrofit` includes `evidence_refs`), do not state it as fact only to improve completeness, even if the existing description is ambiguous or incomplete (the sample is only a reference for the format).
  - Handling of undecided places: For places outside the scope delegated to `draft` or without support, leave the open questions with `_TODO_` / `_ASSUMPTION_`. grade assesses the lack of a basis in terms of quality under the corresponding viewpoint, and review does not redo the assessment.
- Recording the basis for decisions: Leave in the deliverable or result which documents were and were not referred to, and the reasons (especially for `recipe-guided` / `freeform`). This becomes material for preparing the kata later.
- Priority of assessment criteria: When `done_criteria` and grade results show the assessment criteria, give them priority. This principle covers “how far to check against references”, which the assessment criteria alone do not tell you.
- When to use premises, overviews, and assessment criteria: Distinguish between `overview` of the catalog (an overview that expresses the purpose in one sentence), `brief` (common premises passed from outside; see `Where to put context` for where it is expanded and how to share it), and `done_criteria` (verifiable done criteria); write only verifiable criteria in `done_criteria`, without mixing in premises.

### 2.6. Proceeding without a deliverable catalog

`draft`, `fully-guided`, `condense`, `recipe-guided`, `freeform`, `retrofit`, `bootstrap`, `finalize`, `bootstrap-finalize`, and `cross-deliverable-check` from register can also be used without a catalog (`cross-deliverable-dedup` requires a catalog). For `cross-deliverable-check`, specify only existing documents, two or more. For an existing deliverable, the kata are traced from the document index and `specdojo.rulebook` in the frontmatter; for a new deliverable, specify the path and rulebook ID at filing.

Because there is no `done_criteria` of a catalog, use the done criteria of the ticket and the rulebook as the completion standard. The conditions for each `approach` are as follows.

- `fully-guided` requires the full set of kata except those that are `not-needed`, and `recipe-guided` requires a recipe; filing is refused when they are missing. `condense` is limited to existing deliverables. For `retrofit`, state the path of the implementation to investigate in the ticket.
- `bootstrap` allows missing kata: it expands the candidates of kata not yet created in the plan from the new rulebook ID and `kata_authority` in the settings, and writes the created rulebook in `specdojo.rulebook` of the deliverable.
- `finalize` and `bootstrap-finalize` target only existing documents and turn the done criteria of the ticket into a checklist; in the former a human finalizes the deliverable, and in the latter the deliverable and the full set of kata traced from the frontmatter.

See the [[specdojo:quick-start-guide|Quick Start Guide]] for filing examples, and `register add` in the [[specdojo:command-reference-register|CLI Command Reference (register)]] for the options to specify, the saved fields, and the rules for validation and resolution.

## 3. How to maintain kata

`rulebook-maintenance` / `recipe-maintenance` / `sample-maintenance` / `template-maintenance` are approaches in which the direction of reference is the reverse of normal deliverable work. As with other `approach` values, `mode` (`edit` / `review`) expresses whether the task is creation and update, or review.

See `Conditions for creating and revising kata` in the [[specdojo:kata-guide|Kata Guide]] for the conditions for revising kata. The following explains how the approaches that carry out the revision use references.

In a maintenance task, treat the target kata as “what is being revised”, and revisit its validity on the basis of multiple deliverables, review results, and the conventions of the target domain. When the target kata has findings, identify the norm that forms the basis of the finding from its message and the assessment basis of the same viewpoint, and also read the linked rulebook / recipe / sample / template and the authoring standards as needed for the basis. For example, for a finding that points out a structural inconsistency with the rulebook, check against the rulebook as authoritative, regardless of whether there are deliverables.

In addition to the findings on the target kata itself, a maintenance edit plan includes a section, `Findings from deliverables caused by kata`, for findings on deliverables whose rulebook declaration leads to that kata. The grade of a deliverable can attach a cause (`cause`) to a finding (see `grade` in the [[specdojo:command-reference-grade|CLI Command Reference (grade)]] for the format and the conditions for attaching it). The section selects only kata causes (`kata`) that match the target type, and lists the deliverable, line, viewpoint, content, and place in the kata one by one from the latest sidecar that matches the current hash of the deliverable. It does not include findings with `document`, or old findings on deliverables that changed after the evaluation. The polishing plan of `fully-guided` lists all findings with their causes, because the deliverable still needs to be corrected even when the kata is the cause.

The same section also includes the `condense` records caused by declared kata. It selects the latest completed result for each deliverable, so that older records do not reappear when the latest record is empty. It distinguishes the origin with `source=grade` / `source=condense`; for `condense`, it shows the result ID, the place before correction, the kind, how it was corrected, the reason, and the place in the kata. It does not include records with `document`. See the [[specdojo:plan-result-lifecycle-guide|plan/result Life Cycle Guide]] for the record format.

Do not uniformly require a particular kind of basis; for each finding, use materials that let you judge whether the finding is resolved. Do not judge the basis insufficient only because there are no deliverables or review results. Defer a finding for insufficient basis only when the correction cannot be determined even after checking the message and assessment basis of the finding, the related documents that can be traced from the target kata, the relevant authoring standard, and the available deliverables, review results, and conventions of the target domain. When you defer a finding, record in the result the materials checked, the reason it could not be decided, the missing basis, and the next action.

`schedule strategy generate` generates revision phases in the order rulebook → recipe → sample → template after the initial preparation of `bootstrap-kata-set` and for `kata_target: rulebook` of `improve-kata`. `improve-kata` that directly specifies another kata targets only that kata. When building a strategy by hand, write a `phase` / `phase_set` that specifies the target, such as `approach: rulebook-maintenance` ([[specdojo:schedule-design-guide|Schedule Design Guide]]).

Kata declared `not-needed` in the rulebook frontmatter are not targets of maintenance, and no corresponding `*-maintenance` phase is generated in the strategy. When it becomes necessary to create one, first update the basis for judging the need and the declaration in the rulebook frontmatter.

## 4. Applying approaches in review

Review also uses “Choosing by the readiness of the kata (approach)”. However, review does not repeat the quality assessment of the deliverable that grade performed. In review, read the approach as the range of documents to refer to when checking the changes, plan, execution records, and done criteria, as described below.

In normal editing of deliverables, do not perform a self-review by viewpoint, and treat `done_criteria` as “the aim of completion”. grade handles the multi-viewpoint quality assessment and its evidence, and an independent review decides whether the task can be completed, taking the grade results as facts. The following reference policy of each `approach` applies to the descriptions at editing and to the scope of checks during review.

- `draft`: Check the draft within the scope delegated in the context, the marking of proposals, and the record of the sources, reasons for the selection, and original instruction against the done criteria of the task.
- `fully-guided`: Check the declared references and the range of polishing of the existing deliverable expanded in the edit plan. Use the grade results for conformity in terms of quality; review does not attach new levels or findings.
- `recipe-guided`: Check the range of work limited to the recipe and the edit plan, and do not bring in the rulebook / sample / template as new assessment criteria.
- `freeform`: Use the `done_criteria` of the catalog, the corresponding schema, and the existing similar deliverables and project context shown in the edit plan as materials for checking the done criteria.
- `rulebook-maintenance` / `recipe-maintenance` / `sample-maintenance` / `template-maintenance`: Follow “How to maintain kata”, and check the target kata and the done criteria of the edit plan. For the quality assessment of the kata itself, use the grade results of the kata executed before the review.
- Regardless of `approach`, limit the basis for decisions to concrete observations obtained by actually reading the target deliverable, kata, plan, and execution records. Do not treat the final message of the execution agent (executor) or the self-report in the result as a basis, either as is or paraphrased. When the content of the target deliverable does not match the report of the executor, give priority to the target deliverable and record the discrepancy among the unmet requirements and instructions for improvement.
- Leave the basis for decisions in the review result.

## 5. Related documents

- [[specdojo:approach-reference|approach Reference]]: Name of the Ryu, reference policy, and corresponding template of each value of `approach`
- [[specdojo:kata-guide|Kata Guide]]: The roles of rulebook / recipe / sample / template and when to use each
- [[specdojo:practice-system-composition-guide|Kata Composition Guide]]: The composition and roles of the eight kinds of kata
- [[specdojo:schedule-design-guide|Schedule Design Guide]]: How to set `approach` on a task and execute it with a schedule
- [[specdojo:plan-result-lifecycle-guide|plan/result Life Cycle Guide]]: Generation, naming, and re-execution of plans and results by `exec plan` / `exec run`
- [[specdojo:exec-operation-guide|exec Operation Guide]]: Execution flow using exec plan
- [[specdojo:review-guide|Review Guide]]: How to proceed with review and how to use kata
- [[specdojo:waza-guide|Waza Guide]]: Settings passed when generating a plan, such as the project context
