---
specdojo:
  id: specdojo:sysd-cross-cutting-policy-sample
  type: architecture
  status: draft
  rulebook: specdojo:sysd-cross-cutting-policy-rulebook
  part_of:
    - specdojo:sysd-index-sample
  translated_from:
    locale: ja
    source_hash: 0f285eff19156b9070ba69e9e03240c979fcc56c2415e4cd8d2e6aba6da9045b
    date: "2026-12-29"
---

# Kinuya Candy Shop: Cross-Cutting Policy for Sales Processing

## 1. Overview (scope of application and order of priority)

This document sets the constraints common to sales processing, so that the shop representative and the family user representative can hand off shopkeeping without mistaking the finalization status of a checkout, even after a communication or print failure. For the “Record First” policy of the [[specdojo:prj-overview-sample|Project Overview]], it contributes by preventing double registration and by recovering from saved records. It does not set rules for reducing stockouts or for purchasing decisions.

The rules apply to the CLI for cash sales in a single shop, local saving of transactions, product lookup and sales registration at headquarters, and the external receipt print command. For the operation and display of sales, see the [[specdojo:clis-sample|Sales Management CLI Specification]]. The following table shows, for each out-of-scope area, the reason and the alternative.

| Out-of-scope area       | Reason in the structure                                                           | Alternative, or reason why none is needed                                                                                        |
| ----------------------- | --------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Credit management       | This CLI handles only cash sales                                                  | Another function of the sales management system handles it                                                                       |
| Cashless payment        | This CLI handles only cash sales                                                  | None is needed, because there is no such payment to handle                                                                       |
| Multiple shops          | It is used in a single shop with one tablet                                       | None is needed, because consistency between shops does not arise                                                                 |
| Unattended checkout     | The shopkeeper on duty operates the checkout                                      | None is needed, because there is no unattended path                                                                              |
| Offline synchronization | The checkout is finalized after the acceptance by headquarters is confirmed       | A checkout without a response is put on hold as awaiting reconciliation, and is reconciled with scp-IDM-001                      |
| RDBMS transactions      | Transactions are saved to files, and are not finalized together with headquarters | Inconsistency between the files and the acceptance by headquarters is in scope, and is reconciled and recovered with scp-IDM-001 |

_ASSUMPTION_: This document is a design example of a CLI for learning that the shopkeeper on duty operates on one tablet, and it is an operation example separate from the tablet screen for normal use. The reference names of contracts, settings, and plans written as code in the body are fictional authoritative sources that are not bundled, and do not indicate approval for actual operation or that they are implemented. Values, syntax, and structures are left to those authoritative sources and the existing integration specifications, and this document sets the decisions on stopping, retention, and reconciliation.

On a conflict, decide in the order of protecting personal information, saving the checkout and acceptance statuses, the possibility of recovery, and processing speed. Do not make successful printing a premise of finalizing the checkout. Do not reinterpret an unknown result as success or as not accepted.

### 1.1. Decisions for which this document is used

The following table shows, for each role, the decisions made on the basis of the rules in this document.

| Role and person in charge       | Decisions based on this document                                                                                         |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| ARC, technical mentor           | Changes to the boundaries of external integration and saving, and organizing the impact of whether to allow an exception |
| DEV, developer                  | How to build the implementation, settings, and record contracts, and how to reconcile intermediate states                |
| QE, peer reviewer               | The expected results to set in tests of double acceptance, timeouts, and save failures                                   |
| OPS, shop operations advisor    | Reconciliation at a shift change, failure contact, and handling of saved records                                         |
| PO, shop representative (human) | The business decision on whether to put a checkout on hold or finalize it, and whether to start operation                |

## 2. Rule list (ID / category / summary / requirement level)

