---
specdojo:
  id: specdojo:document-set-guide
  type: guide
  status: draft
  translated_from:
    locale: ja
    source_hash: e4b10e9599cfc7b91e5952c413f78333c5a6ad0d33a8a91dc475e7b65641a473
    date: "2026-12-25"
---

# Document Set Guide

This guide shows the standard way to proceed when you create connected documents together for one subject, from the phase of collecting facts to the phase in which a person reads the documents through and they are corrected. You do not need this way of proceeding when you create only one document.

**Audience**

- People who create two or more connected documents, such as an overview, scope, business flow, and business rules, and orchestrators

**What you will learn from this document**

- The input, output, person who decides, and mechanism to use for each of the 8 phases
- How to choose between the minimum configuration (a few documents) and the configuration for systematic management (17 documents)
- How to proceed with a schedule, and how to proceed only with todos in the register
- The phase to go back to after corrections, and the guideline for ending the cycles

**What to read next**

- For how to write the ledger created in the first phase, see the [[specdojo:prj-fact-ledger-rulebook|Fact Ledger Rulebook]].
- For filing and completing register items, see the [[specdojo:register-operation-guide|Register Operation Guide]].
- For the design when you create the documents with a schedule, see the [[specdojo:schedule-design-guide|Schedule Design Guide]].

## 1. Overall phases

Proceed through the phases in the following order. You sometimes go back to an earlier phase (see `Correct and end the cycles`).

```mermaid
flowchart LR
  A["1. Collect facts"] --> B["2. Choose the documents to create"] --> C["3. Decide the order"] --> D["4. Create one document at a time"]
  D --> E["5. Check between<br/>the documents"] --> F["6. Grade"] --> G["7. A person who knows the business<br/>reads the set through"]
  G -->|There is something to correct| H["8. Correct"]
  G -->|The guideline is met| Z["End"]
  H -->|To the phase with the cause| A
```

| Phase                                                    | Input                                                                         | Output                                                                                                                      | Person who decides                                                                                                                                | Mechanism to use                                                                              |
| -------------------------------------------------------- | ----------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| 1. Collect facts                                         | What people say, existing documents, the implementation, and the actual thing | The fact ledger, and a `question` for the missing facts                                                                     | A person who knows the business confirms the facts. The person who has the answer answers a `question`                                            | The kata `prj-fact-ledger`, and `register add --type question`                                |
| 2. Choose the documents to create                        | The fact ledger                                                               | The list of documents to create, and the reasons for the documents not created                                              | The person who made the request. The orchestrator proposes a draft                                                                                | `Choose the documents to create` in this guide. With a schedule, `approach: catalog-planning` |
| 3. Decide the order                                      | The list of documents, and the dependencies between the documents             | The specification of what precedes each document                                                                            | The person who made the request. The orchestrator proposes a draft                                                                                | With todos, `depends_on` of the item. With a schedule, `approach: strategy-planning`          |
| 4. Create one document at a time                         | The ledger, the kata, and the documents created earlier                       | The document (`draft`), and the remaining markers such as `_ASSUMPTION_`                                                    | An agent writes it, and the person who made the request checks it                                                                                 | `exec run`. `approach` is, for example, `draft` or `fully-guided`                             |
| 5. Check between the documents                           | All the documents created, and the ledger                                     | The condition table, the corrected documents and ledger, the record of inconsistencies, and the candidates for a `question` | An agent different from the agent that wrote the documents for what is determined by a basis, and a person who knows the business for what is not | `approach: cross-deliverable-check`                                                           |
| 6. Grade                                                 | The documents whose inconsistencies were corrected                            | The verdict, score, and findings of each document                                                                           | The person who made the request compares each finding with the body and decides whether to accept it                                              | `grade run`                                                                                   |
| 7. A person who knows the business reads the set through | The set, the grading results, and the remaining markers and `question` items  | A list of what differs from the actual business, unnecessary documents, and missing documents                               | A person who knows the business                                                                                                                   | The documentation site or the source files. Leave what was found in the register              |
| 8. Correct                                               | The inconsistencies, findings, and differences that came out of 5 to 7        | The corrected documents and ledger, and the record of the reasons for not correcting                                        | The person who made the request decides whether to continue or end                                                                                | Re-execution of the original todo, or a new todo. For refinement, `approach: fully-guided`    |

`approach` (ryu) refers only to how to proceed with one task. There is no `approach` that selects all 8 phases in this table. For how to choose the value, see the [[specdojo:ryu-guide|Ryu Guide]].

