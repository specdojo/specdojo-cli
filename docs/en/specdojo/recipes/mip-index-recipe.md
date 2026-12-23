---
specdojo:
  id: specdojo:mip-index-recipe
  type: recipe
  status: draft
  rulebook: specdojo:mip-index-rulebook
  sample: specdojo:mip-index-sample
  translated_from:
    locale: ja
    source_hash: 67ed7986ec8fab32faeafd569d301b6c0a56dd398de9e8bd012e9b60d26b4d5d
    date: "2026-12-23"
---

# Migration Plan Recipe

This recipe shows how to put what is migrated, what must be in place to switch over, and how to go back if it fails into a form with which the people who decide do not hesitate on the day.

## 1. How to use this recipe

- From the reason why the migration is needed and the business operations that cannot be stopped (Why), decide the range to migrate and the success conditions (What), and choose the method, the decision points, and the way back (How). Give the success conditions item names, and refer to them by those names from the decision points, roles, and risks (Trace).
- Decide the success conditions first, and write the schedule and the flow of the day later. If you start from the schedule, the criteria are loosened afterward to meet it.
- Leave the mapping and conversion of each field, the rehearsal, the procedure of the day, and the transition of operations to the respective downstream documents. In this document, write the range, criteria, and decision points that they follow.

## 2. Information to collect

| Item                                 | Information to collect                                                                                             | Where to get it and whom to ask                                  |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------- |
| Reason for the migration             | Why the current mechanism cannot be continued, and the dates that cannot be moved                                  | Project overview, PO                                             |
| Range                                | The business operations, functions, interfaces, and data to migrate, and what is not migrated                      | Scope, BA                                                        |
| When it can be stopped               | The time slot and length for which business may be stopped, and the business operations that cannot be stopped     | Person responsible for the business, non-functional requirements |
| Pass criteria                        | The discrepancy that is allowed, the conditions for acceptance, and who decides on pass or fail                    | Acceptance criteria, PO and QE                                   |
| Actual state of the migration source | The form of the records (paper, spreadsheet, DB), the number of records, and when the values become final          | People currently in charge of the business, DEV                  |
| How far you can go back              | Whether the loaded data can be deleted or overwritten, and how long the old mechanism can be kept                  | Specification of the migration destination, ARC and OPS          |
| Stakeholders                         | The people who perform the migration, the people who check the values, and the external parties and their contacts | Member definitions, person in charge of contracts                |

## 3. Overall procedure

1. Write the background and purpose, and the premises and constraints, briefly. Fix the allowed downtime and the dates that cannot be moved here, first.
2. Write the list of migration targets. Listing first what is not migrated and what lies on the border between migrating and not migrating reveals gaps in the range.
3. Write the success conditions and acceptance criteria. For each row of the list of migration targets, decide what must be in place to say that it has been migrated.
4. Choose the method, and line up the phases. If there is data whose values become final later, divide the phases there.
5. Write the cutover overview. Assign the items of the success conditions to the decision points at the times when they can be judged, and decide the handling on failure.
6. Write the team structure and roles, and the migration risks. Assign the decision points and the handling on failure to who performs them.
7. Write the hypercare policy. At the end, decide for each downstream document whether to create it, and place a navigation link or the reason for not creating it.

## 4. Writing each section

### 4.1. Background and purpose of the migration, premises and constraints

Questions:

- Without the migration, what becomes impossible, and when?
- When, and for how long, may business be stopped? If it cannot be stopped, can you write 0?
- Which of the dates cannot be moved? Who decided them?

Tips:

- For the constraints, leave only those that narrow the choice of method or schedule. Remove general statements that do not affect the choice.
- For a provisional premise, add when and by whom it is confirmed.

### 4.2. List of migration targets

Questions:

- Where is the data that is not migrated referred to after the migration?
- Into which side, old or new, do transactions that span the time of the switchover go (such as those received but not yet paid)?

Tips:

- In a row on the border, write the condition that separates the two (such as a date). If you do not, the same transaction goes into both or into neither.
- When you start writing the mapping of tables or fields, move it to the data migration design.

### 4.3. Success conditions and acceptance criteria

Questions:

- Which data, for which period, is compared with what?
- Are things that can be judged at different times mixed in one item?
- On a fail, which of postponement, rollback, and alternative procedure is taken?

Tips:

- Make each criterion a sentence with which the person who assesses it can say pass or fail by looking only at the comparison results.
- Separate the conditions under which business may be started from the conditions under which the migration may be ended. Then, even if there are values that become final later, you can decide whether business may start first.

