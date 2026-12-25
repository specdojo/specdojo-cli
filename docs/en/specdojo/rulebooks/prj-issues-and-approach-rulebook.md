---
specdojo:
  id: specdojo:prj-issues-and-approach-rulebook
  type: rulebook
  deliverable_type: project
  status: draft
  target_format: markdown
  recipe: specdojo:prj-issues-and-approach-recipe
  sample: specdojo:prj-issues-and-approach-sample
  template: specdojo:prj-issues-and-approach-template
  based_on:
    - specdojo:rulebook-authoring-standard
  supersedes: []
  translated_from:
    locale: ja
    source_hash: f7bdfd0e9343ce625d45aa7a39980b9824e6547372352e1fb10d701d69187084
    date: "2026-12-25"
---

# Project Issues and Approach Rulebook

This rulebook defines the criteria for writing the project issues and approach, so that stakeholders can agree in a short time on what the issues are, which of them to solve, the policy for solving them, and why that policy was chosen.

## 1. General policy

- **Purpose and scope of application**: Align the premises for decision making by organizing the issues and agreeing on the adopted approach. Detailed design, implementation, and test design are out of scope.
- **Distinction between facts and hypotheses**: Do not mix facts and observations with guesses and hypotheses. When they are mixed, distinguish them with labels.
- **More than one policy**: List at least two approaches. Distinguish whether they are alternatives that replace each other or complementary measures that handle different issues or causes, and state the rationale for adoption explicitly.
- **Common operation**: Follow the member definitions of the adopting project for role assignment, and the [[specdojo:document-metadata-standard|Document Metadata Standard]] for the promotion of `status` and approval, revision and retirement, and carrying over unresolved matters to the register. Do not restate them in this document or in the deliverable. Handle the formatting and lint of documents in the validation of the repository.

## 2. Position in the documentation

This document defines the issues and approach on the basis of the background and necessity in the project overview, the scope defined in the project scope, and the conditions that must hold in the assumptions, constraints, and dependencies.

```mermaid
flowchart LR
  POV["Project overview"]
  PSC["Project scope"]
  ACD["Assumptions, constraints, and dependencies"]
  PIA["Project issues<br>and approach"]

  POV --> PSC
  PSC --> ACD
  POV --> PIA
  PSC --> PIA
  ACD --> PIA

  classDef target stroke-width:4px
  class PIA target
```

## 3. File naming and IDs

- **Location**: Use `docs/ja/projects/<project-id>/020-project-definition/prj-issues-and-approach.md`, and follow the [[specdojo:docs-structure-guide|Documentation Structure Guide]] for the structure.
- **Filename**: Use `prj-issues-and-approach.md`.
- **Document ID**: Use `<project-id>:prj-issues-and-approach` (example: `prj-0001:prj-issues-and-approach`).

## 4. Recommended frontmatter

The [[specdojo:document-metadata-standard|Document Metadata Standard]] and `deliverable-frontmatter.schema.yaml` are the authoritative sources for the types and allowed values of the common fields (such as `id`, `type`, and `status`), and for which fields are required.

| Field      | Value                                         | Required | Description                                                                                                          |
| ---------- | --------------------------------------------- | -------- | -------------------------------------------------------------------------------------------------------------------- |
| `type`     | `project`                                     | Yes      | Represents a management document of the project                                                                      |
| `rulebook` | `specdojo:prj-issues-and-approach-rulebook`   | Yes      | Declares the ID of this rulebook                                                                                     |
| `based_on` | IDs of the documents used as the direct basis | Optional | List the IDs of the overview, the scope, and the assumptions, constraints, and dependencies (`[]` if there are none) |

## 5. Content requirements

The `template` in the frontmatter is the authoritative source for the skeleton of headings. Place the sections in the following order.

| Section                              | Required | Content and acceptance criteria                                                                                                                                        |
| ------------------------------------ | -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Introduction (directly under the H1) | Yes      | In which usage situation the document is used and what is decided with it, and what is and is not being agreed                                                         |
| Issues                               | Yes      | Describe the issue, impact, and priority (`High` / `Medium` / `Low`) for each issue                                                                                    |
| Causes, including hypotheses         | Yes      | Show the causes of each issue together with the basis, separating facts and hypotheses                                                                                 |
| Candidate approaches                 | Yes      | At least two approaches, the relationship between them (alternative or complementary), and the corresponding issues and causes                                         |
| Adopted approach and rationale       | Yes      | The adopted policy, the reasons according to the basis for decisions, the reason for combining complementary measures, and the approaches not adopted with the reasons |
| Trade-offs and risks                 | Optional | The price paid, the risks and their mitigation, and the response when a premise breaks down                                                                            |
| Next decisions and tasks             | Optional | Additional research, checks, and approvals needed for the next decision, with their done criteria and deadlines                                                        |
| Revision and change management       | Optional | The triggers for revising the agreement in this document, the viewpoints to check, and the response. Do not write where to record or who is responsible for recording  |

