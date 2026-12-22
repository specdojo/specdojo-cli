---
specdojo:
  id: specdojo:prj-success-criteria-and-acceptance-criteria-recipe
  type: recipe
  status: draft
  rulebook: specdojo:prj-success-criteria-and-acceptance-criteria-rulebook
  sample: specdojo:prj-success-criteria-and-acceptance-criteria-sample
  translated_from:
    locale: ja
    source_hash: c515ac17bfe712727a1b2e58f052bb35b2858c036210a8a0f4ee7c36908d845e
    date: "2026-12-23"
---

# Success Criteria and Acceptance Criteria Recipe

This recipe shows how to start from the business value and finish the conditions so that the approver can decide on the success of the project and on initial acceptance by evidence.

## 1. How to use this recipe

- Inherit the target users and expected benefits from the overview and scope (Why), define the success criteria and acceptance criteria for each business value (What), and decide how to carry out measurement, checking, approval, and reassessment (How). Make each condition traceable by the business value ID and evidence (Trace).

## 2. Information to collect

| Item                              | Information to collect                                                                                                        | Where to get it                                                             |
| --------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| What is in and out of scope       | The deliverables and states assessed this time, and the range not assessed                                                    | Project scope                                                               |
| Users and expected benefits       | Target users, usage situations, and expected changes                                                                          | Project overview                                                            |
| State of success                  | What has to be true for it to be called a success, at the initial release, in the short term, and in the medium and long term | Confirmation with the approver and representative users                     |
| Limits on cost and burden         | The limits on additional cash expenditure, human work time, and operational burden, and who approves them                     | Confirmation with the approver and the responsible party                    |
| Measurement and evidence          | The way of checking, such as observation, counting cases, and cost and work records, and the records that can be kept         | Confirmation with the responsible party and the person in charge of quality |
| Values that cannot be decided yet | Thresholds, deadlines, and premises that have not been decided                                                                | Notes from the process of confirmation                                      |

## 3. Overall procedure

1. Define the business values first, and assign IDs. Both the success criteria and the acceptance criteria are mapped to business values, so unless this is decided, you cannot decide whether a condition is needed.
2. In the assessment target and scope of application, decide the line between the conditions required for initial acceptance and the success criteria assessed after publication.
3. Write the success criteria, including the stages after publication.
4. Write the acceptance criteria, narrowed down to the minimum state in which value provision can start.
5. In the assessment procedure and evidence, write the order of checking and the reassessment after a rejection.
6. Last, write the exception conditions and unresolved matters. Collecting the values you could not decide while writing the conditions reduces omissions.

## 4. Writing each section

### 4.1. Assessment target and scope of application

Questions:

- By which set of conditions, all of which must be met, is GO / Not GO for the initial release decided?
- For which outcomes can causation not be assessed from this project alone?

Tips:

- When you feel like copying what is in and out of scope from the scope document, replace it with a reference to the scope, and write only the line needed for the acceptance decision.
- When an abstract phrase such as “raise the quality” comes up, rephrase it as the state that occurs for users, such as “users can decide on the same basis”.

### 4.2. Success criteria

Questions:

- Which business values have to be realized for the project to be called a success?
- When, and by whom, are the outcomes that can be measured only after publication checked?

Tips:

- Asking the approver “Half a year after publication, what would have to be happening for you to say it was worth continuing?” brings out the state of success in the short term and in the medium and long term.
- When you hear “low cost”, continue by asking about work time, operational burden, and the handling of existing assets and donations, so that the answer does not end with cash expenditure alone. This lets you notice a success that presupposes unpaid work.
- When a threshold comes up, ask back on the spot what is counted, and what the denominator and the basis of comparison are.

### 4.3. Acceptance criteria

Questions:

- What do users do, and with which result can it be accepted?
- Which business value does a technical check support, and why is it needed for that?
- Can everything written in the condition be assessed at the same time? Which values are not decided until later?

Tips:

