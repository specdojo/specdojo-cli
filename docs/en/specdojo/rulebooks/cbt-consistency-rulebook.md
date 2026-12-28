---
specdojo:
  id: specdojo:cbt-consistency-rulebook
  type: rulebook
  deliverable_type: test
  status: draft
  recipe: specdojo:cbt-consistency-recipe
  sample: specdojo:cbt-consistency-sample
  template: specdojo:cbt-consistency-template
  translated_from:
    locale: ja
    source_hash: 58a162d6a8a4f2276b9bd690ef2ecfa6f922477af756578a460b19ff989c3484
    date: "2026-12-28"
---

# Contract Consistency Check (Contract-Based Testing) Rulebook

These rules define the criteria for describing a contract consistency check document, which decides by which comparisons and by which means (types, schemas, comparison between documents, traces, or records of human checks) discrepancies between contracts (compatibility, refinement, and backward compatibility between versions) and the validity of scenario contracts are checked.

## 1. General policy

- Follow the [[specdojo:cbt-policy-rulebook|Testing Policy (Contract-Based Testing) Rulebook]] for the definitions of contracts, the 4 layers, own contracts and counterpart contracts, compatibility and refinement, stages, and gates, and do not restate them in this document. The deliverable of this document works out the contract consistency stage of the testing policy down to how each comparison is checked.
- For how to check, first choose a means by which pass or fail can be decided from the result of an automated check, such as a type check, schema validation, a schema diff check, or a trace. Use comparison between documents and records of human checks only for comparisons that cannot be measured by an automated check, and add the reason in the “How pass or fail is decided” column of the applicable row (omit it for the `validity` of scenario contracts).
- The authoritative record of the results of automated checks is the CI report, and the authoritative record of human judgments is the check record; in this document, write only a summary of the comparison, the means, how pass or fail is decided, and where results are put. Do not write a list of the discrepancies found; correct the authoritative source.
- **Common operation**: Follow the [[specdojo:document-metadata-standard|Document Metadata Standard]] for `status`, approval, revision and retirement, and carrying over unresolved matters.
- **What to update accordingly**: When rows are added to or removed from the contract list (`cbt-contracts`), revise “List of checks”; when the contract consistency gate of the testing policy is changed, revise how pass or fail is decided. When the tools of the checks or the places where results are put are changed, correct the “Where results are put” column.

## 2. Position in the documentation

The deliverable of this document is based on the testing policy (`cbt-policy`), and takes as the targets of its comparisons the rows of the contract list and the documents that are their authoritative sources (such as acceptance criteria, non-functional requirements, and I/F specifications). The gate of the contract consistency stage is decided by the results and check records of the rows of this document. Follow “Test names and contracts” in the [[specdojo:cbt-test-code-rulebook|Test Implementation (Contract-Based Testing) Rulebook]] for the format of the tags of requirement IDs and the meaning of the checks; this document decides only where in the gate those checks are used.

## 3. File naming and IDs

Follow the [[specdojo:id-and-file-naming-standard|Document ID and File Naming Standard]] for the ID naming rules.

- Make the `local_id` `cbt-consistency`, and place one document in the same range as the testing policy. Make the `id` `<project-id>:cbt-consistency` for a project document, and `cbt-consistency` for a product document.
- Make the filename `cbt-consistency.md`, and match its location to the declaration in the deliverable catalog.
- Identify the row of a comparison by the pair of the IDs and items of the authoritative documents compared. Do not assign IDs made only for this document.

## 4. Recommended frontmatter

The [[specdojo:document-metadata-standard|Document Metadata Standard]] and `deliverable-frontmatter.schema.yaml` are the authoritative sources for the types and allowed values of the common fields (such as `id`, `type`, and `status`), and for which fields are required.

| Field      | Value                                                                          | Required | Description                                                                                                                                                                         |
| ---------- | ------------------------------------------------------------------------------ | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `type`     | `test`                                                                         | Yes      | Represents how the contract consistency stage is checked                                                                                                                            |
| `rulebook` | `specdojo:cbt-consistency-rulebook`                                            | Yes      | Declares the ID of this rulebook                                                                                                                                                    |
| `based_on` | `cbt-policy` and `cbt-contracts`, and the authoritative sources to be compared | Yes      | Shows the defaults of the gate, and the sources of the comparisons. Follow “Allowed range of `based_on`” in the [[specdojo:document-metadata-standard\|Document Metadata Standard]] |

## 5. Content requirements

Place the following headings in the body in this order.

| Section                 | Required | Content and acceptance criteria                                                                                                                                             |
| ----------------------- | -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Overview                | Yes      | Show in 1 to 3 sentences the target contract list, the testing policy to follow, where the checks are run, and where the check records are put                              |
| List of checks          | Yes      | A table with one row per comparison. The columns follow the next subsection                                                                                                 |
| Records of human checks | Yes      | For each comparison checked by people, show the role that checks, what to record, and the handling of nonconformity and hold                                                |
| Notes / future issues   | Optional | Show undecided comparisons, such as those for which the contract of the counterpart is unavailable, together with the affected rows and the handling until they are decided |

### 5.1. Columns of the list of checks

