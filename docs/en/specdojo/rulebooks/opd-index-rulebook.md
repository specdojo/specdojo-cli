---
specdojo:
  id: specdojo:opd-index-rulebook
  type: rulebook
  deliverable_type: operations
  status: draft
  target_format: markdown
  sample: specdojo:opd-index-sample
  template: specdojo:opd-index-template
  translated_from:
    locale: ja
    source_hash: 389feb495611359131ade161aff8d3462bd982a470901994624e8ecebeec2b18
    date: "2026-12-29"
---

# Operations Policy and Design (Overall Structure) Rulebook

This rulebook defines the criteria for writing `opd-index`, the authoritative source for the policy and controls of steady-state operation.

## 1. General policy

- Define the quality criteria, demarcation of responsibilities, change management, and recovery policy of operation with conditions that can be assessed, and make the document one used for decisions in steady-state operation.
- The template declared in the frontmatter is the authoritative source for the order of headings, the columns of the tables, and the outline of the entry fields, and this rulebook defines the acceptance criteria of each section and the criteria for filling it in.
- **Common operation**: Follow the member definitions of the adopting project for roles, and the [[specdojo:document-metadata-standard|Document Metadata Standard]] for `status`, approval, revision and retirement, and carrying over unresolved matters. After creating or revising the document, pass the Markdown notation and frontmatter checks in the `Validation` section of the [[specdojo:document-metadata-standard|Document Metadata Standard]].

## 2. Position in the documentation and term definitions

Make `opd-index` the entry point and the authoritative source for the policy; `opd-<term>` covers the differences (additions, elaborations, and exceptions), and `opr-*` covers the execution procedures and evidence. `otp-*` covers temporary arrangements in the migration period (such as hypercare), which are out of scope of this document.

| Term    | Meaning in this document                                                                                                  |
| ------- | ------------------------------------------------------------------------------------------------------------------------- |
| SLO     | An internal numerical target that the operations side holds itself to                                                     |
| SLA     | An external promise agreed with users or contractors, which includes how to handle not meeting it                         |
| KPI     | A management indicator for tracking the progress of improvement in operation (not meeting it has no contractual handling) |
| RACI    | The assignment of Responsible (R), Accountable (A), Consulted (C), and Informed (I) for each piece of work                |
| RTO/RPO | The target time until recovery (RTO), and the point in time that sets the data loss tolerated (RPO)                       |

## 3. File naming and IDs

- Make the ID `opd-index`, and the ID of a separate document `opd-<term>` (kebab-case).
- The recommended filename is the ID with `.md`.
- The recommended location is `docs/ja/product/090-operations/` in the [[specdojo:docs-structure-guide|Documentation Structure Guide]].

## 4. Recommended frontmatter

The [[specdojo:document-metadata-standard|Document Metadata Standard]] and `docs/specdojo/schemas/v1/deliverable-frontmatter.schema.yaml` are the authoritative sources for the types and allowed values of the common fields (such as `id`, `type`, and `status`), and for which fields are required.

| Field      | Value                         | Required | Description                                |
| ---------- | ----------------------------- | -------- | ------------------------------------------ |
| `type`     | `operations`                  | Yes      | Shows that it is an operations deliverable |
| `rulebook` | `specdojo:opd-index-rulebook` | Yes      | Declares the ID of this rulebook           |

## 5. Content requirements

All sections are required. If there is no applicable operation, keep the section and show “Out of scope” with the reason; for content placed in a separate document, a reference to the `opd-<term>` satisfies the requirement.

| Section | Content                                                                                               | Required |
| ------- | ----------------------------------------------------------------------------------------------------- | -------- |
| 1       | Overview (index)                                                                                      | Yes      |
| 2       | Scope and premises of operations                                                                      | Yes      |
| 3       | SLO, SLA, and KPI                                                                                     | Yes      |
| 4       | Organization and demarcation of responsibilities (RACI, on-call duty, and escalation)                 | Yes      |
| 5       | Monitoring and alert policy (indicators, thresholds, notification destinations, and initial response) | Yes      |
| 6       | Incident response policy (priority, stop decisions, and announcements)                                | Yes      |
| 7       | Change management (releases, configuration changes, approval, and rollback)                           | Yes      |
| 8       | Backup and restore policy (RTO/RPO)                                                                   | Yes      |
| 9       | Permission and account operations (account audit and audit logs)                                      | Yes      |
| 10      | Periodic operations policy (batches and inspections)                                                  | Yes      |
| 11      | Inquiry handling policy (contact point, classification, and response targets)                         | Yes      |
| 12      | Links to related documents (`opr-index` and others)                                                   | Yes      |

## 6. Writing guidance

- In the scope and premises of operations, show the target system, what is out of scope, the operating hours, and the external services taken as premises.
- Make the standard columns of SLO, SLA, and KPI “Indicator, target value, measurement period, measurement method, evidence, and assessor”, and distinguish in each row whether it is an SLO, an SLA, or a KPI. Good example: “Availability, 99.9% or more, monthly, aggregation of the uptime rate from monitoring, monitoring report, operations manager.” Bad example: “Aim for stable operation.”
- For the organization, show the RACI, on-call duty, and the escalation conditions by priority; for monitoring, incidents, and change management, show the conditions, decision makers, and notification destinations. Write owners, decision makers, and notification destinations as Role names or contact point names. Good example: “For P1, contact the Ops Lead within 15 minutes.” Bad example: “Consult a superior as needed.”
- In change management, show the range of changes that need approval, the approvers, and the rollback conditions.
- For recovery, show the RTO/RPO and how often restoration is verified.
- In permission and account operations, show the frequency of the account audit, the approvers of granting and revocation, and the retention period of the audit logs.
- In the periodic operations policy, show the cycle, the handling on failure, and the verifier for each batch and inspection.
- In the inquiry handling policy, show the contact point, the classification of inquiries, and the response target for each class. Call only targets agreed with external parties an SLA.
- In the related links, include `opr-index` and the separate documents, and if there are no separate documents, say so.

## 7. Prohibited content

| Prohibited content                                                                                       | Reason                                                                                                        |
| -------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Writing command sequences or step-by-step checklists (delegate procedures to `opr-*`)                    | The authoritative source for the policy and the procedures is duplicated, and one of them is left behind      |
| Defining an SLO, SLA, or KPI only in vague words without numbers or a measurement period                 | Whether it is met cannot be assessed                                                                          |
| Finalizing the document with the demarcation of responsibilities or escalation conditions left undefined | The decision maker and the contact are not determined during an incident, and the initial response is delayed |
| Omitting the approver or the rollback conditions of changes                                              | The decision to revert cannot be made when a change fails                                                     |
| Writing the names or contact details (phone numbers or email addresses) of individuals                   | Personal information leaks on publication or distribution, and a revision is needed at every personnel change |
