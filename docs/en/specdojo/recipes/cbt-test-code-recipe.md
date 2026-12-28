---
specdojo:
  id: specdojo:cbt-test-code-recipe
  type: recipe
  status: draft
  rulebook: specdojo:cbt-test-code-rulebook
  sample: specdojo:cbt-test-code-sample
  translated_from:
    locale: ja
    source_hash: b7e0c3483c62cc5f4327ceb73725ed6d1fd2db26023bafb66bf55115297697ff
    date: "2026-12-28"
---

# Test Implementation (Contract-Based Testing) Recipe

This recipe shows how to decide the names in the test code, how cases are chosen, the stand-ins, the counterpart contract records, the handling of stopped tests and reports, and the records of tests performed by people, in a form in which pass or fail of the contracts and the reasons for stopping tests can be read from the reports and records alone.

## 1. How to use this recipe

- The rules for the test implementation inherit what the stages and gates of the testing policy protect, that “pass or fail of the contracts can be decided from the reports” (Why); decide the correspondence between test names and contracts, how cases are chosen, the stand-in for each dependency, the counterpart contract records, how tests are stopped and the form of the reports, and the records of tests performed by people (What); and support this with how the tools are used and the checks in the CI (How). Make it traceable from contracts to tests and the rows of reports by the noun phrases in the “Contract” column and the locations of the contract list (for the smoke tests, the journeys table of the smoke test document) (Trace).
- A stand-in is a substitute used in tests in place of the real counterpart (such as a stub, which returns fixed responses; a mock, which records how it was called; and a fake, which has a simple implementation), and is used because external services cannot be called in every test.
- Prepare “Information to collect” in notes, and write in the order of “Overall procedure”.
- Use contract, stage, gate, counterpart contract, and stand-in with the same meanings as in the testing policy. The population for the checks means the requirement items marked `Population` in the table in “Overview” of the contract list.
- After writing, reread with “Viewpoints” and check with “Final checks”.

## 2. Information to collect

Leave in the notes _TODO_ for what cannot be confirmed, _UNDECIDED_ for what has not been decided, and _ASSUMPTION_ for provisional premises.

| Item                             | Information to collect                                                                                                                                                                                           | Where to get it                                                   |
| -------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| Stages and gates                 | The tools and gate conditions of each stage, and the stages that use stand-ins and those that do not                                                                                                             | Testing policy                                                    |
| Contracts and locations          | The noun phrases in the “Contract” column of the contract list, the test locations, the rows of scenario contracts and their requirement items, and the table of the population for the checks                   | Contract list                                                     |
| Smoke test journeys              | “Test location” in each row of the journeys table (file and test name)                                                                                                                                           | Smoke test document (`cbt-smoke`)                                 |
| Form and weight of contracts     | The preconditions and postconditions of each contract; whether it is a range of inputs, a combination of conditions, a state, or synchronization; and whether it concerns money, loss of records, or permissions | Authoritative sources of the contracts                            |
| Tests performed by people        | The rows of the contract list checked by people, and the trigger to run, the role, and where the record is put                                                                                                   | Testing policy, contract list                                     |
| Tools and versions               | The test tools (such as vitest and Playwright), where the versions are fixed, and the reporters that can be used                                                                                                 | `package.json` and the lockfile of the repository                 |
| Dependencies                     | Time, random numbers, ID generation, files, DB, external APIs, the APIs and state used by screen components, and so on                                                                                           | Test code, I/F specifications of the components                   |
| Counterparts outside our control | The I/F record of each counterpart (OpenAPI, contract file, or schema), the version range, and the environments in which it can be verified                                                                      | I/F specifications, terms of provision of the counterparts        |
| Stopped tests                    | The tests currently stopped with `skip`, `todo`, or commenting out, and the reasons they were stopped                                                                                                            | Test code                                                         |
| Performance conditions           | For each performance row of the contract list, the load, the amount of data, the number of measurements, the environment, and how pass or fail is decided                                                        | Performance requirements (`nfr-performance`), acceptance criteria |
| Destination of reports           | Where the CI stores reports and for how long, and the correlation keys of logs and requests                                                                                                                      | CI settings, asking the people in charge of operations            |

