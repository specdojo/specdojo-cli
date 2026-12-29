---
specdojo:
  id: specdojo:sysd-critical-flows-sample
  type: architecture
  status: draft
  owner: ARC
  rulebook: specdojo:sysd-critical-flows-rulebook
  part_of: []
  based_on: []
  translated_from:
    locale: ja
    source_hash: d2f46332d55f7d9eab41773c407b8ee04de582f77644475eea55e2aa8d8123d9
    date: "2026-12-28"
---

# Kinuya Candy Shop Sales Management System: Critical Flows

## 1. Overview

_ASSUMPTION_: This document covers the same cash sales CLI for learning as the [[specdojo:clis-sample|Sales Management CLI Specification]], and assumes sending to the headquarters sales service, saving the shop copy and the receipt on the terminal, and synchronous printing on a printer connected directly by USB. The normal tablet screen, credit sales, cashless payment, and continuing sales offline are out of scope in this example. The CLI does not resend automatically until the contracts with headquarters for querying acceptance and for duplicate elimination are in place.

- **Scope and out of scope**: In a single shop with one tablet, the shop representative and the family user representative record sales and hand off shopkeeping. The document corresponds to the “Record First” policy of the [[specdojo:prj-overview-sample|Project Overview]], and covers everything from the checkout request to the reconciliation of acceptance, and saving the receipt and recovering printing after finalization. Browsing products, entering line items, and inventory analysis are out of scope.
- **Policy for managing at most five flows**: Getting the boundaries wrong leads to double sales or double billing, so the critical flows are limited to the two in “Critical flow list”. For an additional candidate, decide on merging or replacing, and keep the total to at most five.
- **Where the design index and status terms are defined**: The design index is the [[specdojo:sysd-index-sample|Sales Management CLI System Design Index (SYSD Index)]]. The transaction status specification `kinuya-stsd-sale` is a fictional reference name that is not bundled, and is tracked in SU-01. In this example, “checkout finalized” means the state in which the acceptance by headquarters and the saving of the local sales result have been confirmed. “Awaiting reconciliation” means the state in which it cannot be asserted whether headquarters accepted the sale, or in which the saving of the local sales result has not been completed after acceptance by headquarters. The formal system of statuses is delegated to the status specification.
- **Range of publication and excluded information**: What is published is the design conditions and fictional verification cases, and it does not include actual customer names, purchase histories, outstanding credit balances, or credentials.

## 2. Critical flow list

| ID      | Name                                                          | Accident concern                               | Affected people                                                    | Business impact                                                                                                | Expected effect and reason for selection                                                                                   |
| ------- | ------------------------------------------------------------- | ---------------------------------------------- | ------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| scf-001 | Finalizing the checkout and reconciling the acceptance result | Idempotency, missing response, partial success | Shopkeeper on duty, shop representative (PO), developer (DEV)      | Counting a sale twice or canceling an accepted transaction increases the reconciliation burden at closing time | Keeps one record per transaction. The impact on money and handoff is larger than for browsing                              |
| scf-002 | Saving the receipt and recovering printing after finalization | External command failure, re-execution         | Shopkeeper on duty, shop operations advisor (OPS), developer (DEV) | A print failure is mistaken for a checkout failure and the customer is billed again, or the paper copy is lost | Separates the results of the sale and of printing. Unlike normal display, the result of an external device must be checked |

## 3. Flow details (by ID)

In the diagrams, solid lines show synchronous processing, reads and writes, and requests and responses, and dashed lines show reconciliation after an interruption and follow-up by humans. This example has no asynchronous queue. Subgraphs separate processing inside the system, saving on the terminal, external services / devices, and humans.

### 3.1. scf-001: Finalizing the checkout and reconciling the acceptance result

- **Purpose and trigger**: When the shopkeeper on duty has checked the line items, the amount due, and the amount received and requests the checkout, finalize the sale only once.
- **Range, inputs, and outputs**: The inputs are the transaction number, the line items to finalize, and the amount received. The outputs are the acceptance result by headquarters, the local sales result, and the change with the display that the checkout is finalized, or awaiting reconciliation. Correcting line items and printing are out of scope.

