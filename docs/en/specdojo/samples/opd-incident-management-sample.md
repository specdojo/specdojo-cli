---
specdojo:
  id: specdojo:opd-incident-management-sample
  type: operations
  status: draft
  rulebook: specdojo:opd-rulebook
  based_on: []
  supersedes: []
  translated_from:
    locale: ja
    source_hash: 046f18d488e86a6b47bbd88c8d1ccde591d057ade701294506f98aa174a07db2
    date: "2026-12-23"
---

# Kinuya Candy Shop Sales Management System: Operations Policy and Design (Incident Response)

## 1. Overview (incident-management)

This document is a separate document that elaborates “Incident response policy (priority, stop decisions, and announcements)” in the [[specdojo:opd-index-sample|Operations Policy and Design (Overall Structure)]]. Sales, inventory, and sales on credit are recorded on the one tablet in the shop. Therefore, when an incident occurs, the shopkeeper on duty must decide on the spot which operations to switch to paper, which operations to stop, and whom to tell and what. This document maps the conditions for determining the priority to the impact on the business of Kinuya, and defines what is stopped or switched and who decides, and the target, means, and timing of announcements. The SLO and the escalation table of `opd-index` are authoritative for the deadline of the initial contact and the escalation contacts, and are not restated in this document. Follow the [[specdojo:prj-overview-sample|Project Overview]] for the purpose and constraints taken as premises.

The shop representative (`PO`) decides the following unresolved matters. Until they are decided, operate according to the “Handling until decided” column of the table.

| Unresolved matter                                                                                 | Decision maker | Handling until decided                                                                                                                                                             | Affected subsection                        |
| ------------------------------------------------------------------------------------------------- | -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| _UNDECIDED_: Recovery deadline for each priority                                                  | `PO`           | Do not assess whether a recovery deadline is met; keep the time from occurrence to recovery in the incident record                                                                 | Determining the priority                   |
| _UNDECIDED_: How to record while offline (unresolved matter in `opd-index`)                       | `PO`           | As in the handling in `opd-index`, write on paper shop copies and copy them into the system after recovery                                                                         | Decisions on stopping and switching        |
| _UNDECIDED_: Means of emergency contact outside business hours (unresolved matter in `opd-index`) | `PO`           | For an incident noticed outside business hours, tell the shop representative and the next shopkeeper on duty through the message book and verbally before opening the next morning | Target, means, and timing of announcements |

## 2. Incident response policy (priority, stop decisions, and announcements)

### 2.1. Determining the priority

`opd-index` only defines the condition for each priority in one line, and does not define which priority applies when which operation of Kinuya stops. The following table shows, for each operation to protect, how the priority is determined from examples of incidents and whether there is a workaround (elaboration).

| Operation to protect                               | Example of an incident                                                               | Workaround without the system                                                  | Priority |
| -------------------------------------------------- | ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------ | -------- |
| Recording over-the-counter sales                   | The checkout screen does not open, or a sale cannot be saved                         | Write on paper shop copies                                                     | P1       |
| Recording sales on credit and checking the balance | The outstanding credit balance is not displayed, or a sale on credit cannot be saved | None (sales on credit are not accepted, because the balance cannot be checked) | P1       |
| All records                                        | The tablet in the shop does not start, or the communication line of the shop is down | Write on paper shop copies, and do not accept sales on credit                  | P1       |
| Checking and adjusting inventory                   | The inventory quantity is not displayed, or a received quantity cannot be saved      | Check the shelves by eye, and note the received quantity in the message book   | P2       |
| Daily closing                                      | The closing totals do not appear after the shop closes                               | Do the closing before opening the next morning                                 | P2       |
| Display                                            | Broken text, or products in the wrong order (records can still be operated)          | Work around it and keep recording                                              | P3       |

- If one incident corresponds to more than one row, use the higher priority.
- When a workaround can no longer be used, raise the priority by one level. For example, if a broken P3 display makes it impossible to select products and sales can no longer be recorded, make it P1.
- _ASSUMPTION_: There is no spare tablet. If the tablet breaks down, treat it as P1, and continue business with paper shop copies until it can be replaced.

### 2.2. Decisions on stopping and switching

The following table elaborates the switching policy of `opd-index` (business does not stop, and new sales on credit are not accepted while outstanding credit balances cannot be checked) into what is stopped or switched at each priority and who decides.

