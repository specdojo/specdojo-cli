---
specdojo:
  id: specdojo:pm-plan-recipe
  type: recipe
  status: draft
  rulebook: specdojo:pm-plan-rulebook
  sample: specdojo:pm-plan-sample
  translated_from:
    locale: ja
    source_hash: 8bdfa8ff0eb8b7a93887665741dd70eb6291f5a6925b93cd734423a8a3662bbc
    date: "2026-12-23"
---

# Project Management Plan Recipe

This recipe shows how to compile only the management, decisions, and evidence needed to verify value into a lightweight management plan.

## 1. How to use this recipe

- From the value in the success criteria and the risk of deviation (Why), decide the management baselines, limits, and decision gates (What) and the check triggers, responses to deviation, and responsibilities (How), and trace each management row by condition ID and by the authoritative record (Trace).

## 2. Information to collect

| Item                 | Information to collect                                                        | Where to get it                        |
| -------------------- | ----------------------------------------------------------------------------- | -------------------------------------- |
| Value and assessment | Success criterion IDs, acceptance criterion IDs, and when they are assessed   | Success criteria                       |
| Boundary             | What is in and out of scope, and the conditions for stricter management       | Scope                                  |
| Cost and burden      | Limits on cash expenditure, work time, and the burden of continuing operation | Success criteria, accountable approver |
| Decision makers      | Final decision makers for publication, exceptions, changes, and stopping      | Organization definition, RACI          |
| Where to record      | Where issues, risks, changes, quality, and cost are recorded                  | Register, schedule                     |

## 3. Overall procedure

1. Put the management purpose in one sentence with the value and the period. Without this, rows added for the sake of coverage increase.
2. Write the integrated management table from the rows for each condition ID, not from general PM items.
3. Create the decision gates from the responses to deviation that need a human decision.
4. Collect the unresolved matters last: the limits and decision makers that cannot be settled.

## 4. Writing each section

### 4.1. Management purpose and application policy

Questions:

- Which value do you verify, and from when until when?
- What has to change in contracts, audits, or the size of the organization for management to become stricter?

Tips:

- Place the collection of baseline values for comparison in the preceding work.

### 4.2. Integrated management policy

Questions:

- What of which condition ID does this row protect?
- Who notices a deviation, and when, and what do they do next?

Tips:

- When you ask about cost, only cash expenditure comes back. Ask separately about preparation time and daily operation time.
- Do not copy numerical values and measurement procedures from the success criteria; refer to them by condition ID.

### 4.3. Decision gates and escalation

Questions:

- If a condition is unmet or information is insufficient, what is put on hold, and who drafts the reassessment?
- Is it all right to assess the initial acceptance and the later observation at the same gate?

Tips:

- Ask separately for the Role that organizes the information and the Role that makes the final decision.

### 4.4. Authoritative sources, reporting, and revision

Questions:

- Which of decisions, deviations, and work milestones triggers a report?
- If the purpose or the team structure changes, which documents are corrected, and in what order?

Tips:

- It is easy to mistake the task owner in the schedule for the approver. Ask about the approver separately.

### 4.5. Unresolved matters

Questions:

- Until it is decided, the start or assessment of what is stopped?
- Once it is decided, which management rows and gates change?

Tips:

- Do not copy open questions that are followed in another authoritative source; replace them with references.

## 5. Going deeper

When the content is shallow, look for claims without a counterpart in the following order.

1. For each management row, check which condition ID it serves, and remove rows without a counterpart.
2. For each condition of the decision gates, check which management row supplies its information.
3. Turn explanations that overlap with individual plans, the RACI, the schedule, or the register back into references.

## 6. Good and bad examples

| Viewpoint          | Good example                                                 | Bad example                                           |
| ------------------ | ------------------------------------------------------------ | ----------------------------------------------------- |
| Management purpose | Manage the representative trials of SC-01 to SC-03           | Manage general PM items                               |
| Cost               | Check cash expenditure and work time against separate limits | Do not manage it, because there is no monetary budget |

## 7. Viewpoints

| Viewpoint      | What to check                                                                          |
| -------------- | -------------------------------------------------------------------------------------- |
| Decision maker | Whether it is clear which records are used to decide to continue, put on hold, or stop |
| Worker         | Whether it is clear when they themselves check and what they do on a deviation         |

## 8. Final checks

- The condition ID, the action on a deviation, and where to record can be traced from each management row.
- Final decisions are not delegated to an AI Agent.
