---
specdojo:
  id: specdojo:stsd-recipe
  type: recipe
  status: draft
  rulebook: specdojo:stsd-rulebook
  sample: specdojo:stsd-sample
  translated_from:
    locale: ja
    source_hash: 160fa7afdb1133c3b51c47fe344a7227c599b4e5dbfd7734efde7fe48ea13f99
    date: "2026-12-23"
---

# Status Definition (STSD) Recipe

This recipe shows how to work from the reason for wanting to align decisions by status to content that can explain the statuses and transitions of one business target.

## 1. How to use this recipe

- STSD inherits in “Purpose” the business problem for which decisions should be aligned by status (Why), defines the statuses and transitions of one target (What) in “Status list” and “Status transitions”, and shows how the current status is determined, and the conditions and decision makers of the transitions (How), in “Determining the status” and the transition tables. Status values and transition IDs make it possible to trace the same status and transition from the diagrams, the transition tables, related documents, and review findings (Trace). Leave implementation conditional expressions and operation steps to the subsequent design.
- Before you start, summarize each item in “Information to collect” in short notes. If you cannot settle on one target, or cannot answer which decisions are made by status, go back to the interviews before you start writing.
- Write the body in the order of “Overall procedure”, and in each section decide whether to move on by whether you could answer the questions in “Writing each section”. Do not fill in unanswered questions by guessing; move them to “Unresolved matters”.
- When the statuses and transitions do not connect, or the condition of a branch cannot be judged, use “Going deeper” to find the status or transition that is the cause, and go back to the relevant section to correct it.
- After writing, check the boundaries of the purpose, the business, the tests, and the delegation with “Viewpoints”, and submit the document only after all the items in “Final checks” are satisfied.

## 2. Information to collect

| Item                                         | Information to collect                                                                                                               | Where to get it                                      |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------- |
| Target and business boundary                 | One target that has statuses, the business activity in which status changes start, and the business activities that are out of scope | Related CDFDs, person in charge of business analysis |
| Decisions made by status                     | Who looks at the status, and what they decide to do next                                                                             | Interviews with the people in charge on site         |
| Candidate statuses                           | The names and common names people on site use to answer “What status is it in now?”, and the facts by which they judge so            | Interviews with the people in charge on site         |
| Status change events                         | Who did what, or what happened, when the status changes                                                                              | Related CDFDs, people in charge on site              |
| Where it is managed and authoritative source | The record used to check the current status, and the lists and aggregations derived from it                                          | The actual account books, ledgers, and records       |
| Handling of old records                      | Whether there are records with old status values or old events, or records without a status                                          | Existing records, person in charge of migration      |

## 3. Overall procedure

1. Decide on one target, and write “Purpose” and “Scope of application”. Until the target is decided, the level of detail of the candidate statuses and whether an end point is needed cannot be decided.
2. Ask about candidate statuses and status change events at the same time, merge candidates with the same meaning or the same condition that must hold, and draft “Status list” provisionally. If you collect names and events separately, statuses that do not connect remain.
3. In “Determining the status”, write the authoritative record and the rules that determine a single current status. Places where the conditions that must hold alone lead to different judgments are found here.
4. In “Status transitions”, make the diagram of the normal path and the transition table directly below it, and then add the exception branches and the returns. Drawing the normal path first shows from which status each exception departs.
5. Look for statuses that cannot be reached, statuses without an exit, and statuses that cannot be distinguished in the diagram, and go back to “Status list” to correct them.
6. Compare the status names and event names with the related documents, and place only the remaining open questions in “Unresolved matters”.
7. Write the opening sentence directly below the H1 last. If you write it after the target and the end state are decided, it does not rephrase the body.

## 4. Writing each section

### 4.1. Opening sentence and purpose

Questions:

- What about the target does the status manage (such as its progress, or whether it can be used)?
- Who looks at the status, and for which business activity do they decide whether it is needed?

Tips:

- Asking “If the statuses are not distinguished, which decisions are not aligned?” brings out what is managed and the decisions at once.
- Do not copy the background written in the higher-level overview or CDFD; replace it with a reference.

