---
specdojo:
  id: specdojo:stsd-rulebook
  type: rulebook
  deliverable_type: data
  status: draft
  target_format: markdown
  recipe: specdojo:stsd-recipe
  sample: specdojo:stsd-sample
  template: specdojo:stsd-template
  includes:
    - specdojo:stsd-mermaid-rulebook
  based_on:
    - specdojo:rulebook-authoring-standard
  translated_from:
    locale: ja
    source_hash: fe42ec8176bd896dc67f3daa06f20dedd905f8f1fe72918bb33adcf9b4c3c8d2
    date: "2026-12-24"
---

# Status Definition (STSD) Rulebook

These rules are for defining, in one document, the statuses that one business target can take and the transitions between them.

## 1. General policy

- Cover only one target (an entity or a business concept) in one document.
- Make the status list the authoritative source for the meanings of the statuses and the conditions that must hold, and the transition tables in “Status transitions” the authoritative source for the transitions, and manage them in the same document. The status transition diagram is a projection of all rows of the transition tables; when they disagree, follow the transition table and update both in the same change.
- The current state is the default scope. Only when the document exists alongside a TO-BE document for the same target, state AS-IS / TO-BE explicitly and separate the documents. Do not mix the two in the same diagram.
- When a schema, type definition, or reference exists for the status values or record formats, delegate the details of the syntax and structure to that authoritative source, and leave in the STSD only the values that identify the statuses and the meanings and conditions needed for business judgments.
- Common operation: Follow the member definitions of the adopting project for role assignments, and the [[specdojo:document-metadata-standard|Document Metadata Standard]] for the promotion and approval of `status`, revision and retirement, and carrying over unresolved matters to the register; do not rephrase them in this document or in the deliverables. Handle the formatting and lint of documents in the validation of the repository, and do not include them in judging completion of the deliverable.

## 2. Term definitions

| Term          | Definition                                                                                                                               |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Target        | One business entity or concept that has statuses                                                                                         |
| Status        | A category of the target at a point in time, whose meaning and condition that must hold can be judged in the business                    |
| Transition    | A change of the target from the source status to the destination status, caused by an event and a condition                              |
| Initial / end | The start point and end point of the life cycle, represented by `[*]` in Mermaid. They are not included in the list of business statuses |

## 3. File naming and IDs

- The file name is `stsd-<term>.md`, and the deliverable ID is `stsd-<term>`, without the extension.
- Make `<term>` a slug of lowercase letters, digits, and hyphens that expresses the target. Include a scope that identifies AS-IS / TO-BE only when the document exists alongside a TO-BE document for the same target.
- Have only one STSD for one target and scope, and write the exception statuses of the same life cycle in the same document too.
- Make status names Japanese noun phrases used in the business (in a document in another language, follow [[specdojo:document-metadata-standard|Document language and substitutions]]). Make the status values used in external references `lower-kebab-case` and unique within the document, and do not assign one value to multiple statuses (`-`, for statuses without a code, is excluded).
- Use the `T-<nn>` format, unique within the document, for transition IDs, and use the same IDs in the labels of the diagrams, the transition tables, and review findings.
- Before the document is finalized for the first time (`status: draft`), you may renumber the transition IDs with serial numbers through the whole document from `T-01`, in the order of the diagrams and tables. Update the labels of the diagrams, the transition tables, and the references in the body in the same change, and leave the mapping between old and new IDs in the record of the work, not in the body of the STSD.
- After the document is finalized (`status: ready`), do not renumber existing IDs, and do not reuse deleted IDs. Assign unused IDs to new transitions.

## 4. Recommended frontmatter

The [[specdojo:document-metadata-standard|Document Metadata Standard]] and `deliverable-frontmatter.schema.yaml` are the authoritative sources for the types and allowed values of the common fields (such as `id`, `type`, and `status`), and for which fields are required. Follow “File naming and IDs” for the document name part of `id`. Do not add your own metadata fields for the target name or the document title; show them in the H1 and “Scope of application”.

