---
specdojo:
  id: specdojo:cbt-policy-recipe
  type: recipe
  status: draft
  rulebook: specdojo:cbt-policy-rulebook
  sample: specdojo:cbt-policy-sample
  translated_from:
    locale: ja
    source_hash: 2033189e281f0eb2ca98b455132a1b4a735ba8230bece773bf6407f8576ef4bd
    date: "2026-12-23"
---

# Testing Policy (Contract-Based Testing) Recipe

This recipe shows how to write which contracts are checked in which stage, and which gates must be passed to move ahead, in a form in which pass or fail can be decided from the test reports.

## 1. How to use this recipe

- The testing policy inherits the quality promised by the acceptance criteria, non-functional requirements, and I/F specifications (Why); decides how to divide the contracts to check and the gate of each stage (What); and supports this with tools, stand-ins (test doubles: substitutes used in tests in place of the real counterpart, used because external services cannot be called in every test), how often tests are run, and human checks (How). Make it traceable from contracts to gates by the IDs in the authoritative sources of the contracts (such as `BAC-01`) and the names of the stages (Trace).
- Prepare “Information to collect” in notes, and write in the order of “Overall procedure”.
- After writing, reread with “Viewpoints” and check with “Final checks”.

## 2. Information to collect

Leave in the notes _TODO_ for what cannot be confirmed, _UNDECIDED_ for what has not been decided, and _ASSUMPTION_ for provisional premises.

| Item                               | Information to collect                                                                                                                                           | Where to get it                                                              |
| ---------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| Quality to protect                 | Records and states whose loss would be a problem, and results that must not be treated as completed by mistake                                                   | Acceptance criteria, asking the users                                        |
| Authoritative sources of contracts | The IDs of the acceptance criteria, non-functional requirements, and I/F specifications, and what each promises                                                  | Requirement and I/F documents                                                |
| Counterparts outside our control   | External services and products, the version range, and whether there is a contract record that can be shared                                                     | I/F specifications, terms of provision of the counterparts                   |
| Target values                      | The pass criteria for performance, security, availability, usability, and so on, how they are measured, and the assessment timing                                | Non-functional requirements, system acceptance criteria                      |
| Test locations                     | The test tools, where the test code is put, and where the reports come from                                                                                      | Repository, asking the developers                                            |
| Environments                       | In the development, verification, and deployment environments, what is connected to the real thing and what is a stand-in, and the test data                     | Configuration of the environments, asking the people in charge of operations |
| How exceptions are decided         | Past examples of proceeding without satisfying a gate, the people who can decide that it is acceptable to proceed, and how to write a `decision` in the register | Asking the users, register                                                   |
| Human judgment                     | Checks that cannot be automated and the reasons, the roles that can perform them and when, and where the results are kept                                        | Asking the users and the people in charge of operations                      |
| Range of regression                | Tests that cannot be run per commit, how often counterparts and components are changed, and the people who can decide that the range may be narrowed             | CI settings, asking the users                                                |
| Demands for test records           | Who demands records for acceptance inspection or audits, the target version, the format, the verifiers and approvers, and the retention period                   | Contract documents, asking the users                                         |
| Secrets and personal information   | Where credentials are put, and whether personal information has to be used in test data                                                                          | Asking the people in charge of operations                                    |

## 3. Overall procedure

1. Write the quality to protect in 1 to 3 sentences, add the test tools and locations and the authoritative sources of the contracts, and draft the “Overview”. The quality listed here becomes the range of what is checked in the later sections.
2. Create the table of “How to divide contracts” first. Make the columns own and each counterpart, and the rows the layers of contracts, and fill it in one row at a time from the authoritative sources of the contracts. Give each counterpart outside your control its own column.
3. For cells that cannot be filled in, decide the handling with the questions in “How to divide contracts”.
4. Assemble “Stages and gates” from 5 stages in the following order. Pass the gate of the preceding stage before deciding pass or fail in the next stage. For each stage, write the tools, the gate conditions, and how often it is run, and write the gate conditions with the numbers in reports or the content of records.
   1. Contract consistency: Conformance of types and schemas with the I/F specifications, compatibility of versions, and compatibility between own contracts and counterpart contracts. Also tie the validity of scenarios, which is checked by people, to the gate of this stage.
   2. Own contract tests: Check the own column of the table in step 2.
   3. Counterpart contract tests: Check the counterpart columns of the table in step 2.
   4. Scenario contract tests: Check the scenarios in the acceptance criteria and the target values of the non-functional requirements.
   5. Smoke tests: Check whether the main journeys work in the deployed version.
