---
specdojo:
  id: specdojo:otp-index-rulebook
  type: rulebook
  deliverable_type: operations
  status: draft
  sample: specdojo:otp-index-sample
  translated_from:
    locale: ja
    source_hash: 840dddde1b24ecdc7bf07c167aab3d486f185660858e77fcf88e5333b5f7cb9f
    date: "2026-12-28"
---

# Operations Transition Plan (Including Hypercare) Rulebook

This document defines the rules for creating `otp-index` (the entry point and common SSOT of the operations transition plan) at a consistent level of detail.

## 1. General policy

- Make `otp-index` the entry point that defines the common policy and the basis for decisions (monitoring, contact points, initial reinforced staffing, and closing conditions) that apply until operations after the switchover are stable. “Initial reinforced staffing” in this document refers to the duty roster and response targets of the hypercare period. Response targets are internal guidelines for response and recovery, and are distinguished from an SLA, which is a promise to external parties.
- Delegate the operational details of each target to `otp-<term>`, and write only the common operation and the navigation links in `otp-index`.
- **Common operation**: Follow the member definitions of the adopting project for role assignments, and the [[specdojo:document-metadata-standard|Document Metadata Standard]] for the promotion and approval of `status`, revision and retirement, and carrying unresolved matters over to the register; do not rephrase them in this document or in the deliverables.

## 2. Position in the documentation

| Document                   | Role                                                                                                |
| -------------------------- | --------------------------------------------------------------------------------------------------- |
| `mip-index`                | Agreement on the migration plan, success conditions, and hypercare policy                           |
| `cop-index`                | Execution plan (runbook) of the switchover on the day. This document takes over after it            |
| `otp-index`                | Common design of the operations transition (this document)                                          |
| `otp-<term>`               | Operational details of each target (monitoring, contact points, duty roster, procedure differences) |
| `mtp-index` / `mtp-<term>` | Rehearsal plan and evidence                                                                         |

## 3. File naming and IDs

- **Document ID**: Make it `<project-id>:otp-index` for a project-specific deliverable (e.g. `prj-0001:otp-index`), and make it match the declaration in the deliverable catalog.
- **Filename**: Follow `path` in the deliverable catalog; `otp-index.md` is the basic form.
- **Separate volumes**: Make the ID of a separate volume for a target `<project-id>:otp-<term>`, with `<term>` in lowercase kebab-case.

## 4. Recommended frontmatter

The [[specdojo:document-metadata-standard|Document Metadata Standard]] and `docs/specdojo/schemas/v1/deliverable-frontmatter.schema.yaml` are the authoritative sources for the types and allowed values of the common fields (such as `id`, `type`, and `status`), and for which fields are required.

| Field      | Value                         | Required | Description                                                                                                                                                                                                  |
| ---------- | ----------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `type`     | `operations`                  | Yes      | Indicates a deliverable of operations                                                                                                                                                                        |
| `rulebook` | `specdojo:otp-index-rulebook` | Yes      | Declares the ID of this rulebook                                                                                                                                                                             |
| `based_on` | IDs of created documents      | Optional | List the IDs of created documents actually read and used as the basis (such as `cop-index`). Follow “Allowed range of `based_on`” in the [[specdojo:document-metadata-standard\|Document Metadata Standard]] |

```yaml
---
specdojo:
  id: prj-0001:otp-index
  type: operations
  status: draft
  rulebook: specdojo:otp-index-rulebook
  based_on:
    - prj-0001:cop-index
---
```

## 5. Content requirements

All of the following 11 sections are required in the body.

| Section                                                             | Acceptance criteria                                                                                                                                           |
| ------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Overview (index)                                                    | Shows the purpose of stabilizing operations and the scope of application in 1 to 3 lines, and makes it clear that the details are in `otp-<term>`             |
| Monitoring/alerts                                                   | The indicator, threshold, notification destination, and initial action rule for each monitoring target are clear from a table                                 |
| Backup/restore                                                      | The frequency, storage location, retention period, and person responsible for restores are clear                                                              |
| Permission/account migration                                        | The differences between old and new permissions, the migration timing, and the verification method are clear                                                  |
| Changes to operations procedures                                    | For each procedure, the old, the new, the reason for the change, the impact, and the reference are clear from a table                                         |
| Contact for inquiries/first response                                | The reception hours, channel, priority classification, and escalation condition are clear                                                                     |
| Incident response flow                                              | The flow of decision, contact, recovery, and reporting, and the chain of command are clear                                                                    |
| Initial reinforced staffing (period, duty roster, response targets) | The hypercare period, who is on duty in which time slot, the response targets, and who decides on the end are clear from a table                              |
| Stop/reference policy for the old system                            | When it is stopped, whether and for how long it can be referred to, and the archive policy are clear                                                          |
| Conditions for closing after the migration is complete              | The measurable completion conditions, who decides on closing, and the final reports are clear                                                                 |
| Related documents                                                   | There are navigation links to each `otp-<term>` and to the preceding and subsequent documents. If there are no separate volumes, write `(this document only)` |

## 6. Writing guidance

See the sample declared in `sample` in the frontmatter for the completed example as a whole. Follow the decision criteria below in each section.

- **Separate facts and assumptions**: Do not mix agreed values (period, response targets, thresholds) and provisional values. Mark provisional ones with `_ASSUMPTION_`, and ones not agreed on with `_UNDECIDED_`.
- **Write the decision maker**: For the escalation contact, the end of hypercare, and closing, write the role that decides in the section.
- **Write with thresholds and deadlines**: Write with numbers, times, and counts, not “early” or “depending on the situation”.

| Section                                                | Good example                                                                                                                                       | Bad example                                 |
| ------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| Monitoring/alerts                                      | When API 5xx exceeds 1% on a 5-minute average, notify #ops, and for P1 give the first response within 30 minutes                                   | Respond promptly if there is an abnormality |
| Initial reinforced staffing                            | For 2 weeks after the switchover, 2 people from 8:00 to 20:00, and on call at night. The person responsible for operations decides on an extension | Respond with ample staff for the time being |
| Conditions for closing after the migration is complete | No serious incidents for 30 consecutive days, and inquiries are 5 or fewer on a daily average                                                      | Close when operations are stable            |

## 7. Prohibited content

| Prohibited content                                                                           | Reason                                                                                                                                                           |
| -------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Duplicating individual operational details that must be delegated to `otp-<term>`            | Because they disagree with the separate volumes, and one of them is left behind at a revision                                                                    |
| Leaving any of monitoring, contact points, response targets, or closing conditions undefined | Because the start and end of hypercare and the first response cannot be decided                                                                                  |
| Not having navigation links to `otp-<term>`                                                  | Because the details of each target cannot be reached from this document, which is the entry point                                                                |
| Writing long, implementation-dependent procedures or code in the body                        | Because it becomes duplicate maintenance with the runbooks and procedure documents                                                                               |
| Writing names of individuals, phone numbers, or personal email addresses                     | Because the document cannot be published or distributed, and revisions are missed at personnel changes. Write role names and the channel names of contact points |