## 2. Key points of each phase

### 2.1. Collect facts

Create the ledger before the first document. Kata alone do not fill in the scale of the business, the flow of money, the deadlines, or the data that neighboring systems hold, and if you create the documents with these still missing, guesses spread through the set.

Do not fill in missing facts by guessing; leave them in the ledger. Decide whether to raise a `question` and wait for the answer, or whether you may proceed with a provisional value, by `Handling of missing facts` in the [[specdojo:prj-fact-ledger-rulebook|Fact Ledger Rulebook]]. Even when there is a fact whose answer you are waiting for, you can proceed with the documents that it does not affect.

The completed example of the ledger is the [[specdojo:kinuya-accounting-prj-fact-ledger-sample|fact ledger of the Kinuya Accounting Bridge]].

### 2.2. Choose the documents to create

**You do not need to create documents for all kata.** The end-to-end completed example “Kinuya Accounting” has 17 documents, but this is an example for systematic management. Even for the same subject, you can start with the configuration on the left in the following table.

The minimum configuration uses the same 5 kata as `The starter kata set` in the [[specdojo:civic-tech-starter-guide|Civic Tech Starter Guide]]. It starts from 4 documents, and also uses the register. To manage the documents with a deliverable catalog, you can create a catalog of the same set with `catalog scaffold --size small`. Business rules need names to be decided, so add them with the commands shown on the screen.

| What to keep                           | Minimum configuration (4 documents and the register)                                                                                                                                       | Configuration for systematic management (17 documents)                                                                                                                                                                                                                                                                                 |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Purpose and benefits                   | [[specdojo:kinuya-accounting-prj-overview-sample\|Overview]]                                                                                                                               | [[specdojo:kinuya-accounting-prj-overview-sample\|Overview]], and [[specdojo:kinuya-accounting-prj-success-criteria-and-acceptance-criteria-sample\|success criteria and acceptance criteria]]                                                                                                                                         |
| Issues and the policy for solving them | Issues and solution approach (*)                                                                                                                                                           | Write them in the background and basic approach of the overview                                                                                                                                                                                                                                                                        |
| Scope                                  | Write it in “What we want to achieve” in the overview                                                                                                                                      | [[specdojo:kinuya-accounting-prj-scope-sample\|Scope]]                                                                                                                                                                                                                                                                                 |
| Work done with the system              | System function list (*)                                                                                                                                                                   | The [[specdojo:kinuya-accounting-cdfd-overview-sample\|overall view]] and the [[specdojo:kinuya-accounting-cdfd-bridge-sample\|bridge]] of the CDFD                                                                                                                                                                                    |
| Business rules                         | From 1 business rule. Example: [[specdojo:kinuya-accounting-br-journal-mapping-sample\|conversion to journal entries]]. Add rules in order from those that cause trouble if they are wrong | 3 business rules: [[specdojo:kinuya-accounting-br-journal-mapping-sample\|conversion to journal entries]], [[specdojo:kinuya-accounting-br-monthly-import-content-sample\|journal entries to include in the import]], and [[specdojo:kinuya-accounting-br-receivable-check-sample\|reconciliation of the outstanding credit balances]] |
| Procedures and events                  | Not created                                                                                                                                                                                | 3 business processes (example: [[specdojo:kinuya-accounting-bps-monthly-journal-file-sample\|monthly journal file]]) and 3 business events (example: [[specdojo:kinuya-accounting-bes-journal-file-issued-sample\|finalization of the journal file]])                                                                                  |
| Once-only migration                    | Make it a todo in the register                                                                                                                                                             | [[specdojo:kinuya-accounting-mip-index-sample\|Migration plan]], and [[specdojo:kinuya-accounting-dmd-opening-balance-sample\|data migration design]]                                                                                                                                                                                  |
| Confirmation of acceptance             | Write it in the done criteria of the todo                                                                                                                                                  | [[specdojo:kinuya-accounting-bac-sample\|Business acceptance criteria]]                                                                                                                                                                                                                                                                |
| Decisions, questions, and things to do | Register                                                                                                                                                                                   | Register (not counted in the 17 documents)                                                                                                                                                                                                                                                                                             |
| Guideline for choosing                 | You start with one or a few people. You can ask the people involved directly. You first want to avoid losing the reasons and the rules                                                     | Several people in charge or outside parties are involved. It concerns money, contracts, or laws and regulations, and the procedures and the pass/fail results need to be shown later. Recurring work and a migration proceed in parallel                                                                                               |

