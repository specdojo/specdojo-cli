---
specdojo:
  id: specdojo:opr-access-control-sample
  type: operations
  status: draft
  rulebook: specdojo:opr-rulebook
  based_on:
    - specdojo:opd-access-control-sample
    - specdojo:opd-index-sample
    - specdojo:opr-index-sample
  supersedes: []
  translated_from:
    locale: ja
    source_hash: 05cc1199fac4e3bc6ae99bfa10b6cbf7a62c17559b1632605d815afa5c14e3c7
    date: "2026-12-25"
---

# Kinuya Candy Shop Sales Management System: Operations Procedure (Permissions and Accounts)

## 1. Overview (access-control)

This document is a difference from the [[specdojo:opr-index-sample|Operations Procedure (Overall Structure)]] (`opr-index`): it is `opr-access-control`, which elaborates the procedures for granting and revoking permissions and accounts, the account audit, and emergency access. The shop representative and the family user representative take turns using the one tablet in the shop, so its purpose is to keep a state in which it can be checked afterward who changed an outstanding credit balance or a price, when, and with which permissions. Follow the [[specdojo:opd-access-control-sample|Operations Policy and Design (Permissions and Accounts)]] for the decision criteria, and refer to `opr-index` for the common conventions on evidence, priority, and contacts.

The following table shows which procedures of this document are affected by the values that are unresolved in the operations policy, and how they are handled until they are decided. When a value is decided, replace the procedures and completion conditions in the applicable section.

| Unresolved matter                                                                                                             | Handling in the procedures until decided                                                                                               | Affected section                                    |
| ----------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| _UNDECIDED_: Emergency access when the `PO` cannot be reached                                                                 | Do not use emergency access; switch to paper shop copies and wait for the `PO` to get in touch                                         | Procedures for granting and revoking accounts       |
| _UNDECIDED_: Suspending an account when `OPS` cannot be reached within 15 minutes                                             | Switch to paper shop copies, and make no new records in the sales management system until `OPS` suspends the account                   | Procedures for granting and revoking accounts       |
| _UNDECIDED_: Whether to separate the storage location of the audit log from the authoritative source of the records           | Keep it in the same hosting environment as the authoritative source of the records, and give no one permission to delete the audit log | Evidence                                            |
| _UNDECIDED_: Retention period of the permission change records and the account audit records                                  | As with the evidence of `opr-index`, do not delete them until it is decided                                                            | Evidence                                            |
| _UNDECIDED_: Where to place the procedures for the administrator accounts of the hosting environment and the issue management | Not covered in this document. `DEV` records every addition and deletion in the issue management                                        | Scope of application and premises of the procedures |

In sections that have no work covered by this document, write `None` or `See opr-index`, together with the reason.

## 2. Scope of application and premises of the procedures

The following table shows the accounts covered by the procedures of this document, and the premises for carrying them out.

| Item                 | Description                                                                                                                                                                                                                                                         |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| In scope             | Granting, category changes, and revocation of accounts in the 4 categories of the sales management system (shopkeeping, administration, operations, and maintenance), the monthly account audit, suspension on loss, and raising and reverting for emergency access |
| Out of scope         | Administrator accounts of the hosting environment and the issue management (privileged accounts outside the sales management system), the screen lock of the tablet, and shared accounts (not created)                                                              |
| Hours                | Granting, category changes, and revocation are done after the shop closes, so that they do not interfere with shopkeeping. Suspension on a loss or suspected leak, and emergency access, are done at any time, inside or outside business hours                     |
| Permissions required | The operations category (`OPS`) for creating and suspending accounts, changing their category, and viewing the audit log; the `PO` for approval. Accounts cannot be operated with the shopkeeping, administration, or maintenance category                          |
| Means used           | The account management and audit log screens of the sales management system, the issue management of the project (permission change records and account audit records), and the shopkeeping schedule                                                                |
| Contacts             | Follow the contacts in `opr-index`. For a loss or suspected leak, contact `OPS` with the telephone in the shop if it is during business hours, and the `PO` if there is no response within 15 minutes                                                               |

_ASSUMPTION_: The sales management system has a login for each user, restrictions on operations for each permission category, automatic logout after 10 minutes of inactivity, and time-limited permission changes. If there are no time-limited permission changes, `OPS` reverts emergency access by hand.

## 3. Daily, weekly, and monthly inspection procedures

The following table shows the inspections for permissions and accounts, and the conditions for judging that an inspection is finished. There is no weekly inspection.

