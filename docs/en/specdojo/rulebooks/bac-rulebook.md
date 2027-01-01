---
specdojo:
  id: specdojo:bac-rulebook
  type: rulebook
  deliverable_type: requirement
  status: draft
  target_format: markdown
  recipe: specdojo:bac-recipe
  sample:
    - specdojo:bac-sample
    - specdojo:kinuya-accounting-bac-sample
  template: specdojo:bac-template
  translated_from:
    locale: ja
    source_hash: ea5fdf8dfc72c3ddc114102733c024ca2115afbbd22d712e7352073506b6dcb6
    date: "2027-01-02"
---

# Business Acceptance Criteria Rulebook

These rules define the acceptance criteria by which the people in charge of the business judge “we can run the business with this system”, at a level of detail that can be handed over to acceptance test design.

## 1. General policy

- As the business acceptance criteria in the [[specdojo:deliverables-reference|Deliverables Reference]], define the criteria for agreeing on and confirming whether the business specifications solve the problems of the users. The mere existence of specifications is not enough to judge that the business can be run, so work them out into usage situations and results that can be confirmed.
- Cover one acceptance target (the range of business that the people in charge of the business accept as a series of results) in one document, and choose scenarios that connect to the problems and expected value of the intended audience.
- Convert business specifications that have already been decided into acceptance criteria. Do not finalize new business decisions, thresholds, or approvals of exceptions in BAC.
- Make expected results observable facts such as states, records, and handoffs. Do not use implementation or screen procedures as a substitute for acceptance criteria.
- The higher-level index and standards are the authoritative sources for common matters; delegate syntax, values, and storage structures to schemas and references.
- Common operation: Follow the member definitions of the adopting project for role assignments, and the [[specdojo:document-metadata-standard|Document Metadata Standard]] for the promotion and approval of `status`, revision and retirement, and carrying over unresolved matters to the register; do not rephrase them in this document or in the deliverables. Handle the formatting and lint of documents in the validation of the repository, and do not include them in the acceptance check of the business.

## 2. Position in the documentation

BAC states the needs for confirming that the business can be carried out, based on BPS, business rules, and the acceptance criteria of the project, and it is an input to design and acceptance test design. Do not include detailed test procedures or execution results.

In the quality specifications category of the [[specdojo:track-design-guide|Track Design Guide]], BAC receives the business specifications and passes them to the acceptance test specifications and their execution. It confirms the business flow of BPS, the decision rules of BR, the user operations of UIS, and the business events of BES across the business from its start to its result; the input sources are the authoritative sources for the definitions in each specification.

## 3. File naming and IDs

- `bac-<subject>.md`, which expresses the acceptance target, is recommended for the filename; follow the deliverable catalog for the location. When using serial numbers or Japanese names, make the mapping between the ID and path of the same target unique in the catalog, and do not change the ID merely because the display order or display name changes.
- Choose a new ID by where the document is placed: `bac-<subject>` for product documents and `<project-id>:bac-<subject>` for project documents. For existing documents, use the declared ID, and do not infer another ID from the filename. Follow the [[specdojo:id-and-file-naming-standard|Document ID and File Naming Standard]] for the common rules.
- Give each scenario an identifier that is unique within the document. When a case table is used, also give the rows IDs so that they can be traced from the basis and the test design.

## 4. Recommended frontmatter

The [[specdojo:document-metadata-standard|Document Metadata Standard]] and `docs/specdojo/schemas/v1/deliverable-frontmatter.schema.yaml` are the authoritative sources for the types, allowed values, and key placement of the common fields (such as `id`, `type`, and `status`), and for which fields are required.

| Field            | Value                                                                         | Required | Description                                                                                                                                                                    |
| ---------------- | ----------------------------------------------------------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `type`           | `requirement`                                                                 | Yes      | Represents business acceptance criteria                                                                                                                                        |
| `rulebook`       | `specdojo:bac-rulebook`                                                       | Yes      | Declares the ID of this rulebook                                                                                                                                               |
| `based_on`       | Preceding deliverables that are the basis for the acceptance criteria         | Optional | Under catalog management, follow the range of `depends_on`, and do not copy the project context as is                                                                          |
| `part_of`        | Parent BAC                                                                    | Optional | Use when there is a parent BAC                                                                                                                                                 |
| `supersedes`     | Old BAC                                                                       | Optional | Use when replacing an old BAC                                                                                                                                                  |
| Typed references | Relationships defined in “Typed references” in the Document Metadata Standard | Optional | Use for relationships such as satisfying needs and verification from tests. Distinguish them from `based_on`, which shows the basis, and do not add your own relationship keys |

## 5. Content requirements

The template declared in the frontmatter is the authoritative source for the order of headings, tables, and the skeleton of entry fields. The conditions that must hold for the content are as follows.

| Content               | Required | Condition that must hold                                                                                                                                                                                                                           |
| --------------------- | -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Overview              | Yes      | The acceptance target, intended audience, value to protect, usage situation, scope and what is out of scope, and basis are clear. It shows the verifier on the business side and the matters to agree on                                           |
| Acceptance criteria   | Yes      | For each scenario, the ID, basis, premises, operation, expected results, and assessment method are mapped to one another. It covers the normal path and, to the extent necessary, exceptions, stops, and resumptions whose business result differs |
| Notes / future issues | Yes      | It writes the open question of each matter that is not finalized, the affected scenarios, and the interim handling. If nothing is unresolved, “None” is written explicitly                                                                         |