### 4.4. Migration method and period

Questions:

- If the old and new are used in parallel, whose workload increases, and which is treated as authoritative?
- What must be in place for each phase to be finished?

Tips:

- Leave the methods you did not choose as well, with the reason in one sentence.

### 4.5. Cutover overview

Questions:

- Which success condition is looked at, at which decision point? Are the results available at the time they are looked at?
- At which point does going back become impossible?
- When a decision point is not passed by the due date, with what is business continued?

Tips:

- Assume a fail at each decision point, and trace aloud who does what next. A decision point you cannot answer for lacks its handling on failure.
- When work items to the minute start to line up, move them to the cutover plan.

### 4.6. Team structure and roles, migration risks

Questions:

- Are the person who migrates and the person who compares the results and decides on pass or fail the same? If they are the same, what is the other means of noticing errors?
- If the reply of an external party is late, which decision point stops?
- For a serious risk, who judges that it has occurred, and at what point?

Tips:

- Pick up risks from the provisional items in the premises and constraints and from how the success conditions are measured. Do not write risks that apply to any migration.

### 4.7. Post-migration hypercare policy

Questions:

- Who receives problems caused by the migration and problems of day-to-day business, and how are they told apart?
- What must be confirmed for the watch period to end?
- Until when, and for what, are the old mechanism and ledgers kept?

Tips:

- Decide the period not only by the number of days but from the cycle in which problems are found, such as “until the monthly comparison has been finished 3 times”.

### 4.8. Deciding whether to create the downstream documents

Questions:

- Is one data migration design enough? If it is, is there anyone for whom the common policy should be split into a separate document?
- Does anything remain that cannot be known without trying it in advance? Can all records be compared on the spot and loaded again?
- On the day, are there arrangements to the minute or handovers between the people in charge?
- After the migration, are new monitoring or operations procedures needed?

Tips:

- Even if the migration source is paper ledgers, do not conclude from that alone that it is a small migration. If the copied sheets are imported together and business is stopped to switch over, a rehearsal and a procedure for the day are needed.
- For a document you decided not to create, show even the section in which its content was written instead. If you cannot show it, you cannot yet say that the document is not needed.

## 5. Going deeper

When the content is shallow, look for claims without a counterpart in the following order.

1. Check whether each row of the list of migration targets can be confirmed by one of the success conditions. Add an item for a row that cannot be confirmed.
2. Check at which decision point each item of the success conditions is looked at. For an item that is not looked at anywhere, add a decision point or remove the item.
3. Make the decision points fail one by one, and trace the handling on failure, the rollback policy, and the roles. If there is a dead end, fill it in.
4. Check whether the matters you wrote as left to downstream documents are actually in the document they are left to, or in the section used instead.

## 6. Good and bad examples

| Viewpoint            | Good example                                                                                                                                                                                                | Bad example                                                             |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| Border of the range  | “The unpaid amounts for goods received by the end of the year go into the opening balance, and the goods received after the New Year go into the monthly journal entries”                                   | “Migrate accounts payable”                                              |
| Success condition    | “Compare all balances of the 4 accounts at the end of the year with the values of the migration source; the difference per account is 0 yen. On a fail, load them again, and do not go on to the next step” | “The balances have been migrated correctly”                             |
| Decision point       | There is an alternative procedure for when it is not passed by the due date, and even the way to catch up                                                                                                   | There is only the name of the decision point, and nothing beyond a fail |
| Document not created | “`mtp-index` is not created. There are 10 values, all of which can be compared on the spot and corrected by overwriting. The comparison is written in the data migration design”                            | “Omitted because of the small size”                                     |

## 7. Viewpoints

| Viewpoint              | What to check                                                                                                                                           |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Can it be decided      | Whether the person who decides on GO/NO-GO can decide with only this document and the comparison results                                                |
| Is it closed           | Whether every decision point has the next action on a fail and the person who performs it                                                               |
| Is the range aligned   | Whether the migration targets, the success conditions, and the targets of the data migration design match                                               |
| Boundary of delegation | Whether the document shows where details are left to, or the section used instead, without copying the mapping of fields or the procedure to the minute |

## 8. Final checks

- The item names of the success conditions are the same in the minimum conditions for GO, the decision points, and the section on roles.
- The allowed downtime does not contradict the success conditions or the timeline of the day.
- For each provisional or undecided matter, there is a person who confirms it and a time to do so.
- For each downstream document, there is a navigation link, or the reason for not creating it and the section used instead.