```mermaid
flowchart LR
  subgraph H[Humans]
    U[Shopkeeper on duty]
    O[Shop representative PO]
  end
  subgraph C[Inside the sales management CLI]
    V[Check of checkout input / transaction number]
    S[Registration with headquarters and judging the result]
    Q[Reconciliation of acceptance]
  end
  subgraph L[Files on the terminal]
    T[(Transaction status / same transaction number)]
    D[(Shop copy / acceptance result)]
  end
  subgraph X[External headquarters sales service]
    A[(Acceptance record / transaction number and acceptance ID)]
  end
  U -->|Checkout request| V
  V -->|Save line items and start of sending| T
  T --> S
  S -->|Send with the same transaction number| A
  A -->|Acceptance response| S
  S -->|Save after confirming acceptance| D
  D -->|Display finalized after confirming the save| U
  S -.->|Awaiting reconciliation if the response is missing| Q
  S -.->|Display not accepted and the next operation if rejected or rate limited| U
  O -.->|Decision on comparing acceptance with the shop copy| Q
  Q -->|Query the acceptance status| A
  A -->|Query result| Q
  Q -->|Recover the shop copy if accepted| D
  Q -->|Resume only the same transaction confirmed as not accepted| S
```

- **Persistence points and determination of success**: If the transaction number and the line items to send cannot be saved before sending, headquarters is not called. A transaction for which the start of sending was recorded remains subject to reconciliation even after a restart. The display that the checkout is finalized is allowed only after both the acceptance record at headquarters and the local sales result have been confirmed. For an interruption after the sales result is saved and before it is displayed, the saved result is displayed again, and the sale is not registered with headquarters again.
- **Consistency, idempotency, and re-execution**: Saving at headquarters and saving on the terminal cannot be combined into a single atomic operation, so a partial success is recovered by reconciling by transaction number. After the checkout request, the line items are fixed, except for a correction when headquarters rejects the request for invalid input, and finalization of the same transaction is not run more than once at a time on the terminal. If the transaction was accepted, the record is recovered; sending of the same transaction is resumed only when it is confirmed that it was not accepted. If this cannot be confirmed, awaiting reconciliation is kept. How to implement mutual exclusion and saving is decided in SU-01, and the contract with headquarters and the resend conditions in SU-02.
- **Handling of responses rejected by headquarters**: Treat a 400, 401, 403, or 429 response as not accepted, and do not put it in awaiting reconciliation. Do not finalize the checkout; keep the transaction number and the line items, and display to the shopkeeper on duty that the sale was not accepted and the next operation. The [[specdojo:ifx-api-sample|Headquarters Sales Registration API]] is the authoritative source for the handling of each response.
  - 400 (invalid input): Correct the item that `field` in `details` points to, and then send again.
  - 401 (authentication failure) and 403 (authorization failure): Do not send again; DEV checks the API key (401) or the registration permission of the shop (403).
  - 429 (rate limit): Do not send again automatically. After the number of seconds in `Retry-After` has elapsed, send again with the same transaction number by an operation of the shopkeeper on duty.
- **Failure, retention, compensation, and resumption**: Invalid input is corrected before sending. On a missing response or a save failure, the CLI keeps the line items and the acceptance information, and the shop representative (PO) and the developer (DEV) reconcile them. An accepted sale is not reversed by deleting the transaction file or by a cancellation before finalization. Returns and corrections after finalization are passed to a separate business decision.
- **Acceptance criteria**: `KA-01`: The shopkeeper on duty can tell “finalized” from “awaiting reconciliation”. The peer reviewer (QE) confirms that repeating the operation for the same transaction still results in one sale at headquarters and one shop copy on the terminal, and the shop representative (PO) can decide on the handoff from awaiting reconciliation.

### 3.2. scf-002: Saving the receipt and recovering printing after finalization

- **Purpose and trigger**: Print the copy of the transaction after the checkout is finalized, and make it possible to recover from a failure of printing alone.
- **Range, inputs, and outputs**: The input is the saved sales result, and the outputs are the receipt file and the print result. Resending the sale and redoing the checkout are not included.

