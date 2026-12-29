---
specdojo:
  id: specdojo:cdt-sample
  type: data
  status: draft
  rulebook: specdojo:cdt-rulebook
  supersedes:
    - specdojo:cld-sample
  translated_from:
    locale: ja
    source_hash: 18697f12d20d8ccda38391569e2b477bdf9cd0a639a3f54277feb6d1852ee3ca
    date: "2026-12-28"
---

# Product Category

This document defines the classifications with which the shop representative and the family user representative of the candy shop choose the shelf allocation, purchasing policy, and shelf labels of products by the same criteria.

## 1. Overview

- Business purpose: Separate the kind of product from the purchasing policy, and prevent the mistake of replenishing seasonal products by the same criteria as regular products, and inconsistent wording on shelf labels.
- Target entity: Product (`product`). The management unit and identification of products match the [[specdojo:bdd-sample|Business Data Dictionary (Candy Shop Sales Management)]].
- Scope of application: The “product category”, “handling category”, and “shelf label tag” used in the product ledger and on the shelf labels of the shop. Choose exactly one product category and one handling category; attach shelf label tags only when needed, and more than one may be attached.
- Users and decisions: The shop representative decides the meaning of the categories and the classification of each product. The family user representative refers to the categories when purchasing and shopkeeping, and replenishes according to the determined replenishment policy.
- Boundary of responsibilities: The three classifications are for shop operations before implementation, and attributes not defined in the business data dictionary are not treated as implemented. Check the tax rate category, storage temperature, and best-before date for each product, and do not decide the tax rate or storage method from this classification alone.

## 2. Classification definition

The three attribute names for the product category, handling category, and shelf label tag are names for identifying the classification axes of the product ledger, and do not define a data structure. For the product category and the handling category, no implementation or schema defines the allowed values, and this document is the authoritative source for the business. The current values of the shelf label tags are managed in the product ledger, and this document does not contain a fixed list of values.

### 2.1. Product category

| Item to define                               | Content                                                                                                                                                                                    |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Target entity                                | Product (`product`)                                                                                                                                                                        |
| Name of the classification definition        | Product category (`product_type`)                                                                                                                                                          |
| Type                                         | Business classification                                                                                                                                                                    |
| Reference to the authoritative source (SSOT) | None (standalone definition). “Selecting the product category” in this document is the authoritative source                                                                                |
| Description                                  | A category with which the shop representative decides the shelf allocation by the main use of the product. It does not divide products by the need for refrigeration or the season of sale |

### 2.2. Handling category

| Item to define                               | Content                                                                                                                                                                                                                   |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Target entity                                | Product (`product`)                                                                                                                                                                                                       |
| Name of the classification definition        | Handling category (`handling_type`)                                                                                                                                                                                       |
| Type                                         | Business classification                                                                                                                                                                                                   |
| Reference to the authoritative source (SSOT) | None (standalone definition). “Selecting the handling category” in this document is the authoritative source                                                                                                              |
| Description                                  | A category with which the shop representative decides whether to purchase the product under a policy of continuous replenishment, a limited period, or trial introduction. Choose it independently of the kind of product |

### 2.3. Shelf label tag

| Item to define                               | Content                                                                                                                                                                                                                                   |
| -------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Target entity                                | Product (`product`)                                                                                                                                                                                                                       |
| Name of the classification definition        | Shelf label tag (`shelf_tags`)                                                                                                                                                                                                            |
| Type                                         | Dynamic classification                                                                                                                                                                                                                    |
| Reference to the authoritative source (SSOT) | The “shelf label tag management field” of the paper product ledger kept by the shop representative. Additions, changes, and retirement follow “Managing shelf label tags” in this document                                                |
| Description                                  | An optional classification that shows features to draw attention to on the sales floor. The shop representative can add and remove tags during operation, and they are not used in place of the product category or the handling category |

## 3. Business meaning and use of values

### 3.1. Selecting the product category

| Value   | Classification name | Display name | Description and condition that must hold                                                                                                                                              |
| ------- | ------------------- | ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `snack` | Snack               | Snack        | Candy and sweets whose main use is eating. Use `drink` for products to drink; do not change the category because of the picture on the package or whether the product is refrigerated |
| `toy`   | Toy                 | Toy          | Non-food products whose main use is play. Includes stickers, spinning tops, fireworks, and so on. Do not classify a product to eat as a toy only because a prize comes with it        |
| `drink` | Drink               | Drink        | Soft drinks and bottled juices whose main use is drinking. Includes drinks sold at room temperature, and does not include refrigerated sweets                                         |

The display names of the product category are the same as the classification names.

For a product that combines a sweet and a toy, the shop representative checks the main use from the product description and how it is presented on the sales floor. When the use cannot be narrowed down to one, the family user representative does not assign a category by guessing, and the shelf allocation is put on hold until the shop representative decides the handling. Likewise, do not put a product that does not fit the three existing categories into one of them for convenience; check whether a category needs to be added.

### 3.2. Selecting the handling category

