---
specdojo:
  id: specdojo:cpd-sample
  type: architecture
  status: draft
  owner: ARC
  rulebook: specdojo:cpd-rulebook
  part_of: []
  based_on:
    - specdojo:cnd-sample
  supersedes: []
  translated_from:
    locale: ja
    source_hash: cae83be6f3782c71c8989b532ece451a7f56579c2777e55980dc1e123149b2e7
    date: "2026-12-25"
---

# Kinuya Candy Shop Sales Processing Service: C4 Component Diagram

## 1. Overview

This document divides the inside of the sales processing service in the [[specdojo:cnd-sample|Sales Management System C4 Container Diagram]] into components. It defines the boundary that handles keeping the sales result separately from print failures, and passes it to the implementation placement and the design of integration tests. The scope is from checking the line items of a cash sale to saving the record and the shop copy and requesting printing; inventory updates, credit management, e-commerce, full accounting, and integration with suppliers are not covered.

The basis for the business issues and the impact of leaving them unaddressed is “Necessity” in the [[specdojo:prj-overview-sample|Project Overview]], the basis for the business purpose is “Guiding principles” in the same document, and the basis for the initial hypotheses of the target values is “Expected benefits” in the same document. If the shop keeps operating on memory and paper, shopkeepers other than the shop representative cannot make the same decisions, and the business remains dependent on one person. This division supports completing the sales records and the agreement of the results that both users check. For that purpose, it lets the shop representative and the family user representative record cash sales by the same procedure without relying only on memory or notebooks, and check the sales result and the issue status at a shift change. What is checked is that, in a normal sale, both users can check the same line items, amount due, and sales result, and that, in the case of a save failure, a receipt not printed, or an unknown result, the incomplete transaction can be handed off to the shop representative. The success of the whole project, including inventory and credit, is not judged by this diagram alone.

_ASSUMPTION_: This diagram is a proposed logical division for learning that inherits the single shop, one tablet, and shop-side service of the higher-level diagram, and is not a structure confirmed in an implementation. The [[specdojo:clis-sample|Sales Management CLI Specification]], which uses a CLI and a headquarters API, is an example of a different structure, and is not used as a direct design basis for this service.

This document is used before starting detailed design, to compare the internal responsibilities, the dependency directions, and the demarcation on failure, and to decide the range of the integration implementation and the integration tests. The body, diagram, labels, and references are the range to publish, and they are shown to the readers of the documentation site for learning.

Of the terms, container, component, and dependency direction follow “Position in the documentation and term definitions” in the [[specdojo:cpd-rulebook|CPD Rulebook]], and sales and shop representative follow the [[specdojo:gl-sample|Glossary]]. The terms specific to this document are as follows.

- Shop copy: The saved record for printing that is created from the sales result. It corresponds to “receipt copy” in the higher-level diagram.
- Issue status: The category of each shop copy: printed, not printed, or unknown result. It corresponds to “print status” and “print result” in the higher-level diagram.
- Record access: The component that brings together reads from and saves to the sales record store.

## 2. C4 component diagram (Mermaid)

```mermaid
flowchart LR
  sales_screen["Sales screen<br>(separate container)"]
  sales_store[("Sales record store")]
  print_platform["Receipt printing platform"]

  subgraph boundary["Sales processing service"]
    intake("Sales intake")
    item_check("Line item check")
    checkout("Checkout processing")
    record_access("Record access")
    print_link("Print integration")
  end

  sales_screen -->|"REL-01 Sales request and result retrieval"| intake
  intake -->|"REL-02 Request to check products and quantities"| item_check
  item_check -->|"REL-03 Product lookup"| record_access
  intake -->|"REL-04 Checkout request for checked line items"| checkout
  checkout -->|"REL-05 Save sales result and shop copy"| record_access
  record_access -->|"REL-06 Look up products and saved records, save sales and shop copies"| sales_store
  checkout -->|"REL-07 Print request for saved shop copy"| print_link
  print_link -->|"REL-08 Print request and issue result retrieval"| print_platform
  print_link -->|"REL-09 Record issue status"| record_access
  intake -->|"REL-10 Look up saved sales result and issue status"| record_access

  classDef system fill:#d0ebff,stroke:#1c7ed6,color:#000;
  classDef external fill:#e9ecef,stroke:#495057,color:#000;
  class intake,item_check,checkout,record_access,print_link system;
  class sales_screen,sales_store,print_platform external;
  style boundary fill:#ffffff,fill-opacity:0,stroke:#868e96,stroke-width:1px,stroke-dasharray: 5 5;
```