| Rule ID     | Category      | Summary                                                                            | Level    | Owner     |
| ----------- | ------------- | ---------------------------------------------------------------------------------- | -------- | --------- |
| scp-ERR-001 | Error         | Distinguish checkout not executed, not accepted, unknown result, and print warning | MUST     | DEV       |
| scp-IDM-001 | Idempotency   | Reconcile the acceptance result of the same transaction before resending           | MUST     | ARC / DEV |
| scp-TIM-001 | Timeout       | Decide the time limit and the cut-off boundary for each integration                | MUST     | DEV / OPS |
| scp-RET-001 | Retry         | Retry only failures without side effects, within the limit                         | MUST     | ARC       |
| scp-LOG-001 | Logging       | Separate diagnostics from checkout audit, and do not save secrets                  | MUST     | OPS       |
| scp-TRC-001 | Tracing       | Trace acceptance, saving, and printing from the transaction                        | MUST     | DEV       |
| scp-SEC-001 | Security      | Output or persist authentication values                                            | MUST NOT | DEV / OPS |
| scp-CFG-001 | Configuration | Resolve shop conditions and authentication settings separately                     | MUST     | DEV       |
| scp-MOD-001 | Module        | Separate the responsibilities of finalizing the checkout and printing              | MUST     | ARC       |

### 2.1. Order and timing of the conformance check

This example is a completed example in which the design is done and the implementation has not been checked, and the following table is input to the verification plan. It is not evidence that anything has been carried out. The PM (developer) connects the actual IDs of the work when the fictional plan `kinuya-sales-schedule` is prepared.

The following table maps each check group, whose rules are checked together, to its Rule IDs and the timing of the check.

| Check group                | Rule ID                            | Current state                            | Dependency and when to check                                 |
| -------------------------- | ---------------------------------- | ---------------------------------------- | ------------------------------------------------------------ |
| K1 Settings and boundaries | CFG-001, MOD-001, SEC-001          | Rule defined, implementation not checked | Check after Q-K1 / Q-K3 are in place and before starting     |
| K2 Acceptance and recovery | ERR-001, IDM-001, TIM-001, RET-001 | Rule defined, implementation not checked | After K1, before acceptance of the communication integration |
| K3 Handoff                 | LOG-001, TRC-001                   | Rule defined, implementation not checked | After K2, before acceptance of the shift change              |

Add `scp-` to the shortened Rule IDs. Do not pass K2 while the shop conditions, the acceptance contract, and the time limits are undecided. In each group, QE checks that all target cases satisfy the expected results, and records a mismatch as an issue and what has not been carried out as not checked.

## 3. Details of each rule (by ID)

### 3.1. scp-ERR-001: Failure classification and the user's next step

- **Rule (MUST)**: Separate a failure before the checkout request as not executed, a response after the request in which headquarters explicitly rejected it with 400, 401, 403, or 429 as not accepted, a missing response after the request, or a 500 response that does not show whether the sale was accepted, as an unknown result, and a print failure after finalization as a warning. Do not treat what was not accepted as awaiting reconciliation, and follow the Headquarters Sales Registration API for the next step for each response. The CLI notifies that the checkout is finalized only after it has confirmed the acceptance by headquarters and the saving of the local sales result. In every class, the CLI displays the target transaction, the retained records, and what to check next.
- **Rationale**: To keep the shopkeeper on duty from registering the same sale again, or from canceling the checkout because of a print failure.
- **Scope**: Adding line items, the checkout request, local saving, and printing.
- **Enforcement (verification)**: In K2, confirm that a failure before sending keeps the line items, a rejection response is displayed as not accepted and keeps the line items (the checkout is not finalized), no response or a 500 response after sending is awaiting reconciliation, and a print failure keeps the checkout. Compare the exit codes with the fictional authoritative source `kinuya-cli-reference`.
- **Exception**: None. If the cause cannot be classified, the shopkeeper on duty puts the checkout on hold and passes it to the shop representative.
- **References**: “Representative displays and the user's next action” in the [[specdojo:clis-sample|Sales Management CLI Specification]], the [[specdojo:ifx-api-sample|Headquarters Sales Registration API]], and the fictional authoritative source `kinuya-cli-reference`.

### 3.2. scp-IDM-001: Reconciliation of acceptance and the save boundary

- **Rule (MUST)**: Before resending a sales registration, compare the acceptance by headquarters with the local record by the original transaction number. If the sale was accepted, recover the record; resume with the same transaction only when it is confirmed that it was not accepted. If reconciliation is not possible, put it on hold. Do not reset a transaction that was accepted or whose result is unknown by deleting files or by using a new transaction number.
- **Rationale**: To prevent a double checkout after a communication interruption, and the cancellation of an accepted sale.
- **Scope**: Sales registration at headquarters, missing responses, and recovery after a save failure.
- **Enforcement (verification)**: In K2, enter “accepted by headquarters with a missing response”, “not accepted”, “reconciliation not possible”, and “save failure and restart after acceptance”, and confirm that they lead to recovering the record, resuming with the same transaction, a hold, and awaiting reconciliation of the original transaction, respectively. A damaged or partial save does not produce a success notification or a new transaction.
- **Exception**: Even if the contract guarantees duplicate elimination, do not add automatic resending before the acceptance of this document. A change requires a decision by the shop representative.
- **References**: The [[specdojo:ifx-api-sample|Headquarters Sales Registration API]], and the fictional authoritative sources `kinuya-sales-record-schema` and `kinuya-opr-recovery`.

