---
specdojo:
  id: specdojo:bac-sample
  type: requirement
  status: draft
  rulebook: specdojo:bac-rulebook
  based_on:
    - specdojo:prj-success-criteria-and-acceptance-criteria-sample
    - specdojo:bes-sample
  translated_from:
    locale: ja
    source_hash: a0ddb446fe935bdd57f2f94dd660726c2035af7c9a9d2a9b3b6f6faa13f14079
    date: "2027-01-02"
---

# Kinuya Candy Shop: Business Acceptance Criteria for Cash Sales

## 1. Overview

This is a completed example for a BA who creates a BAC for the first time, and for the people who take it over for approval, design, and acceptance testing. Follow “Content requirements” in the [[specdojo:bac-rulebook|Business Acceptance Criteria Rulebook]] for the structure and the conditions for quality judgment, inspection, and finalization. Follow “Maintenance rules” in the [[specdojo:sample-authoring-standard|Sample Authoring Standard]] for the consequential updates when the rulebook or the shared context changes.

This document defines as acceptance criteria that the shop representative or the family user representative can finalize a cash sale, compare the sales record with the change in inventory, and hand off the shopkeeping. It reduces the burden of relying on the memory of the shop representative and copying to a notebook, and makes it possible to confirm the same sales result even when a family member is in charge.

- Mapping to value: BAC-01 confirms the value of being able to compare the records of sales and inventory, and BAC-02 and BAC-03 confirm the value of handing off a purchase that cannot be sold without finalizing it by mistake.
- Usage situation and scope: In a single shop with one device, from preparing the products and quantities to purchase, through agreement on the amount due and receipt of cash, to checking the records of the sale and inventory.
- Out of scope: Credit sales, cashless payment, returns, corrections after finalization, purchasing, and continuing sales offline.
- Basis: AC-01 (one sales record is created) and SC-06 (handoff notes for unfinished matters) in the [[specdojo:prj-success-criteria-and-acceptance-criteria-sample|Success Criteria and Acceptance Criteria]], limited to cash sales and worked out in detail. Follow “Conditions for occurrence” in the [[specdojo:bes-sample|Business Event: Finalization of an Over-the-Counter Cash Checkout]] for when the finalization of a sale is accomplished. The sales process `bps-sales-order-flow`, which defines how inventory is updated and what happens at a stop, is not bundled, so it is filled in with the following assumptions.

_ASSUMPTION_: At finalization, one sale is recorded, and inventory is reduced by the quantity sold. When inventory is insufficient or an input is missing, the sale is not finalized; once the shortfall is resolved, the flow returns to checking the same purchase content. This assumption is a business assumption for learning until `bps-sales-order-flow` is defined, and is not an approved specification of an actual shop. Decided by: the shop representative (PO); decided when: before applying to an actual project.

_ASSUMPTION_: For a purchase that is not finalized, the known products and desired quantities, the missing information, and what to confirm next are left in the handoff notes. When it is agreed to cancel the purchase, the cancellation is written and the purchase is removed from what will be resumed. The sales record, inventory record, and handoff notes are logical names of evidence, and this example does not define their storage format. Decided by: the shop representative (PO); decided when: before applying to an actual project.

The following table shows what each stakeholder in the acceptance criteria confirms and agrees on.

| Role                       | What to confirm and agree on                                                                                                                              |
| -------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Family user representative | Even when the shop representative is absent, the sales records, inventory, and content of purchases that are not finalized can be compared and handed off |
| Shop representative        | The conditions for finalizing a sale, the conditions for stopping a sale, and the next action after a stop are approved as business                       |
| Peer reviewer              | The expected results can be confirmed from the start state of each scenario and the records after finalization                                            |
| Developer                  | The business conditions are handed off to design and operation checks, and the authoritative sources for input fields and storage structures are prepared |

## 2. Acceptance criteria

As common premises, the shopkeeper on duty is the shop representative or the family user representative. Product A is a product that can be sold; its unit price is a final selling price of 30 yen, and its inventory at the start is 5 units. Check each case from an independent start state. The device and the records can be used without trouble. This example does not define the calculation method, tax category, or storage structure.

### 2.1. BAC-01 Finalize a cash sale and compare the records

Basis: AC-01, and “Conditions for occurrence” and “Factual data” (product line items, amount due, amount received, and change) of the finalization of a cash checkout. The reduction of inventory is an assumption in the overview.

#### 2.1.1. Premises

- Start state: The visitor has agreed on the amount due, and cash of that amount has been received.
- Inputs: Product A and a purchase quantity within the inventory quantity are decided.

#### 2.1.2. Operation

- The shopkeeper on duty checks the product and quantity, the amount due, the amount received, and that there is no change, and finalizes the sale.

