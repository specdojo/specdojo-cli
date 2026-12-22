---
specdojo:
  id: specdojo:prj-scope-sample
  type: project
  status: draft
  rulebook: specdojo:prj-scope-rulebook
  based_on:
    - specdojo:prj-overview-sample
  supersedes: []
  translated_from:
    locale: ja
    source_hash: 8808c4fed1f20abd4fa246a1d5bcafb2ada510d0b8a7d74fea89fc0342d26e0a
    date: "2026-12-23"
---

# Project Scope: Kinuya Candy Shop Sales Management System

The expected benefits in the [[specdojo:prj-overview-sample|Project Overview]] are that sales, inventory, and sales on credit are handled with the same procedure even when the shop representative is absent, and that stockouts and inventory waste decrease. On the basis of these expected benefits, this document defines the boundary between what is in scope and what is out of scope in the initial release, so that stakeholders can agree on it.

## 1. Target business operations

To make it easier to continue over-the-counter sales in a single shop, this project covers sales records, in-shop inventory, and the management of sales on credit for regular customers.

- Record the over-the-counter sales of candy.
- Manage in-shop inventory, including receiving, stocktaking, and disposal.
- Check the basic information and outstanding credit balances of regular customers.
- Check the daily sales, low inventory, and outstanding credit balances.

For each user and stakeholder related to the target business operations, the following table shows in which situations they are involved, and what changes for them by including these operations in the scope.

| User / stakeholder                             | Situation of involvement                                                                                    | Impact on users                                                                                                                           |
| ---------------------------------------------- | ----------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Shop representative (`PO`)                     | Shopkeeping every business day, inventory checks before purchasing, and requests to buy on credit           | Can check on the spot which products are likely to run out and the outstanding credit balances, without relying on memory and a notebook  |
| Family user representative                     | Shopkeeping on days when the shop representative is absent                                                  | Can respond to requests to buy on credit and inquiries about inventory without putting them on hold until the shop representative returns |
| Developer                                      | The trial before the initial release, and receiving defect reports and correction requests during operation | Can check problems that occurred in the shop from the same records of sales, inventory, and sales on credit                               |
| Regular customer (does not operate the system) | Purchases on credit, and inquiries about the outstanding credit balance                                     | The wait for a check becomes shorter when the balance in the notebook and what the customer believes disagree                             |

## 2. Target system

For each system and deliverable that supports the target business operations, the following table shows the content it handles and the boundary of what this project takes on.

| Target                                           | Content                                                                                                                 | Boundary                                                                                                |
| ------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| Sales entry                                      | Selecting products, entering quantities, selecting the payment method, and sales records                                | Up to recording over-the-counter sales; accounting is not included                                      |
| Inventory management                             | Entry of receiving, stocktaking, entry of disposal and discounts, the inventory list, and checking low inventory        | Up to in-shop inventory; integration with suppliers is not included                                     |
| Management of customers and sales on credit      | Registering regular customers, recording outstanding credit balances, and checking balances                             | Handles only the minimum information needed to manage sales on credit, and holds no contact information |
| Records of sales, inventory, and sales on credit | The authoritative records of each business operation                                                                    | Updated through the correction procedure, and not changed from the simple reports                       |
| Simple reports                                   | List of daily sales, list of low inventory, and list of outstanding credit balances                                     | Generated from the authoritative records; aggregated values are not edited directly                     |
| Operation support                                | Minimal operation notes that let the shop representative and the family user representative refer to the same procedure | Up to making the operation common; the shop representative makes individual shopkeeping decisions       |

Providing the one tablet used in the shop, and the handwritten baseline records for one month before operation starts, are not included in the target system of this document. The tablet is handled as a dependency condition in the [[specdojo:prj-assumptions-constraints-dependencies-sample|Assumptions, Constraints, and Dependencies]], and the procedure for recording the baseline follows the assessment procedure in the [[specdojo:prj-success-criteria-and-acceptance-criteria-sample|Success Criteria and Acceptance Criteria]].

## 3. Target period