### 3.3. scp-TIM-001: Timeouts of integrations

- **Rule (MUST)**: Apply the time limits of the execution settings to product lookup and sales registration, and that of the print integration specification to printing, and stop waiting on a timeout. Terminate the child process of printing and its descendants, and do not adopt incomplete standard output as a successful result. Do not restart while termination cannot be confirmed, and do not assert that a timed-out sales registration was not accepted.
- **Rationale**: To avoid occupying the operation indefinitely, and to avoid overlapping with external processing that completes late.
- **Scope**: HTTP integration with headquarters, and `receipt-print`.
- **Enforcement (verification)**: In K2, inject the moment just before the limit of each attempt, reaching the limit, and an inability to terminate. A normal response just before the limit is adopted. On reaching the limit, for a lookup no line item is added, for a checkout it is awaiting reconciliation, and for printing the checkout and the receipt copy are kept and the print status is unknown. Even if printing completes late, do not restart automatically, and pass it to a check of the paper.
- **Exception**: None. The limits of the integration with headquarters (Q-K1) and confirming on an actual device that printing stops (Q-K3) are not exceptions but holds on acceptance, and are tracked in “Pending decisions and impact on follow-up work”.
- **References**: `products.timeout_ms` and `sales.timeout_ms` (milliseconds, per attempt) in the fictional authoritative source `kinuya-execution-policy`. For the limit of printing and what is terminated, `execution.timeout_seconds` (seconds) and `error_handling.timeout_action` in the [[specdojo:ifx-cmd-sample|Receipt Printing Command Integration Specification]] are authoritative.

### 3.4. scp-RET-001: Range in which retry is allowed

- **Rule (MUST)**: Retry automatically only temporary connection failures and timeouts of product lookup, and failures that the print integration specification identifies as temporarily busy before sending, within the limits of attempts and waits in each authoritative source. The premise is that no line item has been added for a lookup, and that nothing has been sent for printing, and the same request is used. Do not apply automatic retry to a rejection of authentication or permission, invalid input, checkout registration, or an unknown print result. Do not fall back to another shop or another registration destination.
- **Rationale**: To achieve both the recovery of read processing and the prevention of duplicate side effects.
- **Scope**: Product lookup, sales registration at headquarters, and printing.
- **Enforcement (verification)**: In K2, inject a temporary failure, a rejection of authentication or permission, reaching the limit, and a generic print failure. Confirm that only the allowed conditions are retried within the limit, that at the limit of a lookup no line item is added, and that at the limit of printing there is a warning and the receipt copy is kept. Even with the same print exit code, do not restart printing if it cannot be identified as busy before sending. Also confirm that checkout registration and an unknown print result go on to manual reconciliation.
- **Exception**: An unregistered product is not classified as a connection failure. The shopkeeper on duty corrects the code.
- **References**: For lookup, `products.retry.max_attempts` (including the first attempt) and `products.retry.max_backoff_ms` (the limit of one wait, in milliseconds) in the fictional authoritative source `kinuya-execution-policy`; the values are decided in Q-K1. For printing, follow the failure classification and `on_categories`, `max_attempts`, and `backoff` of `error_handling.retry` in the [[specdojo:ifx-cmd-sample|Receipt Printing Command Integration Specification]]; the notes in the same section are authoritative for how attempts are counted, including the first one, and for the number of seconds to wait.

### 3.5. scp-LOG-001: Diagnostics and audit

