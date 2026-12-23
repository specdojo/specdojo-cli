---
specdojo:
  id: specdojo:cbt-smoke-sample
  type: test
  status: draft
  rulebook: specdojo:cbt-smoke-rulebook
  based_on:
    - specdojo:cbt-policy-sample
    - specdojo:bac-sample
  translated_from:
    locale: ja
    source_hash: c68a9295bcfa970a4efbf52fb0151b0d5f96e17ea8078117194aec2650b37190
    date: "2026-12-23"
---

# Kinuya Candy Shop: Sales Management CLI Smoke Test

## 1. Overview

As the smoke test stage of the [[specdojo:cbt-policy-sample|Sales Management CLI Testing Policy]], this document checks whether a cash sale goes through to headquarters and the shop printer with the [[specdojo:clis-sample|Sales Management CLI]] deployed to the shop terminal. The test code is put in `tests/smoke/` as `kinuya-smoke` in vitest, and is run at each deployment. The upper limit of the time required is _UNDECIDED_ (see “Notes / future issues”).

## 2. Journeys

The following table shows, for each journey, the components and counterparts passed through, the observations that decide pass or fail, the basis contract, and the test location.

| Journey                                                                                                                                                                            | Components and counterparts passed through                                                                                                                                                                         | Observation points                                                                                                                                                                                                                                                                                   | Basis contract                                     | Test location                                                                     |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------- | --------------------------------------------------------------------------------- |
| Start of the transaction → adding product line items → finalizing the checkout and acceptance by headquarters → printing the receipt → comparing the shop copy with the acceptance | The Sales Management CLI on the shop terminal, the retrieval of the product master and the registration of sales at headquarters (verification shop), and `receipt-print` of the shop printer (all the real thing) | Exit code 0 for each command, 1 shop copy of the sale, the `sale_id` of the acceptance by headquarters matches the shop copy, exit code 0 of `receipt-print`, and the transaction number in the result JSON of printing matches the shop copy and the completion status is that printing is complete | C-01 of BAC-01 in the [[specdojo:bac-sample\|BAC]] | `Finalize a cash sale and compare the records` in `tests/smoke/cash-sale.test.ts` |

## 3. Gate conditions

- Pass or fail: It passes when the report of `kinuya-smoke` has 0 failures, 0 `skip`, and 0 not run. Tests that passed on a rerun are not counted as passes. For printing, exit code 0 alone is not a pass; the result JSON must indicate that printing of the target transaction is complete. Printing not complete, an unknown result, and a missing result JSON are failures.
- When it fails: Redeploy the most recent tag that passed the preceding stage to the shop terminal, and do not start shopkeeping with the failed version.
- Evidence: Attach the deployed tag, the shop terminal, the date and time of the run, the CI run that performed the deployment, and the vitest report to the deployment record `kinuya-deploy-log` (a fictional reference name that is not bundled).

## 4. Environments and test data

- Version: Deploy to the shop terminal the same tag that passed the stages up to the scenario contract tests; after deployment, compare the identifier of the version that can be read on the shop terminal with the tag, and attach the result to the deployment record.
- Connection destination: Use the deployed `config/store-config.yaml`, and point only the specification of the shop to the verification shop of headquarters. Do not connect to the business records of the production shop.
- Preparation: Put Product A and its inventory in the product master of the verification shop with the dataset `kinuya-smoke-dataset` (a fictional reference name that is not bundled).
- Isolation and cleanup: Follow “Stand-ins and environments” of the testing policy for the range of the transaction numbers, and the procedure for deleting the transactions from the records of the verification shop of headquarters and of the shop terminal after the run. Discard the printed receipt.

## 5. Notes / future issues

The following table shows the undecided matters, the affected sections and journeys, and the handling until they are decided.

| Open question                                 | Affected sections and journeys                           | Handling until decided                                                                      |
| --------------------------------------------- | -------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| _UNDECIDED_: Upper limit of the time required | Overview, `Finalize a cash sale and compare the records` | Until it is decided, the journeys are kept to the one for a cash sale and are not increased |
