---
specdojo:
  id: specdojo:otp-rulebook
  type: rulebook
  deliverable_type: operations
  status: draft
  sample: specdojo:otp-sample
  template: specdojo:otp-template
  translated_from:
    locale: ja
    source_hash: b15c2c7603f1a8b3092bb21f6c9ae4af6f72a9f18abfb88d6cd95d352ffa1ec1
    date: "2026-12-29"
---

# Operations Transition Plan Rulebook

These rules define the criteria for describing the operations transition plan for each target, `otp-<term>`, as a plan that keeps operations after the switchover from being interrupted and that can withstand the initial defects and the increase in inquiries with a target-specific team structure.

## 1. General policy

- **Purpose and scope of application**: Create an `otp-<term>` for each operations area, site, group of systems, or operations domain, and define the target-specific content, such as the monitoring targets, contact points, duty roster, and procedure differences.
- **References to the authoritative sources and boundary of responsibilities**: `otp-index` is authoritative for the common policy on the hypercare period, response targets, priority classification, and closing conditions. In `otp-<term>`, do not restate the common policy; write only target-specific additions and the differences that override the common policy (with reasons).
- **Common operation**: Follow the member definitions of the adopting project for role assignments, and the [[specdojo:document-metadata-standard|Document Metadata Standard]] for the promotion and approval of `status`, revision and retirement, and carrying unresolved matters over to the register; do not rephrase them in this document or in the deliverables.

## 2. Position in the documentation

| Deliverable               | Relationship with `otp-<term>`                                                                                                                       |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `otp-index`               | Takes the common policy on the period, response targets, priority classification, and closing conditions from it, and describes only the differences |
| `mip-index`               | Takes the success conditions and hypercare policy from it                                                                                            |
| `cop-index`, `cop-<term>` | Takes over after the switchover procedure of the day (runbook) is complete                                                                           |
| `mtp-index`, `mtp-<term>` | Has the monitoring and procedures confirmed in the rehearsal as its premise                                                                          |
| `dmd-index`, `dmd-<term>` | Takes the premises for retaining and querying old data from them                                                                                     |

## 3. File naming and IDs

- Make the `id` `otp-<term>` (`<project-id>:otp-<term>` for a project-specific deliverable), and make it match the declaration in the deliverable catalog (e.g. `otp-hypercare`, `otp-support-desk`).
- For the filename, follow `path` in the deliverable catalog, and make it `otp-<term>.md`. Use a lowercase kebab-case noun phrase describing the target for `<term>`. If the glossary contains the same concept, follow its terminology. Write the Japanese display name in the H1 (in a document in another language, follow [[specdojo:document-metadata-standard|Document language and substitutions]]).

## 4. Recommended frontmatter

The [[specdojo:document-metadata-standard|Document Metadata Standard]] and `docs/specdojo/schemas/v1/deliverable-frontmatter.schema.yaml` are the authoritative sources for the types and allowed values of the common fields (such as `id`, `type`, and `status`), and for which fields are required.

| Field      | Value                       | Required | Description                                                                                                                                                                                                                                                     |
| ---------- | --------------------------- | -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `type`     | `operations`                | Yes      | Indicates a deliverable of operations. The frontmatter check in the `Validation` section of the [[specdojo:document-metadata-standard\|Document Metadata Standard]] detects a mismatch with the declaration                                                     |
| `rulebook` | `specdojo:otp-rulebook`     | Yes      | Declares the ID of this rulebook                                                                                                                                                                                                                                |
| `based_on` | IDs of created deliverables | Optional | List only created deliverables actually used for the decisions on operations and migration (such as `otp-index`, `mip-index`, and `cop-index`). Follow “Allowed range of `based_on`” in the [[specdojo:document-metadata-standard\|Document Metadata Standard]] |

## 5. Content requirements

Place the following 11 sections in the body in this order as `## <number>. <heading>`; all of them are required. For items that follow the common policy of `otp-index`, do not restate the value, and write “Follow `otp-index`”; write the value and the reason only when overriding it.

