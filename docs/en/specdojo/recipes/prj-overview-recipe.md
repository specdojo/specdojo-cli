---
specdojo:
  id: specdojo:prj-overview-recipe
  type: recipe
  status: draft
  rulebook: specdojo:prj-overview-rulebook
  sample: specdojo:prj-overview-sample
  translated_from:
    locale: ja
    source_hash: 89abe8cffaeac5ea8b0f149e104c51cd9a383d0a309bcb0e1210495e821e4f65
    date: "2026-12-24"
---

# Project Overview Recipe

This recipe shows how to finish a project overview so that readers can understand the premises for the decision to initiate the project in a short time.
It covers questions, steps for going deeper, tips for making the content specific, and viewpoints for review.

## 1. How to use this recipe

- First, write out the hypothesis of the project roughly.
- Next, while answering the questions for each section, make the background, necessity, guiding principles, intended outcomes, expected benefits, and premises specific.
- Last, use the viewpoints to check that the content is not too vague and that you have not written too much detail that should be delegated to subsequent documents.
- Organize the users' problems, the risk of doing nothing, and the intended value (Why), the desired state and expected benefits (What), and the central hypothesis and basis for decisions (How), and make the correspondence from the background to the necessity, intended outcomes, and expected benefits traceable (Trace). Delegate the detailed scope, acceptance criteria, and design to subsequent documents.

## 2. Information to collect

Do not try to write accurately from the start; collect the following as short notes.

| Item                            | Information to collect                                                                             |
| ------------------------------- | -------------------------------------------------------------------------------------------------- |
| Project name                    | A name by which readers can identify the target                                                    |
| Target area                     | Which activities, business operations, services, or systems are covered                            |
| Current state                   | What is happening now                                                                              |
| Problems                        | Who is in trouble, and with what                                                                   |
| Risk of doing nothing           | What gets worse if the project is not carried out                                                  |
| Central hypothesis              | Whose issue is addressed, with which intervention, and what change results                         |
| Desired state                   | What has to become possible for it to count as progress                                            |
| Basis for decisions             | Principles to give importance to in how the work proceeds, and ideas that cannot be compromised    |
| Benefits at the initial release | Benefits that can be checked before provision starts, such as by a trial with representative users |
| Short-term benefits             | Use, adoption, reuse, and direct improvement of issues after provision starts                      |
| Medium- and long-term benefits  | Benefits aimed at as the continuity of the business or activity and as wider effects on society    |
| Premises and constraints        | What will not change, what the project depends on, and what is not decided yet                     |
| Publication policy              | The range to publish, the information not to publish, and who is expected to reuse it              |

## 3. Overall procedure

1. With the H1 and the opening sentence, define in one sentence what project it is.
2. In the background, write the current state and the problems separately.
3. In the necessity, write why the project needs to be carried out now, and, if needed, put the central hypothesis in one sentence.
4. In the guiding principles, narrow the basis for decisions down to two to five items.
5. In the intended outcomes, list the direction of the outcomes in bullets.
6. In the expected benefits, separate the benefits at the initial release, in the short term, and in the medium and long term, and set the measurement methods.
7. In the premises, state explicitly the scope of application, the premises that will not change, the premises the project depends on, human responsibility for decisions, the publication policy, the selection policy, and the unresolved matters. When AI Agents are used in the business operations, also state explicitly their role and the boundary with human decisions.
8. Last, check that the content to be detailed is delegated to subsequent documents.

## 4. Writing each section

### 4.1. Opening sentence

Place the opening sentence directly under the H1, as one sentence.

Questions:

- What does this project support?
- Who uses it, or whom does it affect?
- Through what does it achieve which state?

How to write:

- It is easier to write in the form “A is a D that supports C through B”.
- Do not pack in too many benefits, indicators, or implementation methods.
- Keep it at a level of detail that lets readers grasp the target in the first 10 seconds.

Good example:

> The Kinuya Candy Shop sales management system is a business support system for small shops that manages over-the-counter sales, inventory, and the sales on credit of regular customers in one place, and makes it easier for the shop representative to keep up daily operations even alone.

Bad example:

> It is a convenient system for appropriately improving shop operations.

### 4.2. Background