| Field      | Value                         | Required | Description                                                                                                                                                                                                                      |
| ---------- | ----------------------------- | -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `type`     | `data`                        | Yes      | Represents a status definition                                                                                                                                                                                                   |
| `rulebook` | `specdojo:stsd-rulebook`      | Yes      | Declares the ID of this rulebook                                                                                                                                                                                                 |
| `based_on` | IDs of preceding deliverables | Optional | Of the documents used as the basis for writing, such as target definitions and the business data dictionary, write only the preceding deliverables included in the transitive closure of `depends_on` in the deliverable catalog |

## 5. Content requirements

The template is the authoritative source for the order of headings and the skeleton of the tables, and this section defines the content that must be satisfied and its requirement level. When the structure, required fields, or prohibited content differ from the recipe / sample / template, this rulebook takes precedence.

| Content area                            | Required    | What can be judged                                                                                                                                                                                                                                 |
| --------------------------------------- | ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Subject, purpose, and boundary          | Yes         | What about the one target is managed by status, and which business decisions are made by that status. The range of business that causes status changes and what is out of scope, and the end state, which is either an end or continued management |
| Basis of the current status             | Yes         | Where the authoritative source of the status is managed, the rules that determine the current status uniquely, and the handling of compatibility                                                                                                   |
| Definitions of statuses and transitions | Yes         | The meaning, the condition that must hold, and where it is managed for each status, and all transitions, including the initial point and the end or continuing statuses                                                                            |
| Unresolved matters                      | Conditional | The open questions and impact of unresolved exception statuses, transitions, terms, and responsibility boundaries. Write this only when there are unresolved matters                                                                               |

Do not create an STSD for a target that does not have statuses itself.

## 6. Writing guidance

### 6.1. Opening sentence and purpose

- Place the opening sentence directly below the H1 without a heading, and show in 1 to 2 lines what the document defines the statuses and transitions of.
- In “Purpose”, show in 1 to 3 sentences what about the target is managed by status and which business decisions are made by that status. Do not write the readers of the document or how to use it; place the boundary in “Scope of application” and the decision rules in “Determining the status”.

| Decision criterion                                         | Good example                                                                                                     | Bad example                                                            |
| ---------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| The subject can be identified from the opening sentence    | Defines the statuses and status transitions of task execution                                                    | Explains statuses                                                      |
| The purpose is tied to the business decisions of the users | Manages the progress of execution, so that the person in charge can decide whether to start or hand off the work | Created for the people in charge of implementation and testing to read |

### 6.2. Scope of application

- Identify the target with one business term, and show the start of the business that causes status changes and the boundary with what is out of scope.
- Show the end state in the business. When no end point is placed, show the reason for continuing the management and the continuing statuses that have no outgoing transition.

| Decision criterion                                                  | Good example                                                                                                                             | Bad example                                       |
| ------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------- |
| The boundary between in scope and out of scope can be distinguished | Covers from the receipt of a product to its sale or return; orders before delivery are out of scope                                      | All business related to products                  |
| Whether an end point is needed can be explained by the business     | No end point is placed, because it can be sent back even after completion, and supplementary records are updated even after cancellation | No end point is needed because the record is kept |

### 6.3. Determining the status

- Show where the authoritative source for checking the current status is managed. When histories and aggregated records are also used, distinguish whether each is the authoritative source or a derived artifact.
- As the rules that determine the current status uniquely, define the following to the extent that they apply: the order of replaying events and the initial value, the derivation conditions of derived statuses and the triggers for reassessment, and the priority when multiple conditions that must hold are satisfied.
- Show the handling of compatibility, such as how to read or migrate old status values, old events, and unset or missing records, separately as the rules for reading past records and the transitions issued now. When it is not needed, state so explicitly.

