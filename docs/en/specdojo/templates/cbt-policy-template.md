---
specdojo:
  id: specdojo:cbt-policy-template
  type: template
  status: draft
  rulebook: specdojo:cbt-policy-rulebook
  frontmatter_template:
    specdojo:
      id: _LOCAL_ID_
      type: test
      status: draft
      rulebook: specdojo:cbt-policy-rulebook
      based_on: _BASED_ON_
  translated_from:
    locale: ja
    source_hash: 7ad1052def45aa92a66aa4e1d3f7cee404771babbb1d259edb9ea9f0760bceac
    date: "2026-12-23"
---

# _DELIVERABLE_NAME_

_DELIVERABLE_OVERVIEW_

## 1. Overview

_TODO_: Write in 1 to 3 sentences the target, the quality to protect, the test tools and where the test code is put, and the authoritative sources of the contracts (document IDs).

## 2. How to divide contracts

<!-- Add a “Counterpart contracts” column for each counterpart outside your control. Make cells without a contract “Not applicable (reason)”, and cells that have not been investigated _TODO_. -->

| Layer              | Own contracts (_OWN_COMPONENT_NAME_)                           | Counterpart contracts (_COUNTERPART_NAME_)                     |
| ------------------ | -------------------------------------------------------------- | -------------------------------------------------------------- |
| Syntax             | _TODO_: Example of a contract (ID of the authoritative source) | _TODO_: Example of a contract (ID of the authoritative source) |
| Behavior           | _TODO_: Example of a contract (ID of the authoritative source) | _TODO_: Example of a contract (ID of the authoritative source) |
| Synchronization    | _TODO_: Example of a contract (ID of the authoritative source) | _TODO_: Example of a contract (ID of the authoritative source) |
| Quality of service | _TODO_: Example of a contract (ID of the authoritative source) | _TODO_: Example of a contract (ID of the authoritative source) |

## 3. Stages and gates

| Stage                      | What to check | Tools and locations | Gate conditions | How often it is run |
| -------------------------- | ------------- | ------------------- | --------------- | ------------------- |
| Contract consistency       | _TODO_        | _TODO_              | _TODO_          | _TODO_              |
| Own contract tests         | _TODO_        | _TODO_              | _TODO_          | _TODO_              |
| Counterpart contract tests | _TODO_        | _TODO_              | _TODO_          | _TODO_              |
| Scenario contract tests    | _TODO_        | _TODO_              | _TODO_          | _TODO_              |
| Smoke tests                | _TODO_        | _TODO_              | _TODO_          | _TODO_              |

- Trigger to run the tests that are not run per commit (the rows of the contract list looked up from the authoritative source, component, or counterpart that was changed): _TODO_
- For each contract measured during operation (if there are none, `None`), the record of a rehearsal of the procedure looked at in the gate before release, and the authoritative source for the assessment timing during operation and the handling when it is not met: _TODO_
- What to keep in the ticket when the range of regression is narrowed (the range left out, the reason, and the condition for widening it): _TODO_

<!-- Exceptions in which you proceed without satisfying the gate conditions. In a project that does not permit them, replace the following items with one line: “No exceptions are permitted.” -->

- Stages and cases in which exceptions are permitted: _TODO_
- Role that decides (a person) and deadline: _TODO_
- What to keep in a `decision` in the register, and how to count contracts passed as an exception (counted separately from passes): _TODO_

## 4. Stand-ins and environments

<!-- A stand-in (test double) is a substitute used in tests in place of the real counterpart (such as a stub, mock, or fake). It is used because external services cannot be called in every test. -->

- _TODO_: Your own components that are replaced with stand-ins in the own contract tests.
- _TODO_: The records of the counterpart contracts, and the environment in which and how often the stand-ins and the real thing are checked against those records.
- _TODO_: For each environment, what is connected to the real thing and what is a stand-in, and the means of not touching production data.
- _TODO_: How test data is told apart and how it is cleaned up.
- _TODO_: Fixing the version and settings, not using personal information, and where secrets are put and that they are not output to logs.

## 5. What people check

<!-- The kind is one of validity of scenario contracts, test in which people check contracts, and exploratory test. For a test in which people check contracts, place a row in the contract list, and add “there is a record of a pass for the target version” to the gate conditions of the stage of that row. For the target of an exploratory test, write the situation and the time to spend. -->

| Kind   | Target         | Reason for not automating | Trigger to run | Role that checks | Where the record is put | Destination of what was found |
| ------ | -------------- | ------------------------- | -------------- | ---------------- | ----------------------- | ----------------------------- |
| _TODO_ | _CHECK_TARGET_ | _TODO_                    | _TODO_         | _TODO_           | _TODO_                  | _TODO_                        |

## 6. Test records to submit

<!-- Optional section. If no party demands test records for acceptance inspection or an audit, delete the whole section and close the gap in the subsequent section numbers. -->

- Party that demands them and target version: _TODO_
- Material (CI reports, derived reports, and records of tests performed by people): _TODO_
- Verifier and approver: _TODO_
- Location and period of retention: _TODO_

## 7. Notes / future issues

<!-- Optional section. If there are no undecided premises, delete the whole section. Write with _UNDECIDED_ / _ASSUMPTION_. -->

| Open question | Affected sections | Handling until decided |
| ------------- | ----------------- | ---------------------- |
| _TODO_        | _TODO_            | _TODO_                 |
