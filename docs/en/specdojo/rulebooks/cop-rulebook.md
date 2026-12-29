---
specdojo:
  id: specdojo:cop-rulebook
  type: rulebook
  deliverable_type: operations
  status: draft
  sample: specdojo:cop-sample
  template: specdojo:cop-template
  translated_from:
    locale: ja
    source_hash: 106a312222cfedf2047a1307d3698c6aed8fbf2bee3240de4f4de944738800ea
    date: "2026-12-29"
---

# Cutover Plan Rulebook

These rules define the criteria for describing the cutover plan for each target, `cop-<term>`, as a runbook with which the switchover on the day can be executed to the minute and in which the target-specific decisions, rollback, and contacts are clear.

## 1. General policy

- **Purpose and scope of application**: When there are multiple targets (waves, areas, sites, or groups of systems), create a `cop-<term>` for each target. Define the timeline of the day, the work procedure, the decision points (GO/NO-GO), the rollback, the contact chain, and the announcement at a target-specific level of detail.
- **References to the authoritative sources and boundary of responsibilities**: `cop-index` is authoritative for the overall premises, common rules, and decision framework, and `mip-index` for the success conditions and the minimum conditions for GO/NO-GO; do not restate or contradict them in `cop-<term>`. `cop-index` holds the events and decision points that span the targets, and the decision conditions, owners, contacts, execution conditions, decisions on failure, and announcements that are common to multiple targets; in `cop-<term>`, write only target-specific work and additions.
- **Reference for the times**: Follow `cop-index` for the reference for the relative times (the point in time that T refers to) and their format.
- **Common operation**: Follow the member definitions of the adopting project for role assignments, and the [[specdojo:document-metadata-standard|Document Metadata Standard]] for the promotion and approval of `status` and for revision and retirement; do not rephrase them in this document or in the deliverables.
- **Records on the day**: Record the results of the GO/NO-GO decisions in `decision` items in the project register, and the issues of the day and unresolved matters in `issue` items, with the Role code of the decision maker or the person who responds. Write only where to report and where to record in this document.
- **Verification**: Bring the errors to 0 with the Markdown notation and frontmatter checks in the `Validation` section of the [[specdojo:document-metadata-standard|Document Metadata Standard]]. There is no machine verification of the presence and order of the required sections, so check them with a grade.

## 2. Position in the documentation

| Deliverable               | Relationship with `cop-<term>`                                                                         |
| ------------------------- | ------------------------------------------------------------------------------------------------------ |
| `cop-index`               | Takes the overall policy and common decisions from it, and defines only the target-specific procedures |
| `mip-index`               | Takes the success conditions, the outline of the cutover, and the rollback policy from it              |
| `dmd-index`, `dmd-<term>` | Takes the procedures for extraction, loading, and comparison and the time required from them           |
| `mtp-index`, `mtp-<term>` | Makes passing the rehearsal an execution condition, and confirms the times and decision conditions     |
| `otp-index`, `otp-<term>` | Hands over to the monitoring and operations contact points after the switchover                        |

When a related document changes, or when you change a decision point, time, or procedure in this document, list the affected side in “Related documents” and revise it. When you change the required sections or the frontmatter conventions of this document, align the structure of the sample in the same change.

## 3. File naming and IDs

- Make the `id` `cop-<term>` (`<project-id>:cop-<term>` for a project-specific deliverable), and make it match the declaration in the deliverable catalog (e.g. `cop-cutover-day`, `cop-wave1`).
- Make the filename unique within the project, such as `cop-<term>.md`. Use a lowercase kebab-case noun phrase describing the target for `<term>`. If the glossary contains the same concept, follow its terminology.

## 4. Recommended frontmatter

The [[specdojo:document-metadata-standard|Document Metadata Standard]] and `docs/specdojo/schemas/v1/deliverable-frontmatter.schema.yaml` are the authoritative sources for the types and allowed values of the common fields (such as `id`, `type`, and `status`), and for which fields are required.

| Field               | Value                                                                  | Required | Description                                                                                                                                                                                                                               |
| ------------------- | ---------------------------------------------------------------------- | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `specdojo.type`     | `operations`                                                           | Yes      | -                                                                                                                                                                                                                                         |
| `specdojo.rulebook` | `specdojo:cop-rulebook`                                                | Yes      | Do not place a `title`                                                                                                                                                                                                                    |
| `specdojo.based_on` | IDs of created deliverables used directly for the switchover decisions | Optional | List only created deliverables used directly for the switchover decisions, such as `cop-index`, `mip-index`, and `dmd-*`. Follow “Allowed range of `based_on`” in the [[specdojo:document-metadata-standard\|Document Metadata Standard]] |

