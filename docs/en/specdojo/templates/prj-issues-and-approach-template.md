---
specdojo:
  id: specdojo:prj-issues-and-approach-template
  type: template
  status: draft
  frontmatter_template:
    specdojo:
      id: _PROJECT_ID_:prj-issues-and-approach
      type: project
      status: draft
      rulebook: specdojo:prj-issues-and-approach-rulebook
      based_on:
        - _PROJECT_ID_:prj-overview
        - _PROJECT_ID_:prj-scope
        - _PROJECT_ID_:prj-assumptions-constraints-dependencies
      supersedes: []
  translated_from:
    locale: ja
    source_hash: 9b0b03649381accf58ad44e1e24d82d1cd557616ecdd1ca04e5e0175fa0d6a4e
    date: "2026-12-23"
---

# Project Issues and Approach: _PROJECT_NAME_

This document starts from the background and necessity shown in the [[_PROJECT_ID_:prj-overview|Project Overview]]. On the premise of the [[_PROJECT_ID_:prj-scope|Project Scope]] and the [[_PROJECT_ID_:prj-assumptions-constraints-dependencies|Assumptions, Constraints, and Dependencies]], it organizes the main issues that the users of _PROJECT_NAME_ face and the approach to solving them. It does not cover detailed design, implementation, or test design, and it gives stakeholders the information they need to agree on what the issues are, which of them to solve, and the policy for solving them.

What is being agreed is the main issues to handle first, the approach to adopt, the matters to defer, and the matters that need a further decision. The design of individual business systems, whether to adopt a specific technology, and detailed work procedures are not included in what is being agreed.

## 1. Issues

_TODO_: Describe the troubling situations without anticipating a solution. Add the impact and priority (`High` / `Medium` / `Low`) to each issue.

| Issue ID | Issue  | Impact | Priority | Notes  |
| -------- | ------ | ------ | -------- | ------ |
| P-01     | _TODO_ | _TODO_ | _TODO_   | _TODO_ |
| P-02     | _TODO_ | _TODO_ | _TODO_   | _TODO_ |

## 2. Causes, including hypotheses

_TODO_: Describe the causes of each issue, distinguishing facts from hypotheses.

| Issue ID | Cause type | Description | Basis / notes |
| -------- | ---------- | ----------- | ------------- |
| P-01     | _TODO_     | _TODO_      | _TODO_        |
| P-02     | _TODO_     | _TODO_      | _TODO_        |

## 3. Candidate approaches

_TODO_: Describe at least two approaches with the approach ID, the relationship (alternative or complementary), a summary, the expected effect, and the issues addressed. Do not impose a single approach. When complete alternatives that replace each other for the same decision are compared in detail, delegate the comparison to `prj-comparison-of-alternatives`.

| Approach ID | Approach | Relationship | Summary | Expected effect | Issues addressed |
| ----------- | -------- | ------------ | ------- | --------------- | ---------------- |
| A-01        | _TODO_   | _TODO_       | _TODO_  | _TODO_          | _TODO_           |
| A-02        | _TODO_   | _TODO_       | _TODO_  | _TODO_          | _TODO_           |

## 4. Adopted approach and rationale

The adopted approach is the policy of _TODO_.

_TODO_: When complementary measures are combined, describe the issues and causes that each approach handles, and why one alone is insufficient. Show whether an approach is core or supporting, or the order of execution, only when there is such a relationship. Also list the alternatives that are not adopted in the table, and enter the assessment and reason.

| Candidate | Assessment | Reason |
| --------- | ---------- | ------ |
| _TODO_    | _TODO_     | _TODO_ |
| _TODO_    | _TODO_     | _TODO_ |

_TODO_: Describe in one sentence the order in which the basis for decisions (such as effect, cost, period, risk, and reusability) is given importance this time.

## 5. Trade-offs and risks

_TODO_: Describe what is given up or deferred, and the risks that may occur and their mitigation, with a category (`Trade-off` / `Risk`). Include the response when a premise breaks down. This section is optional; delete it if it is not needed.

| Category | Content | Mitigation |
| -------- | ------- | ---------- |
| _TODO_   | _TODO_  | _TODO_     |

## 6. Next decisions and tasks

_TODO_: Describe the additional research, checks, and approvals needed for the next decision, together with the purpose, done criteria, deadline (or decision timing), and responsible role. At the start of each task, put `_TODO_:` if it is a matter to fill in or decide later, or `_UNDECIDED_:` if the decision has not been made. This section is optional; delete it if it is not needed.

| Task   | Purpose | Done criteria | Deadline / decision timing | Responsible role |
| ------ | ------- | ------------- | -------------------------- | ---------------- |
| _TODO_ | _TODO_  | _TODO_        | _TODO_                     | _TODO_           |

## 7. Revision and change management

_TODO_: Describe the triggers for revising the agreement in this document, the viewpoints to check, and the response. This section is optional; delete it if it is not needed.

| Revision trigger | Viewpoints to check | Response |
| ---------------- | ------------------- | -------- |
| _TODO_           | _TODO_              | _TODO_   |
