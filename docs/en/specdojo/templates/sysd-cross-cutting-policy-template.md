---
specdojo:
  id: specdojo:sysd-cross-cutting-policy-template
  type: template
  status: draft
  rulebook: specdojo:sysd-cross-cutting-policy-rulebook
  frontmatter_template:
    specdojo:
      id: _LOCAL_ID_
      type: architecture
      status: draft
      rulebook: specdojo:sysd-cross-cutting-policy-rulebook
      based_on: _BASED_ON_
      part_of: [] # Fill in the document ID of the system design index it belongs to.
  translated_from:
    locale: ja
    source_hash: 6bb5aa1c695b2911c93bfe082585b4216937233c1908b9a9ddd5d19b121b116d
    date: "2026-12-23"
---

# _DELIVERABLE_NAME_

_DELIVERABLE_OVERVIEW_

## 1. Overview (scope of application and order of priority)

_TODO_: The issues of the intended audience, the contribution to the higher-level value, what the rules apply to, and which takes priority on a conflict.

<!-- If there are no areas that do not apply, write “None” and delete the empty table. -->

| Area out of scope | Reason in the structure | Alternative, or reason why none is needed |
| ----------------- | ----------------------- | ----------------------------------------- |
| _AREA_            | _TODO_                  | _TODO_                                    |

## 2. Rule list (ID / category / summary / requirement level)

<!-- Add rows that cover errors, idempotency, time limits and cutting off, retry, diagnostic logs and audit, tracing, secrets and permissions, overriding settings, and module boundaries. Connect areas that do not apply to the overview. -->

| Rule ID                   | Category   | Summary        | Level   | Owner       |
| ------------------------- | ---------- | -------------- | ------- | ----------- |
| `scp-_CATEGORY_-_NUMBER_` | _CATEGORY_ | _RULE_SUMMARY_ | _LEVEL_ | _ROLE_CODE_ |

### 2.1. Order and timing of the conformance check

| Check group | Rule ID   | Current state                                                                | Dependency and when to check                                        |
| ----------- | --------- | ---------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| _CHECK_ID_  | _RULE_ID_ | _TODO_: Implemented, lacking, not compared, or not applicable, with evidence | _TODO_: What to check first, before starting, or before publication |

## 3. Details of each rule (by ID)

### 3.1. _RULE_ID_: _RULE_TITLE_

<!-- Repeat with consecutive numbers for each rule. Put the invariant in Rule, and the details of verification in Enforcement. -->

- **Rule (_LEVEL_)**: _TODO_: The input conditions, and the behavior required or prohibited.
- **Rationale**: _TODO_: The failure to prevent and the value to protect.
- **Scope**: _TODO_: The executions and modules to which it applies, and the boundary.
- **Enforcement (verification)**: _TODO_: The input and expected result, the check group, and the command and target cases. Compare them with the authoritative sources of limits and setting keys.
- **Exception**: _TODO_: A navigation link to the exceptions section. If there is none, state that explicitly.
- **References**: _TODO_: The ID of an existing authoritative source, or its path relative to the repository.

## 4. Exceptions and decision records

### 4.1. Entry point for exceptions

<!-- If there are no approved exceptions, write “None” and delete the empty table. -->

| Rule ID   | Reason, conditions, and range of impact | Deadline and decision maker | Condition for returning and reference to the decision | Person in charge of returning and rechecking |
| --------- | --------------------------------------- | --------------------------- | ----------------------------------------------------- | -------------------------------------------- |
| _RULE_ID_ | _TODO_                                  | _TODO_                      | _TODO_                                                | _ROLE_CODE_                                  |

### 4.2. Reporting and tracking

| Event                                                 | Where to record and type                  | Responsibility for reporting and tracking                   |
| ----------------------------------------------------- | ----------------------------------------- | ----------------------------------------------------------- |
| Nonconformity that occurred                           | _TODO_: Authoritative source of issues    | _TODO_: Who reports, who tracks, and who rechecks           |
| Possibility such as a delay of a dependency           | _TODO_: Authoritative source of risks     | _TODO_                                                      |
| Change to a rule or protected boundary                | _TODO_: Authoritative source of changes   | _TODO_: Organizing the impact and connecting it to the plan |
| Permission for an exception, reservation, or decision | _TODO_: Authoritative source of decisions | _TODO_: Human decision, reflection, and tracking            |

## 5. Links to related documents

### 5.1. Entry points to authoritative sources and operations

<!-- Use a wikilink for an ID that exists, and code for one that has not been created. In the use and status, write the purpose of the reference and the alternative while it is not yet in place. -->

| Target                           | Reference | Use and status |
| -------------------------------- | --------- | -------------- |
| System design and critical flows | _TODO_    | _TODO_         |
| Non-functional requirements      | _TODO_    | _TODO_         |
| Operations design and procedures | _TODO_    | _TODO_         |
| Tests                            | _TODO_    | _TODO_         |
| Decision records                 | _TODO_    | _TODO_         |

### 5.2. Impact of changes and re-verification

| Check group | What to update and what has to follow                                    | Verification command and target                               |
| ----------- | ------------------------------------------------------------------------ | ------------------------------------------------------------- |
| _CHECK_ID_  | _TODO_: Impact on schemas, generated files, compatibility, and migration | _TODO_: Where to execute, command, input, and expected result |

## 6. Unresolved matters and pre-publication check

### 6.1. Pending decisions and impact on follow-up work

<!-- If there are no unresolved matters, write “None” and delete the empty table. Distinguish unknowns with _TODO_:, pending decisions with _UNDECIDED_:, and assumptions with _ASSUMPTION_:. Track the decision maker and the progress of approval in the register ticket. -->

| ID and what to create                           | Decision deadline | Impact and interim handling | Next action and resolution condition                                                                |
| ----------------------------------------------- | ----------------- | --------------------------- | --------------------------------------------------------------------------------------------------- |
| _QUESTION_ID_: _RULE_ID_ / _TARGET_DOCUMENT_ID_ | _DECISION_TIMING_ | _TODO_                      | _TODO_: Status of registration in the register and the plan, the actual ID, and where to reflect it |

### 6.2. Conditions for deciding on publication and promotion

- _TODO_: All rules have been compared with the authoritative sources and the implementation status.
- _TODO_: The evidence of failures, boundaries, recovery, and observation is complete.
- _TODO_: Gaps, dependencies, and deadlines are linked to the actual IDs in the register and the plan.