(*) The completed example of accounting does not have these documents. For how to write them, refer to the examples of sales management of the same Kinuya ([[specdojo:prj-issues-and-approach-sample|Issues and Solution Approach]] and [[specdojo:sf-index-sample|System Function List]]).

In both configurations, the fact ledger is an input to the set, so it is not included in the count. When all the necessary facts are in existing documents, the ledger can also be omitted.

When you expand from the minimum configuration, add documents one by one only where a problem has occurred. 17 documents is not a target number.

| Problem that occurred                                                                                                    | Document to add                           |
| ------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------- |
| A disagreement of the kind “Are we doing that too?” arose                                                                | Scope                                     |
| You now have to explain to people outside what has to be achieved for success                                            | Success criteria and acceptance criteria  |
| The number of places that work and data are passed to increased, and the overall flow can no longer be seen              | CDFD                                      |
| The procedure spans several people or stages, and cannot be conveyed with a table of rules alone                         | Business processes, and business events   |
| There is data to move from the current mechanism, or a deadline for the switchover and a way to go back                  | Migration plan, and data migration design |
| It became necessary to decide with the people concerned, before building, the conditions for judging that it can be used | Business acceptance criteria              |

For guidelines on adding other kata, see `When to add other kata` in the [[specdojo:civic-tech-starter-guide|Civic Tech Starter Guide]]. The list of the types of documents is in the [[specdojo:deliverables-reference|Deliverables Reference]].

### 2.3. Decide the order

Create the documents that serve as a basis first. In many cases, the order is the overview, the scope, the business flow, the business rules and procedures, and the acceptance criteria. For the minimum configuration, the order is the overview, the issues and solution approach, the system function list, and the business rules. Documents that do not use each other as a basis can be created in parallel.

### 2.4. Create one document at a time

Create one document in one task. Pass the ledger and the documents created earlier as inputs, and when you want to write something that is not in the ledger, add it to the ledger first.

### 2.5. Check between the documents

Before the grading, cross-check the set in the following order. The detailed steps are in the template that you can open from `cross-deliverable-check` in the [[specdojo:approach-reference|approach Reference]].

1. Read the set through.
2. Create the condition table. Take “Kinds and statuses of items” and “Conditions and exceptions” in the ledger, the common conditions and the conditions of each transition in the status definition, and the conditions in the rule documents, row by row in this order, and write where each one appears in the documents that use it and, if it does not appear, the reason it need not appear.
3. Check the kinds, statuses, conditions, terms, scope of business operations, locations, and agreement with the ledger.
4. Correct the inconsistencies that have a basis. Do not correct those that have no basis; leave them as candidates for a `question`. A person decides whether to file the candidates.

**Entrust it to an agent different from the agent that wrote the documents.** This is because the agent that wrote them tends to read a condition it did not write as if it had written it. Do not cross-check in a continuation of the run that wrote the documents; specify another agent on the roster and start a new run. When only one agent is available, use a new run that does not take over the conversation in which the documents were written, and leave in the item that the same agent did it.

**Correct the ledger in this phase if the following conditions are met.** You do not need to start again from phase 1.

- The ledger is included in the targets of the cross-check. When there is a ledger, include it in the targets from the beginning.
- What is missing or wrong can be confirmed with a source that can be written in the ledger.
- The correction does not change which documents to create, the scope of business operations, or the business flow.

In this case, correct the ledger first, and then the documents that use that fact. If even one condition is not met, do not correct the ledger in this phase, and decide whether to go back to phase 1 according to `Correct and end the cycles`.

Do not omit this phase even for a set without a ledger. Take the kinds, statuses, conditions, and exceptions one by one from the documents used as the basis and the rules, and create the same condition table. However, a condition that is not in the documents used as the basis either cannot be found, so make up for it in the next read-through.

### 2.6. Grade

Grading is the phase for looking at the quality of each document. It is hard for it to find whether the scope is correct as the business of the subject, or whether the document is needed in the first place, so do not skip the next phase even if the scores are high.

Compare the findings with the body before correcting. This is because some findings have their answer in the body, and some have already been corrected. For findings you do not accept, leave the reason in the register item. For how to evaluate again when you suspect that previous findings are being carried along, see `Handling of previous findings` in the [[specdojo:command-reference-grade|CLI Command Reference (grade)]].

### 2.7. A person who knows the business reads the set through

