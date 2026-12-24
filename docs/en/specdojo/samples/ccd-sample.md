---
specdojo:
  id: specdojo:ccd-sample
  type: data
  status: draft
  rulebook: specdojo:ccd-mermaid-rulebook
  based_on:
    - specdojo:bdd-sample
  translated_from:
    locale: ja
    source_hash: 4eb0e21d9f34f19bf5705422d8aa8b9653af9888b17ce99938e999aa8b0bcdb3
    date: "2026-12-23"
---

# Conceptual Class Diagram Sample

## 1. Purpose and scope of application

This diagram defines the identification and associations of the product, customer, sales transaction record, and sales line item so that the shop representative and the developer of Kinuya Candy Shop can trace the products sold and their purchasers in the same units. The technical mentor uses it to check the management units at design time, and the peer reviewer uses it to check the consistency of keys and associations.

- The target is over-the-counter sales of a single shop, and it covers finalized sales transaction records. Transactions that are still being entered or have been canceled are not included. See the [[specdojo:clis-sample|Sales Management CLI Specification]] for the operations up to the checkout finalization.
- Products are managed in units of the kinds sold, and are distinguished from the individual physical items. Follow the [[specdojo:bdd-sample|Business Data Dictionary (Candy Shop Sales Management)]] for the business meaning of the product, sales transaction record, and sales line item. The diagram shows only primary keys. The same dictionary and its references are the authoritative sources for the definitions of items other than primary keys, including the sales unit price and quantity.
- Inventory, orders, the calculation of outstanding credit balances, and responses of payment services are out of scope. The association with the purchaser is covered, but the history of collecting payments is not included in this diagram.

## 2. Conceptual class diagram

```mermaid
classDiagram

class Product {
  Product ID: PK
}

class Candy {}

class Toy {}

class Customer {
  Customer ID: PK
}

class SalesTransactionRecord["Sales transaction record"] {
  Sale ID: PK
}

class SalesLineItem["Sales line item"] {
  Sale ID: PK
  Line number: PK
}

Product <|-- Candy : kind
Product <|-- Toy : kind
SalesTransactionRecord "1" *-- "1..*" SalesLineItem : consists of
SalesLineItem "0..*" --> "1" Product : target product
SalesTransactionRecord "0..*" --> "0..1" Customer : purchaser
```

Candy and toy are subconcepts of the product, and inherit the product ID. This inheritance does not mean creating a separate record of the same product, and no independent primary key is added to the subconcepts. The dictionary definition of the specialization has not been compared.

## 3. Associations and basis for multiplicity

### 3.1. Conditions that must hold for each association

The following table shows, for each association, the relationship type, multiplicity, and role name, and the business reason for them. The multiplicity is written in the order of the starting side and the destination side in the diagram.

| Association (starting point - destination) | Relationship type | Multiplicity     | Role name      | Business reason and basis                                                                                                                                                                                                                                                                                                                                               |
| ------------------------------------------ | ----------------- | ---------------- | -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Product - Candy                            | Inheritance       | —                | kind           | Candy is a kind identified and referenced as a product for sale, and also inherits the association with the sales line item. It is not a component of a product.                                                                                                                                                                                                        |
| Product - Toy                              | Inheritance       | —                | kind           | A toy is also a kind sold and traced as a product, and no identification unit separate from the product is set up. The classification boundary between candy and toy is confirmed when the dictionary is prepared.                                                                                                                                                      |
| Sales transaction record - Sales line item | Parent-child      | `1` to `1..*`    | consists of    | A line item always belongs to one sales transaction record and is not managed on its own. A finalized sales transaction record needs at least one line, and has multiple lines when multiple products are purchased. A sales transaction record being entered with 0 line items is out of scope because it is before finalization.                                      |
| Sales line item - Product                  | Reference         | `0..*` to `1`    | target product | What is sold on one line item is always one product. The same product appears in multiple sales and line items, and products that have not been sold are also managed, so a product has 0 or more corresponding line items. The product remains as a management unit separate from the sales transaction record.                                                        |
| Sales transaction record - Customer        | Reference         | `0..*` to `0..1` | purchaser      | At most one purchaser is identified per sale. For a cash sale to a walk-in customer, no purchaser is identified. A customer can be registered before purchasing and can purchase repeatedly, so the number of corresponding sales transaction records is 0 or more. The next section narrows down the condition under which the purchaser is required for credit sales. |

