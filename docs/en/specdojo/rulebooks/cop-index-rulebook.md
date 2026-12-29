---
specdojo:
  id: specdojo:cop-index-rulebook
  type: rulebook
  deliverable_type: operations
  status: draft
  sample: specdojo:cop-index-sample
  template: specdojo:cop-index-template
  translated_from:
    locale: ja
    source_hash: b556915030766981c7cdab9c2da4be4d9bb7f2c4399cd793e147cc757753b0f3
    date: "2026-12-29"
---

# Cutover Plan (Production Switchover Procedure) Rulebook

These rules define the criteria for describing `cop-index`, the overall SSOT of the cutover plan, in a form with which the switchover on the day can be executed to the minute and in which decisions, responsibilities, and rollback are clear.

## 1. General policy

- **Level of description**: Write at a level of detail at which, on the day, the times, decisions, rollback, and contacts can be decided by looking only at this document and its separate volumes.
- **Relationship with the separate volumes**: Even when there are separate volumes (`cop-<term>`), `cop-index` is authoritative for the overall premises and the decision framework. In the timeline of the day, the work procedure, and the rollback procedure, write only the events and decision points that span the targets, and satisfy target-specific work with a reference to the separate volume. Write in this document the decision conditions, owners, contacts, execution conditions, decisions on failure, and announcements that are common to multiple targets. When there are no separate volumes, write everything in this document.
- **Reference for the times**: Decide in this document the reference for the relative times (the point in time that T refers to) and their format, and use the same reference and format in the separate volumes.
- **Handoff of the decisions and issues of the day**: The decision maker of each decision point copies the results of the GO/NO-GO decisions and the invocation of the rollback to `decision` items in the project register, and the failures of the day and the remaining work to `issue` items, by the report that the switchover has ended. Write in this document the items they are copied to, and do not add the decision results.
- **Common operation**: Follow the member definitions of the adopting project for role assignments, and the [[specdojo:document-metadata-standard|Document Metadata Standard]] for the promotion and approval of `status` and for revision and retirement; do not rephrase them in this document or in the deliverables.

## 2. Position in the documentation

| Deliverable               | Relationship with `cop-index`                                                       |
| ------------------------- | ----------------------------------------------------------------------------------- |
| `mip-index`               | Takes the success conditions, outline, decision points, and rollback policy from it |
| `dmd-index`, `dmd-<term>` | Takes the procedures of the data migration and the time required from them          |
| `mtp-index`, `mtp-<term>` | Confirms the times and decision conditions with the results of the rehearsal        |
| `otp-index`, `otp-<term>` | Hands over to the monitoring and operations contact points after the switchover     |

When a related document changes, or when you change a decision point, time, or procedure in this document, list the affected side in “Related documents” and revise it.

## 3. File naming and IDs

- Make the `id` `cop-index` (`<project-id>:cop-index` for a project-specific deliverable), and make it match the declaration in the deliverable catalog.
- Make the filename `cop-index.md`.

## 4. Recommended frontmatter

The [[specdojo:document-metadata-standard|Document Metadata Standard]] and `docs/specdojo/schemas/v1/deliverable-frontmatter.schema.yaml` are the authoritative sources for the types and allowed values of the common fields (such as `id`, `type`, and `status`), and for which fields are required.

| Field               | Value                                                                  | Required | Description                                                                                                                                                                                |
| ------------------- | ---------------------------------------------------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `specdojo.type`     | `operations`                                                           | Yes      | -                                                                                                                                                                                          |
| `specdojo.rulebook` | `specdojo:cop-index-rulebook`                                          | Yes      | Do not place a `title`                                                                                                                                                                     |
| `specdojo.based_on` | IDs of created deliverables used directly for the switchover decisions | Optional | List only created deliverables used directly for the switchover decisions. Follow “Allowed range of `based_on`” in the [[specdojo:document-metadata-standard\|Document Metadata Standard]] |

After editing, compare the frontmatter with the declaration of the rulebook with the frontmatter check in the `Validation` section of the [[specdojo:document-metadata-standard|Document Metadata Standard]]. It passes with exit code 0; correct errors to match the declared values and allowed keys shown.

## 5. Content requirements

Place the following 10 sections in the body in this order; all of them are required.

