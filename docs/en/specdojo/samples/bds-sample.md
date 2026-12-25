---
specdojo:
  id: specdojo:bds-sample
  type: ui
  status: draft
  rulebook: specdojo:bds-rulebook
  based_on:
    - specdojo:bes-sample
    - specdojo:cdsd-sample
  translated_from:
    locale: ja
    source_hash: 61413c19be3cc767579954990fc014e156b54aedbbce4a629b765a75955bcc26
    date: "2026-12-25"
---

# Business Document Specification (Weekly Sales and Stockout Report)

## 1. Overview

This report summarizes the quantity sold by product, the occurrence of stockouts, and the replenishment candidates for the next week, from one week of daily closing records, sales records, and stockout records of Kinuya Candy Shop. With this report, the shop representative checks the trend of stockouts and judges the purchase quantities for the next week. It is also used to check the trend in the number of stockouts.

## 2. Readers and purpose of use

The following table shows, for each reader, the purpose for which this report is used and what is judged from it.

| Reader                     | Purpose of use                                                                        | What to judge from the business document                                                              |
| -------------------------- | ------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| Shop representative        | Checks the best sellers and stockouts before purchasing for the next week             | Products whose purchase quantity to increase, and products whose purchase to defer                    |
| Family user representative | Learns which products tend to run out while minding the shop                          | Products whose inventory to check while minding the shop, and matters to tell the shop representative |
| Shop operations advisor    | Finds points to improve in operations from the trends of stockouts and missed entries | Points at which the way of recording or the timing of replenishment needs to be revised               |

Out-of-scope uses: It is not used to check outstanding credit balances or to close the accounts. For these, see the credit ledger and the daily closing record in the [[specdojo:cdsd-sample|Conceptual Data Store Definition]], respectively.

## 3. Output timing and triggers

- Trigger: It is created automatically after the daily closing record for Sunday is finalized. In a week without a closing on Sunday, it is created when the device is first started after 24:00 on Sunday. The shop representative can also create it manually.
- Target period: From 0:00 on Monday to 24:00 on Sunday (Japan time). It does not change even when there are shop holidays.
- Missed outputs: For weeks in which the device was not started, the reports are created one week at a time at the next start.
- Re-output: The report of the same week is created again, and no report is added. The report from before the re-creation is not kept.
- Chain to the following week: When re-output changes the quantity sold (including the “Incomplete” and “Unknown” marks) or the days on which the number of sales does not match, the report of the following week that has already been created is also re-output. The chain stops at a week in which neither changed or at the latest week already created. It is complete when the change from the previous week in each week matches the difference from the quantity sold in the report of the previous week.

## 4. Output format and delivery method

- Format: Screen display on the tablet, and a PDF for printing. Dates are in `YYYY-MM-DD`, and values are integers. No machine-readable format is output.
- Unit and delivery method: One per week. The shop representative opens it from the report list, and files the printed report in the purchasing notebook.
- Who can view it: Limited to the shop representative and the family user representative. The printed report is shown to the shop operations advisor inside the shop. The names of purchasers and outstanding credit balances are not included.
- Retention period: One year of reports is kept for the annual comparison of the number of stockouts.
- Body structure: There is no separate rulebook; “Display items” in this document is the authoritative source.

## 5. Scope and source records

The target is over-the-counter sales of a single shop, including credit sales and excluding canceled sales. E-commerce, orders, and disposal and discounts are out of scope, and inventory surpluses and shortages are covered in the monthly report. The handwritten copies in the shopkeeping notebook cannot be used as a source of the report, so they are material that the shop representative compares with in exceptional cases.

The following table shows, for each source record of the report, its use and authoritative source, and how the report is handled when the record is missing.

| Record                      | Use                                                              | Authoritative source                                                                                                                                                                     | Handling when missing                                                                                                                                                      |
| --------------------------- | ---------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Daily closing record        | Identifying business days, comparing the number of sales         | The finalized confirmation version of the daily closing record in the [[specdojo:cdsd-sample\|Conceptual Data Store Definition]], and the daily sales summary that the version refers to | For a day without a finalized version, follow the business days in “Aggregation and calculation rules”. If the closing record cannot be read, put the report on hold       |
| Sales record                | Quantity sold by product                                         | The sales record in the [[specdojo:cdsd-sample\|Conceptual Data Store Definition]], and the [[specdojo:bes-sample\|Business Event: Finalization of an Over-the-Counter Cash Checkout]]   | For a day that does not match the number of sales in the closing, show it with “Incomplete” or “Unknown” in “Aggregation and calculation rules”, and do not regard it as 0 |
| Stockout record             | Dates and products of stockouts                                  | `bes-stock-out-recorded` (not bundled)                                                                                                                                                   | In a week without records, treat the number of stockouts as 0 and note “No stockout records”                                                                               |
| Product ledger              | Product names and product categories                             | The product ledger in the [[specdojo:cdsd-sample\|Conceptual Data Store Definition]]                                                                                                     | Display products that are not in the ledger by product code, and prompt the shop representative to check them                                                              |
| Report of the previous week | Increase or decrease in the quantity sold from the previous week | This report for the previous week                                                                                                                                                        | Follow the change from the previous week in “Aggregation and calculation rules”                                                                                            |