| Frequency                     | Procedure                                                                                                                                                                                                                                                                                                                                                                                                 | Carried out by     | Completion condition                                                                                                                                          | Evidence             |
| ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------- |
| Daily (after the shop closes) | At the daily closing, see whether the names of the people who recorded that day match the order of the shopkeeping handoffs                                                                                                                                                                                                                                                                               | Shopkeeper on duty | If there was a record that did not match, the time and who recorded it were written in the daily closing record, and the `PO` was told                        | Daily closing record |
| Monthly (account audit)       | Reconcile the list of active accounts with the shopkeeping schedule and the permission change records, and check the 5 items of the account audit in the operations policy (takes 30 minutes)                                                                                                                                                                                                             | `OPS`              | All 5 items meet the pass criteria. Discrepancies that do not meet them were moved on to the procedure for correcting discrepancies                           | Account audit record |
| Monthly (audit log)           | Count the corrections of outstanding credit balances and the price changes, and look for such operations by accounts without the administration category. Do not count as corrections the cancellations of same-day records, which the shopkeeping category can do, and exclude the operations by `DEV` during emergency access, because they are handled in the check after the fact of emergency access | `OPS`              | After the exclusion, there are 0 operations by categories other than administration. If not 0, it was reported to the `PO` the same day                       | Account audit record |
| Monthly (missed inspection)   | On the closed day of the following week, check whether the account audit record of the month is missing, and if so carry out the account audit and the check of the audit log                                                                                                                                                                                                                             | `OPS`              | If they could not be done in the following week either, it was reported to the `PO`, and the date decided by the `PO` was written in the account audit record | Account audit record |

## 4. Incident response procedures

See `opr-index`. Even when sales or sales on credit cannot be recorded because of permissions, follow the tables of `opr-index` for the priority and the contacts. The emergency suspension of accounts and emergency access are placed in “Procedures for granting and revoking accounts”.

## 5. Alert handling procedures

None. There are no automatic notifications for permissions and accounts. The monitoring targets in the operations policy are only the up/down status of the hosting environment and the nightly backup, and abnormalities in permissions are found in the monthly account audit and the check of the audit log.

## 6. Backup check and restore procedures

See `opr-index`. _ASSUMPTION_: The accounts and permission categories are in the same database as the authoritative source of the records, and a restoration takes them back to the point at which the backup was taken. Therefore, after a restoration, `OPS` reconciles the permission change records made after that point with the active accounts, redoes the granting and revocation that were undone, and writes this in the permission change record.

## 7. Batch reruns and handling of failures

None. There is no periodic batch for permissions and accounts. Emergency access is reverted by a time-limited permission change, and if it has not been reverted, it is handled in the expiry of emergency access in “Procedures for granting and revoking accounts”.

## 8. Operational change work

The following table shows the approval and the reverting conditions for changing the definition of the permission categories themselves. The granting and revocation of individual accounts is not an operational change, and follows “Procedures for granting and revoking accounts”.

| Change type                                                   | Approver | Conditions for carrying it out | Completion condition                                                                                                                                 | Rollback condition                                                                                           | Evidence                                           |
| ------------------------------------------------------------- | -------- | ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ | -------------------------------------------------- |
| Change of the operations allowed for each permission category | `PO`     | After the shop closes          | With the accounts for checking in the 4 categories, only the operations in the table of permission categories of the operations policy could be done | The shopkeeping category cannot get into the recording screen, or the shopkeeping category can change prices | Change record (diff, approval, and implementation) |

For a rollback, `DEV` returns the definition to its state before the change, does the same check, and writes the reason for reverting in the change record. At closing time on the day before the definition of a category is changed, make an announcement to the shopkeepers on duty with a notice in the shop.

## 9. Procedures for granting and revoking accounts

### 9.1. Conditions for accepting a request

`OPS` accepts as a permission change record only a request that has the trigger and the entries in the following table. A request with missing entries is sent back, and no granting or revocation is done.

| Type of request      | Trigger                                                                                                            | What must be written                                                                                                                                                                                                                                | When it is not accepted                                                                                                                                                                           |
| -------------------- | ------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Granting             | It is decided that a new person will mind the shop, or maintenance work by `DEV` starts                            | The role, the permission category (one; the shop representative has two, shopkeeping and administration, and operations is added for a person who also serves as `OPS`), the first day of use, and for maintenance the planned end date of the work | Two or more categories are requested for someone other than the shop representative (except when the operations category is added for a person who also serves as `OPS`), or it is for shared use |
| Category change      | The role changes                                                                                                   | The category before and after the change, the reason, and the day on which use starts                                                                                                                                                               | The category after the change is not in the table of permission categories                                                                                                                        |
| Revocation           | A person stops shopkeeping, 3 months have passed since a person dropped off the schedule, or maintenance work ends | The target account, and the day the person stopped or the end date of the work                                                                                                                                                                      | None (for a revocation, suspend first even if entries are missing, and fill them in afterward)                                                                                                    |
| Emergency suspension | The tablet is lost, or a password leak is suspected                                                                | The time it was noticed, and the target account                                                                                                                                                                                                     | None (suspension has priority over acceptance of the request)                                                                                                                                     |