- **Rule (MUST)**: Distinguish the diagnostics of connection and process failures from the audit of the start, acceptance, saving, and recovery decisions of transactions. Do not save authentication values, customer names, or raw communication content in diagnostic logs. The CLI notifies the shopkeeper on duty who started it of checkouts on hold, receipts not printed, and records that could not be saved, and leaves unresolved transactions among the items to check at a shift change.
- **Rationale**: To help reconciliation at a shift change, and to keep personal information from spreading through failure investigation.
- **Scope**: CLI logs, sales results, and reconciliation records. The future credit ledger is not included.
- **Enforcement (verification)**: In K3, confirm that a value that imitates an authentication value is not recorded, that the executing party, time, transaction, and processing result can be traced, and that there is a warning when saving is not possible. Demonstrate that the shopkeeper on duty can detect an unresolved transaction and pass it to the shop representative. The retention period, the viewing range, and the interval of regular checks are accepted after Q-K2 is resolved.
- **Exception**: Do not save raw secrets even for the purpose of investigation.
- **References**: The fictional authoritative sources `kinuya-audit-record-schema` and `kinuya-opd-monitoring`.

### 3.6. scp-TRC-001: Correlation of transactions and external processing

- **Rule (MUST)**: Trace the acceptance by headquarters, the local shop copy, and the request and result of printing from the same transaction number. Distinguish print attempts from the original sale, and even if the external side has no common trace, relate the start and end of printing recorded on the parent process side to the transaction.
- **Rationale**: To keep the next shopkeeper from confusing checkouts on hold with receipts that have not been printed.
- **Scope**: Reconciliation records of checkout, saving, printing, and reprinting.
- **Enforcement (verification)**: In K3, trace two different transactions and a print retry of the same transaction, and confirm that only the target receipt copy is reached, without executing the acceptance of the sale again.
- **Exception**: The actual paper on the printing side is not asserted from the records alone; the shopkeeper on duty checks it.
- **References**: The fictional authoritative source `kinuya-audit-record-schema`, and the handoff of results in “Flow of operation” in the [[specdojo:clis-sample|Sales Management CLI Specification]].

### 3.7. scp-SEC-001: Confidentiality of credentials

- **Rule (MUST NOT)**: Output or save the value of `KINUYA_API_KEY` in startup arguments, screens, logs, shop copies, or shop settings, or pass it to the print command, which needs no authentication.
- **Rationale**: To prevent the authentication for headquarters from leaking through shared copies or error reports.
- **Scope**: Starting the integration with headquarters, failure displays, saved records, and the permission boundary of the print adapter.
- **Enforcement (verification)**: In K1, confirm that, when authentication is not set, the CLI stops the integration with headquarters as missing authentication settings. When a mock authentication value is set, confirm that the value does not appear in displays, logs, storage locations, or the environment of the print process. Also confirm that the print adapter passes the receipt copy as read-only, and does not automatically extend its permissions when the OS denies permission.
- **Exception**: None. The developer manages the authentication settings, and the shop representative approves permissions for actual operation.
- **References**: The authentication settings in the fictional authoritative source `kinuya-cli-reference`, and `kinuya-access-policy`. For the fact that printing needs no authentication, the device permissions, and the reading range, the [[specdojo:ifx-cmd-sample|Receipt Printing Command Integration Specification]].

### 3.8. scp-CFG-001: Resolving settings and when they take effect

- **Rule (MUST)**: When each command starts, resolve the shop conditions by giving what is specified in `config/store-config.yaml` priority over the default values in the schema, and fix them for the duration of that command. If the file is missing, use the default values; if its content is invalid, stop. Accept authentication only from the environment, and do not override it by a CLI specification or the shop settings. Even if the settings change at the next start, do not implicitly rewrite the amounts or acceptance statuses of retained transactions.
- **Rationale**: To prevent confusion about prices and connection destinations caused by hidden overriding of settings.
- **Scope**: Initial resolution of the shop conditions, the connection to headquarters, and authentication.
- **Enforcement (verification)**: In K1, give no file, valid settings that differ from the default values, damaged settings, and missing authentication, and confirm that they lead to adopting the default values, adopting the specified values, stopping, and stopping, respectively. A change during execution does not get mixed into that command, and takes effect at the next start. If a retained transaction and the new settings are not compatible, put it on hold and ask the shop representative to reconcile it.
- **Exception**: Do not adopt the practice of deleting invalid settings to get around them with the default values.
- **References**: The fictional authoritative sources `kinuya-store-config-schema` and `kinuya-cli-reference`. Specific values are not copied.

### 3.9. scp-MOD-001: Boundary between checkout and printing