### 5.1. Conventions for writing scenarios

- In the premises, write the state at the start, the required inputs, and the permissions. Place common premises only once at the beginning of the acceptance criteria, and state the premises that differ in exception scenarios explicitly.
- In the operation, show the business action by the person in charge. In the expected results, show the changes after the operation, and also the records that must not be finalized at a stop and the handoff to the next person in charge.
- The assessment method is required. Map each item of the expected results to a verifier, when to check, where to observe (such as records, screens, and business documents), and what to compare against. Record any case where the expected result cannot be derived from the premises and inputs as an unresolved matter.
- When only the conditions change for the same operation and observation points, they may be combined into a case table. When the stopping range or where to resume differs, separate the scenarios.

### 5.2. Conditions for completing the check

- The scenarios needed for the values and scope in the overview are all present, and the basis of each scenario and `based_on` resolve to valid preceding deliverables. Under catalog management, they are also consistent with the dependencies.
- Every scenario has premises, an operation, observable expected results, and an assessment method, and the normal path and the necessary exceptions, stops, and resumptions can be judged.
- No matter that affects whether acceptance passes or fails is left unfinalized. Do not treat the finalization of the document as a track record of having passed an acceptance trial.

## 6. Writing guidance

### 6.1. Overview

- Decision criterion: Always write the business problems and expected value of the intended audience, the usage situation, the scope and what is out of scope, and the verifier and the person who agrees on the business side. Show which scenario ID confirms each value, and add a reference when what is out of scope is covered by another BAC. Inherit the higher-level Why by a summary and a reference.
- Good example: “BAC-01 confirms that family members can record sales and inventory and hand them off even when they mind the shop, and the shop representative agrees to the acceptance. Returns and purchasing are out of scope”.
- Bad example: “The system works correctly”. The users, the target, and the business that is accomplished are unclear.

### 6.2. Acceptance criteria

- Decision criterion: The expected results are determined from the premises and operation, and the verifier can judge pass or fail from the evidence. The referenced document is the authoritative source for the business decisions themselves.
- Good example: “Finalize the sale of 2 units of a product whose inventory is 5 units. One sales record remains, and inventory becomes 3 units. The family user representative compares both records after the finalization”.
- Bad example: “Pressing the confirm button processes it correctly”. There is no observation point, and it depends on screen operations.

#### 6.2.1. Separating differences and exceptions

- The recommended columns of the case table are “Case ID / Conditions and inputs / Expected result (observation point)”. Place the operation and the assessment method in the common part, and do not repeat the same content in each row.
- Good example: When only the quantity differs for the same sales operation, combine the cases in a table; for the case where recording is impossible, show the unfinalized state and the handoff destination in a separate scenario.
- Bad example: Combine normal completion, missing input, and resumption into a single “respond if there is an error”. The conditions under which the business can continue cannot be distinguished.

### 6.3. Notes / future issues

- Decision criterion: Open questions that stop the current acceptance can be distinguished from future extensions, and the affected scenarios and interim handling are clear. Add `_TODO_` to what the author has not finished confirming or writing, `_UNDECIDED_` to matters waiting for a decision, and `_ASSUMPTION_` to provisional premises and values, and once they are resolved, update them to the finalized content and remove the label.
- Add who decides and when to `_UNDECIDED_` and `_ASSUMPTION_`, following “Context markers” in the [[specdojo:document-metadata-standard|Document Metadata Standard]]. In a table, write them in the columns for the owner and decision maker and for the decision timing.
- An acceptance trial that has not been carried out yet is neither an unresolved matter nor an omission. Do not add a marker; write in an ordinary sentence in `Assessment method` which acceptance test checks it.
- For scenarios to be added in the future, leave the out-of-scope range and the conditions for adding them. When the targets of `based_on` or the acceptance scope change, identify the affected scenarios and expected values, and do not finalize acceptance under the old conditions until the changed business conditions are finalized.
- Good example: “`_UNDECIDED_`: Whether to continue sales when recording is impossible. For now, sales are limited to when recording is possible; acceptance of that path is on hold, and passing the current scenarios does not substitute for it. Decided by: `PO`; decided when: before the acceptance trial”.
- Bad example: “Exceptions will be considered later”. The affected range and the interim handling are unclear.

## 7. Prohibited content

| Prohibited content                                                                                                                                       | Reason                                                                                                      |
| -------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Writing physical tables, SQL, implementation classes, detailed APIs, or click procedures as business conditions                                          | Because the business conditions would depend on the implementation and screen operations                    |
| Restating the details of values, syntax, and structures in schemas and references (show references to the authoritative sources needed for confirmation) | Because it causes duplicate maintenance with the authoritative source                                       |
| Using only “no problem” or “processed correctly” as a substitute for expected results or an assessment method                                            | Because pass or fail cannot be judged                                                                       |
| Adding numeric values, decision authority, or approvals of exceptions without a basis. Treating unresolved matters as already passed or approved         | Because it would finalize business decisions in BAC                                                         |
| Copying the full text of the business specifications, detailed test procedures, or acceptance track records into the body of BAC                         | Because it causes duplicate maintenance with the authoritative source and exceeds the responsibility of BAC |
