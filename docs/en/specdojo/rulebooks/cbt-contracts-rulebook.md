---
specdojo:
  id: specdojo:cbt-contracts-rulebook
  type: rulebook
  deliverable_type: test
  status: draft
  recipe: specdojo:cbt-contracts-recipe
  sample: specdojo:cbt-contracts-sample
  template: specdojo:cbt-contracts-template
  translated_from:
    locale: ja
    source_hash: d8a97499026fd95d2ae25c5d5d4b2d1ace82da5a0ae391a25d7be761c8090b27
    date: "2026-12-28"
---

# Contract List (Contract-Based Testing) Rulebook

These rules define the criteria for describing a contract list, which lines up the contracts checked by tests in tables in subsections by counterpart or interface; shows for each contract whether it is own or counterpart, which of the 4 layers it belongs to, the authoritative document, what to verify, and the test location; and also decides the population for the checks and where out-of-scope matters are covered.

## 1. General policy

- Follow the [[specdojo:cbt-policy-rulebook|Testing Policy (Contract-Based Testing) Rulebook]] for the definitions of contracts, the 4 layers, own contracts and counterpart contracts, stages, and gates, and do not restate them in this document.
- Make the contract list an index in which it can be looked up which contract is checked where. The test code is the authoritative source for cases and concrete values (for contracts checked by people, the record file), and documents such as the acceptance criteria, non-functional requirements, and I/F specifications are the authoritative sources for the content of contracts; write only their summaries and references in the list.
- Put in the list only contracts written in an authoritative document. If you notice a contract without an authoritative source, add it to an authoritative source first. A contract for which the authoritative document exists but the location is undecided may be made a row only when the “Source of truth” column is `_UNDECIDED_` and the same open question is placed in “Notes / future issues”. Do not make rows of tests of internal components that cannot point to a location in an authoritative source; follow “Test names and contracts” in [[specdojo:cbt-test-code-rulebook|Test Implementation]].
- **Common operation**: Follow the [[specdojo:document-metadata-standard|Document Metadata Standard]] for `status`, approval, revision and retirement, and carrying over unresolved matters.
- **What to update accordingly**: When the authoritative source of a contract is changed, correct the applicable rows; when a test location is moved, correct the location column. When “How to divide contracts” of the testing policy is changed, revise the pairs that do not apply. When items are added to or removed from a requirement document, revise the table of the population for the checks.

## 2. Position in the documentation

The contract list is based on the testing policy (`cbt-policy`), and works out the pairs of the 4 layers and own / counterpart in the testing policy down to the unit of contracts. The contract consistency check takes the rows of this document as the targets of its comparisons, and the test code is placed according to the location column of this document.

## 3. File naming and IDs

Follow the [[specdojo:id-and-file-naming-standard|Document ID and File Naming Standard]] for the ID naming rules.

- Make the `local_id` `cbt-contracts`, and place one document in the same range as the testing policy. Make the `id` `<project-id>:cbt-contracts` for a project document, and `cbt-contracts` for a product document.
- Make the filename `cbt-contracts.md`, and match its location to the declaration in the deliverable catalog.
- Identify the row of a contract by the ID of the authoritative document and the heading or requirement ID in it. Do not assign contract IDs made only for the list.

## 4. Recommended frontmatter

The [[specdojo:document-metadata-standard|Document Metadata Standard]] and `deliverable-frontmatter.schema.yaml` are the authoritative sources for the types and allowed values of the common fields (such as `id`, `type`, and `status`), and for which fields are required.

| Field      | Value                                                       | Required | Description                                                                                                                                                                               |
| ---------- | ----------------------------------------------------------- | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `type`     | `test`                                                      | Yes      | Represents a list of the contracts of tests                                                                                                                                               |
| `rulebook` | `specdojo:cbt-contracts-rulebook`                           | Yes      | Declares the ID of this rulebook                                                                                                                                                          |
| `based_on` | `cbt-policy`, and the authoritative sources put in the list | Yes      | Shows the basis of the way of dividing, and the sources of the contracts. Follow “Allowed range of `based_on`” in the [[specdojo:document-metadata-standard\|Document Metadata Standard]] |

## 5. Content requirements

Place the following headings in the body in this order.