### 4.2. Scope of application

Questions:

- From which start event, and up to which business activity, are status changes covered?
- After completion or cancellation, does the management of the status continue, for sending back or for updating the record?

Tips:

- Asking “Is it ever returned after it is completed?” decides whether to place an end point. Merely keeping the record is not a reason to continue.

### 4.3. Determining the status

Questions:

- Which record is the authoritative source for checking the current status, and which is a derived list?
- How are records with old status values, or without a status, read?

Tips:

- Have two people judge the records of the same target separately, and check whether they arrive at the same status. Add an order or a priority where their judgments differ.
- Do not assume a reinterpretation or an initial value without a basis; move it to the unresolved matters.

### 4.4. Status list

Questions:

- When the target enters the status, whose decisions or accountability change?
- By which fact can it be distinguished from the neighboring statuses?

Tips:

- When you want to make mere waiting for processing a status, check whether the decisions or responsibilities change; if they do not, include it in the preceding status.
- If two candidates can hold at the same time, merge them, or write their priority in “Determining the status”.

### 4.5. Status transitions

Questions:

- Where does an exception path go: to a return, to an end, or to a decision by a person?
- Can the condition of a branch be decided as yes / no from a record or a decision?

Tips:

- In the notes, write only the basis that cannot be read from the diagram, such as the decision maker, the evidence, and the handling of exceptions.
- Do not copy content for which a higher-level deliverable such as an operation guide is the authoritative source, such as approvers and common conditions; replace it with a reference.

### 4.6. Unresolved matters

Questions:

- Which exception statuses, conditions, terms, and responsibility boundaries are not decided?
- Until they are decided, which transitions are handled, and how?

Tips:

- Do not stop at “to be considered in the future”; ask for and write the affected status or transition ID and the handling until it is decided.

## 5. Going deeper

When the content is shallow, look for claims without a counterpart in the following order.

1. For each status, trace backward: “What comes just before it?” and “What has to happen to enter this status?”. Look for statuses without an entrance.
2. For each status, trace forward: “What does it proceed to next?” and “What happens when it cannot proceed?”. Look for statuses whose exit you cannot explain.
3. For the arrows that branch from the same event, reverse the conditions one at a time, and look for overlaps and gaps.
4. Check which decision in “Purpose” each status is used for, and merge statuses that are not used.
5. Go through the processes that change statuses in the related CDFDs one by one, and look for processes without a corresponding transition.

## 6. Good and bad examples

| Viewpoint              | Good example                                                                                                                      | Bad example                                                  |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| Target                 | Covers a product from receipt to sale or return in one document                                                                   | Mixes the statuses of products and orders in the same list   |
| Branch                 | Makes a pass, and a quantity difference or poor quality, separate conditions                                                      | Success / anything else                                      |
| Waiting for processing | Makes waiting for inspection an independent status, because the inspector is responsible for deciding whether to accept the goods | Makes the “processing” display of a screen a status as it is |
| Notes                  | Makes the shop representative the decision maker for returns, and leaves the reason for the return in the purchase record         | Describes the same path as the diagram in order in sentences |

## 7. Viewpoints

| Viewpoint                       | What to check                                                                                                                                                    |
| ------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Correspondence with the purpose | Whether each status and transition can be tied to a decision written in “Purpose”: who makes it, and which decision it is                                        |
| Business validity               | Whether it represents the decisions and exceptions on site, and can explain the target from its start to its end state                                           |
| Testability                     | Whether status transition tests can be built from the initial, normal, exception, and end-state paths and the branch conditions                                  |
| Delegation boundary             | Whether implementation conditional expressions, screen operations, and detailed APIs are left to the subsequent design, and the document does not write too much |

## 8. Final checks

- Each status is used for one of the decisions written in “Purpose”.
- For each exception path, you can explain where it goes: to a return, to an end, or to a decision by a person.
- The branch conditions do not use words that cannot be judged, such as “appropriate” or “no problem”.
- Each unresolved matter has the affected status or transition ID and the handling until it is decided.
