---
specdojo:
  id: specdojo:bac-recipe
  type: recipe
  status: draft
  rulebook: specdojo:bac-rulebook
  sample: specdojo:bac-sample
  translated_from:
    locale: ja
    source_hash: 8f481903c61891075139df26d6029d27ea967d3e54c45690ec686c00f8d372d4
    date: "2027-01-02"
---

# Business Acceptance Criteria Recipe

This recipe shows how to extract from the business specifications the state that users can accept, and work it out into premises, actions, results, and evidence.

## 1. How to use this recipe

- Business acceptance criteria inherit whose problem is solved (Why) from the higher-level purpose, decide the state in which the business has been accomplished (What), and work backward to the premises and business actions that lead to it (How). Make the expected results traceable by basis, scenario ID, and evidence (Trace).
- Prepare “Information to collect” as notes first, and then write in the order of “Overall procedure”.

## 2. Information to collect

| Item                     | Information to collect                                                                            | Where to get it                                                              |
| ------------------------ | ------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| Users and value          | Whose burden, misjudgments, or missed handoffs are reduced, and which ones                        | Acceptance criteria of the project                                           |
| Boundary of the business | What it starts from, and at which record or handoff it ends                                       | Business process specification                                               |
| Decisions already made   | What has been decided about how to handle shortfalls, rejections, and changes partway through     | Business process specification, business rules                               |
| Premises                 | The required states, inputs, and permissions, and what stops when they are missing                | Business process specification                                               |
| Verifier and evidence    | Who compares what and when to decide pass or fail, and who agrees                                 | Confirmation with the representative of the people in charge of the business |
| Undecided open questions | Situations without the information to decide the expected value, and whether they stop acceptance | Notes taken during confirmation                                              |

## 3. Overall procedure

1. Write the acceptance target and value in the overview first. Until the end of the business is decided, the range of the scenarios cannot be decided.
2. Write one scenario of normal completion. Decide the end state first, and work backward to the start state and the business actions.
3. For each expected result, write who confirms it, when, and in which record.
4. Add situations in which the result changes because of a shortfall, a rejection, a change partway through, or resumption.
5. Move situations whose expected value cannot be decided from the basis to “Notes / future issues”.
6. Finally, revisit the mapping between values and scenario IDs. After writing, it is easier to notice values that nothing confirms.

## 4. Writing each section

### 4.1. Overview

Questions:

- When these acceptance criteria are met, who can proceed with which business activity next?
- Does it take on even the decisions of the neighboring business?

Tips:

- Starting from screen names tends to make the means the acceptance target. Choose one problem, and decide the starting point and the end point first.
- Replace the text of the higher-level purpose and acceptance criteria with references instead of copying it.

### 4.2. Acceptance criteria

Questions:

- When that action is taken under those premises, what changes and what does not?
- Can another person also judge pass or fail from the same evidence?

Tips:

- Asking the people in charge of the business “Who can tell from which record that it has been finalized?” lets you move from a list of operations to observable results.
- For numeric values, state the unit and when to check them.

### 4.3. Notes / future issues

Questions:

- For which scenario is the expected value not finalized, and who needs to decide, by when, for you to resume?
- Does the open question stop the current acceptance, or is it a future extension?

Tips:

- When you feel like filling an expected result with a default value, leave it as an open question.
- For open questions that stop acceptance, ask which path is put on hold for the time being, and write it.
- An acceptance trial that has not been carried out yet is not an unresolved matter. Do not add a marker; write which acceptance test checks it.

## 5. Going deeper

When the content is shallow, look for claims without a counterpart in the following order.

1. Trace the scenarios from the values in the overview, and look for values that are not confirmed and scenarios that are not linked to a basis.
2. Remove the premises of the normal scenario one at a time, and ask whether the business may proceed and whether the result may be finalized.
3. Set up a situation in which an input or a target changes partway through, and check whether the earlier records can be used.
4. Trace the information that the next person in charge receives after a stop, and identify the state and evidence needed to resume.

## 6. Good and bad examples

| Viewpoint         | Good example                                                                                                 | Bad example                                              |
| ----------------- | ------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------- |
| Acceptance target | Even when family members mind the shop, they can record sales and inventory and hand them off                | Create a sales screen                                    |
| Basis             | Confirm with a scenario the handling of missing inputs that the business specifications have decided         | The writer decides the default value for a missing input |
| Operation         | The family user representative finalizes the sale                                                            | List buttons and screen transitions                      |
| Stop              | Do not finalize the sale, and pass the missing information to the person in charge                           | Display an error                                         |
| Assessment        | Confirm by comparison that inventory goes down from 5 to 3 after a sale of quantity 2 is finalized           | Inventory is correct                                     |
| Undecided         | Whether to continue sales when recording is impossible is unresolved, and acceptance of that path is on hold | Exceptions will be added later                           |

## 7. Viewpoints

| Viewpoint               | What to check                                                                                         |
| ----------------------- | ----------------------------------------------------------------------------------------------------- |
| Business value          | Whether the necessity of each scenario can be explained from the problems of the users                |
| Exceptions and handoff  | Whether the decision to stop can be distinguished from the actions of the next person in charge       |
| Responsibility boundary | Whether new decision rules or implementation methods are being decided inside the acceptance criteria |

## 8. Final checks

- Each value in the overview is confirmed by a scenario ID, and each scenario can be traced to a basis.
- Undecided values are not mixed into finalized expected results, and who decides and when are added to undecided and provisional matters.
- The state in which the criteria can be agreed on is distinguished from a track record of having tried and passed acceptance.