```mermaid
flowchart LR
  subgraph L[Files on the terminal]
    D[(Shop copy / transaction number)]
    R[(Receipt / transaction number)]
    B[(Start of attempt / transaction number and attempt identifier)]
    E[(Print result / same attempt identifier)]
  end
  subgraph C[Inside the sales management CLI]
    G[Receipt generation]
    P[Preparation for starting printing]
    K[Verification of the completion report]
  end
  subgraph X[External print command and device]
    A[Print processing / target transaction]
  end
  subgraph H[Humans]
    U[Shopkeeper on duty]
    V[Developer DEV]
  end
  D --> G
  G -->|Save before sending| R
  R --> P
  P -->|Save the start of the attempt before starting| B
  B -->|Start synchronously only after the start is saved| A
  A -->|Report completion and the target transaction| K
  K -->|Save the verified result| E
  E -->|Display checkout finalized and the print result| U
  U -.->|Check the paper and the device| V
  V -.->|Reprint only the saved receipt after recovery| P
```

- **Persistence points and determination of success**: Printing is started after the receipt and the start of the attempt are saved, and the result is saved after it ends. Completion of printing is judged by both a successful end and a completion report for the target transaction.
- **Consistency, idempotency, and re-execution**: The attempt identifier is a record on the calling side, not a key for duplicate elimination in the printer. An interruption that leaves only the start record, an invalid completion report, and a failure to save the result are treated as an unknown result, and nothing is reprinted before the paper is checked.
- **Failure, retention, compensation, and resumption**: If the receipt or the start record cannot be saved, nothing is printed, the sales result is kept, and DEV recovers the storage location. An automatic retry is made only when it is confirmed to be busy before sending as defined in the [[specdojo:ifx-cmd-sample|Receipt Printing Command Integration Specification]]. The limit, the wait, and the constraint on simultaneous starts follow the same contract. For other failures and unknown results, the shopkeeper on duty checks the paper, and DEV carries out the recovery. Paper that has already come out cannot be undone, so a manual reprint, when needed, uses only the saved receipt, and the checkout and registration with headquarters are not executed again.
- **Acceptance criteria**: `KA-02`: The shopkeeper on duty can check that the checkout is finalized even when printing is incomplete, and can check the retained receipt and the next step. QE confirms that recovery after a print failure does not increase the number of sales, and that nothing is reprinted automatically when the result is unknown.

## 4. Observability and operational integration

### 4.1. Detection and responsibilities

The contract for passing the internal `trace_id` to the external headquarters API is not yet in place, and USB printing has nowhere to pass a distributed trace to, so this example does not adopt distributed tracing. Instead, the keys in the table below are used, and the CLI records the flow ID, actor, time, processing result, and stage of the stop. Confirmation of the correlation contract with headquarters is tracked in SU-02, and the method of saving the print attempt record in SU-01. Published logs do not include line items, customer information, or credentials.

| Flow ID | Correlation key and tracking range                                                                                                                                  | Authoritative source of the detection condition and threshold                                                                                            | Implemented behavior                                                                                      | First response by humans and contact for inquiries                                                                              |
| ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| scf-001 | Transaction number → acceptance ID of headquarters → sales result on the terminal. The transaction number is kept even when the acceptance ID has not been obtained | “Finalizing the checkout and reconciling the acceptance result” in this document: even one unknown acceptance, save failure, or duplicate is detected    | Puts the display of finalization and new checkouts on hold, and keeps the records of the same transaction | Shopkeeper on duty → PO reconciles; technical investigation goes from DEV → technical mentor (ARC)                              |
| scf-002 | Transaction number → saved receipt → attempt identifier on the calling side → completion report and check of the paper                                              | “Saving the receipt and recovering printing after finalization” in this document: even one save failure, incomplete print, or unknown result is detected | Keeps the checkout result, and displays a print warning and where the receipt is kept                     | The shopkeeper on duty checks the paper, DEV carries out the recovery, and the shop operations advisor (OPS) checks the handoff |

The detection conditions in the table above are event conditions of this example, and the notification destination outside business hours and the response deadline are undecided. Until SU-03 is resolved, do not treat this as if there were always-on monitoring or unattended recovery.

### 4.2. Handover to management records

