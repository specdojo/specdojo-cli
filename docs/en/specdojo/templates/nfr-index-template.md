---
specdojo:
  id: specdojo:nfr-index-template
  type: template
  status: draft
  rulebook: specdojo:nfr-index-rulebook
  frontmatter_template:
    specdojo:
      id: _LOCAL_ID_
      type: requirement
      status: draft
      rulebook: specdojo:nfr-index-rulebook
      based_on: _BASED_ON_
  translated_from:
    locale: ja
    source_hash: 597ae1389742f712a6ca35adae7d2bdbb6267c2947245cdbffe2d13c65354298
    date: "2027-01-02"
---

# _DELIVERABLE_NAME_

## 1. Overview (scope and management policy)

_TODO_: Based on the following overview, write the target system and business operations, what is out of scope, and the purpose of dividing the requirements into separate volumes, in 1 to 3 paragraphs: _DELIVERABLE_OVERVIEW_

Each `nfr-<category>` separate volume is the authoritative source for the requirements, pass/fail criteria, and verification methods, and this document does not restate the requirements or target values.

- Documents used as the basis of the NFRs: _NFR_BASIS_LINK_

## 2. Category list (8 categories)

The following table shows, for each category, what this system ensures, and the representative indicators with which the separate volume judges pass or fail.

<!-- The 8 categories are fixed; do not add or remove rows. In “Representative indicators”, write only the names of measurable indicators, and do not write target values. -->

| Category            | What this system ensures | Representative indicators   |
| ------------------- | ------------------------ | --------------------------- |
| Reliability         | _QUALITY_TO_ENSURE_      | _REPRESENTATIVE_INDICATORS_ |
| Availability        | _QUALITY_TO_ENSURE_      | _REPRESENTATIVE_INDICATORS_ |
| Maintainability     | _QUALITY_TO_ENSURE_      | _REPRESENTATIVE_INDICATORS_ |
| Integrity           | _QUALITY_TO_ENSURE_      | _REPRESENTATIVE_INDICATORS_ |
| Security and safety | _QUALITY_TO_ENSURE_      | _REPRESENTATIVE_INDICATORS_ |
| Performance         | _QUALITY_TO_ENSURE_      | _REPRESENTATIVE_INDICATORS_ |
| Operations          | _QUALITY_TO_ENSURE_      | _REPRESENTATIVE_INDICATORS_ |
| Usability           | _QUALITY_TO_ENSURE_      | _REPRESENTATIVE_INDICATORS_ |

## 3. List of separate volumes (ID / reference)

The following table shows the separate volume ID and reference of each category. The references are paths relative to the folder of this document. One separate volume covers only one category, and belongs to this document through `part_of`.

<!-- In “Notes”, write matters such as undecided target values with `_UNDECIDED_`, together with who decides and when. If there are none, write “-”. Do not write the owner of a separate volume. -->

| Category            | Separate volume ID    | Reference                | Notes          |
| ------------------- | --------------------- | ------------------------ | -------------- |
| Reliability         | `nfr-reliability`     | `nfr-reliability.md`     | _VOLUME_NOTES_ |
| Availability        | `nfr-availability`    | `nfr-availability.md`    | _VOLUME_NOTES_ |
| Maintainability     | `nfr-maintainability` | `nfr-maintainability.md` | _VOLUME_NOTES_ |
| Integrity           | `nfr-integrity`       | `nfr-integrity.md`       | _VOLUME_NOTES_ |
| Security and safety | `nfr-security-safety` | `nfr-security-safety.md` | _VOLUME_NOTES_ |
| Performance         | `nfr-performance`     | `nfr-performance.md`     | _VOLUME_NOTES_ |
| Operations          | `nfr-operations`      | `nfr-operations.md`      | _VOLUME_NOTES_ |
| Usability           | `nfr-usability`       | `nfr-usability.md`       | _VOLUME_NOTES_ |

