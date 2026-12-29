---
specdojo:
  id: specdojo:sysd-head-office-sample
  type: architecture
  status: draft
  rulebook: specdojo:sysd-rulebook
  part_of:
    - specdojo:sysd-index-sample
  based_on:
    - specdojo:clis-sample
    - specdojo:ifx-index-sample
    - specdojo:sysd-cross-cutting-policy-sample
  translated_from:
    locale: ja
    source_hash: 24544a9076f6700cddfed21e2299ac8b71792b6d16fc1976082d09e9d7ea7c73
    date: "2026-12-29"
---

# Kinuya Candy Shop: Common Design of the Integration with Headquarters

This document defines the purpose and boundaries common to the functions with which the sales management CLI communicates with headquarters, and how to select the child design for each function.

## 1. Purpose and scope of application

This design lets the shopkeeper on duty proceed with the checkout without mistaking the result of communication with headquarters. The scope is the policy, responsibility boundaries, and structure common to 2 integrations: product lookup and sales registration. From this document, the developer decides where to place communication with headquarters when adding or changing it, and the peer reviewer decides the range to check.

The flow, settings, and failure handling of each integration are placed in the child designs in “List of child designs”. Follow the [[specdojo:sysd-cross-cutting-policy-sample|Cross-Cutting Policy for Sales Processing]] for the required and prohibited rules common to multiple designs, and the [[specdojo:clis-sample|Sales Management CLI Specification]] for screen displays and the operation by the shopkeeper on duty. Receipt printing is out of scope because it does not communicate with headquarters.

_ASSUMPTION_: The sales management CLI is a design example for learning. The paths in code notation and the reference names that start with `kinuya-` belong to the same fictional repository as the [[specdojo:sysd-index-sample|Sales Management CLI System Design Index (SYSD Index)]], and are not bundled.

## 2. Design policy and rationale for adoption

| Policy                                                                                                | Rationale for adoption and premises                                                                                                               | Alternative not adopted, and the condition for revisiting it                                                                                                                                   |
| ----------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Send a request, and wait for the response before going on                                             | The shopkeeper on duty can see the result on the spot and inform the visitor. There is one terminal, and no transactions proceed at the same time | Storing requests in a send queue and sending them later. Change would be handed over without confirming the acceptance by headquarters. Revisit this when offline sales are brought into scope |
| Gather communication with headquarters in one connection component                                    | The handling of authentication values, timeouts, and the classification of responses are decided in one place, and do not differ by function      | Each command communicating directly. More places would handle authentication values, and the range for checking confidentiality would widen                                                    |
| Separate the handling of re-execution and the child designs for product lookup and sales registration | Product lookup does not change the records of headquarters, but sales registration does. Applying the same retry rule could register a sale twice | Combining them in one document. The failure handling would be mixed, and the automatic retry allowed only for product lookup could be read as also applying to sales registration              |

## 3. Division of responsibilities and boundaries

| Component                                  | Responsibility                                                                                                                                     | Outside the responsibility                                                               | SSOT to refer to                                                                                                         |
| ------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| Sales processing                           | Decides when to start communication, and decides the status of line items and the checkout from the classified result                              | Interpreting HTTP responses, obtaining the authentication value                          | `src/sales/`, [[specdojo:clis-sample\|Sales Management CLI Specification]]                                               |
| Headquarters connection component          | Adds the authentication value and sends, judges timeouts, and divides responses into kinds of results                                              | Changing the status of line items and the checkout, displaying to the shopkeeper on duty | `src/infra/head-office.ts`                                                                                               |
| Product and sales APIs of headquarters     | Hold the product master and the acceptance records of sales, and respond to requests                                                               | Transaction records on the terminal, printing, change                                    | `contracts/products.openapi.yaml`, `contracts/sales.openapi.yaml`                                                        |
| Shopkeeper on duty and shop representative | The shopkeeper on duty selects the operation according to the display, and the shop representative judges the result of reconciling the acceptance | Recovery of authentication and the connection                                            | “Representative displays and the user's next action” in the [[specdojo:clis-sample\|Sales Management CLI Specification]] |
| Developer                                  | Manages the authentication settings, and recovers from connection and permission failures                                                          | Deciding whether to finalize the checkout or put it on hold                              | `scp-SEC-001` in the [[specdojo:sysd-cross-cutting-policy-sample\|Cross-Cutting Policy for Sales Processing]]            |

Follow `scp-MOD-001` for the boundary between the checkout and printing, and do not call the print command from the headquarters connection component.

## 4. Overall structure

Solid lines show requests, responses, and saving, and dashed lines show handoffs to people.

```mermaid
flowchart LR
  subgraph H[People]
    U[Shopkeeper on duty]
    D[Developer]
  end
  subgraph T[Shop terminal]
    S[Sales processing]
    A[Headquarters connection component]
    F[(Transaction records and shop copies)]
  end
  subgraph Q[Headquarters]
    P[Product API]
    R[Sales API]
  end
  U -->|Add line items, request checkout| S
  S -->|Ask for lookup or registration| A
  A -->|Product code| P
  A -->|Transaction to finalize| R
  A -->|Classified result| S
  S -->|Save| F
  S -->|Result and next action| U
  U -.->|Connection or permission failure| D
```

