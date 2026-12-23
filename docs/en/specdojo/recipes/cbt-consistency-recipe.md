---
specdojo:
  id: specdojo:cbt-consistency-recipe
  type: recipe
  status: draft
  rulebook: specdojo:cbt-consistency-rulebook
  sample: specdojo:cbt-consistency-sample
  translated_from:
    locale: ja
    source_hash: d152af6763a6477c6ff9f0b7979472845b15d75890318622c92337889aa47f8d
    date: "2026-12-23"
---

# Contract Consistency Check (Contract-Based Testing) Recipe

This recipe shows how to write the check of discrepancies between contracts and of the validity of scenario contracts so that, for each comparison, pass or fail can be decided from the result of an automated check or from the record of a human check.

## 1. How to use this recipe

- The contract consistency check document inherits what the contract consistency stage of the testing policy protects, namely that “there are no discrepancies between contracts before components are built” (Why); decides the type, means, and how pass or fail is decided for each comparison (What); and supports this with the trigger to run, where results are put, and the handling of records of human checks (How). Identify a comparison by the IDs and items of the two authoritative sources, and make it traceable to the row of the contract list and to the CI job or the file of the check record (Trace).
- Prepare “Information to collect” in notes, and write in the order of “Overall procedure”.
- After writing, reread with “Viewpoints” and check with “Final checks”.

## 2. Information to collect

Leave in the notes _TODO_ for what cannot be confirmed, _UNDECIDED_ for what has not been decided, and _ASSUMPTION_ for provisional premises.

| Item                                                   | Information to collect                                                                                                                                                 | Where to get it                                                                  |
| ------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| Defaults of the contract consistency stage             | The gate conditions and tools that the testing policy places in the contract consistency stage                                                                         | Testing policy                                                                   |
| Rows of the contract list                              | The kind of contract (own, counterpart, or scenario) of each row, and the ID and item of the authoritative source                                                      | Contract list                                                                    |
| Promises stated by the counterpart                     | For each counterpart row, whether the promises stated by the counterpart are available as a document, schema, OpenAPI, or the like, and if not, the reason             | I/F specification, terms of provision of the counterpart, asking the counterpart |
| How contracts are divided into higher and lower levels | Which I/F specifications and component contracts the items of the acceptance criteria and non-functional requirements were divided into                                | Acceptance criteria, non-functional requirements, contract list                  |
| Contracts that have a published version                | The I/F specifications, schemas, and events published externally, and how their versions are assigned                                                                  | I/F specification, release records                                               |
| Usable checks and where results are put                | The names of the CI jobs that can run type checks, schema validation, diff checks, and traces, and where the reports come from                                         | Repository, asking the developers                                                |
| Who checks the scenario contracts                      | The role that can judge the validity of scenario contracts against the actual procedures on site, and the procedure documents and business records usable as the basis | Asking the people in charge of the business, business procedure documents        |
| Where check records are put                            | Where the files that keep the records of human checks are put, and the register to which holds are sent                                                                | Repository, project register                                                     |

## 3. Overall procedure

1. In 1 to 3 sentences, write the target contract list, the testing policy to follow, where the checks are run, and where the check records are put, to draft the “Overview”.
2. For each counterpart row of the contract list, check whether the promises stated by the counterpart are available. Make those available candidates for `compatibility` comparisons, and move those unavailable to the candidates for “Notes / future issues”.
3. Pair the items of the acceptance criteria and non-functional requirements with the lower-level contracts into which they were divided, and make them candidates for `refinement` comparisons.
4. Line up the contracts that have a published version, and make the pairs of the old and new versions candidates for `backward compatibility` comparisons.
5. Line up the scenario contracts, and make them candidates for `validity` comparisons.
6. For each candidate, first choose a means by which pass or fail can be decided from the result of an automated check. Make only those that cannot be measured by an automated check `comparison between documents` or `record of a human check`, and keep in the notes the reason why they cannot be measured.
7. Place the candidates one row at a time in the table of “List of checks”, and fill in how pass or fail is decided, the trigger to run, and where results are put.
8. Move the rows whose means is `record of a human check`, and decisions to allow changes that break compatibility, to “Records of human checks”, and write the role that checks, what to record, and the handling of nonconformity and hold.
9. Gather in “Notes / future issues” the counterpart rows for which the promises stated by the counterpart are unavailable, contact points for decisions that have not been decided, and so on, and write the affected rows and the handling until they are decided.

