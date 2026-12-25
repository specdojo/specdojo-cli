---
specdojo:
  id: specdojo:opd-access-control-sample
  type: operations
  status: draft
  rulebook: specdojo:opd-rulebook
  based_on: []
  supersedes: []
  translated_from:
    locale: ja
    source_hash: f0ddfe3249ba11aa96643ae332848e3bfc66fb677abcaae5cb2396be38f57565
    date: "2026-12-25"
---

# Kinuya Candy Shop Sales Management System: Operations Policy and Design (Permissions and Accounts)

## 1. Overview (access-control)

This document is a separate document that defines the differences from “Permission and account operations (account audit and audit logs)” in the [[specdojo:opd-index-sample|Operations Policy and Design (Overall Structure)]]. It covers the permission categories, the triggers for granting and revocation, login on the shared tablet, emergency access, what the audit log records, and pass or fail of the account audit. The shop representative and the family user representative take turns minding the shop, and share the one tablet in the shop. Therefore, unless it can be checked afterward who changed an outstanding credit balance or a price and when, the shop representative cannot judge operation errors and unauthorized corrections. Follow the [[specdojo:prj-overview-sample|Project Overview]] for the purpose and constraints taken as premises.

The shop representative (`PO`) decides the following unresolved matters. Until they are decided, operate according to the “Handling until decided” column of the table.

| Unresolved matter                                                                                                   | Decision maker | Handling until decided                                                                                                                 | Affected subsection                  |
| ------------------------------------------------------------------------------------------------------------------- | -------------- | -------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------ |
| _UNDECIDED_: Emergency access when the `PO` cannot be reached                                                       | `PO`           | Do not use emergency access; switch to paper shop copies and wait for the `PO` to get in touch                                         | Emergency access                     |
| _UNDECIDED_: Whether to separate the storage location of the audit log from the authoritative source of the records | `PO`           | Keep it in the same hosting environment as the authoritative source of the records, and give no one permission to delete the audit log | Audit log                            |
| _UNDECIDED_: Suspending an account when `OPS` cannot be reached within 15 minutes                                   | `PO`           | Switch to paper shop copies, and make no new records in the sales management system until `OPS` suspends the account                   | Triggers for granting and revocation |

## 2. Permission and account operations (account audit and audit logs)

Each person has one account, and as in `opd-index`, no shared accounts are created. _ASSUMPTION_: The sales management system has a login for each user, restrictions on operations for each permission category, and automatic logout after a certain period of inactivity.

### 2.1. Permission categories

`opd-index` only limits the people to whom permissions are granted to the shopkeepers on duty and the developer (`DEV`), and does not define the range of operations. The following table elaborates this.

| Permission category | Granted to                                      | Operations allowed                                                                                                                                                                                  | Operations not allowed                                                                                                                            |
| ------------------- | ----------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| Shopkeeping         | Shop representative, family user representative | Recording sales, checking inventory, recording sales on credit and checking the balance, daily closing, and canceling records of sales and sales on credit of the same day before the daily closing | Changing the price and product masters, correcting records after the daily closing, correcting outstanding credit balances, and managing accounts |
| Administration      | Shop representative (`PO`)                      | In addition to the operations of shopkeeping, changing the price and product masters, correcting records after the daily closing, and correcting outstanding credit balances                        | Deleting audit logs                                                                                                                               |
| Operations          | `OPS` (Operations / Release Manager)            | Creating and suspending accounts and changing their category, and viewing audit logs                                                                                                                | Recording and correcting sales and sales on credit                                                                                                |
| Maintenance         | Developer (`DEV`)                               | Viewing the records needed to investigate an incident, and checking backups                                                                                                                         | Changing records (except when emergency access is used)                                                                                           |

The shop representative has both shopkeeping and administration. For a person who also serves as `OPS`, the operations category is added to that person's account, and no separate account is created for operations (elaboration). Everyone else is given only one permission category.

### 2.2. Triggers for granting and revocation

As in `opd-index`, the `PO` is the approver and `OPS` carries out the operation.

| Trigger                                                                  | What to do                     | Deadline                                    | Type of difference |
| ------------------------------------------------------------------------ | ------------------------------ | ------------------------------------------- | ------------------ |
| It is decided that a new person will mind the shop                       | Grant the shopkeeping category | By the day before the first shopkeeping     | Elaboration        |
| A person stops shopkeeping                                               | Suspend the account            | Within the day the person stopped           | Elaboration        |
| 3 months have passed since a person dropped off the shopkeeping schedule | Suspend the account            | On the day it is found in the account audit | Addition           |
| The tablet is lost, or a password leak is suspected                      | Suspend the account concerned  | Within 15 minutes of noticing               | Addition           |
| Maintenance work by the developer starts                                 | Grant the maintenance category | By the day before the work starts           | Elaboration        |
| Maintenance work by the developer ends                                   | Suspend the account            | On the day the end of the work is confirmed | Elaboration        |

For every granting and revocation, `OPS` records the request date, the target permission category, the approver, and the implementation date in the permission change record. A grant without a record of approval is treated as an unauthorized grant.

### 2.3. Login on the shared tablet

To keep to “no shared accounts are created” in `opd-index` in a shop that shares a tablet, and to separate who recorded each operation, handle logins as follows (elaboration).