## 6. Display items

The following table shows, for each item on the report, its meaning and how to verify its value from the source records.

| No  | Category    | Item name                     | Meaning and definition                                                                                                        | Source record                                 | How to verify from the records                                                                                       |
| --- | ----------- | ----------------------------- | ----------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| 1   | Heading     | Target week                   | Start date (Monday) and end date (Sunday) of the target period                                                                | Output trigger                                | Matches the Monday and Sunday (Japan time) of the week for which the output was requested                            |
| 2   | Heading     | Number of business days       | Number of days in the period with a finalized confirmation version of the daily closing record                                | Daily closing record                          | Matches the number of target days of the finalized confirmation versions                                             |
| 3   | Line item   | Product name                  | Names of products whose quantity sold or number of stockouts is 1 or more in the period                                       | Product ledger, sales record, stockout record | Only products with a sales or stockout record are listed, and the names match the product ledger                     |
| 4   | Line item   | Quantity sold                 | Number of units sold in the period. “Incomplete” or “Unknown” when it cannot be verified                                      | Sales record, daily closing record            | Matches the value and mark recounted by the closing version and quantity sold in “Aggregation and calculation rules” |
| 5   | Line item   | Change from the previous week | Difference in the quantity sold from the previous week (`+` for an increase). The reason is displayed when it cannot be given | Report of the previous week                   | Matches the quantity sold this week minus the quantity sold in the report of the previous week                       |
| 6   | Line item   | Number of stockouts           | Number of days in the period on which a stockout was recorded                                                                 | Stockout record                               | Matches the number of dates with a stockout record                                                                   |
| 7   | Line item   | Replenishment candidate       | Mark given to products whose number of stockouts is 1 or more                                                                 | Stockout record                               | Only products whose number of stockouts is 1 or more have the mark                                                   |
| 8   | Aggregation | Total number of stockouts     | Total of the number of stockouts of all products                                                                              | Stockout record                               | Matches the total of the number of stockouts in the line items                                                       |
| 9   | Note        | Cautions about the records    | Missing records, mismatches, unfinalized closings, and reasons the change from the previous week cannot be given              | Each record in “Scope and source records”     | Only matters that apply to “Scope and source records” and “Exceptions and cautions” are listed                       |
| 10  | Note        | Closing versions referenced   | Confirmation version of the daily closing record used for each day (“None” for a day without one)                             | Daily closing record                          | Matches the latest confirmation version finalized as of the output                                                   |

Sort by quantity sold in descending order, and by product name in the order of the Japanese syllabary when the quantities are equal. Sort “Incomplete” by its numeric value, and place “Unknown” after the products that have numeric values, in the order of the Japanese syllabary.

## 7. Aggregation and calculation rules

- Assignment to periods: Judge the checkout finalization time of the sales record in Japan time.
- Business days: A business day is a day with a finalized confirmation version of the daily closing record. Among the days without a finalized version, a day without any closing record, closing draft, or sales record is a shop holiday, and any other day has an unfinalized closing; neither is counted in the number of business days. A day on which the number of sales in the finalized closing is 0 and there is no sales record is a business day with 0 sales, and no note is added.
- Closing version: For each day, use the latest confirmation version finalized by the shop representative as of the output, and total the sales set (set of sale IDs) of the daily sales summary of that version in its state as of the reference time of that version. Do not include corrections after the reference time until a new confirmation version is finalized. Re-output from the same version gives the same value. For a day without a finalized version, count with the sales records as of the output. In re-output, recount without carrying over the previous values.
- Quantity sold: Total the quantities of the sales line items for each product, excluding canceled sales. If there is even one day on which the number of sales in the version does not match the number of readable sales in its sales set, mark the quantity sold of each product in that week as “Incomplete”, and show the quantity sold of a product without any sales record in that week as “Unknown”. In a week without such a day, the quantity sold of a product without any sales record is 0.
- Number of stockouts: Count stockouts of the same product on the same day as one.
- Change from the previous week: For a product that is not in the report of the previous week, treat the previous week as 0. For the first report, display “No previous week”. A product to which any of the following applies is “Not comparable”, and no difference is given.
  - There is no report of the previous week, or it cannot be read.
  - The quantity sold this week or in the previous week is “Incomplete” or “Unknown”.
  - The previous week has a day on which the number of sales does not match, and the product is not in the line items of the previous week.