- The initial target period runs from the initial release of the minimum functions until continued recording for 2 weeks after operation starts is assessed. The assessment uses SC-02 of the [[specdojo:prj-success-criteria-and-acceptance-criteria-sample|Success Criteria and Acceptance Criteria]] (records of sales, inventory, and sales on credit are kept on 90% or more of business days), and the initial target period ends when the result of the assessment is available.
- Before the initial release, the scope is the development of the minimum functions needed for over-the-counter sales, inventory, and the management of sales on credit, the preparation of the operation notes, and the trial of the representative scenarios by the shop representative and the family user representative.
- In the 2 weeks after the initial release, the status of continued recording, missing functions, and the operation burden on the shop representative are checked, and candidate improvements for the next phase are organized.
- Checking the medium- and long-term indicators assessed 6 months and 12 months after operation starts (reduction in stockouts, inventory optimization, management of sales on credit, and shop continuity) is not included in the initial target period, and is handled as continuous improvement.
- _ASSUMPTION_: The initial release and the 2-week assessment are finished before the busy season (the summer vacation of schools) begins.
- The specific dates are _UNDECIDED_: they are decided in the plan for the initial release.

## 4. Out of scope

For each target not handled in the initial release, the following table shows the reason for excluding it and the condition for handling it later.

| Target (Out)                                  | Reason                                                                                                                    | Notes                                                                                       |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| Management of multiple shops                  | Adoption in the operation of a single shop has priority                                                                   | Considered in the next phase after adoption in operation                                    |
| E-commerce site and online orders             | Continued recording of over-the-counter sales has priority                                                                | Whether it is needed is decided after the effect on shop operations is checked              |
| Full-scale accounting integration             | The initial responsibility is limited to sales records and the management of sales on credit                              | The existing procedure substitutes for accounting                                           |
| Integration with supplier systems             | Basic data for purchasing decisions is still being accumulated, and the range of integration is not decided               | Considered after the issues for improving purchasing are organized                          |
| Automatic suggestion of purchasing quantities | The shop representative decides purchasing quantities, and the system supports recording and checking                     | Reconsidered after records accumulate and the medium- and long-term indicators are assessed |
| Management of customers' contact information  | Personal information of customers is kept to the minimum records inside the shop                                          | Reminders for payment of sales on credit are given in the existing face-to-face exchanges   |
| Complicated point program                     | Not adding to the in-shop procedure, and letting the shop representative use the system without hesitation, have priority | Reconsidered when the need becomes clear                                                    |

Records for days on which communication is lost are out of the scope of acceptance of the initial release, and are assessed by acceptance criteria added after acceptance. For the acceptance criteria to add and the assessment timing, follow “Exception conditions and unresolved matters” in the [[specdojo:prj-success-criteria-and-acceptance-criteria-sample|Success Criteria and Acceptance Criteria]]. The recording method is _UNDECIDED_: the shop representative (`PO`) decides it before initial operation starts, and it is reflected in this document.

## 5. Criteria for deciding boundaries

In the initial release, the top priority is that the recording of sales, inventory, and sales on credit in the shop does not stop.

When it is unclear, decide in the following order.

1. Give priority to business operations that the shop representative or the family user representative uses every day.
2. Give priority to what is directly needed for continued recording of sales, inventory, and outstanding credit balances.
3. Exclude functions that complicate the in-shop procedure from the initial scope.
4. Handle external integration and advanced analysis in the next phase, after recording is stable.

For example, the entry of inventory disposal is included by the second criterion, because it is directly needed for the records that measure inventory waste. The automatic suggestion of purchasing quantities is moved to the next phase by the fourth criterion, because it falls under external integration or advanced analysis.

## 6. Scope change policy

The following table shows where to propose adding to, removing from, or changing the scope, what is assessed, who decides, and where it is recorded.

| Item                    | Content                                                                                                                                                                                                                                                                                           |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Where to start a change | The shop representative, the family user representative, or the developer proposes it as a change request (`change-request`) item in the project register                                                                                                                                         |
| Impact assessment       | Check the in-shop procedure, operation time, timing of the initial release, data migration, and need for explaining again, and show whether the success criteria and acceptance criteria, the assumptions, constraints, and dependencies, the issues and approach, and the schedule need revision |
| Approver                | The shop representative (`PO`) makes the final decision. Business analysis (`BA`) organizes the impact on users and the acceptance viewpoints as information for the decision                                                                                                                     |
| Where to record         | Keep the reason for the decision and the range of impact in the proposed change request (`change-request`) item                                                                                                                                                                                   |

Follow the [[specdojo:pjr-rulebook|Project Register Rulebook]] for how to write a change request item.

When the scope is added to before the initial release, the proposer shows, together with the target to add, a target to defer or exclude, and it is checked whether the purpose of the initial release can be maintained. For example, if the monthly aggregation of outstanding credit balances is added, the extension of the display conditions of the list of low inventory is deferred to the next phase, and it is checked whether the initial release will be in time before the busy season.