## 3. Overall procedure

1. Write where the test code is put, the tools and versions of each stage, and the testing policy and contract list to follow in 1 to 3 sentences, and draft the “Overview”. If there are multiple tools, line them up here and write them separately in the later sections.
2. In “Test names and contracts”, make a table that shows, for the location of files, the top-level `describe`, the test names, and the tags of requirement IDs, which column of what they are compared against (the contract list; for the smoke tests, the journeys table) each is aligned with, and place one example of how to write it for each column.
3. Line up the existing tests by their top-level `describe`, count those that do not correspond to a row of what they are compared against and those in a different location, and write the check that finds them and how to correct them. Of those that do not correspond, decide the location of tests of internal components with the questions in “Test names and contracts”.
4. In “How to choose cases”, divide the rows of the contract list by the form of the contract, and place the technique and one example of how to apply it for each form. Name the contracts for which boundaries and exceptions are required, and write how to decide whether the cases are sufficient.
5. In “Stand-ins”, line up the collected dependencies one row at a time, and fill in the kind of stand-in and how it is inserted. Then write the records against which the responses of the stand-ins for counterpart contracts are checked, and the stages that do not use stand-ins.
6. In “Counterpart contract records”, line up the counterparts outside your control one row at a time, and after the table write, as numbered steps, the procedure for when what you rely on is changed and for when the version of the counterpart has changed.
7. In “State designation and reports”, write how tests are stopped and how the reason is written, the format and storage location of reports and the correlation keys to keep, and the handling of tests not counted at the gates. Choose one stopped test, and try whether the reason and the condition to resume can be read when it is written in the way you decided.
8. In “Records of tests performed by people”, choose one row checked by people, show how to write each item, and write the results counted as passes of the gate. If there are no rows checked by people, write `None`.
9. Gather the undecided tools, formats, and storage locations in “Notes / future issues”, and write the affected sections and the handling until they are decided.

### 3.1. Procedure for writing performance tests

When the contract list has performance rows, write the test code for each row in the following order. The performance requirements (`nfr-performance`) and the acceptance criteria (`sac-*`) are the authoritative sources for the numbers; do not copy them into documents and test names, and put them in one place in the test code with the ID of the authoritative source.

The following table shows, for each thing to decide, the place in the authoritative source from which the condition is taken and its handling in the test.

| What to decide                 | Place in the authoritative source                                                                                                                                                         | Handling in the test                                                                                                                                                                       |
| ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Load conditions                | The peak rows in “Scope of application and load conditions” of the performance requirements, and “Premises” and “Operation” of the acceptance criteria                                    | Make the concurrency, number of items, interval, and duration the same. Do not shorten the interval to finish faster                                                                       |
| Amount of data                 | The amount of data in “Scope of application and load conditions” of the performance requirements, and “Premises” of the acceptance criteria                                               | Prepare the number of items before measuring, and count them to confirm it. If it is undecided, follow the interim handling in “Unresolved matters” of the performance requirements        |
| Warm-up                        | The measurement method and measurement conditions in “Measurement and verification methods” of the performance requirements                                                               | If the range to exclude is written, exclude it as written. If it is not, measure without excluding anything, and if something has to be excluded, first add it to the authoritative source |
| Number of runs and variation   | The number of trials and the pass criterion in “Measurement and verification methods” of the performance requirements, and “Operation” and “Assessment method” of the acceptance criteria | Measure only the decided number of times, and keep the values of all runs. Follow the authoritative source for which run's value decides, and do not choose only the good runs             |
| How pass or fail is decided    | “Assessment method” of the acceptance criteria. If there is none, the criterion and pass criterion of the performance requirements                                                        | Obtain and compare the same indicator as the authoritative source (such as P95). Do not replace it with an average                                                                         |
| Environment of the measurement | The measurement environment in “Measurement and verification methods” of the performance requirements, and “Premises” of the acceptance criteria                                          | Match the configuration of the environment, what is a stand-in, and the time excluded from the measurement                                                                                 |
| How results are kept           | The values demanded by “Expected results” and “Assessment method” of the acceptance criteria                                                                                              | Keep the values and conditions in the test report. Also keep indicators whose values are only recorded, and do not use them for pass or fail                                               |