In the background, write the current state and the problems without mixing them.

Questions:

- What is the situation now?
- Who is in trouble, and in which work?
- How often does that problem recur?
- What impact can already be seen?

Tips for making it specific:

- First, explain the context in one or two paragraphs.
- After that, list the problems that have surfaced in bullets.
- When facts and guesses are mixed, treat the guesses as “hypotheses”.

Good example:

- Stockouts of popular products are increasing.
- The timing and quantity of purchasing rely on intuition, and inventory is very uneven.
- When someone other than the shop representative minds the shop, the status of sales, inventory, and sales on credit cannot be checked immediately.

Bad example:

- The current situation is difficult in various ways, and business improvement is needed.

### 4.3. Necessity

In the necessity, explain why the issues shown in the background need to be addressed.

Questions:

- What gets worse if nothing is done?
- What opportunity is lost if it is not addressed now?
- Whose burden, risk, or decision cost increases?
- As an initial response, what needs to be stabilized first?
- Whose issue, and which issue, is addressed? With which intervention? Which value is expected to result?

How to write:

- Write the risk of doing nothing and the reason to start, not a repetition of the background.
- If there are reasons related to time, such as a deadline or a busy season, write them.
- Do not write “It is necessary because it is necessary”; show the impact of not addressing the issue.
- When it is important that several values hold at the same time, put the central hypothesis in one sentence, and make its components readable as value hypotheses.

### 4.4. Guiding principles

In the guiding principles, define the basis for decisions of the project briefly.

Questions:

- What has priority when you are unsure?
- What should not be overdone?
- Which value is that way of proceeding chosen to protect?
- Which principles affect the subsequent scope, design, and acceptance criteria?

How to write:

- Narrow the principles down to two to five items.
- Write each principle as “name + one-sentence explanation”.
- The name of a principle may be in Japanese only (in a document in another language, follow [[specdojo:document-metadata-standard|Document language and substitutions]]). When you add an English name, also add a translation that conveys the meaning to readers.

Example:

1. **Record first**: Give priority to continuing daily recording over advanced analysis.
2. **Operate without hesitation**: Keep the number of screens and input items to a minimum.
3. **Start small and improve**: Limit the initial release to the in-shop operation of a single shop.

### 4.5. Intended outcomes

In the intended outcomes, write the direction of the outcomes the project wants to provide.

Questions:

- What has to become possible for it to be worthwhile to carry out the project?
- Which users, workplaces, or activities become easier?
- How far does the initial scope extend?
- What content should be detailed in subsequent documents?

How to write:

- Do not lean only toward specific function names; write the desired state.
- Delegate the detailed scope and what is out of scope to `prj-scope`.
- About four to six bullets are easy to read.

Good example:

- Manage the sales of candy, the inventory, and the sales on credit of regular customers in one place with a simple system.
- Even when the family minds the shop, make it possible to check the inventory status and the outstanding credit balances with the same procedure.

Bad example:

- Build a product master screen, a sales entry screen, an inventory list screen, a customer search screen, and a monthly aggregation screen.

### 4.6. Expected benefits

In the expected benefits, separate the value checked before the initial release, the short-term results of use after provision starts, and the business and social outcomes aimed at in the medium and long term.

Questions:

- What can be judged at the time of the initial publication or initial release?
- Can the target users complete the main usage situations without explanation or special support?
- In the short term after publication or the start of operation, how are actual use, adoption, reuse, and direct improvement checked?
- In the medium and long term, what outcomes should be brought to the business, operations, and society?
- How are outcomes that cannot be attributed to this project alone checked as a contribution?
- Are the numerical targets initial hypotheses, or finalized committed values?
- Can the measurement method be reproduced?

How to think about initial-release indicators:

- Check whether representative users can complete the main usage situations, from task completion, serious dead ends, time taken, and the support needed.
- Having all the deliverables and functions ready is an acceptance criterion; do not use that alone as an indicator of user value.
- Even when QCD is covered, show its relationship with users completing their work and with business benefits.

How to think about short-term indicators:

- Set the number of uses, continued use, reuse, and direct improvement recognized by users after publication or the start of operation.
- Immediately after publication or the start of operation, the denominator is small, so start from cumulative counts and specific cases of use.

