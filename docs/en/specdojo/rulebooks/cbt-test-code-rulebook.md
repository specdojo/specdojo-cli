---
specdojo:
  id: specdojo:cbt-test-code-rulebook
  type: rulebook
  deliverable_type: test
  status: draft
  recipe: specdojo:cbt-test-code-recipe
  sample: specdojo:cbt-test-code-sample
  template: specdojo:cbt-test-code-template
  translated_from:
    locale: ja
    source_hash: 5ec4ef034e1a19637cd4374efa7fc0aa6670a07758bb3fc0e180b214cd0f63c1
    date: "2026-12-28"
---

# Test Implementation (Contract-Based Testing) Rulebook

These rules define the criteria for describing a document that decides how to write test code in tools such as vitest and Playwright, and the records of tests performed by people, so that pass or fail of the contracts and the reasons tests were stopped can be decided from the reports and records alone.

## 1. General policy

- Follow the [[specdojo:cbt-policy-rulebook|Testing Policy (Contract-Based Testing) Rulebook]] for the definitions of contracts, the 4 layers, own contracts and counterpart contracts, stages, gates, and stand-ins, and do not restate them in this document.
- The contract list (`cbt-contracts`) is the authoritative source for which contract is checked where, the test code for cases and concrete values, and the reports for execution results (for tests performed by people, the record file for both the procedure and the results).
- **Common operation**: Follow the [[specdojo:document-metadata-standard|Document Metadata Standard]] for `status`, approval, revision and retirement, and carrying over unresolved matters.
- **What to update accordingly**: When the authoritative source of a contract is changed, correct the tests of that contract (for tests performed by people, the procedure and pass criterion in the record), and for a counterpart contract, also the contract record. When the rules in this document are changed, apply them only after all test code and checks have been brought into line.

## 2. Position in the documentation

This document works out the stages of the testing policy (`cbt-policy`) and the rows of the contract list down to how the test code is written. `cbt-smoke` defines the environments and data of the smoke tests.

## 3. File naming and IDs

Follow the [[specdojo:id-and-file-naming-standard|Document ID and File Naming Standard]] for the ID naming rules.

- Make the `local_id` `cbt-test-code`, and place one document in the same range as the testing policy. Do not divide the document by tool. Make the `id` `<project-id>:cbt-test-code` for a project document, and `cbt-test-code` for a product document.
- Make the filename `cbt-test-code.md`, and match its location to the declaration in the deliverable catalog.

## 4. Recommended frontmatter

The [[specdojo:document-metadata-standard|Document Metadata Standard]] and `deliverable-frontmatter.schema.yaml` are the authoritative sources for the types and allowed values of the common fields, and for which fields are required.

| Field      | Value                             | Required | Description                                                                                                                          |
| ---------- | --------------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `type`     | `test`                            | Yes      | Represents the rules for how to write test code                                                                                      |
| `rulebook` | `specdojo:cbt-test-code-rulebook` | Yes      | Declares the ID of this rulebook                                                                                                     |
| `based_on` | `cbt-policy`, `cbt-contracts`     | Yes      | The basis of the stages and locations. If the contract list has not been created, place only `cbt-policy` and say so in the overview |

## 5. Content requirements

Place the following headings in the body in this order.

| Section                              | Required | Content and acceptance criteria                                                                                                              |
| ------------------------------------ | -------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| Overview                             | Yes      | Show in 1 to 3 sentences the locations covered, the tools and versions of each stage, and the testing policy and contract list to follow     |
| Test names and contracts             | Yes      | Show the correspondence with what the tests are compared against, the location of tests of internal components, and the checks in the CI     |
| How to choose cases                  | Yes      | Show the technique for each form of contract, the contracts for which boundaries and exceptions are required, and how sufficiency is decided |
| Stand-ins                            | Yes      | Show the stand-in for each dependency, and the stages that do not use stand-ins                                                              |
| Counterpart contract records         | Yes      | Show the record of each counterpart, the procedure for updating it, and where it is compared with the real thing                             |
| State designation and reports        | Yes      | Show how tests are stopped, the format and storage location of reports, and the rerun setting                                                |
| Records of tests performed by people | Yes      | Show the location, the items to keep, and how the results are counted. If there are no contracts checked by people, write `None`             |
| Notes / future issues                | Optional | Show the undecided tools and formats, the affected sections, and the handling until they are decided                                         |

### 5.1. Test names and contracts

