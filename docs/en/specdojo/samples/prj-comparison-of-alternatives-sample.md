---
specdojo:
  id: specdojo:prj-comparison-of-alternatives-sample
  type: project
  status: draft
  rulebook: specdojo:prj-comparison-of-alternatives-rulebook
  based_on:
    - specdojo:prj-scope-sample
    - specdojo:prj-issues-and-approach-sample
    - specdojo:prj-assumptions-constraints-dependencies-sample
  supersedes: []
  translated_from:
    locale: ja
    source_hash: 2cbac802574da111538ef844516c634959df6a4e835084c1de30049360376f31
    date: "2026-12-25"
---

# Comparison of Alternatives: Kinuya Candy Shop Sales Management System

This document compares solution methods and decides what to try and the revision triggers, so that sales, inventory, and sales on credit can continue to be recorded even when someone other than the shop representative minds the shop.

## 1. Comparison purpose and premises

The following table shows the decision compared in this document, and what that decision includes and does not include.

| Decision ID | Comparison layer                    | What to decide                                         | What not to decide                                                  |
| ----------- | ----------------------------------- | ------------------------------------------------------ | ------------------------------------------------------------------- |
| D-01        | Business and system solution method | The method for improving P-01 to P-03, and what to try | Individual products, development methods, and work management tools |

Basis materials:

- [[specdojo:prj-scope-sample|Project Scope]]: The initial scope is sales, inventory, sales on credit, and simple reports. E-commerce, accounting, integration with suppliers, and multiple shops are out of scope.
- [[specdojo:prj-issues-and-approach-sample|Project Issues and Approach]]: P-01 inconsistent records, P-02 burden of checking balances, and P-03 delay in noticing low stock.
- [[specdojo:prj-assumptions-constraints-dependencies-sample|Assumptions, Constraints, and Dependencies]]: one tablet, operation close to the current procedure, cost approval, and the decision on the policy for a loss of communication.

_ASSUMPTION_: The guideline for evaluating the period is two weeks from the approval to start preparation (not the date of the initial release). Until the limits of expenditure and work time and the specific dates are decided in U-01 to U-03 of the [[specdojo:pm-plan-sample|Project Management Plan]], do not start unapproved expenditure or work.

The alternatives to compare are selected for each candidate category in the following table from those that meet the criterion.

| Candidate category           | Criterion for including a candidate                                                                                              |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Non-system measure           | Can improve P-01 to P-03 with paper records and procedures alone                                                                 |
| General-purpose digital tool | Can record, search, and aggregate on a tablet without building a dedicated system                                                |
| Existing product or service  | Handles sales and inventory with existing functions, and can make up a complete operation that includes managing sales on credit |
| Custom build                 | Can build the minimum functions suited to the procedures specific to the shop and the initial scope                              |

