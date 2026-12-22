---
specdojo:
  id: specdojo:bes-template
  type: template
  status: draft
  frontmatter_template:
    specdojo:
      id: _LOCAL_ID_
      type: requirement
      status: draft
      rulebook: specdojo:bes-rulebook
      based_on: _BASED_ON_
      supersedes: []
  translated_from:
    locale: ja
    source_hash: 882cb8bf6825071f5d1d712b80904eab0edd1eca2399a94bb7c1e856757246d4
    date: "2026-12-23"
---

# Business Event: _EVENT_NAME_

_TODO_: Briefly fill in the business confusion to resolve, the scope, and the criteria for judging that the definition can be used. Refer to the higher-level authoritative source for the common purpose and terms.

_TODO_: Fill in the document ID of the higher-level list and the corresponding event. For references that do not exist, place the ID as a placeholder in inline code.

## 1. What happened

_TODO_: Fill in the target and the finalized fact in the past tense. Distinguish the unit of one occurrence, the adjacent events that are not included, and the business activities that are out of scope from those whose applicability has not been judged.

## 2. When it happened

_TODO_: Fill in the observable point at which the event comes to hold, and distinguish it from the point of the request and the completion of post-processing. When there are repetitions or bulk requests, fill in the individual points of occurrence.

## 3. Who / what

| Starting point category | Party that requests | Party that makes the fact hold | Responsibility and differences of each party |
| ----------------------- | ------------------- | ------------------------------ | -------------------------------------------- |
| _ORIGIN_KIND_           | _REQUESTER_         | _CONFIRMING_ACTOR_             | _ACTOR_RESPONSIBILITY_                       |

_TODO_: When using the name of a system or a coordinating role, fill in its meaning and responsibility in the body.

## 4. Conditions for occurrence

- _TODO_: Fill in the common conditions that must hold, and references to the status definition and business rules that are their basis.
- _TODO_: When the conditions that must hold differ by starting point, fill in the differences.
- _TODO_: Fill in the conditions under which the event does not occur, and where the processing after the finalization is left to.

_TODO_: When there are unresolved matters, fill in, in the related section, the open question, the impact on use, the interim handling, and the boundaries, conditions, and data to revisit when it is decided. If none apply, delete this instruction.

## 5. Factual data

| Item        | Business meaning   | Condition under which it is needed |
| ----------- | ------------------ | ---------------------------------- |
| _FACT_ITEM_ | _BUSINESS_MEANING_ | _REQUIRED_WHEN_                    |

_TODO_: Fill in the correspondence with the data model. If correlation information is needed, fill in the unit regarded as the same and what to compare it against, and leave physical item names and structures to the authoritative source. If correlation is not needed, fill in the reason.

_TODO_: When the interpretation of the boundary or correlation is divided, fill in, in a table, confirmation examples from which the presence or absence of an occurrence, the number of occurrences, and attribution to the same request can be judged. If the confirmation examples are placed in another section or are not needed, delete this instruction.