- What to compare against: Make the top-level `describe` the noun phrase in the “Contract” column of the contract list, and put it only in the one location of that row. For the smoke tests, align the name and location with a row of the journeys table of the smoke test document rather than with the contract list, and separate the location from that of the scenario contract tests.
- Test name: Make one test one proposition, and write the condition and expected value. For table-driven tests (such as `it.each`), put the difference in the conditions in the name of each row.
- Tests of internal components: Tests of calculation components that cannot point to a place in an authoritative source, and tests that prevent a defect from recurring, may be placed outside the matching, only in the one location decided for them.
  - In the line “Location of tests of internal components (outside the matching)”, write one directory in a code span (if there are none, `None`). Do not let it overlap with the locations of the contract list and the journeys table.
  - Include 0 failures in the gate of the own contract tests, but do not count them as the basis for passes of contracts, and do not attach requirement IDs.
  - For a defect that corresponds to a promise visible from outside, first add the promise to the authoritative source, and make the test one of a row of the contract list.
- Tags of requirement IDs: Attach them only to the scenario contract tests. The other stages are tied to the authoritative source by the row of what they are compared against. This document is the authoritative source for the format and the meaning of the checks.
  - Format: `@req:<requirement-document-id>:<item-id>` (e.g. `@req:bac-checkout:BAC-01`). `specdojo test-docs generate` cannot read a form that omits `@req:` or one separated by spaces.
  - Requirement document ID: Write the short ID, which is `specdojo.id` without `<project-id>:` or `specdojo:` (e.g. `bac-checkout` for `prj-0001:bac-checkout`). For documents whose short IDs are the same, decide a different ID with `requirements[].id` in the settings of the tool, and write that ID in the tag as well.
  - Lower-level item: Add it after the item ID, and write `@req:<requirement-document-id>:<item-id>:<lower-level-item-id>` (e.g. `@req:bac-checkout:BAC-01:C-01`).
  - How to attach them: Attach one for each requirement. In a tool that has no tags, write the same string in an annotation. Do not use a separate table or comment as the basis of the correspondence. For tests performed by people, write the requirement document ID and the item ID in “Target” of the record.
  - How to count: Treat a lower-level item (e.g. `C-01` of `BAC-01`) as corresponding to the higher-level item. For a row checked by people, treat the record file as the corresponding test.
  - Judgment: Make one that points to a requirement document or item that does not exist a failure. Separate one that points to a requirement that exists but is not in the population for the checks of the contract list as a reference outside the population. If a requirement in the population has neither a scenario contract test nor a record, make it a requirement without a test.
- Checks in the CI: Make the following failures: a test whose name or location does not match what it is compared against (except in the location of tests of internal components), a record without a row, and a row checked by people without a record. Also show the name of the check and how to correct findings.

### 5.2. How to choose cases

- Choose the technique from the form of the contract.

| Form of contract          | Technique                                                                   |
| ------------------------- | --------------------------------------------------------------------------- |
| Range of inputs           | Equivalence partitioning and boundary values                                |
| Combination of conditions | Decision table. If there are many combinations, pairwise testing            |
| State                     | State transitions. Check both the allowed transitions and those not allowed |
| Synchronization           | Cause each of a change of order, duplication, and a timeout                 |

- Add cases in the order representative → boundary → serious exception, and do not create all combinations. For contracts that concern money, loss of records, or permissions, require boundaries and exceptions.
- Judge sufficiency by whether, for each precondition and postcondition, there are tests of the case where it holds and the case where it is broken.

### 5.3. Stand-ins

- Decide the kind of stand-in and how it is inserted for each dependency (time, random numbers, ID generation, files, DB, external APIs, and the APIs, state, and router used by screen components). Make time and random numbers injected fixed values, and do not share state outside the test.
- Use a mock only when an interaction, such as the number of calls or the arguments, is the contract; use a stub when a return value is enough, and a fake when state is needed.
- Create the stand-ins for counterpart contracts from the contract record, or check them against the record. Align the stages that do not use stand-ins with the testing policy.
- When connecting to a real DB instead of using a stand-in, make it the same product and version as production, and run the tests with the migrations and constraints enabled. For tests run in parallel, isolate them by separating the schema or the database.

### 5.4. Counterpart contract records

- Make the record one format for each counterpart, and show its location and how its version is assigned. Follow the testing policy for the comparison with the real thing, and show the environment in which it is run, how often, and its location, and the constraints of the counterpart side on parallel runs, number of runs, and hours.
- When what you rely on is changed, correct the record first, and correct the stand-ins and the tests of the consumer in the same change. When the version of the counterpart has changed, run the verification of the real thing again.

### 5.5. State designation and reports

- Designate tests that are not run with `skip`, `todo`, or `fixme` of the tool, and write the reason and the condition to resume in the test name or a note.
- Output reports as JUnit XML for vitest and as JSON for Playwright, and store them for each run of the CI. For other tools, decide a format that can be read for judging gates. Keep the IDs of external requests and the correlation keys of logs in annotations or attachments.
- For performance tests, keep in the report the measured values together with the target version, the environment in which they were measured, the load conditions, the amount of data, and the number of measurements. Follow the authoritative source for how to measure and for the criteria; do not decide in the test conditions that are not in the authoritative source (such as how to exclude warm-up and how to combine the results of multiple runs), and add them to the authoritative source first.
- Do not count `skip`, not run, and tests that passed on a rerun as passes of the gate. Show the rerun setting as a number.

