---
specdojo:
  id: specdojo:approach-reference
  type: reference
  status: draft
  translated_from:
    locale: ja
    source_hash: 8975f4ae5be1feb56c19c293362be7b55256e89a5746032329c971824799be47
    date: "2026-12-26"
---

# approach Reference

This document lists the values of `approach`, which specify the Ryu (the way of working), in six categories by purpose.

**Scope**

- All values of `approach` that can be specified in an exec plan, the schedule, and the register

**What you can look up here**

- For each value, the name of the Ryu (except for newly creating kata and creating plans), the reference policy and how to proceed, what is created or revised, the corresponding templates, and the direction of reference between kata and deliverables

**Where to find details**

- See the [[specdojo:ryu-guide|Ryu Guide]] for how to choose a value, the common principles for using references, and the handling when `approach` is not specified.
- `Approach` in [exec-common.schema.yaml](../../../specdojo/schemas/v1/exec-common.schema.yaml) is the authoritative source for the values that can be specified, and the corresponding templates in each table are the authoritative sources for the concrete procedure of each value.
- See the [[specdojo:plan-result-lifecycle-guide|plan/result Life Cycle Guide]] for the generation of plans and results and the fallback rules when there is no dedicated template for the mode or execution, and the [[specdojo:exec-operation-guide|exec Operation Guide]] for the execution procedure.

In “Corresponding templates” in the tables, edit / review are templates for the plan, and result is a template for the execution record.

## 1. Creating and updating deliverables

`draft` is responsible for drafting and `fully-guided` for polishing, and `recipe-guided` / `freeform` switch how far the kata are used as the basis. See `The idea of Shu-Ha-Ri` in the [[specdojo:ryu-guide|Ryu Guide]] for the meanings of the Ryu names “Shu”, “Ha”, and “Ri”.

```mermaid
flowchart LR
  RB["rulebook<br/>Structure, required matters, and prohibited content"]
  RC["recipe<br/>Questions and how to build the content"]
  SP["sample<br/>Level of detail, writing style, and expressions"]
  TP["template<br/>Template for starting"]
  CTX["Similar deliverables and<br/>project context"]
  D["Deliverable"]

  RB -->|draft / fully-guided| D
  RC -->|draft / fully-guided / recipe-guided| D
  SP -->|draft / fully-guided| D
  TP -->|draft| D
  CTX -->|draft| D
  EXT["External information (with sources)"] -->|draft: delegated scope| D
  CTX -->|freeform| D
  EXT -->|freeform| D
```

| `approach`      | Ryu name | Reference policy and how to proceed                                                                                                                                                                                                                                                                                                                                                                                              | Corresponding templates                                                                                                                                            |
| --------------- | -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `draft`         | Drafting | Investigates and drafts within the scope delegated in the context. Refers to the kata, the deliverables it depends on, `based_on`, `project_context`, `Inputs` of the ticket, `brief` of the catalog, the context in the deliverable, and external information with sources. In edit, also reads `evidence_refs`. Shows the selected values as proposals, and leaves the sources and the reasons for the selection in the result | [edit](../../../ja/specdojo/exec-templates/xep-draft-template.md) / [result](../../../ja/specdojo/exec-templates/xer-human-draft-template.md) (`execution: human`) |
| `fully-guided`  | Shu      | Only for polishing an existing deliverable. Refers to the declared rulebook / recipe / sample, `depends_on`, `based_on`, `project_context`, `Inputs` of the ticket, and `brief` of the catalog. In edit, also reads `evidence_refs`. Does not load the template                                                                                                                                                                  | [edit](../../../ja/specdojo/exec-templates/xep-fully-guided-template.md) / [review](../../../ja/specdojo/exec-templates/xrp-fully-guided-template.md)              |
| `recipe-guided` | Ha       | Uses the structure, questions, and viewpoints shown by the recipe as the main basis. Even when a rulebook / sample / template exists, does not use it as the basis for the structure or writing style. In edit, also reads `evidence_refs`                                                                                                                                                                                       | [edit](../../../ja/specdojo/exec-templates/xep-recipe-guided-template.md) / [review](../../../ja/specdojo/exec-templates/xrp-recipe-guided-template.md)            |
| `freeform`      | Ri       | Because the kata cannot be relied on, decides a structure and content that satisfy `done_criteria` of the catalog on the basis of `depends_on`, the project context, similar deliverables, and web information with sources. Leaves the basis referred to and the unresolved matters in the result                                                                                                                               | [edit](../../../ja/specdojo/exec-templates/xep-freeform-template.md) / [review](../../../ja/specdojo/exec-templates/xrp-freeform-template.md)                      |

