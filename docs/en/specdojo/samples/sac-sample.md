---
specdojo:
  id: specdojo:sac-sample
  type: requirement
  status: draft
  rulebook: specdojo:sac-rulebook
  based_on:
    - specdojo:nfr-performance-sample
  translated_from:
    locale: ja
    source_hash: 485cc2b5823ebfb5571dfa7cf51a35685ca899730d40273ae9fe68230d1c34d7
    date: "2027-01-02"
---

# System Acceptance Criteria: Performance

## 1. Overview

For the sales management system of Kinuya Candy Shop, acceptance passes when the checkout finalizations and the checks of outstanding credit balances performed on one in-shop tablet at the after-school peak time, and the daily closing after the close of business, fit within the criteria of the [[specdojo:nfr-performance-sample|Performance Requirements]], and not a single checkout sent is lost.

- Scope: Checkout finalization, display of outstanding credit balances, and the daily closing after the close of business, from one in-shop tablet.
- Out of scope:
  - The response of the product search (`nfr-perf-004`). Its criterion is not decided and its value is only recorded, so this document does not judge pass or fail for it (see “Notes / future issues”).
  - The time to print receipts, delays in the communication line of the shop, and recording while communication is down. Loss of communication is covered by `sac-availability`.
  - Whether the shopkeeper on duty can finalize a cash sale and compare the sales record with the change in inventory. This is covered by the [[specdojo:bac-sample|Business Acceptance Criteria]].

The following table maps the acceptance criteria to the requirements that are their basis. The basis requirements are the authoritative source for the thresholds. For criteria that are `_UNDECIDED_` in the performance requirements, pass or fail is decided with the provisional value in the following table or with the provisional assessment defined in the performance requirements.

| Acceptance criterion ID | What counts as a pass                                                                  | Basis requirement ID           | Criterion used for the assessment                                                   |
| ----------------------- | -------------------------------------------------------------------------------------- | ------------------------------ | ----------------------------------------------------------------------------------- |
| `SAC-PERF-01`           | The checkout finalization at the peak time does not keep people waiting                | `nfr-perf-001`, `nfr-perf-002` | P95 is within 2 seconds (provisional). P99 is only recorded                         |
| `SAC-PERF-02`           | No checkout finalization is lost at the peak time                                      | `nfr-perf-003`                 | The number of checkouts sent matches the number of sales records                    |
| `SAC-PERF-03`           | The outstanding credit balance can be fully checked in front of the visitor            | `nfr-perf-005`                 | The whole, from the customer search to the check of the balance, is within 1 minute |
| `SAC-PERF-04`           | The daily closing after the close of business finishes before the opening the next day | `nfr-perf-006`                 | The daily closing is completed by the opening the next day (provisional value)      |

- Lower level: The [[specdojo:cbt-contracts-sample|Contract List]] carries `SAC-PERF-01` and `SAC-PERF-02` as rows of quality of service contracts, which are checked with the tests in `tests/perf/`. `SAC-PERF-03` and `SAC-PERF-04` are also made into rows of the same form when the check of outstanding credit balances and the daily closing are included in the scope of the contract list.

## 2. Acceptance criteria

### 2.1. SAC-PERF-01 Response of the checkout finalization at the peak time

#### 2.1.1. Premises

- Operate from one in-shop tablet in a system test environment on the same hosting plan as production.
- Use the peak-time conditions of the performance requirements (equivalent to weekdays 16:00 to 18:00) as the load, and send 60 checkout finalizations per hour at even intervals.
- Use the number of products in the product master before the trial, and use a verification machine for the printer.

#### 2.1.2. Operation

Perform 60 cash sales, from registering line items to finalizing the checkout, in a trial of 1 hour × 1 time.

#### 2.1.3. Expected results

- In the log of the recording service, the P95 of the response time of the checkout finalization (from receiving the request to responding, excluding printing) is within 2 seconds.
- The P99 value of the same trial is recorded in the test report.

#### 2.1.4. Assessment method

Judge with the P95 calculated from the log and given in the test report of the system test. It passes if it is within 2.000 seconds, and fails if it exceeds that. Do not judge only by the average. For P99, only check whether it is recorded, and do not decide pass or fail by its value.

