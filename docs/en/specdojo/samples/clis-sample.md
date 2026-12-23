---
specdojo:
  id: specdojo:clis-sample
  type: ui
  status: draft
  rulebook: specdojo:clis-rulebook
  part_of: []
  based_on: []
  translated_from:
    locale: ja
    source_hash: 5e693311b1cba8a26a3cb24c5e4602a2096d53bb532a7fd8ca809de00bc0c4ef
    date: "2026-12-23"
---

# Kinuya Candy Shop Sales Management CLI Specification

## 1. Overview

This is a group of CLI commands with which the shopkeeper on duty records cash sales and hands over the change and the receipt. It keeps the results of the checkout and printing separately, so that incomplete transactions can be handed off when the shopkeeper changes.

## 2. Purpose of use and intended users

The following table shows, for each intended user, the issue that this CLI solves, and what is checked and agreed on in this document.

| Intended users              | Issue solved and result achieved                                                         | What is checked and agreed on                                                                                             |
| --------------------------- | ---------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Shop representative         | Records sales without relying on mental arithmetic or copying                            | The conditions for finalizing a checkout, the range that can be canceled, and the result of the reconciliation on failure |
| Family user representative  | Checks out customers with the same procedure even when the shop representative is absent | The operations up to the checkout, and the information to pass to the shop representative when a transaction is on hold   |
| Developer and peer reviewer | Identify normal, warning, and abnormal results, and avoid double checkouts               | The authoritative sources of input and output, the records saved, and the expected results after recovery                 |

The scope is starting a cash sale, adding line items, checking the amount, finalizing the checkout, and canceling before finalization, in a single shop. Returns and corrections after finalization are handed over to the reconciliation procedure of the shop representative, and purchasing is handled with the existing procedure of the shop representative. Other functions of the sales management system handle credit sales and inventory adjustment. Cashless payment is not covered.

_ASSUMPTION_: This is a CLI for learning that a person operates on one shop terminal, and it uses the headquarters API to retrieve the product master and register sales. Automatic checkout, unattended operation, and continuing sales when communication is impossible are not covered.

## 3. Operation flow

1. **Start a transaction**: The shopkeeper on duty (the shop representative or the family user representative) executes `sales start`, and uses the displayed transaction number for later reconciliation.
2. **Complete the line items**: Specify the product code and quantity with `sales add`, and compare the result with the physical goods. For a wrong entry, cancel the whole transaction with `sales cancel` before finalization.
3. **Present the amount**: Check the line items, tax amount, and amount due with `sales total`, and receive the cash after agreeing with the visitor.
4. **Finalize the checkout**: Enter the cash received in the dialog of `sales complete`, and hand over the change after seeing the notification that the checkout is finalized. Do not regard a warning that printing is incomplete as a cancellation of the checkout.
5. **Hand off the results**: If there is a receipt not printed, an unknown result, or a save failure, pass the transaction number and the records kept to the shop representative.

When the operation is interrupted before the checkout request, the shopkeeper on duty checks the same transaction with `sales total`, and continues or cancels it. When it is interrupted after the checkout request, the shopkeeper on duty does not register it again as a new transaction, and compares the finalization status according to “Representative displays and the user's next action”.

## 4. Operations and command references

The authoritative source for the syntax, arguments, and options is `kinuya-cli-reference` (a fictional reference name that is not bundled). The following table maps the target command and the authoritative reference to each operation.

| Operation                                        | Target command   | Authoritative reference               |
| ------------------------------------------------ | ---------------- | ------------------------------------- |
| Start a transaction                              | `sales start`    | `kinuya-cli-reference#sales-start`    |
| Add a line item                                  | `sales add`      | `kinuya-cli-reference#sales-add`      |
| Check the line items and total                   | `sales total`    | `kinuya-cli-reference#sales-total`    |
| Finalize the checkout                            | `sales complete` | `kinuya-cli-reference#sales-complete` |
| Cancel the whole transaction before finalization | `sales cancel`   | `kinuya-cli-reference#sales-cancel`   |

## 5. Key points of input and output

“This document” in the “Reference to the authoritative source” column of the tables indicates displays and dialogs that are defined in this document without an independent data contract. For an example of the contract for sales registration, see the [[specdojo:ifx-api-sample|Headquarters Sales Registration API]], which is for learning; for an example of the contract for printing, see the [[specdojo:ifx-cmd-sample|Receipt Printing Command Integration Specification]].

### 5.1. Input information

The following table shows the input of each command, and the handling when the input is missing, damaged, or not delivered.

