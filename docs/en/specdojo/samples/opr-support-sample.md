---
specdojo:
  id: specdojo:opr-support-sample
  type: operations
  status: draft
  rulebook: specdojo:opr-rulebook
  based_on:
    - specdojo:opd-index-sample
    - specdojo:opr-index-sample
  supersedes: []
  translated_from:
    locale: ja
    source_hash: 1e1128525a34fcc0eb8fe441b00b9b51d8b59de77b533ccd8418dbe8b27566cd
    date: "2026-12-25"
---

# Kinuya Candy Shop Sales Management System Operations Procedure (First Response to Inquiries)

## 1. Overview (support)

This document is the procedure from accepting an inquiry that arrives at operations / release management (`OPS`: Operations / Release Manager) from the shopkeeper on duty of the Kinuya Candy Shop sales management system (the shop representative or the family user representative) to answering it or handing it off. This document states the differences from the [[specdojo:opr-index-sample|Operations Procedure (Overall Structure)]] (`opr-index`) and makes it concrete, and it follows `opr-index` for the conventions on evidence, priority, and approval. The purpose is that, even on days when the shop representative is absent, the shopkeeper on duty from the family can get an answer within the day when unsure about an operation, and can continue recording. In addition, repeated questions are accumulated in the operation notes in the shop, which supports the key performance indicator (KPI) “recording continues on 90% or more of the business days”. Follow the inquiry handling policy in the [[specdojo:opd-index-sample|Operations Policy and Design (Overall Structure)]] for the contact point, classification, and response targets; this document describes only the procedures.

The following table shows which procedures in this document are affected by the values that are undecided in the operations policy, and how they are handled until decided. When a value is decided, replace the completion condition in the relevant section.

| Unresolved matter                                                        | Handling in the procedures until decided                                                                                          | Affected section                                                              |
| ------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| _UNDECIDED_: Response target for requests about permissions and settings | Move an accepted request to a request in “Procedures for granting and revoking accounts” or “Operational change work”, and end it | First-response procedures for inquiries                                       |
| _UNDECIDED_: Means of emergency contact outside business hours           | Treat an inquiry received outside business hours as accepted before opening on the next business day (from 9:45)                  | Scope and premises of the procedures, First-response procedures for inquiries |
| _UNDECIDED_: Retention period of inquiry records and handoff records     | Keep all records in the contact notebook in the shop and in the issue management, without disposing of them                       | Evidence                                                                      |

## 2. Scope and premises of the procedures

The following table shows the range of inquiries that the procedures in this document cover, and the premises for performing the procedures.

| Item                 | Description                                                                                                                                                                                                                                                                                                                                                                                                                             |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| In scope             | Inquiries from the shopkeeper on duty (the shop representative or the family user representative) to `OPS` about recording sales, inventory, and credit and about the daily closing                                                                                                                                                                                                                                                     |
| Out of scope         | Questions from visitors about products and prices (the shopkeeper on duty answers on the spot), purchase orders, and business operations not covered by the system (such as e-commerce and accounting)                                                                                                                                                                                                                                  |
| Time slot            | Accepted during business hours, 10:00 to 18:00. For the handling outside these hours, follow the table of unresolved matters in “Overview”                                                                                                                                                                                                                                                                                              |
| Required permissions | `OPS` checks by viewing the daily closing record, and does not correct records (the operations category cannot record or correct sales and credit). The shopkeeper on duty cancels and re-records, in the shopkeeping category, records of the same day before the daily closing. Only the shop representative makes corrections after the daily closing and corrections of outstanding credit balances, in the administration category |
| Means used           | The telephone in the shop, the contact notebook in the shop (inquiry record), the operation notes in the shop (knowledge), and the issue management of the project (requests and handoffs)                                                                                                                                                                                                                                              |
| Contact              | The contact point for the first response is `OPS`. The handoff destination is development (`DEV`: Developer) for operations and defects, and the person responsible for the project (`PO`: Project Owner) for closed amounts and for whether to adopt requests. `OPS` handles incidents with “Incident response procedures”                                                                                                             |

## 3. Daily, weekly, and monthly inspection procedures

See `opr-index`. There is no periodic inspection specific to inquiries; whether to add to the operation notes is handled in the monthly revision in “First-response procedures for inquiries”.

## 4. Incident response procedures

See `opr-index`. The conditions for assessing that an inquiry is an incident are shown in the classification table in “First-response procedures for inquiries”.

