---
specdojo:
  id: specdojo:cnd-sample
  type: architecture
  status: draft
  rulebook: specdojo:cnd-rulebook
  part_of: []
  based_on: []
  supersedes: []
  translated_from:
    locale: ja
    source_hash: 93e346a7dd732f83946aa737bb96269a234fd01a346d2f3bbd70403d0e065b43
    date: "2026-12-23"
---

# Kinuya Candy Shop Sales Management System: C4 Container Diagram

## 1. Overview

When sales records depend on notebooks and the memory of the shop representative, missed entries and extra effort for checking arise when family members take over shopkeeping. This diagram follows the “record first” policy of the [[specdojo:prj-overview-sample|Project Overview]]. It shows the structure with which the shop representative and the family user representative record cash sales with the same procedure and hand off the sales results and the receipt issue status. It defines the boundaries of input, permanent records, and physical printing, and passes them to the design of the deployment and the integration verification.

It is a completed example for learning that targets a single shop with one tablet. Extension to inventory and credit management, e-commerce, full accounting, integration with suppliers, and cashless payment are out of scope in this diagram. The syntax, data items, and design of physical hosts are left to the respective detailed specifications.

The higher-level diagram `cxd-kinuya-sales-web` is not bundled, and `based_on` is not connected. The [[specdojo:cxd-sample|context diagram of the sales management CLI (command-line interface)]] and the [[specdojo:clis-sample|Sales Management CLI Specification]] are a separate structure for learning that uses a headquarters API (Application Programming Interface). They are not used as a direct design basis for the tablet screen and the saving on the shop side in this diagram.

The assumptions about execution, deployment, and connections are shown in “Container (containers)” and “Relationship (relationships and interaction contracts)”. These assumptions are not treated as an actual structure agreed on in the shop.

## 2. C4 container diagram (Mermaid)

```mermaid
flowchart LR
  shop_rep["👤 Shop representative"]
  family_rep["👤 Family user representative"]

  subgraph boundary["Kinuya Candy Shop Sales Management System"]
    sales_screen("Sales screen<br>(browser on the tablet)")
    sales_service("Sales processing service")
    sales_store[("Sales record store")]
  end

  print_platform["Receipt printing platform"]

  shop_rep -->|"Enter cash sales and check results"| sales_screen
  family_rep -->|"Enter cash sales and check handoffs"| sales_screen
  sales_screen -->|"Request sales recording and retrieve results"| sales_service
  sales_service -->|"Look up products, save sales and receipt copies"| sales_store
  sales_service -->|"Request printing and retrieve results"| print_platform

  classDef person fill:#fff3bf,stroke:#f08c00,color:#000;
  classDef system fill:#d0ebff,stroke:#1c7ed6,color:#000;
  classDef external fill:#e9ecef,stroke:#495057,color:#000;
  class shop_rep,family_rep person;
  class sales_screen,sales_service,sales_store system;
  class print_platform external;
  style boundary fill:#ffffff,fill-opacity:0,stroke:#868e96,stroke-width:1px,stroke-dasharray: 5 5;
```

The arrows show the direction of the main use, requests, and lookups, and the returned results are included in the same relationship.

## 3. Definitions of elements and boundaries

### 3.1. Target system and system boundary

The inside of the boundary is responsible for accepting sales operations, calculating amounts, looking up products, saving sales and receipt copies, and displaying the checkout and print results. Physical printing and device control are left to the receipt printing platform, the exchange of cash to the shopkeeper on duty, and decisions on transactions on hold to the shop representative. Do not confuse the range that owns the network and devices with this boundary of responsibilities.

### 3.2. Person (people and roles)

The “shopkeeper on duty” in this document is the shop representative or the family user representative who is operating the sales screen in the shop at that time, and is not a separate Person. The shopkeeper on duty hands over the goods to the customer and exchanges the cash, and the customer does not operate the screen directly, so the customer is not included as a Person. The developer and the peer reviewer are involved in design and verification, but are not included as a Person of normal operation in the shop.

The following table maps each Person in the diagram to the purpose of use of and point of contact with the sales screen.

| Person (label in the diagram) | Purpose of use and point of contact                                                                                                                                                                            |
| ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Shop representative           | Records sales and checks transactions on hold on the sales screen. Compares the cash with the records, and decides on unknown results and corrections after finalization                                       |
| Family user representative    | Takes over shopkeeping on the same sales screen, and enters the purchased line items. Checks the products, amount due, change, and print status, and passes unresolved transactions to the shop representative |

### 3.3. Container (containers)

The following table shows the responsibilities of each container, and its technology category and premises of execution and deployment.

