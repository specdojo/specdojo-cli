---
specdojo:
  id: specdojo:sysd-head-office-product-lookup-sample
  type: architecture
  status: draft
  rulebook: specdojo:sysd-rulebook
  part_of:
    - specdojo:sysd-head-office-sample
  based_on:
    - specdojo:clis-sample
    - specdojo:ifx-index-sample
    - specdojo:sysd-cross-cutting-policy-sample
  translated_from:
    locale: ja
    source_hash: 47e6474cca1317f422520fb30052f942e161d77bef191c5a5a6dafe812d8a8be
    date: "2026-12-29"
---

# Kinuya Candy Shop Integration with Headquarters: Product Lookup Design

This document defines the method of retrieving the product name, sales unit price, and tax category from the product master of headquarters when the shopkeeper on duty adds a product to the line items.

## 1. Purpose and scope of application

This design lets the shopkeeper on duty make correct line items without remembering unit prices, and leaves no line item with an unknown amount even if the lookup fails. The scope is from when `sales add` receives the product code and quantity until it saves the line item or stops without adding it. The developer uses this document for decisions on implementation and settings, the peer reviewer for the expected results of tests, and the shop operations advisor for checking the handoff when a lookup stops.

Follow the [[specdojo:sysd-head-office-sample|Common Design of the Integration with Headquarters]] for the policy and structure common to communication with headquarters, the [[specdojo:sysd-cross-cutting-policy-sample|Cross-Cutting Policy for Sales Processing]] for the required and prohibited rules, and the [[specdojo:clis-sample|Sales Management CLI Specification]] for display and operation. Updating the product master, sales registration, and calculating the total and tax amount are out of scope.

The current design covers only looking up products one at a time. The continuous scanning `sales scan` is a future candidate and is not included in this design. The premises of the paths and reference names in code notation are the same as in the common design.

## 2. Design policy and rationale for adoption

| Policy                                               | Rationale for adoption and premises                                                                                                                                                               | Alternative not adopted, and the condition for revisiting it                                                                                                                                                                  |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Look up at headquarters each time a product is added | The authoritative source of unit prices is at headquarters, and no old unit prices remain on the terminal. This matches the premise that sales are not recorded while communication is impossible | Copying the product master to the terminal. Unit prices would differ because of delayed updates. Revisit this when offline sales are brought into scope                                                                       |
| Save the line item after checking the response       | On failure there is no line item to cancel, and the shopkeeper on duty can continue with the same transaction                                                                                     | Saving only the product code first and filling in the unit price later. Line items without a unit price would get mixed into the total, and cleanup would be needed after an interruption                                     |
| Retry automatically only for lookup                  | Lookup does not change the records of headquarters, and the line item has not been saved yet, so repeating it does not duplicate the result                                                       | The shopkeeper on duty entering it again every time. The visitor would be kept waiting even for a temporary disconnection. Withdraw the permission if the contract changes so that lookup changes the records of headquarters |

## 3. Division of responsibilities and boundaries

| Component                         | Responsibility                                                                                                         | Outside the responsibility                                                                           | SSOT to refer to                                                                                                                         |
| --------------------------------- | ---------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Sales processing                  | In adding a line item, checks the input, asks for the lookup, and adds only the retrieved product and saves it         | Deciding on retry, interpreting HTTP responses                                                       | `src/sales/`, `schemas/session.schema.json`                                                                                              |
| Headquarters connection component | Sends, judges timeouts, and retries, and returns the result as one of “retrieved, not registered, failed”              | Saving line items, displaying to the shopkeeper on duty                                              | `src/infra/head-office.ts`, `scp-TIM-001`, `scp-RET-001`                                                                                 |
| Product API of headquarters       | Returns the product name, sales unit price, and tax category for the product code                                      | Managing quantities and transactions                                                                 | `contracts/products.openapi.yaml`                                                                                                        |
| Shopkeeper on duty                | Compares the result with the actual item, and corrects the product code                                                | Entering the unit price by hand, because an amount that differs from the product master would remain | “Flow of operation” in the [[specdojo:clis-sample\|Sales Management CLI Specification]]                                                  |
| Developer                         | Investigates and recovers from rejections of authentication or permission and responses that do not match the contract | Correcting the product master of headquarters                                                        | “Product master lookup at headquarters” in the [[specdojo:ifx-index-sample\|External System Interface List of the Sales Management CLI]] |

## 4. Overall structure and main flows