ALT-02 was added after checking [editing](https://support.google.com/docs/answer/6000292) and [downloading](https://support.google.com/docs/answer/49114) in the official help of Google Sheets, and ALT-03 after checking the inventory updates linked to sales in the official help of [Square](https://squareup.com/help/jp/ja/article/8331-set-up-inventory-tracking) (checked on: 2026-11-26). Checking the official help only shows whether a function exists; it does not prove that the alternative represents the market of its category or suits the shop. Products are compared in a separate layer if the existing-service alternative remains.

## 2. Alternatives compared

### 2.1. D-01: Business and system solution method

All alternatives handle the records and lists of the initial scope, and include the daily check and handoff (A-03 of the issues and approach). ALT-01 and ALT-04 correspond to A-02 and A-01 of the issues and approach. The following table shows the category, path to solving the issue, and main components of each alternative.

| Alternative ID | Alternative                                             | Category                     | Path to solving the issue                                                                                        | Main components                                                               |
| -------------- | ------------------------------------------------------- | ---------------------------- | ---------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| ALT-01         | Standardization of paper forms and procedures           | Non-system measure           | Unify the forms and the daily check, and reduce variation when the shopkeeper changes                            | Unified forms, operation notes, and checks by manual calculation              |
| ALT-02         | Simple management with a shared spreadsheet             | General-purpose digital tool | Check balances and inventory by recording in shared sheets and aggregating with formulas                         | Ledgers of sales, inventory, and sales on credit; input rules                 |
| ALT-03         | Use of an existing POS and inventory management service | Existing product or service  | Make up a complete set from existing sales and inventory functions and a supplementary means for sales on credit | POS, inventory, supplementary credit ledger, and reconciliation               |
| ALT-04         | Custom build of a minimum sales management system       | Custom build                 | Bring everything together to suit the recorded items and operations of the shop                                  | Sales registration, inventory, outstanding credit balance, and simple reports |

## 3. Evaluation axes and evaluation criteria

`High` / `Middle` / `Low` are in the order favorable to adoption. When there is no information, use “Not assessed”, and do not substitute a middle evaluation. The required tasks for business fit are six tasks in total: recording sales, checking inventory, and checking balances, by each of the shop representative and the family user representative (hereafter both representatives). The following table shows the assessment criterion for each evaluation axis, and the issue or constraint as its basis.

| Evaluation axis                  | Assessment criterion (High / Middle / Low)                                                                                                                                                                                            | Issue or constraint as the basis       |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------- |
| Effect                           | Provides the 3 capabilities of unified records, balance search, and noticing low stock from the same records / 2 capabilities / 1 capability or fewer                                                                                 | P-01 to P-03                           |
| Cost                             | Both cash expenditure and work time are within 80% of the approved limits / both are within the limits, but at least one of them exceeds 80% / at least one exceeds the limit. Not assessed while the limits are undecided            | ACD-C02, U-01 and U-02                 |
| Period                           | Preparation of the trial candidate takes 7 days or less / 8 to 14 days / more than 14 days. Estimated after the limits are approved                                                                                                   | Guideline of two weeks, U-03           |
| Risk                             | Reconciliation and recovery have been verified on all paths of wrong records, stoppage, and missed migration / there are measures and conditions to check, but they are not verified / there is a path without a measure              | P-01 and P-02, ACD-A02 and D03         |
| Business fit                     | Both representatives complete the required tasks without support / complete them with support / cannot complete at least one (including usability)                                                                                    | P-01, current procedure and one tablet |
| Technical feasibility            | It has been confirmed that the device, migration, and external dependencies hold / there is a path to realization, but it is waiting for verification / there is a dependency that does not hold                                      | ACD-D01 to D04                         |
| Data migration and reversibility | Comparison of all items with the original notebook, and taking out the data and restoring it to paper, have been verified / the method is defined and waiting for verification / there is no method of restoring balances and history | P-02, existing notebook                |
| Operability and maintainability  | A successor completes handoff, item changes, and recovery alone / there is a procedure, but support is needed / an owner or a procedure cannot be provided                                                                            | P-01, small team                       |

Neither weights nor a weighted total is used. Alternatives with `Low` for effect or business fit are removed from the main method, and the rest are compared in the order of effect, business fit, and risk to choose what to try. Formal adoption requires that all axes are `Middle` or higher with none not assessed, and that the acceptance and trial conditions pass (the formal adoption gate). The overall evaluation in the comparison results shows how far the formal adoption gate is satisfied.

## 4. Comparison results and rationale for adoption

### 4.1. D-01: Business and system solution method

The following table shows the results of assessing each alternative by the evaluation criteria. The evaluation is a fictional record for learning.

| Alternative ID | Effect       | Cost         | Period       | Risk   | Business fit | Technical feasibility | Data migration and reversibility | Operability and maintainability | Overall evaluation                       | Assessment       |
| -------------- | ------------ | ------------ | ------------ | ------ | ------------ | --------------------- | -------------------------------- | ------------------------------- | ---------------------------------------- | ---------------- |
| ALT-01         | Low          | Not assessed | Not assessed | Middle | High         | Middle                | Middle                           | Middle                          | Does not meet the main method conditions | Partly adopted   |
| ALT-02         | Middle       | Not assessed | Not assessed | Middle | Low          | Middle                | Middle                           | Not assessed                    | Does not meet the main method conditions | Not adopted      |
| ALT-03         | Not assessed | Not assessed | Not assessed | Low    | Not assessed | Middle                | Not assessed                     | Not assessed                    | Insufficient information                 | On hold          |
| ALT-04         | High         | Not assessed | Not assessed | Middle | High         | Middle                | Middle                           | Middle                          | Waiting for the formal adoption gate     | Comparison trial |

The following table shows the basis for the assessment of each alternative, and the information needed to reconsider it.

| Alternative ID | Basis for the evaluation and reason for the adoption decision                                                                                                                                                                                                            | Information needed for re-evaluation                                                                                                            |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| ALT-01         | It provides only unified records, and searching and noticing low stock rely on manual aggregation. Both representatives completed all 6 tasks without support                                                                                                            | When searching and aggregation are improved and the effect reaches 2 or more capabilities                                                       |
| ALT-02         | It provides 2 capabilities. Both representatives failed to complete 1 task, so business fit is `Low`. The successor could not complete a formula correction alone. Maintainability is not assessed because the effectiveness of the procedure and support is unconfirmed | When input and maintenance procedures and a person for support are provided, and both representatives and the successor can complete the tasks  |
| ALT-03         | There is no measure against mismatches with the supplementary credit ledger. The information on effect and business fit and the fees are unconfirmed                                                                                                                     | When, after the cost limit is decided, a specific candidate that includes sales on credit, reconciliation, and taking out data has been checked |
| ALT-04         | It provides 3 capabilities by design, and both representatives completed all 6 tasks without support on an operation mock-up. Maintenance needs the support of the developer                                                                                             | Results on the actual device, in acceptance, and in the trial after the limits and dates are approved                                           |

### 4.2. Technical feasibility and impact

The following table shows the technical feasibility and external dependencies of each alternative, and the authoritative source of the records, migration, and handling when use stops.

| Alternative ID | Technical feasibility and external dependencies                                                   | Authoritative source, migration, handling when use stops, and follow-up work                                                                                                                                                                   |
| -------------- | ------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ALT-01         | The current paper can be used                                                                     | The unified forms are the authoritative source, and existing balances are compared and copied (not verified)                                                                                                                                   |
| ALT-02         | The device OS, sharing permissions, and terms of use are waiting for a check on the actual device | The shared sheets are the authoritative source. When use stops, all records are exported and restored to paper (not verified)                                                                                                                  |
| ALT-03         | The supplement for sales on credit, the device and connection, and the contract are unconfirmed   | It is not adopted until the boundary of the authoritative sources and the reconciliation are defined in the product comparison. Exporting product information alone is not regarded as making withdrawal possible                              |
| ALT-04         | The checks of ACD-D01 to D04 remain                                                               | The system records are the authoritative source, and all notebook balances are compared and migrated. When use stops, the records are exported and restored to paper (not verified). Structure and implementation are left to the later design |

### 4.3. Done criteria of the comparison trial

- Input and scope: For ALT-04 and ALT-01, use the same fictional 10 sales, receiving and inventory checks, and 5 outstanding credit balances. Do not put a loss of communication or switching back to paper into actual operation until the policy of ACD-D03 is decided.
- Measurement items and done criteria: Check that all trial records match the fictional records, that there are 0 missing or duplicate records, and that both representatives complete the required tasks, and update the desk evaluation with the results.
- Assessment of adoption or withdrawal, and where to record: Formal adoption requires meeting the initial acceptance (SC-01, SC-07, SC-09, and AC-01 to AC-05) and the conditions for the two weeks after operation starts (SC-02, SC-03, and SC-08) in the [[specdojo:prj-success-criteria-and-acceptance-criteria-sample|Success Criteria and Acceptance Criteria]]. If unmet conditions cannot be resolved within the period and limits, decide whether to cancel or reduce the scope. Keep the alternative ID, condition ID, target version, and result in the trial record `kinuya-trial-log` (a fictional record that is not bundled).

## 5. Risks and trade-offs

The following table shows the mitigation, owner, and done criteria for each trade-off accepted and each risk remaining in the alternatives.

| Category and target    | Description                                                                                                   | Mitigation, owner, and done criteria                                                                                                                                                               |
| ---------------------- | ------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Trade-off: ALT-01      | Manual searching and aggregation are accepted                                                                 | `BA` keeps the checking time in the trial record                                                                                                                                                   |
| Risk: ALT-02           | Balances become wrong because of input errors or broken formulas                                              | It is not reconsidered until `DEV` provides input restrictions and a restoration procedure, and `QE` confirms that the data matches after restoration                                              |
| Risk: ALT-03           | Mismatches with the supplementary credit ledger, and inability to take out data                               | Product selection is on hold until `DEV` checks the export of all records, and `QE` confirms 0 differences and restoration to paper                                                                |
| Trade-off: ALT-04      | The burden of design and maintenance is accepted, and advanced analysis and external integration are deferred | `PM` estimates the work and maintenance, and the condition for starting preparation is that they are within the limits and agreed with the owners                                                  |
| Risk: all alternatives | Outstanding credit balances are lost because recording stops or items are missed in migration                 | `DEV` provides a comparison procedure and separate storage of copies of the ALT-01 forms, and `QE` confirms 0 differences in balances against all items of the original notebook after restoration |

## 6. Decision and revision

In D-01, ALT-04 is the first choice to try, and the unified forms of ALT-01 are partly adopted as the candidate for switching back (see “Comparison results and rationale for adoption” for the reasons). The choice of the method is separate from the approval of actual operation, and `PO` makes the final decision. Because cost and period are not assessed for any alternative until the limits in U-01 to U-03 are decided, no alternative can satisfy the formal adoption gate. The following table shows the triggers for revising the comparison, and the re-evaluation carried out at that time.

| Revision trigger                                                                                          | Re-evaluation                                                                                           |
| --------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| Failure in the trial or acceptance, or an unmet condition for the two weeks after operation starts        | Decide whether to reduce, defer, or stop                                                                |
| Signs of missed migration, of a device or communication failure, or of the absence of a maintenance owner | Revise the risk evaluation and mitigation of the alternative concerned                                  |
| A change in the approved limits, scope, users, device, or external dependencies                           | Compare all alternatives in the category concerned again. Do not adopt a specific product automatically |

Keep the reason for the decision, the range of impact, and the methods of migration and withdrawal in a `decision` item in the [[specdojo:pjr-rulebook|project register]].
