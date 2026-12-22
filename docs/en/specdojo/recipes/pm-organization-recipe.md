---
specdojo:
  id: specdojo:pm-organization-recipe
  type: recipe
  status: draft
  rulebook: specdojo:pm-organization-rulebook
  sample: specdojo:pm-organization-sample
  translated_from:
    locale: ja
    source_hash: 10ba61d842f9a7c7b632f94225bc88cf4ce345ca9c76536bc72e2fc401d9ce38
    date: "2026-12-23"
---

# Organization Definition Recipe

This recipe shows how to design the sharing of decisions, execution, and checks with a minimal team structure.

## 1. How to use this recipe

- The organization definition takes over the purpose and main decisions from the overview (Why), and decides the areas of responsibility and adopted roles (What) and the policy on holding multiple roles and on revision (How). Adoption decisions can be traced by `owner` and references to the authoritative sources (Trace).

## 2. Information to collect

| Item                                    | Information to collect                                                                   | Where to get it              |
| --------------------------------------- | ---------------------------------------------------------------------------------------- | ---------------------------- |
| Purpose and main decisions              | Decisions on value, priority, cost, acceptance, and publication                          | Project overview             |
| Size and stakeholders                   | Number of participants, external stakeholders, and whether there is continuing operation | Stakeholder register         |
| People doing the work and warning signs | Who does the work, the involvement of AI Agents, and decisions that are stalled          | Ask the final decision maker |

## 3. Overall procedure

1. Write the organization model first. Until where final decisions are made is settled, you cannot decide whether to adopt roles.
2. In the role and owner policy, decide whether to adopt each standard role, and decide `owner`.
3. In the authoritative sources and responsibility boundaries, separate what this document decides from what is left to others.
4. Write the revision triggers. The signs that holding multiple roles will break down are already visible in the organization model.

## 4. Writing each section

### 4.1. Organization model

Questions:

- Who makes the final decision on each of value, plan, quality, and publication?
- Which role receives what the parties concerned confirm?

Tips:

- Asking “Which decisions are needed?” before “Who does it?” keeps you from being drawn by the number of people.

### 4.2. Role and owner policy

Questions:

- Who takes on the responsibilities of a role that is not adopted instead?
- Which roles are used for `owner` in the schedule?

Tips:

- Ask about adoption separately from assigning a dedicated person. A common mistake is to leave a role not adopted when the only people for it hold multiple roles.

### 4.3. Authoritative sources and responsibility boundaries

Questions:

- Where are the adoption results, the executing parties, and the sharing by deliverable updated?
- When is a definition that does not exist yet created?

Tips:

- Do not copy lists or rosters; replace them with references, and leave only the adoption decisions.

### 4.4. Revision triggers

Questions:

- What has to happen for a revision of the team structure to start?
- Who decides, and which definitions have to follow?

Tips:

- Ask in terms of observable events, such as a backlog of approvals, not “when we get busy”.

## 5. Going deeper

When the content is shallow, look for claims without a counterpart in the following order.

1. For each area of responsibility, check which main decision it serves, and remove rows without a counterpart.
2. For each adopted role, check which area of responsibility it takes on.
3. For each revision trigger, check which premise of holding multiple roles breaks down.

## 6. Good and bad examples

| Viewpoint              | Good example                                                                  | Bad example                             |
| ---------------------- | ----------------------------------------------------------------------------- | --------------------------------------- |
| Team structure         | Start with people holding multiple roles, and share them when approvals stall | Assign a dedicated person to every role |
| Holding multiple roles | Write the work and the final decision as separate roles                       | “Everyone takes responsibility”         |

## 7. Viewpoints

| Viewpoint                    | What to check                                                                                                                            |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Consistency with the purpose | Whether the areas of responsibility correspond to the main decisions in the overview                                                     |
| Basis for adoption           | Whether adoption can be explained by the areas of responsibility, and whether someone takes on the responsibilities of roles not adopted |

## 8. Final checks

- The adopted role and `owner` can be traced from each row of the areas of responsibility.
- Personal names and contact information are not written.
- Final decisions are not left to an AI Agent.
