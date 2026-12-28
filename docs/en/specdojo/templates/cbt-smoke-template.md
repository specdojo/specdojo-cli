---
specdojo:
  id: specdojo:cbt-smoke-template
  type: template
  status: draft
  frontmatter_template:
    specdojo:
      id: _LOCAL_ID_
      type: test
      status: draft
      rulebook: specdojo:cbt-smoke-rulebook
      based_on: _BASED_ON_
  translated_from:
    locale: ja
    source_hash: 838a817efcc85b30b1a96042f3c9cbf9caffefe6317efbdccbf795875a816142
    date: "2026-12-28"
---

# _DELIVERABLE_NAME_

_DELIVERABLE_OVERVIEW_

## 1. Overview

_TODO_: Write in 1 to 3 sentences the environment of the deployment destination, the testing policy to follow, where the test code of the smoke tests is put, and the trigger to run and the upper limit of the time required.

## 2. Journeys

The following table shows, for each journey, the components and counterparts passed through, the observations that decide pass or fail, the basis contract, and the test location.

| Journey         | Components and counterparts passed through | Observation points | Basis contract | Test location                                         |
| --------------- | ------------------------------------------ | ------------------ | -------------- | ----------------------------------------------------- |
| _ROUTE_SUMMARY_ | _TODO_                                     | _TODO_             | _TODO_         | _TODO_: File and the name of the top-level `describe` |

## 3. Gate conditions

- Pass or fail: _TODO_
- When it fails: _TODO_
- Evidence: _TODO_

## 4. Environments and test data

- Version: _TODO_
- Connection destination: _TODO_
- Preparation: _TODO_
- Isolation and cleanup: _TODO_

## 5. Notes / future issues

<!-- Optional section. If there are no undecided matters, delete the whole section. Write with _UNDECIDED_ / _ASSUMPTION_. -->

The following table shows the undecided matters, the affected sections and journeys, and the handling until they are decided.

| Open question   | Affected sections and journeys | Handling until decided |
| --------------- | ------------------------------ | ---------------------- |
| _TODO_: _ISSUE_ | _TODO_                         | _TODO_                 |