| Command                                             | Type                                    | Target                                                   | Role                                                                        | Reference to the authoritative source               | Handling when missing / damaged / not delivered                                                                                                                                               |
| --------------------------------------------------- | --------------------------------------- | -------------------------------------------------------- | --------------------------------------------------------------------------- | --------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `sales start`, `add`, `total`, `complete`           | File                                    | `config/store-config.yaml`                               | Conditions of the shop, tax calculation, and connection to headquarters     | `kinuya-store-config-schema`                        | When missing, proceed with the default settings. When damaged, “Invalid shop settings”                                                                                                        |
| `sales add`, `complete`                             | Environment variable                    | `KINUYA_API_KEY`                                         | Authentication for the headquarters API (the value is not output)           | “Authentication settings” in `kinuya-cli-reference` | When not set, “Authentication settings missing”. A rejected authentication is a rejection by the respective API                                                                               |
| `sales add`                                         | Response of an external API             | Headquarters product master                              | Retrieves the product name, sales unit price, and tax category              | `ifx-api-kinuya-products.yaml`                      | “Product master retrieval failed”; do not add a line item. When not registered, “Product code not registered”                                                                                 |
| `sales start`, `add`, `total`, `complete`, `cancel` | File                                    | `.session/current-tx.json`                               | Carries over the line items and finalization status of the same transaction | `kinuya-session-schema`                             | `start` creates it when it is missing, and when it already exists, “Transaction started twice”. For the others, missing is “Transaction not started”. Damaged is “Transaction record damaged” |
| `sales complete`                                    | Dialog input                            | Cash received                                            | Comparison of the amount received with the amount due                       | This document                                       | When insufficient or invalid, enter it again. When interrupted, “Entry of cash received interrupted”                                                                                          |
| `sales complete`                                    | Response of an external API             | Acceptance result of the headquarters sales registration | Confirms the registration result of the same transaction                    | `ifx-api-kinuya-sales.yaml`                         | “Sales registration failed”. Do not treat an unknown result as complete                                                                                                                       |
| `sales complete`                                    | Execution result of an external command | Print result of `receipt-print`                          | Decision on whether it was printed                                          | Receipt Printing Command Integration Specification  | Keep the checkout, with the warning “Printing incomplete”                                                                                                                                     |

### 5.2. Output information

The following table shows the output of each command and its role.

| Command                                    | Type                         | Target                                                        | Role                                                                                             | Reference to the authoritative source              |
| ------------------------------------------ | ---------------------------- | ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ | -------------------------------------------------- |
| `sales start`, `add`, `total`, `cancel`    | Standard output              | Notifications of the start, addition, total, and cancellation | Check of the target transaction, line items, amount due, and that it was canceled                | This document                                      |
| `sales complete`                           | Standard output              | Summary of the checkout finalization                          | Check of the amount due, cash received, change, and checkout finalization                        | This document                                      |
| All commands                               | Standard error               | Guidance to enter again, warnings, reasons for stopping       | Choose the next action from the cause and the records kept                                       | This document                                      |
| `sales start`, `add`, `complete`, `cancel` | File created / changed       | `.session/current-tx.json`                                    | Saves the transaction, and ends it at checkout completion or cancellation. Notifies after saving | `kinuya-session-schema`                            |
| `sales add`                                | Sending to an external API   | Query to the headquarters product master                      | Retrieval of the product. Does not update the master                                             | `ifx-api-kinuya-products.yaml`                     |
| `sales complete`                           | Sending to an external API   | Headquarters sales registration                               | Passes the sales result of the same transaction                                                  | `ifx-api-kinuya-sales.yaml`                        |
| `sales complete`                           | File created / changed       | `data/sales/TX-YYYYMMDD-NNNN.json`                            | Shop copy of the sales result and the sending result. Used for reconciliation                    | `kinuya-sales-record-schema`                       |
| `sales complete`                           | File created / changed       | `receipts/receipt-YYYYMMDD-NNNN.txt`                          | Saving of the receipt. Used for reprinting                                                       | `kinuya-receipt-format-schema`                     |
| `sales complete`                           | Start of an external command | `receipt-print`                                               | Requests printing of the saved receipt                                                           | Receipt Printing Command Integration Specification |

## 6. Exit codes, error display, and the user's next action

### 6.1. Decisions at exit

The authoritative source for the values is “Exit codes” in `kinuya-cli-reference`. The exit code of the external print command is not propagated to the whole sales CLI. The following table shows the category of each exit code and the results that the user checks.

| Exit code | Category                                        | Results that the user checks                                                                                  |
| --------- | ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `0`       | Normal exit, continued with a warning           | The result of the operation. It includes print warnings, so the receipt has not necessarily been issued       |
| `1`       | Input error or interruption                     | Correcting or resuming the input. The line items before the checkout request are kept                         |
| `2`       | Inconsistent transaction status                 | The existing transaction and its finalization status. Do not start over with a new transaction first          |
| `3`       | Failure of the headquarters API                 | The connection, authentication, and acceptance result. Do not assert that an unknown result is not registered |
| `4`       | Failure of the settings or the save destination | Recovery of the environment by the developer, and comparison of the saved status                              |

### 6.2. Representative displays and the user's next action

_ASSUMPTION_: The CLI notifies that the checkout is finalized after confirming the acceptance by headquarters and the saving of the sales result. The CLI keeps as awaiting reconciliation transactions that stopped after the checkout request and transactions for which the response from headquarters is missing. The following table shows, for each representative event, the display, and the user's next action and how to confirm recovery.