### 9.2. Granting, category changes, and revocation

Proceed with granting, category changes, and revocation in the following order. An implementation without a record of approval is handled in “Correcting discrepancies”.

| Stage          | Procedure                                                                                                                                                                                                                                                                                                                                                                                                          | Carried out by              | Deadline                                                                                               | Completion condition                                                                                                                                                                      | Evidence                 |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------- | ------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------ |
| Request        | Check that the conditions for accepting a request are met, and file a permission change record                                                                                                                                                                                                                                                                                                                     | `OPS`                       | On the day the trigger becomes known                                                                   | Everything in “What must be written” in the table is written                                                                                                                              | Permission change record |
| Approval       | Look at the request, decide whether the granting, change, or revocation may be done, and write the approval date in the permission change record                                                                                                                                                                                                                                                                   | `PO`                        | For granting, before closing time on the day before the first day of use; for revocation, the same day | The approval date and the approver are in the permission change record                                                                                                                    | Permission change record |
| Implementation | Create the account, change its category, or suspend it on the account management screen. A revocation is a suspension, not a deletion, so that who recorded what is kept in the audit log                                                                                                                                                                                                                          | `OPS`                       | For granting, by the day before the first day of use; for revocation, the same day                     | The category on the screen matches the request                                                                                                                                            | Audit log                |
| Verification   | For granting and changes, the person logs in with their own account, and it is seen that the operations of the category can be done and that the screens of operations not allowed cannot be entered. For revocation, it is seen that login is not possible. The sale for the check is recorded before the daily closing of that day, and the person who recorded it then cancels it with the shopkeeping category | `OPS`, the person concerned | On the day of the implementation                                                                       | For the shopkeeping category, 1 sale can be recorded, and the price change screen cannot be entered. The sale for the check has been canceled and is not included in the sales of the day | Permission change record |
| Recording      | Write the implementation date, the result of the verification, and the date and time of the corresponding operation in the audit log in the permission change record, and close it                                                                                                                                                                                                                                 | `OPS`                       | On the day of the implementation                                                                       | The request date, the approval date, the implementation date, and the result of the verification are all present                                                                          | Permission change record |

If the approval is not obtained by the deadline for granting, `OPS` does not grant the account, and checks with the `PO` by the telephone in the shop whether to change the first day of shopkeeping. If the verification finds an error in the category, `OPS` corrects it on the spot to the category in the request, checks in the audit log the operations made while it was wrong, and writes them in the permission change record. If a mistaken revocation makes the shopkeeper on duty unable to record sales, treat it as P1 of `opr-index`; `OPS` returns the account to its previous category and then reports it to the `PO`.

### 9.3. Emergency suspension

On the loss of the tablet or a suspected password leak, do the suspension before the approval.

1. The shopkeeper on duty tells `OPS` the time it was noticed and the target account with the telephone in the shop. If there is no response within 15 minutes, the shopkeeper tells the `PO`, and follows the handling of the unresolved matters in the overview.
2. `OPS` suspends the target account within 15 minutes of the time it was noticed, and files a permission change record as an emergency suspension.
3. `OPS` checks in the audit log the operations made since the time of the loss or suspected leak, and reports those that are not operations by the person concerned to the `PO`.
4. To use the account again, redo the procedure in “Granting, category changes, and revocation” with a new password.

### 9.4. Emergency access

Emergency access is a procedure for temporarily raising the maintenance category of the `DEV` account when records need to be corrected in the recovery from a P1 incident and the normal granting cannot be waited for. No dedicated account is created.

