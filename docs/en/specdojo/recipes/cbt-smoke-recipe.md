---
specdojo:
  id: specdojo:cbt-smoke-recipe
  type: recipe
  status: draft
  rulebook: specdojo:cbt-smoke-rulebook
  sample: specdojo:cbt-smoke-sample
  translated_from:
    locale: ja
    source_hash: 480e1579e274aaf1967963ae8f8852304949ccf8440e65a8a8118330035cacf3
    date: "2026-12-23"
---

# Smoke Test (Contract-Based Testing) Recipe

This recipe shows how to write whether the deployment, settings, and connections are all in place and the main journeys work in the deployed environment, with the minimum number of journeys that can be run at each deployment, and with gates whose pass or fail can be decided from the report.

## 1. How to use this recipe

- The smoke test document inherits what the smoke test stage of the testing policy protects, that “the deployed version works at the deployment destination” (Why); decides the journeys, gate conditions, environments, and test data for each deployment destination (What); and supports this with the location of the test code, the trigger to run, and cleanup (How). Make the journeys traceable from contracts to tests by the IDs in the authoritative sources of the scenario contracts and the test names of the smoke tests (Trace).
- Prepare “Information to collect” in notes, and write in the order of “Overall procedure”.
- After writing, reread with “Viewpoints” and check with “Final checks”.

## 2. Information to collect

Leave in the notes _TODO_ for what cannot be confirmed, _UNDECIDED_ for what has not been decided, and _ASSUMPTION_ for provisional premises.

| Item                             | Information to collect                                                                                                                                  | Where to get it                                                                               |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| Defaults of the smoke test stage | The gate conditions, tools, and how often it is run that the testing policy sets for the smoke test stage                                               | Testing policy                                                                                |
| Deployment destination           | The components to deploy, the environment of the deployment destination, and the identifier of the version to deploy (tag, build number, or commit)     | Deployment procedure, asking the people in charge of operations                               |
| Counterparts to connect to       | The counterparts that the deployment destination actually connects to, and the range that can be used for verification (such as a shop or tenant)       | Configuration of the environments, I/F specifications, terms of provision of the counterparts |
| Main business outcomes           | The outcomes without which the business stops if they do not work immediately after deployment, and the IDs of the scenario contracts that promise them | Authoritative sources of the scenario contracts, contract list                                |
| What can be observed             | Clues to pass or fail that can be read at the deployment destination, such as exit codes, records, and correlation IDs in logs                          | I/F specifications of the components, test code                                               |
| Test location                    | Where the test code of the smoke tests is put, the name of the top-level `describe`, and where the report comes from                                    | Repository, asking the developers                                                             |
| Time and trigger                 | The time available from deployment to the start of use, and the trigger to run (such as at each deployment)                                             | Asking the people in charge of operations                                                     |

## 3. Overall procedure

1. Write the deployment destination, the testing policy to follow, the test location, and the trigger to run and the upper limit of the time required in 1 to 3 sentences, and draft the “Overview”. The upper limit of the time required decides the number of journeys that can be placed from here on.
2. List the main business outcomes, and for each outcome write out one journey that connects the deployed components from the starting point to completion by the shortest path. Drop branches, abnormal cases, and boundaries here.
3. Place each journey written out in one row of the table in “Journeys”, and fill in the components and counterparts passed through, the observation points, the basis contract, and the test location.
4. List the deployed components and the counterparts to connect to, and check that there is none that no journey passes through. If there is, first consider whether it can be included in the path of an existing journey, and add a journey only when it cannot.
5. Check that the total of the journeys fits within the upper limit in the “Overview”. If it does not, combine journeys, or narrow down their number by the priority of the outcomes.
6. In “Gate conditions”, take the gate of the smoke tests in the testing policy as the default, and write how pass or fail is decided from the report, the handling when they fail, and the evidence to keep.
7. In “Environments and test data”, write how the version to deploy is linked to the version of the preceding stage, the connection destinations, and the preparation, isolation, and cleanup of the test data.
8. Gather the deployment destinations, connection destinations, and upper limits that have not been decided in “Notes / future issues”, and write the affected sections and journeys and the handling until they are decided.

## 4. Writing each section

### 4.1. Overview

Questions:

- After which components are deployed to which environment are the tests run? The smoke test stage of which testing policy do they correspond to?
- Where is the test code put, and with which trigger is it run? How many minutes can be used from deployment to the start of use?

Tips:

- When the upper limit of the time required is not decided, do not put a provisional number; make it _UNDECIDED_, and write in “Notes / future issues” the handling that journeys are not added until it is decided.
- If there are multiple deployment destinations, line them up here, and write their differences separately in the sections on journeys and environments.

### 4.2. Journeys

Questions:

- If this journey does not work, which business outcome can no longer be obtained immediately after deployment?
- Which of the deployed components and the counterparts to connect to are passed through along the journey? Is each counterpart the real thing or a connection for verification?
- What has to be observed to say that the deployment, settings, and connections are all in place? Can that observation be read at the deployment destination?
- Which item of which scenario contract promises this journey?

Tips:

- Connect actions in business terms with `→` to write a journey, and do not make it the operation steps of a screen or command. Leave the steps and concrete values to the test code, and point to them by test name.
- Write an observation point not as “it works correctly” but in a form in which true or false can be decided from the report, such as an exit code, the number of records, or a match of identifiers. Including a match of identifiers that span components (such as a transaction number or correlation ID) catches missing connections.
- When you feel like adding a condition such as “for this input” or “if it fails”, you are getting into the content of a contract that is checked in a preceding stage. Remove it from the smoke test journeys, and check only that it is checked in a preceding stage.