## 5. Alert handling procedures

Outside the scope of this document. Inquiries do not go through automatic notifications. For the response to notifications, follow “Alert handling procedures” of `opr-index`.

## 6. Backup check and restore procedures

Outside the scope of this document. An inquiry that asks for data to be restored is handled as an incident, and the decision on restoration follows `opr-index`.

## 7. Batch reruns and handling of failures

Outside the scope of this document. Failures of the nightly backup are detected by monitoring, and are not received as inquiries.

## 8. Operational change work

See `opr-index`. After a request to change a setting is accepted with “First-response procedures for inquiries”, move it to the procedures for approval and application in “Operational change work” of `opr-index`.

## 9. Procedures for granting and revoking accounts

See `opr-index`. After a request about permissions is accepted with “First-response procedures for inquiries”, move it to a request in “Procedures for granting and revoking accounts” of `opr-index`.

## 10. First-response procedures for inquiries

### 10.1. Classification and response targets

`OPS` assigns each accepted inquiry to one classification with the following conditions, and finishes the answer or the handoff by the response target. If an inquiry falls under more than one, the row higher in the table takes precedence. If the operation of recording is not possible, it is a “Matter that is an incident”; if recording was possible but the content is wrong, it is a “Request to correct a record”. Being asked how to delete or correct a wrong record is also included in “Request to correct a record”.

| Classification                        | Condition for the assessment                                                                                                                                                              | Example                                                                                                                  | Response target                                                                                                         | Handoff destination and condition                                                                            |
| ------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| Matter that is an incident            | Either sales or credit cannot be recorded (P1), the inventory check or the daily closing is not possible (P2), or the display is broken but recording can continue with a workaround (P3) | “The credit screen does not open”                                                                                        | Contact within 15 minutes for P1, by the close of business of the day for P2, and at the next monthly inspection for P3 | To “Incident response procedures”. If `OPS` does not answer in P1, `PO`                                      |
| Request to correct a record           | Recording was possible, but the content is wrong                                                                                                                                          | “I recorded credit by mistake. I do not know how to delete it”, “I got the quantity of a sale of the previous day wrong” | By opening on the next business day                                                                                     | Corrections after the daily closing go to the shop representative (`PO`)                                     |
| Request about permissions or settings | Asks for an account to be added or deactivated, or for the product master or prices to be changed                                                                                         | “I want to add a person who does the shopkeeping only on Saturdays”                                                      | _UNDECIDED_ (see “Overview”)                                                                                            | To a request in “Procedures for granting and revoking accounts” or “Operational change work”                 |
| Question about an operation           | Recording is possible, but how to perform the operation is unclear                                                                                                                        | “I do not know how to find a product on the inventory screen”                                                            | By the close of business of the day                                                                                     | Operations not in the operation notes, and screens that behave differently from the explanation, go to `DEV` |
| Feature request                       | Asks for an operation or display that the current functions do not have                                                                                                                   | “I want to see the products with many stockouts in a list”                                                               | Decide at the next monthly inspection whether to adopt it                                                               | `PO` decides whether to adopt it                                                                             |

### 10.2. Flow of the first response

For each accepted inquiry, `OPS` proceeds in the following order, and writes the content of each step in the inquiry record.

1. Acceptance: Write the date and time of acceptance, the role that made the inquiry (shop representative or family user representative), and the wording of the inquiry.
2. Conditions for reproduction: Ask the shopkeeper on duty for the screen operated, the order of the operations, and what was displayed, and `OPS` checks the same content in the daily closing record.
3. Impact: Ask whether recording can continue, and whether outstanding credit balances or closed amounts are involved, and decide the classification with the table in “Classification and response targets”.
4. Interim workaround: For a matter that is an incident, tell the shopkeeper on duty the first response in “Incident response procedures”. For a question about an operation, and for canceling a record of the same day before the daily closing, read out the relevant line of the operation notes.
5. Passing on a correction: `OPS` passes a request for a correction after the daily closing to the shop representative, who makes the correction. When the shop representative is absent, leave only the acceptance in the inquiry record, and tell the shopkeeper on duty that the correction waits until the shop representative returns.
6. Whether a handoff is needed: If a handoff condition in the table of “Classification and response targets” applies, file the matter in the issue management, and write the `ticket_id` in the inquiry record. If none applies, write the answer given, and end it.