| Section                                                             | Purpose and acceptance criteria                                                                                                                                                                                                                            |
| ------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Overview (`<term>`)                                                 | Shows in 1 to 3 lines the purpose of stabilizing operations, the scope (operations area, team, service), and what is out of scope (the range left to other documents, such as `cop-*` for the procedures of the day and `otp-index` for the common policy) |
| Monitoring/alerts                                                   | The columns are “Monitoring target / Indicator/threshold / Notification destination / Initial action rule / Notes”. In the initial action rule, write the deadline for the first response and the escalation condition                                     |
| Backup/restore                                                      | The frequency, storage location, and retention period; the person responsible for restores, the procedure (a reference is allowed), and the completion criterion (integrity check). RTO/RPO are optional                                                   |
| Permission/account migration                                        | The differences between old and new permissions, the migration timing and the handling on the switchover day, and how to verify access with the main roles. Granting of emergency permissions only when applicable                                         |
| Changes to operations procedures                                    | The columns are “Procedure / Old / New / Reason for the change / Impact / Reference”. Place the detailed procedure in the reference                                                                                                                        |
| Contact for inquiries/first response                                | The contact point, reception hours, channel, range of the first response, and escalation condition. For the priority classification, only the differences from `otp-index`                                                                                 |
| Incident response flow                                              | The flow of decision, contact, recovery, and reporting; the escalation contact and decision criteria (severity, range of impact, prospect of recovery); and the chain of command in a serious incident                                                     |
| Initial reinforced staffing (period, duty roster, response targets) | The columns are “Period / Team structure (on duty/time slot) / Response target / Decision maker / Notes”. For the period and response targets, only the differences from `otp-index`; always write the duty roster and who decides on the end              |
| Stop/reference policy for the old system                            | When it is stopped, whether and for how long it can be referred to, the data retention and archive policy, and the contact for inquiries after it is stopped (what can be seen where)                                                                      |
| Conditions for closing after the migration is complete              | The assessment value (such as number of days or cases) and measurement method for each completion condition, who decides on closing, and the final reports (retrospective, handoff to operations, remaining issues)                                        |
| Related documents                                                   | The navigation link to `otp-index`, and the preceding and subsequent documents used in this document                                                                                                                                                       |

## 6. Writing guidance

See the sample declared in `sample` in the frontmatter for the completed example.

### 6.1. Differences from the common policy

- **Decision criterion**: For each item of the period, response targets, priority classification, and closing conditions, it can be read that it is either “Follow `otp-index`” or “the overriding value and the reason”.
- **Good example**: “Follow `otp-index` for the response targets. However, because a stop during business has a large impact on the register in the shop, the first response for P1 is shortened to 15 minutes”.
- **Bad example**: Copy the whole table of the same period and response targets as `otp-index` (when the common policy is revised, one of them is left behind).

### 6.2. Monitoring and decisions during an incident

- **Decision criterion**: The thresholds, deadlines, and decision makers are written as numbers and roles, and anyone who reads them can judge in the same way whether to escalate.
- **Good example**: “When API 5xx exceeds 1% on a 5-minute average, notify #ops, and for P1 give the first response within 30 minutes. If there is no prospect of recovery within 1 hour, the person responsible for operations escalates to the PO”.
- **Bad example**: “If there is an abnormality, respond promptly, and consult a superior as needed”.

### 6.3. Closing conditions

- **Decision criterion**: Each completion condition has an assessment value and a measurement method, and whether things have settled can be judged from records.
- **Good example**: “P1 has been 0 for 30 consecutive days (checked in the incident records), and inquiries are 5 or fewer on the daily average of the last 7 days (checked in the acceptance records of the contact point)”.
- **Bad example**: “Close when inquiries tend to settle and operations are stable”.

### 6.4. How to write the duty roster and contact points

- **Decision criterion**: The duty roster, contact points, chain of command, and responsible persons are written as Role codes or channel names that can be published.
- **Good example**: “On duty: 2 from OPS + 1 from the business. Contact point: #support”.
- **Bad example**: Write names of individuals and personal phone numbers in the duty roster.

## 7. Prohibited content

| Prohibited content                                                                                                         | Reason                                                                                                                                             |
| -------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Not writing the notification destinations or thresholds of monitoring/alerts                                               | Because the initial action is delayed, and the impact of the incident grows                                                                        |
| Omitting the initial reinforced staffing (duty roster and who decides on the end)                                          | Because the increased initial load cannot be withstood, and the end cannot be decided either                                                       |
| Writing the time of the stop of the old system and the reference policy ambiguously                                        | Because it is not settled whom users and operations should ask, which causes confusion                                                             |
| Writing closing conditions without an assessment value and a measurement method                                            | Because it cannot be judged whether things have settled                                                                                            |
| Restating the common policy of `otp-index`, or contradicting it without a reason                                           | Because the authoritative source splits, and one of them is left behind at a revision                                                              |
| Writing information not suitable for publication, such as names of individuals, phone numbers, or personal email addresses | Because the document cannot be published or distributed, and revisions are missed at personnel changes. Write them as Role codes and channel names |
