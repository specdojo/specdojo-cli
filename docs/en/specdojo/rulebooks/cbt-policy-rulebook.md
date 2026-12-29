---
specdojo:
  id: specdojo:cbt-policy-rulebook
  type: rulebook
  deliverable_type: test
  status: draft
  recipe: specdojo:cbt-policy-recipe
  sample: specdojo:cbt-policy-sample
  template: specdojo:cbt-policy-template
  translated_from:
    locale: ja
    source_hash: 34249aa880348dc6f3ec65a3dd70927636852725b9743840bbb59a3312097281
    date: "2026-12-28"
---

# Testing Policy (Contract-Based Testing) Rulebook

These rules define the criteria for describing a testing policy, which decides what is checked as a contract, and the gates of which stages must be passed to move ahead.

## 1. General policy

- **Contract-Based Testing** is a way of testing in which the targets of tests are written as contracts and checked against those contracts in the order of contract consistency → own contract tests → counterpart contract tests → scenario contract tests → smoke tests.
- This name is what SpecDojo calls a combination of methodologies such as Contract-Based Design, Design by Contract, and Contract Testing; it is not one established methodology (its range is wider than that of the same name in the AutoTest paper).
- The test code is the authoritative source for cases and concrete values, and the test reports are the authoritative source for execution results (for tests performed by people, the record file is the authoritative source for both the procedure and the results).
- **Common operation**: Follow the [[specdojo:document-metadata-standard|Document Metadata Standard]] for `status`, approval, revision and retirement, and carrying over unresolved matters.
- **What to update accordingly**: When an authoritative source of contracts (such as the acceptance criteria, non-functional requirements, or I/F specifications) is changed, revise “How to divide contracts” and the gate conditions.

## 2. Position in the documentation and term definitions

### 2.1. Position in the documentation

The subsequent kata (contract list, contract consistency check, smoke test, and test implementation) follow the terms and stages of this document.

### 2.2. Term definitions

| Term                                                                   | Definition                                                                                                                                                                                                                                                                                                | Source                                                                                 |
| ---------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| Contract                                                               | The obligations and benefits between a component and its users, expressed as preconditions, postconditions, and invariants                                                                                                                                                                                | Meyer, “Applying ‘Design by Contract’” (IEEE Computer, 1992)                           |
| Contracts of syntax, behavior, synchronization, and quality of service | The 4 layers of contracts. Syntax is types and schemas, behavior is preconditions and postconditions, synchronization is the order and concurrency of calls, and quality of service is response time and the like                                                                                         | Beugnard et al., “Making Components Contract Aware” (IEEE Computer, 1999)              |
| Own contract and counterpart contract                                  | An own contract is what a component that we build promises to its counterparts. A counterpart contract is what an external service or product promises to us. Because we build relying on it, we check whether it responds accordingly. They correspond to the guarantee and the assumption in the source | Benveniste et al., “Contracts for System Design” (Foundations and Trends in EDA, 2018) |
| Compatibility and refinement                                           | Compatibility is that the guarantees (own contracts) of combined components satisfy each other's assumptions (counterpart contracts), and refinement is that a new contract can replace the original contract                                                                                             | Same as above                                                                          |
| Contract Testing and Consumer-Driven Contracts                         | Tests that check whether the service of the counterpart responds according to the counterpart contract                                                                                                                                                                                                    | Fowler, “ContractTest” (2011); Robinson, “Consumer-Driven Contracts” (2006)            |
| Scenario (Given-When-Then)                                             | A contract of acceptance written with concrete examples                                                                                                                                                                                                                                                   | Adzic, _Specification by Example_ (2011); North, “Introducing BDD” (2006)              |
| Stand-in (test double)                                                 | A substitute used in tests in place of the real counterpart. There are, for example, a stub, which returns fixed responses; a mock, which records how it was called; and a fake, which has a simple implementation. It is used because external services cannot be called in every test                   | Meszaros, _xUnit Test Patterns_ (2007)                                                 |
| Smoke test                                                             | A test that checks in a short time whether the main business journeys work from beginning to end in the deployed environment. It is broader than a connectivity check, which looks only at whether things connect                                                                                         | ISTQB Glossary (smoke test)                                                            |
| Exploratory testing and validity (validation)                          | Follow the definitions of the ISTQB terms                                                                                                                                                                                                                                                                 | ISTQB Glossary                                                                         |

