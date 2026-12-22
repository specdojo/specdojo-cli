---
specdojo:
  id: specdojo:pm-communication-plan-recipe
  type: recipe
  status: draft
  rulebook: specdojo:pm-communication-plan-rulebook
  sample: specdojo:pm-communication-plan-sample
  translated_from:
    locale: ja
    source_hash: aa72eac485279d29f3bddaff0a7510f655e646abbd2171a8b06cc33ea4bd3643
    date: "2026-12-23"
---

# Communication Plan Recipe

This recipe shows how to turn what stakeholders need to decide and check into occasions and places to record.

## 1. How to use this recipe

- Turn the information needs in the register (Why) into who decides or checks what and when (What), decide the means and responsibilities (How), and make them traceable by where to record and by stakeholder ID (Trace).

## 2. Information to collect

| Item                               | Information to collect                                              | Where to get it                                   |
| ---------------------------------- | ------------------------------------------------------------------- | ------------------------------------------------- |
| Information needs                  | Who needs to decide or check what                                   | Stakeholder register                              |
| Triggers                           | Decision gates, milestones of trials, exceeded limits               | Management plan                                   |
| Decision path                      | The person who makes the final decision for each condition          | Ask the PO                                        |
| Responsible parties                | Adopted Role codes                                                  | Role definition                                   |
| Information that cannot be handled | Information that cannot go into published records or to an AI Agent | Parties concerned and collaborating organizations |

## 3. Overall procedure

1. Write the occasions first. Until the occasions are decided, the escalation conditions and the information handled are not decided.
2. Write the escalation, the information management and publication, and the revision triggers and unresolved matters, in this order.
3. Write the policy and scope of application last. Once the occasions are ready, you can say with a basis whether to hold meetings.

## 4. Writing each section

### 4.1. Policy and scope of application

Questions:

- Are there decisions that can be made only in a meeting?
- In which cases is an asynchronous record not enough?
- Where is the line between the organizing and drafting left to an AI Agent and the agreement, approval, and publication that people take on?

Tips: Do not copy the list of stakeholders from the register; replace it with a reference.

### 4.2. Communication occasions

Questions:

- Without this occasion, whose decision would stop?
- What does the other person look at to decide?
- Which Role code has the responsibility for leaving the result where it is recorded?

Tips: Starting from what to convey turns it into a list of reports. An occasion for which you cannot answer where it is recorded has no settled purpose.

### 4.3. Escalation

Questions:

- Under which conditions does the decision maker change?
- What does the person who makes the first response bring?

Tips: Separate by who decides, not by urgency. Doubts about the output of an AI Agent are easily missed.

### 4.4. Information management and publication

Questions:

- Which information cannot go into published records or to an AI Agent?
- Within what range is there consent to use what the parties concerned say and the trial data?
- Which Role code copies what was decided verbally, and into which management record?

Tips: Write that the generation source is corrected, not the generated view.

### 4.5. Revision triggers and unresolved matters

Questions:

- Which changes make the table of occasions no longer fit?
- When you change the timing of contact, the decision path, or the means, who updates which plans, tasks, and settings to follow, and where is it recorded that the change was reflected?
- For which occasion does each open question change the target, the timing, or the means?

Tips: Ask who decides and when, and write it.

## 5. Going deeper

1. For each row of occasions, check which information need it serves, and remove rows without a counterpart.
2. Remove meetings and reports without a place to record.
3. For each escalation condition, check on which occasion it is found.

## 6. Good and bad examples

| Viewpoint  | Good example                                                                                         | Bad example                      |
| ---------- | ---------------------------------------------------------------------------------------------------- | -------------------------------- |
| Occasion   | After a representative trial, the users check the value and the burden                               | Hold a user meeting regularly    |
| Evidence   | Leave the evaluation result and whether it is adopted in the trial record                            | Write only that it was discussed |
| Escalation | When the cost is expected to exceed the limit, the PM drafts a reduction proposal and the PO decides | Report serious problems promptly |

## 7. Viewpoints

| Viewpoint                   | What to check                                                                     |
| --------------------------- | --------------------------------------------------------------------------------- |
| Gaps                        | Every information need corresponds to an occasion                                 |
| Duplication                 | A check with the same partner, content, and timing is not split over several rows |
| Whether a meeting is needed | For each meeting, you can say why the matter cannot be decided asynchronously     |

## 8. Final checks

- Each row of occasions connects to both an information need and where to record.
- Agreement, approval, and publication are not left to an AI Agent.
- Every verbal decision has a Role code that copies it and a place to record it.
- For the information in published records, you can say which information category it falls under.