1. Open the place in the authoritative source from the row of the contract list, and pick up the conditions in the order of the table above. If the conditions differ between the acceptance criteria and the performance requirements, do not choose in the test; correct the authoritative source. Make missing conditions _TODO_, and add them to the authoritative source.
2. Match the start and end of the interval to measure to the definition of response time in the authoritative source. Do not include in the interval what the authoritative source excludes, such as communication delay and printing time.
3. Prepare the data and environment, read the number of data items, the target version, and the configuration of the environment, and keep them in the report. If they differ from the conditions in the authoritative source, make the test fail before applying the load.
4. Apply the load in the authoritative source, and keep the time and result of each operation one by one. Fix in a single component how the percentile is obtained (which value in the order is taken, and whether values are interpolated), and use the same one in every performance test.
5. Before comparing with the criterion, check that the number of items sent and the interval are as in the conditions. If they differ, make the test fail even if the measured values are good.
6. Compare with the criterion in the authoritative source and decide pass or fail. When the same trial is used for multiple contracts (such as response time and lost items), keep one result of the trial, and have the test of each contract read it and judge.
7. Keep the values, conditions, and environment in the report of the same run. If the test fails, do not rerun it until it passes; investigate the cause, and measure again the decided number of times with the corrected version or environment. Do not delete the previous results.

Write the items to keep in the report in the “State designation and reports” section, and what is connected to the real thing in the “Stand-ins” section. Do not write in the deliverable how to use the tool that applies the load.

## 4. Writing each section

### 4.1. Overview

Questions:

- Which repository, and which location in it, holds the test code that is covered? Is the test code of the smoke tests in the same location?
- Which tool is used in each stage, and where is its version fixed?
- Which documents are the testing policy and contract list to follow?

Tips:

- Do not copy version numbers; show them by where they are fixed (such as `devDependencies` and the lockfile). You then do not have to correct the document each time a version is raised.
- Do not write the definitions of stages or the gate conditions; point to the testing policy.

### 4.2. Test names and contracts

Questions:

- From one row of the report, can you read which row of the contract list, and which condition and expected value, were checked?
- Can the string of the top-level `describe` be made exactly the same, character for character, as the “Contract” column of the contract list? Is there any contract that needs rewording?
- For the smoke tests, are the top-level `describe` and the location aligned not with the contract list but with the “Test location” column of the journeys table (file and test name), and separated from the locations of the contract list?
- For each scenario row of the contract list, is it shown which requirement its test checks, with a tag of the form `@req:bac-sample:BAC-01` (after `@req:`, the short ID of the requirement document without `<project-id>:` or `specdojo:`, and the ID of the item)? When a lower-level item is also shown, is it added at the end, as in `@req:bac-sample:BAC-01:C-01`? Is the tag not attached to tests of other stages?
- Does the tool you use have tags? If not, did you write the same string `@req:bac-sample:BAC-01` in an annotation of the test, and run one test to confirm that the string appears in the report?
- Does the check show discrepancies in requirement IDs separately by kind? Does a tag that points to an item or document that does not exist, such as `@req:bac-sample:BAC-99`, result in a failure? Do tags that point to requirements that exist but were excluded from the population, and requirements that are in the population but have neither a test nor a human record, appear as separate counts?
- Is a test that cannot point to any place in an authoritative source a check of an internal calculation or a prevention of recurrence? Or is it only that a promise visible to the shopkeeper on duty or the counterpart is not written in the authoritative source? Did you gather the tests of internal components in one directory, and show it as “Location of tests of internal components (outside the matching)” (if there are none, `None`)?
- With which check, rather than with whose eyes, are tests that do not correspond to what they are compared against and tests in a different location found? Did you write the command that runs the check, the conditions that make it fail (the top-level `describe` is not in what it is compared against, or the location differs; do not fail smoke tests for the reason that they are not in the contract list), and that it passes on a rerun after correction? Has it become a check that only displays findings and does not make the CI fail?

Tips:

- Put both the condition and the expected value in the test name, as in “when ..., on receiving ..., keeps ...”. “Normal case” and “abnormal case” are not conditions but classifications, so restate them as concrete conditions.
- For table-driven tests, putting the difference in the input (“on 500”, “when the response is missing”) in the name of each row shows which row failed in the report.
- When you find a test that does not correspond to a contract, before changing its name to bring it closer to a contract, check whether it is a promise that should be added to the contract list. If it is a promise visible from outside, add it to the authoritative source, and then add a row to the contract list.
- For the tests of internal components, write side by side that 0 failures is included in the gate and that they are not counted as the basis for passes of contracts. With only the former, contracts look as if they had been checked; with only the latter, failures can be left unattended.
- For discrepancies in requirement IDs, where to correct differs by kind. One that points to a requirement that does not exist is an error in the tag; one that points outside the population means revising the table of the population or whether the test is needed; and a requirement without a test means a test is missing.

### 4.3. How to choose cases

Questions:

- Which form does this contract have: a range of inputs, a combination of conditions, a state, or synchronization? If two forms overlap, is a technique applied to each?
- Which boundary is added after the one representative case? Did you choose the values at the ends of the range, and the values one step outside them?
- For which contracts does a gap become a problem of money, loss of records, or permissions? Do those contracts have tests of boundaries and exceptions?
- Reading the preconditions and postconditions one by one, can you point to the names of tests both for the case where each holds and for the case where it is broken?

Tips:

- For combinations of conditions, keep in the table only the conditions that change the result. If there are still many, use pairwise testing, and add the combinations that concern money and the like without omitting them.
- For states, check transitions that are not allowed in the form “the state does not change whatever is done”. If you check only the allowed transitions, you overlook duplicate processing.
- When the authoritative source does not say how to respond in the broken case, do not decide the expected value in the test; add it to the authoritative source.
- When you feel like lining up the chosen cases in a table, move them to the rows of `it.each`, and keep only the reasons for choosing them in the document.

### 4.4. Stand-ins

Questions:

- For each dependency, is the stand-in a fake, a stub, or a mock, and where is it inserted?
- For which dependencies are the number of calls or the arguments themselves the contract? Is a mock used anywhere else?
- Are time, random numbers, and ID generation set to fixed values? Is there any state shared between tests?
- Which stages do not use stand-ins, and what are they connected to in those stages?
- Against which record are the responses of the stand-ins for counterpart contracts checked?

Tips:

- Put the insertion point in your own component (such as the component that sends to headquarters or the clock component), and do not directly replace types outside your control, such as `fetch` or the types of a library. For a dependency for which you cannot write an insertion point, make how the components are divided a _TODO_.
- For files and DBs, first consider whether a temporary directory or a disposable DB for each test can be used instead of a stand-in. If you do not make it a stand-in, write “Not used” in the table and add how it is isolated.
- For timeouts and processing that never ends, check whether the stand-in can create that state, and write how to create it in the cell on how it is inserted.
- When connecting to a real DB, check whether it is the same product and version as production, whether the migrations and constraints are enabled, and whether tests can be separated even when run in parallel, and write it in the cell on how it is inserted.

### 4.5. Counterpart contract records

Questions:

- For each counterpart, in what format and where is the counterpart contract recorded? Do you copy a record that the counterpart publishes, or write it yourself?
- With which version of the counterpart is the version of the record aligned?
- When what the consumer side relies on is changed, in what order are the record, the responses of the stand-in, and the tests of the consumer corrected?
- In which environment and how often is the verification of the real thing against the record run? When the version of the counterpart has changed, what triggers running it again?
- Does the counterpart side have constraints such as no parallel runs, an upper limit on the number of runs, hours in which running is allowed, or maintenance hours? If so, write them in the cell on comparison with the real thing.

Tips:

- For a counterpart for which you cannot write a way to check the responses of the stand-in against a record, the counterpart contract tests cannot be made a pass. Make the location of the record or the way to verify it a _TODO_, and write the handling that it is not counted as a pass.
- Writing the order of correction as numbered steps makes gaps in the order easier to find in the review of a change.
- When the counterpart does not publish a record, state explicitly that it is a record you wrote yourself, and where it is checked against the real thing.

### 4.6. State designation and reports

Questions:

- With which designation of the tool (`skip`, `todo`, or `fixme`) are tests that are not run stopped, and where are the reason and the condition to resume written?
- Where is the report (JUnit XML for vitest, JSON for Playwright) stored for each run of the CI? For other tools, which format can be read for judging gates?
- Where in the report are the IDs of external requests and the correlation keys of logs kept?
- In judging gates, how are `skip`, not run, and tests that passed on a rerun handled? What number is the rerun setting of the tool?
- If there are performance tests, where in the report are the measured values, the target version, the environment, the load, the amount of data, and the number of runs kept? Can another person create the same conditions from that record alone?

Tips:

- Write the condition to resume not as “when fixed” but as an occurrence that can be confirmed from outside, such as the environment of the counterpart, a decision, or a correction.
- For correlation keys, choose the values needed when comparing with the acceptance by headquarters or the print result (such as the transaction ID). If you keep every value, the report becomes unreadable.
- Write the rerun setting as a number, and line it up with how the gate counts to check that they do not contradict each other.

### 4.7. Records of tests performed by people

Questions:

- For each row of the contract list checked by people, can you point to one record file? Are the noun phrase of the “Target” and the ID of the authoritative source the same as in the row?
- Can a person doing it for the first time perform the same operations from the conditions and procedure alone? Is the pass criterion written in terms of what is seen and the values that appear?
- For each time the test is performed, are the target version, the role of the person who performed it, the date, the result (`Pass`, `Fail`, `Not performed`, or `On hold`), and the location of the evidence kept? Is only the latest result for the target version used for pass or fail?
- Are there rows of contracts measured during operation? If so, is the way of writing one that keeps the period of measurement or the date of occurrence, and the identifier of the operations record (such as an incident record or inspection record)?

Tips:

- Narrow the procedure down to the operations that concern pass or fail. If you write even the detailed operations of the screen, you have to correct it each time the appearance changes.
- For what needs human evaluation, such as checking ease of use, write the pass criterion with the indicators and criteria of the authoritative source, such as the completion rate or the time.
- If you add a `Not performed` row first when the version is changed, you can prevent publishing without performing the test. Do not rewrite the `Pass` of the previous version.

### 4.8. Notes / future issues

Questions:

- Which sections do the undecided tools, report formats, and retention periods affect?
- Until they are decided, how are the judgment of gates and the verification of records handled?

Tips:

- Do not put off judging gates because the retention period is undecided. Write the handling, such as finishing the judgment within the run until it is decided.

## 5. Going deeper

When the content is shallow, look for claims that nothing corresponds to, in the following order.

1. For each row of the contract list, check whether you can point to one location and one top-level `describe`. For a contract for which you cannot, distinguish whether there is no test or the name does not match. For the smoke tests, check the same for each row of the journeys table. For rows checked by people, check whether you can point to the record file and the latest result for the target version.
2. Pick out several test names, and check whether both the condition and the expected value can be read. Restate names for which they cannot in the words of what to verify in the contract list.
3. For each dependency that appears in the test code, check whether you can point to a row of the stand-ins table. Add dependencies for which you cannot to the table.
4. Choose one response of a stand-in for a counterpart contract, and trace it by actually opening the files and reports in the order response → example in the record → version of the record → latest result of the verification of the real thing. The place where the trace breaks is the place to add to.
5. For each stopped test, check that there are a reason and a condition to resume, and that the count appears in the report.
6. Line up the location and counting of the reports used for judging gates with the gate conditions of the testing policy, and check that there are no discrepancies.
7. Read the tests in the location outside the matching one by one, and if any of them checks a promise visible from outside, move it to the authoritative source and the contract list.

## 6. Good and bad examples