- **Rule (MUST)**: The CLI is responsible for operation and display, sales processing for acceptance and saving, and the print adapter for printing saved receipt copies. The print adapter allows the print command only to read the receipt copy, does not call sales registration, and does not roll back a finalized checkout because of a print failure. The adapter does not automatically extend its permissions when the OS denies permission.
- **Rationale**: To separate the recovery of printing from executing the checkout again.
- **Scope**: Calls among the CLI, sales processing, saving, and the print adapter.
- **Enforcement (verification)**: In K1, inspect the calls at the boundaries. In K2, inject a print failure, and confirm that the checkout and the receipt copy are kept and the sale is not sent again.
- **Exception**: For a change to a boundary, the technical mentor organizes the impact and asks the shop representative for a decision.
- **References**: The fictional authoritative source `kinuya-module-map`, and the [[specdojo:ifx-cmd-sample|Receipt Printing Command Integration Specification]].

## 4. Exceptions and decision records

### 4.1. Entry point for exceptions

There are no approved exceptions. When an exception is added, manage the target Rule ID, the reason and impact, the deadline, the decision of the shop representative, and the condition for returning in a `decision` item in the fictional project register `kinuya-register`, and connect to it from this document. When the deadline comes, ARC confirms the return to the normal rule, and the PM (developer) tracks the result of the re-verification by QE. A retry when busy before sending is a normal rule; do not make poor communication or running out of paper the basis for an exception.

### 4.2. Reporting and tracking

| Event                                                                  | Where to record and type                   | Responsibility for reporting and tracking                                                                                                                                |
| ---------------------------------------------------------------------- | ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Actual occurrence of double acceptance, a save failure, or the like    | `issue` item in `kinuya-register`          | The shopkeeper on duty reports the target transaction to the developer, the developer investigates, the PM tracks it, and the peer reviewer confirms that it is resolved |
| Possibility that acceptance is delayed by undecided contracts          | `risk` item in the same register           | The technical mentor presents the impact, and the PM tracks dependencies and deadlines                                                                                   |
| Change to a method, such as automatic resending                        | `change-request` item in the same register | The developer makes the proposal, and the peer reviewer verifies it                                                                                                      |
| Allowing an exception, a reservation, or adopting a change to a method | `decision` item in the same register       | The shop representative decides, and the PM tracks how the decision is reflected                                                                                         |

The developer is the contact for inquiries and failures, and the shopkeeper on duty passes on the transaction number and the masked diagnostics.

## 5. Links to related documents

### 5.1. Entry points to authoritative sources and operations

| Target                           | Reference                                                                             | Use and status                                                                                                                                      |
| -------------------------------- | ------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| System design and critical flows | [[specdojo:sysd-index-sample\|Sales Management CLI System Design Index (SYSD Index)]] | Existing completed example. The location of the fictional authoritative sources for settings, contracts, storage schemas, and verification commands |
| System design and critical flows | [[specdojo:sysd-critical-flows-sample\|Sales Management System: Critical Flows]]      | Existing completed example. The paths for finalizing the checkout and reconciling acceptance, and for recovering printing after finalization        |
| System design and critical flows | [[specdojo:clis-sample\|Sales Management CLI Specification]]                          | Existing completed example. The results of checkout and printing, the retained state, and the next step                                             |
| System design and critical flows | [[specdojo:ifx-cmd-sample\|Receipt Printing Command Integration Specification]]       | Existing completed example. Authoritative source for inputs and outputs, the time limit, the failure classification, and retry                      |
| Non-functional requirements      | `kinuya-execution-policy`                                                             | Not bundled. Authoritative source for the time and retry limits of the integration with headquarters                                                |
| Operations design and procedures | `kinuya-opd-monitoring`, `kinuya-opr-recovery`                                        | Not bundled. Authoritative sources for retention, monitoring, and recovery                                                                          |
| Tests                            | `kinuya-test-index`                                                                   | Not bundled. Entry point to the cases of K1 to K3 and the evidence of execution                                                                     |
| Decision records                 | `kinuya-register`, `kinuya-sales-schedule`                                            | Not bundled. They track issues, risks, changes, decisions, and the progress of work                                                                 |

### 5.2. Impact of changes and re-verification

The verification commands are assumed to be executed at the root of the fictional repository of the learning example, and are not evidence of execution in this repository. Because they are not bundled, the check of whether they can be executed remains in Q-K3.

