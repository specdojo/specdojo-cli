---
specdojo:
  id: specdojo:mm-rulebook
  type: rulebook
  deliverable_type: project
  status: draft
  recipe: not-needed
  sample: specdojo:mm-sample
  template: specdojo:mm-template
  translated_from:
    locale: ja
    source_hash: 94cb852cba61ab1e9b23f06b5924f75744ba5d3b51954df34009bcd93fd8c84f
    date: "2026-12-29"
---

# Meeting Minutes Rulebook

These rules define how to write meeting minutes that record what was decided in a meeting, and who does what by when, so that it can be traced later.

## 1. General policy

- Purpose: Prevent the background of decisions and the actions from being missed, and hand them off reliably to the progress report and the tickets of the register.
- Target: Meetings in which a decision or an action arose (regular meetings, reviews, and coordination with stakeholders). Meetings only for sharing information, with neither a decision nor an action, are out of scope.
- Level of detail: Give priority to leaving the decisions, actions, and pending matters over the course of the discussion.
- Common operation: Follow the [[specdojo:document-metadata-standard|Document Metadata Standard]] for the promotion and approval of `status` and for revision and retirement, and do not restate them in this document or in the deliverables.

## 2. Position in the documentation

- Meeting minutes are a record for judging what was decided in the meeting and which actions are not completed.
- File issues, risks, and change requests that need a response after a decision as tickets of the register, and write the ticket IDs in the minutes. Do not track the response in the minutes.
- Track the progress of actions in the progress report; the minutes are referred to as the origin of the actions.
- When you correct a decision, do not rewrite the original minutes; leave the correction as a decision in the minutes of the next meeting.
- Place the minutes in `reporting/meeting-minutes/` of the project.

## 3. File naming and IDs

- Make the filename `mm-<yyyy-mm-dd>-<nn>.md` (required). Write the date on which the meeting was held in ISO format, and make `<nn>` a 2-digit zero-padded sequence number within the same day.
- Make the document ID in the form `<project-id>:mm-<yyyy-mm-dd>-<nn>`, and make it match the filename (e.g. `prj-0001:mm-2026-03-01-01`).
- Use only Markdown as the format.
- Do not change the filename or the ID after creation, because progress reports and tickets refer to the minutes by ID.

## 4. Recommended frontmatter

The [[specdojo:document-metadata-standard|Document Metadata Standard]] and `deliverable-frontmatter.schema.yaml` are the authoritative sources for the types and allowed values of the common fields (such as `id`, `type`, and `status`), and for which fields are required.

| Field      | Value                  | Required | Description                                    |
| ---------- | ---------------------- | -------- | ---------------------------------------------- |
| `type`     | `project`              | Yes      | Indicates a management document of the project |
| `rulebook` | `specdojo:mm-rulebook` | Yes      | Declares the ID of this rulebook               |

## 5. Content requirements

| No. | Heading             | Required | Purpose                                                                                    | Items needed                                                                                     |
| --- | ------------------- | -------- | ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------ |
| 1   | Meeting information | Yes      | Identifies which meeting the record is for                                                 | Meeting name, date and time (start-end), participants                                            |
| 2   | Agenda              | Yes      | Shows the open questions that were covered                                                 | Bulleted list of the agenda items                                                                |
| 3   | Decisions           | Yes      | Shows what was decided                                                                     | Table: No., Decision, Decision maker                                                             |
| 4   | Action items        | Yes      | Shows who does what by when                                                                | Table: No., Content, Person in charge, Due date. Optionally, Done criteria and Related ticket ID |
| 5   | Pending matters     | Optional | Shows the open questions on which no conclusion was reached and when they are checked next | Table: No., Pending matter, Reason for pending, Next check date                                  |

- Even when there are no decisions or action items, do not omit the section; write “None”.

## 6. Writing guidance

- Write a decision in one sentence from which everyone who reads it takes the same action.
  - Good example: Standardize the threshold for the replenishment decision to “inventory of 3 or less”.
  - Bad example: Agreed on the threshold.
- Write the content of an action with a verb from which it can be judged whether it was completed. When this is difficult to judge, add done criteria.
  - Good example: Create a draft update of the conditions for the replenishment decision (done criteria: shared in a state that the person in charge of the business can check).
  - Bad example: Consider the replenishment decision.
- Write the people in charge, decision makers, and participants with role names that are understood within the project (e.g. shop representative, person in charge of the business, developer), and use the same names throughout the document.
- Write due dates as `yyyy-mm-dd`, and do not use relative expressions such as “within next week”.
- Do not write personal information (contact details or private circumstances) or business terms that cannot be disclosed; if necessary, write only the name of the place where they are managed.
- For common matters (frontmatter and notation), treat the higher-level standards as authoritative, and do not restate them in each set of minutes.

## 7. Prohibited content

| Prohibited content                                                                                                                                                         | Reason                                                                                                     |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| Omitting the section for decisions or action items                                                                                                                         | To prevent the background of decisions and the actions from being missed                                   |
| Leaving an action in which either the person in charge or the due date is empty                                                                                            | Because action items show who does what by when                                                            |
| Writing in a decision only expressions that contain no conclusion, such as “consider” or “coordinate” (if no conclusion has been reached, write it in the pending matters) | Because a decision is written in one sentence from which everyone who reads it takes the same action       |
| Continuing to update the status of the response to issues, risks, and change requests in the minutes                                                                       | Because issues, risks, and change requests that need a response are tracked in the tickets of the register |
| Copying the details of design or implementation (code or lists of setting values) into the body (refer to them by deliverable ID)                                          | -                                                                                                          |
