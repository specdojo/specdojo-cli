---
specdojo:
  id: specdojo:sac-rulebook
  type: rulebook
  deliverable_type: requirement
  status: draft
  recipe: specdojo:sac-recipe
  sample: specdojo:sac-sample
  template: specdojo:sac-template
  translated_from:
    locale: ja
    source_hash: 349b307391d684f72070a6c4e22374439af23d7935fc7d143b481aaea82da28e
    date: "2027-01-02"
---

# System Acceptance Criteria (SAC) Rulebook

This rulebook defines the criteria for describing the pass criteria of the system as a whole (such as functions, non-functional aspects, failures, and migration) in a verifiable Markdown format, and for making the basis of the acceptance decision clear.

## 1. General policy

- SAC is the **exit criteria (pass criteria) of the system as a whole**.
  - Example: “The performance tests satisfy all NFRs, and there are 0 serious failures”
- Write acceptance criteria as **facts that can be observed and measured**. Do not turn them into a procedure manual; summarize the inputs / operations and the expected results.
- As a rule, use one file for one acceptance target (a coherent set of pass criteria).
  - Example: `Performance`, `Failure recovery`, `Security (permissions / audit)`, `Migration (initial data)`
- Convert decided NFRs, BACs, and other requirements into pass criteria. Do not decide new thresholds or needs in the SAC.
- **Common operation**: Follow the member definitions of the adopting project for role assignments, and the [[specdojo:document-metadata-standard|Document Metadata Standard]] for the promotion and approval of `status`, revision and retirement, and carrying over unresolved matters to the register; do not rephrase them in this document or in the deliverables. Handle the formatting and lint of documents in the validation of the repository, and do not include them in the acceptance criteria.

## 2. Position in the documentation

SAC is used when deciding whether the system may be accepted, and when breaking down the pass criteria in lower-level test design.

- Basis: The non-functional requirements (each category of the [[specdojo:nfr-index-rulebook|Non-Functional Requirements]]) and the acceptance criteria of the project. The basis is the authoritative source for the definitions of thresholds and needs.
- Boundary with BAC: Whether the people in charge of the business can carry out the business is covered by the [[specdojo:bac-rulebook|Business Acceptance Criteria]]. SAC covers the pass criteria of the system for functions, non-functional aspects, failures, and migration, and does not restate the conditions that must hold for business scenarios.
- Lower level: The rows of the [[specdojo:cbt-contracts-rulebook|Contract List (Contract-Based Testing)]] refer to acceptance criterion IDs as the authoritative sources of the contracts, so keep the IDs stable. Do not include detailed test procedures or execution results in the SAC.

## 3. File naming and IDs

- File name: `sac-<term>.md`, where `<term>` is a lowercase kebab-case name that expresses the acceptance target (examples: `sac-performance.md`, `sac-reliability.md`).
- Document ID: SAC is a product document, so follow the [[specdojo:id-and-file-naming-standard|Document ID and File Naming Standard]] and use `sac-<term>` without a namespace. Make it match `local_id` in the deliverable catalog.
- Document title (H1): `# System Acceptance Criteria: <acceptance target>` (example: `# System Acceptance Criteria: Performance`).
- Give each acceptance criterion an ID that is unique within the document (example: `SAC-PERF-01`), and do not renumber the IDs in a revision.
- If the acceptance target grows too large, split it by category or subsystem, and specify the higher-level SAC in `part_of` of the lower-level documents.

## 4. Recommended frontmatter

The [[specdojo:document-metadata-standard|Document Metadata Standard]] and `deliverable-frontmatter.schema.yaml` are the authoritative sources for the types and allowed values of the common fields (such as `id`, `type`, and `status`), and for which fields are required.

| Field        | Value                                                                            | Required | Description                                                                                       |
| ------------ | -------------------------------------------------------------------------------- | -------- | ------------------------------------------------------------------------------------------------- |
| `type`       | `requirement`                                                                    | Yes      | Represents acceptance criteria                                                                    |
| `rulebook`   | `specdojo:sac-rulebook`                                                          | Yes      | Declares the ID of this rulebook                                                                  |
| `based_on`   | Requirements that are the basis for the acceptance criteria, such as NFR and BAC | Yes      | Write the IDs of the basis. Keep them within the range of `depends_on` in the deliverable catalog |
| `part_of`    | Higher-level SAC                                                                 | Optional | Use when the document is split                                                                    |
| `supersedes` | Old SAC                                                                          | Optional | Use when replacing an old SAC                                                                     |

After creating or updating the document, check with the validation of the repository, such as the frontmatter check in the `Validation` section of the [[specdojo:document-metadata-standard|Document Metadata Standard]], that each ID in `based_on` resolves to an existing document.

## 5. Content requirements

Place the following sections in order in each SAC. Number the headings according to the Markdown conventions.