### 5.6. Records of tests performed by people

- For each row of the contract list checked by people, put one record file at the “Test location” of the row, and keep the following items.

| Item                                      | Content                                                                                                                                                             |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Target                                    | The noun phrase in “Contract” of the contract list, and the ID and item of the authoritative source                                                                 |
| Conditions, procedure, and pass criterion | The conditions before starting, the minimum procedure, and an observable pass criterion                                                                             |
| Result of each time it is performed       | The target version, the role of the person who performed it, the date, the result (`Pass`, `Fail`, `Not performed`, or `On hold`), and the location of the evidence |

- Add a result each time the test is performed, and do not delete the previous results. Count it as a pass of the gate only when the latest result for the target version is `Pass`.
- For the record of a contract measured during operation, add the period of measurement or the date of occurrence to the result of each time it is performed, and write the identifier of the `opr-*` record in the location of the evidence. Do not copy the measured values. Follow “Stages and gates” of the testing policy for the handling at the gate.
- Keep the records of exploratory tests in a separate location, and count them neither as corresponding tests nor as passes.

## 6. Writing guidance

See the sample declared in `sample` of the frontmatter for the overall picture of the completed example.

### 6.1. Test names and contracts

- Decision criterion: From the test name and location alone, can it be traced which row of what it is compared against, and which condition and expected value, were checked?
- **Good example**: Under `describe("Resending the registration of sales")`, `it("on resending with the same transaction ID, receives 409 and keeps 1 sales record")`
- **Bad example**: `it("works normally")`

### 6.2. How to choose cases

- Decision criterion: Are the technique and how far to add cases uniquely decided for each contract?
- **Good example**: “For inventory allocation, the boundaries of the inventory quantity (the same number and one more) are required; for the record of a checkout, a missing response is also required”
- **Bad example**: “Cover the main cases”

### 6.3. Stand-ins

- Decision criterion: Are the kind of stand-in and how it is inserted uniquely decided for each dependency, and does the result stay the same no matter how many times the test is run?
- **Good example**: Inject `stubHqClient({ status: 201 })` (replace your own component with a stand-in)
- **Bad example**: `vi.spyOn(global, "fetch")` (directly replace a type outside your control)

### 6.4. Counterpart contract records

- Decision criterion: When what you rely on is changed, is it clear in what order the record, the stand-ins, and the verification of the real thing are corrected?
- **Good example**: `stubPrinter(validate("receipt-print.schema.json", { exit: 0 }))`
- **Bad example**: `stubPrinter({ exit: 0 })` (discrepancies with the real thing go unnoticed)

### 6.5. State designation and reports

- Decision criterion: Are the reason a test was stopped, the condition to resume, and the location of the report used for the gate clear?
- **Good example**: `it.skip("stops automatic resending when paper runs out (until the verification environment of the counterpart can return that paper has run out)")`
- **Bad example**: Stop it by commenting it out (the count does not remain)
- **Good example (performance)**: “Keep in annotations P95 and P99, the version of the CLI, the plan of the verification environment, the number of items in the product master, the number and interval of the checkouts sent, and the number of trials”
- **Bad example (performance)**: “No problem with speed” (it cannot be measured again under the same conditions, and cannot be compared with the previous version)

### 6.6. Records of tests performed by people

- Decision criterion: From the record alone, can another person reach the same pass or fail with the same procedure, and is it clear whether the target version passed?
- **Good example**: “Reporting that paper has run out / leave paper for 1 sheet in the verification unit, and print 2 sheets / the exit code is 1, and the result does not indicate that printing is complete / `receipt-print` 1.4.0, developer, 2026-05-01, Pass, log of the terminal”
- **Bad example**: “Everything around printing has been checked”

## 7. Prohibited content

| Prohibited content                                                                                                          | Reason                                                                                                                |
| --------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| Copying the chosen cases and concrete values, or the procedures and results of tests performed by people, into the document | Because it duplicates the authoritative source and leads to discrepancies                                             |
| Dividing the tests of a contract among multiple locations, or putting them in the location outside the matching             | Because it becomes unclear which test result decides pass or fail                                                     |
| Assigning your own `case_id` or `trace_key`                                                                                 | Because it becomes a second correspondence alongside the rows of what is compared against, and leads to discrepancies |
| Counting stopped tests or records of another version as passes                                                              | Because contracts that have not been checked look as if they had passed                                               |
| Dividing sections or rules by the names of phases, such as unit and integration                                             | Because it becomes a second way of dividing alongside the stages of the testing policy                                |
