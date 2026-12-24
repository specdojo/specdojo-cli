---
specdojo:
  id: specdojo:prj-fact-ledger-rulebook
  type: rulebook
  deliverable_type: project
  status: draft
  target_format: markdown
  recipe: specdojo:prj-fact-ledger-recipe
  sample: specdojo:kinuya-accounting-prj-fact-ledger-sample
  template: specdojo:prj-fact-ledger-template
  based_on:
    - specdojo:rulebook-authoring-standard
  translated_from:
    locale: ja
    source_hash: eba1313351c96b6d60d2b18ad4acb2cb5fa6e23ed5f50be5859c91500111ac9f
    date: "2026-12-25"
---

# Fact Ledger Rulebook

This rulebook defines how to write out, before a set of documents is created, the facts that were checked about the subject and the facts that are still missing, together with their sources.

## 1. General policy

- When two or more documents are created one after another for one subject, create this document before the first of them. Do not create it when only one document is created, or when all the necessary facts are in existing documents.
- Write only facts whose source can be shown. Do not put anything without a source into the facts, however plausible it is; put it into the missing facts.
- Do not write what has been decided (policies, decisions on the scope, and design); leave it to the respective documents. However, write something that is already decided and cannot be changed as a fact, with the person who decided it or the record as its source.
- Use the same sections for business subjects and for software subjects. For software, check the current behavior in the implementation and the actual thing, and do not use documents alone as the source.
- The ledger is not a copy of the current state; limit it to the facts that affect the content of the documents to create.

## 2. Position and term definitions

This document is an input to all the documents of the set, such as the project overview, scope, and business flow. Assumptions, constraints, and dependencies (`prj-assumptions-constraints-dependencies`) is a document that manages, after the scope is decided, the impact and response when one of them no longer holds, and it does not replace this document.

| Term               | Meaning                                                                                                                                                    |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Fact               | A matter that other people can also confirm, with the same result, by going to the source                                                                  |
| Missing fact       | A matter that is needed for the documents to create but has no source, whose sources are inconsistent with each other, or that people have not decided yet |
| Neighboring system | A mechanism or party (including people and organizations) that exchanges information or goods with the subject but is not changed in this subject          |
| Once-only work     | Work done only once in this subject, such as migration and initial setup                                                                                   |
| Recurring work     | Work done each time its starting point comes, such as every day, every month, or at each request. Work done once a year is also included                   |

## 3. File naming and IDs

- Place it in `020-project-definition/prj-fact-ledger.md`, and make the document ID `<project-id>:prj-fact-ledger`. When subjects are separated in one project, use `prj-fact-ledger-<term>`.
- When listing it in the deliverable catalog, put this document in `depends_on` of the document created first, such as `prj-overview`.
- Use the following three kinds of item IDs, numbered serially within the document. Do not change an ID after it is assigned, and do not reuse a deleted ID.

| ID     | Target                                      |
| ------ | ------------------------------------------- |
| `F-01` | Facts. Number them serially across sections |
| `M-01` | Missing facts                               |
| `S-01` | Sources                                     |

## 4. Recommended frontmatter

The [[specdojo:document-metadata-standard|Document Metadata Standard]] and `deliverable-frontmatter.schema.yaml` are the authoritative sources for the types and allowed values of the common fields (such as `id`, `type`, and `status`), and for which fields are required.

| Field      | Value                                | Required | Description                                                                                                                    |
| ---------- | ------------------------------------ | -------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `type`     | `project`                            | Yes      | Follow `deliverable_type` of this rulebook                                                                                     |
| `rulebook` | `specdojo:prj-fact-ledger-rulebook`  | Yes      | Declares the ID of this rulebook                                                                                               |
| `based_on` | IDs of the documents used as sources | Optional | Write it only when SpecDojo documents are used as sources. Write the answers of people and the implementation in the body text |

In documents created with the ledger as an input, put this document in `based_on`.

## 5. Content requirements

Include all of the following 8 sections. Do not delete a section to which no fact applies; write “Not applicable” and the source with which that was confirmed. If it has not been confirmed, do not write “Not applicable”; put it into the missing facts.

| Section                         | What to write                                                                                                                                                                                                                                                                                             |
| ------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Scope of the subject            | The start and end of the subject, what is included, and what is not included and why                                                                                                                                                                                                                      |
| Business facts                  | The 5 viewpoints of form of business, scale, flow of money, trigger, and deadline. Add viewpoints if these are not enough                                                                                                                                                                                 |
| Neighboring systems and parties | For each neighbor, the facts it holds and what it can pass on, and the facts it does not hold and what it cannot do                                                                                                                                                                                       |
| Kinds and statuses of items     | For each item that the subject handles (such as transactions, records, and entries), all the kinds, all the statuses, the differences in handling (including who it can be entrusted to, and whether each value is present or absent in each status), and how it was confirmed that these are all of them |
| Classification of work          | For each piece of work, whether it is once only or recurring, the starting point and cycle, the person in charge, and the handling for 0 items, days off, and the boundaries between periods                                                                                                              |
| Conditions and exceptions       | For each condition for starting, ending, branching, proceeding automatically, or accepting (rejecting), all the conditions that must hold, the cases where they do not hold and the handling then, and the numbers                                                                                        |
| Missing facts                   | What is missing, the documents and content it affects, the handling, the marker in the documents, the person who has the answer and the deadline, and where it is tracked                                                                                                                                 |
| Sources                         | The type of source, where it is (document ID, file, or role of the person asked), and the date or version checked                                                                                                                                                                                         |