| Condition and target                                                                                        | Record type    | Response policy of the person in charge                                                                | Where to report or decide                                                               |
| ----------------------------------------------------------------------------------------------------------- | -------------- | ------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------- |
| Unknown acceptance, duplicate, save failure, incomplete print (both flows)                                  | issue          | DEV reports the transaction number, the stage of the stop, the retained state, and the business impact | The PM connects it to the issue record, and the PO decides on the reconciliation result |
| Contract with headquarters, recovery procedures, and notification conditions not yet in place (SU-01 to 03) | risk           | The PM records the impact on acceptance, and OPS / ARC present proposals to complete them              | The PO decides whether to put operation on hold or adopt an alternative procedure       |
| Additional changes to automatic resending or the printing method (both flows)                               | change-request | ARC / DEV present the conditions, the cost, and the impact on verification                             | The PM reflects it in the plan, and the PO decides whether to adopt it                  |
| Conclusions on reconciliation, holds on operation, and whether to publish (both flows)                      | decision       | The PM saves the PO's conclusion, its basis, and the target differences                                | `KIN-DEC-01` (checkout), `KIN-DEC-02` (printing and publication)                        |

## 5. Links to related documents

### 5.1. Authoritative sources and impact of changes

None of the fictional reference names are bundled, and they are not shown as an existing implementation or automated tests. The following table maps each flow to the references for its implementation and settings, the contracts to revise on a change, and the operation documents.

| Flow ID | Unique reference to the implementation and settings                                                                                                                                                                                                                                                     | Contracts, schemas, generated files, CLI, and compatibility at a change                                                                                                                                                                                                         | Navigation links to operations and decisions                    |
| ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| scf-001 | Saving of the checkout in the [[specdojo:sysd-index-sample\|System Design Index]] (the method of mutual exclusion is in SU-01), finalized and awaiting reconciliation in `kinuya-stsd-sale`, acceptance in the [[specdojo:ifx-api-sample\|Headquarters Sales Registration API]] (the query is in SU-02) | `kinuya-session-schema` and `kinuya-sales-record-schema`, the shop copy, and the finalized and stopped displays in the [[specdojo:clis-sample\|Sales Management CLI Specification]]. Reconciliation of old shop copies and resumption of unresolved transactions are maintained | `kinuya-opr-sale-reconciliation`, SU-01 / 02 / 03, `KIN-DEC-01` |
| scf-002 | `execution` and `error_handling` in the [[specdojo:ifx-cmd-sample\|Receipt Printing Command Integration Specification]]; the method of saving the print attempt record on the calling side is in SU-01                                                                                                  | `kinuya-receipt-format-schema`, generated receipts, and the print warning of the CLI. Reprinting of existing receipts and the judgment of old attempts with only a start record are maintained                                                                                  | `kinuya-opr-reprint`, SU-01 / 03, `KIN-DEC-02`                  |

### 5.2. Handover to verification

The verification IDs in the following table are manual scenarios defined within this example, not evidence of execution. QE prepares the acceptance and print destinations for testing together with DEV, and carries out the scenarios only with fictional transactions. The internal boundaries of saving and display, and the boundaries with the external contracts for headquarters and printing, are separated by the categories of the contract list. Deciding the automated test files, commands, and schema checks is passed to SU-02, and the CLI, which is not bundled, is not treated as executable. Reproduce the target conditions of each row; it passes if the expected results are observed, and fails if it falls under the failure judgment.

