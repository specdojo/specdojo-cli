---
specdojo:
  id: specdojo:cbt-contracts-recipe
  type: recipe
  status: draft
  rulebook: specdojo:cbt-contracts-rulebook
  sample: specdojo:cbt-contracts-sample
  translated_from:
    locale: ja
    source_hash: 596d38a828a0aecb5635168f8fc255a2e76280ebede7e9e825af0c28cdf40c28
    date: "2026-12-23"
---

# Contract List (Contract-Based Testing) Recipe

This recipe shows how to pick up the contracts written in the authoritative documents one row at a time, apply the way of dividing and the stages of the testing policy to them, and write a contract list from whose rows alone the location in the authoritative source and the location of the test can be traced.

## 1. How to use this recipe

- The contract list inherits “in which stage each contract is checked”, decided by the testing policy (Why); decides the range of requirements to check, the rows of contracts, the pairs without a row and their reasons, and where excluded items are covered (What); and shows the stage and the test location for each row (How). Identify a row by the ID of the authoritative document and the heading or requirement ID, and make it traceable from the authoritative source to the test location (Trace).
- Prepare “Information to collect” in notes, and write in the order of “Overall procedure”.
- After writing, reread with “Viewpoints” and check with “Final checks”.

## 2. Information to collect

Leave in the notes _TODO_ for what cannot be confirmed, _UNDECIDED_ for what has not been decided, and _ASSUMPTION_ for provisional premises.

| Item                                   | Information to collect                                                                                                                                                                            | Where to get it                                                                |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| Way of dividing and stages             | The targets and authoritative sources listed for each pair in “How to divide contracts” of the testing policy, the names of the stages, and the frequency of quality of service contracts         | Testing policy                                                                 |
| Components under our control           | The components that have own contracts, and the IDs of their specification documents                                                                                                              | Component specifications, configuration documents                              |
| Counterparts outside our control       | The external services and products that have counterpart contracts, and the IDs of their I/F specification documents                                                                              | I/F specifications, terms of provision of the counterparts                     |
| Locations in the authoritative sources | The headings, requirement IDs, operation IDs, and response codes in the acceptance criteria, non-functional requirements, and I/F specifications where promises are written                       | Acceptance criteria, non-functional requirements, I/F specifications           |
| Range of requirements                  | The IDs of all items of each requirement document, such as the acceptance criteria, and the items not checked in this list, the reasons, and what protects them instead                           | Requirement documents, asking the users and the people in charge of operations |
| Judging non-functional requirements    | For each requirement, such as performance, security, availability, and usability, the criterion (and whether it is undecided), the measurement method, the assessment timing, and where to record | Non-functional requirements, operations procedures                             |
| Undecided authoritative sources        | Specifications that are not bundled or undecided, provisional target values, and the promises affected by them                                                                                    | Unresolved matters in the authoritative documents, asking the people in charge |
| Test locations                         | How the directories of the test code are divided (such as by stage or by counterpart), and the existing test files                                                                                | Repository, rules of the test implementation                                   |
| Contracts checked by people            | The contracts decided not to be automated, and where the records that keep the procedure and results are put                                                                                      | Testing policy, rules of the test implementation                               |

## 3. Overall procedure