| Section                  | Required | Condition that must hold                                                                                                                                                            |
| ------------------------ | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1. Overview              | Yes      | What counts as a pass (the exit criteria), the scope of the acceptance target and what is out of scope, and the basis (consistent with `based_on`) are clear                        |
| 2. Acceptance criteria   | Yes      | For each acceptance criterion, the ID, premises, operation, expected results, and assessment method are mapped to one another                                                       |
| 3. Notes / future issues | Yes      | The open questions of premises that are not decided, the affected acceptance criteria, and the interim handling are written. If nothing is unresolved, “None” is written explicitly |

Make each acceptance criterion one `###` heading, and place its elements under `####` headings.

- `### 2.n. <acceptance criterion ID> <short criterion name>`
  - `#### 2.n.1. Premises` (initial state, test environment, load conditions, and data volume)
  - `#### 2.n.2. Operation` (summary of the inputs / operations / events)
  - `#### 2.n.3. Expected results` (observation points, measured values, and thresholds)
  - `#### 2.n.4. Assessment method` (where to observe, and the boundary between pass and fail)

When the same operation is repeated with only the conditions / inputs changed, the differences may be combined in a table under `#### 2.n.3. Case list` instead of the expected results (recommended columns: Case ID / Premises (conditions, load, data volume) / Expected results (observation points, criteria)). Place the operation and the assessment method in the common part, and do not repeat them in each row.

## 6. Writing guidance

### 6.1. Overview

- Decision criterion: State the exit criteria in 1 to 3 sentences, and show the scope, what is out of scope, and the NFRs and BACs that are the basis. When what is out of scope is covered by another SAC, add a reference to it.
- Good example: “It passes when the inventory lookup and sales registration APIs respond within the thresholds of NFR-PERF at normal and peak times. The output of business documents is covered by sac-reporting”.
- Bad example: “The performance of the system is sufficient”. The target and the threshold are unclear.

### 6.2. Acceptance criteria

- Decision criterion: The expected results are determined from the premises and the operation, and pass or fail can be judged at the place of observation given in the assessment method. Cover the representative patterns with about 2 to 8 criteria, and do not pack multiple requirements into one criterion.
- Use the following as a guide for the expected results and observation points of each category.

| Category       | Expected results                                                                                          | Examples of observation points                    |
| -------------- | --------------------------------------------------------------------------------------------------------- | ------------------------------------------------- |
| Function       | The states, records, and outputs after processing are finalized as specified                              | State of the data, output files                   |
| Non-functional | The indicator satisfies the criterion (value and unit)                                                    | Test reports, values measured by monitoring       |
| Failure        | Detection, stopping range, recovery time (RTO), and range of loss (RPO)                                   | Records of failure tests, monitoring alerts       |
| Migration      | The numbers of records and the totals match, and the business data can be referred to after the migration | Comparison results before and after the migration |

- Assessment method: Write the boundary between pass and fail (example: it passes if P95 is within 500ms) and where to observe it. Do not require the body to assign the person who judges; handle that assignment in the member definitions of the adopting project and the register.
- Good example: “When the inventory lookup API is called for 10 minutes at a load of 100 RPS, equivalent to the peak time, the P95 of the response time is within 500ms. Judge with the P95 value in the load test report”.
- Bad example: “It works without problems even under load”. There is no premise, no indicator, and no place to observe.

### 6.3. Notes / future issues

- Decision criterion: Open questions that stop the current acceptance can be distinguished from future extensions, and the affected acceptance criteria and the interim handling are clear. Add `_TODO_` to what the author has not finished confirming or writing, `_UNDECIDED_` to matters waiting for a decision, and `_ASSUMPTION_` to provisional premises and values, and once they are decided, reflect them in the body and remove the label.
- Add who decides and when to `_UNDECIDED_` and `_ASSUMPTION_`, following “Context markers” in the [[specdojo:document-metadata-standard|Document Metadata Standard]]. Write them in “Interim handling” or in the sentence before the table, without adding columns.
- A test that has not been carried out yet is neither an unresolved matter nor an omission. Do not add a marker; write in an ordinary sentence in `Assessment method` which test assesses it.
- Good example: “`_UNDECIDED_`: Definition of the peak time (bulk purchases of candy at the end of the year). It affects the load conditions of SAC-PERF-02, and the pass-or-fail judgment under those conditions is on hold until it is decided. Decided by: `PO`; decided when: before the acceptance test”.
- Bad example: “Performance will be considered in the future”. The affected range and the interim handling are unclear.

## 7. Prohibited content

| Prohibited content                                                                        | Reason                                                                  |
| ----------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| Physical table names, physical column names, and full SQL statements                      | They depart from the conceptual level and are easily broken by changes  |
| Listing implementation class / function names or the setting values of specific libraries | They depend on the implementation and are easily broken by changes      |
| Listing clicks / screen transitions word for word                                         | They are easily broken by UI changes, and the essence is buried         |
| Vague expressions such as “works correctly”, “no problem”, and “performance is good”      | They cannot be verified                                                 |
| Adding thresholds or needs without a basis                                                | They disagree with the NFRs and BACs that are the authoritative sources |
| Writing detailed test procedures or execution results                                     | They duplicate the lower-level test specifications                      |