| Viewpoint                      | Good example                                                                                                                                                                                    | Bad example                                                                                               |
| ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| Top-level name                 | `describe("Confirming the acceptance by headquarters")` (the same noun phrase as in the “Contract” column of the contract list)                                                                 | `describe("API tests")` (does not correspond to a row of the contract list)                               |
| Test name                      | `it("when 409 is received for a resend of the same transaction ID, saves the sale_id in the response as accepted")`                                                                             | `it("abnormal case 3")`                                                                                   |
| Check of requirement IDs       | Output separately: “1 tag with an ID that does not exist (failure), 2 references outside the population, 1 requirement without a test”                                                          | Lump them together as “4 mismatches with requirements”, so that where to correct is unclear               |
| Internal components            | Put the tests of the calculation that makes up the change in `tests/internal/`, and include only 0 failures in the gate                                                                         | Put them in the `describe` of a nearby row of the contract list, and count them as passes of the contract |
| How cases are chosen           | “Choose the case where the purchase quantity equals the inventory quantity and the case where it is one more”                                                                                   | “Add one normal case and whatever abnormal cases come to mind”                                            |
| Tests performed by people      | Keep the conditions, procedure, and pass criterion, and the result and evidence for each version, in the record file                                                                            | Keep only “Printing checked by hand”                                                                      |
| Insertion point of stand-ins   | Make your own component that sends to headquarters a stub, and do not directly replace `fetch`                                                                                                  | Overwrite `fetch` globally, and forget to restore it between tests                                        |
| Where mocks are used           | Check that there is 1 call only for the contract that automatic resending stops on 429                                                                                                          | Make even dependencies for which a return value is enough mocks, and check the number of calls            |
| Record and order of correction | “Correct the schema first, and correct the responses of the stand-in and the tests in the same change. When the version of the counterpart has changed, run the verification of the real thing” | “Correct it as needed when the external specification changes”                                            |
| Performance conditions         | Measure with the load and interval of the acceptance criteria as they are, first check that the number of items and the interval are as in the conditions, and then compare P95                 | Shorten the interval to run it in a short time, and call it a pass because the average is short           |
| Performance variation          | Measure only the number of times in the authoritative source, keep the values of all runs, and judge with the run that the authoritative source specifies                                       | Rerun until the criterion is met, and keep only the last run                                              |
| Stopped tests                  | `it.todo("reconciles a checkout with an unknown result by querying the acceptance (until the query operation is decided)")`                                                                     | Comment out the test, so that the count does not appear in the report                                     |
| Rerun                          | “`retry` is 0. `skipped` and `todo` are not counted as passes of the gate”                                                                                                                      | “Unstable tests are rerun up to 3 times, and are a pass if they pass”                                     |

## 7. Viewpoints

| Viewpoint                   | What to check                                                                                                                                                                                          |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| From contracts to tests     | Whether there is, for each element of the test code, a column of what it is compared against, and a check that finds tests that do not correspond                                                      |
| Judging names               | Whether the examples of test names contain the condition and expected value, and pass or fail of a contract can be decided from one row of the report                                                  |
| Sufficiency of cases        | Whether there is a technique for each form of contract                                                                                                                                                 |
| Tests performed by people   | Whether there is a record file for each row checked by people, and only a `Pass` for the target version is counted as a pass of the gate                                                               |
| Dependencies and stand-ins  | Whether exactly one kind of stand-in and one insertion point are decided for each dependency, and the use of mocks is limited to contracts of interaction                                              |
| Measuring performance again | Whether the load, data, number of runs, and pass or fail of the performance tests are taken from the places in the authoritative sources, and the same conditions can be created from the report alone |
| Consistency with the gates  | Whether how tests are stopped, reruns, and counting do not conflict with the gate conditions of the testing policy                                                                                     |
| Boundary of delegation      | Whether cases and concrete values are left to the test code, stages and gates to the testing policy, and contracts to the contract list, without copying them                                          |

## 8. Final checks

- The table of correspondence between the elements of the test code and the columns of what they are compared against (the contract list and the journeys table) has an example of how to write each column.
- The list of chosen cases and the actual results of tests performed by people are not copied into the body.
- The table of stand-ins has no blanks, and the “Not used” rows have how they are isolated. The stages that do not use stand-ins are written.
- The examples of requirement IDs are all in one way of writing that starts with `@req:`.
- “Location of tests of internal components (outside the matching)” has one directory or `None`.
- The example of how to stop a test has the reason and the condition to resume, and the rerun setting is written as a number.
- “Appropriately”, “as needed”, and “nicely” do not remain in the handling of stand-ins, records, and gates.
- For each undecided tool, format, and storage location, there are the affected sections and the handling until it is decided.