| Stage                           | Procedure                                                                                                                                                                  | Carried out by | Completion condition                                                                                                               | Evidence                            |
| ------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- | ---------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------- |
| Request                         | Tell `OPS` the `ticket_id` of the P1 incident record and the records that need to be corrected                                                                             | `DEV`          | The incident record is P1, and says that changing records is needed for the recovery                                               | Incident record                     |
| Approval                        | Hear the request by telephone, and decide whether emergency access may be used. `OPS` writes the time of the approval in the permission change record                      | `PO`           | The time of the approval and the approver are in the permission change record. If there is no approval, the category is not raised | Permission change record            |
| Raising                         | With a time-limited permission change, add changing records to the maintenance category for 24 hours only                                                                  | `OPS`          | The deadline on the screen is 24 hours after the granting                                                                          | Audit log                           |
| Expiry                          | Return the category to its original state when `OPS` confirms the recovery or after 24 hours, whichever is earlier. If it is not returned automatically, return it by hand | `OPS`          | The screen for changing records cannot be entered with the `DEV` account                                                           | Audit log, permission change record |
| Approval of the extension       | Only when the recovery is not finished in 24 hours, decide on one extension of 24 hours, and write the reason and the new deadline in the permission change record         | `PO`           | There is only one extension, and the reason and the new deadline are written                                                       | Permission change record            |
| Implementation of the extension | Set the deadline on the screen again to the approved new deadline                                                                                                          | `OPS`          | The deadline on the screen matches the new deadline in the permission change record                                                | Audit log                           |
| Check after the fact            | By the next business day, check in the audit log the operations from the raising to the expiry, and report to the `PO`                                                     | `OPS`          | All operations correspond to the recovery work in the incident record. Operations that do not correspond were reported to the `PO` | Account audit record                |

### 9.5. Correcting discrepancies

Handle discrepancies found in the account audit or the check of the audit log as follows.

- For an active account of a person who dropped off the shopkeeping schedule 3 months ago or more, who stopped shopkeeping, or whose maintenance work ended, or for a category mismatch, `OPS` suspends or corrects it within the day, and writes the resolution date and the response in the account audit record.
- For an unapproved granting, `OPS` suspends it immediately, reports it to the `PO` the same day, and registers the cause and the countermeasure as a risk in the issue management.

## 10. First-response procedures for inquiries

See `opr-index`. For an inquiry from the shopkeeper on duty that says “I cannot log in”, `OPS` first checks in the permission change records whether the account is the target of a revocation or suspension; if it is not, it is handled with the priorities of the incident response procedures of `opr-index`.

## 11. Evidence

The following table shows where the evidence of the procedures of this document is kept, and by which identifiers it is reconciled. Follow the evidence of `opr-index` for the daily closing records and the incident records.

| Evidence type            | Stored in                                | Retention period | Viewing permissions | Minimum identifiers to keep                                                                             |
| ------------------------ | ---------------------------------------- | ---------------- | ------------------- | ------------------------------------------------------------------------------------------------------- |
| Permission change record | Issue management of the project          | _UNDECIDED_      | `OPS`, `PO`         | `ticket_id`, type of request, permission category, request date, approval date, and implementation date |
| Account audit record     | Issue management of the project          | _UNDECIDED_      | `OPS`, `PO`         | `ticket_id`, target month, and resolution date of each discrepancy                                      |
| Audit log                | Audit log of the sales management system | 1 year           | `OPS`, `PO`         | Date and time of the operation, account, type of operation, and values before and after the change      |

When this document is newly written or revised, simulate granting and revocation, an emergency suspension, and the expiry of emergency access once each in the verification environment. As in the evidence of `opr-index`, keep the result of the simulation in the record of the monthly inspection, with the check date, the check environment, the target procedure, the `ticket_id` of the permission change record, and pass or fail for the completion conditions of each section.

## 12. Links to related documents

The following table shows where the decision criteria for the procedures of this document and the common conventions are placed.

| Type      | Document ID                                                                                     | Purpose                                                                                                                                                   | Notes   |
| --------- | ----------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- |
| Policy    | [[specdojo:opd-access-control-sample\|Operations Policy and Design (Permissions and Accounts)]] | Check the permission categories, the triggers for granting and revocation, the pass criteria of the account audit, and the conditions of emergency access | Created |
| Policy    | [[specdojo:opd-index-sample\|Operations Policy and Design (Overall Structure)]]                 | Check the approver, the timing of revocation, and the retention period of the audit log                                                                   | Created |
| Procedure | [[specdojo:opr-index-sample\|Operations Procedure (Overall Structure)]]                         | Common conventions on evidence, priority, and contacts, and the entry point to the monthly inspection                                                     | Created |
| Plan      | (None)                                                                                          | The procedures in this document do not refer to migration or switchover plans                                                                             | -       |

If the permission categories, the triggers, or the pass criteria of the account audit in the operations policy change, revise the applicable procedures and completion conditions in this document at the same time.