5. Decide with which changes the tests that are not run per commit are run, and write it after the table. Then decide whether there are cases in which you proceed even though the gate conditions cannot be satisfied, and write the handling of exceptions after the table of “Stages and gates”. If none are permitted, write one line: “No exceptions are permitted”.
6. For the stages in step 4 that use stand-ins for counterparts, write “Stand-ins and environments”.
7. In “What people check”, gather the checks that could not be made automated gates in step 4, and divide them into the validity of scenario contracts, tests in which people check contracts, and exploratory tests. For each target, decide the trigger to run, the role, and where the record is put, and tie the destination of what was found to the authoritative source of a contract or a stage. For a stage that has tests in which people check contracts, add “there is a record of a pass for the target version” to the gate conditions of step 4.
8. Only when someone demands test records for acceptance inspection or an audit, write “Test records to submit”. If no one does, do not place the section.
9. Gather the undecided premises in “Notes / future issues”, and write the affected sections and how the assessment is handled until they are decided.
10. After writing, reread with each viewpoint of “Viewpoints”.

## 4. Writing each section

### 4.1. Overview

Questions:

- The loss of what would be a problem for this target? Which results must not be treated as success by mistake?
- Where are the test code and reports, and which documents are the authoritative sources of the contracts?

Tips:

- If you start to write “ensure quality”, ask the users for the names of the records and states whose loss would be a problem.
- Do not copy the content of the authoritative sources of the contracts; show them by document name and ID.

### 4.2. How to divide contracts

Questions:

- What does your own component promise its users? What does it rely on the counterpart for?
- Which does that promise fall under: shape, results, order and concurrency, or quality such as response time?
- For each cell, which ID of which document is the authoritative source?
- Which cells have no promise, and which have not been investigated yet? For cells without a promise, did you add the reason, such as “Not applicable (the I/F specification has no promise about response time)”, instead of filling them in with your own target values, and did you make cells that have not been investigated _TODO_?

Tips:

- Read the I/F specification of the counterpart item by item and ask “If the counterpart did not keep this, what would your own component get wrong?” to find counterpart contracts.
- For the handling of failures such as timeouts, resending, and usage limits, write, as synchronization contracts, how your own side deals with them separately from the guarantees that the counterpart states in the I/F specification, and do not add guarantees that are not stated.

### 4.3. Stages and gates

Questions:

- In which stage can pass or fail of this contract be decided for the first time?
- By which number or record in which report is it decided whether the gate was passed?
- What cannot be run per commit, and when is it run?
- Is the assessment timing of a non-functional requirement before release, or only after operation starts? If only after, in which operations procedure are the procedures for measurement, assessment, and recording, and where is the record that a rehearsal of those procedures passed?
- When there is a day on which the environment of the counterpart is down, or a failure that will be corrected only in the next version, do you stop or proceed as an exception? If you proceed: Limited to which cases of which stages? Who decides? By when (which date or version) is it resolved?
- From which `decision` record in the register can contracts passed as an exception be traced later?

Tips:

