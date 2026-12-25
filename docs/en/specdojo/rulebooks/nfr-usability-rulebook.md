---
specdojo:
  id: specdojo:nfr-usability-rulebook
  type: rulebook
  deliverable_type: requirement
  status: draft
  recipe: not-needed
  sample: specdojo:nfr-usability-sample
  template: not-needed
  translated_from:
    locale: ja
    source_hash: bfe07c0dbcb034d771a5b8d4500471dd357eef4f0c4e9cb38c0628e24f2c313f
    date: "2026-12-25"
---

# Non-Functional Requirements / Usability Rulebook

This rulebook defines the rules for creating `nfr-usability`, the non-functional requirements for usability (ease of use, prevention of operation errors, and ease of learning).

## 1. General policy

- Set the user premises, and then define usability with indicators and criterion values, so that pass or fail can be assessed in acceptance tests and user verification.
- Write quality criteria for the result of use, not the detailed design of the UI presentation.
- **Common operation**: Follow the member definitions of the adopting project for role assignments, and the [[specdojo:document-metadata-standard|Document Metadata Standard]] for the promotion and approval of `status`, revision and retirement, and carrying over unresolved matters to the register; do not rephrase them in this document or in the deliverables. Handle the formatting and lint of documents in the validation of the repository, and do not include them in the measurement and verification methods of the deliverables.

## 2. Position in the documentation

For the verification of NFRs, follow “Links to related documents” in the [[specdojo:nfr-index-rulebook|Non-Functional Requirements Index Rulebook]], and connect it to the “Quality of service” rows of `cbt-contracts` and the tests of those rows.

- `nfr-usability` is the authoritative source for the usability needs, and `nfr-index` is its entry point.
- Refer to `uis-*` for the UI specifications, `sac-*` for the acceptance criteria, and `cbt-contracts` for the index to the contracts and tests for the quality of service.

## 3. File naming and IDs

- Make the ID of the document to generate `nfr-usability` for a product document, and `<project-id>:nfr-usability` for a project document, and match the declaration in the catalog.
- `nfr-usb-<sequence>` (3 digits) is recommended for requirement IDs.

## 4. Recommended frontmatter

The [[specdojo:document-metadata-standard|Document Metadata Standard]] and `docs/specdojo/schemas/v1/deliverable-frontmatter.schema.yaml` are the authoritative sources for the types and allowed values of the common fields (such as `id`, `type`, and `status`), and for which fields are required.

| Field      | Value                                                         | Required | Description                                                                                                                   |
| ---------- | ------------------------------------------------------------- | -------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `type`     | `requirement`                                                 | Yes      | Shows that it is a requirements deliverable                                                                                   |
| `rulebook` | `specdojo:nfr-usability-rulebook`                             | Yes      | Declares the ID of this rulebook                                                                                              |
| `part_of`  | `nfr-index` (`<project-id>:nfr-index` for a project document) | Optional | Shows the entry point to which it belongs as a separate document. In a project document, qualify it in the same way as the ID |

## 5. Content requirements

Use the following headings in a **fixed order**.

| No. | Heading                                | Required | Acceptance criteria                                                                                                             |
| --- | -------------------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Overview (target and purpose)          | Yes      | The target users, and the business operations whose usability is protected, are clear                                           |
| 2   | Scope of application and user premises | Yes      | The target screens, the target business operations, and the user attributes (proficiency and usage environment) are all present |
| 3   | List of usability requirements         | Yes      | Every requirement uses the 5 standard columns, and pass or fail can be assessed from the indicator and the criterion value      |
| 4   | Measurement and verification methods   | Yes      | Every requirement ID has a measurement method, an assessment timing, and an assessor                                            |
| 5   | Links to related documents             | Yes      | There are navigation links to `nfr-index`, `sac-*`, `cbt-contracts`, and `uis-*`                                                |

Make the 5 standard columns of “List of usability requirements” `id` / `Description` / `Indicator` / `Criterion` / `Notes`, in this order. Write the `Criterion` as a number with a unit, or as a coverage condition (`100%`), and narrow down the target users and target operations in `Notes`. For a rate indicator, write the denominator (the number of operations, tasks, or users) and how to count it in `Indicator` or `Notes`.

## 6. Writing guidance

For the whole picture of the completed example, see the sample declared in `sample` in the frontmatter.

### 6.1. Overview (target and purpose)

- **Decision criterion**: It is clear in 2 to 3 sentences who does which business task, and what is to be prevented (hesitation, operation errors, or slow learning).

### 6.2. Scope of application and user premises

- **Decision criterion**: The users and environment for which each criterion value holds can be identified. If the criterion differs by attribute, write the attributes separately.
- **Good example**: “New user: has business knowledge, no experience with the system / Target device: tablet in the shop”
- **Bad example**: “General user” (Neither proficiency nor usage environment is clear, so the test participants cannot be selected.)

### 6.3. List of usability requirements

- **Decision criterion**: Each row has one indicator, and pass or fail can be determined from the indicator, the criterion value, and the target in `Notes`. Choose indicators from, for example, the completion rate, completion time, operation error rate, time to proficiency, rate of error messages that include how to respond, and coverage of confirmation for destructive operations. For a rate indicator, the denominator is clear and measured values can be compared.
- **Good example**: “`nfr-usb-002` / Keep checkout operation errors at or below the criterion / Operation error rate (number of checkouts canceled or corrected ÷ total number of checkouts) / 2% or less / Checkout operation by new users”
- **Bad example**: “`nfr-usb-002` / Reduce operation errors / Operation error rate / 2% or less / Provide a way to cancel” (There is no denominator, so the value differs depending on whether it is counted by operation or by user. `Notes` holds a means of implementation, not the target.)

### 6.4. Measurement and verification methods

- **Decision criterion**: For each requirement ID, the means of measurement (usability test, aggregation of operation logs, or review), conditions such as the number of participants, the assessment timing, and the assessor are clear.
- **Good example**: “`nfr-usb-001` / Usability test (5 new users × main tasks) / Acceptance test before release / UX and QA”
- **Bad example**: “Check with a user survey.” (It is not clear which requirement is assessed against which criterion.)

### 6.5. Links to related documents

- **Decision criterion**: The references and purposes for the acceptance criteria (`sac-*`), the contracts and tests for the quality of service (the applicable rows of `cbt-contracts`), the UI specifications (`uis-*`), and the design decisions (`decision` items in the project register, optional) are clear in a table.

## 7. Prohibited content

| Prohibited content                                      | Reason                                                                                                   |
| ------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| Writing a requirement only as “easy to use”             | It cannot be assessed                                                                                    |
| Restating the whole detailed UI specification           | It results in double management with `uis-*`                                                             |
| Not writing the user premises                           | The conditions for evaluation are not aligned                                                            |
| Placing a requirement ID that has no measurement method | Pass or fail cannot be determined in the acceptance test, and the requirement becomes an empty formality |
