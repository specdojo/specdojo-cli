---
specdojo:
  id: specdojo:br-sample
  type: rule
  status: draft
  rulebook: specdojo:br-rulebook
  translated_from:
    locale: ja
    source_hash: 46849c878f4c88a073cf412721d395e7de28b419d64dab888456f9db04061299
    date: "2026-12-23"
---

# Kinuya Candy Shop: Inventory Shortage Decision

For the regular products subject to the inventory check, decide whether the sellable quantity, which is the inventory minus the reserved units, is below the reorder point.

## 1. Overview

- Business value: Even when someone other than the shop representative minds the shop, they get the same decision from the same inventory and can notice stockouts of popular products.
- Users and situations of application: Used when the shop representative or the family user representative checks inventory, at the point when the inventory quantity, reserved quantity, and reorder point of a product are all available.
- Scope of application: For one regular product of a single shop, compare the numbers of units at the same time of checking. The values are for learning.
- Out of scope: Replenishment decisions for products other than regular products, how the reorder point is decided, order quantities, suppliers, approval of orders, inventory updates, and whether a sale is allowed.

## 2. Inputs

The following table shows the inputs used for the decision and the handling when they are missing.

| Input          | Conceptual data / field    | Purpose of use                                    | Applicability and missing-value handling                                       |
| -------------- | -------------------------- | ------------------------------------------------- | ------------------------------------------------------------------------------ |
| Target product | Product identifier         | Map the inputs and the result to the same product | Required                                                                       |
| Inventory      | Inventory quantity (units) | Starting point of the sellable quantity           | Required. The total including reserved units                                   |
| Reservation    | Reserved quantity (units)  | Exclude units already reserved                    | Required. State 0 explicitly when there are no reservations                    |
| Product        | Reorder point (units)      | Boundary regarded as a shortage                   | Required. 0 is also a valid value; do not use it as a substitute for “not set” |

## 3. Rules (decisions / calculations)

### 3.1. Decision rules

#### 3.1.1. R-01 Check the inputs

Check the inputs in the order shown in “Exceptions / abnormal cases”, and if any input is invalid, do not perform the subsequent calculations.

#### 3.1.2. R-02 Calculate the sellable quantity

Calculate the sellable quantity as “inventory quantity − reserved quantity”. Even when the reserved quantity exceeds the inventory quantity, do not round the negative value to 0 and do not treat it as invalid input; use it for the decision. Adjusting reservations is out of scope.

#### 3.1.3. R-03 Decide on a shortage

If the sellable quantity is less than the reorder point, the decision is “Shortage”; if it is equal or greater, the decision is “No shortage”.

### 3.2. Decision examples

The following table shows the rules applied and the expected result for each set of inputs. The product identifier is `ITEM-A`, and examples whose expected result starts with `E-` do not return a decision value.

| Example | Inputs and premises (inventory quantity / reserved quantity / reorder point, unit: units) | Applied rules  | Expected result                                                              |
| ------- | ----------------------------------------------------------------------------------------- | -------------- | ---------------------------------------------------------------------------- |
| 1       | 12 / 3 / 10                                                                               | `R-02`, `R-03` | Sellable quantity 9, Shortage                                                |
| 2       | 13 / 3 / 10                                                                               | `R-02`, `R-03` | Sellable quantity 10, No shortage (exactly at the boundary)                  |
| 3       | 0 / 0 / 0                                                                                 | `R-02`, `R-03` | Sellable quantity 0, No shortage                                             |
| 4       | 2 / 4 / 0                                                                                 | `R-02`, `R-03` | Sellable quantity −2, Shortage (reservations exceed inventory)               |
| 5       | 8 / not set / 10                                                                          | `R-01`         | `E-01`                                                                       |
| 6       | 8 / 0.5 / 10                                                                              | `R-01`         | `E-02`                                                                       |
| 7       | −1 / 0 / 10                                                                               | `R-01`         | `E-03`                                                                       |
| 8       | −1 / not set / 10                                                                         | `R-01`         | `E-01` comes first. `E-03` is shown in the reassessment after the correction |
| 9       | Product identifier not set, 8 / 0 / 10                                                    | `R-01`         | `E-01`. The result cannot be associated with a product                       |

## 4. Outputs

The following table shows the items that this rule returns and their consumers.

| Output            | Meaning, unit, or category                                   | Consumer                                                  |
| ----------------- | ------------------------------------------------------------ | --------------------------------------------------------- |
| Target product    | Product identifier of the input                              | Comparison by the person who checked the inventory        |
| Sellable quantity | Number of units excluding reserved units. It can be negative | Confirming the reason for the shortage                    |
| Shortage decision | “Shortage / No shortage”. It does not finalize an order      | Consideration of replenishment by the shop representative |
| Invalid input     | Exception ID and names of the applicable fields              | Correction by the person who entered the input            |

For invalid input, return only the exception ID and the field names, and do not treat being unable to decide as “No shortage”.

## 5. Exceptions / abnormal cases

The following table shows the handling and the user's next action for each type of invalid input.

| ID     | Situation                               | Handling                                        | User's next action                                                 |
| ------ | --------------------------------------- | ----------------------------------------------- | ------------------------------------------------------------------ |
| `E-01` | One of the required fields is not set   | Return the names of the fields that are not set | Enter them. Confirm the reorder point with the shop representative |
| `E-02` | One of the quantities is not an integer | Return the field names. Do not convert or round | Enter the values again as numbers of units                         |
| `E-03` | One of the quantities is negative       | Return the names of the negative fields         | Check and correct the records                                      |

For every exception, do not decide; the person who entered the input corrects it and has the decision made again. When the invalid inputs are of multiple types, return the first type in the order `E-01` → `E-02` → `E-03`, and show all fields of that type. When the caller cannot obtain an input, it must not fill in the value by guessing and call this rule.

## 6. Notes / future issues

There are no unresolved matters. The condition for approving this rule is that the expected results of decision examples 1–9 can be derived uniquely from the order of `R-01`–`R-03` and `E-01`–`E-03`.
