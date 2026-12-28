---
specdojo:
  id: specdojo:imp-operations-sample
  type: project
  status: draft
  rulebook: specdojo:imp-operations-rulebook
  based_on:
    - prj-0001:pjr-c4a1-barcode-checkout-and-discount
    - specdojo:imp-business-sample
    - specdojo:imp-data-sample
  part_of:
    - prj-0001
  translated_from:
    locale: ja
    source_hash: 0e92c64ec7a129cdd4f90ae88e76bd48d815d0b5b10bf4b5b97ccc88f715a15f
    date: "2026-12-23"
---

# Impact Analysis (Operations) Sample

## 1. Purpose and scope of application

This document assesses the impact of the change request `PJR-C4A1` (introduction of barcode checkout and campaign discounts) on the operations of the sales management system of the candy shop. The document ID is `prj-0001:imp-operations-pjr-c4a1`, and the document is placed in `050-impact-analysis/pjr-c4a1-barcode-checkout-and-discount/`. Before the preparation of operations starts, this document decides whether to accept the change request from the standpoint of operations, and which operations to change and how far. For the impact on the business and data, this document takes the assessments of `imp-business-pjr-c4a1` ([[specdojo:imp-business-sample|Impact Analysis (Business)]]) and `imp-data-pjr-c4a1` ([[specdojo:imp-data-sample|Impact Analysis (Data)]]) as premises, and does not restate them.

- Operations areas in scope: monitoring operation, first response to alerts, daily closing operation, and first response to inquiries.
- Operations areas out of scope: the shift arrangement for shopkeeping (because the people who do the shopkeeping and their time slots do not change), and operation when the device breaks down (because the configuration of one tablet does not change).
- Target period: 2026-05-01 (start of the assessment of the operational impact) to 2026-07-31 (completion date of the retrospective of monthly operations after the switchover).

_ASSUMPTION_: The switchover day is 2026-06-01, the same as in the impact analysis (data). The monitoring mechanism is that the sales management app shows a warning on the screen of the tablet and leaves the warning in a record in the device. No external monitoring service or notification destination is used.

## 2. Overview of the change request

- Background: To reduce the wait at checkout during the evening rush, barcode checkout and campaign discounts are introduced. There are no discounts in the current operations, and there is neither a means to notice errors in applying discounts or failures in scanning barcodes, nor a procedure to check discounts at the closing.
- Main points of the request: Make failures of discounts and scanning detectable, and add to operations the first response when the shopkeeper sees a warning, and the check of discounts in the daily closing.
- Aim: Whether the shop representative or the family user representative does the shopkeeping, errors in discounts can be noticed by the closing, and sales can continue to be recorded.

There are 3 success conditions, as follows, and the acceptance check from the standpoint of operations passes when all of them are achieved.

| Success condition                                                                                                        | What is checked                            | Assessment method                                                                                                                                                                                                                                                                          |
| ------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| The number of discount application errors that are not noticed by the closing of the day is 0                            | Warning records and daily closing records  | On all business days from 2026-06-01 to 2026-06-14, the causes of the differences at the closing correspond one to one to the warning records                                                                                                                                              |
| The time from the detection of a discount application error to the start of the first response is within the upper limit | Warning records and first response records | For all cases in the same period, the difference between the time the warning was shown and the time recorded for the first response is within the upper limit. Until the upper limit is decided, a first response record exists by the close of business on the day the warning was shown |
| The daily closing is completed on 90% or more of the business days                                                       | Daily closing records                      | Percentage of the business days from 2026-06-01 to 2026-06-30 on which the closing was completed on the same day                                                                                                                                                                           |

_UNDECIDED_: The shop representative decides the upper limit of the time to the start of the first response (unresolved matter `PJR-P4Q1`).

## 3. Impact analysis summary

The degree of impact is assessed after applying the following boundary values.

- Allowed downtime: A stop of checkout during business hours is 0 minutes (the same as in the impact analysis (data)).
- Upper limit for the start of the first response: undecided (`PJR-P4Q1`; see “Unresolved matters”). Until it is decided, the assessment is made with “noticed by the close of business of the day” as the minimum.
- Upper limit of what the shopkeeper can handle: One person does the shopkeeping, and what that person can do without stopping checkout is limited to checking and recording the warning. The shop representative investigates the cause and makes corrections after the close of business.