| Column                      | Content                                                                                                                                                                                           |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Contracts compared          | IDs and items of the two authoritative sources (such as the counterpart contract and the promises stated by the counterpart, higher-level and lower-level contracts, or the old and new versions) |
| Type                        | Exactly one of `compatibility`, `refinement`, `backward compatibility`, and `validity`                                                                                                            |
| Means                       | One of `type check`, `schema validation`, `schema diff check`, `comparison between documents`, `trace`, and `record of a human check`                                                             |
| How pass or fail is decided | A condition by which pass / fail can be decided from the result, such as 0 failures of the check, or the judgment in the check record being valid                                                 |
| Trigger to run              | Such as per commit, when the authoritative source is changed, or before release                                                                                                                   |
| Where results are put       | The CI job and report of the check, or the file of the check record                                                                                                                               |

- For a counterpart row of the contract list, place a `compatibility` row if the promises stated by the counterpart are available as a document or schema. Leave counterparts for which they are unavailable to the counterpart contract tests, and write them in “Notes / future issues”.
- For higher-level contracts (acceptance criteria and non-functional requirements) that were divided into lower-level contracts (I/F specifications and component contracts), place a `refinement` row, and check by a trace that each higher-level item (limited to the population for the checks in the contract list) has one or more lower-level rows in the contract list. Count references to IDs that do not exist and contracts without a test as failures of the check. For rows checked by people, count the record file as the corresponding test. The trace looks only at whether a correspondence exists; a row that has no record of a pass for the target version is not counted as a pass at the gate of the stage of that row.
- For a contract that has a published version (an I/F specification, schema, or event), place a `backward compatibility` row, and use a diff check of the schemas of the old and new versions. When allowing a change that breaks compatibility, keep a check record for that version.
- For scenario contracts, place a `validity` row, and make the means `record of a human check`.

### 5.2. Records of human checks

- The target is human judgments about comparisons between contracts and the validity of scenario contracts. For records of contracts for which people check the result of running something, follow “Records of tests performed by people” in [[specdojo:cbt-test-code-rulebook|Test Implementation]].
- Write the records in a table with the following columns.

| Column                             | Content                                                                                                                                                                                          |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Comparison                         | The comparison checked by people. Include the ID and version of the target authoritative source                                                                                                  |
| Role that checks                   | The role that makes the judgment                                                                                                                                                                 |
| What to record                     | The judgment (valid, nonconforming, or on hold), the date of the judgment, and the basis                                                                                                         |
| Handling of nonconformity and hold | For nonconformity, the authoritative source to correct and the version with which to check again; for a hold, the register item to which it is sent and the handling of the gate in the meantime |

- As in the defaults of the testing policy, pass the gate only when there is a record of a “valid” judgment for the target version (except for exceptions permitted by the testing policy). Lead nonconformity to correction of the authoritative source and a hold to a register item, and when the authoritative source is corrected, check again with the new version.

## 6. Writing guidance

See the sample declared in `sample` of the frontmatter for the overall picture of the completed example.

### 6.1. List of checks

- Decision criterion: Can readers trace, from each row alone, which two authoritative sources are compared for what discrepancy, and which result decides pass or fail? Does the choice of means follow “General policy”? Do the counterpart rows of the contract list and the contracts that have a published version have a corresponding row or an entry in “Notes / future issues”?
- **Good example**: “v1 and v2 of ‘Format of the result’ in the print command integration specification / backward compatibility / schema diff check / 0 diffs that break compatibility / when the authoritative source is changed / the report of the `contract-diff` job in CI”
- **Bad example**: “The I/F specification and the implementation / - / review / there are no problems / as appropriate / -” (it is unclear what the discrepancy is, and neither pass or fail nor where results are put is decided)

### 6.2. Records of human checks

- Decision criterion: From the record alone, is it clear who judged which version of the scenario contracts valid, and are the destinations of nonconformity and hold decided?
- **Good example**: “The person in charge of the business at the shop judged BAC-01 to BAC-04 in v3 of the acceptance criteria `bac-checkout` valid against the actual checkout procedures (2026-05-01; basis: the checkout procedure document of the shop). BAC-05 is on hold, and the handling of discounts is decided in a register item”
- **Bad example**: “The acceptance criteria have been checked by the stakeholders” (there is no version, no one who judged, and no basis, and the handling of holds is also unclear)

## 7. Prohibited content

| Prohibited content                                                                                                      | Reason                                                                                                                                              |
| ----------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| Copying the results of the checks or a list of the discrepancies found into the document                                | Because the authoritative records are the CI report and the authoritative documents compared, and keeping them in two places leads to discrepancies |
| Making the means comparison between documents or a human check, contrary to how to choose the means in “General policy” | Because it cannot be checked again at each change to the authoritative source, and the gate depends on manual work                                  |
| Regarding a record of nonconformity or hold, or a record of a different version, as valid                               | Because it proceeds to later stages without the validity of the scenario contracts having been checked                                              |
| Placing a comparison without the ID of an authoritative source, or assigning an ID made only for this document          | Because the source of the comparison cannot be traced, and changes to the authoritative source cannot be followed                                   |
| Redefining in this document the format of the tags of requirement IDs or the meaning of the checks                      | Because it duplicates the rules of the test implementation (`cbt-test-code`)                                                                        |
| Dividing sections or comparisons by the names of phases, such as unit and integration                                   | Because it becomes a second way of dividing alongside the stages of the testing policy, and judgments are split by phase                            |