- Replenishment candidates: Mark products whose number of stockouts is 1 or more, and do not calculate purchase quantities.
- Fractions and ratios: Values are integers, and no fractions arise. No ratios are given because no denominator is defined.

## 8. Exceptions and cautions

The following table shows how the report is handled when records are missing or output fails, and who does what afterward. When a situation in the table applies, the handling in the table takes priority over the other rules in this document.

| Situation                                                                                         | Handling of the report                                                                                                                                                                                                                                                  | Next action                                                                                                            |
| ------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| There is no sales record at all in the period                                                     | If the number of sales in the closings is all 0, list the products with stockouts with a quantity sold of 0, and if there are no stockouts either, display “No line items”. If there is a day on which the number of sales is 1 or more, the quantity sold is “Unknown” | The shop representative compares it with the closing records, and tells DEV if it is a missed entry                    |
| There are no closing records, closing drafts, or sales records (a week entirely of shop holidays) | Display “Shop holiday week” and 0 business days in the heading, and list only products with stockouts, with a quantity sold of 0                                                                                                                                        | The shop representative compares it with the planned holidays, and tells DEV if they do not match                      |
| There is a sales record or closing draft on a day without a finalized closing                     | Include it in the quantity sold, and list “Closing not finalized” and the date in the cautions about the records. If this applies to all days, display “Closing not finalized” in the heading                                                                           | The shop representative finalizes the closing, and re-outputs the report                                               |
| There is a day on which the number of sales in the closing does not match the sales records       | List the date and both numbers in the cautions about the records                                                                                                                                                                                                        | The shop representative compares them with the copies in the notebook, corrects the records, and re-outputs the report |
| Sales records are corrected or added after the closing is finalized                               | List the date and “Corrected after closing” in the cautions about the records                                                                                                                                                                                           | The shop representative finalizes a new confirmation version, and re-outputs the report                                |
| There is no report of the previous week, or it cannot be read                                     | List the reason in the cautions about the records                                                                                                                                                                                                                       | DEV re-outputs the previous week, and then re-outputs this week                                                        |
| The daily closing record cannot be read, or automatic creation failed                             | Do not create the report, and display “On hold” in the list when the closing record cannot be read                                                                                                                                                                      | DEV resolves the cause, and re-outputs the report                                                                      |
| It was output manually before the closing on Sunday                                               | Display “Before closing” in the heading                                                                                                                                                                                                                                 | Use the report re-output after the closing for purchasing decisions                                                    |

## 9. Notes / future issues

The following table shows the matters not yet in place in this document and their impact.

| Item                                  | Matters not yet in place and their impact                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| ------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Business events that are the basis    | The business events for the finalization of credit sales and for stockout records (`bes-stock-out-recorded`) are not bundled and are not connected in `based_on`. This report is not fully accepted until the boundaries of these business events are confirmed; during limited acceptance, the number of stockouts and the replenishment candidates are displayed for reference and are not used as the basis for purchase quantities. The BA tracks their creation with an `issue` item in the project register |
| Criteria for replenishment candidates | `_UNDECIDED_`: Whether a product becomes a candidate with even one stockout, or whether to narrow it to two or more. The PO decides after looking at the first report, and until then it is one or more. The decision is recorded in a `decision` item in the project register                                                                                                                                                                                                                                    |
| Measuring the reduction of stockouts  | The monthly aggregation needed to judge the 50% monthly reduction in the number of stockouts is not included. The number of stockouts in a week that spans two months cannot be divided into calendar months, so the monthly aggregation is based on the stockout records, which have dates, and not on this report, and is defined in the business document specification of the monthly report                                                                                                                  |
| Higher-level index                    | `bds-index` has not been created, and common matters such as the time reference and who can view the report are written in this document. Once the index is created, this document keeps only the differences. The BA tracks its creation with an `issue` item in the project register                                                                                                                                                                                                                            |
| Changes to this document              | Changing the display items, calculation rules, or trigger affects the scheduled processing, the re-output of past weeks (“Output timing and triggers”), the change from the previous week, and comparison with filed reports. After the change is applied, re-output the most recent week and compare the change from the previous week                                                                                                                                                                           |
