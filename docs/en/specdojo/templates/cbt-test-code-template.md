---
specdojo:
  id: specdojo:cbt-test-code-template
  type: template
  status: draft
  frontmatter_template:
    specdojo:
      id: _LOCAL_ID_
      type: test
      status: draft
      rulebook: specdojo:cbt-test-code-rulebook
      based_on: _BASED_ON_
  translated_from:
    locale: ja
    source_hash: 6857c7e742e0b9f399145729ef1fb8a7f4f656e1dfe4361f6660edebc719555c
    date: "2026-12-28"
---

# _DELIVERABLE_NAME_

_DELIVERABLE_OVERVIEW_

## 1. Overview

_TODO_: Write in 1 to 3 sentences where the target test code and the records of tests performed by people are put, the tools of each stage and where their versions are fixed, and the testing policy and contract list to follow.

## 2. Test names and contracts

The following table shows which column of the contract list each element of the test code is aligned with, and for the smoke tests, which column of the journeys table of the smoke test document.

| Element of the test code                      | Column to align with                                                                           | Example of how to write it |
| --------------------------------------------- | ---------------------------------------------------------------------------------------------- | -------------------------- |
| Location of the file                          | “Test location” of the contract list                                                           | _TODO_                     |
| Top-level `describe`                          | “Contract” of the contract list                                                                | _TODO_                     |
| File and top-level `describe` of a smoke test | “Test location” of the journeys table (file and test name)                                     | _TODO_                     |
| Test name                                     | “What to verify” of the contract list (condition and expected value)                           | _TODO_                     |
| Tag of a requirement ID                       | “Source of truth” of the contract list (only rows of scenario contracts; the requirement item) | _TODO_                     |

<!-- In “Location of tests of internal components (outside the matching)”, write in a code span the one directory in which only tests that cannot point to a place in an authoritative source are put. If there are none, write “None”. -->

- Location of tests of internal components (outside the matching): _TODO_
- Names of table-driven tests: _TODO_
- Detection and handling of tests that do not belong to a location, and of records of tests performed by people that do not correspond to a row of the contract list: _TODO_

## 3. How to choose cases

<!-- Write only how to choose. Put the list of chosen cases in the test code, and do not copy it here. Make the rows of forms of contract that the target does not have “Not applicable (reason)”. -->

The following table shows the technique used for each form of contract, and examples of the contracts to which it is applied.

| Form of contract          | Technique                                            | Example of how to apply it |
| ------------------------- | ---------------------------------------------------- | -------------------------- |
| Range of inputs           | Equivalence partitioning and boundary values         | _TODO_                     |
| Combination of conditions | Decision table (if there are many, pairwise testing) | _TODO_                     |
| State                     | Allowed transitions and transitions not allowed      | _TODO_                     |
| Synchronization           | Change of order, duplication, and timeout            | _TODO_                     |

- Contracts for which boundaries and exceptions are required (those that concern money, loss of records, or permissions): _TODO_
- How sufficiency is decided (whether, for each precondition and postcondition, there are tests of the case where it holds and the case where it is broken): _TODO_

## 4. Stand-ins

<!-- A stand-in (test double) is a substitute used in tests in place of the real counterpart (such as a stub, mock, or fake). It is used because external services cannot be called in every test. -->

The following table shows the kind of stand-in for each dependency and how it is inserted.

| Dependency   | Kind of stand-in | How it is inserted |
| ------------ | ---------------- | ------------------ |
| _DEPENDENCY_ | _TODO_           | _TODO_             |

- The product, version, migrations, and constraints of the real DB to connect to, and isolation in parallel (delete this if no DB is used): _TODO_
- How the stand-ins for counterpart contracts are checked: _TODO_
- Stages that do not use stand-ins: _TODO_

## 5. Counterpart contract records

The following table shows, for each counterpart, the format and location of the record, how its version is assigned, and where it is compared with the real thing.

| Counterpart   | Format and location of the record | How the version is assigned | Comparison with the real thing                                                                                     |
| ------------- | --------------------------------- | --------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| _COUNTERPART_ | _TODO_                            | _TODO_                      | _TODO_ (in addition to the environment and how often, the constraints on parallel runs, number of runs, and hours) |

1. Procedure for when what you rely on from the counterpart is changed: _TODO_
2. Procedure for when the version of the counterpart has changed: _TODO_

## 6. State designation and reports

- How tests that are not run are designated, and how the reason and the condition to resume are written: _TODO_
- Format and storage location of reports, and the information to keep: _TODO_
- The measured values and the measurement conditions to keep in the reports of performance tests (the target version, environment, load, amount of data, and number of runs; delete this if there are no performance contracts): _TODO_
- Tests not counted as passes in judging gates: _TODO_
- Rerun setting of the tool (the number of `retry` as a number), and its handling at the gates: _TODO_

## 7. Records of tests performed by people

<!-- If there are no contracts checked by people, replace the content of the section with “None”. Keep the actual procedures and results in the record files, and do not copy them here. -->

For each row of the contract list checked by people, put one file in _TODO_ (the location of the records). The following table shows the items to keep and how to write them.

| Item                                | Example of how to write it                                                                                                                                                     |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Target                              | _TODO_: The noun phrase in “Contract” of the contract list, and the ID and item of the authoritative source (if a requirement is the authoritative source, the requirement ID) |
| Conditions                          | _TODO_                                                                                                                                                                         |
| Procedure                           | _TODO_                                                                                                                                                                         |
| Pass criterion                      | _TODO_: An observable criterion                                                                                                                                                |
| Result of each time it is performed | _TODO_: The target version, the role of the person who performed it, the date, the result (`Pass`, `Fail`, `Not performed`, or `On hold`), and the location of the evidence    |

- Results counted as passes of the gate, and results not counted: _TODO_
- How the records of contracts measured during operation are kept (the period of measurement or the date of occurrence, and the identifier of the operations record; delete this if there are none): _TODO_
- Location of the records of exploratory tests: _TODO_

## 8. Notes / future issues

<!-- Optional section. If there are no undecided matters, delete the whole section. Write with _UNDECIDED_ / _ASSUMPTION_. -->

The following table shows the undecided matters, the affected sections, and the handling until they are decided.

| Open question   | Affected sections | Handling until decided |
| --------------- | ----------------- | ---------------------- |
| _TODO_: _ISSUE_ | _TODO_            | _TODO_                 |
