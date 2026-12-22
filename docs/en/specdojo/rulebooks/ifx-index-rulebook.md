---
specdojo:
  id: specdojo:ifx-index-rulebook
  type: rulebook
  deliverable_type: api
  status: draft
  target_format: yaml
  recipe: specdojo:ifx-index-recipe
  sample: specdojo:ifx-index-sample
  template: specdojo:ifx-index-template
  translated_from:
    locale: ja
    source_hash: 6811d90c3ca83866385c164c1e2d49a7adb3ca65dd55fdf644ec166ebfe1dfb4
    date: "2026-12-23"
---

# External System Interface List Rulebook

The external system interface list is the entry point that organizes in YAML the purpose, partner, method, and conditions for occurrence of the integrations that cross the system boundary. This document defines the level of detail at which the detailed design of connection, authentication, and failure recovery, and the targets of external integration testing, can be identified.

## 1. General policy

- Show the scope of the list in the opening comment, and manage the integrations in that scope in one authoritative source. Consider as candidates not only external services but also CLIs started across the boundary and files that are passed.
- Show the purpose of the integration and the result obtained after success in `name` and comments. Make contracts that differ in purpose, partner, timing, or impact of failure separate elements.
- Leave in the list the integration boundary and the decisions in abnormal situations. Delegate arguments, data fields, connection destinations, authentication values, exit code tables, and numerical values for retries to the detailed specifications, settings, and references.
- Do not write an undecided method or a provisional range as if it were agreed on. Handle unresolved matters, agreements, and handover to plans in comments, and do not add management keys that the schema does not have.
- **Common operation**: Follow the member definitions of the adopting project for role assignment, and the [[specdojo:document-metadata-standard|Document Metadata Standard]] for `status`, approval, revision and retirement, and carrying over unresolved matters. Handle the formatting and lint of documents in the validation of the repository, and do not include them in the acceptance check of the business.

## 2. Position in the documentation

An integration boundary is an exchange between the target system and another system, an external process, or externally managed data. The list takes the higher-level needs, connects them to the detailed interface specifications, and serves as the entry point for choosing the targets of integration testing in normal and failure cases from the integration names and detailed specifications. Do not make it a list of internal functions, of all dependent packages, or of test procedures.

## 3. File naming and IDs

- The overall list is `ifx-index.yaml`, and is placed in the set of external interface specification documents. When you split it, add a suffix that represents the area, and do not duplicate a list of the same scope.
- Make `id` a qualified ID, and make the local ID unique within the scope, based on `ifx-index`. `docs/specdojo/schemas/v1/ifx-index.schema.yaml` is the authoritative source for the allowed format; do not restrict it with a regular expression of your own.
- Make integration names unique in the list, and when you rename or split an integration, leave the correspondence with the old name in a comment. Do not use position numbers as identifiers of integrations.
- When you add or retire an integration or change its method, identify the affected detailed specifications, range of implementation, and targets of integration testing, and the change in the integration scope.

## 4. Recommended frontmatter

Because the file is standalone YAML, put the metadata at the top level of the YAML. `docs/specdojo/schemas/v1/ifx-index.schema.yaml` is the authoritative source for the required keys, value ranges, types, and reference formats, and is referred to in the modeline at the beginning of the file.

| Field      | Value                            | Required | Description                                                                                                                                                |
| ---------- | -------------------------------- | -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `id`       | `ifx-index`                      | Yes      | Make the content identify the list and the target system                                                                                                   |
| `type`     | `api`                            | Yes      | Deliverable type of this family                                                                                                                            |
| `title`    | Display name                     | Yes      | Make the content identify the list and the target system                                                                                                   |
| `status`   | `draft` / `ready` / `deprecated` | Yes      | Status. Distinguish whether each integration is adopted and its progress in comments                                                                       |
| `rulebook` | `specdojo:ifx-index-rulebook`    | Yes      | ID of this document                                                                                                                                        |
| `based_on` | IDs of the direct basis          | Optional | Write only the direct basis included in the actual dependencies. Do not mechanically copy the context common to the project or the detailed specifications |

## 5. Content requirements

The declared skeleton holds the framework of the keys. This section defines the purpose and decision conditions of each area to fill in, and delegates the types and syntax of the keys to the schema. Of the enum values, this section shows only those that concern how to choose.