### 3.2. Consistency conditions that the diagram alone cannot express

- Make sales line items unique by the combination of sale ID and line number. The line number may be reused in another sales transaction record. Line items are not grouped by product ID alone, so each line can be identified even when the same product is sold on multiple lines.
- The product that a sales line item refers to must already be registered. The existence condition of the customer that a sales transaction record with a specified purchaser refers to is covered in “Unresolved matters” because it has not been compared with the customer ledger. So that past sales can be traced, do not change the product ID even when the name or price of the product changes. The parent-child line between the sales transaction record and the sales line item represents belonging in business terms, and this diagram does not define the cascading deletion of stored files.
- `0..1` from the sales transaction record to the customer is the range allowed across all sales. Following the sales transaction record in the [[specdojo:bdd-sample|Business Data Dictionary (Candy Shop Sales Management)]], a customer to be billed is required for credit sales, and that customer is limited to regular customers for whom the shop representative has approved the use of credit. Do not reinterpret an unspecified purchaser as a cash sale.

## 4. Referenced business data dictionaries

The following table shows, for each entity, the correspondence between the primary key and the items of the business data dictionary, and the state of comparison. “Not defined” means that the existing dictionary has no corresponding concept, and “not created” means that the dictionary planned to be referenced does not exist.

| Entity                   | Correspondence of the primary key                                                                                                                                                  | Referenced business data dictionary                                                                                                                                                   |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Product                  | Product ID → `product_id`. Unique within the range of products managed by the shop                                                                                                 | Product in the [[specdojo:bdd-sample\|Business Data Dictionary (Candy Shop Sales Management)]]                                                                                        |
| Candy and Toy            | Inherit `product_id` of the product. They use the same identification range as products as a whole, and the same ID is not assigned to different products for each kind            | Only the product key in the [[specdojo:bdd-sample\|Business Data Dictionary (Candy Shop Sales Management)]] has been compared. The subconcepts are not defined                        |
| Customer                 | Customer ID → reference item `customer_id` in the sales transaction record. It is assumed to be unique within the customer ledger, but the key of the ledger has not been compared | Planned ID `specdojo:bdd-customer` (not created). The customer ledger is out of scope in the existing [[specdojo:bdd-sample\|Business Data Dictionary (Candy Shop Sales Management)]] |
| Sales transaction record | Sale ID → `sale_id`. Unique across all sales of the shop                                                                                                                           | Sales transaction record in the [[specdojo:bdd-sample\|Business Data Dictionary (Candy Shop Sales Management)]]                                                                       |
| Sales line item          | Sale ID and line number → composite primary key of `sale_id` and `line_number`. The uniqueness of the line number alone is limited to within one sale                              | Sales line item in the [[specdojo:bdd-sample\|Business Data Dictionary (Candy Shop Sales Management)]]                                                                                |

## 5. Unresolved matters

The following table shows, for each open question that has not been compared, the interim handling, the condition for regarding it as resolved, and the places to correct when it is resolved.

| Open question                                           | Impact and current handling                                                                                                                                                                                                                                                                                            | Resolution condition and places to correct                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| ------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Dictionary definition of the specialization of products | The correspondence with the product key has been confirmed, but the classification boundary between candy and toy is not defined in the existing dictionary. Keep the inheritance in the diagram, and do not assert that the classification is exhaustive or exclusive                                                 | Resolved when the definition of the classification boundary is added to the dictionary and the inherited keys and associations have been compared. On resolution, correct the notes in “Conceptual class diagram”, the inheritance rows in “Associations and basis for multiplicity”, and the row for candy and toy in “Referenced business data dictionaries”                                                                                                                                                                                                  |
| Comparison with the customer ledger                     | _ASSUMPTION_: In the planned dictionary `specdojo:bdd-customer`, the customer ID is a unique key within the ledger. The reference name on the sales side has been confirmed, but the key and identification range of the reference have not been compared. Do not treat the association with the customer as finalized | Resolved when the customer dictionary is created and the following have been compared: the unit for identifying purchasers, the correspondence and uniqueness of `customer_id` and the existence condition of the reference, and the condition under which it is required for credit sales. On resolution, change the customer row in “Referenced business data dictionaries” to a link and add it to `based_on`, and revisit the purchaser row in “Associations and basis for multiplicity” and “Consistency conditions that the diagram alone cannot express” |