1. In 1 to 3 sentences, write the range of the list, the testing policy to follow, and the directories in which the test code and the records of tests performed by people are put, to draft the “Overview”. List here the names of the components under your control and the counterparts outside your control. After that, place a table (whose columns are requirement document, items, treatment, and reason) that divides all items of the requirement documents into `Population` and `Excluded`.
2. Open the authoritative documents one by one, and pick out the headings, requirements, operations, and response codes where contracts (promises written in the authoritative source) are written. For each contract picked out, decide whether it is an own contract, promised by a component under your control, or a counterpart contract, promised by a counterpart.
3. For each contract picked out, decide which of the 4 layers it belongs to. If one heading has both a contract of types and a contract of behavior, divide it by layer and pick them out as separate contracts.
4. Divide the contracts into subsections by counterpart or interface (the own contracts and counterpart contracts of the same interface go in the same subsection), place one row per contract in the table of the applicable subsection, and fill in the noun phrase of the contract, own or counterpart, the layer, and the location in the authoritative source.
5. Make “What to verify” of each row a summary for which pass or fail is decided by one proposition. When concrete values or combinations of inputs come up, leave them to the test code and keep only the names.
6. Fill in the stage and test location of each row. For a contract checked by people, make the record file the location. Multiple rows may point to the same location, but do not divide the tests of the contract in one row between two places.
7. Sort the rows of each subsection by own or counterpart and then by layer, and count whether there is a row for each pair of the 4 layers and own / counterpart. Write pairs without a row in “Pairs that do not apply” together with the reason. If every pair has a row, write `None`.
8. In “Out of scope and where it is covered”, line up the requirements excluded from the population and the functions, usage environments, and so on decided not to be checked, and write what protects them instead. If there are none, write `None`.
9. If there are contracts whose authoritative source has not been decided, gather them in “Notes / future issues”, and write the affected rows and the handling until it is decided. If there are none, delete the whole section.

## 4. Writing each section

### 4.1. Overview

Questions:

- The own contracts of which components and the contracts of which counterparts are put in the list? Are there components or counterparts that are not?
- Which document is the testing policy to follow? In which directory is the test code put?
- Looking at the items of the requirement documents one by one, is each checked in this list or excluded? If excluded, is the reason a fact that can be confirmed, such as “it is not among the operations of this component”?

Tips:

- Write the item IDs one by one, such as `SAC-PERF-03`, `SAC-PERF-04`. If you abbreviate them as “03 to 04”, the checking tool cannot read them, and you do not notice items added in between. If all items of the document are checked, write `All`, so that items added later also enter the population automatically.
- Do not make the fact that there is no test yet a reason for exclusion. If you leave the item in the population, the check reports it as a requirement without a test.
- Do not write the way of dividing contracts or the definitions of the stages; point to the testing policy. If you paraphrase them so that the definitions can be understood from the list alone, they are left behind when the policy is changed.
- Write counterparts excluded from the range in “Out of scope and where it is covered”, and make sure they do not contradict the reasons in “Pairs that do not apply”.

### 4.2. Contract list

Questions:

- In which heading, requirement, operation, or response code of the authoritative document is the promise of this row written? Can it be made a noun phrase in the words of the authoritative source?
- Is it your own component or the counterpart that would break this promise? Is it written in the specification of a component under your control or in that of a counterpart outside your control?
- Is it a contract of types and schemas (syntax), preconditions and postconditions (behavior), the order, timing, and number of calls (synchronization), or a target value (quality of service)?
- Can “What to verify” be decided to be true or false from the test results alone? Did you manage without writing concrete values?
- In which file or directory of which stage is the test that checks this promise? If there is none yet, has the place to put it been decided?
- Have you picked up only performance from the non-functional requirements? In which requirement IDs are the promises about keeping credentials and personal information secret, permissions, stops and recovery, and operation by first-time users?
- Can pass or fail be decided now with the criterion of that requirement? Is the assessment timing before release, or only after operation starts?
- Can this promise be checked automatically? If only people can check it, does the row point to exactly one record file? Is the same target in “What people check” of the testing policy?

Tips:

- When you open an authoritative source, look not only for normal responses but also for promises about how it responds to invalid inputs and conflicts, the order of calls, resending, how records are kept, and target values. Also look for promises about cancelling after a failure partway through, whether permissions are propagated to the callee, separation of data between users, audit records and monitoring alerts, and recovery from failures. Do not make rows of candidates that are not written in the authoritative source; leave in the notes whether they should be added to the authoritative source.
- Do not create an authoritative source or row in form only for tests that cannot point to a location in an authoritative source, such as those of a calculation component. Leave such tests to the location “outside the matching” defined by the rules of the test implementation.
- For the same counterpart, an own contract (how to respond to the response received) and a counterpart contract (how the counterpart responds) often form a pair. If you picked up only one of them, look for whether the other is in the authoritative source.
- For a scenario in the acceptance criteria, do not copy the expected results; summarize it as “all expected results of the requirement ID hold”, and point to it by the ID in the authoritative source.
- For a quality of service row, leave the measurement method and pass criterion to the authoritative source, and use the form “the value measured by the assessment method in the authoritative source is within the pass criterion”. Add how often it is run to the stage in parentheses.
- Make a requirement whose assessment timing is both before release and during operation a row for before release. For a requirement assessed only during operation, write the assessment timing (such as monthly or per stop) as the frequency, and make the location the record file that keeps the assessment during operation.
- Do not make a row of a requirement whose criterion is undecided and for which values are only recorded. Write in “Out of scope and where it is covered” the procedure for recording the values, and that a row is added once the criterion is decided.
- Read the scope of application of the non-functional requirements (terminals, screens, and data), and pick up only the items that apply to this component. Exclude items that do not apply from the population, with that fact as the reason.
- Do not leave promises that only people can check out of the list either; make them rows. If you leave them out, they remain as requirements without a test, or you do not notice that they are not checked.
- If “correctly” or “appropriately” remains in “What to verify”, restate it as the postcondition of the promise in the authoritative source (what happens and what does not happen).