```mermaid
sequenceDiagram
  participant U as Shopkeeper on duty
  participant S as Sales processing
  participant A as Headquarters connection component
  participant P as Product API of headquarters
  participant F as Transaction record
  U->>S: Product code and quantity
  S->>S: Check the input and the transaction status
  S->>A: Ask to look up the product code
  loop During temporary failures, up to the limit
    A->>P: Product code
    P-->>A: Product information or failure
  end
  A-->>S: Retrieved, not registered, or failed
  alt Retrieved
    S->>F: Add the line item and save
    S-->>U: Product name, unit price, quantity
  else Not registered or failed
    S-->>U: Reason, and that nothing was added
  end
```

- **Point of persistence**: The only one is saving to the transaction record `.session/current-tx.json`. Save with a single rewrite, so that even after an interruption either the previous line items or the line items after the addition remain.
- **Condition for success**: Display that the addition succeeded after saving has finished. Retrieval alone is not a success.
- **Relation to the critical flows**: This flow does not change the records of headquarters and needs no compensation, so it is not moved out to the critical flows. [[specdojo:sysd-critical-flows-sample|Sales Management System: Critical Flows]] covers the order and reconciliation after the checkout request.

## 5. Settings and interfaces

The following table shows the correspondence between the settings and contract that lookup uses and their authoritative sources. Values are placed in the authoritative sources, and are not copied into this document.

| Item                                                           | Meaning                                                                                      | Authoritative source                                     | Resolution order and validation conditions                                                                                                              |
| -------------------------------------------------------------- | -------------------------------------------------------------------------------------------- | -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Connection destination                                         | The address of headquarters to which the lookup is sent                                      | `config/store-config.yaml`, `kinuya-store-config-schema` | What is specified in the shop settings, then the default value in the schema (`scp-CFG-001`). If the content is invalid, stop before the lookup         |
| `KINUYA_API_KEY`                                               | Authentication value for headquarters                                                        | “Authentication settings” in `kinuya-cli-reference`      | Accepted only from the environment variable. If it is not set, stop before the lookup                                                                   |
| `products.timeout_ms`                                          | Limit of waiting for the response in one lookup (milliseconds)                               | `kinuya-execution-policy`                                | Counted anew each time a lookup is sent. If it is not a positive integer, stop at startup                                                               |
| `products.retry.max_attempts`, `products.retry.max_backoff_ms` | Number of lookups including the first, and the limit of the wait before the next one is sent | `kinuya-execution-policy`                                | The number is 1 or more, and the wait is 0 or more. These 2 and `products.timeout_ms` determine the limit of the time that the shopkeeper on duty waits |
| Request and response of the lookup                             | Passes the product code, and obtains the product name, sales unit price, and tax category    | `contracts/products.openapi.yaml`                        | Treat a response that lacks any of the 3 items as a failure. Ignore unknown items, so that adding items at headquarters does not cause a stop           |

The I/F specification of the lookup, `ifx-api-kinuya-products.yaml` (not created), holds the route to this contract and the division of responsibilities.

## 6. Failure, re-execution, and security

No failure adds a line item, and the transaction and the previous line items are kept. The following table shows the correspondence between each failure, whether it is retried automatically, the condition under which the lookup can be redone, and the event and exit code in “Representative displays and the user's next action” of the [[specdojo:clis-sample|Sales Management CLI Specification]].

| Failure                                                              | Automatic retry | Condition for redoing                                                                                                                                                                                               | CLI specification event (exit code)                                   |
| -------------------------------------------------------------------- | --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| Invalid shop settings, or the authentication value is not set        | No (not sent)   | The developer has corrected the settings                                                                                                                                                                            | Invalid shop settings (`4`), Authentication settings missing (`1`)    |
| The transaction is not started, or the transaction record is damaged | No (not sent)   | For not started, `sales start` has been executed. For damaged, the shop representative and the developer have compared the acceptance by headquarters with the saved records and recovered                          | Transaction not started, Transaction record damaged (`2`)             |
| The form of the product code or quantity is invalid                  | No (not sent)   | The shopkeeper on duty has corrected the input                                                                                                                                                                      | Product code not registered, invalid quantity (`1`)                   |
| The product is not registered                                        | No              | The shopkeeper on duty has corrected the code. Display this separately from a connection failure                                                                                                                    | Product code not registered, invalid quantity (`1`)                   |
| Temporary connection failure or timeout                              | Up to the limit | After stopping at the limit, the connection has been restored                                                                                                                                                       | Product master retrieval failed (`3`)                                 |
| Rejection of authentication or authorization                         | No              | The developer has corrected the authentication settings or the permissions at headquarters                                                                                                                          | Product master retrieval failed (`3`)                                 |
| Other responses, and responses that do not match the contract        | No              | The developer has confirmed that the mismatch between the response and the contract, or the failure at headquarters, has been resolved                                                                              | Product master retrieval failed (`3`)                                 |
| Failure to save the line item                                        | No              | The developer has repaired the storage location, and the shopkeeper on duty has confirmed with `sales total` that the item was not reflected. Entering it again without confirming could add the same product twice | Failed to save the transaction session (addition, cancellation) (`4`) |