| Decision criterion                                                      | Good example                                                                                                        | Bad example                                              |
| ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| The same records lead to the same current status                        | The status field of the ticket is the authoritative source, and the list is regenerated as a derived artifact of it | Look at whichever of the ticket and the list seems newer |
| Reading past records can be distinguished from operations performed now | Old events are reinterpreted only when they are read, and current events are used for new records                   | Allow both operations, because there are old records too |

### 6.4. Status list

| Column name              | Writing rule                                                                                                    |
| ------------------------ | --------------------------------------------------------------------------------------------------------------- |
| Value                    | A stable `lower-kebab-case` value used in external references. `-` when the status has no code                  |
| Status name              | A Japanese noun phrase that expresses the status the target is in                                               |
| Common name              | The name used on site when it differs. `-` when there is none                                                   |
| Meaning                  | A description that makes clear what the status includes and what it does not                                    |
| Condition that must hold | Describes, with facts that can be checked, when the target can be judged to be in the status                    |
| Where it is managed      | The authoritative account book, ledger, record, or conceptual storage location used to check the current status |

- Follow “File naming and IDs” for the format and uniqueness of `Value`; `-` may be used in multiple rows.
- Place the conditions for ending a status in the transition tables, and do not duplicate them in the conditions that must hold.
- Do not duplicate the same status under a different name for each place where it is managed; make it a separate status only when the meaning or the condition that must hold is different.
- For a target that has only one status, write the basis for there being no status change, and show the transition from the initial point to that status in the diagram.

| Decision criterion                                                                             | Good example                                                                                                         | Bad example                                |
| ---------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| It can be distinguished from adjacent statuses by its meaning and the condition that must hold | Sellable: the pass in the inspection is recorded, inventory is updated, and the product is placed on the sales floor | Sellable: a status in which it can be sold |
| The basis of the current status can be checked                                                 | The inventory record is where it is managed, and the target row of the authoritative source is checked               | It is managed in the system                |

### 6.5. Status transitions

- Place the diagrams and the transition tables in the same “Status transitions” section, and place the transition table of each diagram immediately below it. When the diagram is split, repeat the diagram and the table as a pair as well, and follow “Splitting the diagram” in stsd-mermaid-rulebook for the reason for the split, the range of transition IDs, and how to place the shared statuses.
- Gather conditions and notes common to multiple transitions in one place, such as the beginning of the section, together with the transition IDs they apply to, and refer to them from the tables.
- Transitions that have the same destination, event, condition, and notes and differ only in the source may be combined as a common transition into one transition ID and one row of the table. In the source column, list all the applicable status names separated by commas, and do not abbreviate them, such as with “all statuses”. Count it as one transition in deciding whether to split the diagram, in the correspondence between the diagram and the table, and in judging completion.
- The arrows in the diagram, the rows of the table, and the declarations of shared statuses in split diagrams are needed for the correspondence, so do not remove them; remove redundancy from the body text that repeats the diagrams and tables.

| Decision criterion                                                                    | Good example                                                                                             | Bad example                                                              |
| ------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| From the diagram, the conditions and notes can be checked in the table directly below | Maps an arrow of the diagram to one row of the table with the same transition ID                         | Describes the same path again in order in sentences after the diagram    |
| The paths can be connected even after a split                                         | Declares the shared statuses in each diagram with the same display name and internal ID                  | Removes the shared statuses from the later diagrams to avoid duplication |
| The range to which a common condition applies can be judged                           | Defines the operation permission once, listing the target transition IDs, and refers to it from each row | Repeats the full explanation of the operation permission in each row     |

#### 6.5.1. Diagram

- Use `stateDiagram-v2` of Mermaid, and leave the notation of display names, `state_id`, transition labels, and the splitting of diagrams to the [[specdojo:stsd-mermaid-rulebook|STSD Status Transition Diagram Rulebook Using Mermaid]].
- When transitions branch from the same source on the same event, write the same event and mutually exclusive conditions on the arrow to each destination. Do not treat transitions that leave through different events as a branch.
- Always show the initial point with `[*]`, and do not add the initial point or the end point to the status list.
- Show the end point with `[*]` only when a business event and condition that close the life cycle are defined. Do not place it when the management of the status continues after completion or cancellation, for sending back or for checking and updating the record, and write the reason for omitting it in “Scope of application”. Do not regard merely keeping the record as continuation, and do not create an event just for the end point.
- For a completion that can be sent back, show the return transition. Make a cancellation after which only checks and record updates continue a continuing status without an outgoing transition.