| Section                              | Required | Content and acceptance criteria                                                                                                                                                                                                               |
| ------------------------------------ | -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Overview                             | Yes      | Show in 1 to 3 sentences the range of the list, the testing policy to follow, and the directories in which the test code and the records of tests performed by people are put, and place the table of the population for the checks           |
| Contract list                        | Yes      | Divide it into subsections with a subheading for each counterpart or interface, and place in each a table with one row per contract. The columns follow “Columns of the contract list”                                                        |
| Pairs that do not apply              | Yes      | Of the pairs of the 4 layers and own / counterpart, those without a row, and the reasons. If every pair has a row, `None`. For a pair with multiple counterparts whose circumstances differ, add the counterpart in parentheses and divide it |
| Out of scope and where it is covered | Yes      | A table of what is not checked in this list and what covers it instead. The columns follow “Columns of out of scope and where it is covered”. If there are none, `None`                                                                       |
| Notes / future issues                | Optional | Show the contracts whose authoritative source is undecided, together with the affected rows and the handling until it is decided                                                                                                              |

### 5.1. Table of the population for the checks

The check that counts requirements without a test uses only the items marked `Population` in this table as the denominator.

| Column               | Content                                                                                                                                                 |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Requirement document | ID of the requirement document (wikilink). Use documents that have requirements checked by the scenario contract tests, such as the acceptance criteria |
| Items                | Line up the item IDs one by one in code spans, separated by `,`. For all items of the document, `All`. Do not abbreviate them with a range (`to`)       |
| Treatment            | `Population` or `Excluded`                                                                                                                              |
| Reason               | The reason for the exclusion. For rows of the population, `-`                                                                                           |

- Put every item of the document in exactly one of the rows, either the population or the exclusions. Treat items in neither as oversights.
- Place rows in the contract list for the items of the population. Also place rows in “Out of scope and where it is covered” for the excluded items.

### 5.2. Columns of the contract list

| Column             | Content                                                                                                                                                                                                                                                                 |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Contract           | Write what the contract is about, as a noun phrase in the terms of the authoritative source                                                                                                                                                                             |
| Own or counterpart | `Own` or `Counterpart`. Follow “How to divide contracts” of the testing policy                                                                                                                                                                                          |
| Layer              | Exactly one of `Syntax`, `Behavior`, `Synchronization`, and `Quality of service`                                                                                                                                                                                        |
| Source of truth    | The authoritative document, and the heading or requirement ID in it. Write the document as a wikilink of its ID; for a document that is not bundled and cannot be a wikilink, write its filename or ID in the first code span. Write the location after the document    |
| What to verify     | A summary in a form in which pass or fail can be decided by one proposition. Put concrete values in the test code                                                                                                                                                       |
| Stage              | Of the stages of the testing policy, the one in which this contract is checked. For a quality of service contract, add how often it is run in parentheses. Make the frequency of a contract measured during operation the assessment timing in the authoritative source |
| Test location      | File or directory of the test. For a contract checked by people, the record file that keeps the procedure and results. Put the tests of one contract together in one place, and write it in one code span                                                               |

- Make one row one contract. If the same item of the authoritative source has promises of multiple layers, divide the rows by layer.
- Make a contract checked by people one row of the same table as well; leave the reason for not automating it to “What people check” of the testing policy, and how to write the record to “Records of tests performed by people” in [[specdojo:cbt-test-code-rulebook|Test Implementation]]. When people check only some of the conditions, divide those conditions into the row of a separate contract.
- For quality of service, pick up contracts not only from performance but also from non-functional requirements such as security, availability, and usability. Do not make a row of a measurement whose criterion is undecided and for which values are only recorded; exclude it from the population, and write in “Out of scope and where it is covered” where the values are recorded and that a row is added once the criterion is decided.
- Make a contract measured during operation one row as well, and leave its handling at the gate before release to “Stages and gates” of the testing policy.
- Divide the subsections by counterpart or interface (e.g. the CLI, the Sales Registration API, the print command, acceptance scenarios, and quality of service), and use the same columns in the tables of all subsections. Keep the “Own or counterpart” and “Layer” columns in each subsection.
- Put the rows of each subsection in the order of own or counterpart and then layer.

### 5.3. Columns of out of scope and where it is covered

| Column              | Content                                                                                                                                                                                                                                    |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Out of scope        | What is not checked (such as functions, the availability of a counterpart, and differences between terminals or browsers). For a requirement excluded from the population, the document ID and item ID                                     |
| Reason              | The reason for not checking it. For a requirement excluded from the population, “As in the population for the checks”                                                                                                                      |
| Where it is covered | What covers it instead (the terms of provision of the counterpart, an operations procedure, another contract list, or a time at which it is assessed later). If nothing covers it, `None` and where the decision to accept that is tracked |

- Write pairs for which the authoritative source merely has no promise in “Pairs that do not apply”, and matters that are in the authoritative source or a usage situation but are not checked in this section.

## 6. Writing guidance

See the sample declared in `sample` of the frontmatter for the overall picture of the completed example.