The arrows are the direction of the main requests and lookups, and include the responses. This diagram is a proposal in which printing is requested after the saving of the sale and the shop copy is confirmed, and does not mean that every arrow is passed every time. The operation steps in the screen and all calls in the service are omitted.

## 3. Definitions of elements and boundaries

### 3.1. Target container boundary and users

Inside the boundary are the intake of sales requests, the checking of line items, the assembly of the checkout result, the access to records, and the delegation of printing. The sales screen, sales record store, and receipt printing platform are placed outside the boundary. The five internal responsibilities are a logical placement in the same service, and do not require five separate processes.

A Person does not operate the service directly and is therefore not applicable in the diagram; only the sales screen, which is the direct caller, is drawn. The following table shows, for each Person in the higher-level diagram, the point of contact in this diagram and the results that the Person checks.

| Person in the higher-level diagram | Point of contact in this diagram and results checked                                                                        |
| ---------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Shop representative                | Through the sales screen, checks the checkout results and the transactions that are not printed or have an unknown result   |
| Family user representative         | Records sales on the same screen, and hands off the target transactions and the incomplete issue statuses at a shift change |

### 3.2. Components and logical placement

The following table shows the responsibility, inputs and outputs, and logical placement of each component inside the boundary.

| Component           | Own responsibility                                                                                                                  | Main input → output                                                              | Logical placement and boundary                                                                            |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| Sales intake        | Receives requests from the screen, and returns the results of checking and checkout, and the saved sales results and issue statuses | Sales request → line items, checkout result, issue status                        | Input boundary. Does not have its own decision to update a transaction                                    |
| Line item check     | Compares products and quantities, and assembles the line items to check out                                                         | Specified product and quantity → checked line items or the reason for correction | Preceding stage of checkout. Does not handle physical printing                                            |
| Checkout processing | Creates the sales result and the shop copy from the checked line items, and requests printing after saving                          | Line items and payment information → sales result, shop copy, print request      | Responsible for creating the sales result. Leaves the management of the issue status to print integration |
| Record access       | Looks up products and the saved sales results and issue statuses, and keeps the sales results, shop copies, and issue statuses      | Lookup or save request → content or save result                                  | Common contact point for records. Does not decide whether a sale is possible                              |
| Print integration   | Passes the saved shop copy to the printing platform, and records the issue status                                                   | Shop copy → issue result or notification of an unknown result                    | External contact point. Does not register the sale again                                                  |

Checkout processing and print integration are separated so that a saved sale is not redone because of a print failure, and only the shop copies that are not printed or have an unknown result can be handed off at a shift change. The line item check is separated from checkout because it returns input corrections before saving, and record access gathers the contact points for product lookup, saving sales, saving issue statuses, and looking up saved records. For checks at a shift change and the comparison of unknown results, the sales intake reads from record access without going through checkout processing, and does not register the sale again. The source placement is unconfirmed, and is handed off to the internal design.

### 3.3. Stores and external dependencies

The following table shows, for each element outside the boundary, what it holds or the responsibility left to it, and the conditions for using it and the impact of a failure.

| Element and category                        | Content held or responsibility left to it                                  | Conditions for use and impact of failure                                                                                                 |
| ------------------------------------------- | -------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Sales screen (separate container)           | Input and checking of results by both user representatives                 | The direct caller. When a response is missing, the absence of a display on the screen alone does not show that the sale was not executed |
| Sales record store (store)                  | Information for product lookup, sales results, shop copies, issue statuses | Used from record access. When a save fails, the remaining records must be compared with the target transaction                           |
| Receipt printing platform (external system) | Physical printing of the shop copy and notification of the issue result    | Used when printing a saved shop copy. Out of paper, disconnection, and missing responses are distinguished from the sales result         |

### 3.4. Relationships and authoritative sources for details

The names in the “Authoritative source for details” column are fictional reference names that are not bundled. The external contact points inherit where they are detailed in the higher-level diagram, and only the internal relationships are filled in with `kinuya-sales-component-design`. This diagram does not define data items, syntax, or conditions for re-execution. `REL-01`, `REL-06`, and `REL-08` in this diagram make concrete the service-side contact points of `REL-03`, `REL-04`, and `REL-05` in the higher-level diagram, respectively. The following table shows the information exchanged and the authoritative source for details of each relationship ID.