#### 6.5.2. Transition table

| Column name   | Writing rule                                                                                                                       |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| Transition ID | `T-<nn>`, unique within the document                                                                                               |
| Source        | A status name in the status list. `Start` for the initial point                                                                    |
| Destination   | A status name in the status list. `End` for the end point                                                                          |
| Event         | The business occurrence or operation that triggers the status change                                                               |
| Condition     | A condition with which whether the transition holds can be judged as yes / no. `When the event occurs` if it is unconditional      |
| Notes         | Matters that the diagram alone does not convey, such as the decision maker, the handling of exceptions, and the evidence to record |

- Write every transition in the diagram directly above, one row each. Even when the diagram is split, do not duplicate one transition in multiple tables.
- Use a self-transition only when the business needs to update or recheck the record without changing the meaning of the status.

### 6.6. Unresolved matters

- Use _TODO_: for gaps that can be settled by investigation, _UNDECIDED_: for matters waiting for a decision, and _ASSUMPTION_: for provisional premises, and write the open question, the affected status or transition ID, and the handling until it is decided.
- Omit the section if there are no unresolved matters.

| Decision criterion                                                     | Good example                                                                                               | Bad example                               |
| ---------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- | ----------------------------------------- |
| The impact of the unresolved matter and the interim handling are clear | _UNDECIDED_: Whether resuming in `T-07` requires approval. Until it is decided, resume only after approval | Resuming will be considered in the future |

### 6.7. Judging completion

- Each `Value` identifies exactly one status.
- The current status can be determined uniquely from the authoritative source, decision rules, and handling of compatibility in “Determining the status” and the conditions that must hold in “Status list”.
- Every transition in each diagram corresponds exactly once to the transition table directly below it with matching content, and no transition is duplicated or missing in the whole document.
- The correspondence between the status list and the statuses in the diagrams, and their reachability, satisfy “Judging completion” in stsd-mermaid-rulebook, and for every transition of the exception paths, the end, the return to the normal path, or the handover to a decision by a person can be explained.
- The status names, common names, and event names do not contradict the glossary, the business data dictionary, or the related CDFDs.

### 6.8. Checking the impact at a revision

- When changing a status value, status name, or transition ID, check that the business data dictionaries, CDFDs, and business rules that refer to it, the types and schemas, and the status transition tests and acceptance criteria are updated accordingly.

## 7. Prohibited content

| Prohibited content                                                                                                                              | Reason                                                                                                                                                                                             |
| ----------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Separating the status list and the status transition diagram of the same target into different documents                                        | Because the status list and the transition tables are managed in the same document                                                                                                                 |
| Using implementation identifiers, such as `is_active`, `FLAG_01`, and codes consisting only of numbers, in status names                         | -                                                                                                                                                                                                  |
| Writing physical tables, screen pages, API calls, or function executions as they are as business statuses or business events                    | -                                                                                                                                                                                                  |
| Omitting the transition ID or the event from a transition label, or expressing a condition only with an implementation expression               | -                                                                                                                                                                                                  |
| Adding a transition to a transition table that is not in the diagram directly above it                                                          | Because the status transition diagram is a projection of all rows of the transition tables                                                                                                         |
| Separating the diagrams and tables of “Status transitions” into different sections, or placing the tables of split diagrams together at the end | -                                                                                                                                                                                                  |
| Copying the same status list or transition table into a CDFD, the business data dictionary, or the glossary                                     | Because the status list is the authoritative source for the meanings of the statuses and the conditions that must hold, and the transition tables are the authoritative source for the transitions |