| Event / condition                                                                | Exit code                                  | Key points of the display                                                          | The user's next action and confirmation of recovery                                                                                                                                                                                                                       |
| -------------------------------------------------------------------------------- | ------------------------------------------ | ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Success in starting a transaction, adding a line item, checking, or canceling    | `0`                                        | Target transaction, result of the operation                                        | Compare with the physical goods, and go on to the next operation                                                                                                                                                                                                          |
| Checkout finalized and printing complete                                         | `0`                                        | Checkout finalized, change, printing complete                                      | Compare the transaction number with the receipt, and hand over the receipt                                                                                                                                                                                                |
| Invalid shop settings                                                            | `4`                                        | Settings file, reason it is invalid                                                | The developer corrects them, and the shop representative checks the conditions of the shop. Do not avoid the problem by deleting the settings                                                                                                                             |
| Authentication settings missing                                                  | `1`                                        | `KINUYA_API_KEY` is not set (the value is not output)                              | The developer sets it, and the original operation is retried                                                                                                                                                                                                              |
| Transaction not started, transaction started twice                               | `2`                                        | Not started, or the existing transaction number                                    | If not started, `sales start`. If started twice, check the existing transaction, and do not cancel it if the checkout is unresolved                                                                                                                                       |
| Transaction record damaged, cancellation requested after finalization            | `2`                                        | Target transaction, reason it cannot continue                                      | The shop representative and the developer compare the acceptance by headquarters with the saved records. Do not initialize by deleting files or with `sales cancel`                                                                                                       |
| Product code not registered, invalid quantity                                    | `1`                                        | Target value, reason for the correction                                            | Correct and add it, and confirm that it was reflected in the line items only once                                                                                                                                                                                         |
| Product master retrieval failed                                                  | `3`                                        | Target product, kind of failure, that nothing was added                            | Check the connection, and if it was rejected, ask the developer to check the permissions. After recovery, add it to the same transaction                                                                                                                                  |
| No line items                                                                    | `2`                                        | Nothing to check out                                                               | Add a product or cancel. Do not count it as a completed sale                                                                                                                                                                                                              |
| Insufficient cash received, invalid input                                        | Not ended, because it is waiting for input | Shortfall, or guidance on the correction                                           | Enter it again in the same dialog. Nothing is sent to headquarters yet                                                                                                                                                                                                    |
| Entry of cash received interrupted                                               | `1`                                        | Checkout not requested, line items kept                                            | Check the line items with `sales total`, and resume the checkout or cancel                                                                                                                                                                                                |
| Sales registration failed                                                        | `3`                                        | Kind of failure, transaction number, whether the acceptance result is unknown      | The shop representative compares the acceptance by headquarters with the shop copy. If it was accepted, recover the same transaction, and send it again only when it is confirmed that it was not accepted. If it cannot be confirmed, put it on hold                     |
| Printing incomplete                                                              | `0` (the checkout is finalized)            | Warning, whether it is not printed or an unknown result, location of the shop copy | Check the paper, and after recovery by the developer, reprint only the saved receipt. Do not send the sale again                                                                                                                                                          |
| Failed to save the transaction session (start)                                   | `4`                                        | That the transaction was not started                                               | No transaction number is issued, and success is not notified either. After recovery by the developer, the shopkeeper on duty confirms “Transaction not started” with `sales total` and redoes `sales start`; recovery is confirmed by the display of a transaction number |
| Failed to save the transaction session (addition, cancellation)                  | `4`                                        | Target transaction, operation that was not reflected                               | The operation is not reflected, and success is not notified either. After recovery by the developer, the shopkeeper on duty checks the line items with `sales total`, and redoes only the operation that was not reflected                                                |
| Failed to save the sale or receipt, failed to end the session after the checkout | `4`                                        | Target path, transaction number, range that could be saved                         | The developer recovers the environment, and the shop representative compares the acceptance by headquarters with the records kept. Do not execute the checkout again                                                                                                      |

## 7. Notes / future issues

The following table shows the impact and interim handling for each undecided open question.

| Open question                                              | Impact and interim handling                                                                                                                                                                                                                                                                                          |
| ---------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The higher-level system of operations has not been created | There is no `kinuya-clis-index` and no system function for the CLI, and `part_of` and `based_on` are not connected. Do not reuse the functional specification of the GUI as the basis                                                                                                                                |
| Authoritative sources for syntax, settings, and records    | `kinuya-cli-reference` and the schemas are fictional reference names that are not bundled                                                                                                                                                                                                                            |
| Contract with headquarters and recovery from failures      | `ifx-api-kinuya-*.yaml` are not bundled. The contract example shows only up to duplicate elimination by transaction ID. Until querying the acceptance and recovery after a save failure are decided, do not automatically send transactions with an unknown result again, and put the acceptance of the path on hold |
| Check of the print path on an actual device                | An unknown print result and double printing have not been checked on an actual device. Until they are checked, limit reprinting to saved receipts                                                                                                                                                                    |
| Candidates for future extensions                           | Do not use the offline synchronization `sales sync`, the continuous scanning `sales scan`, or cashless payment in the current recovery operations                                                                                                                                                                    |
