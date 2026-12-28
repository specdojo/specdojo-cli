---
specdojo:
  id: specdojo:cxd-sample
  type: architecture
  status: draft
  rulebook: specdojo:cxd-rulebook
  part_of: []
  based_on: []
  supersedes: []
  translated_from:
    locale: ja
    source_hash: 4c464d17497c9986b68678ecaa6bb1ba9cf1ee48d5f89f521b31c0582ea36673
    date: "2026-12-28"
---

# Kinuya Candy Shop Sales Management CLI: C4 Context Diagram

## 1. Overview

The target is the sales management CLI (command-line interface) with which the shop representative and the family user representative record cash sales and hand off the results of the checkout and printing to the next shopkeeper. This document defines the demarcation of responsibilities for operation in the shop, external management of products and sales, and receipt printing, so that a communication or print failure is not confused with redoing the checkout. The [[specdojo:prj-overview-sample|Project Overview]] is the authoritative source for the higher-level purpose and initial scope, and the position of this diagram is to confirm the boundary between sales records and external integration with a CLI for learning, ahead of operation in the shop with one tablet.

The following table maps each party that reads this diagram to the concerns they want to confirm and what they check in this diagram.

| Intended audience              | Issues and concerns                                                                                     | What to check in this diagram                                                                                           |
| ------------------------------ | ------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| Shop representative            | Know the sales results without relying on mental arithmetic or copying into notebooks                   | That humans are responsible for checkout decisions, and that failures of external integration can be distinguished      |
| Family user representative     | Continue shopkeeping with the same boundaries and procedure even when the shop representative is absent | The range they operate themselves, and the decisions to return to the shop representative when a transaction is on hold |
| Technical mentor and developer | Separate the responsibilities of the CLI and the external platforms                                     | Who manages products and sales, and the demarcation between checkout and printing                                       |
| Peer reviewer                  | Prevent double checkouts and overlooked unknown results                                                 | The targets of the boundary tests, and the paths whose contracts are not yet in place                                   |

The tablet screen for normal use, inventory adjustment, credit management, purchasing, and cashless payment are out of scope in this diagram. The operation of the commands is left to the [[specdojo:clis-sample|Sales Management CLI Specification]], the contract for print integration to the [[specdojo:ifx-cmd-sample|Receipt Printing Command Integration Specification]], and the internal structure to the lower-level diagrams listed in “Notes / future issues”.

## 2. C4 context diagram (Mermaid)

```mermaid
flowchart LR
  shop_rep["👤 Shop representative"]
  family_rep["👤 Family user representative"]

  subgraph boundary["Target system"]
    sales_cli("Kinuya Candy Shop<br>Sales Management CLI")
  end

  hq_platform["Headquarters product and sales management platform"]
  print_platform["Receipt printing platform"]

  shop_rep -->|"Record cash sales and check results"| sales_cli
  family_rep -->|"Record cash sales and check handoffs"| sales_cli
  sales_cli -->|"Product lookup and sales registration"| hq_platform
  sales_cli -->|"Print request and result retrieval"| print_platform

  classDef person fill:#fff3bf,stroke:#f08c00,color:#000;
  classDef system fill:#d0ebff,stroke:#1c7ed6,color:#000;
  classDef external fill:#e9ecef,stroke:#495057,color:#000;
  class shop_rep,family_rep person;
  class sales_cli system;
  class hq_platform,print_platform external;
  style boundary fill:#ffffff,fill-opacity:0,stroke:#868e96,stroke-width:1px,stroke-dasharray: 5 5;
```

The arrows represent the direction of the main operations and requests, and the lookup results and acceptance responses are included in the same relationship. Visitors exchange cash and receipts through the shopkeeper on duty and do not operate the CLI directly, so they are not included as a Person.

## 3. Definitions of elements and boundaries

### 3.1. Target system and system boundary

The following table separates the responsibilities that the sales management CLI takes on itself from the range left to parties outside the boundary.

| Item                                                            | Content                                                                                                                                                                                                                                                                        |
| --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| System name                                                     | Kinuya Candy Shop Sales Management CLI                                                                                                                                                                                                                                         |
| Core responsibilities provided                                  | Starting a transaction, adding line items, checking the amount due, finalizing a cash checkout, canceling before finalization, and displaying and recording the checkout and print results                                                                                     |
| Range included in the boundary                                  | Accepting operations from people, calculating amounts, keeping transaction statuses, sales results, and receipt copies, and handling requests to and responses from external platforms                                                                                         |
| Range left outside the boundary (out of scope and delegated to) | The product master and acceptance of sales are left to the headquarters platform, device control and physical printing to the printing platform, and the exchange of cash and business decisions on transactions on hold to the shopkeeper on duty and the shop representative |

