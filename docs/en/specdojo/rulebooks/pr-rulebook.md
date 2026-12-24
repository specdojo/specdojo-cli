---
specdojo:
  id: specdojo:pr-rulebook
  type: rulebook
  deliverable_type: project
  status: draft
  recipe: not-needed
  sample: specdojo:pr-sample
  template: not-needed
  based_on:
    - specdojo:rulebook-authoring-standard
  translated_from:
    locale: ja
    source_hash: 93007ee4f42f8829a58c9b9cbb788c98a84efbc8d945fe05323bca6e3033e550
    date: "2026-12-23"
---

# Progress Report Rulebook

This rulebook defines the writing criteria for a progress report, which records the completed work, the work in progress, the risks and issues, and the plan for the next period for each reporting period, in a form that can be compared at regular reviews.

## 1. General policy

- Make a progress report a document for deciding, at a regular review, whether work is going as planned, which risks and issues need a response, and what to do by when in the next period.
- Use one file for one reporting period of one project. Start each period on the day after the previous report ends, so that there are no gaps and no overlaps. Do not report small daily updates; summarize them as the results of the period.
- Make a report a summary, not the authoritative source of the records. The authoritative sources for risks, issues, change requests, and pending decisions are the register tickets (or the individual logs when no register is used); refer to them from the report by ID.
- **Common operation**: Follow the [[specdojo:document-metadata-standard|Document Metadata Standard]] for the promotion and approval of `status` and for revision and retirement. Write roles with the role codes in the member definitions of the adopting project.

## 2. Position in the documentation

- Follow the communication plan of the adopting project for the reporting cycle and the submission deadline. If they are not defined, report weekly, and make the report `ready` within 2 business days after the period ends.
- When a report and a register ticket disagree, treat the ticket as correct. Correct the values and states in the report to match the ticket, and do not rewrite the ticket.
- When correcting a report that is already `ready`, follow the common standard for how to handle the revision, and write the reason for the correction and the IDs of the tickets you referred to again in the relevant section of the report.
- Place reports in `reporting/progress-reports/` in the [[specdojo:docs-structure-guide|Documentation Structure Guide]].

## 3. File naming and IDs

- Use `pr-<yyyy-mm-dd>-<nn>.md` for the file name. The date is the last day of the reporting period (ISO format), and `<nn>` is a serial number within the same day (2 digits, zero-padded).
- For the document ID, qualify the file name without its extension with the project: `<project-id>:pr-<yyyy-mm-dd>-<nn>` (example: `prj-0001:pr-2026-04-19-01`).

## 4. Recommended frontmatter

The [[specdojo:document-metadata-standard|Document Metadata Standard]] and `deliverable-frontmatter.schema.yaml` are the authoritative sources for the types and allowed values of the common fields (such as `id`, `type`, and `status`), and for which fields are required.

| Field      | Value                  | Required | Description                              |
| ---------- | ---------------------- | -------- | ---------------------------------------- |
| `type`     | `project`              | Yes      | Represents a project management document |
| `rulebook` | `specdojo:pr-rulebook` | Yes      | Declares the ID of this rulebook         |

## 5. Content requirements

There is no template, so include all of the following 5 sections in this order. Do not remove a section that has nothing to report; write `None`.

| Number | Heading           | Required | Content (key points)                                                                                              |
| ------ | ----------------- | -------- | ----------------------------------------------------------------------------------------------------------------- |
| 1      | Reporting period  | Yes      | Start date and end date (ISO format)                                                                              |
| 2      | Completed items   | Yes      | Work completed in the period, and an ID with which the completion can be confirmed                                |
| 3      | Items in progress | Yes      | Work not yet completed, the basis for its progress, and whether it is delayed                                     |
| 4      | Risks and issues  | Yes      | Category, content, influence, and response, and the ID of the ticket that is the authoritative source             |
| 5      | Next period plan  | Yes      | Work to do in the next period, its owner, and its due date. Show matters that need a decision by their ticket IDs |

## 6. Writing guidance

### 6.1. Reporting period

- Write the start date and the end date, as in `2026-04-13 to 2026-04-19`, and start on the day after the previous end date.

### 6.2. Completed items and items in progress

- Use `No.`, `Content`, and `Basis ID` as the columns of the table. Write the basis ID as one of the following: the `specdojo.id` of the referenced document, the `PJR-XXXX` of the register, or a schedule task ID. Do not use your own serial numbers. Follow the [[specdojo:document-metadata-standard|Document Metadata Standard]] for when to use which form of document ID.
- Write the progress of items in progress as an amount that can be checked, such as the number of sections or items completed. Do not write only a percentage.
  - Good example: `Drafting the revision of the register closing procedure (3 of 5 sections written).`
  - Bad example: `Drafting the revision of the register closing procedure (60% progress).`

### 6.3. Risks and issues

- Use `Category`, `Content`, `Influence`, `Response`, and `Ticket ID` as the columns of the table. The category is one of `Risk` (has not materialized), `Issue` (has materialized), and `Change request`.
- Judge the influence as `High` (the due date or the scope cannot be kept), `Medium` (recovery is possible within the due date, but a response is needed), or `Low` (monitoring only).
- Before writing the report, file in the register the matters newly found while reporting (`item_type` is `risk`, `issue`, or `change-request`), and write their IDs.
  - Good example: `Risk | Delay in entering stockout data | Medium | Standardize the entry deadline at 16:00 | PJR-AB12`
  - Bad example: `Risk | Various things seem likely to be late | - | Be careful | -`

### 6.4. Next period plan

- Use `No.`, `Content`, `Owner`, and `Due date` as the columns of the table. Write the owner with a role code, not with a person's name.
- For a matter that needs a decision (such as a change to the plan, or whether to adopt a response to a risk), create a `question` or `decision` ticket in the register, and write its ID in the content of the plan. Track the outcome of the decision in the ticket, and do not copy it into the report.
  - Good example: `Ask for a decision on the person responsible for replenishment (PJR-CD34) | PM | 2026-04-21`
  - Bad example: `Decide the person responsible for replenishment | Shop representative | Next week`

## 7. Prohibited content

| Prohibited content                                                                                                        | Reason                                                                                                          |
| ------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| Reporting progress only as a percentage                                                                                   | Because progress is written as an amount that can be checked, such as the number of sections or items completed |
| Writing a risk or issue without a category, influence, response, or ticket ID, or a risk described only in abstract words | Because the ticket is the authoritative source, and the report refers to it by ID                               |
| Making a report `ready` while it includes a next period plan item without an owner or a due date                          | -                                                                                                               |
| Writing personal names, customer information, or credentials                                                              | -                                                                                                               |
| Leaving a state in the report that disagrees with the ticket                                                              | Because the ticket is treated as correct when the report and the ticket disagree                                |
