---
specdojo:
  id: specdojo:cbt-contracts-template
  type: template
  status: draft
  rulebook: specdojo:cbt-contracts-rulebook
  frontmatter_template:
    specdojo:
      id: _LOCAL_ID_
      type: test
      status: draft
      rulebook: specdojo:cbt-contracts-rulebook
      based_on: _BASED_ON_
  translated_from:
    locale: ja
    source_hash: 53cbcc7394bfab5b72a42398bdbb8c7e0154e9033a808038f382aca73bd7cea7
    date: "2026-12-28"
---

# _DELIVERABLE_NAME_

_DELIVERABLE_OVERVIEW_

## 1. Overview

_TODO_: Write in 1 to 3 sentences the range of the list (own components and counterparts), the testing policy to follow (document ID), and the directories in which the test code and the records of tests performed by people are put.

<!-- Put every item of the requirement documents in exactly one of the rows, either the population or the exclusions. Line up the item IDs one by one in code spans, and do not abbreviate them with a range. For all items, write `All`. Also place rows in “Out of scope and where it is covered” for the excluded items. -->

The following table shows the population for the check that counts requirements without a test, and the excluded requirement items.

| Requirement document             | Items                      | Treatment                         | Reason                                                             |
| -------------------------------- | -------------------------- | --------------------------------- | ------------------------------------------------------------------ |
| _TODO_: Wikilink of the document | _TODO_: Item IDs, or `All` | _TODO_: `Population` / `Excluded` | _TODO_: Reason for the exclusion (for rows of the population, `-`) |

## 2. Contract list

<!-- Divide the subsections by counterpart or interface. One contract per row. Put the rows in a subsection in the order of own or counterpart and then layer. Leave concrete values and cases to the test code, and the content of promises to the authoritative source. For a contract checked by people, make “Test location” the record file that keeps the procedure and results. Duplicate the interface subsection as many times as needed. Within what is written in the authoritative source, also include failures partway through and cancellation, propagation of permissions and separation of data, audit records and monitoring alerts, and recovery in the candidates for what to verify. In the subsection for quality of service, line up not only performance but also requirements such as security, availability, and usability. For a contract measured during operation, write the assessment timing in the authoritative source as the frequency. Do not make rows of measurements that do not decide pass or fail; write them in “Out of scope and where it is covered”. -->

Each of the following subsections shows, for each counterpart or interface, the location of the contracts in the authoritative source, a summary of what to verify, and the stage and test location in which they are checked. The own contracts and counterpart contracts of the same interface are lined up in the same subsection.

### 2.1. _INTERFACE_NAME_

| Contract        | Own or counterpart            | Layer                                                                    | Source of truth                                                                | What to verify | Stage                                                                                                      | Test location |
| --------------- | ----------------------------- | ------------------------------------------------------------------------ | ------------------------------------------------------------------------------ | -------------- | ---------------------------------------------------------------------------------------------------------- | ------------- |
| _CONTRACT_NAME_ | _TODO_: `Own` / `Counterpart` | _TODO_: `Syntax` / `Behavior` / `Synchronization` / `Quality of service` | _TODO_: Wikilink of the authoritative document, and the heading or requirement | _TODO_         | _TODO_: Name of the stage in the testing policy (for quality of service, add the frequency in parentheses) | _TODO_        |

## 3. Pairs that do not apply

<!-- Write the pairs of the 4 layers and own / counterpart that have no row, together with reasons that can be confirmed from the authoritative source or configuration. If every pair has a row, write “None”. -->

- _TODO_: _LEVEL_, _OWN_OR_COUNTERPART_ (counterpart): Reason

## 4. Out of scope and where it is covered

<!-- Write what is not checked, such as functions, the availability of a counterpart, and differences between terminals or browsers. For requirements excluded from the population, make the reason “As in the population for the checks”. If nothing covers it, make where it is covered “None”, and add where the decision to accept that is tracked. If nothing is out of scope, replace the table with “None”. -->

The following table shows what is not checked in this list, and what covers it instead.

| Out of scope | Reason | Where it is covered |
| ------------ | ------ | ------------------- |
| _TODO_       | _TODO_ | _TODO_              |

## 5. Notes / future issues

<!-- Optional section. If there are no contracts whose authoritative source is undecided, delete the whole section. Write with _UNDECIDED_ / _ASSUMPTION_. -->

The following table shows, for each contract whose authoritative source has not been decided, the affected rows and the handling until it is decided.

| Open question | Affected rows | Handling until decided |
| ------------- | ------------- | ---------------------- |
| _TODO_        | _TODO_        | _TODO_                 |
