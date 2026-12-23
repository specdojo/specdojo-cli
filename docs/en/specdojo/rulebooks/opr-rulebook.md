---
specdojo:
  id: specdojo:opr-rulebook
  type: rulebook
  deliverable_type: operations
  status: draft
  target_format: markdown
  sample:
    - specdojo:opr-access-control-sample
    - specdojo:opr-backup-restore-sample
    - specdojo:opr-batch-sample
    - specdojo:opr-change-sample
    - specdojo:opr-incident-sample
    - specdojo:opr-monitoring-sample
    - specdojo:opr-support-sample
  template: specdojo:opr-template
  translated_from:
    locale: ja
    source_hash: e133e005aed9cb3be1d68cdacede4efa9d85b1772eb4b6b9c94dc6d13a218135
    date: "2026-12-23"
---

# Operations Procedure Rulebook

This rulebook defines the criteria for writing, in operations procedures (`opr-index` / `opr-<term>`), operations, decisions, and evidence that a third party can reproduce.

## 1. General policy

Make `opr-index` (and `opr-<term>` as needed) the SSOT that brings together the execution procedures and the evidence rules of steady-state operation.

- Define daily / weekly / monthly operations as reproducible procedures
- State incident / alert handling explicitly by priority, and standardize the first response
- Make the controls on change work (configuration changes / deployment / rollback) clear
- Write backup checks, restore drills, and batch re-execution as procedures
- Make evidence (logs / tickets / checklists / implementation records) mandatory
- **Common operation**: Follow the member definitions of the adopting project for roles, and the [[specdojo:document-metadata-standard|Document Metadata Standard]] for `status`, approval, revision and retirement, and carrying over unresolved matters. Handle the formatting and lint of documents in the validation of the repository, and do not include them in “Acceptance check of operations work”.

### 1.1. Policy for dividing index / term

- Make `opr-index` the entry point, and place in it the common conventions for evidence, work approval, priority, escalation, and the format of procedures
- Add `opr-<term>` when a domain such as incidents, monitoring, batches, permissions, inquiries, or changes stands on its own
- In a separate document, refer to the common conventions, and describe the specific procedures and individual decisions that make up the difference

### 1.2. Acceptance check of operations work

This is not a section of the deliverable, but an operational check done before the procedures are finalized. Keep the result of the check in the “Evidence” section of the deliverable, with the check date, the check environment, an identifier such as a `run_id`, and pass or fail.

- Execute or simulate the procedures in a verification environment, and compare the conditions for carrying them out, the decision branches, and the completion conditions with the evidence
- In the applicable procedures, check stopping and recovery in an incident, prevention of duplication on re-execution, and rollback of a change
- It is a pass if a third party can reproduce the same operations, decisions, and records, and if the completion conditions of each section are met, together with those criteria set by the OPD in `based_on` that apply (the priority definitions and first response targets, RTO/RPO, the approval criteria and freeze period for changes, and the cycle of the account audit). Describe criteria that are not met as open questions in the applicable section

## 2. Position in the documentation and term definitions

### 2.1. Position (relationship with other documents)

- `opd-index` / `opd-<term>`: Operations policy and controls (the desired state and decision criteria)
- `opr-index` / `opr-<term>`: Execution procedures based on that policy, and evidence
- `mip-index` (migration plan) / `cop-index` (cutover plan) / `otp-index` (operations transition plan): Plans up to and immediately after the switchover to production. The OPR receives the procedures, the period of intensified monitoring, and the switchback conditions handed off to steady-state operation

### 2.2. Term definitions

First-line handling means provisional measures to prevent the impact from spreading and establishing the situation (isolating the cause, notification, and provisional recovery), and permanent handling means removing the root cause (correction, configuration changes, and prevention of recurrence).

## 3. File naming and IDs

- Make the `id` `opr-index` or `opr-<term>` (kebab-case; for example, `opr-incident`), and in document references qualify a project document with the project, as in `<project-id>:opr-index`. Follow the [[specdojo:docs-structure-guide|Documentation Structure Guide]] for the common rules.
- Name the file so that it is unique within the project (Japanese may be used).
  - Examples: `運用手順.md` (Operations Procedure) / `運用手順-障害対応.md` (Operations Procedure - Incident Response)
  - If an order is needed, a numbered prefix (for example, `opr-010-...`) may be used as an **option**
- For `<term>`, use the logical name key in the glossary (GL) (lowercase kebab-case) (Japanese may be used for the display name in the H1 / filename).

## 4. Recommended frontmatter

The [[specdojo:document-metadata-standard|Document Metadata Standard]] and `docs/specdojo/schemas/v1/deliverable-frontmatter.schema.yaml` are the authoritative sources for the types and allowed values of the common fields (such as `id`, `type`, and `status`), and for which fields are required.

| Field      | Value                                         | Required | Description                                                                                                       |
| ---------- | --------------------------------------------- | -------- | ----------------------------------------------------------------------------------------------------------------- |
| `type`     | `operations`                                  | Yes      | Shows that it is an operations deliverable                                                                        |
| `rulebook` | `specdojo:opr-rulebook`                       | Yes      | Declares the ID of this rulebook                                                                                  |
| `based_on` | Deliverables used for decisions on procedures | Optional | List only the deliverables used directly for decisions on procedures (for example, `opd-*` / `nfr-*` / `issue-*`) |

