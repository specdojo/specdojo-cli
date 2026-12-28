---
specdojo:
  id: specdojo:mip-index-template
  type: template
  status: draft
  rulebook: specdojo:mip-index-rulebook
  frontmatter_template:
    specdojo:
      id: _PROJECT_ID_:mip-index
      type: project
      status: draft
      rulebook: specdojo:mip-index-rulebook
      based_on: _BASED_ON_
      supersedes: []
  translated_from:
    locale: ja
    source_hash: bbc2d2d66f9cdc37fea855e9afca7f927ccef8d6875ae89eb02de1bd4ec8406d
    date: "2026-12-28"
---

# Migration Plan: Overview (_TARGET_NAME_)

## 1. Background / purpose of the migration

_TODO_: Write the reason why the migration is needed, the scope, and the expected results in 1 to 3 lines.

## 2. Premises and constraints

- Target environment: _TARGET_ENVIRONMENT_
- Time slots in which stopping is possible, and allowed downtime: _ALLOWED_DOWNTIME_
- Resources that can be used: _AVAILABLE_RESOURCES_
- Legal, security, contract, and external dependency constraints: _EXTERNAL_CONSTRAINTS_

<!-- For an item without constraints, write “None” and the reason. For a value that is not decided, write _UNDECIDED_, who decides it, and when. -->

## 3. Migration method and period (method / phases / timeline)

_TODO_: Write the method (such as all at once or in parallel) and the reason for choosing it.

| Phase        | Period         | Purpose         | Deliverable/completion condition |
| ------------ | -------------- | --------------- | -------------------------------- |
| _PHASE_NAME_ | _PHASE_PERIOD_ | _PHASE_PURPOSE_ | _PHASE_DONE_CONDITIONS_          |

## 4. List of migration targets (scope / out of scope)

<!-- Add rows for each category. Keep a category without an applicable target as well, and write “None” and the reason. -->

| Category           | Target              | Notes                 |
| ------------------ | ------------------- | --------------------- |
| Business operation | _BUSINESS_IN_SCOPE_ | _SCOPE_NOTE_          |
| Function           | _FUNCTION_IN_SCOPE_ | _SCOPE_NOTE_          |
| Interface          | _IF_IN_SCOPE_       | _SCOPE_NOTE_          |
| Data               | _DATA_IN_SCOPE_     | _SCOPE_NOTE_          |
| Out of scope       | _OUT_OF_SCOPE_      | _REASON_AND_HANDLING_ |

## 5. Success conditions and acceptance criteria

| Item             | Criterion              | What is measured (target data/period/business operation) | Measurement/evidence       | Assessed by | Handling on failure (rollback/postponement/alternative procedure) |
| ---------------- | ---------------------- | -------------------------------------------------------- | -------------------------- | ----------- | ----------------------------------------------------------------- |
| _CRITERION_NAME_ | _MEASURABLE_CRITERION_ | _MEASUREMENT_SCOPE_                                      | _MEASUREMENT_AND_EVIDENCE_ | _JUDGE_     | _FAILURE_HANDLING_                                                |

_TODO_: Write the minimum conditions for GO with the item names in the table above.

## 6. Team structure and roles (including the GO decision)

| Role                     | Owner                  | Responsibility        | Contact/decision                     |
| ------------------------ | ---------------------- | --------------------- | ------------------------------------ |
| Performing the migration | _EXECUTION_OWNER_      | _EXECUTION_DUTY_      | _EXECUTION_CONTACT_OR_DECISION_      |
| Comparison               | _RECONCILIATION_OWNER_ | _RECONCILIATION_DUTY_ | _RECONCILIATION_CONTACT_OR_DECISION_ |
| GO/NO-GO decision        | _DECISION_OWNER_       | _REFERENCED_CRITERIA_ | _POSTPONEMENT_DECISION_              |
| Post-migration support   | _POST_MIGRATION_OWNER_ | _POST_MIGRATION_DUTY_ | _POST_MIGRATION_CONTACT_OR_DECISION_ |
| Escalation contact       | _ESCALATION_CONTACT_   | _ESCALATION_DUTY_     | _ESCALATION_CONDITION_               |

## 7. Migration risks and countermeasures

<!-- For serious risks, write the role that decides and the time of the decision in “Detection/decision”. -->

| Risk               | Impact        | Countermeasure    | Detection/decision       |
| ------------------ | ------------- | ----------------- | ------------------------ |
| _RISK_DESCRIPTION_ | _RISK_IMPACT_ | _RISK_MITIGATION_ | _DETECTION_AND_DECISION_ |

## 8. Cutover overview (timeline of the day / decision points / rollback policy)

_TODO_: Write what the reference time T refers to.

| Time (relative) | Event        | Completion condition   | Decision point | Handling on failure |
| --------------- | ------------ | ---------------------- | -------------- | ------------------- |
| _RELATIVE_TIME_ | _EVENT_NAME_ | _COMPLETION_CONDITION_ | _GO_POINT_ID_  | _FAILURE_HANDLING_  |

_TODO_: Write the conditions for invoking the rollback and the recovery policy.

## 9. Post-migration hypercare policy

| Item                          | Policy                        |
| ----------------------------- | ----------------------------- |
| Monitoring period             | _HYPERCARE_PERIOD_            |
| Team structure                | _HYPERCARE_TEAM_              |
| Range of the response         | _HYPERCARE_SCOPE_             |
| Contact point/response target | _CONTACT_AND_RESPONSE_TARGET_ |
| Old system                    | _LEGACY_SYSTEM_HANDLING_      |

Related documents:

<!-- For a deliverable that is not created, do not delete the line; write “Not created”, the reason, and where it is written instead. -->

- Data migration design (`dmd-index`, `dmd-<term>`): _DMD_LINK_OR_REASON_
- Migration test plan (`mtp-index`, `mtp-<term>`): _MTP_LINK_OR_REASON_
- Cutover plan (`cop-index`, `cop-<term>`): _COP_LINK_OR_REASON_
- Operations transition plan (`otp-index`, `otp-<term>`): _OTP_LINK_OR_REASON_
