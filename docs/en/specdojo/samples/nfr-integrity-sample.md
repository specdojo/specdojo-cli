---
specdojo:
  id: specdojo:nfr-integrity-sample
  type: requirement
  status: draft
  rulebook: specdojo:nfr-integrity-rulebook
  part_of:
    - specdojo:nfr-index-sample
  based_on: []
  translated_from:
    locale: ja
    source_hash: ca9e7fc9fb5bcfd8ff5330623cd36ddaac264c1b535dda2b07d3eedb604a2945
    date: "2027-01-02"
---

# Kinuya Candy Shop Sales Management System Non-Functional Requirements / Integrity

## 1. Overview (target and purpose)

Among the business data handled by the Kinuya Candy Shop sales management system, the sales records, inventory quantities, and outstanding credit balances are the important records, and this document defines their accuracy and consistency, the detection of tampering, and the traceability of their change history.

The criterion for choosing the important records is whether missing or inconsistent data directly leads the business decisions of the shop representative astray. The following table shows the business impact of each important record and the corresponding requirements.

| Target                                    | Business impact when integrity is lost                                                                                                                              | Corresponding requirements   |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------- |
| Sales records                             | Missing or duplicate sales make the daily sales aggregation wrong, and the effect of reducing stockouts of popular products cannot be measured                      | `nfr-int-001`, `nfr-int-003` |
| Inventory quantities                      | Sales and inventory disagree, and the timing and quantity of purchasing go wrong (excess and shortage of inventory recur)                                           | `nfr-int-002`                |
| Outstanding credit balances               | The balance does not match the actual unpaid amount, and regular customers are not billed or are overbilled                                                         | `nfr-int-004`                |
| Change history of the 3 important records | Records corrected by a shopkeeper on duty other than the shop representative cannot be checked later, and errors cannot be distinguished from intentional rewriting | `nfr-int-005`, `nfr-int-006` |

Errors in the sales records and inventory quantities affect the decisions of every business day, and errors in the outstanding credit balances affect the relationship of trust with customers. For this reason, the criterion for all of them is 0 violations.

## 2. Scope of application and premises

The target is the following data handled by the initial release of over-the-counter sales, inventory, and the management of sales on credit.

- Sales records: The transaction number, line items, amount due, and payment category (cash or credit) of transactions whose checkout is finalized.
- Inventory quantities: The book inventory quantity of each product, and the records of increases and decreases due to sales, receipts, and inventory adjustments.
- Outstanding credit balances: The credit sales amount and the payment amount received of each regular customer, and the balance, which is their difference.

The consistency boundaries (the pairs of data between which a match is kept) are as follows.

| Consistency boundary                          | What is made to match                                                                                                                                          |
| --------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Sales records ↔ inventory quantities          | For each product, the total quantity of the line items whose checkout is finalized matches the quantity subtracted from the inventory by the same transactions |
| Sales records ↔ outstanding credit balances   | For each customer, the total amount due of the transactions whose payment category is credit matches the total credit sales amount                             |
| Outstanding credit balances ↔ payment records | For each customer, the balance matches “cumulative credit sales amount − cumulative payment amount received”                                                   |

The exclusion conditions are as follows.

- The difference between the physical inventory and the book inventory (damage, loss, and miscounting) is not included in integrity violations. The difference is recorded as an inventory adjustment, and the record of the inventory adjustment is covered by the audit trail of `nfr-int-005`.
- Transactions canceled before the checkout is finalized are not included in the sales records.
- System integration with suppliers and copying to accounting software are out of scope of the initial release, so they are not included in the consistency boundaries of this document.
- Who can refer to and operate on the records, and the authentication of operators and the audit of access, are defined in `nfr-security-safety`. This document defines only that changes to the records remain in the history without omission, and that changes that do not go through the history can be detected. The audit trail of this document (the change history of the records, retained for 7 years) is a separate record from the audit log of `nfr-security-safety` (the record of logins and permission operations, whose retention period follows that document).