| Value          | Classification name  | Display name  | Description and condition that must hold                                                                                                                                                                                                           |
| -------------- | -------------------- | ------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `staple`       | Regular product      | ★Regular      | A product that the shop representative decided to keep on the shelf all year round and replenish continuously. It is a product for which a reorder point is to be set. Good sales alone do not automatically make a product regular                |
| `seasonal`     | Seasonal product     | Seasonal only | A product for which the shop representative sets a sales period, and which is purchased only within that period. At the end of the period, additional purchasing is stopped, and the shop representative decides how to handle the remaining goods |
| `experimental` | Experimental product | Trial         | A product introduced for the first time to gather information for the decision on whether to keep handling it. The sales in the 30 days after receipt are checked, and the shop representative decides the policy on continuing                    |

#### 3.2.1. When conditions overlap

1. For a product whose sales period is limited, `seasonal` takes priority even when it is newly introduced. Even when the period is extended, do not make it `staple` unless year-round replenishment has been decided.
2. Make a new product that is not limited to a period, and for which continued handling is undecided, `experimental`. Do not change it to `staple` only because 30 days have passed since receipt; put additional purchasing on hold while waiting for the decision.
3. Make the product `staple` at the point when the shop representative decides on year-round replenishment. Do not choose it only by how new the product is or by its sales volume.

#### 3.2.2. When changing the category

- The shop representative records the reason for the change and the effective date in the product ledger, and tells the family user representative the new replenishment policy. Do not change the product ID. The shop representative or family user representative who is shopkeeping replaces the shelf label in the shop with the display name of the new handling category (`★Regular` / `Seasonal only` / `Trial`) by the effective date.
- When changing from `experimental` to `staple`, check that the reorder point is set. Do not read an unset value as zero and go ahead with the replenishment decision.
- When the shop stops handling a product, do not force it into another category; stop additional purchasing. Treat the end of handling as management of what is sold, not as a kind of product, and keep the past records.

### 3.3. Concrete examples of decision boundaries

| Situation                                                                         | Selection result and next decision | Basis for the boundary                                                                                                   |
| --------------------------------------------------------------------------------- | ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| Sell bottled juice that is replenished all year round on a room-temperature shelf | `drink` / `staple`                 | Choose by the use of drinking and the policy of year-round replenishment. Check the storage temperature for each product |
| Purchase for the first time fireworks sold only in summer                         | `toy` / `seasonal`                 | Non-food product for play. The limited period takes priority even for a new introduction                                 |
| Introduce a new candy for which continued handling is not decided                 | `snack` / `experimental`           | Used for eating. After the 30-day check following receipt, the shop representative decides the policy on continuing      |

### 3.4. Managing shelf label tags

| Management item                 | Convention                                                                                                                                                                                                                                                                                                                            |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Management source               | The shelf label tag management field of the paper product ledger is the authoritative source, and the same name is copied to the shelf label. Do not create a new tag only on a shelf label                                                                                                                                           |
| Permission to create and change | The shop representative decides on adding, renaming, and archiving. The family user representative may attach registered, active tags to products and remove them, and asks the shop representative when a tag needs to be created or merged                                                                                          |
| Naming convention               | Use a short Japanese name from which visitors can understand the feature, and do not use product names or personal names. Do not create a tag with the same meaning as an existing one; use the existing name. Do not use “Regular”, “Seasonal only”, or “Trial”, because they are confused with the display of the handling category |
| Renaming and merging            | Renaming with the same meaning carries over the existing references, and the product ledger and the shelf labels are aligned. When the meaning changes, create a separate tag, and do not rewrite the old tag as if it had had the same meaning                                                                                       |
| Deletion and archiving          | A tag referenced from products or past records is not deleted but archived. Stop new assignment from then on, and keep the existing references and the meaning at that time so that they can be checked. Only an unused tag registered by mistake can be deleted                                                                      |

For example, the shop representative can register “Small portions” as a shelf label expression for products that can be handed out in small amounts, but it is not a required tag. The absence of a tag does not affect the selection of the product category or the handling category.

## 4. Relationships with related specifications

The following table shows, for each related specification, which part of the classification in this document it corresponds to and what to check when you make a change.

| Related specification                                                                           | Relationship with the classification and what to check on a change                                                                                                                                                                                                                                                                                                                                                         |
| ----------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [[specdojo:bdd-sample\|Business Data Dictionary (Candy Shop Sales Management)]]                 | Refer to it for the product (`product`) and the reorder point (`reorder_point`). The classification attributes and the management structure of the tags in this document are not defined in the dictionary. When they are systematized, define the structure in the dictionary, and when an implementation or schema holds the allowed values, switch the method by which this document refers to the authoritative source |
| [[specdojo:gl-sample\|Glossary (Sales, Inventory, and Credit Management at Kinuya Candy Shop)]] | Refer to it for the meanings of “regular product” and “reorder point”. When changing the condition that must hold for a regular product, check that it does not contradict the policy of keeping the product on the shelf and replenishing it, and what the reorder point is used for                                                                                                                                      |
| [[specdojo:br-sample\|Inventory Shortage Decision]]                                             | Refer to it when deciding on a shortage of a regular product based on the reorder point. Leave the formula and the handling of incomplete input to that rule. The shop representative decides on additional purchasing of seasonal and experimental products according to the handling policy                                                                                                                              |
| [[specdojo:uis-sample\|Sales Registration Screen UI Specification]]                             | Refer to it for the identification of products to sell and the checkout operations. This document does not define an edit screen for product classifications or the calculation of tax rates. When a change of classification is to be reflected in the checkout, check separately the relationship with the tax rate category of each product                                                                             |