Always write the ID of the fact and the ID of the source (such as `S-01`) in each row from the scope of the subject to the conditions and exceptions.

## 6. Writing guidance

### 6.1. How to write facts

- Write one fact per row. Write it as a value that can be copied into documents as it is, such as a number, date, or name.
- Do not shorten kinds and statuses with “and so on”; list all of them. Also write how it was confirmed that these are all of them (the definition of the list was read, or the person in charge was asked “Are there any others?”).
- Do not stop at the normal case for conditions. Write “None” if it was confirmed that there is no case where they do not hold. If it has not been confirmed, put it into the missing facts.
- Write a row that states “There is no limit”, “Optional”, or “Always present” only when there is a source in which cases where it does not hold were looked for. For “Optional”, write separately the case where the value is omitted and the case where an empty value is passed.
- For neighboring systems, also write the facts they do not hold. This becomes the material for deciding who does the work that needs those facts, and how.
- Do not write personal names, customer names, or confidential information; write roles or totals.
- When you correct or withdraw a row of facts, look for the documents that have this document in `based_on`, and correct the values written from that fact.

### 6.2. Sources

| Type                 | How to use it                                                                                                                                                                                                                |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Answer from a person | Write the role of the person who answered and the date. If it is an answer to a `question` in the register, write the ID of the item                                                                                         |
| Document             | Write the ID and section of the document. Check that it is still valid before using it                                                                                                                                       |
| Implementation       | Write the file and the version or commit checked. It shows the current behavior, but not whether it should be that way. For the rules on roles and responsibilities, use an answer from a person or a document as the source |
| Actual thing         | Write what was looked at, such as a screen, business document, or data, and the date                                                                                                                                         |
| External material    | Write the name of the public material and the date it was checked                                                                                                                                                            |

Do not use the general knowledge or guesses of an agent, or completed examples of other subjects, as sources. When sources are inconsistent with each other, do not choose and write one of them; put the matter into the missing facts.

### 6.3. Handling of missing facts

Do not fill in missing facts by guessing; leave all of them in the “Missing facts” section. When the combination of documents to create, the scope, or the business flow would change, first decide on `question` (wait). Otherwise, apply the following handling in order from the top, and use the first one that applies.

| Handling                 | When it applies                                                                                                                                                                       | How to proceed                                                                                                                                             |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Record only              | The content of no document changes                                                                                                                                                    | Do not raise it in the register. Do not write it in the documents either                                                                                   |
| Provisional              | All of the “conditions for proceeding without raising it” below are met                                                                                                               | Do not raise it in the register; write the provisional value and its basis in the ledger, and proceed                                                      |
| `question` (provisional) | It affects the content of the documents, but even if it is written with a provisional value, the places to correct if the value turns out to be different can be stated exactly by ID | Raise it as a `question` in the register, and proceed with the provisional value without waiting for the answer                                            |
| `question` (wait)        | The combination of documents to create, the scope, or the business flow would change. Or none of the above applies                                                                    | Raise it as a `question` in the register, and do not write the affected documents, sections, or values until the answer comes. The other parts may proceed |

The conditions for proceeding without raising it are the following three. If even one does not hold, raise it as a `question`.

1. Even if the value turns out to be different, only examples or guideline values change, and the scope, flow, kinds, conditions, and pass/fail results do not.
2. The provisional value has a basis in facts that have a source.
3. It does not concern the payment of money, contracts, laws and regulations, personal information, or operations that cannot be undone.

Raise a `question` as follows.

- Questions with the same person to answer may be put together in one `question`. For each question, write the ID of the missing fact, the possible answers, the recommendation and its reason, the documents that change with the answer, and the deadline.
- An agent without permission to file in the register does not file it, and leaves the same content in its report as a candidate for a `question`. The person who files it writes the item ID in the tracking field.
- When the answer comes, add a row to the sections of facts (the source is the ID of the `question`), write the ID of the new fact in the tracking field of the row of the missing fact, and remove the markers from the documents. Do not delete the row.

### 6.4. Markers in the documents

Add the following markers to the places affected by a missing fact, together with the ID of the missing fact (and the ID of the `question` if it has been filed). When you want to write something in a document that is not in the ledger, add it to the ledger first.

| Situation                                                       | Marker         | How to write it                                                                                                           |
| --------------------------------------------------------------- | -------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Written with a provisional value                                | `_ASSUMPTION_` | The provisional value, and when and with whom it will be checked                                                          |
| Left blank without writing, because people have not decided yet | `_UNDECIDED_`  | The open question, the person who decides it, and the handling until it is decided. Do not write a provisional conclusion |
| Decided, but not yet checked                                    | `_TODO_`       | What to check, and with whom                                                                                              |

## 7. Prohibited content

| Prohibited content                                                                                  | Reason                                                                                           |
| --------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| Writing something without a source in the sections of facts                                         | Guesses spread through the documents of the set as facts, and cannot be told apart later         |
| Using a provisional value only in a document, without leaving the missing fact in the ledger        | Each document gets a different provisional value, and they become inconsistent                   |
| Shortening kinds, statuses, or exceptions with “and so on”, or writing “None” without confirming it | What is missing becomes an error in the documents as it is                                       |
| Writing a fact whose handling is to wait for the answer with a provisional value, without waiting   | The documents have to be created again from the scope or flow                                    |
| Combining once-only work and recurring work in one row                                              | The kata to use cannot be chosen, and the migration work gets into the business flow             |
| Writing decisions on policies or design as facts                                                    | There are two authoritative sources, and the ledger cannot keep up with changes in the decisions |
