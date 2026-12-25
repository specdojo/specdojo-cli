---
specdojo:
  id: specdojo:cbt-test-code-sample
  type: test
  status: draft
  rulebook: specdojo:cbt-test-code-rulebook
  based_on:
    - specdojo:cbt-policy-sample
    - specdojo:cbt-contracts-sample
  translated_from:
    locale: ja
    source_hash: 0a3ef67797a668a2e29069e400476f6e63162b34b403f4aee0d67dd76e33004f
    date: "2026-12-25"
---

# Kinuya Candy Shop: Sales Management CLI Test Implementation Rules

This document decides the names in the test code of the Sales Management CLI, how cases are chosen, the stand-ins, the counterpart contract records, how tests are stopped and reports are written, and the records of tests performed by people, so that pass or fail of the contracts and the reasons tests were stopped can be read from the reports and records alone.

## 1. Overview

This document decides how to write all test code of the Sales Management CLI put in `tests/` in the repository (the smoke tests are in `tests/smoke/`, and follow the smoke test document for the environments and data specific to them), and the records of tests performed by people put in `records/manual-tests/`. The tool is vitest in all stages, and its version is fixed by `devDependencies` in `package.json` and the lockfile. The stages and gates follow the [[specdojo:cbt-policy-sample|Sales Management CLI Testing Policy]], and the contracts and test locations follow the [[specdojo:cbt-contracts-sample|Sales Management CLI Contract List]].

## 2. Test names and contracts

The following table shows how the elements of the test code are aligned with the columns of the contract list, and for the smoke tests with the columns of the journeys table of the [[specdojo:cbt-smoke-sample|Sales Management CLI Smoke Test]].

| Element of the test code                      | Column to align with                                                                           | Example of how to write it                                                                                                                                                                         |
| --------------------------------------------- | ---------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Location of the file                          | “Test location” of the contract list                                                           | The contract of confirming the acceptance by headquarters is put only in `tests/integration/sale-registration/`                                                                                    |
| Top-level `describe`                          | “Contract” of the contract list                                                                | `describe("Confirming the acceptance by headquarters")`                                                                                                                                            |
| File and top-level `describe` of a smoke test | “Test location” of the journeys table (file and test name)                                     | `describe("Finalize a cash sale and compare the records")` in `tests/smoke/cash-sale.test.ts`                                                                                                      |
| Test name                                     | “What to verify” of the contract list (condition and expected value)                           | `it("when 409 is received for a resend of the same transaction ID, saves the sale_id in the response as accepted")`                                                                                |
| Tag of a requirement ID                       | “Source of truth” of the contract list (only rows of scenario contracts; the requirement item) | Attach `@req:bac-sample:BAC-02` to the test of BAC-02 and `@req:nfr-security-safety-sample:nfr-sec-007` to the test of the secrecy of credentials, and do not attach tags to tests of other stages |

- Location of tests of internal components (outside the matching): `tests/internal/`
  - Put there only tests that cannot point to a place in an authoritative source, such as the component that calculates the make-up of the change. Make the top-level `describe` the name of the component, and do not attach tags of requirement IDs.
  - Include 0 failures in the gate of the own contract tests, and do not count them as passes of contracts. For a defect visible to the shopkeeper, such as a duplicate record of a checkout, first add it to the CLI specification or the BAC, and make the test one of a row of the contract list.
- For table-driven `it.each`, put the difference in the conditions in the name of each row, such as “on 500” and “when the response is missing”.
- The check in the CI `npm run check:test-placement` (`scripts/check-test-placement.ts`) matches the tests in `tests/smoke/` against the journeys table of the smoke test, and the other tests, except those in `tests/internal/`, against the contract list. It makes tests whose top-level `describe` is not in what they are compared against and tests in a different location failures, and outputs the file and `describe` concerned (smoke tests are not failed for the reason that they are not in the contract list). When something is found, add a row to what it is compared against or move the test to the location, and check again with the same command.
- The same check also matches “Target” and the location of the record files in `records/manual-tests/` against the rows of the contract list. It makes records without a row and rows without a record file failures.
- For requirement IDs, it makes tags that point to a document or item that does not exist failures. Tags such as `@req:sac-sample:SAC-PERF-03`, excluded from the population for the checks of the contract list, are shown separately as references outside the population.

## 3. How to choose cases

The following table shows the technique used for each form of contract, and examples of the contracts to which it is applied. The chosen cases are put only in the test code.