For every change to the sales records, inventory adjustments, and payments and corrections of sales on credit, the audit trail keeps the nickname of the operator, the date and time of the operation, the target record, the value before the change, the value after the change, and the reason for the change. The retention period is 7 years from the date on which the record was created.

_ASSUMPTION_: The basis of the retention period is the period for which a sole proprietor keeps books and documents (7 years for a blue-form tax return). The regulation document to be used as the basis has not been created, so `based_on` is left empty, and the decision on the basis is recorded in a `decision` item in the project register. When the regulation document is created, it is set in `based_on`. Decided by: `PO`; decided when: before the acceptance test.

_UNDECIDED_: How to enter, after recovery, the sales recorded on the paper shop copy of the sale while the shop tablet could not be used because of a communication or device failure, and from which point in time they are covered by the consistency boundaries, is undecided. It is decided together with the policy for offline operation (dependency ACD-D03, the `decision` item in the project register on the recording method while offline). Copying omissions of the paper shop copies are handled by `nfr-avl-004`, and this document decides only the point in time at which the copied records are included in the consistency boundaries. Decided by: `PO`; decided when: before the acceptance test.

## 3. List of integrity requirements

The following table shows the indicator of each requirement and the criterion for judging pass or fail. For indicators of percentages, the numerator and denominator are defined in the notes.

| Requirement ID | Content                                                                                                 | Indicator                               | Criterion            | Notes                                                                                                                                                                                                                                          |
| -------------- | ------------------------------------------------------------------------------------------------------- | --------------------------------------- | -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| nfr-int-001    | A transaction for which the checkout finalization was notified always remains as a sales record         | Number of missing sales records         | 0 (per business day) | Of the transaction numbers for which the checkout finalization was notified, the number for which no sales record exists                                                                                                                       |
| nfr-int-002    | The sales records and the inventory quantities match for each product                                   | Number of consistency violations        | 0 (per business day) | The number of products whose quantities do not match at the boundary “Sales records ↔ inventory quantities”                                                                                                                                    |
| nfr-int-003    | The same transaction does not remain twice in the sales records                                         | Number of duplicate records             | 0 (monthly)          | The number of transactions that have 2 or more sales records with the same transaction number, including those of past months                                                                                                                  |
| nfr-int-004    | The outstanding credit balance matches the value calculated from the sales records and payment records  | Number of consistency violations        | 0 (per business day) | The number of customers that do not match at the boundaries “Sales records ↔ outstanding credit balances” and “Outstanding credit balances ↔ payment records”                                                                                  |
| nfr-int-005    | An audit trail remains for every change to the important records                                        | Missing rate of the audit trail         | 0% (monthly)         | The numerator is the number of changes in which a required item of the audit trail is missing, and the denominator is the total number of changes to the sales records, inventory adjustments, and payments and corrections of sales on credit |
| nfr-int-006    | Important records rewritten without going through the audit trail are detected by the consistency check | Number of undetected cases of tampering | 0 (per test case)    | Of the records rewritten in the test without going through the audit trail, the number that the consistency check did not detect                                                                                                               |

## 4. Measurement and verification methods

The consistency check is a check that, after the close of business, compares the consistency boundaries and the audit trail, and lists the number of violations and the target records. The period covered by the comparison is the current day for the requirements judged per business day (`nfr-int-001`, `nfr-int-002`, and `nfr-int-004`), and all transactions and all changes from the 1st to the end of the current month for the requirements judged monthly (`nfr-int-003` and `nfr-int-005`). However, for duplicates in `nfr-int-003`, the transaction numbers of the current month are also compared with the transaction numbers of all the sales records of past months.

The following table shows, for each requirement, the means of measurement, the assessment timing, and the criteria that must be satisfied to pass.