The 4 viewpoints of operational quality (monitoring, controls, and audit), incident response capability, operational load, and impact on users are assessed with the following conditions.

| Evaluation viewpoint                                  | High                                                                                       | Medium                                                                                           | Low                                           |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------ | --------------------------------------------- |
| Operational quality (monitoring, controls, and audit) | Errors cannot be detected, or the records of discounts cannot be checked at the closing    | They can be detected and checked by adding monitoring or changing the check items of the closing | The current monitoring and closing are enough |
| Incident response capability                          | The shopkeeper cannot give a first response, or the first response exceeds the upper limit | A change of the first response procedure, or telling the shopkeepers about it, is needed         | The current first response is enough          |
| Operational load                                      | Work beyond the upper limit of what the shopkeeper can handle is added                     | The procedure grows within the upper limit                                                       | The work does not change                      |
| Impact on users                                       | Visitors cannot be checked out                                                             | An announcement or explanation to visitors is needed                                             | The checkout visitors receive does not change |

Aggregation rule: The highest of the assessments by viewpoint is the degree of impact of the row. The following table shows the number of rows in “Detailed impact list” for each degree of impact, and the main affected operations.

| Degree of impact | Count | Main affected operations                       | Priority response |
| ---------------- | ----- | ---------------------------------------------- | ----------------- |
| High             | 2     | Monitoring operation, First response to alerts | Needed            |
| Medium           | 1     | Daily closing operation                        | Needed            |
| Low              | 1     | First response to inquiries                    | Not needed        |

The conclusion from the standpoint of operations is **accept conditionally**. The condition is that the addition of monitoring and the procedure for the first response to alerts are ready by 2026-05-28. As a premise for this, the upper limit for the start of the first response (`PJR-P4Q1`) must be decided by 2026-05-15.

## 4. Detailed impact list

The following table shows the need for change, the degree of impact, and the response for each target operation, and the basis for the assessment by each evaluation viewpoint.

| Affected operation          | Need for change | Degree of impact | Response    | Basis for the decision                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | Notes                                                                                                                                                                                                                                                                                                                                                                                                           |
| --------------------------- | --------------- | ---------------- | ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Monitoring operation        | Needed          | High             | Implement   | Operational quality: There is no means to detect discount application errors and barcode matching failures, and they are not noticed until a difference appears at the closing (high). Incident response capability: Without detection, the first response does not start (high). Operational load: The work of looking at the warning records before opening and at the close of business is added (medium). Impact on users: Warnings are only shown on the screen and do not stop checkout (low). | Monitoring is added for 3 items: “Discount application error”, “Barcode matching failure”, and “Difference between the sales total and the cash balance at the closing”. The values that trigger a warning are decided in the document delegated to. Delegated to: `opd-monitoring`. Premise: the addition of the discount reason in `imp-data-pjr-c4a1` ([[specdojo:imp-data-sample\|Impact Analysis (Data)]]) |
| First response to alerts    | Needed          | High             | Implement   | Incident response capability: On days when the family user representative does the shopkeeping, that person sees a discount warning but does not know what to do, and cannot give a first response (high). Operational load: Checking and recording the warning alone fits within the upper limit (medium). Operational quality and impact on users: The change of the first response does not alter detection or the continuation of checkout (low).                                                | The first response of the shopkeeper is limited to “Continue checkout with manual input, and record the warning”, and the investigation is done after the close of business. Delegated to: `opd-incident-management`                                                                                                                                                                                            |
| Daily closing operation     | Needed          | Medium           | Alternative | Operational quality (controls and audit): An item to check the total by discount reason is added to the closing, and the records of discounts must be left as evidence of the closing. This can be checked with a supplementary procedure document that covers only the differences (medium). Operational load: The check items of the closing increase, but the work fits after the close of business (medium). Incident response capability and impact on users: no change (low).                  | The alternative is to use the supplementary procedure document together with the existing one, without revising the whole procedure document (decision record `PJR-P4D1`). Premise: the update of the check items of the daily closing in `imp-business-pjr-c4a1` ([[specdojo:imp-business-sample\|Impact Analysis (Business)]]). Delegated to: `opd-integrity-check`                                           |
| First response to inquiries | Not needed      | Low              | Defer       | Impact on users: The discount amount is printed on the receipt, and visitors can check it at checkout (low). Operational quality, incident response capability, and operational load: Inquiries about discounts can be answered with the current response, in which the shop representative checks the sales transaction records (low).                                                                                                                                                              | The deferral was decided in the decision record `PJR-P4D1`. The shopkeeper records inquiries in the inquiry notebook, and they are counted                                                                                                                                                                                                                                                                      |