| Area to fill in                              | Requirement level | Purpose and writing requirements                                                                                                                                                                                                                |
| -------------------------------------------- | ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Opening comment                              | Required          | Show the scope, the boundary, and the main things that are out of scope. Distinguish assumptions and undecided scope with labels                                                                                                                |
| Purpose and both ends in `interfaces`        | Required          | Identify the purpose of the integration and both ends with `name`, `source`, and `target`. If the name alone is abstract, add the purpose in a comment                                                                                          |
| Direction and method                         | Required          | Show the exchange on the boundary with `direction`, `kind`, and `format`. Do not confuse the method inside the service with the method on the calling side                                                                                      |
| Conditions for occurrence                    | Required          | In `timing`, show the business event, operation, or cycle, and the conditions for starting. If the cycle is unknown, do not fix a provisional time                                                                                              |
| Decisions in abnormal situations             | Required          | In `error_handling`, show the results that become incomplete or unknown, the conditions for stopping or putting on hold, what is checked, and the owner. Do not assert that resending is possible before the side effects are checked           |
| Navigation links to details                  | Required          | Put the existing ID of the corresponding specification in `spec_ref`. If it is not yet in place or the correspondence has not been checked, use `TBD`, and leave the information in “References to details and unresolved matters” in a comment |
| Navigation links to agreement and management | Required          | Map the verifiers and the matters to agree on for each interface in comments. When there are unresolved matters, show the affected integrations and follow-up work, and the range put on hold for the time being                                |

Read `direction` relative to the specified `source` and `target`: use `source_to_target` when sending from `source`, and `target_to_source` when receiving from `target`. When one contract covers both the request and the response, use `bidirectional`, and distinguish the meaning of the data sent and the acceptance result in a comment. For `kind`, choose the means of exchange at the boundary from `API`, `ファイル` (file), `メッセージ` (message), and `コマンド` (command). For `format`, choose from `CSV`, `JSON`, and `XML`; if none applies, use `その他` (other), and if it is undecided, use `TBD`, and add the breakdown or the open question in a comment. Even when an item is optional in the schema, fill it in if this section requires it, so that the decisions are passed downstream from this list.

## 6. Writing guidance

### 6.1. Metadata and scope

- Decision criterion: The boundary of which system and usage situation is managed can be identified, including what is out of scope and the assumptions.
- Good example: Write at the beginning “Covers product lookup and sales registration from the shop device to headquarters. Integration with suppliers is out of scope”.
- Bad example: Write only “External integration” as the title, and mix future candidates into the current targets.

### 6.2. Unit of integration, purpose, and both ends

- Decision criterion: The integrations are separated into units that can be followed with the same detailed contract and completion conditions, and the partner can be uniquely identified. Even with the same partner, separate reading from updating if the impact of failure differs.
- Good example: Make “Product lookup” and “Sales registration” separate elements, and show the retrieved result and the acceptance result respectively.
- Bad example: Group lookup, registration, and nightly transfer in “Headquarters integration”, so that it cannot be traced which operation failed.

### 6.3. Direction, method, and format

- Decision criterion: Choose the form passed at this boundary. Even if there is an API behind an external CLI, treat the integration as a command if the contract is that the calling side starts a process.
- Good example: Make a contract that asks a CLI to print and receives the result bidirectional and a command, and if text and a result report are mixed, add the breakdown of the formats in a comment.
- Bad example: Classify it as an API only because SaaS is used, or assert that all streams are JSON because part of stdout is JSON.

### 6.4. Conditions for occurrence

- Decision criterion: It can be read whose operation or which event triggers the integration, and what has to be ready.
- Good example: “When printing of the receipt is requested after the checkout is finalized and the store copy is saved”.
- Bad example: End with only “at any time” or “when needed”, and leave the execution conditions to the implementer.

### 6.5. Decisions in abnormal situations

- Decision criterion: It is clear what becomes incomplete or unknown on failure, and who checks and moves on.
- Good example: “If the print result is unknown, keep the checkout as it is, keep the store copy, and the shopkeeper on duty checks the paper”.
- Bad example: Write only “Retry on failure”, and do not handle the possibility of double registration or double printing.

### 6.6. References to details and unresolved matters

- Decision criterion: An existing contract can be reached. For `TBD` or an undecided method, leave in a comment the open question, the resolution condition, the affected integrations, business operations, and follow-up work, and the interim handling.
- Good example: Add to `spec_ref: TBD` “`_UNDECIDED_:` The method for comparing the acceptance of sales is undecided. Acceptance of sales registration is put on hold until the detailed contract and the expected result for unknown results are ready”.
- Bad example: `TBD` without an explanation, a reference that treats the ID of a document that has not been created as a finished contract, or a description that treats the whole list as complete without distinguishing the affected integrations.