| Requirement ID | Means of measurement                                                                                                                                                                                                                                                                                                                                                                                                 | Assessment timing                                                                           | Pass/fail condition                                 | Role code of who judges |
| -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- | --------------------------------------------------- | ----------------------- |
| nfr-int-001    | Consistency check (compares the transaction numbers in the notification records of the checkout finalization with those in the sales records)                                                                                                                                                                                                                                                                        | After the close of business on business days                                                | The number of missing records is 0                  | OPS                     |
| nfr-int-002    | Consistency check, acceptance test `sac-store-sales`                                                                                                                                                                                                                                                                                                                                                                 | After the close of business on business days, acceptance test of the initial release        | The number of violations is 0                       | OPS, QE                 |
| nfr-int-003    | Consistency check (the range of the comparison is as in the period covered above), and a contract test (the row of this document / `nfr-int-003` in `cbt-contracts`) (the double sending of a checkout finalization is reproduced. A transaction with the same number as a transaction number recorded in the previous month is sent in the current month, to check that duplicates across months are also detected) | After the close of business at the end of the month, acceptance test of the initial release | The number of duplicates is 0                       | OPS, QE                 |
| nfr-int-004    | Consistency check, acceptance test `sac-store-sales`                                                                                                                                                                                                                                                                                                                                                                 | After the close of business on business days, acceptance test of the initial release        | The number of violations is 0                       | OPS, QE                 |
| nfr-int-005    | Audit review (compares monthly the number of changes with the number of audit trail entries and their required items)                                                                                                                                                                                                                                                                                                | End of the month                                                                            | The missing rate is 0%                              | QE                      |
| nfr-int-006    | Contract test (the row of this document / `nfr-int-006` in `cbt-contracts`) (one or more each of the sales records, inventory quantities, and outstanding credit balances are rewritten without going through the audit trail)                                                                                                                                                                                       | Acceptance test of the initial release, and when the method of storing data is changed      | The consistency check detects all the rewrites made | QE                      |

When a criterion is not met or tampering is suspected, it is handled as follows.

- When the consistency check detects a violation, the target transaction number, product, and customer and the content of the violation are recorded as an issue. Before the opening of the next business day, the shop representative compares the record with the physical items, the notebooks, and the payment receipts, and corrects it. The correction also remains in the audit trail.
- When a rewrite that does not go through the audit trail is detected, it is recorded in a register ticket, not as an ordinary issue, and the cause is investigated together with the access audit of `nfr-security-safety`.
- When violations at the same boundary occur 2 or more times in one month, or when an important record or consistency boundary is added or changed (for example, when purchase records are handled after the initial release), the requirements and criteria are revised.

_UNDECIDED_: Whether the consistency check runs automatically after the close of business, or the shopkeeper on duty operates it, is undecided. It is decided taking into account the operating burden on the shopkeeper on duty and the variation in closing times. Decided by: `PO`; decided when: the operations policy `opd-integrity-check` is finalized.

## 5. Links to related documents

The `cbt-contracts` for this system is an example of a verification destination that has not been created. Follow the [[specdojo:nfr-index-rulebook|verification links common to the NFRs]] for the handling of verification links, and the [[specdojo:cbt-test-code-rulebook|Test Implementation (Contract-Based Testing) Rulebook]] for the test names and the records of results.

| Document                                           | What to check                                                                                                                                                                                                                             | Required / optional |
| -------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------- |
| Contracts and tests (`cbt-contracts`, not created) | The “Quality of service” rows of `nfr-int-001` to `nfr-int-006`. An example of the location of automated verification is `tests/quality/integrity/`; keep checks by people in the records shown in “Measurement and verification methods” | Required            |
| `nfr-index`                                        | The position of this document among all the non-functional requirements                                                                                                                                                                   | Required            |
| `nfr-security-safety`                              | The restriction on who can operate on the records, and the audit of access                                                                                                                                                                | Required            |
| `sac-store-sales`                                  | The acceptance criteria of `nfr-int-002` to `nfr-int-004` and `nfr-int-006`. For the location of the tests, see the row of contracts and tests above                                                                                      | Required            |
| `opd-integrity-check` / `opr-integrity-check`      | The operations policy and procedures for running the consistency check and for storing the audit trail for 7 years                                                                                                                        | Required            |
| `decision` items in the project register           | The decision to exclude differences from the physical inventory from violations, and the decision on the basis of the retention period                                                                                                    | Optional            |