#### 2.1.3. Expected results

- Changes in states and records: In each case, the sales record and the change in inventory are mapped to the same sale. The next shopkeeper on duty can distinguish purchases that have been sold from purchases that are not finalized.

The following table shows the conditions of each case and the expected results observed after the sale is finalized.

| Case ID | Conditions and inputs                                                                                                                          | Expected result (observation point)                                                                                     |
| ------- | ---------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| C-01    | The family user representative sells 2 units of Product A with an amount due of 60 yen and an amount received of 60 yen                        | One sales record of Product A, quantity 2, and sales amount 60 yen remains, and inventory goes from 5 units to 3 units  |
| C-02    | The shop representative sells 5 units of Product A, the same as the inventory, with an amount due of 150 yen and an amount received of 150 yen | One sales record of Product A, quantity 5, and sales amount 150 yen remains, and inventory goes from 5 units to 0 units |

#### 2.1.4. Assessment method

For each row, the verifier checks the specified comparison items at the evidence location; if every row matches the expected results, BAC-01 passes.

| Corresponding expected result / case ID | Verifier                   | When to check                           | Where to observe (evidence)    | What to compare against                                                                                             |
| --------------------------------------- | -------------------------- | --------------------------------------- | ------------------------------ | ------------------------------------------------------------------------------------------------------------------- |
| C-01, C-02                              | Peer reviewer              | Immediately after the sale is finalized | Sales record, inventory record | Product, quantity, amount, and number of records, and the difference in inventory from the start                    |
| Changes in states and records           | Family user representative | At the change of shopkeepers            | Sales record, handoff notes    | Explains the content that has been sold and the purchases that are not finalized, distinguishing one from the other |

### 2.2. BAC-02 When inventory is insufficient, return to confirmation without finalizing the sale

Basis: The assumption in the overview for when inventory is insufficient; SC-06 for the handoff. While there is no record of finalization, the finalization of a cash checkout does not occur (“Conditions for occurrence”).

#### 2.2.1. Premises

- Start state: The sale is not finalized, and cash has not been received yet.
- Differences from the common premises: The desired purchase quantity of Product A is 6 units, which exceeds the inventory of 5 units.

#### 2.2.2. Operation

- The shopkeeper on duty compares the desired quantity with the inventory and tries to proceed with the sale.

#### 2.2.3. Expected results

- What is not finalized at a stop: The sale remains unfinalized, no sales record is added, and inventory stays at 5 units. The shopkeeper on duty can see the target product and that it is 1 unit short. The shopkeeper on duty can explain the shortfall to the visitor and confirm whether to change the quantity or cancel the purchase.
- Handoff: At the change of shopkeepers, Product A, the desired 6 units, the shortfall of 1 unit, and that the visitor's confirmation of a quantity change or cancellation is pending are left in the handoff notes, and can be passed to the next person in charge as content that is not finalized.
- When a quantity change is agreed on: Once the visitor agrees to change to 2 units, confirm the amount due and the receipt of cash, and then proceed to the sale equivalent to C-01 of BAC-01. No sales record with the desired quantity of 6 remains.
- When cancellation of the purchase is agreed on: Update the handoff notes to canceled, add no sales record, and keep the inventory at 5 units.

#### 2.2.4. Assessment method

Check the quantity change and the cancellation of the purchase from independent start states. For each row, the verifier checks the specified comparison items at the evidence location; if every row matches the expected results, BAC-02 passes.

| Corresponding expected result / case ID        | Verifier                   | When to check                                  | Where to observe (evidence)                              | What to compare against                                                                  |
| ---------------------------------------------- | -------------------------- | ---------------------------------------------- | -------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| What is not finalized at a stop                | Peer reviewer              | Immediately after the stop                     | Display of the shortfall, sales record, inventory record | Desired quantity of 6 units, and the inventory of 5 units and sales records at the start |
| Handoff                                        | Family user representative | At the change of shopkeepers                   | Handoff notes                                            | Explains the target product, the shortfall, and the next confirmation action             |
| When a quantity change is agreed on            | Peer reviewer              | When the sale is finalized after the agreement | Handoff notes, sales record, inventory record            | Inventory of 3 units and one sales record (equivalent to C-01)                           |
| When cancellation of the purchase is agreed on | Peer reviewer              | After the agreement on cancellation            | Handoff notes, sales record, inventory record            | The entry of the cancellation, and inventory of 5 units with no sales record added       |

### 2.3. BAC-03 Hand off a purchase that lacks required information without finalizing it

Basis: The situation that does not meet item 2 of “Conditions for occurrence” (confirmation of product line items and purchase content) of the finalization of a cash checkout. The basis for the stop and handoff is the missing-input assumption in the overview and SC-06.