- Think about exceptions separately for cases that could not be checked and cases that were checked and failed. The former can be resolved once the environment of the counterpart is back, but in the latter the promise is broken, so do not permit it unless the impact and the response to users can be written.
- Do not mix what was passed as an exception into the passes. Separating them, as in “18 passed, 1 exception”, keeps you from overlooking exceptions whose deadline has come.
- Do not decide here whether to accept the project as a whole. Write only whether to pass one stage.
- In the column of what to check, use the words of the table of contracts and the IDs in the authoritative sources. If you use new wording, the stage can no longer be traced from the contract.
- For a contract whose value is available only during operation, such as the monthly operating rate or the inspection of audit logs, at the gate before publication, look only at whether it “can be measured”. Assess the value during operation, and for the handling when it is not met, point to what is written in the non-functional requirements and operations procedures. If you substitute the value of a short trial before publication, the measurement period changes, and the promise has not been checked.
- For version ranges and compatibility, write the name of the check and the range that passes, so that they are checked in a stage that can stop before deployment.
- In the gate of the smoke tests, write the handling when they fail (such as not publishing or returning to the previous version).
- For tests that are not run per commit, write that the rows of the contract list are looked up from what was changed (the authoritative source, component, or counterpart), and the rows of the same interface are run. When the range is narrowed, keep the range left out, the reason, and the condition for widening it in the ticket of the change request. Do not bring back impact analysis documents.

### 4.4. Stand-ins and environments

Questions:

- From which record are the responses of the stand-in for the counterpart created? Can that record be shared with the counterpart?
- In which environment and how often are the stand-in and the real thing checked against the same record?
- What guarantees that production data is not touched? How is test data told apart and cleaned up?
- In the own contract tests, is it your own types and components that are replaced with stand-ins? Have you directly replaced an external type outside your control with a stand-in?
- For each environment, is it the real thing or a stand-in, and how are the version and settings fixed? Where is the data prepared, isolated, and cleaned up?
- Is personal information used in the test data? Where are credentials put, and how are they kept out of logs and reports?

Tips:

- Decide the environment and data of the smoke tests with the kata for smoke tests. Write here the environments and data of the other stages.
- If you are about to directly replace an external type with a stand-in, place your own type (a thin interface) in between, and replace that type with a stand-in. Even if the way the external type is called changes, what has to be corrected is limited to your own type.
- For timeouts and processing that never ends, first check whether the stand-in can create that state.
- Lining up “what is connected to the real thing” and “what is a stand-in” for each environment reveals gaps.

### 4.5. What people check

Questions:

- What is the reason that this check cannot be automated (such as that human judgment is needed or that a physical operation is needed)?
- Is the promise written in the authoritative source? If it is, make it a test in which people check a contract; if you are looking for gaps in the contracts, an exploratory test; and if you are asking whether a scenario fits what is wanted, the validity of a scenario contract.
- After what change, or before what, is it performed? Which role performs it? Where are the results kept?
- To the authoritative source of which contract is what was found added, and in which stage is it checked again?

Tips:

- Write the trigger to run not as “periodically” but as an occurrence that can be recognized from outside, such as “before release” or “when the version of the counterpart is changed”. Without a trigger, you do not notice that it has not been performed.
- For exploratory tests, decide the situation and the time to spend first. If the time is not decided, neither the end nor how far you looked is clear.
- If you start to write “also check manually”, ask for the target situation and the destination. Checks without a destination do not remain in the contracts of the next version.

### 4.6. Test records to submit

Questions:

- Who demands the test records? Do the contract documents or the conditions for acceptance inspection specify a format or items?
- The results of which version are submitted? Which of the CI reports, derived reports, and records of tests performed by people are used as the material?
- Who verifies? Who approves? Where are they retained, and for how many years?

Tips:

- Do not copy cases by hand; create them from the test names and reports. Make it possible to show that the results of the automated tests and of the human checks are for the same version.
- If no one demands them, do not place the section.

### 4.7. Notes / future issues

Questions:

- The gates of which sections are affected by provisional target values and undecided behavior?
- Until they are decided, is that path regarded as passing, or put on hold?

Tips:

- Do not silently leave undecided paths out of the gates. Write the acceptance that is put on hold and the checks that people perform in the meantime.

## 5. Going deeper

When “Viewpoints” reveals a place that nothing corresponds to, resolve it in the following order.

1. For quality not tied to a contract, go back to the authoritative sources of the contracts and look for the promise.
2. For a contract not tied to a stage, decide the stage in which it is checked, or move it to what people check.
3. Restate gate conditions that cannot be decided as numbers or the content of records.
4. For stages for which the handling of stand-ins is not decided, go back to the questions in “Stand-ins and environments”.

