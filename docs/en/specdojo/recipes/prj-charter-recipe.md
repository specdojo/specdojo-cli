---
specdojo:
  id: specdojo:prj-charter-recipe
  type: recipe
  status: draft
  rulebook: specdojo:prj-charter-rulebook
  sample: specdojo:prj-charter-sample
  translated_from:
    locale: ja
    source_hash: 6bcd371348a2ef20e712c15c916c114b07bb421ff4b49bd29f9c7651f041eb0d
    date: "2026-12-25"
---

# Project Charter Recipe

This recipe shows how to finish a project charter so that the accountable approver can decide on the authorization to initiate, the delegation of authority, the budget limit, and the conditions for later decisions.

## 1. How to use this recipe

- The charter inherits the purpose and expected benefits of the project overview (Why), defines the range authorized this time and the conditions for later decisions (What), and decides the delegation of authority, the budget limit, and GO / Not GO (How). Make the authorization traceable by the approver, approval date, and evidence link (Trace).
- Prepare “Information to collect” as notes first, and then write in the order of “Overall procedure”.
- When you finish writing, reread the document with “Viewpoints”, and check it with “Final checks”.

## 2. Information to collect

| Item                                 | Information to collect                                                                                                                                | Where to get it                            |
| ------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| Purpose and expected benefits        | One sentence of the purpose, and the benefits expected from the approval                                                                              | Project overview                           |
| Stakeholders                         | Accountable approver, responsible party, parties to consult, those affected, and the involvement of AI Agents                                         | Stakeholder register                       |
| Acts that are and are not authorized | Initiation, detailed planning, and initial preparation, as opposed to full execution, external publication, major investment, and major changes       | Confirmation with the accountable approver |
| Authority and budget limit           | Decisions delegated, decisions reserved, approved cost, whether additional expenditure is allowed, and when it is decided                             | Confirmation with the accountable approver |
| Evidence of approval                 | Records that show the intention to approve and the state of the approved document (such as a `decision` item in the project register or Pull Request) | `decision` item in the project register    |
| Undecided open questions             | Open questions to decide before later decisions, and their impact                                                                                     | Notes from the process of confirmation     |

## 3. Overall procedure

1. Write the authorization target first, and separate what is allowed from what is not. Unless this is decided, the range of the other sections cannot be decided.
2. Summarize the project purpose from the overview in one or two sentences.
3. In the high-level scope, separate in scope, out of scope, and undecided.
4. Summarize the initial stakeholders from the register, only as far as they concern the authorization decision.
5. In the delegation of authority, separate the decisions delegated from the decisions reserved for the accountable approver.
6. In the key premises and constraints, write the budget limit, the suitability for publication, and human responsibility for decisions.
7. Write the viewpoints of the GO / Not GO decision on starting full execution, and where to record it.
8. Write the approval and the unresolved matters.
9. Last, write the opening sentences directly under the H1. When you write them after the authorization target and the delegation of authority are decided, they do not merely reword the body.

## 4. Writing each section

### 4.1. What is authorized

Questions:

- What is allowed to start this time?
- Even after the approval, which activities must not start yet?

Tips:

- Asking the accountable approver “What may start immediately after the approval?” separates what is authorized from what is not at one time.
- As the direct basis, list only documents actually used for the decisions in the body. Take care: plans created after the charter are easily put into the basis.

### 4.2. Project purpose

Questions:

- If nothing is done, who will be in trouble, and with what?
- Which expected benefits does the accountable approver look at to decide on approval or hold?

Tips:

- When you feel like copying the text or indicator tables of the overview, replace them with a reference to the overview.
- Divide the expected benefits into viewpoints used for the approval decision, such as sharing of specifications, business value, transparency, and continuity.

### 4.3. High-level scope

Questions:

- At the time of initiation, which activities are included, and which are explicitly excluded?
- Which range cannot be decided yet?

Tips:

- When you start writing a list of deliverables or acceptance criteria, change it back to a reference to where it is detailed.
- Do not hide a range you cannot decide; place it in undecided, and connect it to the unresolved matters.

### 4.4. Initial stakeholders

Questions:

- Who approves? Who executes? Who is affected?
- Which range do AI Agents support?

Tips:

- Write role names or group names, not personal names or contact details. When you copy from the register, identifiers that cannot be published are easily mixed in.
- Treat AI Agents as supporters of drafting and consistency checks, and do not put them in the fields for approvers or responsible persons.

### 4.5. Delegation of authority and key premises and constraints

Questions:

- Which decisions are left to the responsible party, and which does the accountable approver keep?
- How much of the budget may be used? Is additional expenditure allowed?

Tips:

- Do not settle for the one line “Leave it to the PM”; ask for the approving authority and the evidence for each decision.
- If the amount is not decided, ask about and write the handling of expenditure, such as “No additional expenditure” or “External expenditure is not approved”, and when it will be decided.

### 4.6. GO / Not GO decision, approval, and unresolved matters

Questions:

- What has to be ready before you may proceed to full execution or external publication?
- Which records can show the intention to approve and the state of the approved document?

Tips:

- Move the unresolved matters that must be resolved before full execution to the pass criteria of GO / Not GO.
- If there is no approval record yet, do not write that it is approved; leave _UNDECIDED_.

## 5. Going deeper

When the content is shallow, look for claims without a counterpart in the following order.

1. Check which expected benefit of the purpose each row of the authorization target responds to, and remove rows without a counterpart.
2. Check which authorization target each row of the delegation of authority gives the authority to advance.
3. For each unresolved matter, check whether it affects the authorization or GO / Not GO.
4. Change places where you wrote too much of the detailed scope, design, or acceptance criteria back to references to where they are detailed.

## 6. Good and bad examples

| Viewpoint               | Good example                                                                                              | Bad example                                |
| ----------------------- | --------------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| What is authorized      | Write “Authorizes initiation, detailed planning, and initial preparation”                                 | Write only “Proceed with the project”      |
| What is not authorized  | Write “External publication and major expenditure are decided separately by the accountable approver”     | Make the range of approval broad and vague |
| Delegation of authority | Show the approving authority, responsible party, and evidence for each decision                           | Write only “Leave it to the PM”            |
| Budget limit            | “Additional expenditure is not approved. The accountable approver decides the limit in detailed planning” | Say nothing about cost                     |

## 7. Viewpoints

| Viewpoint                    | What to check                                                                                                               |
| ---------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Consistency with the purpose | Whether the expected benefits agree with the purpose in the project overview                                                |
| Boundary of authorization    | Whether the range allows the accountable approver to decide on authorization, hold, or sending back                         |
| Range of authority           | Whether what is delegated and what is reserved are separated for each decision, with an approving authority and evidence    |
| Stakeholders                 | Whether they are consistent with the register, and there is no personal information or information that cannot be published |
| Boundary of delegation       | Whether the detailed scope, design, and acceptance criteria are left to where they are detailed, without writing too much   |

## 8. Final checks

- Each row of the authorization target corresponds to an expected benefit of the purpose, and can be traced to the delegation of authority and the approval evidence.
- The budget limit is written as an amount, or as the handling of expenditure and when it will be decided.
- The document does not say that it is formally authorized when there is no approval evidence.
- No AI Agent is made an approver or a responsible person.
