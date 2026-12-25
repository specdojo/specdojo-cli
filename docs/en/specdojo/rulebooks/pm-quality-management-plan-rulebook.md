---
specdojo:
  id: specdojo:pm-quality-management-plan-rulebook
  type: rulebook
  deliverable_type: project
  status: draft
  target_format: markdown
  recipe: specdojo:pm-quality-management-plan-recipe
  sample: specdojo:pm-quality-management-plan-sample
  template: specdojo:pm-quality-management-plan-template
  based_on:
    - specdojo:people-and-organization-definition-standard
    - specdojo:document-metadata-standard
  translated_from:
    locale: ja
    source_hash: 9a3fc90603201460c212feb48f36fe3c9bd6bf6bf27eb73dfaf0989e9cf1a606
    date: "2026-12-25"
---

# Quality Management Plan Rulebook

These rules are for managing user value and deliverable quality with a small number of quality gates, evidence, and methods of corrective action.

## 1. General policy

- Assess quality both by whether user value is achieved and by the deliverables and technical conditions that support it.
- In a small project, place only the gates that are needed, such as a representative trial, main reviews, and a pre-publication check.
- **Common operation**: Follow the member definitions of the adopting project for role assignment, and the [[specdojo:document-metadata-standard|Document Metadata Standard]] for `status`, approval, revision and retirement, and carrying over unresolved matters. Handle the formatting, lint, heading, and wikilink checks of documents in the validation of the repository, and do not include them in the acceptance criteria of the business.

## 2. Position in the documentation

This plan turns the quality policy of the management plan into specific assessment timing, responsibilities, evidence, and corrective action, and is used to plan reviews and follow-up work.

## 3. File naming and IDs

- The recommended location is `docs/ja/projects/<project-id>/030-project-management/pm-quality-management-plan.md`.
- The ID must be `<project-id>:pm-quality-management-plan`, and the filename must be `pm-quality-management-plan.md`.
- Follow the [[specdojo:docs-structure-guide|Documentation Structure Guide]] for the common naming rules, and refer to assessment conditions by stable identifiers such as success criteria IDs, acceptance criteria IDs, and deliverable IDs.

## 4. Recommended frontmatter

The [[specdojo:document-metadata-standard|Document Metadata Standard]] and `deliverable-frontmatter.schema.yaml` are the authoritative sources for the types and allowed values of the common fields (such as `id`, `type`, and `status`), and for which fields are required.

| Field      | Value                                          | Required | Description                                                                                                                                                                                                                                                             |
| ---------- | ---------------------------------------------- | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `type`     | `project`                                      | Yes      | Type of the deliverable. Match the `deliverable_type` of this document                                                                                                                                                                                                  |
| `rulebook` | `specdojo:pm-quality-management-plan-rulebook` | Yes      | Specify the ID of this document                                                                                                                                                                                                                                         |
| `based_on` | IDs of preceding deliverables                  | Optional | Preceding deliverables that directly served as the basis for creation, such as the management plan. When a catalog is used, list only deliverables within the transitive closure of `depends_on`; if a basis outside the closure is needed, set up the dependency first |

## 5. Content requirements

The template declared in the frontmatter is the authoritative source for the heading order, tables, and skeleton of entry fields. This document defines the semantic requirements that each section meets.

| Requirement                                           | Required when                              | Decisions and basis to describe                                                                                                                                            |
| ----------------------------------------------------- | ------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Quality policy and scope of application               | Always                                     | Value quality and deliverable quality, the scope, and the start and end of application                                                                                     |
| Quality gates                                         | Always                                     | For each gate, the quality viewpoint, condition IDs, checking method and evidence, timing, and responsibility for checking and approval                                    |
| Reviews and evidence                                  | Always                                     | Target, main viewpoints, responsibility for execution, exit criteria by which pass or fail can be assessed, evidence, and where to record                                  |
| Nonconformities and corrective action                 | Always                                     | For each category, the response, reassessment condition, responsibility for reassessment, and where to record; and the restriction on passing with a serious nonconformity |
| Revision triggers and unresolved matters (revision)   | Always                                     | Revision triggers, and the affected authoritative sources and follow-up work                                                                                               |
| Revision triggers and unresolved matters (unresolved) | Required when there are unresolved matters | Undecided open questions and their impact, and the assessments on hold while undecided. If there are none, “None” may be written explicitly                                |

## 6. Writing guidance

The following are decision criteria and partial examples specific to the quality plan.

### 6.1. Quality policy and scope of application

- The decision criterion is that the user value, the deliverable quality that supports it, and the scope and period can be identified. Use the success criteria as the basis, and do not assess value by technical verification alone.
- Show the start and end of application by dates or identifiable events. When observation after release is included, show how it relates to the end of application; an end date that is not decided may be replaced by an end condition and a revision trigger.
- Good example: “Applies from the start of the representative trial until the assessment at the post-release value gate is complete. Continued use and burden are checked as value quality, and reproducibility as deliverable quality.”
- Bad example: “Raise quality during development.” The value quality and the boundary of the period cannot be checked.