### 3.2. Person (people and roles)

The following table maps the Persons in the diagram to the business user categories and their points of contact with the CLI.

| Person (label in the diagram) | Corresponding role                                  | Purpose of use and main involvement                                                  | Point of contact at the boundary and responsibility for checking                                                                                                        |
| ----------------------------- | --------------------------------------------------- | ------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Shop representative           | Person responsible for the shop, shopkeeper on duty | Records sales personally, and checks transactions on hold and the results handed off | Compares the results of the CLI with the cash and the acceptance by headquarters, and decides on corrections after finalization and transactions with an unknown result |
| Family user representative    | Shopkeeper on duty                                  | Records cash sales, and presents the amount due and the change                       | Distinguishes completed, not printed, and unknown results, and passes the transaction numbers and records of unresolved transactions to the shop representative         |

The technical mentor, developer, and peer reviewer are parties who use this diagram for design and verification, and are not drawn as direct operators of over-the-counter sales.

### 3.3. External Software System (external systems)

_ASSUMPTION_: A person operates the CLI from one shop terminal, and the headquarters product and sales management platform is used for product lookup and sales registration. This external API (Application Programming Interface) is an assumption limited to the CLI for learning. The management of multiple shops and full accounting integration, which the project overview puts outside the initial scope, are not added.

The following table shows, for each external system, the position of the dependency, the demarcation of responsibilities, and the handling when it is absent or fails.

| External system (label in the diagram)             | Category and position                                                     | Demarcation of responsibilities with the target system                                                                                         | Impact and handling when absent or failing                                                                                                                                                                                                                                                                |
| -------------------------------------------------- | ------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Headquarters product and sales management platform | External API required for adding line items and finalizing the checkout   | The CLI passes product codes and sales results, and the headquarters side is responsible for returning product information and accepting sales | When a product lookup fails, no line item is added. When the response is missing after a sales request, the request may have been accepted, so an unknown result is not asserted to be unregistered                                                                                                       |
| Receipt printing platform                          | External command and driver on the shop terminal, used only when printing | The CLI passes the saved receipt, and the external platform is responsible for communication with the printer and physical printing            | When it is not installed, the receipt is reported as not printed; on abnormal termination, a timeout, or an invalid result after sending, the print result is reported as unknown. The CLI keeps the checkout, and the shopkeeper on duty checks the receipt copy and the paper and decides on reprinting |

### 3.4. Relationship (relationships and interaction contracts)

The following table maps each arrow of the diagram to the main points of the exchange and the authoritative source for details.

| Relationship ID | Starting point → End point                                                | Label in the diagram                  | Main points of the information and control exchanged                                               | Integration method and boundary | Authoritative source and related specifications                                                                |
| --------------- | ------------------------------------------------------------------------- | ------------------------------------- | -------------------------------------------------------------------------------------------------- | ------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `REL-01`        | Shop representative → Sales Management CLI                                | Record cash sales and check results   | Entry of purchased line items and the cash received, check of the checkout and print status        | CLI operation by a human        | [[specdojo:clis-sample\|Sales Management CLI Specification]]                                                   |
| `REL-02`        | Family user representative → Sales Management CLI                         | Record cash sales and check handoffs  | Sales operations and check of the results, handoff of transactions on hold                         | CLI operation by a human        | [[specdojo:clis-sample\|Sales Management CLI Specification]]                                                   |
| `REL-03`        | Sales Management CLI → Headquarters product and sales management platform | Product lookup and sales registration | Retrieval of product information, sending of sales results, and receipt of the acceptance response | External API call               | `ifx-api-kinuya-products.yaml` (not bundled), [[specdojo:ifx-api-sample\|Headquarters Sales Registration API]] |
| `REL-04`        | Sales Management CLI → Receipt printing platform                          | Print request and result retrieval    | Handover of the saved receipt and retrieval of the print result                                    | Local external command call     | [[specdojo:ifx-cmd-sample\|Receipt Printing Command Integration Specification]]                                |

The arguments, messages, and structures of saved files are left to the authoritative source of each operation and integration. The reference names of the external API in this diagram are fictional contracts, and while they are not bundled they are not treated as a guarantee that an actual connection is possible.