How to think about medium- and long-term indicators:

- Set outcomes close to the final purpose of the project, such as sales, stockouts, burden, business continuity, contribution to social issues, opportunities for participation, and transparency.
- When outcomes are affected by external factors, do not assert sole causation; check the change before and after use and the contribution of this project.

Selecting time horizons:

- Do not create all three time horizons as a matter of course. If there is a time horizon that is not set, such as when a trial cannot be carried out before the initial release or when medium- and long-term outcomes are not pursued, delete its heading and table, and write the reason for the omission or another assessment timing in the body of the expected benefits.
- For the time horizons that are set, provide the viewpoint, indicator, target, and measurement method.

Entry example (in the deliverable, write each time horizon in its own table of the template):

| Time horizon         | Viewpoint              | Indicator                                                                                      | Target (initial target)                      | Measurement method (including the assessment timing)                                                                       |
| -------------------- | ---------------------- | ---------------------------------------------------------------------------------------------- | -------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Initial release      | Task completion        | The shop representative can complete sales, inventory, and credit balance checks               | Completion rate of required tasks 100%       | In a trial of the representative scenarios before the release, record the results of operations and the support needed     |
| Short term           | Adoption in operation  | Percentage of business days on which records of sales, inventory, and sales on credit are kept | 90% or more of business days (hypothesis)    | Aggregate every day for 2 weeks after the release whether there are records, and assess at the end of the period           |
| Medium and long term | Reduction in stockouts | Number of stockouts of popular products                                                        | 50% reduction from the baseline (hypothesis) | Use one month before operation starts as the baseline, and compare the number of stockouts after operation starts by month |

How to fill it in:

- Write the assessment timing (such as the time of the initial release, a period after operation starts, or after the baseline is determined) in the explanation of each time horizon or in the measurement method column.
- Show whether a target is an initial hypothesis or a finalized value by the column name (“Target” for initial-release indicators assessed by a trial, and “Initial target” for short-term and medium- and long-term indicators before the baseline is determined) and in the body of the expected benefits.

Tips for review:

- Correct indicators for which it is unclear what is counted.
- For relative targets such as “50% reduction”, set what they are compared with.
- When something cannot be measured, do not write “undecided”; write what to record so that it can be assessed later.

### 4.7. Premises

In the premises, state explicitly the boundaries that readers of the project overview easily misunderstand, and the premises that affect subsequent documents and plans.

Questions:

- What is included in the initial scope, and what is not?
- What premises will not change for the time being (such as the team structure, the operating procedure, and how the business is carried out)?
- What does the project depend on? What is each dependency? What is the condition that must hold? What is the impact on subsequent deliverables and the schedule if it does not hold?
- What is the position of the human who takes on the final decision and accountability? When AI Agents are used in the business operations, to what extent of support are they limited?
- How far are this document and the deliverables published, and what is not published? When they are published or reused, what is the reason for choosing that range? What premises does a human check before publication?
- When users apply the content of this document to their own situation, what may they take and what may they omit (selection policy)?
- What are the unresolved matters, and in which document or at what timing are they decided?

How to write:

- Write “premises that will not change”, “premises the project depends on”, “responsibility for decisions”, “publication policy”, “selection policy”, and “unresolved matters” separately. For an item that does not apply, write the reason in one sentence. Only when AI Agents are used in the business operations, add their role and the boundary with human decisions.
- For the premises the project depends on, pair what it depends on with the condition that must hold, and pass those with a large impact when they do not hold to subsequent documents as unresolved matters or risks.
- For responsibility for decisions, state explicitly that a human takes on the final decision and accountability. When AI Agents are used in the business operations, also state explicitly that they are limited to support, and do not write as if they were the final decision maker.
- For the publication policy, write what is published separately from what is not published (such as personal information, nonpublic information, and confidential information). Do not write the personal information or nonpublic information itself.
- For unresolved matters, use _UNDECIDED_: and add when they are decided.

## 5. Going deeper

When the content feels shallow, go deeper in the following order.