- When you feel like including the number of uses after publication in the acceptance criteria, move it to the success criteria.
- When words such as “once it is decided” or “at a later date” are mixed into a condition, separate the condition ID into the part that can be assessed now and the part assessed later. Asking whether there is work that would be in trouble if it started with the later part not assessed lets you decide whether to include that part in initial acceptance.
- The verifier and the approver are easily combined into one role, so ask separately “Who looks at the evidence?” and “Who decides on acceptance?”.

### 4.4. Assessment procedure and evidence

Questions:

- Which conditions are checked, by whom, and in what order?
- After a rejection, what is corrected, and which conditions are rechecked?
- When a business value, threshold, assessment timing, or required condition is changed, why is it changed, and which downstream conditions, tests, and evidence already obtained that inherit its condition ID are affected?

Tips:

- The limits on cost and work time are hard to decide after a trial. Place them as a step to approve before the trial.
- When you are about to write only “check result” for the evidence, ask what is kept in the record, such as the check date, verifier, condition ID, and denominator.
- When you add or change a condition, note the reason for the change and the range of impact by condition ID. It becomes a clue when you later ask for the affected items to be compared again.

### 4.5. Exception conditions and unresolved matters

Questions:

- Can initial acceptance proceed even if there are values that cannot be decided yet?
- When something is put on hold, the assessment of which conditions does it affect?

Tips:

- Do not copy the unresolved matters of higher-level deliverables such as the scope; write only those that affect the assessment in this document, with _UNDECIDED_:. Even if the higher-level deliverable writes _TODO_:, use _UNDECIDED_: consistently in this document.

## 5. Going deeper

When the content is shallow, look for claims without a counterpart in the following order.

1. Check which business value each row of the success criteria and acceptance criteria responds to, and remove rows without a counterpart or move them to technical acceptance.
2. For each business value, check at which of the initial release, the short term, and the medium and long term its success is checked, and add missing stages.
3. Check that a third party can later reproduce the same assessment from the measurement method and evidence of each condition.
4. Move outcomes after publication and implementation details that are mixed into the acceptance criteria back to the success criteria or subsequent deliverables.

## 6. Good and bad examples

| Viewpoint                              | Good example                                                                                                              | Bad example                                 |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| Business value                         | The shop representative and the family can check inventory with the same procedure                                        | Make the system convenient                  |
| Initial success criteria               | The shop representative and the family can complete all the required tasks of sales, inventory, and credit balance checks | 90% of the necessary functions are complete |
| Medium- and long-term success criteria | The number of stockouts of popular products decreases by 50% from the one month before operation                          | Shop operations improve                     |
| Acceptance criteria                    | When the product, quantity, and payment method are entered and finalized, one sales record is created                     | The sales function works correctly          |
| Unresolved matters                     | _UNDECIDED_: The shop representative decides the offline recording method before initial operation starts                 | Decide later what to do when offline        |

## 7. Viewpoints

| Viewpoint                          | What to check                                                                                                                         |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Correspondence with business value | Whether it can be explained which expected benefit of the target users each condition responds to                                     |
| Separation from initial acceptance | Whether results of use after publication and medium- and long-term outcomes are not mixed into the pass or fail of initial acceptance |
| Cost and burden                    | When low cost is set as a value, whether human work time and operational burden are not overlooked                                    |
| Scope                              | Whether there is no contradiction with what is in and out of scope in the scope document                                              |

## 8. Final checks

- Each business value can be traced to the success criteria, acceptance criteria, evidence, and the role that decides.
- Each threshold has a measurement target, a unit, and a denominator or basis of comparison.
- For conditions that were added or changed, the reason for the change, and the affected downstream conditions, tests, and evidence already obtained, are recorded by condition ID.
- Undecided values are consistently marked with _UNDECIDED_:, and no _TODO_: of a higher-level deliverable is left copied as it is.
- The pass or fail of each acceptance criterion can be assessed at one time, and conditions not included in initial acceptance have an assessment timing and the reason why provision may start without assessing them.
- No AI Agent is made an approver.
