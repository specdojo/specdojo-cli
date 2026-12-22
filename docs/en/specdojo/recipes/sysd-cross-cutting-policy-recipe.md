---
specdojo:
  id: specdojo:sysd-cross-cutting-policy-recipe
  type: recipe
  status: draft
  rulebook: specdojo:sysd-cross-cutting-policy-rulebook
  sample: specdojo:sysd-cross-cutting-policy-sample
  translated_from:
    locale: ja
    source_hash: d8e552dfc4b5b694607b6482d22b8dde90ed4a08981a16aa1fe486ac9251dc89
    date: "2026-12-23"
---

# System Design Cross-Cutting Policy Recipe

This recipe shows how to start from failures and recovery that span several areas, and turn an enumeration of general conventions into constraints that can be used for decisions in the target system.

## 1. How to use this recipe

- The cross-cutting policy takes over the troubles of users and maintainers (Why) from the design index and the higher-level value, defines the invariants that prevent them and the boundary of application (What), and decides the entry point for verification and the conditions for returning from an exception (How). Make each constraint traceable to its verification result and authoritative source by Rule ID (Trace).
- Prepare “Information to collect” as notes first, then write in the order of “Overall procedure”.

## 2. Information to collect

| Item                  | Information to collect                                                                                                              | Where to get it                                       |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| Troubles              | Who cannot take over what, and which failure increases cost and workload                                                            | Higher-level value and issues, failure records        |
| Execution paths       | Which of the CLI, APIs, jobs, generation, external processes, and storage locations have constraints in common                      | System design index                                   |
| Authoritative sources | The settings, schemas, and references that determine values and structures, and the existing verification commands and target cases | Asking the implementer, the repository                |
| Intermediate states   | What remains in the external state, files, and usage quota at a timeout, a missing response, or an integration failure              | Asking the implementer, results of failure injection  |
| Observation           | Who identifies the target execution from which evidence, and decides on stopping and recovery                                       | Asking the people in charge of operation, actual logs |
| Gaps                  | Limits, orders of priority, and notification destinations for which the authoritative sources have no value                         | Notes from the process of checking                    |

## 3. Overall procedure

1. Write the overview first, and decide the target execution paths and what is out of scope. Until the boundary is decided, you cannot assess whether rules are missing.
2. Trace representative failures partway through one by one, and write the details of each rule. If you start from the list, an explanation of the implementation is easily passed off as a rule.
3. After the details are ready, group the constraints that prevent the same failure, and create the rule list.
4. Separate only approved deviations as exceptions, and do not mix them with unapproved nonconformities.
5. From one rule change, trace the implementation, schemas, generated files, and regression targets, and write the related navigation links.
6. Finally, separate the values that cannot be checked and the pending decisions as unresolved matters, and write which Rule's acceptance they block.

## 4. Writing each section

### 4.1. Overview

Questions:

- Without a common rule, who repeats the same investigation and recovery?
- When things such as safe saving and speed conflict, which is protected first?

Tips:

- Even without an HTTP API or a database, the same responsibilities remain in CLI errors and in the intermediate states of saving files. Do not make the absence of a technology the reason for putting an area out of scope.
- When you feel like copying the higher-level value or background, replace it with a reference to the higher-level deliverable.

### 4.2. Rule list

Questions:

- Which rules cannot be checked unless a setting or contract is decided first?
- When the summary and the requirement level are read together, is the intent not reversed?

Tips:

- Line up the execution paths in the structure, and look for areas without a rule that is effective on every path.
- Ask separately about the fact that a rule is written and about the evidence that it is implemented. If they have not been compared, write that they have not been compared.

### 4.3. Details of each rule

Questions:

- With the same input and premises, are the next behavior and pass or fail determined uniquely?
- Can the verification command be executed in that repository, and does it reach the target case?

Tips:

- Trace one failure partway through in the order of retry, timeout, conflicting settings, and missing logs, and put the answers into the description of the boundary of application and the verification.
- Do not copy limits, setting keys, or syntax; replace them with references to the authoritative sources. Do not fill in unknown values by guessing; ask the implementer.

### 4.4. Exceptions

Questions:

- Is it a deviation that was temporarily allowed, a problem that has already occurred, or a concern about the future?
- When the deadline comes, by which verification do you decide that it has returned to the normal rule?

Tips:

- When you are asked for permission with a broad condition such as “in an emergency”, ask again specifically for the target Rule and the deadline.

### 4.5. Related navigation links

Questions:

- What does the reader decide with that reference?
- When a schema is changed, what happens to old records, generated files, and users of the CLI?

Tips:

- Call the same document by the same name in headings, tables, and body text. An abbreviation alone cannot identify the reference.
- If a reference has not been created, write that it has not been created, and do not treat it as if it had been.

### 4.6. Unresolved matters and publication conditions

Questions:

- Is it an unknown fact, a pending decision, or an assumption?
- While it is not resolved, which Rule's acceptance is blocked?

Tips:

- Use _TODO_ for unknowns, _UNDECIDED_ for pending decisions, and _ASSUMPTION_ for assumptions.
- Do not count a work ID that has not been issued as evidence that it has been.

## 5. Going deeper

When the content is shallow, look for claims without a counterpart in the following order.

1. Check which trouble in the overview each Rule prevents, and remove explanations of the implementation that correspond to none.
2. Trace a re-execution of the same failure and a separate parallel execution, and look for places where identification, prevention of duplication, the time limit, stopping, or observation breaks off.
3. Look for an Enforcement that has only a means, and cannot explain the constraint it supports or the failure it prevents.
4. Check the authoritative source of the place where it breaks off, and if there is no basis, move it to the unresolved matters instead of hiding the hole with a fixed value.

## 6. Good and bad examples

| Viewpoint             | Good example                                                                                                                            | Bad example                                                  |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| Scope                 | “There is no API, but the failure records of the CLI are made common so that the target to resume can be chosen”                        | “There is no API, so errors and monitoring are out of scope” |
| Idempotency           | Distinguish the same logical processing from an attempt, and resume after comparing what was saved and accepted                         | Treat it as safe because it writes to the same file name     |
| Time control          | On reaching the limit, keep the partial output and stop, and resume after comparing the acceptance result                               | “Execute again on a timeout”                                 |
| Settings              | Give conflicting specifications for the same item, and check the order of priority in the authoritative source and when it takes effect | Guess that the CLI has priority for every item               |
| Implementation status | “Not compared; check by failure injection after the settings are decided”                                                               | Treat it as implemented because the rule is written          |

## 7. Viewpoints

| Viewpoint                       | What to check                                                                                                                             |
| ------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Correspondence with the purpose | Whether each Rule is connected to a trouble in the overview and does not carry the procedure of an individual function                    |
| Reproducing pass or fail        | Whether the authoritative source, the input, and the expected result are connected, so that a third party reaches the same assessment     |
| Recovery                        | Whether it can be resumed safely from an intermediate state, and the information can be passed to a person when a decision cannot be made |
| Following changes               | Whether the implementation, schemas, generated files, and regression targets can be traced from a change to a Rule                        |

## 8. Final checks

- Each Rule corresponds to a trouble in the overview, and can be traced to the entry point for verification and the authoritative source.
- No Rules require different behavior for the same state.
- Values and implementation statuses that have not been checked are not written as if they had been.