### 4.3. Gate conditions

Questions:

- What values of which numbers in the report mean a pass? With which values in the report do you check that `skip`, not run, and tests that passed on a rerun are not counted as passes?
- If the tests fail, what is done without waiting for anyone's decision (such as not publishing or returning to the previous version)?
- Which evidence is kept, and where, so that pass or fail of the deployment can be checked later?

Tips:

- Start from the gate of the smoke tests in the testing policy, and write pass or fail in a form in which it can be decided from the values in the report (the numbers of failures, `skip`, and not run). Add conditions required by the circumstances of the deployment destination, and do not change the meaning of the defaults.
- If you write the evidence as the set of the identifier of the deployed version, the environment, the date and time of the run, the CI run, and the location of the report, pass or fail can be traced from the deployment record.

### 4.4. Environments and test data

Questions:

- Does the version to deploy have the same identifier as the version that passed the preceding stage? By what is it confirmed to be the same?
- Are any of the settings of the deployment destination changed for the smoke tests? If so, does the change only point the range of the connection destination to the one for verification?
- By what is the test data prepared, by what is it told apart from the production business records, and how is it deleted after the run?

Tips:

- Lining up “counterparts connected to the real thing” and “counterparts pointed to the range for verification” for each environment shows whether a stand-in (a substitute used in place of the real counterpart) has slipped in.
- Do not list the values of the test data; show them by the ID of the dataset or a reference to the test code. If the testing policy has the rules for isolation, point to that section and do not write them again.

### 4.5. Notes / future issues

Questions:

- Which journeys do the undecided deployment destinations, connection destinations, and upper limit of the time required affect?
- Until they are decided, are those journeys run, or is the number of journeys kept as it is?

Tips:

- Do not silently leave undecided connection destinations out of the journeys. If you leave them out, write what the gate overlooks in the meantime and how it is handled.

## 5. Going deeper

When the content is shallow, look for claims without a counterpart in the following order.

1. For each row of the journeys, check whether you can point to the ID and item of the basis contract. For a journey for which you cannot, go back to the authoritative sources of the scenario contracts and look for the promise, or remove it from the journeys.
2. Following step 4 of the overall procedure, look for components and counterparts for which you cannot point to the row of a journey that passes through them. When a counterpart is a connection for verification, also check that the difference from the real thing is in the row of the journey.
3. For each observation point of the journeys, check whether true or false can be decided from the report alone. Restate observations for which it cannot as an exit code, the number of records, or a match of identifiers.
4. Check that no branches, abnormal cases, boundaries, or target values are included in the journeys. If they are, return them to the checks of a preceding stage.
5. For each gate condition, check that there is the handling when it fails and the evidence.
6. For each piece of test data, check that preparation, isolation, and cleanup are all present and that nothing remains in the production business records.

## 6. Good and bad examples

| Viewpoint                   | Good example                                                                                                                                                                  | Bad example                                                        |
| --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| Level of detail of journeys | One journey: “Start of the transaction → adding line items → finalizing the checkout and acceptance by headquarters → printing → comparing the shop copy with the acceptance” | “Each pattern of cash, e-money, returns, and out of stock”         |
| Observation points          | “Exit code 0, 1 shop copy, and the `sale_id` of the acceptance by headquarters and the transaction number of the printout match the shop copy”                                | “It works correctly”                                               |
| Basis contract              | “C-01 of BAC-01”                                                                                                                                                              | Blank, or “As required”                                            |
| Gate conditions             | “0 failures, 0 `skip`, and 0 not run. Tests that passed on a rerun are not counted”                                                                                           | “Publish if the main functions mostly work”                        |
| Handling when it fails      | “Redeploy the most recent tag that passed the preceding stage, and do not start business with the failed version”                                                             | “The person in charge decides”                                     |
| Test data                   | “Put it in the verification shop with a dataset, and delete it together with the records after the run”                                                                       | “Try a small checkout in the production shop, and cancel it later” |

## 7. Viewpoints

| Viewpoint                                | What to check                                                                                                                                                                                            |
| ---------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| From outcomes to journeys                | Whether there is one journey for each main business outcome, and each journey has the ID and item of the basis contract                                                                                  |
| Components and counterparts              | Whether the deployed components and the counterparts to connect to are each passed through at least once across all journeys                                                                             |
| Judging observations                     | Whether the observation points of each journey and the gate conditions can be decided only from the numbers in the report and the records                                                                |
| Boundary of the stage                    | Whether branches, abnormal cases, boundaries, and target values are left to the checks of the preceding stages without being brought into the journeys                                                   |
| Real thing at the deployment destination | Whether the same version as in the preceding stage is run with the settings of the deployment destination and the actual connection destinations, and nothing is left in the production business records |
| Boundary of delegation                   | Whether the operation steps and concrete values are left to the test code, and the content of contracts and the defaults of the stage to the authoritative sources, without copying them                 |

## 8. Final checks

- `based_on` in the frontmatter has the testing policy and the authoritative sources of the scenario contracts, and also `cbt-contracts` if there is a journey based on a row of the contract list.
- The table of journeys has no blanks, and each row has a test name or location.
- The total of the journeys fits within the upper limit of the time required in the “Overview”. If the upper limit is undecided, there is the handling until it is decided.
- “Correctly”, “mostly”, and “without problems” do not remain in the observation points and gate conditions.
- The handling when they fail and the evidence are both present in the gate conditions.
- For each undecided deployment destination and connection destination, there are the affected journeys and the handling until it is decided.