The beginning of the list is the authoritative source for common conditions, and the detailed specification for conditions specific to a contract. Even when a detailed specification exists, if there are unresolved matters, do not treat them as resolved by `spec_ref` alone; leave the remaining open questions and their impact in the list.

### 6.7. Agreement and handover to plans and issues

- Decision criterion: From the integration name, the verifiers and the matters to agree on can be identified for each of the usage situation and business impact, the contract, and the expected result. If coordination with the external side is needed, also show the contact for checking. When they are common to several interfaces, the comments may be grouped at the beginning or end, provided that the integration names are stated.
- Good example: Write “For sales registration, the shopkeeper on duty and the operations contact at headquarters check the response in the shop while it is on hold, the verifier of the contract checks the acceptance and recovery conditions, and the verifier of the tests checks the comparison of results. Because the authentication method has not been agreed on, the start of external integration testing is on hold”.
- Bad example: Hide the matters to agree on and the remaining open questions with only “Checked by the stakeholders” or “Progress is good”, or duplicate the due dates and progress tables of plans and management registers in the list.

### 6.8. Verification and judging the handover

- Target and method: Compare the usage situations in the scope with each integration, and follow the exchanges in normal and failure cases. Compare the areas required in “Content requirements”, the uniqueness of integration names, the match between the direction and both ends, and the correspondence with the detailed specifications, and check the verifiers and matters to agree on for each interface.
- Pass criterion: No integration in the scope is missing, and the purpose, the conditions for occurrence, the result after success, and, on failure, the operations to stop, what is checked, and the owner can be identified. The detailed specification corresponds to the target operation, and does not require unconditional resending when the result is unknown.
- Handling of what is not resolved: If a detailed specification is not yet in place, or the method or expected result has not been agreed on, state explicitly the open questions and impact of that integration, and the business operations and follow-up work put on hold, and hand it over. Judge it separately from the other integrations, and do not treat the whole list as resolved.

### 6.9. Reviewing on the display page

The YAML is the authoritative source, and `specdojo yaml-pages build` generates a display page in table form in `generated/` at the same level. Review on the display page, and make corrections in the YAML.

| Part of the page        | How it is taken from the YAML                                                                                                                                                         |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Summary table           | `id`, `status`, the number of `interfaces`, and the number whose `spec_ref` is `TBD`                                                                                                  |
| List of integrations    | In the order of `interfaces`, puts in one row the integration name, `target`, `direction`, `kind`, `format`, `spec_ref`, and the number of notes and their markers (such as `_TODO_`) |
| Details per integration | For each integration, shows the items of the schema (including `source`, `timing`, and `error_handling`) in a table, followed by the comments of that integration as notes            |
| Notes on the whole list | The comments at the beginning and end that are outside `interfaces`                                                                                                                   |
| Authoritative YAML      | Attaches the full text of the YAML, collapsed                                                                                                                                         |

- The comments of an integration are those placed immediately before the integration (with the same indentation as `- name`) and inside the integration (with deeper indentation). A comment that starts at the beginning of a line becomes a note on the whole list. Write unresolved matters and reservations that concern an integration in these positions.
- `spec_ref` becomes a wikilink to the detailed specification, and if it has no project qualification, the qualification of `id` of the list is added. `TBD` is displayed as “Not written yet (TBD)”.
- `direction` is displayed as “Source → target”, “Target → source”, or “Bidirectional”. Do not add keys that the schema does not have to the YAML for the sake of the display page.

## 7. Prohibited content

| Prohibited content                                                                                                                                                   | Reason                                                                                                                           |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Grouping operations that differ in the purpose of the integration or the impact of failure only because the partner is the same                                      | Contracts that differ in purpose, partner, timing, or impact of failure are separate elements                                    |
| Copying arguments, payload structures, setting values, numbers of retries, or lists of exit codes from the authoritative source                                      | They are delegated to the detailed specifications, settings, and references                                                      |
| Leaving a detailed specification ID whose correspondence with the target operation has not been checked, or a `TBD` without an explanation                           | `spec_ref` holds the existing ID of the corresponding specification, and `TBD` if it is not yet in place or has not been checked |
| Adding keys for the owner, due date, progress, or risk that the schema does not have, or duplicating the schedule, management registers, or decision log in the list | -                                                                                                                                |