### 2.3. Correspondence of terms

For people who talk in terms of the names of phases, rephrase as follows.

- Unit tests and internal integration tests → own contract tests
- External integration tests → counterpart contract tests
- System tests → tests of scenario contracts and quality of service contracts, and smoke tests
- Acceptance tests → scenario contract tests

## 3. File naming and IDs

Follow the [[specdojo:id-and-file-naming-standard|Document ID and File Naming Standard]] for the ID naming rules.

- Make the `local_id` `cbt-policy`, and place one document in the range that shares the testing policy. Make the `id` `<project-id>:cbt-policy` for a project document, and `cbt-policy` for a product document.
- Make the filename `cbt-policy.md`, and match its location to the declaration in the deliverable catalog.

## 4. Recommended frontmatter

The [[specdojo:document-metadata-standard|Document Metadata Standard]] and `deliverable-frontmatter.schema.yaml` are the authoritative sources for the types and allowed values of the common fields (such as `id`, `type`, and `status`), and for which fields are required.

| Field      | Value                                                                                                             | Required | Description                                                                                                                                         |
| ---------- | ----------------------------------------------------------------------------------------------------------------- | -------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `type`     | `test`                                                                                                            | Yes      | Represents a policy for testing                                                                                                                     |
| `rulebook` | `specdojo:cbt-policy-rulebook`                                                                                    | Yes      | Declares the ID of this rulebook                                                                                                                    |
| `based_on` | Authoritative sources of the contracts (acceptance criteria, non-functional requirements, and I/F specifications) | Optional | Shows the sources of the contracts. Follow “Allowed range of `based_on`” in the [[specdojo:document-metadata-standard\|Document Metadata Standard]] |

## 5. Content requirements

Place the following headings in the body in this order.

| Section                    | Required | Content and acceptance criteria                                                                                                                                                                                   |
| -------------------------- | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Overview                   | Yes      | Show in 1 to 3 sentences the target, the quality to protect, the test code and its location, and the authoritative sources of the contracts                                                                       |
| How to divide contracts    | Yes      | For each pair of the 4 layers and own / counterpart, show examples of the target contracts and the authoritative sources                                                                                          |
| Stages and gates           | Yes      | For each of the 5 stages, show what to check, the tools, the gate conditions, and how often it is run, and the handling of exceptions to the gates                                                                |
| Stand-ins and environments | Yes      | Show how the stand-ins for counterpart contracts are made, where they are compared with the real thing, and the real thing, stand-ins, and handling of data in each environment                                   |
| What people check          | Yes      | Divide what is not automated into kinds, and show the items for each target                                                                                                                                       |
| Test records to submit     | Optional | When test records are demanded for acceptance inspection or an audit, show the party that demands them, version, material, verifier and approver, and retention. If no one demands them, do not place the section |
| Notes / future issues      | Optional | Show the undecided premises, together with the affected sections and the handling until they are decided                                                                                                          |

### 5.1. How to divide contracts

- Divide contracts by the pairs of the 4 layers and own contracts / counterpart contracts.
- Treat non-functional aspects, such as performance and security, as quality of service contracts that have target values or conditions to be kept.

### 5.2. Stages and gates

Proceed through the stages in this order, and do not decide pass or fail with the results of the next stage until the gate of the preceding stage is passed. Write the gate conditions in a form in which pass / fail can be decided from the test reports or the results of the checks.

