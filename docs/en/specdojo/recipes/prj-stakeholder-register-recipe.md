---
specdojo:
  id: specdojo:prj-stakeholder-register-recipe
  type: recipe
  status: draft
  rulebook: specdojo:prj-stakeholder-register-rulebook
  sample: specdojo:prj-stakeholder-register-sample
  translated_from:
    locale: ja
    source_hash: 9479bd604983816a082972f05c6a5d0a245a9cfd1b66e648e16b2435927f5a47
    date: "2026-12-25"
---

# Stakeholder Register Recipe

This recipe shows how to finish a stakeholder register so that the business value, the impact on users, and the matters to agree on can be judged from it.

## 1. How to use this recipe

- The register identifies the stakeholders and the matters to agree on (What) from the purpose and the impact on users in the project overview (Why), and decides the engagement policy and information needs (How). Make each stakeholder traceable from the stakeholder list to the evidence requirement by the same `STH-<KEY>` (Trace).

## 2. Information to collect

| Item                                         | Information to collect                                                                                                  | Where to get it                                          |
| -------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| Purpose and users                            | Which issue of whom is improved, and the direct and indirect users and their usage situations                           | Project overview                                         |
| Situations of decision and agreement         | Who decides what, for the start, scope, changes, publication, and start of use                                          | Confirmation with the person accountable for the project |
| Team structure for execution and cooperation | People in charge of execution and of operation, external collaborators and how they are involved, and the adopted roles | Team structure and member definitions                    |
| Concerns                                     | Factors in the burden of use, impact of changes, continuity, suitability for publication, and delays in agreement       | Interviews with each stakeholder                         |
| Involvement of AI Agents and tools           | The role of the person responsible for checking the inputs, constraints, and generated results                          | Confirmation with the person in charge of execution      |

## 3. Overall procedure

1. Write the stakeholder list first, and decide the IDs. Unless the IDs are decided, the rows of the other tables cannot be connected.
2. In the influence/interest analysis, write the expectations, concerns, necessary agreements, and basis for the evaluation.
3. Write the engagement policy starting from the High stakeholders. Once the actions for those whose agreement is needed are decided, it is easier to decide whether information sharing is enough for the rest.
4. In the communication requirements, write the information that stakeholders use for decisions and the evidence to keep.
5. Last, write the revision triggers. After the other tables are complete, check which change moves which rows.

## 4. Writing each section

### 4.1. Stakeholder list

Questions:

- Who decides on the purpose, the scope, and whether to publish or use? Who uses it directly? Who is affected indirectly?
- When AI Agents or tools are involved, which person's role has the responsibility for checking them?

Tips:

- When you feel like writing “users”, ask whether the group can be divided by usage situation.
- Replace a person who comes up by personal name with the name of the role that person takes on. Register the users written in the overview as rows too, and replace only the descriptive text that is in the overview with a reference to the overview.

### 4.2. Influence/interest analysis

Questions:

- If the expectations are not met, whose use or continuation is affected, and how?
- What has to be decided with that stakeholder before you can move ahead?

Tips:

- It easily becomes “High because it is important”. Ask which decisions that person influences (such as policy, scope, and whether to publish), and write that as the basis.
- Concerns become specific when you ask about them as “the trouble if the expectations are not met”.

### 4.3. Engagement policy

Questions:

- By which action is the gap between the current state of involvement and the target state of involvement closed?
- Is that action in time for the point of agreement written in the influence/interest analysis and the communication requirements (such as the trial use before the release)?

Tips:

- Write the deadline by a decision milestone, such as before the initial release, not by the frequency of meetings, such as “weekly”. For involvement without a milestone, such as continuing advice, write the condition that ends the involvement, such as “until the design policy is finalized”.
- Do not repeat the dates, times, and frequency of meetings in the stakeholder list, the influence/interest analysis, and the engagement policy; limit them to the one place where they are passed to the plan, “Reflection in the communication plan” in the communication requirements.
- If an external stakeholder is not yet involved, do not mix the current facts with future assumptions; mark the latter with _ASSUMPTION_.

### 4.4. Communication requirements

Questions:

- What do stakeholders need to receive to be able to decide, use, or cooperate?
- By which means can they check the content, and can evidence be kept?

Tips:

- When you hear “progress”, ask back what decision the information is used for, such as the priorities, the reason for a change, or the usage procedure.

### 4.5. Revision triggers

Questions:

- Which change alters the stakeholders, expectations, influence, or matters to agree on?
- Who revises it, and who approves it?

Tips:

- Do not leave the approver blank or as “-”. The person responsible for the revision may approve it personally only when that role makes the final decision on what is revised (such as when `PO` revises for a change of the purpose or scope), and even then, write the role name as the approver.
- If the cycle is not decided, mark it with _TODO_ and keep when it will be decided.

## 5. Going deeper

When the content is shallow, look for claims without a counterpart in the following order.

1. From the purpose and expected benefits, trace the groups that benefit and the groups that are affected, and add groups that are not in the list.
2. For each High stakeholder, check whether the necessary agreement can be obtained by the action and deadline in the engagement policy (check that an agreement needed before the release is not left to an action after the release).
3. For each information need, check which decision it is used for, and remove rows without a use.
4. For each change event, check that there are rows that move and an approver.

## 6. Good and bad examples

| Viewpoint                      | Good example                                                                                                 | Bad example                                  |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------ | -------------------------------------------- |
| Identification of stakeholders | Write “future users” with their usage situation and expectations                                             | Write only “users”                           |
| Basis for the influence        | Write “High because this stakeholder decides on whether to publish and use”                                  | Write “High because it is important”         |
| Necessary agreement            | Make it specific as “The range of the initial release and the information to publish”                        | Write “Consult about various things”         |
| Engagement policy              | Write “Before the initial release, publish the setup procedure, and collect unclear points in Issues”        | Write “Cooperate with users”                 |
| Revision triggers              | Write “When the publication policy changes, revise the requirements of future users”                         | Write “Update as needed”                     |
| Executing party                | Write it as the role of the person who has the responsibility, such as “person in charge of using AI Agents” | Write “AI Agent” as a stakeholder on its own |

## 7. Viewpoints

| Viewpoint                   | What to check                                                                                                                         |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Business value              | Whether the stakeholders are identified from the purpose, users, and expected benefits                                                |
| Impact on users             | Whether the expectations and concerns of direct users, indirect users, and people affected are clear                                  |
| Point of agreement          | Whether the point at which the necessary agreement is obtained does not contradict the actions and deadlines in the engagement policy |
| Suitability for publication | Whether there is no personal information, nonpublic information, or guess without a basis                                             |

## 8. Final checks

- Each stakeholder can be traced by the same ID from the stakeholder list to the necessary agreement, engagement policy, and evidence requirement.
- The High stakeholders have expectations, concerns, necessary agreements, and an engagement policy.
- The role that approves is written in each row of the revision triggers.