The following is an example entry in the inquiry record when a request to correct a record of the same day was answered.

```text
Accepted: 11/24 15:10 Family user representative “I recorded credit by mistake. I do not know how to delete it”
Classification: Request to correct a record (recording can continue. Entry of the same day, before the daily closing)
Answer: You can delete it with “Cancel” on the customer screen, for entries of the same day only (operation notes “Canceling credit”)
Handoff: None
```

### 10.3. Completion condition and monthly revision

An inquiry is complete when either of the following is met.

- Answered: `OPS` confirmed by telephone or in the contact notebook that the shopkeeper on duty was able to operate as answered and continue recording, and wrote the classification, the answer, and that there was no handoff in the inquiry record.
- Handed off: `OPS` wrote the `ticket_id` filed in the issue management in the inquiry record, and the handoff destination received the filing. The completion of the response at the handoff destination is tracked in the issue management.

At the monthly inspection in `opr-index`, `OPS` counts the inquiry records by classification, and adds to the operation notes in the shop the questions about the same operation that came more than twice in the month. Write the number of inquiries that passed the response target in the record of the monthly inspection, and report it to `PO`.

## 11. Evidence

The following table shows where the evidence of the procedures in this document is kept and by which identifiers it is matched.

| Type of evidence | Storage location                    | Retention period                   | Who may view it           | Minimum identifiers to keep                                                |
| ---------------- | ----------------------------------- | ---------------------------------- | ------------------------- | -------------------------------------------------------------------------- |
| Inquiry record   | Contact notebook in the shop        | _UNDECIDED_ (see “Overview”)       | Shopkeeper on duty, `OPS` | Date and time of acceptance, classification, and `ticket_id` for a handoff |
| Handoff record   | Issue management of the project     | _UNDECIDED_ (see “Overview”)       | `OPS`, `DEV`, `PO`        | `ticket_id`, classification, handoff destination                           |
| Operation notes  | Operation notes in the shop (paper) | Keep the latest version            | Shopkeeper on duty, `OPS` | Item name, date of the addition                                            |
| Monthly revision | Record of the monthly inspection    | Follow the evidence of `opr-index` | `OPS`, `PO`               | `ticket_id`, target month                                                  |

When a procedure is newly written or revised, `OPS` rehearses the following 4 cases in the verification environment, and confirms that each case meets the completion condition in “First-response procedures for inquiries”.

- A question about an operation in the operation notes (how to find a product on the inventory screen) can be answered as written in the operation notes.
- A question about an operation not in the operation notes becomes a handoff to `DEV`, and is filed in the issue management.
- A request for a correction after the daily closing becomes a handoff to `PO`.
- An inquiry that “credit cannot be recorded” is assessed as P1, and moves to the contact in “Incident response procedures”.

`OPS` keeps the date of the check, the environment of the check, and pass or fail as the result of the rehearsal in the same record of the monthly inspection as the monthly revision.

## 12. Links to related documents

The following table shows the decision criteria for the procedures in this document, and the documents that hold the procedures of the handoff destinations.

| Type      | Document ID                                                                             | Purpose                                                                                                               | Notes   |
| --------- | --------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- | ------- |
| Policy    | [[specdojo:opd-index-sample\|Operations Policy and Design (Overall Structure)]]         | Check the contact point, classification, response targets, and priority conditions                                    | Created |
| Procedure | [[specdojo:opr-index-sample\|Operations Procedure (Overall Structure)]]                 | Hand off to the procedures for incident response, permissions, and changes, and to the common conventions on evidence | Created |
| Procedure | [[specdojo:opr-incident-sample\|Operations Procedure (Incident Response)]]              | Switch to paper shop copies of sales in P1                                                                            | Created |
| Procedure | [[specdojo:opr-access-control-sample\|Operations Procedure (Permissions and Accounts)]] | Move a request about permissions to a request for granting, changing the category, or revoking                        | Created |
| Procedure | [[specdojo:opr-change-sample\|Operations Procedure (Operational Changes)]]              | Move a request for a bulk change of the product master or prices to “Operational change work”                         | Created |
| Plan      | (None)                                                                                  | The procedures in this document do not refer to migration or switchover plans                                         | -       |

If the inquiry handling policy in the operations policy, or the priority or contacts in `opr-index`, change, revise the table in “Classification and response targets” of this document and the completion condition at the same time.
