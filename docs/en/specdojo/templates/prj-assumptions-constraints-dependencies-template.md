---
specdojo:
  id: specdojo:prj-assumptions-constraints-dependencies-template
  type: template
  status: draft
  frontmatter_template:
    specdojo:
      id: _PROJECT_ID_:prj-assumptions-constraints-dependencies
      type: project
      status: draft
      rulebook: specdojo:prj-assumptions-constraints-dependencies-rulebook
      based_on:
        - _PROJECT_ID_:prj-scope
      supersedes: []
  translated_from:
    locale: ja
    source_hash: dbe524de7f93351c973925b95dfe1bf38e9887c32b0701c7496efee591147404
    date: "2026-12-23"
---

# Assumptions, Constraints, and Dependencies: _PROJECT_NAME_

_TODO_: Explain in one sentence the conditions that must hold, the boundaries to observe, and what the project depends on that affect the execution of the target scope. Do not write details of the technical design or the execution plan.

## 1. Assumptions

_TODO_: Fill in the hypotheses placed as holding, and references to the boundaries delegated to higher-level documents. If there is nothing to register, write the reason and the condition for adding something. Fill in devices and work infrastructure provided on a continuing basis under “Dependencies”.

_TODO_: Assign new IDs starting from `ACD-A01` for assumptions, `ACD-C01` for constraints, and `ACD-D01` for dependencies, continuing from the largest number already assigned for each type. Keep existing IDs, and for a change of classification, link the old and new IDs in the change record.

| ID              | Description | Basis  | Impact | Monitoring and checking method | Trigger of change | Owner  | Response |
| --------------- | ----------- | ------ | ------ | ------------------------------ | ----------------- | ------ | -------- |
| _ASSUMPTION_ID_ | _TODO_      | _TODO_ | _TODO_ | _TODO_                         | _TODO_            | _TODO_ | _TODO_   |

## 2. Constraints

_TODO_: Describe the limits to observe and the scope of application. Do not restate constraints with the same content as what is out of scope or the criteria for deciding boundaries in the scope. Do not write details of a specific product, personal information, or confidential information. When you expand a decision of another higher-level document, such as the charter, into an operable form with a monitoring method and triggers, state explicitly the document and section it is expanded from.

| ID              | Description | Scope of application | Impact | Monitoring and checking method | Trigger of deviation | Owner  | Response |
| --------------- | ----------- | -------------------- | ------ | ------------------------------ | -------------------- | ------ | -------- |
| _CONSTRAINT_ID_ | _TODO_      | _TODO_               | _TODO_ | _TODO_                         | _TODO_               | _TODO_ | _TODO_   |

## 3. Dependencies

_TODO_: Fill in external services, infrastructure provided on a continuing basis, preceding deliverables, and approvals and decisions. In “Condition for receipt and for holding”, include the state in which it holds, the verifier, the deadline or decision event, and the evidence to check. Connect the acceptance of a deliverable to the target ID, condition ID, and quality gate, and refer to the register item ID when waiting for a decision.

| ID              | What it depends on and condition | Why it is needed | Condition for receipt and for holding | Trigger of change | Owner  | Response |
| --------------- | -------------------------------- | ---------------- | ------------------------------------- | ----------------- | ------ | -------- |
| _DEPENDENCY_ID_ | _TODO_                           | _TODO_           | _TODO_                                | _TODO_            | _TODO_ | _TODO_   |

## 4. Impact assessment and response

_TODO_: For each of an assumption that breaks, a deviation from a constraint, and a change in what the project depends on, describe what to check first, the first response and decision, and the response. Distinguish the role that takes on the first response from the final decision maker, and state explicitly the range that needs a human decision.

| Type of change                           | Main areas affected | What to check first | First response and decision | Response |
| ---------------------------------------- | ------------------- | ------------------- | --------------------------- | -------- |
| An assumption broke                      | _TODO_              | _TODO_              | _TODO_                      | _TODO_   |
| A constraint was violated                | _TODO_              | _TODO_              | _TODO_                      | _TODO_   |
| Something the project depends on changed | _TODO_              | _TODO_              | _TODO_                      | _TODO_   |

## 5. Monitoring and change management

- _TODO_: Describe the triggers for revising this document.
- _TODO_: Describe the item ID, content of the change, range of impact, decision maker, response status, and time of the recheck in the change record, and where to record and report each of issues, risks, change requests, and decisions.
- _TODO_: Describe how the work is divided among the management of consequential updates to the plan, schedule, and register by the PM, the check of references and technical constraints by the ARC, the acceptance and verification check by the QE, and the final decision by a human.
- _UNDECIDED_: If the final decision maker or where to record is not decided, describe the document or timing in which it will be decided.