## 6. Writing guidance

See the sample declared by `sample` in the frontmatter for a completed example. As a rule, use bullets and only the necessary tables under each heading, and mark what is undecided explicitly with `_TODO_` or `_UNDECIDED_`.

### 6.1. Introduction

- In one or two sentences, show in which usage situation the document is used and what is decided with it. Do not write the assignment of approvers or user roles.
- Write what is being agreed (such as the priority issues, the adopted approach, and the deferred matters) separately from what is not being agreed (such as design details and whether to adopt a specific technology).

### 6.2. Issues

- For an issue, write the troubling situation, and do not anticipate a solution. Good example: “Falling inventory is noticed late, and stockouts occur”. Bad example: “There is no automatic ordering”.
- Assign issue IDs so that the causes, candidate approaches, and `decision` items in the project register can refer to them.
- Set the priority to one of `High` (must be handled initially), `Medium` (handled initially, but may be done later), or `Low` (may be deferred), and make the basis for the decision readable from the impact column.

| Issue ID | Issue | Impact | Priority | Notes |
| -------- | ----- | ------ | -------- | ----- |
| P-01     |       |        | High     |       |

### 6.3. Causes, including hypotheses

- Break the causes down (examples: lack of information, no decision criteria, variation in procedures, and system constraints).
- Separate facts and hypotheses by the cause type, and add the basis document, the observed fact, or the way of checking. Good example: “Hypothesis: the timing of inventory checks is not decided (inferred from the situation at the time of stockouts)”. Bad example: “It depends on individuals” without a basis.

| Issue ID | Cause type | Description | Basis / notes |
| -------- | ---------- | ----------- | ------------- |

### 6.4. Candidate approaches

- Classify each approach as `Alternative` or `Complementary`, and write its summary and expected effect in one to three lines.
- Show the approach ID and the issues addressed. For a complementary measure, check that its role does not overlap with that of the other approaches.
- When complete alternatives that replace each other for the same decision are compared in detail by evaluation axes, delegate the comparison to `prj-comparison-of-alternatives`, and in this document go only as far as showing the open question that needs the comparison.

| Approach ID | Approach | Relationship | Summary | Expected effect | Issues addressed |
| ----------- | -------- | ------------ | ------- | --------------- | ---------------- |

### 6.5. Adopted approach and rationale

- State the adopted approaches explicitly, explain the reasons by the basis for decisions (such as effect, cost, period, risk, and fit with the actual work), and show the order of importance.
- For each alternative that is not adopted, add the reason in one line.
- When complementary measures are combined, write the issues and causes that each approach handles, and why one alone is insufficient. Show whether an approach is core or supporting, or the order of execution, only when there is such a relationship.

| Candidate | Assessment | Reason |
| --------- | ---------- | ------ |

### 6.6. Trade-offs and risks (optional)

- For a trade-off, write what is given up, deferred, or tolerated.
- For a risk, write what may occur and its mitigation as a set. Use the categories `Trade-off` / `Risk` consistently.

| Category | Content | Mitigation |
| -------- | ------- | ---------- |

### 6.7. Next decisions and tasks (optional)

- List the additional research, checks, and approvals needed for the next decision, together with their purpose, done criteria, and deadline (or decision timing). Good example: done criteria “The list of functions in the initial release is finalized”, deadline “Before development starts”. Bad example: “Consider the migration method” without done criteria.
- Write the responsible role with a role already adopted in the team structure definition of the project.

| Task | Purpose | Done criteria | Deadline / decision timing | Responsible role |
| ---- | ------- | ------------- | -------------------------- | ---------------- |

### 6.8. Revision and change management (optional)

- List the triggers for revision (such as a disproved hypothesis, a change in the scope, premises, or constraints, a decision that affects the adopted approach, or a risk that has materialized).
- For each trigger, write the viewpoints to check and the response as a set. Do not write where to record the revision or who is responsible for recording, because they follow the common operation.

| Revision trigger | Viewpoints to check | Response |
| ---------------- | ------------------- | -------- |

## 7. Prohibited content

| Prohibited content                                                                                 | Reason                                                                        |
| -------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| Design details (such as DB design, API design, and screen details)                                 | They are delegated to the product specifications and design documents         |
| Vague expressions such as “roughly” or “appropriately”                                             | They cannot be agreed on or verified                                          |
| Writing an issue as the lack of a solution (example: “There is no automatic ordering”)             | The problem cannot be identified, and the means becomes fixed                 |
| Presenting only one approach without considering alternatives or complementary measures            | The decision and its correspondence with the issues become opaque             |
| Treating a complementary measure as an alternative that was not adopted                            | The need to handle different issues and causes at the same time is lost       |
| Adoption without a reason (the basis for decisions is not written)                                 | It cannot be explained later, and the decision has to be made again           |
| Information that can identify an individual or a specific organization, and nonpublic observations | Information that cannot be published remains in the issues, causes, and risks |