| Stage                      | What to check                                                                                                                                                      | Default gate conditions                                                                                                                                                                                                                                |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Contract consistency       | Compatibility and refinement between contracts, and backward compatibility between versions. The validity of the scenario contracts themselves (checked by people) | 0 failures of the type check, schema validation, and diff check (for what cannot be measured by an automated check, there is a check record), and there is a record that the scenario contracts were judged valid (nonconformity and hold do not pass) |
| Own contract tests         | Whether own components keep the contracts of syntax, behavior, and synchronization. The contracts are used to judge pass or fail                                   | 0 failures (including the tests of internal components placed outside the matching with the contract list)                                                                                                                                             |
| Counterpart contract tests | Whether the counterpart responds according to the contract. Contract Testing (such as Pact) falls under this stage                                                 | 0 failures of the verification against the contract record                                                                                                                                                                                             |
| Scenario contract tests    | Acceptance. Whether the Given-When-Then scenarios hold                                                                                                             | All target scenarios pass                                                                                                                                                                                                                              |
| Smoke tests                | Whether the main journeys work in the deployed environment                                                                                                         | 0 failures. If any fail, do not publish                                                                                                                                                                                                                |

- Check quality of service contracts in a stage in which they can be measured (mostly the stages of counterpart contracts and scenario contracts). For those that cannot be run per commit, such as load tests, separate only how often they are run, without changing the stage.
- Split the handling of contracts measured during operation (contracts for which the assessment timing in the authoritative `nfr-*` is only after operation starts, such as monthly or per occurrence) as follows. For contracts that are also measured before release, decide pass or fail of the gate with the measurement before release, and do not use this handling.
  - Gate before release: Because the value is not available yet, do not count it as a pass of the contract. Instead, make it a gate condition of that stage that the procedures for measurement, assessment, and recording are in `opr-*`, and that there is a record of passing “Acceptance check of operations work” in the [[specdojo:opr-rulebook|Operations Procedure Rulebook]].
  - During operation: At the assessment timing in the authoritative source, decide pass or fail with the measurement method and criterion in the authoritative source. For the handling when it is not met and where to record, follow the authoritative `nfr-*` and the `opr-*` of the procedure, and do not redefine them in the testing policy. Even if it is not met, do not rewrite the gate results of the published version.
- For tests that are not run per commit (nightly, on actual devices, or performed by people), decide the trigger to run according to the change. Look up the rows of the contract list from the authoritative source, component, or counterpart that was changed, and run those rows and the rows of the same interface.
  - When the range of regression is narrowed, keep the range left out, the reason, and the condition for widening it in the ticket of the change request. Make the condition for widening it, for example, when even one test fails in the narrowed range.
- For exceptions in which you proceed without satisfying the gate conditions, show the stages in which they are permitted, the cases in which they are permitted, the role that decides (a person), and the deadline (a date or version). If none are permitted, write one line: “No exceptions are permitted”.
  - When passing one, keep in a `decision` in the register the target contract, the condition not satisfied, the reason, the impact and response, and the deadline.
  - Count contracts passed as an exception separately from passes. Once the deadline has passed, do not pass the gate with that exception.
  - Leave the judgment of acceptance as a whole to the [[specdojo:prj-success-criteria-and-acceptance-criteria-rulebook|Success Criteria and Acceptance Criteria]].

### 5.3. Stand-ins and environments

- In the own contract tests, do not directly replace types outside your control with stand-ins. Place your own type in between, and replace that type with a stand-in (“Only mock types you own” by Freeman and Pryce).
- Write counterpart contracts in a record that can be shared with the counterpart (such as a Pact contract file or OpenAPI), and check both the stand-in and the real thing against that record.
- For each environment, show what is connected to the real thing and what is a stand-in, how the version and settings are fixed, and how data is prepared, isolated, and cleaned up. For smoke tests, follow [[specdojo:cbt-smoke-rulebook|Smoke Test]].
- Do not use personal information in test data. Put secrets such as credentials in, for example, the secrets of the CI, and do not output them to logs and reports.

### 5.4. What people check

Divide it into the following 3 kinds, and show, for each target, the reason for not automating it, the trigger to run, the role that checks, where the record is put, and the destination of what was found.