| Form of contract          | Technique                                       | Example of how to apply it                                                                                                                                                                                                                                                                                                                   |
| ------------------------- | ----------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Range of inputs           | Equivalence partitioning and boundary values    | For “Purchase with insufficient inventory”, choose the case where the purchase quantity equals the inventory quantity and the case where it is one more                                                                                                                                                                                      |
| Combination of conditions | Decision table                                  | For “Exit codes of the CLI”, choose by the combinations of the event that stopped it and whether the checkout was finalized. Pairwise testing is not used. For “Secrecy of credentials”, choose by the combinations of the output destination and the cases where headquarters accepted the request and where it rejected the authentication |
| State                     | Allowed transitions and transitions not allowed | For “Keeping unknown results”, choose the case where 500 is received and the result becomes unknown, and the case where an attempt is made to proceed to finalization without confirming the acceptance                                                                                                                                      |
| Synchronization           | Change of order, duplication, and timeout       | For “Resending under a usage limit”, choose an operation before `Retry-After` has elapsed, and a duplicate operation with the same transaction ID                                                                                                                                                                                            |

- Start from one representative case, and add boundaries and then serious exceptions. For confirming the acceptance by headquarters, keeping unknown results, and the checkout when printing is not complete, boundaries and exceptions (a missing response and a timeout) are required because they concern money and loss of records. The contract list has no contracts of permissions.
- In a review, read the preconditions and postconditions in the authoritative source for each row of the contract list, and decide sufficiency by whether there are names of tests for both the case where each holds and the case where it is broken.
- Good example: Put `it("finalizes when the purchase quantity equals the inventory quantity")` and `it("does not finalize when the purchase quantity is one more than the inventory quantity")` side by side (both sides of the boundary are chosen)
- Bad example: `it("works correctly for the main purchase quantities")` (which boundary was chosen is unknown)

## 4. Stand-ins

Because the headquarters API and the shop printer cannot be called in every test, and the time and the assigned numbers have different values in each test, the tests use stand-ins in place of the real things. The following table shows the kind of stand-in for each dependency and how it is inserted.

| Dependency                                                    | Kind of stand-in                                      | How it is inserted                                                                                                                                                                                                                                          |
| ------------------------------------------------------------- | ----------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Time                                                          | fake                                                  | Inject the clock component and fix it to `2026-05-01T09:00+09:00`                                                                                                                                                                                           |
| Assignment of transaction numbers                             | fake                                                  | Inject the numbering component, and assign the test transaction numbers from the serial number `9000`                                                                                                                                                       |
| Verification DB (integration tests)                           | Not used                                              | Connect to a real DB of the same product and version as production, with the migrations and constraints enabled, in a disposable schema created for each test; keep them separate even in parallel, and discard the schema at the end                       |
| Shop data directories (such as `data/sales/` and `receipts/`) | Not used                                              | Pass a temporary directory created for each test, and do not share it between tests                                                                                                                                                                         |
| Headquarters API                                              | stub. For the contract of the number of resends, mock | Replace the component that sends to headquarters, and do not directly replace `fetch`. Check that there is 1 call only for the contract that automatic resending stops on 429. For the secrecy of credentials, run the tests with simulated credentials set |
| `receipt-print`                                               | stub                                                  | Replace the component that requests printing. Check the limit of 30 seconds by starting a stand-in command that never ends                                                                                                                                  |

- As the responses returned by the stand-ins for the headquarters API and `receipt-print`, use only the examples verified in “Counterpart contract records”.
- Stages that do not use stand-ins: the verification against the real thing in the counterpart contract tests, performance in the scenario contract tests run in the verification environment (`SAC-PERF-01` and `SAC-PERF-02`), and the smoke tests.
- Good example: Inject `stubHqClient({ status: 201 })` (the own component that sends to headquarters is made the stand-in)
- Bad example: `vi.spyOn(global, "fetch")` (a type that is not under your control is replaced directly)

## 5. Counterpart contract records

The following table shows, for each counterpart, the format and location of the record, how its version is assigned, and where it is compared with the real thing.

| Counterpart      | Format and location of the record                                                                                             | How the version is assigned                                         | Comparison with the real thing                                                                                                                                                                 |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Headquarters API | Put the OpenAPI (`ifx-api-kinuya-sales.yaml` and `ifx-api-kinuya-products.yaml`) in `contracts/kinuya-hq/`                    | Copy `info.version` of the OpenAPI of headquarters                  | In the counterpart contract tests, run it nightly against the verification environment of headquarters. Do not run it in parallel; once per night                                              |
| `receipt-print`  | Put `kinuya-receipt-print-contract` (the schema and examples of the exit codes and result JSON) in `contracts/receipt-print/` | Hold the corresponding version range `>=1.0.0 <2.0.0` in the record | In the counterpart contract tests, run it nightly against the verification unit of the shop printer. Concurrent runs are limited to 1, and it is not run during the business hours of the shop |