## 4. Writing each section

### 4.1. Overview

Questions:

- The rows of which contract list are checked, in the contract consistency stage of which testing policy?
- In the CI of which repository are the checks run? Where are the records of human checks put?

Tips:

- Do not write the definitions of the stages or the defaults of the gates; just point to the testing policy to follow by name.
- Write where the checks are run and where the records are put at a level of detail at which readers can go and find the results (the repository and the path of the location).

### 4.2. List of checks

Questions:

- Which items of which two authoritative sources does this row compare? What discrepancy do you want to find (a mismatch between the counterpart contract and the promises stated by the counterpart, a higher-level item that was dropped, incompatibility with the old version, or an error in a scenario)?
- Can this comparison be measured mechanically with any of types, schemas, diffs, or traces? If not, why can it not be measured?
- Which result of the check has to be what number to pass? Can you name what is counted as a failure, such as “references to IDs that do not exist”, “contracts without a test”, and “diffs that break compatibility”?
- In a trace row, are contracts checked by people counted as mapped according to whether the record file exists? Is it clear that whether there is a record of a pass is looked at not in the trace but at the gate of the stage of that row?
- With which change to the authoritative source is it run (per commit, when the authoritative source is changed, at each deployment, when a scenario is changed)?
- In the report of which CI job, or in which check record file, can the result be seen?

Tips:

- Write the “Contracts compared” column in the form “item of A and item of B”, and do not leave rows with only one side or only a document name.
- When you write concrete values that are in the authoritative source as the range of the comparison, such as a constraint on the version range (e.g. `>=1.0.0 <2.0.0`) or the status codes of responses, what is put through the check can be read from the row. Leave the definition of the values themselves to the authoritative source.
- If you feel like giving one row two types, divide the row. Compatibility and backward compatibility compare against different things, even for the same I/F specification.
- Do not write the discrepancies found in this table; correct the authoritative source. The table holds only how to check.

### 4.3. Records of human checks

Questions:

- Which comparisons are checked by people? Besides the validity of scenario contracts, is there anything that needs human judgment, such as a decision to allow a change that breaks compatibility?
- Who (which role) judges it valid, and against what? What procedure documents or business records are the basis?
- Does the record keep which version (commit or tag) of the target authoritative source was checked, and the date of the judgment?
- In the case of nonconformity, which authoritative source is corrected and how, and with which version is it checked again? In the case of a hold, to which register is it sent, and what happens to the gate in the meantime?

Tips:

- When the role that checks has not been decided, do not place a provisional role; make it _UNDECIDED_, and write the handling of the gate until it is decided in the “Handling of nonconformity and hold” column.
- Write the judgment as one of three, “valid”, “nonconforming”, or “on hold”, and do not use words from which the kind of judgment cannot be read, such as “checked”.
- If a contract for which people check the result of running something is mixed in, move it to a row of the contract list and to “Records of tests performed by people” in the test implementation. Leave here only the judgments of comparisons between contracts and of the validity of scenario contracts.

### 4.4. Notes / future issues

Questions:

- For which counterpart rows are the promises stated by the counterpart unavailable as a document or schema? In the meantime, to which counterpart contract test is it left?
- Contact points for decisions and ways of assigning versions that have not been decided affect how pass or fail is decided in which rows?
- Once it is decided, which row is added, or which column is corrected?

Tips:

- Do not silently leave the unavailable promises of a counterpart out of the table. Keep here the reason they were left out, and what the gate overlooks until this is decided.
- Write the affected rows in the words of the contracts compared in “List of checks”, so that there is no mistake about which row is meant.