### 6.2. Quality gates

- The decision criterion is that, from each gate, the authoritative source of the conditions, the checking method, the evidence, the timing, and the verifier and approver can be traced, and pass, fail, or hold can be decided. Separate the timing at which initial acceptance and the post-release decision to continue apply.
- Refer to the pass criteria by document ID and condition ID, so that the calculation method, threshold, and measurement frequency can be checked in the authoritative source. If a condition is not met, treat it as unmet; if evidence is insufficient or a condition is undefined, put it on hold. Do not let either one pass.
- In “Verifier / approver”, distinguish the quality check based on evidence from the decision at the gate.
- When cost or burden is handled, check cash expenditure, work time, and the burden of continuing operation against separate criteria and records.
- Good example: “Initial acceptance is assessed at the end of the trial based on SC-01 and AC-01. The verifier compares the trial record condition by condition, and the gate is passed when all conditions pass.”
- Bad example: “If lint passes, it is accepted, and the evaluation by users is checked later.” Whether the value passes cannot be assessed.

### 6.3. Reviews and evidence

- The decision criterion is that it can be reproduced who checks what in the target version, in which state it can pass, and where the result remains. Limit the review types to those that differ in target and response.
- Use the column names “Target” and “Responsibility for execution” consistently. “Exit criteria” is the state that separates pass from fail, “Evidence” is the record that supports the assessment, and “Where to record” is the document ID or path that leads to that record. All three are required as independent columns, and the name of the evidence alone must not replace the exit criteria.
- In the evidence, keep information from which the target version, date of execution, result, unmet conditions and findings, corrective action, and reassessment result can be traced. For corrective action on a generated file, correct the authoritative source it is generated from, regenerate the file, and check it.
- Good example: “The verifier compares the trial result. The exit criterion is that AC-01 passes; the evidence is the trial record that holds the target version and the result by condition; and it is recorded in `execution/reviews/trial-1/result.md`.” The path is an example; specify the actual storage location.
- Bad example: “Performed by: stakeholders; exit criteria and evidence: review result.” The responsibility, the condition for passing, and where to record cannot be identified.

### 6.4. Nonconformities and corrective action

- The decision criterion is that the path from the nonconformity through corrective action and reassessment to the record of the result can be traced. Place only categories that differ in response, such as minor, value, structure and verification, and publication.
- Separate “Reassessment condition” and “Responsibility for reassessment” into independent columns. The former is the condition IDs and gates to recheck after corrective action and the trigger for resuming the check; the latter is the role code that carries out the recheck.
- Show the boundary for judging seriousness by the impact on required value and acceptance criteria, on whether verification holds, and on the safety of publication. Do not let a serious nonconformity pass the relevant gate until the corrective action is complete or a time-limited exception allowed by the management plan takes effect. For an exception, record the conditions it covers, the reason, the deadline, and the reassessment condition.
- Identify where to record by the document ID or path of the review record, validation result, or register, and connect corrective action that involves changing a condition to `change-request` and `decision` items in the project register.
- Good example: “For a technical nonconformity, correct the generation source. The reassessment condition is that the unmet AC-02 and the verification of the affected range succeed after regeneration; `QE` is responsible for the reassessment; and the target version and result are kept in a verification record that can be traced from the ticket of the issue.”
- Bad example: “Response: correct; reassessment: `QE`; where to record: issue.” The condition, the trigger for the check, and the destination are unclear.

### 6.5. Revision triggers and unresolved matters

- The decision criterion is that the triggers for revision and their impact on the assessment conditions can be traced. Check changes in the success criteria, scope of publication, deliverable structure, verification method, team structure, and trend of serious nonconformities.
- The targets of consequential updates are the management plan, RACI, schedule, and references to evidence. Identify the affected condition IDs, evidence, and range to recheck.
- For each unresolved matter, show the “open question” and the “impact and assessments on hold while undecided”, and identify the conditions and evidence to revise when it is decided.
- Good example: “`_UNDECIDED_:` Format of the trial record. While it is undecided, the representative trial gate is on hold. After the decision, update the references to evidence, and if the effort for checking changes, reflect it in the schedule.”
- Bad example: “The procedure will be decided later and revised on a change.” The impact on gates and follow-up work cannot be checked.

## 7. Prohibited content

| Prohibited content                                                                                         | Reason                                                             |
| ---------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| Redefining the thresholds or calculation methods of the success criteria in a quality gate                 | The authoritative source of the assessment conditions is scattered |
| Repeating the same condition in quality targets, metrics, and inspection criteria                          | The amount of updating and the inconsistencies increase            |
| Substituting technical verification alone for the quality of user value                                    | The success of the project cannot be assessed                      |
| Checking only cash expenditure and leaving out the burden on people                                        | A shift of the burden onto people is overlooked                    |
| Resolving a nonconformity by correcting the generated file directly                                        | The correction is lost on regeneration                             |
| Using only the name of the evidence or a role code in place of the exit criteria or reassessment condition | Pass or fail and responsibility cannot be checked separately       |