## 5. Content requirements

The template declared in the frontmatter is the authoritative source for the order of headings in the body and the outline of the entry fields, and this section defines only the purpose and the requirement level of each section.

- The overview, scope of application and premises, periodic inspections, incident response, alert handling, backup and restore, batch re-execution, operational changes, granting and revoking accounts, first-line inquiry handling, evidence, and links to related documents are required.
- In each section, define those of the conditions for carrying out the work, the person who carries it out, the decision conditions, the completion conditions, and the evidence that apply, at a level of detail that a third party can reproduce.
- In `opr-<term>`, do not omit sections that have no applicable work; write one of `None`, `See opr-index`, or `Out of scope of this document`, together with the reason.
- For an unresolved condition, describe the open question and the impact on operation in the applicable section.

## 6. Writing guidance

The subsection names below show the content they cover; follow the template for the headings and table column names generated in the deliverable.

### 6.1. Overview (`index` / `<term>`)

- Show the target and purpose of the procedures in 1 to 3 lines
- State explicitly that `opr-index` is the SSOT for the execution procedures
- For `opr-<term>`, state explicitly in 1 line that it is “a difference from and an elaboration of `opr-index`”

### 6.2. Scope of application and premises of the procedures

- State explicitly what they apply to, what they do not apply to, the hours in which they can be carried out, and the permissions required
- State the premises explicitly (environment, tools, contact routes, and references)

### 6.3. Daily / weekly / monthly inspection procedures

- Define the procedure, the person who carries it out, the completion condition, and the evidence for each frequency
- How to detect inspections that were not carried out, and the escalation for them, may be stated explicitly

### 6.4. Incident response procedure (P1/P2…, isolating the cause, first-line handling, and recovery)

- State the first response target, the procedure for isolating the cause, the first-line handling, and the recovery procedure explicitly by priority
- State the escalation conditions and the decision maker explicitly
- When a stop decision or a rollback is involved, always write the decision conditions and the approver

### 6.5. Alert handling procedure (check → provisional handling → permanent handling)

- State explicitly the flow from the check after detection, through provisional handling, to permanent handling
- State explicitly how false detections are handled (closing conditions, threshold adjustment, and suppression)

### 6.6. Backup check and restore procedure (including drills)

- State the items of the backup check, the restore procedure, and the frequency of drills explicitly
- Make evidence of the drill results (logs / reports / time required) mandatory
- If there is an RTO/RPO, state explicitly how to assess whether it can be met (the policy is in the OPD, and carrying it out is in the OPR)

### 6.7. Batch re-execution and handling of failures

- State failure detection, the re-execution conditions, the re-execution limit, and escalation explicitly
- If re-execution can cause duplicate data, state idempotency / the preventive measures (such as a `run_id`) explicitly

### 6.8. Operational change work (configuration changes, deployment, and rollback)

- State the change type, the approver, the conditions for carrying it out (hours / freeze), and the rollback conditions explicitly
- Make the evidence of changes (tickets, diffs, approval logs, and implementation logs) mandatory
- For major changes, state explicitly whether a prior announcement is needed and by which means

### 6.9. Account granting / revocation procedure

- State the flow of request → approval → implementation → verification → recording explicitly
- If there is an account audit (periodic) or emergency access (break-glass), state the procedure for carrying it out and the evidence explicitly

### 6.10. First-line inquiry handling procedure (templates and knowledge)

- State the classification of inquiries, the templates for first-line handling, and the knowledge references explicitly
- State the handoff conditions (development / business / operations) explicitly

### 6.11. Evidence (logs, tickets, checklists, and implementation records)

- State the mandatory evidence, where it is stored, the retention period, and the viewing permissions explicitly
- Keep evidence at a level of detail at which a third party can trace the results, such as by a URL, `ticket_id`, or `run_id`
- Follow the template for the columns of the table. In “Minimum identifiers to keep”, write searchable identifiers for each type of evidence, such as `ticket_id` for tickets, `run_id` / `job_id` for implementation logs, and the date and the person who carried it out for checklists

### 6.12. Links to related documents (reference to `opd`, and connection with `mip` / `otp` / `cop`)

- Always describe the navigation link to `opd-index`
- Describe `mip-*` / `otp-*` / `cop-*` as connected information only when needed
- Even when there are no separate documents, state `(This document only)` or `(None)` explicitly
- For references already described in, for example, “Scope of application and premises of the procedures” (such as the technology stack and the environment configuration), satisfy the row of the table with a reference to the section title, as in `See Scope of application and premises of the procedures`, and do not restate the same link and purpose

## 7. Prohibited content

| Prohibited content                                                        | Reason                                                                                  |
| ------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| Omitting the procedures by priority (such as P1/P2)                       | The first response in an incident cannot be standardized                                |
| Leaving the evidence requirements (logs / tickets / checklists) undefined | Auditability and traceability are lost                                                  |
| Leaving the approval and rollback conditions of change work unwritten     | The controls on changes break down                                                      |
| Not writing backup checks and restore drills as procedures                | Recoverability cannot be verified                                                       |
| Defining operations procedures of its own that contradict the OPD         | The policy and the procedures become inconsistent, which harms the quality of operation |
| Pasting long command sequences or whole configurations into the body      | Managing differences breaks down (move them to an appendix / link)                      |