- Do not use a response that arrives late after a timeout, so that it is not mistaken for the response to the next lookup.
- Send only the product code to headquarters, and do not send the transaction number, the quantity, or information on the purchaser.
- Follow `scp-SEC-001` for the confidentiality of the authentication value, and `scp-LOG-001` for what is left in logs. For investigating failures, leave the transaction number, the product code, the kind of failure, and the number of lookups.
- Use only the permission to refer to the product master for lookup, and do not request permission to update it.

## 7. Verification viewpoints and related documents

This section checks that a lookup failure does not affect the line items, and that retry stays within the allowed range. If all the expected results in the following table are met, the implementation is regarded as conforming to this design. Headquarters is replaced with mock responses.

| Design constraint                               | Method and steps                                                                                                                                                                                       | Expected result                                                                                                  | Corresponding rule, specification, or requirement                                                                        |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| Add only retrieved products to the line items   | In the unit test `tests/internal/cli/sales.test.ts`, return retrieved, not registered, and failed in turn                                                                                              | One line item is added only when retrieved. For not registered and failed, the previous line items do not change | “Product code not registered” and “Product master retrieval failed” of the CLI specification, `BAC-03`                   |
| Retry only temporary failures, up to the limit  | In the integration test `tests/internal/infra/head-office.test.ts`, return consecutive timeouts, a success after one disconnection, and a rejection of authentication, and count the requests received | In order: a stop at the number of the limit, retrieval at the second request, and a stop after one request       | `scp-RET-001`, `scp-TIM-001`                                                                                             |
| Do not use late responses                       | In the same integration test, after a timeout, return the first response late with a different unit price                                                                                              | Only the unit price of the second response is returned                                                           | `scp-TIM-001`                                                                                                            |
| Refuse responses that do not match the contract | In the same integration test, return a response without a tax category, and a response with an unknown item added                                                                                      | The former is failed, and the latter is retrieved                                                                | “Product master lookup at headquarters” in the external system interface list, `scp-ERR-001`                             |
| Do not display a save failure as a success      | In the unit test `tests/internal/storage/recovery.test.ts`, refuse writing to the storage location                                                                                                     | Success is not displayed, and the previous line items can be read again                                          | “Failed to save the transaction session (addition, cancellation)” of the CLI specification, `scp-ERR-001`                |
| Find invalid settings before the lookup         | Give invalid shop settings to `npm run validate:config`, and then execute `sales add` without an authentication value                                                                                  | Both stop, and the mock headquarters received 0 requests                                                         | `scp-CFG-001`, `scp-SEC-001`                                                                                             |
| Limit the information sent to the product code  | In a review, read the request items in `contracts/products.openapi.yaml`                                                                                                                               | There are no items other than the product code                                                                   | “Failure, re-execution, and security” of this document (a constraint set by this document; no corresponding requirement) |

The authoritative source of `BAC-03` is the [[specdojo:bac-sample|Business Acceptance Criteria for Cash Sales]].

- Entry point to the whole: [[specdojo:sysd-index-sample|Sales Management CLI System Design Index (SYSD Index)]]
- Contracts of the CLI and the stages that check them: the request and response of retrieving the product master in the [[specdojo:cbt-contracts-sample|Sales Management CLI Contract List]]
- Test design and operation: `kinuya-test-index`, `kinuya-opd-monitoring` (neither of them created)
- Operations procedure (OPR): (none). The handoff when a lookup stops follows the CLI specification

## 8. Unresolved matters

| Open question                                                                              | Impact                                                                                                                                                                                                             | Handling for the time being, and the condition for resolving it                                                                                                                               |
| ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| _UNDECIDED_: The values of the wait time, the number of retries, and the limit of the wait | The limit of the time that the shopkeeper on duty waits is not determined, and the expected value of the test for the number of the limit cannot be set                                                            | Do not implement with provisional values. When the values are decided in `Q-K1` of the cross-cutting policy, place them in `kinuya-execution-policy`, and run the test that reaches the limit |
| _TODO_: Creating the contract of product lookup, `contracts/products.openapi.yaml`         | The responses that distinguish not registered from a rejection of authentication, and whether there is a permission only for reference, are not determined, and checks connected to headquarters cannot be started | Proceed as far as the tests with mock responses. When the contract has been agreed on with headquarters, add the correspondence with the kinds of failures to the integration tests           |