| Relationship ID | Starting point → End point                    | Information exchanged and conditions                                                                                                                                                                               | Authoritative source for details |
| --------------- | --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------- |
| `REL-01`        | Sales screen → Sales intake                   | Sales request and the result of the target transaction. When a response is missing, the transaction is compared                                                                                                    | `kinuya-sales-api`               |
| `REL-02`        | Sales intake → Line item check                | Request to check products and quantities, line items or the reason for correction                                                                                                                                  | `kinuya-sales-component-design`  |
| `REL-03`        | Line item check → Record access               | Request to look up a product and the lookup result                                                                                                                                                                 | Same as above                    |
| `REL-04`        | Sales intake → Checkout processing            | Checked line items and payment information, sales result and issue status                                                                                                                                          | Same as above                    |
| `REL-05`        | Checkout processing → Record access           | Request to save the sales result and shop copy, and the save result                                                                                                                                                | `kinuya-sales-component-design`  |
| `REL-06`        | Record access → Sales record store            | Lookup of products and of saved sales results and issue statuses; saving of sales results, shop copies, and issue statuses                                                                                         | `kinuya-record-schema`           |
| `REL-07`        | Checkout processing → Print integration       | Print request for the saved shop copy and the issue status                                                                                                                                                         | `kinuya-sales-component-design`  |
| `REL-08`        | Print integration → Receipt printing platform | Print request for the shop copy and the issue result. Does not include registering the sale again                                                                                                                  | `kinuya-print-command-contract`  |
| `REL-09`        | Print integration → Record access             | Issue status of the target transaction and the save result                                                                                                                                                         | `kinuya-sales-component-design`  |
| `REL-10`        | Sales intake → Record access                  | Request to look up the saved sales result and issue status of the target transaction, and the lookup result. Used for checks at a shift change and the comparison of unknown results, and does not include updates | `kinuya-sales-component-design`  |

## 4. Technical premises, constraints, and verification viewpoints

### 4.1. Technical premises and constraints

- The intake depends on the line item check, checkout processing, and record access for looking up saved records, and each process depends on record access and print integration. There is no reverse dependency from the common record access to the sales intake.
- _ASSUMPTION_: Following the higher-level diagram, connect from the screen by HTTP within the shop, to the record store by local file input/output, and to the printing platform by an external command. The runtime and version of the sales processing service, the save destination and permissions, and the device connection conditions are left to `kinuya-infra-design`, and the introduction of a DB product is not a premise. Normal sales require that the shop-side service and the save destination can be reached.
- The sales result, saved shop copy, and issue status are the basis for comparison. The display on the screen and the physical paper are what is checked against them, and updating the display is no substitute for a successful save. The printed content is created from the saved shop copy, and reprinting is not a new sales registration.
- _ASSUMPTION_: Printing is not requested until the saving of the sales result and the shop copy is confirmed. The atomicity of saving and the recovery after a failure partway are undetermined, and are left to the detailed record contract.
- A saved sale is not canceled only because of a print failure. When a response is missing, the sale or the printing is not repeated unconditionally. The user who is shopkeeping compares the remaining records with the paper, and hands off transactions with an unknown result to the shop representative.
- The shop representative is responsible for decisions on sales, holds, and recovery. A success notification of the service or a print result alone does not guarantee that cash actually changed hands.

The following table shows what to compare against for each kind of change.

| Kind of change                                         | What to compare against                                                                                                                                                                                                                                    |
| ------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Change of the save responsibility                      | `REL-05`, `REL-06`, `REL-09`, `REL-10`, the diagram, and the definition tables; `kinuya-record-schema`, the internal design, and the implementation; the save failure row in “Verification targets between components”; the recovery procedure in the shop |
| Change of the print contract                           | `REL-07`, `REL-08`, and `kinuya-print-command-contract`; the rows on print failures and missing responses in “Verification targets between components”                                                                                                     |
| Change of the boundary of the sales processing service | The higher-level diagram. If the boundary changes, also revise the higher-level diagram; if not, leave the reason why no update is needed                                                                                                                  |

### 4.2. Verification targets between components

The following is input to the design of integration tests, and does not show results confirmed in the shop. The request, saved record, shop copy, and issue status of the same transaction are compared with the paper. A row passes (Pass) if all of its observed results are met, and fails (Fail) if any is violated; if a contract or observation method is not yet in place, it is not judged yet, and the acceptance of the path is put on hold.