The headquarters connection component does not write files. Even if processing stops during communication, only the records saved by sales processing remain on the terminal, so there is only one place to investigate. In sales registration, sales processing saves the transaction number and the line items before it asks for the registration (`scf-001` in [[specdojo:sysd-critical-flows-sample|Sales Management System: Critical Flows]]).

## 5. List of child designs

| Child design ID                                                                                           | Target                                                                         | Specific responsibility                                                                                                   | Selection condition                                                               |
| --------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| [[specdojo:sysd-head-office-product-lookup-sample\|Integration with Headquarters: Product Lookup Design]] | Retrieval of the product, unit price, and tax category when adding a line item | The order of checking the response before saving the line item, and the conditions under which automatic retry is allowed | When adding or changing a lookup that does not change the records of headquarters |
| `sysd-head-office-sales-registration` (not created)                                                       | Registration of the sale at the checkout request                               | Prevention of duplicates by the transaction number, and retention of transactions whose acceptance is unknown             | When adding or changing a registration that changes the records of headquarters   |

While there is no child design for sales registration, check the order of processing and the reconciliation in “Finalizing the checkout and reconciling the acceptance result” of [[specdojo:sysd-critical-flows-sample|Sales Management System: Critical Flows]], and the handling of each response in the [[specdojo:ifx-api-sample|Headquarters Sales Registration API]].

## 6. References for settings, failure, and security

Values and individual handling are placed in the following authoritative sources, and are not copied into this document. The following table shows the correspondence between what you want to know and its authoritative source.

| What you want to know                                                     | Authoritative source                                                                                                                    |
| ------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| Resolution order of the connection destination and authentication         | `scp-CFG-001`, `schemas/store-config.schema.json`                                                                                       |
| Limits of the wait time and retry                                         | `scp-TIM-001`, `scp-RET-001`, `kinuya-execution-policy`                                                                                 |
| Items and compatibility of requests and responses                         | `contracts/products.openapi.yaml`, `contracts/sales.openapi.yaml`                                                                       |
| Classification of failures, and the next action of the shopkeeper on duty | `scp-ERR-001`, “Representative displays and the user's next action” in the [[specdojo:clis-sample\|Sales Management CLI Specification]] |
| Confidentiality of authentication values, and content not left in logs    | `scp-SEC-001`, `scp-LOG-001`                                                                                                            |

## 7. Verification viewpoints and related documents

This section checks that the common constraints are kept in a change to any child design. If all the expected results in the following table are met, the change is regarded as conforming to the common design.

| What to check                                                           | Method and steps                                                                                                                                       | Expected result                                                                                                                | Corresponding rule, specification, or requirement                             |
| ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------- |
| Communication with headquarters exists only in the connection component | With `npm run lint`, inspect HTTP communication from outside `src/infra/` and dependencies from the connection component on printing                   | 0 violations                                                                                                                   | “Design policy and rationale for adoption” of this document, `scp-MOD-001`    |
| The connection component does not change the records on the terminal    | In the integration test `tests/internal/infra/head-office.test.ts`, send in turn to a mock headquarters that returns success, rejection, and a timeout | For every result, the transaction records and shop copies do not change between before and after the connection component runs | “Division of responsibilities and boundaries” of this document, `scp-ERR-001` |
| Permission to retry is separated by integration                         | In the same integration test, cause one timeout for each of lookup and registration, and count the requests received by the mock headquarters          | Lookup is resent within the limit. The registration is requested only once and is not resent automatically                     | `scp-RET-001`, `scp-IDM-001`, `nfr-int-003` (prevention of duplicates)        |
| Authentication values do not remain on the terminal                     | Put a mock authentication value in the environment variable, execute both integrations, and search the displays, logs, and saved files                 | Not a single occurrence of the mock authentication value is found                                                              | `scp-SEC-001`, `nfr-sec-007`                                                  |

The authoritative source of the requirement ID for preventing duplicates is the [[specdojo:nfr-integrity-sample|integrity requirements]], and that for the confidentiality of authentication values is the [[specdojo:nfr-security-safety-sample|security and safety requirements]].

- Entry point to the whole: [[specdojo:sysd-index-sample|Sales Management CLI System Design Index (SYSD Index)]]
- List of integrations and the other parties: [[specdojo:ifx-index-sample|External System Interface List of the Sales Management CLI]]
- Contracts of the CLI and the stages that check them: [[specdojo:cbt-contracts-sample|Sales Management CLI Contract List]]
- Test design and operation: `kinuya-test-index`, `kinuya-opd-monitoring`, `kinuya-opr-sale-reconciliation` (none of them created)

_UNDECIDED_: How to query headquarters about a sale whose acceptance is unknown has not been decided. Until it is decided, the child design for sales registration cannot be completed, and people reconcile the applicable transactions, which stay awaiting reconciliation. The child design for product lookup is not affected.