- At a shopkeeping handoff, the previous shopkeeper on duty logs out, and the next shopkeeper on duty logs in with their own account.
- If there is no operation for 10 minutes, the sales management system logs out automatically. This prevents records from being left under another person's name even if someone leaves in the middle of a checkout.
- If records are left under the name of the previous shopkeeper on duty because someone forgot to log out at a handoff, the shopkeeper on duty who notices this at the daily closing writes it in the daily closing record, and the `PO` decides whether a correction is needed.

### 2.4. Emergency access

Emergency access is a permission that temporarily allows `DEV` to change records when records need to be corrected in the recovery from a P1 incident. Use it only when there is no time to wait for a normal grant. `opd-index` does not define emergency access, so it is added in this subsection (addition). No dedicated account is created; the category of the `DEV` account is raised temporarily. This is to stay consistent with the policy of not creating shared accounts.

| Item                 | Policy                                                                                                                                                                             |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| When it can be used  | Only when records need to be changed in the recovery from an incident classified as P1 in the priority table under organization and demarcation of responsibilities in `opd-index` |
| Approval             | `OPS` raises the category after obtaining the approval of the `PO`. Use without the approval of the `PO` is not allowed                                                            |
| Expiry               | Return the category to its original state 24 hours after granting or when `OPS` confirms the recovery, whichever is earlier                                                        |
| Extension            | As an exception, only when the recovery does not finish in 24 hours, the `PO` may extend it by 24 hours, only once, after recording the reason                                     |
| Check after the fact | By the next business day after it ends, `OPS` checks the operations in the audit log and reports the result to the `PO`                                                            |

_ASSUMPTION_: The category is returned to its original state automatically by the time-limited permission change of the sales management system. If it cannot be returned automatically, `OPS` returns it by hand at the time of expiry and records this in the permission change record.

### 2.5. Audit log

`opd-index` makes logins, changes to outstanding credit balances, and price changes the targets of recording, and sets the retention period to 1 year. This subsection defines additional targets of recording and how to check them (elaboration).

- Add the creation and suspension of accounts and changes to their category, and the start and end of emergency access and the operations during it, to the targets of recording.
- In each record, keep the date and time, the account, the type of operation, and the values before and after the change.
- In the monthly inspection, `OPS` counts the corrections of outstanding credit balances and the price changes, and checks that there are 0 such operations by accounts other than those with the administration category. Cancellations of the same day, which are allowed in the shopkeeping category, are not counted as corrections. The operations of `DEV` during emergency access are handled in the check after the fact for emergency access, and are excluded from this count. If the count is not 0, `OPS` reports it to the `PO`, in the same way as when an unapproved grant is found in the account audit.
- Make it impossible to delete the audit log with any permission category.

### 2.6. Account audit

As in `opd-index`, `OPS` carries out the account audit in the monthly inspection. This subsection defines what is reconciled and what makes it a pass or a fail (elaboration).

In a month in which the monthly inspection could not be done, `OPS` carries out the account audit in the following week, as in the periodic operations policy of `opd-index`. If the account audit cannot be done in the following week either, `OPS` reports it to the `PO`, and the `PO` decides the date (addition).

In the account audit, reconcile the list of active accounts with the shopkeeping schedule and the permission change records. It is a pass if all of the following conditions are met.

| What to check                                                                                                                | Pass criterion                                                                                                                                                                      |
| ---------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Reconciled with the shopkeeping schedule and the permission change records, no account that is no longer used remains active | 0 active accounts of people who dropped off the shopkeeping schedule 3 months ago or more. Also 0 active accounts of people who stopped shopkeeping or whose maintenance work ended |
| The permission category of each account matches the table of permission categories                                           | 0 mismatches                                                                                                                                                                        |
| Every grant has an approval in the permission change record                                                                  | 0 unapproved grants                                                                                                                                                                 |
| Every use of emergency access since the previous account audit has had its check after the fact                              | 0 unchecked                                                                                                                                                                         |
| The resolution of the discrepancies found is kept in the account audit record                                                | The resolution date and the response are recorded for each discrepancy                                                                                                              |

`OPS` suspends unneeded accounts within the day, and corrects category mismatches within the day. If an unapproved grant is found, `OPS` suspends the account immediately and reports it to the `PO` the same day. `OPS` also registers the cause and the countermeasure as a risk in the issue management of the project.

## 3. Links to related documents (`opr` and others)

The following table shows the source of the differences in this document, the related policies, and where the procedures that carry out the policy of this document are placed.

| Type      | Document ID                                                                                   | Purpose                                                                                                                                  | Notes                                       |
| --------- | --------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| Policy    | [[specdojo:opd-index-sample\|Operations Policy and Design (Overall Structure)]]               | Source of the differences. The approver, the timing of revocation, and the retention period in permission and account operations         | Revise this document if the controls change |
| Policy    | [[specdojo:opd-incident-management-sample\|Operations Policy and Design (Incident Response)]] | Classification of the P1 incidents for which emergency access is used, and the situations in which records are corrected during recovery | Created                                     |
| Procedure | [[specdojo:opr-index-sample\|Operations Procedure (Overall Structure)]]                       | Entry point to the monthly inspection procedure                                                                                          | Created                                     |
| Procedure | [[specdojo:opr-access-control-sample\|Operations Procedure (Permissions and Accounts)]]       | Procedures for granting and revocation, the account audit, and changing and reverting the category for emergency access                  | Created                                     |