| Priority | What to stop or switch                                                                                                                                     | What not to stop                                                  | Decision maker     | Timing of the decision                                                                                                              |
| -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- | ------------------ | ----------------------------------------------------------------------------------------------------------------------------------- |
| P1       | Switch the recording of sales to paper shop copies                                                                                                         | Business, cash sales                                              | `PO`               | When `OPS` (Operations / Release Manager) cannot confirm the resumption even after the switching deadline of `opd-index` has passed |
| P1       | Do not accept new sales on credit. For repayments of sales on credit, write the amount received on a paper shop copy, and do not reflect it in the balance | Cash sales                                                        | Shopkeeper on duty | When it is noticed that outstanding credit balances cannot be checked                                                               |
| P2       | Put the entry of inventory adjustments on hold, and note received quantities in the message book                                                           | Recording sales and sales on credit                               | `OPS`              | When the report of the incident is received                                                                                         |
| P2       | Carry the daily closing over to before opening the next morning                                                                                            | Recording sales and sales on credit, and the after-closing backup | `PO`               | When it becomes clear after the shop closes that the closing totals do not appear                                                   |
| P3       | None                                                                                                                                                       | All operations                                                    | `OPS`              | When the report of the incident is received, checks that work can continue with the workaround                                      |

In a P1 incident, if the `PO` cannot be reached, the shopkeeper on duty switches to paper shop copies and waits for the `PO` to get in touch (addition).

Whether to return from paper shop copies to recording in the system is decided by the `PO` after `OPS` has confirmed that one sale and one sale on credit can each be recorded. Follow the incident response policy of `opd-index` for the copying and reconciliation after returning. To prevent double counting, reflect repayments of sales on credit in the balance after the reconciliation (addition).

If records need to be corrected in the recovery from a P1 incident, follow emergency access in the [[specdojo:opd-access-control-sample|Operations Policy and Design (Permissions and Accounts)]].

### 2.3. Target, means, and timing of announcements

`opd-index` defines only the verbal announcement to visitors. External users and contractors are outside the scope of the SLA, so no announcement is made to them. P2 and P3 do not affect checkout, so no announcement is made to visitors. The following table shows, for each priority, who is told what, by which means, and when (elaboration).

| Priority | Target of the announcement                                         | What to tell                                                                                                           | Means                                                       | Timing                                                                        |
| -------- | ------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- | ----------------------------------------------------------------------------- |
| P1       | Visitors                                                           | That checkout takes time, and that new sales on credit are not being accepted                                          | Verbally in the shop, and a notice beside the cash register | When recording is switched to paper shop copies                               |
| P1       | Shop representative (`PO`)                                         | The details of the incident, a request to decide on switching, and the prospect of resumption                          | Contact by the escalation table of `opd-index`              | By the deadline of the initial contact in `opd-index`                         |
| P1       | Next shopkeeper on duty (including the family user representative) | The number of paper shop copies, the time at which accepting sales on credit was stopped, and the items not yet copied | The message book in the shop, and verbally                  | At a shopkeeping handoff, and when recording returns to the system            |
| P2       | Next shopkeeper on duty (including the family user representative) | The inventory adjustments on hold, and the carryover of the daily closing                                              | The message book in the shop                                | By closing time that day                                                      |
| P2       | Shop representative (`PO`)                                         | That the daily closing was carried over                                                                                | The message book in the shop, and verbally                  | Before opening the next morning                                               |
| P3       | Shopkeepers on duty (including the family user representative)     | The workaround                                                                                                         | The message book in the shop                                | Before opening on the business day after the day `OPS` checked the workaround |

### 2.4. Incident record

This subsection adds record items to the incident record of `opd-index`, for checking the decisions of this document afterward (addition).

- Keep the times of occurrence and recovery, the priority determined, and the affected operations (“Operation to protect” in the table for determining the priority).
- For P1, keep the time of switching to paper shop copies and the time of returning to recording in the system, the number of paper copies, and the result of the reconciliation after copying.
- In the monthly inspection, `OPS` counts the incidents whose priority was raised because a workaround could no longer be used, and reports to the `PO` whether to revise the table for determining the priority.

## 3. Links to related documents (`opr` and others)

The following table shows the source of the differences in this document, and where the procedures that carry out the policy of this document are placed.

| Type      | Document ID                                                                                     | Purpose                                                                                                                                | Notes                                       |
| --------- | ----------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| Policy    | [[specdojo:opd-index-sample\|Operations Policy and Design (Overall Structure)]]                 | Source of the differences. The conditions of the priorities, the deadline of the initial contact, and the switch to paper shop copies  | Revise this document if the controls change |
| Policy    | [[specdojo:opd-monitoring-sample\|Operations Policy and Design (Monitoring)]]                   | Detection of incidents. The entry point to determining the priority when a monitoring threshold is reached                             | Created                                     |
| Policy    | [[specdojo:opd-access-control-sample\|Operations Policy and Design (Permissions and Accounts)]] | Emergency access when records are corrected in the recovery from a P1 incident                                                         | Created                                     |
| Procedure | [[specdojo:opr-index-sample\|Operations Procedure (Overall Structure)]]                         | Entry point to the operations procedures                                                                                               | Created                                     |
| Procedure | [[specdojo:opr-incident-sample\|Operations Procedure (Incident Response)]]                      | Procedures for isolating the cause of an incident, switching to paper shop copies, copying and reconciliation, and the incident record | Created                                     |