## 5. Response

The following table shows, in descending order of the degree of impact, the due date, owner, and premises of each response item, and the conditions for judging completion.

| Degree of impact | Response item                                                                                                      | Due date   | Owner | Premises                                                                                                           | Done criteria                                                                                                                                                  |
| ---------------- | ------------------------------------------------------------------------------------------------------------------ | ---------- | ----- | ------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| High             | Addition of the 3 monitoring items                                                                                 | 2026-05-26 | `DEV` | The addition of the discount reason to the sales line items is finished (2026-05-22 in the impact analysis (data)) | In the migration test, the warning of each of the 3 items appears on the screen at least once and is left in the record in the device                          |
| High             | Revision of the procedure for the first response to alerts, and telling the shopkeepers about it                   | 2026-05-28 | `OPS` | The upper limit for the start of the first response is decided (`PJR-P4Q1`)                                        | The shop representative and the family user representative can start the first response within the upper limit after a simulated warning, and leave a record   |
| Medium           | Creation of the supplementary procedure document for the daily closing, and its use together with the existing one | 2026-05-28 | `OPS` | The update of the check items of the daily closing is finished (2026-05-27 in the impact analysis (business))      | The closing in the migration test can be completed once with only the supplementary procedure document, and the total by discount reason is left in the record |
| Low              | Re-evaluation of the deferral of the first response to inquiries                                                   | 2026-07-31 | `BA`  | Inquiries about discounts are recorded in the inquiry notebook from the switchover day                             | Whether the re-evaluation condition was met, and the decision on whether to continue the deferral, are recorded in the register item                           |

The re-evaluation conditions for the deferral and the alternative are as follows.

- Daily closing operation (alternative): If, from 2026-06-01 to 2026-06-14, there are 0 days on which the cause of a difference at the closing is not known even with the supplementary procedure document, `OPS` merges the procedure documents into one on 2026-06-14. If there is even one such day, postpone the merge and re-evaluate it on 2026-06-30.
- First response to inquiries (deferral): The assessment period is 4 weeks from the switchover day (2026-06-01 to 2026-06-28). If there is even one week in which inquiries about discounts exceeded 5, `BA` re-evaluates by 2026-07-31 whether to add a procedure for answering.

## 6. Unresolved matters

For each open question that lacks information needed for operational decisions, the following table shows the impact on the decision, the interim handling, the decision deadline, and the owner.

| Open question                                                   | Missing information                                                             | Impact on decisions and responses                                                                                                                                                                   | Interim handling                                                                                                | Decision deadline | Owner | Register item copied to |
| --------------------------------------------------------------- | ------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- | ----------------- | ----- | ----------------------- |
| Upper limit of the time to the start of the first response      | How often the shopkeeper can check the warnings on the screen between checkouts | Until this is decided, neither the done criteria of the first response to alerts nor the success condition can be judged, and the conclusion from the standpoint of operations cannot be determined | Assess the degree of impact with “noticed by the close of business of the day” as the minimum                   | 2026-05-15        | `PO`  | `PJR-P4Q1` (`question`) |
| Number of barcode matching failures at which a warning is shown | Measured number of matching failures in the week after the switchover           | If there are too many warnings, they exceed the upper limit of what the shopkeeper can handle, and the assessment of the operational load may rise from medium to high                              | Show a warning for each failure, and only leave a record without stopping checkout                              | 2026-06-08        | `OPS` | `PJR-P4R1` (`risk`)     |
| Contact on days when the shop representative is absent          | Planned days on which the shop representative is not in the shop                | Until this is decided, the person to whom the family user representative hands off the first response cannot be written in the procedure for the first response to alerts                           | Continue checkout with manual input, record the warning, and pass it to the shop representative on the next day | 2026-05-20        | `PO`  | None                    |

Each matter is regarded as decided when the missing information is available and the degree of impact in “Detailed impact list” and the due date in “Response” have been revisited. For a decided matter, the owner records the result in the register item it was copied to. If there is a matter past its decision deadline, its owner revisits the impact on the condition of the conclusion from the standpoint of operations and on the switchover day of 2026-06-01.