### 4.3. Pairs that do not apply

Questions:

- Which of the pairs of the 4 layers and own / counterpart have no row at all?
- Is the reason why that pair has no row a fact that can be confirmed by looking at the authoritative source or configuration, such as that the authoritative source has no such promise or that the counterpart is not under your control?
- When there are multiple counterparts, is there a pair in which only some of the counterparts have no row?

Tips:

- For the reason, write not “out of scope” but where in which authoritative source there is no promise. If the circumstances differ by counterpart, add the counterpart in parentheses and divide the row.
- When every pair has a row, write `None`.
- If the reason is “not written yet” or “not investigated”, it is not a pair that does not apply. Check the authoritative source and add a row, or move it to Notes / future issues.

### 4.4. Out of scope and where it is covered

Questions:

- What is likely to make readers think “this must be checked too” but is actually not checked (such as functions of another component, the availability of a counterpart, differences between terminals or browsers, and broken layouts)?
- Instead of a check, what protects it? Is it the terms of provision of the counterpart, an operations procedure, another contract list, or a time at which it is assessed later?
- Are all requirement items excluded from the population in this table?

Tips:

- If the authoritative source merely has no promise, put it in “Pairs that do not apply”; if there is a promise or a usage situation but it is not checked, put it in this section.
- For where it is covered, write as far as the name of the document or procedure, or the time of the assessment. With “cover it in operation”, whether it is protected cannot be confirmed later.
- If nothing protects it, write `None`, and add the register item in which it was decided to accept that. If it is left blank, it cannot be distinguished from an oversight.

### 4.5. Notes / future issues

Questions:

- For which promises has the location in the authoritative source not been decided, or is the target value provisional? Which rows are affected?
- Until it is decided, is the row placed, is the location in the authoritative source left open, or do you wait without placing the row?

Tips:

- Do not copy provisional target values into the list; mark them as provisional in the authoritative source, and write the row so that it does not have to change even when they are decided.
- Do not decide in the list first a promise that has no authoritative source yet. Write the row to be added when the authoritative source is available, and the handling until then.

## 5. Going deeper

When the content is shallow, look for claims that nothing corresponds to, in the following order.

Apply each viewpoint of “Viewpoints” in the following order.

1. For each authoritative document, look in order at the places where contracts are written, and check “From authoritative source to row”.
2. For each row of the list, open the location in the authoritative source, and check “From row to authoritative source”.
3. For each counterpart row, check “Pairs of own and counterpart”.
4. For each “What to verify”, check “Judging pass or fail”. Restate rows for which it is not decided in the words of the postconditions in the authoritative source.
5. For each row, check “Stage and location”.
6. Recount the pairs of the 4 layers and own / counterpart, and check “Coverage of pairs”.
7. Read the items of the requirement documents in order from the top, and point to where each goes in the table of the population. Treat items for which you cannot as oversights, and decide whether to check or exclude them.

## 6. Good and bad examples