## 4. Where to start a change (addition, consolidation or retirement, and revision)

When a separate volume is changed, this document is updated first. The following table shows, for each type of change, the documents to update and the condition under which the change is judged to be finished.

<!-- In “Example”, write a change that can happen in this system. Correct the other columns only when the structure of the documents differs. -->

| Type of change | Example          | Documents to update                                                                                                                                                                                                | Completion condition                                                                                                                                                 |
| -------------- | ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Addition       | _CHANGE_EXAMPLE_ | The category list, list of separate volumes, and navigation links of this document; the new separate volume; the `sac-*` that verify it; and the relevant rows of `cbt-contracts` and their tests                  | The new separate volume belongs to this document through `part_of`, and the verification column of the table of navigation links is not `(none)`                     |
| Removal        | _CHANGE_EXAMPLE_ | The category list, list of separate volumes, and navigation links of this document; and the `sac-*`, the relevant rows of `cbt-contracts`, and their tests that point to the separate volume to remove             | No document points to the ID of the removed separate volume                                                                                                          |
| Merging        | _CHANGE_EXAMPLE_ | The list of separate volumes and navigation links of this document; the separate volume merged into; and the `sac-*`, the relevant rows of `cbt-contracts`, and their tests that point to the old separate volumes | The requirements of the old separate volumes have moved to the one merged into without duplication, and the verification links point to it                           |
| Splitting      | _CHANGE_EXAMPLE_ | The list of separate volumes and navigation links of this document; each separate volume after the split; and the `sac-*`, the relevant rows of `cbt-contracts`, and their tests                                   | Each requirement of the old separate volume has moved to only one of those after the split, and the verification links point to the separate volumes after the split |
| Revision       | _CHANGE_EXAMPLE_ | The separate volume concerned, and the `sac-*`, the relevant rows of `cbt-contracts`, and their tests that verify the changed requirement                                                                          | The separate volume, the acceptance criteria, the relevant rows of the contract list, and the tests refer to the same criterion value                                |

When a revision does not change the ID or reference of the separate volume, the category list and the list of separate volumes of this document are not updated.

## 5. Links to related documents

The following table shows, for each category, in which documents to trace the verification that checks pass or fail, the operation that keeps the requirements, and the decision records of exceptions. The contract list used as the verification destination is its “Quality of service” rows, which are identified by the document ID of the separate volume and the requirement ID.

<!-- In “Verification”, write the acceptance criteria (documents starting with `sac-`) and the requirement IDs of the rows of `cbt-contracts`. For a document that does not exist yet, use code notation instead of a link and write “(not created)”. In a cell without a navigation link, write “(none)” and the reason. -->

| Category            | Verification (SAC/CBT) | Operation (OPD/OPR) | Decision record   |
| ------------------- | ---------------------- | ------------------- | ----------------- |
| Reliability         | _VERIFICATION_LINKS_   | _OPERATION_LINKS_   | _DECISION_RECORD_ |
| Availability        | _VERIFICATION_LINKS_   | _OPERATION_LINKS_   | _DECISION_RECORD_ |
| Maintainability     | _VERIFICATION_LINKS_   | _OPERATION_LINKS_   | _DECISION_RECORD_ |
| Integrity           | _VERIFICATION_LINKS_   | _OPERATION_LINKS_   | _DECISION_RECORD_ |
| Security and safety | _VERIFICATION_LINKS_   | _OPERATION_LINKS_   | _DECISION_RECORD_ |
| Performance         | _VERIFICATION_LINKS_   | _OPERATION_LINKS_   | _DECISION_RECORD_ |
| Operations          | _VERIFICATION_LINKS_   | _OPERATION_LINKS_   | _DECISION_RECORD_ |
| Usability           | _VERIFICATION_LINKS_   | _OPERATION_LINKS_   | _DECISION_RECORD_ |

- Stages and frequency of measurement, what people check, and the reason for not automating it: _CBT_POLICY_LINK_