1. When what the Sales Management CLI relies on from the counterpart is changed, correct the record first, and in the same change correct the responses of the stand-ins and the tests that use that content.
2. When the version of the OpenAPI of headquarters or the version of `receipt-print` to deploy has changed, it triggers running the verification of the real thing again, and the verification is performed in the next permitted hours in the table above (nightly, within the constraints on parallel runs and number of runs). Until it is run, do not count the counterpart contract tests for the target version as passes at the gate.

Verify the responses of the stand-ins with the schema of the record before passing them.

- Good example: `stubPrinter(validate("receipt-print.schema.json", { exit: 0 }))`
- Bad example: `stubPrinter({ exit: 0 })` (a difference from the real thing goes unnoticed)

## 6. State designation and reports

- Designate tests that are not run with `it.skip` or `it.todo`, and write the reason and the condition to resume in parentheses at the end of the test name.
  - Good example: `it.todo("reconciles a checkout with an unknown result by querying the acceptance by headquarters (until the query operation is decided)")`
  - Bad example: `// it("reconciles a checkout with an unknown result by querying the acceptance by headquarters")` (when a test is stopped by commenting it out, neither the count nor the reason remains)
- Make the report the JUnit XML of vitest, and store it as an artifact for each run of the CI. In checking the responses of headquarters, keep the transaction ID (`transaction_id`) and `sale_id` in the report with annotations.
- For the performance tests (`tests/perf/`), two tests, “Response time of the checkout finalization” and “Checkout finalizations that are lost”, read the result of one trial. Keep in annotations P95 and P99, the version of the CLI, the plan of the verification environment, the number of items in the product master, the number and interval of the checkouts sent, and the number and start time of the trials. P99 is only kept and is not used for pass or fail. Make a trial whose number of checkouts or interval does not match “Operation” and “Premises” of the SAC a failure before comparing it with P95.
- In judging gates, do not count `skipped` and `todo` tests as passes. Set `retry` of vitest to 0, so that no results that passed on a rerun are created.

## 7. Records of tests performed by people

For each row of the contract list checked by people, put one Markdown file in `records/manual-tests/`. The following table shows the items to keep and how to write them for “Reporting that paper has run out” (`receipt-print-paper-out.md`).

| Item                                | Example of how to write it                                                                                                                                                      |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Target                              | Reporting that paper has run out, `1` of `exit_codes` in `ifx-cmd-sample`                                                                                                       |
| Conditions                          | Put paper for only 1 sheet in the verification unit of the shop printer, and prepare 2 sheets of receipts of a test transaction                                                 |
| Procedure                           | Print the receipts with `receipt-print`, and wait until the paper runs out                                                                                                      |
| Pass criterion                      | The exit code is 1, and the result JSON does not indicate that printing is complete                                                                                             |
| Result of each time it is performed | Add in one row the version of `receipt-print` to deploy, the role of the person who performed it (developer), the date, the result, and the location of the log of the terminal |

- Write the result as one of `Pass`, `Fail`, `Not performed`, and `On hold`, and do not delete previous rows. Before deploying a new version, add a `Not performed` row to the records of reporting that paper has run out and of usability, so that it is visible that the gate is not passed until the test is performed.
- For the records of usability (`usability/nfr-usb-001.md` and `usability/nfr-usb-004.md`), write the requirement ID of the usability requirements in the pass criterion, and do not copy the criterion values. In the location of the evidence, write the record of the result and time required of each participant.
- For “Copying of transactions made during a stop” (`availability/nfr-avl-004.md`), which is measured during operation, add for each stop, in one row, the date of the stop, the version of the CLI at that time, the role of the person who performed it, the result, and the `ticket_id` of the incident record. Leave the number and amount of the paper copies to the incident record. Do not add a `Not performed` row; at the gate before release, look at the record of a rehearsal of the procedure, as in “Stages and gates” of the testing policy.
- For reporting that paper has run out and usability, count it as a pass at the gate of the stage of the row only when the latest row for the version to deploy (of `receipt-print` or the CLI) is `Pass`. Do not count a `Pass` of another version.
- Count the records of exploratory tests in `records/exploratory/` neither as corresponding tests nor as passes.

## 8. Notes / future issues

| Open question                                   | Affected sections             | Handling until decided                                                                       |
| ----------------------------------------------- | ----------------------------- | -------------------------------------------------------------------------------------------- |
| _UNDECIDED_: Retention period of the CI reports | State designation and reports | Operate with the default retention period of the CI, and finish judging gates within the run |