The following table shows, for each check group, what to update when a rule is changed and the verification commands for checking it. It passes if the results match the expected results of each rule.

| Check group | What to update and what has to follow                                                                                                                                                   | Verification command and target                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| ----------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| K1          | The developer keeps the settings schema, the published CLI guide, and the adapter dependencies in sync. Updates the default values and the migration guide for a change to the settings | `npm run validate:config`, `npm run lint`, `npm run test:unit -- tests/internal/cli/sales.test.ts`, and `npm run test:integration -- tests/integration/exit-codes/` in the design index. Compare missing, damaged, and overriding settings and when they take effect, secrets not being recorded, permissions, and the prohibition on calling sales with the expected results of each rule                                                                                                              |
| K2          | The developer keeps the interaction contracts, storage schemas, and recovery procedures in sync. Maintains compatibility for reading existing shop copies                               | `npm run test:integration -- tests/integration/sale-registration/ tests/integration/receipt-warning/ tests/integration/receipt-timeout/ tests/internal/infra/head-office.test.ts` and `npm run test:unit -- tests/internal/storage/recovery.test.ts` in the design index. Inject a missing response after acceptance, a 500 response, the limits of time and attempts, a restart after a save failure, and busy before sending and a generic print failure, and check the expected results of each rule |
| K3          | The shop operations advisor updates the procedures for handoff, retention, viewing, and contact. If the developer changes the record format, also check the migration of old records    | `npm run test:unit -- tests/internal/ops/logging.test.ts` in the design index and a demonstration of a shift change. Check the correlation of transactions, secrets not being recorded, comparison with the paper, and the handoff                                                                                                                                                                                                                                                                      |

## 6. Unresolved matters and pre-publication check

### 6.1. Pending decisions and impact on follow-up work

This is a design example to be accepted after the authoritative sources that are not bundled are prepared. Q-K IDs are IDs of open questions, not issued tickets. The PM connects them to the register and `kinuya-sales-schedule` at the next update of the plan and by each decision deadline.

| ID and what to create                                                 | Decision deadline                                                                                           | Impact and interim handling                                                                                                                                                                                                                                 | Next action and resolution condition                                                                                                                                                                                                                                                         |
| --------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Q-K1: Acceptance contract with headquarters and execution constraints | Before K1 starts                                                                                            | _UNDECIDED_: The reconciliation with headquarters, time, and retry values of scp-IDM-001 / scp-TIM-001 / scp-RET-001 are undecided. The premises of K1 and acceptance of the communication failure paths are put on hold                                    | The PM files an issue and the work, and obtains the PO's decision. DEV prepares the setting keys, values, units, wait method, and recovery contract, and QE connects the boundaries and the prevention of duplication to the test plan. Printing uses the existing integration specification |
| Q-K2: Monitoring, retention, and recovery procedures                  | Before K3 starts                                                                                            | _UNDECIDED_: The interval of regular checks, the retention period, the viewing permissions, and the specific means of reaching the contact for scp-LOG-001 / scp-TRC-001 / scp-SEC-001 are undecided. Acceptance of the handoff is put on hold              | The PM registers the dependency risk and the preparation work. OPS prepares the operations design and recovery procedures, and demonstrates detection, reconciliation, and handoff together with QE. The PO decides on the operation burden and the range of reservations                    |
| Q-K3: Authoritative sources, verification scripts, and compatibility  | Authoritative sources and scripts before K1 starts, all verification before the decision to start operation | _TODO_: Prepare the authoritative sources and scripts that are not bundled, and check the conformance of the implementation to all rules. Stopping on an actual device, and compatibility with the paper and old shop copies, have not been verified either | The PM registers an issue and the work. DEV connects the design index and the test plan to the actual commands. QE checks the evidence in the order K1 → K2 → K3, and the PM connects the actual IDs and the evidence of completion                                                          |

### 6.2. Conditions for deciding on publication and promotion

Before using the rules in this document as a basis for implementation, confirm that the following are satisfied.

- All rules have been compared with the implementation and contracts, and what has not been checked is either resolved or stated explicitly with the reason why it is out of scope.
- For K1 to K3, the evidence is complete for retention on failure, secrets not being recorded, comparison of transactions and printing, and handoff to the next shopkeeper.
- The open questions waiting for a decision are linked to the actual IDs in the register and `kinuya-sales-schedule`.
- Records published externally do not include secret values or customer information.