| Section                                                  | Content and acceptance criteria                                                                                                                                                             |
| -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Overview (index)                                         | Shows the target and purpose of the switchover, and the systems, business operations, and work that are out of scope, in one to three lines                                                 |
| Timeline of the day                                      | The columns are “Time (relative) / Event / Completion condition / Decision point”. Write it to the minute                                                                                   |
| Work procedure checklist                                 | The columns are “Step / Work / Performed by / Evidence / Notes”. Write it in order                                                                                                          |
| Owners / contact chain                                   | The columns are “Role / Owner / Contact / Notes”. Include the escalation contact. Write owners and contacts as roles and contact points                                                     |
| Execution conditions (conditions to complete in advance) | The conditions completed in advance, the handling when they are not met (postponement or alternative procedure), and the decision maker                                                     |
| Switchover decision points (GO/NO-GO)                    | The columns are “Decision point / Condition / Decision maker / Handling on failure”. The handling on failure is one of rollback, postponement, or alternative procedure                     |
| Rollback procedure                                       | The conditions for invoking it, the recovery policy (such as returning to the old system and restoring connections), and who performs each step, its evidence, and its completion condition |
| Decisions on failure and escalation                      | The criteria for deciding on severity, SLO deviation, and the prospect of recovery, and the contact path                                                                                    |
| Announcement (user notice / downtime notice)             | Who is notified, the means, and the timing; the downtime, range of impact, and contact for inquiries; the evidence of delivery; and the renewed announcement when the plan changes          |
| Related documents                                        | The navigation links to the separate volumes and to what must be revised. If there are no separate volumes, write “(this document only)”                                                    |

## 6. Writing guidance

See the sample declared in `sample` in the frontmatter for the completed example.

### 6.1. Timeline of the day and decision points

- **Decision criterion**: The time, conditions, and handling on failure of each decision point match between the timeline and the table of decision points.
- **Good example**: “T+30 minutes / Stop accepting orders in the old system / There are 0 unprocessed orders / GO1” and “GO1 / There are 0 unprocessed orders / Shop owner / Postponement (resume accepting orders in the old system)”.
- **Bad example**: “In the morning / Switchover work / Go on when it is complete” (not to the minute, and without a decision point).

### 6.2. Owners / contact chain

- **Decision criterion**: Contacts are limited to the contact points of roles (a business phone or a chat channel), personal phone numbers and private addresses are placed in an internal contact list outside the repository, and only the name of that list is written.
- **Good example**: “Person responsible for the switchover / Shop owner / Chat channel for the switchover / If not reachable, the landline of the shop”.
- **Bad example**: “Person responsible for the switchover / Taro Yamada / 090-xxxx-xxxx” (personal information appears in a document that is published).

### 6.3. Rollback procedure

- **Decision criterion**: The conditions for invoking it match “Handling on failure” of the decision points, each step has who performs it, its evidence, and its completion condition, and the procedure ends with a step to confirm that business could be resumed on the old system.
- **Good example**: “Invoked when GO2 fails / 1. Return the connection destination of the register to the old system (developer, photo of the settings screen) 2. One test entry in the old system (shop owner, receipt) → Completion condition: checkout is possible in the old system”.
- **Bad example**: “If there is a problem, put it back” (no conditions for invoking it, procedure, or completion condition).

### 6.4. Decisions on failure and escalation

- **Decision criterion**: For each severity, whether to choose continuation, rollback, or postponement can be decided from the SLO deviation and the expected time to recovery, and the contact path matches the roles in “Owners / contact chain”.
- **Good example**: “Checkout is impossible for more than 15 minutes, and there is no prospect of recovery → severity high, and the person responsible for the switchover decides on the rollback”.
- **Bad example**: “The people concerned discuss serious failures” (there is no criterion or decision maker, so it cannot be decided on the day).

### 6.5. Announcement

- **Decision criterion**: Users can judge the downtime, the impact, and the contact for inquiries, and no internal contacts or work procedures are written.
- **Good example**: “Announced by a notice in the shop at 18:00 on the previous day. Service stops from 9:00 to 10:00 the next day, and only cash is accepted during that time. Inquiries are accepted at the counter in the shop”.
- **Bad example**: Write the personal phone number of a person in charge or the internal work procedure in the announcement.

## 7. Prohibited content

| Prohibited content                                                                 | Reason                                                                                        |
| ---------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| Not writing the timeline of the day to the minute                                  | Because it cannot be ensured that it can be executed                                          |
| Omitting the conditions for invoking the rollback or its procedure                 | Because no decision can be made on failure                                                    |
| Not writing the announcement, or mixing internal-only information into it          | Because it leads to confusion among users and leaks of information                            |
| Making the decision conditions contradict `mip-index` or the separate volumes      | Because the SSOT breaks down, and people refer to different information on the day            |
| Also writing target-specific work in this document when there are separate volumes | Because only one of them gets corrected, and people refer to different information on the day |