One person reads the set from beginning to end in one go. Look at the following rather than at the details of the text.

- Whether there is anything that differs from the actual business, or any missing work or party.
- Whether the reasons for being out of scope agree with the data that the neighboring systems actually hold.
- Whether there is an unnecessary document, or content that should be placed in a different document. Example: a once-only migration is included in the flow of the monthly work.

You do not need to wait until the grading scores stop rising. The earlier a difference in the scope is found, the less has to be created again.

## 3. Choose how to proceed

Choose, by the size of the set, whether to proceed only with todos in the register or to use a schedule. The phases are the same, and only the mechanism to use changes.

| Phase                                                    | How to proceed only with todos                                                                                                                                                                    | How to proceed with a schedule                                                                                                                                             |
| -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Suitable work                                            | A few documents. The order can be followed by hand                                                                                                                                                | There are many documents. Dependencies and parallel work increase, and you want to track creation, review, and finalization for each document                              |
| 1. Collect facts                                         | A todo to create the ledger                                                                                                                                                                       | File the epic of the track, and finish the child todo that creates the ledger first                                                                                        |
| 2. Choose the documents to create                        | Write the chosen documents and the reasons in the first todo or in a decision                                                                                                                     | Create the deliverable catalog with a child todo (`catalog-planning`)                                                                                                      |
| 3. Decide the order                                      | Write the preceding items in `depends_on` of the todo. The items that follow do not run until the preceding items are closed                                                                      | Create the strategy with a child todo (`strategy-planning`), and expand it with `schedule build`                                                                           |
| 4. Create one document at a time                         | Run the todo of each document with `exec run --register`                                                                                                                                          | Run them in the order of the dependencies with `exec run --auto --track <track>`                                                                                           |
| 5. Check between the documents                           | After the documents are all present, file a todo of `cross-deliverable-check` with the ledger included in the targets, and run it with another agent specified with `--executor-by` of `exec run` | Write it in `cross_deliverable_passes` of the strategy, and specify another agent with `agent`. It is not included automatically, so a person adds it before the expansion |
| 6. Grade                                                 | Run `grade run`                                                                                                                                                                                   | The documents are graded automatically before the review tasks                                                                                                             |
| 7. A person who knows the business reads the set through | Leave the cross-check todo in `review`, and close it after you finish reading                                                                                                                     | There is no dedicated task. A person reads the set through before finalizing (`finalize`)                                                                                  |
| 8. Correct                                               | Re-execute the original todo, or file a new todo                                                                                                                                                  | File a todo as an unplanned correction                                                                                                                                     |

- If todos increase and it becomes hard to see the whole, you may also just group them into an epic without using a schedule (`Managing the work of a track with an epic and child todos` in the [[specdojo:register-operation-guide|Register Operation Guide]]).
- For the operations for expanding from an epic to a catalog, strategy, and schedule, see `Advanced: from an epic to a schedule` in the [[specdojo:quick-start-guide|Quick Start Guide]].
- For how to add the cross-check phase to the strategy, see `Serial pass across a group of deliverables` in the [[specdojo:schedule-design-guide|Schedule Design Guide]].

### 3.1. Example of proceeding only with todos

This is a dialogue for starting with the minimum configuration.

```chat
You: From next year, I will move the accounting of my shop to a cloud accounting service. I want to create the necessary documents together. The completed example had 17 documents. Do I need all of them?

Orchestrator: You do not need all of them. If you proceed alone, you can start with 4 documents: the overview, the issues and solution approach, the system function list, and 1 business rule.
  Before that, I will create the fact ledger. First, please tell me the following.
  - The scale of the shop, and the kinds of money coming in and going out
  - By when, and why, you will move it
  - What remains in the current sales records, and what does not

You: Sales are in cash and on credit. My tax accountant retires in June, so I will use new books from January 1. Payments for purchases are not in the sales records.

Orchestrator: I will file PJR-AB12, the todo to create the ledger, and the todos for the 4 documents, so that they are executed in order from the ledger. When you check and close them one by one, I will execute the next one. When the 4 documents are all present, I will also file a todo to cross-check them. May I file these 5 items first?

You: Yes, please.

Orchestrator: The ledger is ready. There are 2 missing facts.
  - Tax category: the content of the business rule will change, so I will raise it as a `question` and wait for the tax accountant's answer.
  - The upper limit of the cash difference that can be accepted without checking: it is only a guideline value, so I will proceed provisionally with 1,000 yen.
  The overview is not affected by the tax category, so may I create it first?

You: Please go ahead.

You: I have checked the fourth document too. Please close it and start the cross-check.

Orchestrator: The set was cross-checked by an agent different from the agent that wrote the documents. I corrected 2 inconsistencies, and left 1 as a candidate for a `question` because it has no basis. Please read the set through once, either before or after the grading.
```