#### 2.3.1. Premises

- Start state: The sale is not finalized, and cash has not been received.
- Differences from the common premises: As in the case table of the expected results (C-03 and C-04), the product or quantity needed for the sale is not known.

#### 2.3.2. Operation

- The shopkeeper on duty confirms the purchase content, and if anything is missing, tells the visitor or the next shopkeeper on duty what to confirm.

#### 2.3.3. Expected results

- What is not finalized at a stop: In both cases, no sales record is added, and inventory stays at 5 units.
- Handoff: The shopkeeper on duty can write in the handoff notes the information already known and that confirmation of the product or quantity is pending, and hand it off to the next person in charge, distinguished from finalized sales.
- Condition to resume: When the missing information is resolved and the purchase becomes Product A, quantity 2, confirm the amount due and the receipt of cash, and then the flow can proceed to the sale equivalent to C-01 of BAC-01. Do not keep the purchase details from the period of missing information as a separate sale.

The following table shows the conditions for each kind of missing information and the expected results observed at a stop.

| Case ID | Conditions and inputs                                                | Expected result (observation point)                                                                              |
| ------- | -------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| C-03    | The quantity 2 is known, but the target product cannot be identified | It is clear that the target product must be confirmed, and the sale is not finalized by guessing another product |
| C-04    | Product A is known, but the quantity is unknown                      | It is clear that the quantity must be confirmed, and the sale is not finalized with a provisional quantity       |

#### 2.3.4. Assessment method

For each row, the verifier checks the specified comparison items at the evidence location; if every row matches the expected results, BAC-03 passes.

| Corresponding expected result / case ID     | Verifier                   | When to check                                                         | Where to observe (evidence)    | What to compare against                                                                            |
| ------------------------------------------- | -------------------------- | --------------------------------------------------------------------- | ------------------------------ | -------------------------------------------------------------------------------------------------- |
| C-03, C-04, What is not finalized at a stop | Peer reviewer              | At the stop                                                           | Sales record, inventory record | Sales records and inventory of 5 units at the start                                                |
| Handoff                                     | Family user representative | At the change of shopkeepers                                          | Handoff notes                  | Information already known, missing information, what to confirm next, and that it is not finalized |
| Condition to resume                         | Peer reviewer              | When the sale is finalized after the missing information is filled in | Sales record, inventory record | The expected values of C-01, and that there is no sales record from while information was missing  |

## 3. Notes / future issues

The following table shows, for each open question that remains before acceptance is finalized, the impact on acceptance, the decision maker, the resolution condition, and where it is tracked.

| Open question                                                               | Affected scenarios and impact on acceptance                                                                                                                                                                                                           | Owner and decision maker                                                                                                                                                             | Decision timing and resolution condition                                                                                                                                  | Where it is tracked                                                                                                                 |
| --------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| _ASSUMPTION_: Sales conditions and numeric values for learning              | BAC-01 to BAC-03 are a completed example that shows the level of detail, not an acceptance track record of an actual shop                                                                                                                             | The BA organizes the assumptions, the shop representative (PO) makes the business decisions, and the developer (DEV) prepares the trial                                              | Before applying to an actual project, replace the business assumptions with approved specifications, and prepare the target product and quantity and the handoff notes    | Together with connecting the specifications below, a candidate for registration in the project register (PJR) of the actual project |
| _ASSUMPTION_: Sales process, and contracts for inputs and records           | `bps-sales-order-flow`, the basis for updating inventory and for stops, is not bundled; the difference in inventory in BAC-01, and BAC-02 and BAC-03, rest on assumptions. Until it is connected, acceptance for actual operation cannot be finalized | The BA adds the sales process to `based_on`, and DEV prepares the contracts. The shop representative (PO) approves the business conditions, and the peer reviewer (QE) compares them | Before acceptance is carried out, the basis of each scenario and the evidence of sales, inventory, and handoffs can be traced, and all expected results can be judged     | The BA passes the impact on the acceptance hold to the PM. After registration, see the PJR ticket of the actual project             |
| _UNDECIDED_: Continuing sales when communication or recording is impossible | Falls outside the premise of normal operation of BAC-01 to BAC-03. Acceptance of that path is on hold, and passing the current scenarios does not substitute for it                                                                                   | The BA organizes the impact, the technical mentor (ARC) presents recovery options, and the shop representative (PO) decides whether to continue                                      | Before the path is added, approve how unfinalized transactions are reconciled and the conditions to resume, and QE confirms the expected results of stops and resumptions | A candidate for risk registration with the PM. The PJR ticket of the actual project is not bundled                                  |

Returns and corrections after finalization will be covered in separate scenarios in the future. Add them after the shop representative decides the necessity and the business handling, and do not mix them into the current sales conditions.
