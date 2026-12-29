---
specdojo:
  id: specdojo:nfr-index-rulebook
  type: rulebook
  deliverable_type: requirement
  status: draft
  recipe: not-needed
  sample: specdojo:nfr-index-sample
  template: specdojo:nfr-index-template
  translated_from:
    locale: ja
    source_hash: 64846e526e23d4902b90b4d3e30f07626c09c7baaf61597e85200e577e76db46
    date: "2026-12-29"
---

# Non-Functional Requirements Index Rulebook

This rulebook defines the rules for creating `nfr-index`, the entry point that manages non-functional requirements (NFRs) in separate volumes for 8 categories (reliability, availability, maintainability, integrity, security and safety, performance, operations, and usability). `nfr-index` is a document for deciding which documents to update when separate volumes are added, consolidated, retired, or revised, and where to trace the requirements of each category and their verification, operation, and decision records.

## 1. General policy

- **Responsibility boundary**: Each `nfr-<category>` separate volume is the authoritative source for the requirements, pass/fail criteria, and verification methods; do not restate detailed requirements in `nfr-index`.
- **Level of description**: Assume that the requirements in the separate volumes are in a state in which pass or fail can be judged, and do not write implementation details.
- **Starting point of changes**: When separate volumes are added, consolidated, retired, or revised, update `nfr-index` first.
- **Common operation**: Follow the member definitions of the adopting project for role assignments, and the [[specdojo:document-metadata-standard|Document Metadata Standard]] for the promotion and approval of `status`, revision and retirement, and carrying over unresolved matters to the register; do not restate them in this document or in the deliverables. Handle the formatting and lint of documents in the validation of the repository, and do not include them in the business verification of the deliverable.

## 2. Position in the documentation

- `nfr-<category>`: The NFR body of each category (separate volume). It belongs to this document through `part_of`.
- `sac-*`: The conditions for accepting the NFRs.
- `cbt-contracts`: The “Quality of service” contracts that check the NFRs, and the locations of the tests.
- `opd-*` / `opr-*`: The operations policy and operations procedures.
- `decision` items in the project register: The criteria for exceptions and the decision records.

## 3. File naming and IDs

- Make the location `docs/ja/product/060-non-functional-requirements/nfr-index.md`, following the [[specdojo:docs-structure-guide|Documentation Structure Guide]].
- Make the document ID `nfr-index`. Because it is a product document, do not add a namespace.
- Use the category name for the ID of a separate volume (e.g. `nfr-reliability`), and as a rule make one separate volume equal one category.

## 4. Recommended frontmatter

The [[specdojo:document-metadata-standard|Document Metadata Standard]] and `docs/specdojo/schemas/v1/deliverable-frontmatter.schema.yaml` are the authoritative sources for the types and allowed values of the common fields (such as `id`, `type`, and `status`), and for which fields are required.

| Field      | Value                         | Required | Description                                                                                                                                                                                        |
| ---------- | ----------------------------- | -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `type`     | `requirement`                 | Yes      | Shows that it is a requirement deliverable                                                                                                                                                         |
| `rulebook` | `specdojo:nfr-index-rulebook` | Yes      | Declares the ID of this rulebook                                                                                                                                                                   |
| `based_on` | Basis for defining the NFRs   | Optional | List only business specifications, architecture policies, and operations policies. Follow “Allowed range of `based_on`” in the [[specdojo:document-metadata-standard\|Document Metadata Standard]] |

## 5. Content requirements

Place the following headings in the body in this fixed order.

| No. | Heading                                                                       | Required | Acceptance criteria                                                                                                                   |
| --- | ----------------------------------------------------------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Overview (scope and management policy)                                        | Yes      | The purpose of managing in separate volumes and the authoritative source of the requirements are clear                                |
| 2   | Category list (8 categories)                                                  | Yes      | All 8 categories have a purpose and representative indicators                                                                         |
| 3   | List of separate volumes (ID / reference)                                     | Yes      | The separate volume ID and reference of each category can be traced unambiguously                                                     |
| 4   | Where to start a change (addition, consolidation or retirement, and revision) | Yes      | What to update and the completion condition are given for the addition, removal, merging, splitting, and revision of separate volumes |
| 5   | Links to related documents                                                    | Yes      | There are navigation links to the verification, operation, and decision records of each category                                      |

## 6. Writing guidance

### 6.1. Overview (scope and management policy)

- Show the purpose of managing in separate volumes (ease of finding, maintainability, and review efficiency) in 1 to 3 paragraphs, and state explicitly that the separate volumes are the authoritative source for the requirements.

### 6.2. Category list (8 categories)

- List the 8 fixed categories, and show the “purpose” and “representative indicators” of each category briefly.
- Good example: “Availability / Keeping the system usable / Operating rate, RTO/RPO”. Bad example: “Availability / It does not stop / It is high” (the indicator cannot be measured).

### 6.3. List of separate volumes

- Describe the separate volume ID, reference, and notes in a table, and make the reference unambiguously traceable by a path relative to the repository or by an ID. Do not write the owners of the separate volumes.
- Good example: “`nfr-performance` / `nfr-performance.md`”. Bad example: “Performance / See the attachment” (the reference cannot be traced).

### 6.4. Where to start a change

- For each of addition, removal, merging, splitting, and revision, show the documents to update (the category list and list of separate volumes of this document, the related `sac-*`, and the relevant rows of `cbt-contracts` and their tests).
- Assess the completion condition of merging and splitting by the following: the requirements of the old separate volumes have moved to the new ones without duplication, and the verification links point to the new ones.
- Assess the completion condition of a revision (a change of a requirement or criterion value in a separate volume) by the following: the `sac-*` that verify the changed requirement, the relevant rows of `cbt-contracts`, and the tests refer to the same criterion value. For a revision that does not change the ID or reference of the separate volume, do not update the category list or the list of separate volumes of this document.

### 6.5. Links to related documents

- For each category, place navigation links to the verification (SAC/CBT), operation (OPD/OPR), and decision records.
- Make the verification destination the “Quality of service” rows in the [[specdojo:cbt-contracts-rulebook|Contract List (Contract-Based Testing) Rulebook]], and identify them by the document ID of the authoritative source and its heading or requirement ID. Do not assign contract IDs of your own. For the requirements and criterion values, refer to the NFR, and when acceptance criteria are set, to the `sac-*`; do not copy them into the contract list.
- Make it possible to trace to the locations of the tests that the rows show, and follow the [[specdojo:cbt-test-code-rulebook|Test Implementation (Contract-Based Testing) Rulebook]] for the names and cases of the tests and the records of the results.
- Follow the [[specdojo:cbt-policy-rulebook|Testing Policy (Contract-Based Testing) Rulebook]] for the stages and frequency of measurement, and separate the frequencies of load tests, recovery drills, and monthly inspections. For reviews and checks of operation records by people, keep their methods and where to record them, and show the reason for not automating them in “What people check” of `cbt-policy`.
- Mark contract lists and tests that have not been created as provisional, and when there is no navigation link, show `(none)` and the reason.

## 7. Prohibited content

| Prohibited content                                                     | Reason                                                                      |
| ---------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| Describing the detailed requirements of a category in `nfr-index`      | Because it leads to duplication and inconsistency with the separate volumes |
| Leaving out any of the 8 category definitions                          | Because completeness and comparability decrease                             |
| Listing only IDs whose reference is unknown                            | Because they become untraceable                                             |
| Leaving ambiguous expressions with which pass or fail cannot be judged | Because the requirements become unverifiable                                |