| Viewpoint                            | Good example                                                                                                                                      | Bad example                                                                                           |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| Noun phrase of the contract          | “Resending the same transaction ID” (a noun phrase that corresponds to a response code in the authoritative source)                               | “Around the API” (it is unclear which promise it is)                                                  |
| Location in the authoritative source | “`409` of `createSale` in the Sales Registration API”                                                                                             | “The requirements definition document” (there is no location)                                         |
| Dividing by layer                    | The shape of the result JSON of printing is syntax, and exit 0 indicating that printing is complete is behavior, in separate rows                 | Putting the promises of the print command together in one row                                         |
| What to verify                       | “When a registered transaction ID is sent, it returns the existing `sale_id` with 409 without registering it”                                     | “All patterns for 409 work correctly”                                                                 |
| Handling of target values            | “P95 measured according to the assessment method is within the pass criterion”                                                                    | “P95 is within 2 seconds (100 items, 10 in parallel, after warm-up)”                                  |
| Quality other than performance       | Make “Secrecy of credentials” a row of `nfr-sec-007`, and “Completion of checkout by new users” a row of `nfr-usb-001`                            | “There are no problems with security and ease of use”                                                 |
| Rows measured during operation       | Make the stage “Scenario contract tests (per stop)”, and point to the record file that keeps the assessment during operation                      | Making a row of an operating rate whose criterion is undecided, so that pass or fail is never decided |
| Location                             | “`tests/contract/hq-sales/`” (one place per counterpart)                                                                                          | “Both `tests/unit/` and `tests/e2e/`”                                                                 |
| Rows checked by people               | Make the location of “Reporting that paper has run out” `records/manual-tests/receipt-print-paper-out.md`                                         | Making the location “manual”, or not placing a row                                                    |
| Population                           | “Exclude `SAC-PERF-03` and `SAC-PERF-04`. Checking the outstanding credit balance and the daily closing are not among the operations of this CLI” | “Some of the performance requirements are out of scope”                                               |
| Where it is covered                  | “The availability of the printer is covered by the terms of provision of the printer”                                                             | “Printer failures are out of scope”                                                                   |
| Reason why it does not apply         | “Quality of service, counterpart (headquarters API): The specification of the Sales Registration API has no promise about response time”          | “Quality of service: out of scope”                                                                    |

## 7. Viewpoints

| Viewpoint                        | What to check                                                                                                                                                                                                          |
| -------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| From authoritative source to row | Whether there is a row for each location of a promise in the authoritative source, and for those without one, whether the reason for not listing it is in the notes                                                    |
| From row to authoritative source | Whether the promise is written there when the location in the authoritative source of each row is opened                                                                                                               |
| Pairs of own and counterpart     | Whether there is an own row when the authoritative source has your own behavior in response to the counterpart's response in a counterpart row                                                                         |
| Judging pass or fail             | Whether “What to verify” is one proposition whose truth is decided from the test results alone                                                                                                                         |
| Breadth of quality               | Whether non-functional requirements other than performance have also been read, and there is a row for the items that apply to the component. Whether measurements that do not decide pass or fail have been made rows |
| Stage and location               | Whether the stage matches the name of a stage in the testing policy, and the tests of the contract in one row are together in one place. Whether rows checked by people point to a record file                         |
| Coverage of pairs                | Whether each pair of the 4 layers and own / counterpart has either a row or a reason why it does not apply                                                                                                             |
| Coverage of requirements         | Whether all items of the requirement documents are in either the population or the exclusions, and each excluded item has a reason and where it is covered                                                             |
| Boundary of delegation           | Whether concrete values and cases are left to the test code, the content of promises and target values to the authoritative sources, and definitions to the testing policy                                             |

## 8. Final checks

- The table of the contract list has no blanks. For rows whose location in the authoritative source is undecided, the same open question is in Notes / future issues.
- The rows are in the order of own or counterpart and then layer.
- “Correctly”, “appropriately”, and “out of scope” do not remain in what to verify or in the reasons why pairs do not apply.
- What to verify has no copy of the numbers of target values, combinations of inputs, or enumerations of the items of schemas.
- For each reason why a pair does not apply, it is written where in which authoritative source there is no promise, or what the circumstances of the counterpart are.
- The items in the table of the population have no abbreviations of ranges with `to`, and the excluded items are also listed in “Out of scope and where it is covered”. The column of where it is covered has no blanks.