## 5. Going deeper

When the content is shallow, look for rows without a counterpart in the following order.

1. For each counterpart row of the contract list, check whether you can point to a `compatibility` row or an entry in “Notes / future issues”. For rows for which you cannot, look again for the promises stated by the counterpart, or move them to the notes.
2. For each item of the higher-level contracts (acceptance criteria and non-functional requirements), check whether it is within the range of a `refinement` row. For items that are not, widen the range of the trace.
3. For each contract that has a published version, check whether you can point to a `backward compatibility` row.
4. For each row whose means is `comparison between documents` or `record of a human check`, check whether you can say why it cannot be measured by an automated check. Replace rows for which you cannot with types, schemas, diffs, or traces.
5. For each way of deciding pass or fail, check whether pass / fail is decided only from the report or record in the place where results are put. Restate conditions for which it is not, as what is counted as a failure and the number.
6. For each row of the records of human checks, check whether the version, judgment, role, date, and basis, and the destinations of nonconformity and hold, are all present.

## 6. Good and bad examples

| Viewpoint                     | Good example                                                                                                                                                                                    | Bad example                                                               |
| ----------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| Contracts compared            | “The items to send in the schema of the sales transaction record, and the schema of the request of the headquarters sales registration API”                                                     | “The I/F specification and the implementation”                            |
| Choosing the means            | “A type check against the types of the responses generated from OpenAPI”                                                                                                                        | “The person in charge reads and compares the specifications”              |
| How pass or fail is decided   | “Each higher-level item has one or more rows in the contract list, and there are 0 references to IDs that do not exist and 0 contracts without a test”                                          | “There are no problems”                                                   |
| Trigger to run                | “When the authoritative source is changed”, “At each deployment”                                                                                                                                | “As appropriate”                                                          |
| Where results are put         | “The report of the `openapi-diff` job in CI”                                                                                                                                                    | Blank, or “-”                                                             |
| Records of human checks       | “The person in charge of the business at the shop judged each scenario of v3 of the acceptance criteria valid against the checkout procedure document. One is on hold and goes to the register” | “Checked by the stakeholders”                                             |
| Promises that are unavailable | “No row is placed because the promises stated by the counterpart are not in a document. It is left to the counterpart contract tests, and a compatibility row is added once it is decided”      | The counterpart row is silently dropped from both the table and the notes |

## 7. Viewpoints

| Viewpoint                     | What to check                                                                                                                                                                                    |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Coverage of the contract list | Whether the counterpart rows, higher-level contracts, contracts that have a published version, and scenario contracts of the contract list each appear in either a row of the table or the notes |
| Self-sufficiency of rows      | Whether the IDs and items of the two authoritative sources, the type of discrepancy, and the result that decides pass or fail can be traced from each row alone                                  |
| Choosing the means            | Whether comparison between documents or records of human checks are used for comparisons that can be measured by an automated check                                                              |
| Judging pass or fail          | Whether the way of deciding pass or fail decides pass / fail only from the numbers in the report or the judgment in the check record                                                             |
| Completeness of records       | Whether the records of human checks have the version, judgment, role, date, and basis, and the destinations of nonconformity and hold                                                            |
| Boundary of delegation        | Whether the definitions of the stages and gates are left to the testing policy, and the format of the correspondence between requirements and tests to traceability, without copying them        |

## 8. Final checks

- “List of checks” has no blanks, and the type column has only one type per row.
- “There are no problems”, “as appropriate”, and “checked” do not remain in how pass or fail is decided, the trigger to run, or the records of human checks.
- The body has no list of the discrepancies found and no copy of the results of the checks.
- Comparisons are not given an ID made only for this document.
- Sections and comparisons are not divided by the names of phases, such as unit and integration.
- For each undecided promise of a counterpart and each undecided contact point for a decision, there are the affected rows and the handling until it is decided.