### 6.1. Contract list

- Decision criterion for dividing into subsections: Decide by whether the own contracts and counterpart contracts of the same interface are lined up in the same subsection, so that discrepancies can be found. Put one contract in only one subsection. Because acceptance scenarios and quality of service span interfaces, make them subsections separate from those of the interfaces.
- **Good example (subsection)**: In the “Print command” subsection, line up the own contract “When printing is requested” and the counterpart contract “Concurrent print runs”.
- **Bad example (subsection)**: Line up all contracts in one table, or divide them into a subsection of own contracts and a subsection of counterpart contracts (the pairs of the same interface are separated).
- Decision criterion: Decide by whether readers can trace, from each row alone, which part of the authoritative source is checked, and which test in which stage to look at to know pass or fail.
- Candidates for what to verify are normal results; how it responds to invalid inputs, permissions, nonexistence, expiration, and conflicts; status transitions and the order of calls; error codes and the issuing of events; persistence and the consistency of references; timeouts, resending, and idempotency; failures partway through and cancellation; propagation of permissions and separation of data; audit records and monitoring alerts; recovery; and target values such as response time. List only those written in the authoritative source.
- **Good example**: “Result JSON of printing / Counterpart / Syntax / `` [[ifx-cmd-receipt-print\|Print command integration specification]] `streams.stdout` `` / The result JSON conforms to the structure of ‘Result’ in `receipt-print-reference` / Counterpart contract tests / `tests/contract/receipt-print/`”
- **Good example (contract checked by people)**: “Reporting that paper has run out / Counterpart / Behavior / `` [[ifx-cmd-receipt-print\|Print command integration specification]] `1` of `exit_codes` `` / When paper runs out after sending starts, it returns exit code 1 and does not report that printing is complete / Counterpart contract tests / `records/manual-tests/receipt-print-paper-out.md`”
- **Good example (contract measured during operation)**: “Copying of transactions made during a stop / Own / Quality of service / `` [[nfr-availability\|Availability requirements]] `nfr-avl-004` `` / The copying omissions found by reconciling the shop copies with the records by the method in the authoritative source meet the criterion / Scenario contract tests (per stop) / `records/manual-tests/availability/nfr-avl-004.md`”
- **Bad example**: “Around checkout / - / - / The requirements definition document / It works correctly / Unit tests / `tests/`” (there is neither a layer nor a location in the authoritative source, and neither pass or fail nor the location can be decided)

### 6.2. Pairs that do not apply

- Decision criterion: Is the reason a fact that can be confirmed from the authoritative source or configuration, such as that the target has no promise of that kind or that the counterpart is not under your control?
- **Good example**: “Synchronization, own: All own components use synchronous calls, and the authoritative source has no constraint on the order of calls”
- **Bad example**: “Synchronization: out of scope” (neither own or counterpart nor a reason is given)

### 6.3. Population for the checks and out of scope

- Decision criterion: For each requirement item, is it clear whether it is checked, was excluded, or has not been decided yet, and for those excluded, can it be traced what protects them instead?
- **Good example**: In the table of the population, “`[[sac-checkout\|Checkout acceptance criteria]]` / `SAC-PERF-03` / Excluded / Checking the outstanding credit balance is not among the operations of this CLI”, and in out of scope, “`` [[sac-checkout\|Checkout acceptance criteria]] `SAC-PERF-03` `` / As in the population for the checks / The contract list of customer management”
- **Bad example**: “Some non-functional requirements are out of scope” (it is unclear which items, and what protects them instead)

## 7. Prohibited content

| Prohibited content                                                                                                                             | Reason                                                                                                                          |
| ---------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Copying test cases, combinations of inputs, states, and environments, or the procedures and results of tests performed by people into the list | Because the authoritative sources are the test code and the record files, and keeping them in two places leads to discrepancies |
| Copying the content of the contracts in the authoritative source (such as an entire schema or a table of target values) into the list          | Because the list is left behind when the authoritative source is changed                                                        |
| Listing contracts without an authoritative source, or assigning contract IDs made only for the list                                            | Because the source of the contract cannot be traced, and it cannot be compared with the authoritative source                    |
| Setting up stages or columns by the names of phases, such as unit and integration                                                              | Because it becomes a second way of dividing alongside the stages of the testing policy, and judgments are split by phase        |
| Excluding requirement items from the population without writing the reason and where they are covered                                          | Because it cannot be distinguished whether they were excluded or forgotten, and the denominator of the checks cannot be trusted |
| Dividing the tests of one contract among multiple locations                                                                                    | Because it becomes unclear which test result decides pass or fail                                                               |