| Verification ID / flow / acceptance criterion ID | Existing place to check and how to execute                                                                                                               | Target condition                                                                                                              | Expected result and judgment of failure                                                                                                                                                                                                                                                         | Check status and where gaps are resolved                                                                                                                                                                        |
| ------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| kinuya-cf-01 / scf-001 / KA-01                   | Manual scenario in this table: request the same transaction again after a normal checkout, and compare headquarters with the terminal                    | Repetition of the same transaction number, simultaneous finalization requests                                                 | Pass with one sale and one shop copy. Double registration, or a resend with changed line items, is a fail                                                                                                                                                                                       | Not done. It exists only in this table, and there is no automated test. Simultaneous finalization requests cannot be covered because the method of mutual exclusion is undecided, so SU-01; automation is SU-02 |
| kinuya-cf-02 / scf-001 / KA-01                   | Manual scenario in this table: make the response go missing at the headquarters for testing, and the PO / DEV reconcile                                  | Prepare accepted / not accepted / cannot be confirmed separately                                                              | Pass when an accepted transaction only recovers the shop copy, a transaction not accepted resumes as the same transaction, and one that cannot be confirmed is put on hold. A resend or cancellation before reconciliation, or replacement with a new transaction, is a fail                    | Not done. There is no contract for querying acceptance, and the cases that distinguish accepted from not accepted cannot be carried out, so SU-02                                                               |
| kinuya-cf-03 / scf-001 / KA-01                   | Manual scenario in this table: inject a write failure or a stop at each save point, and restart                                                          | Saving before sending, saving the shop copy after acceptance by headquarters, after the shop copy is saved and before display | Pass when a save failure before sending makes zero calls to headquarters, one after acceptance is awaiting reconciliation, and a saved result is only displayed again. Finalizing ahead of saving, losing the retained state, or registering again is a fail                                    | Not done. The storage structure is undecided and the save points to inject into cannot be identified, so SU-01                                                                                                  |
| kinuya-cf-04 / scf-002 / KA-02                   | Manual scenario in this table: switch the end, diagnostics, and report of the print destination for testing, and the shopkeeper on duty checks the paper | Busy before sending / failure after sending / timeout / missing report or mismatched target                                   | Pass when only busy is retried a finite number of times within the contract, the others give a warning and are not reprinted until the paper is checked, and the number of sales does not change. Exceeding the limit in the contract, or automatically reprinting an unknown result, is a fail | Not done. There is no print destination for testing and no check on an actual device, so SU-02                                                                                                                  |
| kinuya-cf-05 / scf-002 / KA-02                   | Manual scenario in this table: inject a save failure and an interruption after printing, and recover from the retained records                           | Failure to save the receipt or the start of the attempt, interruption after starting and before saving the result             | Pass when a save failure starts printing zero times, a start record alone is an unknown result, and recovery uses only the saved receipt. Canceling the checkout, resending to headquarters, or judging it as printed without a check is a fail                                                 | Not done. Whether the start record survives an interruption is undecided, so SU-01                                                                                                                              |

### 5.3. Unresolved matters and follow-up work

SU is a tracking ID within this document, not a registered issue or a task of the schedule. The PM moves each item to the plan and management records by its decision timing, and brings the actual ID back to this table.

| ID / target              | Unmet item, dependency, and impact on the schedule                                                                                                                                                              | Impact on acceptance and operation                                                                                                            | Interim handling                                                                                                                                                                          | Unit of work and order of dependency                                                                                                                                                            | Done criteria, decision timing, and where it is registered                                                                                                                                                                          |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| SU-01 / scf-001, scf-002 | The status specification, storage structure, and method of mutual exclusion are not bundled. The start of implementation waits for the authoritative sources to be connected                                    | The implementation input and whether the start record survives an interruption are undecided, so acceptance of the save points cannot be done | Do not start implementation, and leave the cases of simultaneous finalization requests and save point injection as not done                                                               | ARC / DEV prepare the authoritative sources not bundled in “Authoritative sources and impact of changes” → QE compares the cases for the boundaries, the terms, and before and after saving     | Before implementation starts, the authoritative sources are connected, and preventing double finalization and recovering from an interrupted save can be explained. The PM plans the issue and the dependent work                   |
| SU-02 / scf-001, scf-002 | The contract with headquarters and the automated tests and check commands are not yet in place. Acceptance of checkout and printing waits for the contract and the verification to be prepared                  | Acceptance of checkout is put on hold, and printing also does not go on to acceptance while it is unverified on an actual device              | Do not resend automatically, and keep transactions with an unknown acceptance as awaiting reconciliation                                                                                  | SU-01 → ARC / DEV define the contracts for acceptance, query, duplicate elimination, and correlation → QE carries out all internal and external integration tests in “Handover to verification” | Before acceptance of checkout and printing, the results of KA-01 / 02 and the check commands are traceable, and the PO decides whether to adopt them. The PM records it as a risk, and the verification gaps as issues              |
| SU-03 / scf-001, scf-002 | The reconciliation and reprinting OPRs, the notification destination, and the response deadline are not yet in place. The start of operation waits for the procedures and notification conditions to be created | Recovery at a shift change and the start of operation are put on hold                                                                         | Do not treat this as if there were always-on monitoring or unattended recovery; handle it with the check of the paper by the shopkeeper on duty and the reconciliation decision by the PO | Results of SU-01 / 02 → OPS / DEV create the two OPRs and the notification conditions → the family user representative and QE check the handoff from the retained records                       | Before the start of operation, the contact for inquiries, the check of the paper, and the condition to resume can be reached, and the PO decides whether operation is possible. The PM records the risk / any change-request needed |
