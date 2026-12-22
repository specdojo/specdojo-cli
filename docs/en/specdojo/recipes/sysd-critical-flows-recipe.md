---
specdojo:
  id: specdojo:sysd-critical-flows-recipe
  type: recipe
  status: draft
  rulebook: specdojo:sysd-critical-flows-rulebook
  sample: specdojo:sysd-critical-flows-sample
  translated_from:
    locale: ja
    source_hash: b475150516932549ecf6609fcf49814f1cc11cd33a38ecc8b7a56014912e01dc
    date: "2026-12-23"
---

# System Design Critical Flows Recipe

This recipe shows how to find the boundaries that cannot be undone and the next step after a failure, and to finish critical flows from which the people in charge of implementation, verification, and operation can return to the same decision.

## 1. How to use this recipe

- From the business flow, take over who loses what on a failure (Why); decide the processing boundary, the saved state that counts as success, and the actions allowed after an interruption (What); and write as far as the policy for consistency, mutual exclusion, retention, and resumption (How). Link the acceptance criteria, verification, and unresolved matters by flow ID (Trace).

## 2. Information to collect

| Item                                      | Information to collect                                                                                   | Where to get it                                            |
| ----------------------------------------- | -------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| Affected people and losses                | On a failure, who has to redo what, and what is left behind                                              | Business flow, project overview                            |
| Boundaries and identifiers                | The internal and external boundaries, and the identification keys of request, acceptance, and completion | System design index, interaction contracts                 |
| Statuses and permissions                  | The meaning of re-execution, cancellation, and approval, and the people who decide on them               | Status transition specification, decision records          |
| Limits and where settings are             | The authoritative sources of the limits and the order of priority                                        | Asking the people in charge of implementation and settings |
| Track record of verification and recovery | The existing tests and recovery procedures, and those not yet in place                                   | Asking the people in charge of tests and of operations     |

## 3. Overall procedure

1. In the overview, decide the entry, the exit, and what is out of scope. This becomes the range in which candidate accidents are compared.
2. In the list, compare the candidate accidents by the loss to users. If there are many candidates, group those that prevent the same accident.
3. In the flow details, place the point at which success is determined first, and then draw the processing, storage locations, and identifiers that lead to it. If that point does not come first, the diagram becomes an explanation of normal processing.
4. For a stop immediately before and immediately after each save point, decide the remaining state and the next step.
5. In observability and operational integration, separate the conditions that machines detect from the responsibilities of the humans who respond.
6. Finally, in the links to related documents, connect the references to the authoritative sources with the ripple effects of changes. Make any missing basis an unresolved matter.

## 4. Writing each section

### 4.1. Overview

Questions:

- From which operation to which business result do you cover, and why did you leave out the normal processing?
- Has any execution record, or information that can identify an individual, slipped into the published version?

Tips:

- When you feel like copying status terms or a description of the affected people, replace them with references to the business flow and the status transition specification.
- If the only basis is a retired document, make the comparison with the current specification an unresolved matter.

### 4.2. Critical flow list

Questions:

- If it is left alone, what breaks and for whom, and if it succeeds, which burden decreases?
- Is that loss heavier than those of the other candidates?

Tips:

- Do not go on to the details yet for a candidate whose affected people, accident, impact, and effect you cannot state in one line.

### 4.3. Flow details

Questions:

- Which record must remain for the flow to be called a success?
- Does a resend after a lost response cause no second side effect? If it cannot be canceled, what is kept, and who reconciles it?

Tips:

- When you separate the party that does the processing from the storage location, and trace the requests and responses that cross the boundary by the same identifier, you find where acceptance and completion are confused.

### 4.4. Observability and operational integration

Questions:

- By which key is the same processing matched inside and outside? At a boundary where the trace cannot be passed, by what do you track it?
- After detection, who stops what, and whom do they consult?

Tips:

- If you use a threshold, look in the authoritative source for where it is measured and when it is assessed. If it is undecided, make it an unresolved matter, and do not write that no notification is needed.

### 4.5. Links to related documents

Questions:

- Which settings, tests, and recovery procedures must be read to reproduce the success conditions?
- Which of the contracts, saved records, and CLI does a change to the flow affect?

Tips:

- Do not copy setting values or test steps; replace them with references to where they are.

## 5. Going deeper

When the content is shallow, look for claims without a counterpart in the following order.

1. For each place that says “retry” or “resume”, check that the result does not change between before acceptance, after acceptance, and after saving.
2. Trace the case where the response is lost at an asynchronous boundary in the diagram, and check that the matching key and the saved record remain on both sides.
3. Give the same ID to two executions, and ask again whether mutual exclusion and duplicate elimination protect against side effects.
4. Trace the references to setting values, and move them to the unresolved matters if the conditions cannot be resolved uniquely.
5. For each success condition, check that it can be passed to the people in charge of verification and operation, and remove explanations that correspond to nothing.

## 6. Good and bad examples

| Viewpoint      | Good example                                                                                                                                          | Bad example                                             |
| -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| Selection      | “A resend after a missing response adds to the double-sale reconciliation that the person minding the shop must do, so it has priority over browsing” | “Complex, so High”                                      |
| Failure        | “If the acceptance result is unknown, reconcile by the same transaction ID and the store copy, confirm that it was not accepted, and then resend”     | “Retry on timeout”                                      |
| Compensation   | Keep the accepted sale, and pass the decision on a return to the shop representative                                                                  | Delete the transaction record if a failure is displayed |
| Responsibility | “Detect the duplicate and stop, and OPS compares the external acceptance with the store copy by transaction ID”                                       | “The runner is in charge”                               |
| Verification   | “In the test of a missing response, check that there is one sale and that awaiting reconciliation is displayed”                                       | “There is a test file, so pass”                         |
| Change         | When the acceptance contract changes, check the reconciliation from old store copies and the recovery procedure                                       | Treat it as complete if it works in the new format      |

## 7. Viewpoints

| Viewpoint           | What to check                                                                                               |
| ------------------- | ----------------------------------------------------------------------------------------------------------- |
| Value and range     | Whether the users and losses to protect correspond to the flows selected                                    |
| Machines and humans | Whether the behavior of machines, the first response by humans, and the contact for inquiries are separated |

## 8. Final checks

- The reasons for selection in the list can be traced to the acceptance criteria in the details.
- Every success path has a record that determines success, and every failure path has a retained state and a next step.
- Tests and recovery procedures that have not been checked are not written as checked.