| Container (label in the diagram)     | Responsibilities                                                                                         | Technology category and premises of execution and deployment                                                                                                                                                                                                                |
| ------------------------------------ | -------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Sales screen (browser on the tablet) | Accepts input of line items and the cash received, and displays the results of the checkout and printing | Browser application. The line items on display alone are not used as the basis for a sale being established. _ASSUMPTION_: The built screen assets are placed on the shop side, and opened from the browser on the tablet. Where the assets are served from is undetermined |
| Sales processing service             | Calculates amounts, saves the sales record and the receipt copy, and requests printing                   | _ASSUMPTION_: A service that runs on the shop side. It is used from the screen by HTTP (Hypertext Transfer Protocol), and connects to the store by file input/output and to the printing platform by an external command                                                    |

The sales screen and the sales processing service are different execution units. Product search, amount calculation, and saving are responsibilities inside the service, and are not divided into separate containers in this diagram. Concrete languages, libraries, and versions are not selected.

### 3.4. Data Store (data stores)

The following table shows the information that the sales record store holds, and the boundaries of access and of generated files.

| Store (label in the diagram) | Information held and authoritative source                                                                                                          | Boundaries of access and generated files                                                                                                                                                                                                                             |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Sales record store           | Product information, sales results, receipt copies, and records of print results. The records on the shop side used to compare sales with printing | _ASSUMPTION_: A set of files that the sales processing service reads and writes. The screen and the printing platform do not update it directly. A receipt copy is derived from the sales result, and reprinting a copy is not treated as registering the sale again |

The paths for updating and importing product information and the backup are not designed in this example. Migration of the existing notebooks, databases and schemas shared with other systems, and integration with the headquarters API are not included in this proposal. The storage location and access conditions are handed off to `kinuya-infra-design`, and the record structure to `kinuya-record-schema`.

### 3.5. External Software System (external systems)

The following table shows the conditions of use and demarcation of responsibilities of the receipt printing platform, and the impact when it is absent or fails.

| External system (label in the diagram) | Conditions of use and demarcation of responsibilities                                                                                             | Impact when absent or failing                                                                                                                                                                          |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Receipt printing platform              | External command and driver on the shop side, used only when printing a saved receipt copy. Responsible for printer control and physical printing | The receipt may be not printed, or the print result may be unknown. The sales record is not canceled only because printing failed, and the shopkeeper on duty compares the receipt copy with the paper |

The proposal places the printing platform in the same execution environment as the sales processing service, but because the responsibilities managed differ, it is outside the boundary.

### 3.6. Relationship (relationships and interaction contracts)

The following table maps each relationship in the diagram to the connection method, conditions, main points of the information, and authoritative source for details. The reference names in the authoritative source column are names of fictional documents, not bundled, that are passed to the detailed design of this example.

| Relationship ID | Starting point → End point                                        | Label in the diagram                            | Method, conditions, and main points of the information                                                                                      | Authoritative source for details |
| --------------- | ----------------------------------------------------------------- | ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------- |
| `REL-01`        | Shop representative → Sales screen (browser on the tablet)        | Enter cash sales and check results              | Operation on the tablet. Enters the line items and cash received, and checks the checkout and print results                                 | `kinuya-sales-screen`            |
| `REL-02`        | Family user representative → Sales screen (browser on the tablet) | Enter cash sales and check handoffs             | Uses the same screen in turn. Checks unresolved transactions and the records                                                                | `kinuya-sales-screen`            |
| `REL-03`        | Sales screen (browser on the tablet) → Sales processing service   | Request sales recording and retrieve results    | _ASSUMPTION_: HTTP within the shop. Passes the line items and checkout request, and receives the record and print status of the transaction | `kinuya-sales-api`               |
| `REL-04`        | Sales processing service → Sales record store                     | Look up products, save sales and receipt copies | _ASSUMPTION_: Local file input/output. Looks up products, and saves sales, receipt copies, and print statuses                               | `kinuya-record-schema`           |
| `REL-05`        | Sales processing service → Receipt printing platform              | Request printing and retrieve results           | _ASSUMPTION_: External command. Passes the saved receipt copy and receives the print result                                                 | `kinuya-print-command-contract`  |

## 4. Technical premises, constraints, and verification viewpoints

### 4.1. Technical premises and constraints

- _ASSUMPTION_: Whether a sale is established is decided by confirming on the service side that the sales result was saved. The update of the screen display, the saving of the sale, and the physical printing are treated as separate results.
- The process of building and distributing the screen assets is distinguished from the process that passes `REL-03` to `REL-05` during business hours. Starting build tools during business hours is not assumed.
- The path that serves the screen assets is not shown in the diagram because where they are served from is undetermined, and the paths of external payment and accounting are out of scope.
- Even when the response from the sales processing service is missing, the service may have accepted the request to record the sale. A contract is needed in which automatic resending of the same sale or entering it again on the screen does not cause a double sale. This diagram does not place guarantees of offline synchronization, retry, or exclusive control.
- Normal sales assume that the shop-side service and the file save destination can be reached. Continuing sales when communication is impossible, the authentication and protection of HTTP, and the device access rights of the print command are undetermined. The limits on use until these are decided are shown in “Notes / future issues”.