## 2. Initial preparation, reflecting the implementation, and organizing across deliverables

Use these when you set up deliverables and kata as a set, correct a deliverable from an existing implementation, remove redundancy within one document, remove duplication across several deliverables, or read several deliverables through and cross-check them before the grading.

```mermaid
flowchart LR
  BS["bootstrap"]
  D["Deliverable"]
  K["rulebook / recipe /<br/>sample / template"]
  S["Several deliverables<br/>in the scope"]
  DD["cross-deliverable-dedup<br/>Choose the authoritative source"]
  C["Authoritative source + summaries and references"]

  BS -->|Initial creation| D
  BS -->|Initial creation| K
  D <-->|Align structure, terms, and level of detail| K
  E["DCT evidence_refs<br/>Implementation evidence"] --> RF["retrofit<br/>Judge matches and divergences"] --> D
  S --> DD --> C
  S --> CK["cross-deliverable-check<br/>Read through and cross-check"] --> R["Corrections with a basis +<br/>record of inconsistencies"]
```

| `approach`                | Ryu name                  | Reference policy and how to proceed                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | Corresponding templates                                                                                                                                                     |
| ------------------------- | ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `bootstrap`               | Starting up kata          | Judges from the creation conditions which kata are needed, and initially creates the deliverable and the necessary rulebook / recipe / sample / template in the same task. Declares an unnecessary recipe / sample / template as `not-needed` in the rulebook frontmatter                                                                                                                                                                                                                                                                                                                        | [edit](../../../ja/specdojo/exec-templates/xep-bootstrap-template.md)                                                                                                       |
| `retrofit`                | Learning by observation   | Reads `evidence_refs` of the DCT, compares the current behavior, the intended specification, and `done_criteria`, and decides whether to keep the deliverable, reflect the implementation in part of it, recreate it, or newly create it. Follows the corresponding templates for the position of the basis and the handling of divergences                                                                                                                                                                                                                                                      | [edit](../../../ja/specdojo/exec-templates/xep-retrofit-template.md) / [review](../../../ja/specdojo/exec-templates/xrp-retrofit-template.md)                               |
| `condense`                | Removing redundancy       | Removes or merges redundant parts within one document, or replaces them with references. Keeps the meaning and the information needed for decisions, and does not add new content. Is placed after polishing and before the review, and records in the result the places corrected, the places kept, and the causes                                                                                                                                                                                                                                                                              | [edit](../../../ja/specdojo/exec-templates/xep-condense-template.md) / [result](../../../ja/specdojo/exec-templates/xer-condense-template.md)                               |
| `cross-deliverable-dedup` | Gathering into one source | Chooses the authoritative source from the deliverables in the scope, and replaces the duplicates in other documents with summaries and references. Does not change the kata, and maintains the required information and traceability of each deliverable                                                                                                                                                                                                                                                                                                                                         | [edit](../../../ja/specdojo/exec-templates/xep-cross-deliverable-dedup-template.md) / [result](../../../ja/specdojo/exec-templates/xer-cross-deliverable-dedup-template.md) |
| `cross-deliverable-check` | Cross-check               | Reads two or more deliverables through as one set, compares the conditions in the fact ledger and the status definition one by one with the downstream documents in the condition table, and then compares the kinds, statuses, conditions, terms, scope of business operations, locations, and the fact ledger. Is done by an agent different from the agent that wrote the documents. Corrects inconsistencies that have a basis to the correct side, and does not correct those that have no basis but leaves them as `question` candidates. Is placed after polishing and before the grading | [edit](../../../ja/specdojo/exec-templates/xep-cross-deliverable-check-template.md) / [result](../../../ja/specdojo/exec-templates/xer-cross-deliverable-check-template.md) |

## 3. Newly creating kata

Only the kata of the specified kind is newly created. Specify the new kata ID in `--target`, and read-only models in `--source` (zero or more; it can be repeated). See the [[specdojo:command-reference-register|CLI Command Reference (register)]] for details of how to specify them.