## 4. Technical premises, constraints, and verification viewpoints

### 4.1. Technical premises and constraints

- A person operates the CLI in a single shop on a single terminal, and adding line items and finalizing the checkout require that the headquarters API can be reached. Unattended checkout and continuing sales when communication is impossible are not covered.
- As a premise for learning, the CLI notifies that the checkout is finalized after it confirms the acceptance by headquarters and the saving of the local sales result. The method of recovery after a missing response or a save failure is handed off to “Notes / future issues”.
- The finalization of the checkout is separated from whether physical printing succeeded. The checkout and sales registration are not executed again for printing.
- The developer sets the authentication for the headquarters API in the execution environment, and the CLI notifies the shopkeeper on duty of missing or rejected authentication. Authentication values are not written in specifications, sales records, or receipts, and the way to set them is left to the references of the CLI specification.
- No credentials are passed to the printing platform connected directly by USB (Universal Serial Bus), and the developer manages the access rights to the device.

### 4.2. Verification viewpoints for the system boundary and external dependencies

The following are expected results to pass to the verification design, not guarantees confirmed in an implementation or on actual devices. In each case, use the same transaction number, and compare the display of the CLI, the records kept locally, and the acceptance by headquarters or the print result. A check category in the following table passes when all of its verification viewpoints are satisfied.

| Check category                            | Target relationship and boundary         | Verification viewpoint                                                                                                                                                                                                                                                                                                                                      |
| ----------------------------------------- | ---------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Normal checkout and handoff               | `REL-01`, `REL-02`                       | In the operations of each of the shop representative and the family user representative, can the finalization of the checkout, which involves acceptance by headquarters and local saving, and the print result be checked separately? When a transaction is on hold, can the transaction number and the records kept be passed to the shop representative? |
| Product lookup failure                    | `REL-03`                                 | When a connection is impossible, times out, or authentication is rejected, are no line items added, and are the fact that nothing was added and the cause displayed? Are authentication values not displayed or recorded?                                                                                                                                   |
| Unknown result of the acceptance of sales | `REL-03`                                 | Even when the response goes missing after headquarters accepted the request, are the transaction and the content sent kept without asserting that it is unregistered or complete? Can the shop representative judge that it is awaiting reconciliation, and put it on hold without repeating registration or cancellation?                                  |
| Save failure after acceptance             | `REL-03`, the record boundary of the CLI | When local saving is made to fail after acceptance by headquarters, can the acceptance status and the range that could be saved be identified without notifying that the checkout is finalized? Is recovery not done by registering the sale again?                                                                                                         |
| Absence of the printing platform          | `REL-04`                                 | Even when the printing platform is not installed, does the checkout remain finalized, and can the warning that printing is incomplete and the saved receipt copy be checked?                                                                                                                                                                                |
| Unknown print result                      | `REL-04`                                 | On a timeout or an invalid result, can a decision be made by comparing the warning, the receipt copy, and the paper, without automatic reprinting? Do sales not increase through manual reprinting?                                                                                                                                                         |

## 5. Notes / future issues

The following table shows the contracts, checks on actual devices, and lower-level design that are not decided, with the resolution condition of each.

| Target and open question                    | Range of impact                                                                                      | Resolution condition and where it is handed off                                                                                                                                                                                                                                                                                                                                                                |
| ------------------------------------------- | ---------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Fictional headquarters API contract         | `REL-03`. Querying the acceptance of sales, duplicate elimination, and recovery after a save failure | Define the methods of comparison and recovery when `ifx-api-kinuya-products.yaml` is prepared and the query of acceptance in the Headquarters Sales Registration API is agreed on. Until the expected results for a missing response, an accepted request, and an unaccepted request are confirmed, do not include the path in the acceptance. Do not automatically resend transactions with an unknown result |
| Check of the print path on an actual device | `REL-04`. Telling apart receipts not printed, unknown results, and double printing                   | Resolved by comparing the paper with the receipt copy and reprinting on an actual device, and confirming that receipts not printed, unknown results, and double printing can be distinguished without executing the checkout again                                                                                                                                                                             |
| Internal structure and placement            | The internal structure responsible for transaction records and external integration                  | Detail the records and the execution environment in `cnd-kinuya-sales-cli` and `ifd-kinuya-sales-cli`, which are not bundled, and maintain the external boundary of this diagram                                                                                                                                                                                                                               |