### 2.2. SAC-PERF-02 No checkout finalization lost at the peak time

#### 2.2.1. Premises

Use the same trial and the same environment as `SAC-PERF-01`.

#### 2.2.2. Operation

Leave the number and the transaction numbers of the checkouts sent in the trial in the test notes.

#### 2.2.3. Expected results

After the trial ends, there are 60 saved sales records, and all of them match the transaction numbers in the notes. There are 0 missing records and 0 duplicate records.

#### 2.2.4. Assessment method

Judge with the result of comparing the transaction numbers in the test notes with those in the sales records. It fails if even one is missing or duplicated.

### 2.3. SAC-PERF-03 Checking the outstanding credit balance at the peak time

#### 2.3.1. Premises

- Apply the same peak-time load as `SAC-PERF-01`.
- Register records of customers with sales on credit in advance.

#### 2.3.2. Operation

Perform the operation from the search for the customer to the display of the outstanding credit balance 30 times, and record the time required each time.

#### 2.3.3. Expected results

In all 30 times, the time required from the customer search to the check of the balance is within 1 minute. The P95 of the response time of the balance display is recorded in the test report.

#### 2.3.4. Assessment method

Judge with the time required each time in the test report. It fails if it exceeds 60 seconds even once. For the P95 of the balance display, only check whether it is recorded.

### 2.4. SAC-PERF-04 Completion of the daily closing after the close of business

#### 2.4.1. Premises

- Cover all the sales, inventory, and credit records of the day, made in the trials of `SAC-PERF-01` to `SAC-PERF-03`.
- Before the trials, record the closing time of the assumed business day and the opening time of the next day in the test notes.

#### 2.4.2. Operation

Run the daily closing 3 times as an operation after the close of business, and measure the time from start to completion each time.

#### 2.4.3. Expected results

The longest completion time of the 3 runs is within the time from the closing time to the opening time of the next day recorded in the notes.

#### 2.4.4. Assessment method

Judge with the start and completion times that remain in the execution records of the daily closing. It passes if the completion time of the longest run is within the time from the closing time to the opening time of the next day in the notes. It fails if any run exceeds that time or does not complete.

## 3. Notes / future issues

The following table shows the unresolved matters of the performance requirements that affect whether the acceptance criteria in this document pass or fail, and how they are handled until they are decided. When an open question is decided, correct the performance requirements that are the basis, reflect the decision in the assessment in this document, and remove the `_UNDECIDED_` marker. For every `_UNDECIDED_` in the following table, decided by: `PO`; decided when: at the end of the trial period.

| Open question                                                                                 | Affected acceptance criteria              | Interim handling                                                                                                                                                     |
| --------------------------------------------------------------------------------------------- | ----------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| _UNDECIDED_: Criteria for the response time of the checkout finalization (P95 and P99)        | `SAC-PERF-01`                             | Judge P95 with the provisional value in this document (within 2 seconds), and only record P99                                                                        |
| _UNDECIDED_: Number processed at the peak time (there is no sales track record)               | `SAC-PERF-01`, `SAC-PERF-02`              | Test at 60 per hour. If the number in the performance requirements is revised after the trial starts, measure again with the same number                             |
| _UNDECIDED_: Criterion for the response time of the display of the outstanding credit balance | `SAC-PERF-03`                             | It passes if the whole, including the operation, is within 1 minute, and the P95 of the response time is only recorded                                               |
| _UNDECIDED_: Completion time of the daily closing                                             | `SAC-PERF-04`                             | It passes if it is completed by the opening the next day                                                                                                             |
| _UNDECIDED_: Criterion for the response time of the product search                            | (None. No acceptance criterion is placed) | Do not judge pass or fail until the criterion is decided. When it is decided, add the acceptance criterion `SAC-PERF-05`                                             |
| _UNDECIDED_: Number of products, number of sales records retained, and hosting environment    | `SAC-PERF-01` to `SAC-PERF-04`            | Test with the number of products in the product master before the trial and the same plan as production. If a number or the plan changes, measure all criteria again |