| Target relationship          | Condition                                                                                              | Result to observe                                                                                                                                                                                        |
| ---------------------------- | ------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `REL-01` to `REL-09`         | A sale is made with valid line items and payment information, and saving and printing succeed          | Both users can check the same line items, amount due, and sales result, and the saved shop copy matches the paper. The sale and the issue status can be checked separately                               |
| `REL-02` to `REL-04`         | A product that is not registered or a quantity that needs correction is entered                        | The reason for correction is returned, and unchecked line items are not passed to checkout                                                                                                               |
| `REL-03`, `REL-06`           | A product lookup fails                                                                                 | A failed lookup is distinguished from a product that is not registered, and no checkout is made with an unchecked product or unit price                                                                  |
| `REL-05` to `REL-07`         | Saving the sales result or the shop copy fails                                                         | The completion of the sale is not notified, the range that could be saved is identified, and printing is not requested before confirmation                                                               |
| `REL-07`, `REL-08`           | After a successful save, the printing platform fails or does not respond                               | The sales result is kept, and a failed issue is distinguished from an unknown result                                                                                                                     |
| `REL-09`                     | Saving the issue status after printing fails                                                           | It can be passed to the sales intake side that the paper may exist and that the record is unconfirmed                                                                                                    |
| `REL-01`                     | The response to the screen is missing after a checkout request                                         | It is handed off to the comparison of the same transaction, and no new sales registration is made first                                                                                                  |
| `REL-01`, `REL-06`, `REL-10` | The saved records of the target transaction are read at a shift change or after a response was missing | The saved sales result and issue status are returned, and reading alone changes none of the sale, shop copy, and issue status. A transaction without a record can be distinguished from a completed sale |

## 5. Notes / future issues

The following table shows, for each undecided matter, the impact, the resolution condition, and where it is handed off.

| Target and category                                  | Impact and subsequent deliverables                                                                                                                                                      | Next action and resolution condition                                                                                                                                                                                                                                                                                                                                 | Handed off to                      |
| ---------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------- |
| _ASSUMPTION_: Internal placement                     | All 5 components. The implementation placement and internal design are unconfirmed                                                                                                      | Before handing over to detailed design, show a placement that fits within the sales processing service of the higher-level diagram; resolved if the responsibilities and dependency directions match this diagram. Until it is resolved, the structure is not finalized                                                                                              | `kinuya:pjr-a001-sales-placement`  |
| Detailed contracts not yet in place                  | `REL-01` to `REL-10`. The API, record schema, print contract, and internal design are not bundled                                                                                       | Before starting the integration implementation, define the inputs and outputs, save results, and issue statuses in the 4 authoritative sources of the relationship table; resolved when the observation methods are connected to the integration test design. Investigation of the contracts goes ahead, and the integration implementation concerned is put on hold | `kinuya:pjr-a002-sales-contracts`  |
| Interrupted save and missing print response          | `REL-05` to `REL-10`. Concern about double registration of sales and double printing. The recovery conditions are undetermined                                                          | Before starting acceptance, define how to compare saved, unsaved, and unknown results and the conditions for reprinting only the shop copy, and show the expected values for comparing the paper with the records. Until it is resolved, automatic resending is not allowed, and the acceptance of the path is put on hold                                           | `kinuya:pjr-a003-sales-recovery`   |
| _UNDECIDED_: Shop operation and range of publication | Normal sales, holds and handoffs, the handling when a connection is impossible, and the diagram for publication. Checks on actual devices and of the business have not been carried out | Before the trial in the shop, put the connection and recovery conditions in place in `kinuya-infra-design` and `kinuya-sales-operations`. Exclude personal information, credentials, and internal connection destinations of the actual shop from the body and diagram to publish                                                                                    | `kinuya:pjr-a004-sales-operations` |

The names of the project register (PJR) tickets and documents in the table are fictional handoff destinations that are not bundled, and are combined with the candidates that track the same target in the higher-level diagram. The work proceeds in the order “comparison of the placement → preparation of the contracts → integration verification → trial in the shop”, and until a preceding row is resolved, the integration implementation, acceptance, and trial in the shop related to the following rows are not started. _UNDECIDED_: The date of each stage is decided in the plan of the detailed design.