## 6. Good and bad examples

| Viewpoint                   | Good example                                                                                                                                                                                                                                                                       | Bad example                                                                                                                 |
| --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Handling of failures        | On 429, stop automatic resending, and after the number of seconds in `Retry-After`, resend the same transaction ID by an operation of the shopkeeper on duty                                                                                                                       | “Resend appropriately on an error”                                                                                          |
| Gate conditions             | “0 failures of the verification against the contract record”                                                                                                                                                                                                                       | “The external integration works without problems”                                                                           |
| Exceptions to gates         | “Permitted for the counterpart contract tests only on days when the verification environment is down and they cannot be run. The shop representative decides, and the deadline is the first nightly verification after recovery. The number is counted separately from the passes” | “In unavoidable cases, the gate may be passed”                                                                              |
| How often tests are run     | “Against the record per commit, and against the real thing nightly”                                                                                                                                                                                                                | The frequency is not written, and it is unclear when the tests against the real thing are run                               |
| Assessment during operation | “For the monthly operating rate, before publication look at the pass of a rehearsal of the procedure for recording stops, and assess the value in the monthly operations review”                                                                                                   | “Publish if the operating rate is at or above the criterion” (the value is not available before publication)                |
| How stand-ins are made      | Return the responses of the stand-in from a shared contract record, and check the real thing against the same record nightly as well                                                                                                                                               | The responses of the stand-in are written by hand for each test, and there is no place to check them against the real thing |
| Human checks                | “Reporting that paper has run out. Because the operation of making paper run out cannot be automated, the developer performs it when the version of the counterpart is changed, and keeps it in a record. The observed result is added to the examples in the contract record”     | “Perform manual tests as needed”                                                                                            |

## 7. Viewpoints

| Viewpoint                    | What to check                                                                                                                                                                                                                                                            |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| From quality to contracts    | Whether all quality in the overview is tied to the table of contracts, and each contract has the ID of an authoritative source                                                                                                                                           |
| From contracts to stages     | Whether each cell of the table of contracts is tied to either a stage in which it is checked or what people check                                                                                                                                                        |
| Order of the stages          | Whether the 5 stages are all present in order, and each row has the tools, gate conditions, and how often it is run. Whether the relationship is that the gate of the preceding stage is passed before pass or fail is decided in the next stage                         |
| Judging gates                | Whether automated gates can be decided from the numbers in reports. Whether human checks have a record of the target contract and version and a result of valid or pass, and nonconformity, fail, not performed, and hold do not pass                                    |
| Assessment during operation  | Whether contracts that can be measured only during operation are not counted as passes, and the record of the procedure looked at before publication, and the authoritative sources for the assessment during operation and the handling when it is not met, can be read |
| Boundary of exceptions       | Whether the stages and cases in which exceptions are permitted, the person who decides, the deadline, and the record can be read, and exceptions are counted separately from passes. If they are not permitted, whether that is written                                  |
| Range of regression          | Whether the changes with which nightly tests, tests on actual devices, and tests performed by people are run, and the record when the range is narrowed (the range left out, the reason, and the condition for widening it), are decided                                 |
| Environments and data        | Whether the real thing and stand-ins in each environment, the fixing of versions, the cleanup of data, and the handling of personal information and secrets are decided                                                                                                  |
| Completeness of human checks | Whether each thing that is not automated has the kind, reason, trigger to run, role, where the record is put, and destination                                                                                                                                            |
| Boundary of delegation       | Whether cases and concrete values are left to the test code and the content of contracts to the authoritative sources, without copying them into the body                                                                                                                |

## 8. Final checks

- The empty cells of the table of contracts are as stated in the questions of “How to divide contracts”.
- “Sufficiently”, “appropriately”, and “without problems” do not remain in the gate conditions.
- When “Test records to submit” is placed, the party that demands them, version, material, verifier and approver, and retention are written.
- For each undecided premise, there are the affected sections and the handling until it is decided.
