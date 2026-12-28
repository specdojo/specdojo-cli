---
specdojo:
  id: specdojo:opr-index-rulebook
  type: rulebook
  deliverable_type: operations
  status: draft
  target_format: markdown
  sample: specdojo:opr-index-sample
  template: specdojo:opr-index-template
  translated_from:
    locale: ja
    source_hash: 911f971f9aa8073c80dfec574ae694434f2bf13f6115966bdd4778700769c94b
    date: "2026-12-28"
---

# Operations Procedure (Overall Structure) Rulebook

These rules define the criteria for describing `opr-index` so that operators can reproduce the work and the evidence.

## 1. General policy

- Make this document the authoritative source for the execution procedures and evidence, used to decide under which conditions and how to perform operations work such as inspections, incidents, and changes, and what to keep as evidence. Follow `opd-*` (`opd-index` and the separate volumes `opd-<term>`) for policy and controls.
- The template declared in the frontmatter is the authoritative source for the order of headings, the columns of the tables, and the outline of the entry fields, and this rulebook defines the acceptance criteria of each section and the criteria for filling it in.
- **Common operation**: Follow the member definitions of the adopting project for roles, and the [[specdojo:document-metadata-standard|Document Metadata Standard]] for `status`, approval, revision and retirement, and carrying over unresolved matters. After creation and revision, pass the Markdown notation and frontmatter checks in the `Validation` section of the [[specdojo:document-metadata-standard|Document Metadata Standard]] without errors.

## 2. Position in the documentation and term definitions

`opd` (Operations Policy and Design) covers the policy and controls of operations, and `opr` (Operations Procedure Runbook) covers the execution procedures based on the policy, and the evidence.

| Document     | What it covers                                                                                                                                                                                           |
| ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `opd-*`      | Decision criteria and controls (SLO/SLA, approvers, stop decisions). Do not write procedures                                                                                                             |
| `opr-index`  | The entry point to the procedures, the common conventions (columns of the procedure tables, evidence, handling of priority), and the procedures in the sections that are not split into separate volumes |
| `opr-<term>` | A separate volume that, on the premise of the common conventions of `opr-index`, describes only the concrete procedures and individual decisions of one work area                                        |

Split a section into a separate volume when the procedures of the work area (such as incidents, monitoring, batches, permissions, inquiries, and changes) are revised independently. Leave the evidence and the links to related documents in `opr-index` as common conventions.

## 3. File naming and IDs

- Make the ID `opr-index` for a product document, or `<project-id>:opr-index` for a project-specific deliverable, and make it match the declaration in the deliverable catalog. Make the ID of a separate volume `opr-<term>` (kebab-case), with the same qualification policy.
- A filename of `.md` with the same name as the local part of the ID (`opr-index.md` / `opr-<term>.md`) is recommended.
- For the location, `docs/ja/product/090-operations/` in the [[specdojo:docs-structure-guide|Documentation Structure Guide]] is recommended.

## 4. Recommended frontmatter

The [[specdojo:document-metadata-standard|Document Metadata Standard]] and `docs/specdojo/schemas/v1/deliverable-frontmatter.schema.yaml` are the authoritative sources for the types and allowed values of the common fields (such as `id`, `type`, and `status`), and for which fields are required.

| Field      | Value                         | Required | Description                           |
| ---------- | ----------------------------- | -------- | ------------------------------------- |
| `type`     | `operations`                  | Yes      | Indicates a deliverable of operations |
| `rulebook` | `specdojo:opr-index-rulebook` | Yes      | Declares the ID of this rulebook      |

## 5. Content requirements

All sections are required. If there is no corresponding work, keep the section and show “Out of scope” and the reason; for procedures split into a separate volume, a reference to `opr-<term>` meets the requirement.

| Section | Content                                                                    | Required | Acceptance criteria                                                                                             |
| ------- | -------------------------------------------------------------------------- | -------- | --------------------------------------------------------------------------------------------------------------- |
| 1       | Overview (index)                                                           | Yes      | Target operations, purpose, and usage situations                                                                |
| 2       | Scope and premises of the procedures                                       | Yes      | What is in and out of scope, time slots, permissions, and environment                                           |
| 3       | Daily/weekly/monthly inspection procedures                                 | Yes      | What is inspected, operations, and assessment for each frequency                                                |
| 4       | Incident response procedures (P1/P2…, isolation, first response, recovery) | Yes      | SLA of the initial action by priority, operations by stage, and conditions and contact points for contact       |
| 5       | Alert handling procedures (check → interim response → permanent response)  | Yes      | Operations of each stage, and conditions for ending as a false positive                                         |
| 6       | Backup check and restore procedures (including drills)                     | Yes      | Check, restoration operations, frequency of drills, and assessment of whether the recovery targets are achieved |
| 7       | Batch reruns and handling of failures                                      | Yes      | Rerun conditions, maximum number of runs, idempotency, and response when the maximum is reached                 |
| 8       | Operational change work (setting changes, deployment, rollback)            | Yes      | Approver, conditions for performing it, and conditions and operations for rollback                              |
| 9       | Procedures for granting and revoking accounts                              | Yes      | Request, approval, execution, verification of permissions, and recording                                        |
| 10      | First-response procedures for inquiries (templates, knowledge)             | Yes      | Classification, example answers, knowledge to refer to, and conditions and contact points for handoff           |
| 11      | Evidence (logs, tickets, checklists, records of execution)                 | Yes      | Storage location, retention period, who may view it, and identifiers such as `ticket_id` / `run_id`             |
| 12      | Links to related documents (see `opd-index`)                               | Yes      | Navigation links to the policy and the separate volumes (also state when there are no separate volumes)         |

## 6. Writing guidance

- Check the policy and scope, and then make the content concrete in the order of procedures, evidence, and links to related documents. For undecided conditions, leave the open question and its impact on operations in the relevant section.
- Make “Performed by, input conditions, operation, completion condition, evidence” the standard columns of a procedure table. Good example: “Person on duty; rerun done; compare the result by the execution ID; successful with no duplicates; execution log”. Bad example: “Rerun as appropriate”.
- Write who performs the work, approvers, contacts, and handoff destinations as Role names or contact point names, and write accounts to be granted as the type of permission. Good example: “For P1, contact the Ops Lead contact point within 15 minutes”, “Grant the administrator permission”. Bad example: “Call Yamada on their mobile phone”, “Grant by listing the login names of individuals”.
- For the acceptance check, run or rehearse each procedure in the verification environment, and compare the completion condition and the evidence. It passes if the operations, decisions, and records can be reproduced, including the branches for abnormal situations, and they match `opd-*`.

## 7. Prohibited content

| Prohibited content                                                                                  | Reason                                                                                                                               |
| --------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| Finalizing the document while the incident response by priority is still undefined                  | Because the initial action and contact cannot be decided during an incident                                                          |
| Omitting the evidence requirements (storage location and identifiers)                               | Because it cannot be verified later that the work was performed                                                                      |
| Defining procedures of its own that contradict `opd-*`                                              | Because the authoritative sources for the policy and the procedures disagree, and it is not settled which to follow                  |
| Writing names of individuals, contact details of individuals, or account identifiers of individuals | Because personal information leaks when the document is published or distributed, and a revision is needed at every personnel change |
