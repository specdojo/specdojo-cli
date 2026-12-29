---
specdojo:
  id: specdojo:cbt-smoke-rulebook
  type: rulebook
  deliverable_type: test
  status: draft
  recipe: specdojo:cbt-smoke-recipe
  sample: specdojo:cbt-smoke-sample
  template: specdojo:cbt-smoke-template
  translated_from:
    locale: ja
    source_hash: 8cd1953426743c84cc1ddd04cdbc30eead8b45a3e9c341547eac53f82fbd3e39
    date: "2026-12-28"
---

# Smoke Test (Contract-Based Testing) Rulebook

These rules define the criteria for describing a smoke test document, which decides the minimum journeys checked from beginning to end in the deployed environment, the gate conditions of the smoke test stage, and the handling of environments and test data.

## 1. General policy

- Follow the [[specdojo:cbt-policy-rulebook|Testing Policy (Contract-Based Testing) Rulebook]] for the definitions of contracts, stages, gates, and smoke tests, and do not restate them in this document.
- In the smoke tests, check only whether the deployment, settings, and connections are all in place and the main journeys work in the environment to which the version that passed the gate of the preceding stage was deployed. Check the content of contracts (branches, abnormal cases, boundaries, and target values) in the preceding stages, and do not check it again in the smoke tests.
- The test code is the authoritative source for the steps and concrete values of the journeys, and the test report is the authoritative source for the results; write in this document only the summaries of the journeys, the observation points, the basis contracts, and the locations.
- **Common operation**: Follow the [[specdojo:document-metadata-standard|Document Metadata Standard]] for `status`, approval, revision and retirement, and carrying over unresolved matters.
- **What to update accordingly**: When the components to deploy, the counterparts to connect to, or the environment of the deployment destination are changed, revise “Journeys” and “Environments and test data”; when the gate of the smoke tests in the testing policy is changed, revise “Gate conditions”. When the authoritative source of a basis contract is changed, revise the observation points of the applicable journeys.

## 2. Position in the documentation

The smoke test document works out the smoke test stage of the testing policy (`cbt-policy`) down to the journeys and gate conditions for each deployment destination. The basis of the journeys is the authoritative sources of the scenario contracts and the rows of the contract list (`cbt-contracts`), and the test code of the smoke tests is placed according to the location column of this document.

## 3. File naming and IDs

Follow the [[specdojo:id-and-file-naming-standard|Document ID and File Naming Standard]] for the ID naming rules.

- Make the `local_id` `cbt-smoke`, and place one document in the same range as the testing policy. If there are multiple deployment destinations, write the differences between the environments separately within this document, and do not divide the document. Make the `id` `<project-id>:cbt-smoke` for a project document, and `cbt-smoke` for a product document.
- Make the filename `cbt-smoke.md`, and match its location to the declaration in the deliverable catalog.
- Identify a journey by the test name in the test code of the smoke tests. Do not assign journey IDs made only for the document.

## 4. Recommended frontmatter

The [[specdojo:document-metadata-standard|Document Metadata Standard]] and `deliverable-frontmatter.schema.yaml` are the authoritative sources for the types and allowed values of the common fields (such as `id`, `type`, and `status`), and for which fields are required.

| Field      | Value                                                                                                                                              | Required | Description                                                                                                                                                                                   |
| ---------- | -------------------------------------------------------------------------------------------------------------------------------------------------- | -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `type`     | `test`                                                                                                                                             | Yes      | Represents the journeys and gates of the smoke tests                                                                                                                                          |
| `rulebook` | `specdojo:cbt-smoke-rulebook`                                                                                                                      | Yes      | Declares the ID of this rulebook                                                                                                                                                              |
| `based_on` | `cbt-policy`, and the authoritative sources of the scenario contracts. When a journey is based on a row of the contract list, also `cbt-contracts` | Yes      | Shows the defaults of the gate, and the sources of the basis of the journeys. Follow “Allowed range of `based_on`” in the [[specdojo:document-metadata-standard\|Document Metadata Standard]] |

## 5. Content requirements

Place the following headings in the body in this order.

| Section                    | Required | Content and acceptance criteria                                                                                                                                                                                      |
| -------------------------- | -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Overview                   | Yes      | Show in 1 to 3 sentences the environment of the deployment destination, the testing policy to follow, where the test code of the smoke tests is put, and the trigger to run and the upper limit of the time required |
| Journeys                   | Yes      | A table with one row per journey. The columns follow the subsection below                                                                                                                                            |
| Gate conditions            | Yes      | Show how pass or fail is decided, the handling when they fail, and what to keep as evidence                                                                                                                          |
| Environments and test data | Yes      | Show how the version is linked and the connection destinations for each deployment destination, and the preparation, isolation, and cleanup of the test data                                                         |
| Notes / future issues      | Optional | Show the undecided deployment destinations and connection destinations, together with the affected sections and journeys and the handling until they are decided                                                     |

