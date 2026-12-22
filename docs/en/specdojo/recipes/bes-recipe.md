---
specdojo:
  id: specdojo:bes-recipe
  type: recipe
  status: draft
  rulebook: specdojo:bes-rulebook
  sample: specdojo:bes-sample
  translated_from:
    locale: ja
    source_hash: 4f19187a439c80007c0b7048d487c0606d38fe8df173c20ea57e3c060b1e2f65
    date: "2026-12-23"
---

# Business Event Specification Recipe

This recipe shows how to write a description from which readers can judge whether occurrences with different starting points are the same event, and what is regarded as a fact and at which point in time.

## 1. How to use this recipe

- A business event specification inherits the confusion to prevent (Why) from the list, defines the boundary, point in time, conditions, and data of a single fact (What), and separates the requester from the party that establishes the fact (How). Make the claims traceable through the higher-level list, the status definition, and the data model (Trace).

## 2. Information to collect

| Item                                    | Information to collect                                                                                      | Where to get it                   |
| --------------------------------------- | ----------------------------------------------------------------------------------------------------------- | --------------------------------- |
| Confusion to prevent                    | Who counts or hands off what by mistake                                                                     | Business purpose, users           |
| Corresponding event                     | The corresponding row, and the common scope and terms                                                       | Business event list               |
| Similar occurrences and starting points | Requests, receptions, and post-processing that are easily mistaken for it, and the types of starting points | People in charge of the business  |
| Basis for the decision                  | The status immediately before the event occurs, and the authoritative source for the conditions             | Status definition, business rules |
| Identifying information                 | Information that distinguishes targets, transactions, requests, and executions                              | Data model                        |

## 3. Overall procedure

1. Note the confusion to prevent in one sentence. Without it, the unit of one occurrence cannot be decided.
2. Line up situations in which the event occurs and does not occur, and then write “What happened”.
3. Write in the order of “When it happened”, “Who / what”, “Conditions for occurrence”, and “Factual data”. The boundary in an earlier section becomes the range of the later sections.
4. Turn the situations whose interpretation was divided into confirmation examples.
5. Write the introduction last. Writing it before the boundary is decided makes it a rephrasing of the body.
6. When a list, status definition, or data model that had not been created becomes available, align them following “When a reference does not exist yet” in the rulebook.

## 4. Writing each section

### 4.1. Introduction

Questions:

- Without this definition, who is mistaken? What do they confuse?
- What do readers have to be able to judge for us to say that this definition was usable?

Tips:

- Replace the business purpose and terms with references to the higher-level list instead of copying them.
- If the list has no corresponding row, do not link them by guessing; write that it has not been compared.

### 4.2. What happened

Questions:

- If two items are finalized by the same request, is that one occurrence or two?
- Which business activities have not been judged yet?

Tips:

- If you get stuck at a noun such as “sales processing”, describe the established fact in the past tense.
- Do not make a business activity whose applicability has not been judged yet out of scope.

### 4.3. When it happened

Questions:

- What is the first observation point at which the event can be said to have occurred?
- Is other processing in the same critical section also the same event?

Tips:

- Separate processing being close together from being the same event in business terms.

### 4.4. Who / what

Questions:

- Are the requester and the party that establishes the fact the same?
- Where does the human decision separate from the record by the system?

Tips:

- Ask whether a name refers to a role, a component, or a person in charge. If they are mixed, the meaning changes from section to section.

### 4.5. Conditions for occurrence

Questions:

- Even if everything is the same until just before, what has to be missing for the event not to occur?
- Can applicability to all business activities be judged from the documents currently referenced alone?

Tips:

- Do not copy the decision logic; refer to the business rules, and write only the fact that they were met.

### 4.6. Factual data

Questions:

- What does each item need to distinguish?
- Are you making a count that is known only at the end part of the initial fact?

Tips:

- Before the item names, check the correspondence with the data model by meaning and unit.
- For bulk requests, lining up two of them makes you notice confusion between requests and targets.

## 5. Going deeper

When the content is shallow, look for claims without a counterpart in the following order.

1. Check which confusion in the introduction each boundary prevents, and remove boundaries without a counterpart.
2. Check where in the status definition and business rules each row of the conditions for occurrence is judged.
3. Check the judgment in which each item of the factual data is used, and remove items that are not used.
4. For claims whose basis is not in the range of the references, write only as far as has been confirmed.

## 6. Good and bad examples

| Viewpoint                 | Good example                                                                                | Bad example                           |
| ------------------------- | ------------------------------------------------------------------------------------------- | ------------------------------------- |
| Unit of occurrence        | Even for one transaction with multiple line items, there is one finalization                | Also handle multiple cases            |
| Point of observation      | When finalization is recorded. Completion of printing is post-processing                    | When it ended normally                |
| Conditions for occurrence | When an unfinalized transaction is finalized. It does not occur when the total is displayed | It occurs when the conditions are met |
| Correlation information   | Map the finalization to the line items by transaction number                                | The same execution ID should be fine  |

## 7. Viewpoints

| Viewpoint               | What to check                                                                                                                          |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Business value          | Whether the confusion and the boundary of occurrence correspond                                                                        |
| Handover to engineering | Whether it can be compared with the status definition and data model, and the unconfirmed parts are clear                              |
| Verifiability           | Whether the presence or absence of an occurrence, the number of occurrences, and the correlation can be judged from the same situation |

## 8. Final checks

- The names of parties and the meanings of identifying information do not change between sections.
- Examples in which the event does not occur are not confused with failures of processing after the event has occurred.
- The introduction makes the corresponding event in the higher-level list clear, or states that it has not been compared.
- Documents that do not exist yet are placeholders by ID.