The commands that the orchestrator uses are as follows. The IDs, owners, and paths are examples. When you create a new document in a project without a deliverable catalog, specify the location and the rulebook.

```bash
# Create the ledger
npx specdojo register add --project prj-0001 --type todo --title "Create the fact ledger for the accounting migration" \
  --owner BA --approach draft --target prj-0001:prj-fact-ledger \
  --target-path docs/ja/projects/prj-0001/020-project-definition/prj-fact-ledger.md \
  --target-rulebook specdojo:prj-fact-ledger-rulebook
npx specdojo exec run --project prj-0001 --register PJR-AB12 --worktree

# Cross-check when the documents are all present (the example has only the ledger and 2 documents; in practice, list all the documents created with --target)
npx specdojo register add --project prj-0001 --type todo --title "Cross-check the accounting documents" \
  --owner ARC --approach cross-deliverable-check --target prj-0001:prj-fact-ledger \
  --target prj-0001:prj-overview --target prj-0001:prj-issues-and-approach
# Specify, by its name on the roster, an agent different from the agent that wrote the documents
npx specdojo exec run --project prj-0001 --register PJR-AB17 --worktree --executor-by <agent>

# Grade after the cross-check (the catalog_path setting is needed in the project)
npx specdojo grade run --target deliverable --project prj-0001 --run-id accounting-1 \
  --path docs/ja/projects/prj-0001/020-project-definition/prj-overview.md \
  --path docs/ja/projects/prj-0001/020-project-definition/prj-issues-and-approach.md
```

In a small project in which `catalog_path` is not set, omit the grading, and check with the cross-check and the read-through by a person.

## 4. Correct and end the cycles

### 4.1. The phase to go back to

Do not correct only the documents; go back to the phase that has the cause. Create again only the affected documents downstream of the phase you went back to.

| What was found                                                                                                                         | Phase to go back to                  | What to correct                                                                       |
| -------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------ | ------------------------------------------------------------------------------------- |
| Something missing or wrong in the ledger meets the conditions in `Check between the documents` for correcting the ledger in that phase | Do not go back. Correct it within 5. | Correct the ledger first, and then the documents that use that fact                   |
| Other than the above, a fact is different or missing. The answer to a `question` came                                                  | 1. Collect facts                     | Correct the ledger first, and then the documents that use that fact                   |
| There is an unnecessary document, there is a missing document, or the location is wrong                                                | 2. Choose the documents to create    | The list of documents. Also correct the documents that refer to a document you remove |
| A document that serves as a basis was created later, and does not agree with an earlier document                                       | 3. Decide the order                  | The specification of what precedes, and the document created earlier                  |
| Something missing or hard to understand within one document, or a finding that the body shows to be correct                            | 4. Create one document at a time     | That document                                                                         |
| Documents are inconsistent with each other                                                                                             | 5. Check between the documents       | Align them with the side that has a basis                                             |

Whichever phase you go back to, run the cross-check once more after correcting, and grade the changed documents again. This is because a correction sometimes creates a new inconsistency with another document. If the same kind of error continues even when the subject changes, consider revising the kata rather than the documents (`How to maintain kata` in the [[specdojo:ryu-guide|Ryu Guide]]).

### 4.2. Guideline for ending

Do not decide the end by scores alone. When the following are all in place, the person who made the request decides whether to end.

- A person who knows the business has read the set through, and no difference from the business remains.
- In the cross-check after the last correction, no inconsistency remains that has a basis and can be corrected.
- No `blocker` or `major` of the grading remains. For those that are left, there is a reason why it was decided, after comparing them with the body, not to accept them.
- The facts whose answers you are waiting for remain in both the `question` and the markers in the documents, and it is clear what will change in which document.

When the number of case distinctions increases with each correction and new inconsistencies keep appearing, reconsider, before repeating more cycles, whether the scope or the number of documents can be reduced. Do not continue only because the average score rises a little.

For the conditions for finalizing the finished documents as `ready`, see `Conditions for making a deliverable ready` in the [[specdojo:review-guide|Review Guide]].