### 5.1. Columns of the journeys

| Column                                     | Content                                                                                                               |
| ------------------------------------------ | --------------------------------------------------------------------------------------------------------------------- |
| Journey                                    | A summary from start to completion, connected in business terms with `→`                                              |
| Components and counterparts passed through | The deployed components, and the counterparts to connect to (whether the real thing or a connection for verification) |
| Observation points                         | The observations that decide pass or fail (such as exit codes, records, and correlation IDs in logs)                  |
| Basis contract                             | The ID and item in the authoritative source of the scenario contract, or the row of the contract list                 |
| Test location                              | The file or directory of the smoke test, and the name of the top-level `describe` (required)                          |

- Use one shortest journey for each main business outcome, and pass through each of the deployed components and the counterparts to connect to at least once across all journeys.
- Keep the number of journeys small enough that the whole set fits within the upper limit of the time required in the “Overview” and can be run at each deployment.

### 5.2. Gate conditions, environments, and test data

- For the gate conditions, take the gate of the smoke tests in the testing policy as the default, and write them in a form in which pass or fail can be decided from the report. Do not count `skip`, not run, and tests that passed on a rerun as passes.
- Write the handling when they fail (such as not publishing or returning to the previous version), and the evidence (the identifier of the deployed version, the environment, the date and time of the run, the CI run, and the location of the report).
- For the environment, deploy the same identifier (build number, tag, or commit) as the version that passed the preceding stage, and run the tests with the settings of the deployment destination as they are. Make the counterparts those that the deployment destination actually connects to; when production business records would be touched, limit them to the range for verification (such as a shop or tenant).
- For the test data, decide the procedures for preparation, isolation, and cleanup in common for the journeys, and show the values by reference to the ID of the dataset.

## 6. Writing guidance

See the sample declared in `sample` of the frontmatter for the overall picture of the completed example.

### 6.1. Journeys

- Decision criterion: From each row alone, can readers trace which components and counterparts are passed through, what is observed to decide pass or fail, and which contract is the basis? Of the deployed components and the counterparts, is any not passed through by any journey?
- **Good example**: “Finalizing the checkout and acceptance by headquarters → printing → comparing the records / the CLI on the shop terminal, the verification environment of headquarters, and the shop printer / exit code 0, 1 sales record, and the transaction number in the result JSON of printing matches the record / C-01 of BAC-01 / `Finalize a cash sale and compare the records` in `tests/smoke/checkout.test.ts`”
- **Bad example**: “All patterns of checkout / - / It works correctly / - / `tests/`” (it brings in branches, has neither observation points nor a basis, and has no name of the `describe`)

### 6.2. Gate conditions

- Decision criterion: Is pass / fail decided from the report alone, and when the tests fail, is the next handling decided without waiting for anyone's decision?
- **Good example**: “0 failures, 0 `skip`, and 0 not run in `kinuya-smoke`. Tests that passed on a rerun are not counted. If any fail, return to the previous version, and attach the report to the deployment record”
- **Bad example**: “Publish if the main functions mostly work” (neither pass or fail nor the handling on failure is decided)

### 6.3. Environments and test data

- Decision criterion: Can the deployed version and the environment be traced from the report, do the production business records stay unchanged even when the smoke tests are run, and can the state before the run be restored?
- **Good example**: “Connect to the verification shop of headquarters with `v1.2.0` deployed to the shop terminal. Create the test data with transaction numbers that start with `smoke-`, and delete it together with the records of the verification shop after the run”
- **Bad example**: “Try a small checkout in the production shop” (it remains in the production business records and cannot be undone)

## 7. Prohibited content

| Prohibited content                                                                                                       | Reason                                                                                                                                                |
| ------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| Copying test cases, or the operation steps and concrete values of the journeys, into the document                        | Because the test code is the authoritative source, and keeping them in two places leads to discrepancies                                              |
| Including checks of branches, abnormal cases, boundaries, and target values in the smoke test journeys                   | Because they overlap with the checks of the preceding stages, and the tests can no longer be run at each deployment                                   |
| Placing journeys without a basis contract                                                                                | Because it cannot be decided what has to work for a pass, and changes to contracts cannot be followed                                                 |
| Counting `skip`, not run, and tests that passed on a rerun as passes                                                     | Because defects of the deployment are overlooked, and the gate becomes false                                                                          |
| Running the smoke tests with a version or settings different from those of the deployment destination, or with stand-ins | Because with a stand-in (a substitute used in place of the real counterpart), whether the version works in the deployed environment cannot be checked |
| Leaving test data in the production business records                                                                     | Because the business records are contaminated and it cannot be undone                                                                                 |
| Dividing sections or journeys by the names of phases, such as system tests and acceptance tests                          | Because it becomes a second way of dividing alongside the stages of the testing policy, and judgments are split by phase                              |