1. Make **who is in trouble** specific.
2. Write **what occurs repeatedly** as facts.
3. Write **what gets worse if nothing is done**.
4. Decide **the minimum state to achieve initially**.
5. Check **the central hypothesis and value hypotheses** by the relationship between the issue, the intervention, and the expected change.
6. Narrow **the basis for decisions when you are unsure** down to two to five items.
7. Separate **the indicators tried before the initial release**, **the short-term indicators after provision starts**, and **the indicators traced in the medium and long term**.
8. Extract **the details to delegate to subsequent documents**.

## 6. Good and bad examples

| Viewpoint          | Good example                                                                                                                                                                | Bad example                                       |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------- |
| Opening sentence   | A business support system for small shops that manages over-the-counter sales, inventory, and sales on credit in one place                                                  | A system that makes shop operations convenient    |
| Background         | Stockouts, uneven inventory, and omissions in managing sales on credit are occurring                                                                                        | People in the shop are in trouble                 |
| Necessity          | If paper-based operation continues, the risk to shop continuity increases                                                                                                   | It is better to build it soon                     |
| Guiding principles | Give priority to continuing daily records over advanced analysis                                                                                                            | Make it easy to use and full of functions         |
| Intended outcomes  | Inventory and sales on credit can be checked with the same procedure even when the family minds the shop                                                                    | Build an inventory screen                         |
| Expected benefits  | Check the completion of the main operations at the initial release, the adoption of recording in the short term, and the reduction in stockouts in the medium and long term | Complete the functions and make things convenient |
| Premises           | In the initial release, e-commerce integration, management of multiple shops, and full-scale accounting integration are out of scope                                        | Handle various things as needed                   |

## 7. Viewpoints

After you finish writing, check with the following viewpoints.

| Viewpoint                       | What to check                                                                                                                                                                                                                                   |
| ------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Readability at a glance         | Whether the overview of the target project can be understood from the H1 and the opening sentence alone                                                                                                                                         |
| Specificity of the background   | Whether the current state, problems, and impact are written specifically                                                                                                                                                                        |
| Clarity of the necessity        | Whether the risk of doing nothing and the reason to act now connect with the background                                                                                                                                                         |
| Consistency of the hypotheses   | When a central hypothesis is set, whether it leads to the value hypotheses, principles, and expected benefits                                                                                                                                   |
| Basis for decisions             | Whether the guiding principles are at a level of detail that can be used for later scope and design decisions                                                                                                                                   |
| Level of detail of the outcomes | Whether the intended outcomes are not merely a list of functions                                                                                                                                                                                |
| Measurability of the indicators | Whether the indicator, target, measurement method, and assessment timing are clear                                                                                                                                                              |
| Time horizons                   | Whether the benefits at the initial release, in the short term, and in the medium and long term are neither mixed nor missing                                                                                                                   |
| User value                      | Whether changes in use, business, and society are shown, not only the completion rate of deliverables                                                                                                                                           |
| Division of responsibilities    | Whether not too much is written in this document about authorization, acceptance criteria, and the detailed scope                                                                                                                               |
| Premises                        | Whether the premises that will not change, the premises the project depends on (what it depends on, the condition that must hold, and the impact when it does not hold), the selection policy, and the unresolved matters are stated explicitly |
| Responsibility for decisions    | Whether a human takes on the final decision and accountability, and AI Agents, when used, are limited to support                                                                                                                                |
| Suitability for publication     | Whether the range to publish and the information not to publish are shown, and no personal information, nonpublic information, or confidential information is included                                                                          |

## 8. Final checks

- All the sections shown in “Overall procedure” are present.
- For each section, it is clear why the information is necessary.
- Numerical targets have a measurement method and assessment timing, and it is clear whether they are initial hypotheses or finalized values.
- If there is a time horizon that is not set, the reason for the omission or another assessment timing is written.
- The indicators for the initial release, the short term, and the medium and long term connect from user value to wider effects.
- Initial hypotheses, unresolved matters, and content delegated to subsequent documents are not mixed.
- Places corrected because of a change along the way contain only the content after the change. The reason for the change and the content before and after it are kept where changes are recorded, as decided in the scope.
- Not too much is written about the detailed scope, acceptance criteria, authorization information, or design details.
- When a central hypothesis is set, the target people, issue, intervention, and expected change correspond consistently to the intended outcomes, basis for decisions, and expected benefits.