## 5. Content requirements

Place the following 10 sections in the body in this order; all of them are required. For content that is the same as in `cop-index`, do not restate the values; write “Follow `cop-index`”. For the decision points of `cop-index`, write in the timeline of the day the time and number that show their place in the work, write in the switchover decision points the evidence checked for the target, and follow `cop-index` for the conditions.

| Section                                                  | Content and acceptance criteria                                                                                                                                                                                                                   |
| -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Overview (`<term>`)                                      | Shows the target and purpose of the switchover, and what is out of scope and the boundary of responsibilities, in one to three lines. If there is an undecided open question, write the open question and its impact with `_UNDECIDED_`           |
| Timeline of the day                                      | The columns are “Time (relative) / Event / Completion condition / Decision point”. Write it to the minute                                                                                                                                         |
| Work procedure checklist                                 | The columns are “Step / Work / Performed by / Evidence / Notes”. Write it in order, and write who performs each step with the roles in the member definitions                                                                                     |
| Owners / contact chain                                   | The columns are “Role / Owner / Contact / Notes”. Include the escalation contact and where the decision results and progress are reported. Write contacts as channels or on-call schedules                                                        |
| Execution conditions (conditions to complete in advance) | The conditions completed in advance, the dependencies on the work of other teams and on later plans, the handling when they are not met (postponement or alternative procedure), and the decision maker                                           |
| Switchover decision points (GO/NO-GO)                    | The columns are “Decision point / Condition / Decision maker / Handling on failure”. Write conditions in terms of what is compared, thresholds, and evidence; the handling on failure is one of rollback, postponement, or alternative procedure  |
| Rollback procedure                                       | The conditions for invoking it (decision point and event), the recovery policy (such as returning to the old system, restoring connections, and invalidating loaded data), and who performs each step, its evidence, and its completion condition |
| Decisions on failure and escalation                      | The criteria for deciding on severity, SLO deviation, and the prospect of recovery, and the contact path                                                                                                                                          |
| Announcement (user notice / downtime notice)             | Who is notified, the means, and the timing; the downtime, range of impact, and contact for inquiries; and the evidence of delivery                                                                                                                |
| Related documents                                        | The navigation link to `cop-index`, and the `mip-index`, `mtp-index`, `dmd-*`, and `otp-*` used in this document                                                                                                                                  |

## 6. Writing guidance

### 6.1. Timeline of the day and decision points

- **Decision criterion**: The time, conditions, and handling on failure of each decision point match between the timeline and the table of decision points, and anyone who looks at the conditions reaches the same pass/fail decision. For the decision points of `cop-index`, the time and number also match `cop-index`.
- **Good example**: “T-60 minutes / Load into the new DB / Load log OK / GO3” and “GO3 / The number of loaded records matches the number of extracted records, and there are 0 mismatches in the comparison report / PO / Rollback (invalidate the loaded data, continue with the old system)”. For a decision point of `cop-index`, “GO2 / Follow `cop-index`. Check with the comparison sheet of inventory quantities / Follow `cop-index` / Follow `cop-index`”.
- **Bad example**: “In the morning / Switchover work / Go on when it is complete” and “GO3 / The loading has no problems” (not to the minute, and without a basis for the decision).

### 6.2. Owners and announcement

- **Decision criterion**: Who performs the work and who decides can be looked up uniquely by role, and contacts are limited to channels and on-call schedules. Do not write personal phone numbers or email addresses in the deliverable, regardless of whether it is placed in a public repository. The announcement contains only the information that users need for their decisions.
- **Good example**: “Announced by a notice in the shop at 18:00 on the previous day. Service stops from 9:00 to 10:00 the next day, and only cash is accepted during that time. Inquiries are accepted at the counter in the shop”.
- **Bad example**: Write the personal phone number of a person in charge in the table of the contact chain or in the announcement. Write the internal work procedure in the announcement.

## 7. Prohibited content

| Prohibited content                                                                      | Reason                                                                             |
| --------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| Not writing the timeline of the day to the minute                                       | Because it cannot be ensured that it can be executed                               |
| Omitting the conditions for invoking the rollback or its procedure                      | Because no decision can be made on failure                                         |
| Writing decision conditions in words without anything to compare, such as “no problems” | Because GO/NO-GO changes with the person who decides                               |
| Not writing the announcement, or mixing internal-only information into it               | Because it leads to confusion among users and leaks of information                 |
| Writing personal phone numbers or email addresses                                       | Because personal information leaks when the document is published or distributed   |
| Duplicating the common policy of `cop-index`, or contradicting `mip-index`              | Because the SSOT breaks down, and people refer to different information on the day |