| `approach`           | What is created | Corresponding template                                                         |
| -------------------- | --------------- | ------------------------------------------------------------------------------ |
| `rulebook-authoring` | rulebook        | [edit](../../../ja/specdojo/exec-templates/xep-rulebook-authoring-template.md) |
| `recipe-authoring`   | recipe          | [edit](../../../ja/specdojo/exec-templates/xep-recipe-authoring-template.md)   |
| `sample-authoring`   | sample          | [edit](../../../ja/specdojo/exec-templates/xep-sample-authoring-template.md)   |
| `template-authoring` | template        | [edit](../../../ja/specdojo/exec-templates/xep-template-authoring-template.md) |

Authoring is only for the register. A schedule target, which is specified per deliverable, cannot distinguish the new kata ID from the several models, so no strategy profile is provided.

## 4. Maintaining kata

The direction of reference is the reverse of normal deliverable work: the target kata is revised on the basis of deliverables and review results. See `How to maintain kata` in the [[specdojo:ryu-guide|Ryu Guide]] for the procedure and the handling of the basis.

| `approach`             | Ryu name | What is revised | Corresponding templates                                                                                                                                               |
| ---------------------- | -------- | --------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `rulebook-maintenance` | Upkeep   | rulebook        | [edit](../../../ja/specdojo/exec-templates/xep-rulebook-maintenance-template.md) / [review](../../../ja/specdojo/exec-templates/xrp-rulebook-maintenance-template.md) |
| `recipe-maintenance`   | Upkeep   | recipe          | [edit](../../../ja/specdojo/exec-templates/xep-recipe-maintenance-template.md) / [review](../../../ja/specdojo/exec-templates/xrp-recipe-maintenance-template.md)     |
| `sample-maintenance`   | Upkeep   | sample          | [edit](../../../ja/specdojo/exec-templates/xep-sample-maintenance-template.md) / [review](../../../ja/specdojo/exec-templates/xrp-sample-maintenance-template.md)     |
| `template-maintenance` | Upkeep   | template        | [edit](../../../ja/specdojo/exec-templates/xep-template-maintenance-template.md) / [review](../../../ja/specdojo/exec-templates/xrp-template-maintenance-template.md) |

## 5. Finalization by a human

These are finalization profiles that, combined with `execution: human`, promote `status` of what is checked to `ready`. Only a human may perform the promotion to `ready`.

```mermaid
flowchart LR
  H["human"]
  D["Deliverable"]
  K["rulebook / recipe /<br/>sample / template"]
  F["finalize"]
  BF["bootstrap-finalize"]
  DR["Deliverable<br/>status: ready"]
  AR["Deliverable and kata<br/>status: ready"]

  H --> F
  D --> F --> DR
  H --> BF
  D --> BF
  K --> BF --> AR
```

| `approach`           | Ryu name     | What is finalized and how to proceed                                                                                                                        | Corresponding template                                                                 |
| -------------------- | ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| `finalize`           | License      | A human checks `done_criteria`, makes minimal corrections if necessary, and promotes only the deliverable to `ready`                                        | [result](../../../ja/specdojo/exec-templates/xer-human-finalize-template.md)           |
| `bootstrap-finalize` | Full mastery | The counterpart of `bootstrap`. A human checks the deliverable and the rulebook / recipe / sample / template together, and promotes each of them to `ready` | [result](../../../ja/specdojo/exec-templates/xer-human-bootstrap-finalize-template.md) |

## 6. Creating plans

These are ways of working for creating the planning deliverables, namely the catalog and the strategy. They are not policies for referring to kata; on the basis of the existing catalog and schedule, they expand the procedure from judgment to generation and validation into the plan as done criteria. Specify them with `register add --approach`.

| `approach`          | What is created                                                           | Corresponding template                                                        |
| ------------------- | ------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| `catalog-planning`  | A catalog (`catalog_path` is required)                                    | [edit](../../../ja/specdojo/exec-templates/xep-catalog-planning-template.md)  |
| `strategy-planning` | The strategy of a track (`catalog_path` and `schedule_path` are required) | [edit](../../../ja/specdojo/exec-templates/xep-strategy-planning-template.md) |

See the [[specdojo:command-reference-register|CLI Command Reference (register)]] for how to specify them and the done criteria expanded into the plan, the [[specdojo:deliverable-authoring-guide|Deliverable and Kata Authoring Guide]] for how to proceed with the register, and the [[specdojo:schedule-design-guide|Schedule Design Guide]] for generating the strategy.