### 4.2. Verification targets between containers and for external dependencies

The following are expected results to pass to the verification design, not guarantees confirmed in an implementation or on actual devices. For each check category in the following table, compare the same transaction on the screen, in the saved result, in the receipt copy, and on the paper. A row passes if all of its conditions are met, and fails if any is violated. If an observation method or recovery contract is not yet in place, it is not judged yet.

| Check category                                     | Target relationship and boundary | Result to observe                                                                                                                                                                                                                                                                                                                                                                                                      |
| -------------------------------------------------- | -------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Normal sale and handoff                            | `REL-01` to `REL-04`             | When both users enter the same purchased line items, the amount due based on the products and unit prices looked up matches the saved result. Even after a shift change, whether the same transaction is established and its print status can be checked                                                                                                                                                               |
| Normal printing                                    | `REL-05`                         | The transaction, line items, and amount due match between the saved receipt copy and the paper, and the sale being established and printing being complete can be identified separately on the screen                                                                                                                                                                                                                  |
| Missing response in communication                  | `REL-03`                         | Even when the response is lost after saving, the transaction is not asserted to be unaccepted or complete, and the target transaction and that it is awaiting reconciliation are displayed. The same sale is not resent automatically, and the transaction can be handed off to the shop representative                                                                                                                |
| Failure of the save destination                    | `REL-04`                         | When it cannot be read, the products are not treated as retrieved. When writing is impossible or interrupted, the sale is not notified as established, and the target transaction and the range that could be saved are identified. When whether the save succeeded cannot be determined, it is put in awaiting reconciliation as an unknown result, and the method of comparison and recovery is passed to the issues |
| Absence or unknown result of the printing platform | `REL-05`                         | Not installed is notified as not printed, and a timeout after sending is notified as an unknown result; the sale being established and the receipt copy are kept. The shopkeeper on duty checks the paper, and the sales results do not increase through manual reprinting of the copy                                                                                                                                 |

## 5. Notes / future issues

The following table shows, for each undetermined open question, the range of impact, and the resolution condition and where it is handed off. The document names and issue IDs in the table are fictional handoff destinations that are not bundled.

| Target and open question                                             | Range of impact                                                                                                                                                                                                                                                                                       | Resolution condition and where it is handed off                                                                                                                                                                                                                                                                                                                                                          |
| -------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Comparison with the higher-level diagram and the deployment proposal | Because the higher-level diagram is not bundled, the correspondence between the purposes of use and external dependencies and the paths is unconfirmed. `based_on` is not connected. The actual placement, and where the screen assets are served from and how that path is drawn, are also undecided | Handed off to `kinuya:pjr-a001-sales-placement`. Before starting the deployment design, compare the boundaries and placement of the tablet, shop-side service, and printing platform, and where the screen assets are served from, using `cxd-kinuya-sales-web` and `kinuya-infra-design`. From the result, confirm that it can be executed in the shop                                                  |
| Authoritative sources for input and output and for records           | `REL-01` to `REL-05`. The contracts for the screen, API, records, and printing are not bundled                                                                                                                                                                                                        | Handed off to `kinuya:pjr-a002-sales-contracts`. Before starting the integration implementation, put `kinuya-sales-screen`, `kinuya-sales-api`, `kinuya-record-schema`, and `kinuya-print-command-contract` in place; done when the responsibilities of the endpoints are consistent with the diagram. The syntax, setting values, and record items are placed in the respective authoritative sources   |
| Missing response and interrupted save                                | `REL-03`, `REL-04`. Identification of transactions, duplicate elimination, queries, and the handling of partial records are undetermined                                                                                                                                                              | Handed off to `kinuya:pjr-a003-sales-recovery`. After the contracts are in place and before starting acceptance, define the methods of comparison and recovery, and reflect the expected results for accepted, unaccepted, and unknown in the verification design. Until it is resolved, transactions with an unknown result are not resent automatically, and the acceptance of the path is put on hold |
| Operation and connection conditions                                  | Update of product information, backup, protection of HTTP, device connections, and the response in the shop when communication is impossible                                                                                                                                                          | Handed off to `kinuya:pjr-a004-sales-operations`. Before the trial in the shop, put `kinuya-infra-design` and `kinuya-sales-operations` in place, and show the results of checking restoration, an impossible connection, and double printing, and the handoff procedure for the shopkeeper on duty. Do not start actual operation until then                                                            |

In this example, unresolved matters remain, and it stays `draft` as a proposed structure.

When the structure or connections change, compare the higher-level diagram, the [[specdojo:cpd-sample|Sales Processing Service C4 Component Diagram]], `kinuya-infra-design`, the detailed contracts in the relationship table, and the corresponding rows in “Verification targets between containers and for external dependencies” with this diagram, and update them to follow it.