- Validity of scenario contracts: Check at the gate of the contract consistency stage whether they fit what the users want. For the records, follow [[specdojo:cbt-consistency-rulebook|Contract Consistency Check]].
- Tests in which people check contracts: Check contracts that need a physical operation or human evaluation by placing a row in the contract list. Pass the gate of the stage of that row only when, in addition to the default, there is a record of a pass for the target version (contracts measured during operation follow “Stages and gates”). For the records, follow [[specdojo:cbt-test-code-rulebook|Test Implementation]].
- Exploratory tests: Do not count them as passes of contracts. Keep the situation, the time spent, and what was found in a record, add gaps to the contracts, and check them with the tests of the applicable stage.

### 5.5. Test records to submit

- Make this an optional section, placed only when users, the ordering party, or auditors demand test records for acceptance inspection or an audit.
- Show the party that demands them, the target version, the material, the verifier and approver, and the location and period of retention. Make the material the CI reports, the derived reports (output of `specdojo test-docs generate`), and the records of tests performed by people in [[specdojo:cbt-test-code-rulebook|Test Implementation]].
- Make all results those of the same version. Do not copy cases by hand; create them from the test names and reports.

## 6. Writing guidance

See the sample declared in `sample` of the frontmatter for the overall picture of the completed example.

### 6.1. How to divide contracts

- Decision criterion: Decide by whether every pair of the 4 layers and own / counterpart has examples of the target contracts and an authoritative source, and pairs without one have “Not applicable” and a reason.
- **Good example**: “Synchronization, counterpart: Concurrent runs of `receipt-print` are limited to 1 across the whole shop terminal (authoritative source: print command integration specification)”
- **Bad example**: “Check the contracts of the external integration” (the layer is unclear)

### 6.2. Stages and gates

- Decision criterion: Decide by whether, from each row alone, pass / fail can be decided by looking at the report, and how often it is run (per commit, nightly, or before release) is clear.
- **Good example**: “Counterpart contract tests / the exit codes and result JSON of the print command / 0 failures of the verification against the contract record / per commit”
- **Bad example**: “Integration tests / check sufficiently” (there is neither a stage nor a gate condition)
- **Good example (exception)**: “Only on days when the verification environment of the counterpart is down and the tests cannot be run against the real thing, the shop representative decides and work proceeds. The deadline is the next nightly verification”
- **Good example (contract measured during operation)**: “Monthly operating rate / before release: there is a record of passing a rehearsal of the procedure in which monitoring reports a stop and the length of the stop is recorded / during operation: assessed in the monthly operations review with the criterion in the availability requirements”
- **Bad example (contract measured during operation)**: “Publish if the operating rate is at or above the criterion” (there is no value for one month before publication, and the gate cannot be decided), “Pass with the operating rate of one day before publication” (it differs from the measurement period in the authoritative source)

### 6.3. What people check

- Decision criterion: Decide by whether the reason for not automating it is concrete, and the trigger, role, record, and destination are decided.
- **Good example**: “Exploratory test (the situation of a change of shopkeepers, 60 minutes) / look for gaps not written in the contracts / before release / shopkeeper on duty / `records/exploratory/` / add gaps to the authoritative source and the contract list”
- **Bad example**: “Also perform manual tests as appropriate” (there is neither a target nor a destination)

### 6.4. Test records to submit

- Decision criterion: Decide by whether the party that demands them is decided, and the records can be collected from the material and the target version without anything being written by hand.
- **Good example**: “Acceptance inspection by headquarters / `receipt-print` 1.4.0 / the nightly JUnit XML and `records/manual-tests/` / verified by the developer and approved by the shop representative / 5 years, attached to the deployment record”
- **Bad example**: “Create a test report when needed” (there is no party that demands it, no material, and no version)

## 7. Prohibited content

| Prohibited content                                                                               | Reason                                                                                                               |
| ------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------- |
| Copying a list of test cases into the document                                                   | Because the test code is the authoritative source for cases, and keeping them in two places leads to discrepancies   |
| Coining new lower-level terms without a source                                                   | Because the terms of existing methodologies can explain them, and the interpretation of readers becomes inconsistent |
| Setting up a table of correspondence with the phases of the V-model, or a section for each phase | Because the same judgment is repeated for each phase, and the main points become hard to see                         |
