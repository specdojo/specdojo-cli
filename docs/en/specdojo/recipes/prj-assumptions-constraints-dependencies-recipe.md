---
specdojo:
  id: specdojo:prj-assumptions-constraints-dependencies-recipe
  type: recipe
  status: draft
  rulebook: specdojo:prj-assumptions-constraints-dependencies-rulebook
  sample: specdojo:prj-assumptions-constraints-dependencies-sample
  translated_from:
    locale: ja
    source_hash: ae07c3998db2f4b9828dfb65335565c0dbe9ba76d85b2b6cb6ce8f01821c3ef3
    date: "2026-12-25"
---

# Assumptions, Constraints, and Dependencies Recipe

This recipe shows how to finish the assumptions, constraints, and dependencies so that, when a condition changes, its owner can check the impact and pass it on to the decision maker.

## 1. How to use this recipe

- This document inherits the outcomes to protect and the boundaries defined by the scope and charter (Why), defines the conditions placed, the limits observed, and the provisions received in order to carry them out (What), and decides how to check, how to respond to a change, and who decides (How). Make each condition traceable from its basis to its response in the same row under one item ID (Trace).
- Prepare “Information to collect” as notes first, and then write in the order of “Overall procedure”.
- When you finish writing, reread the document with “Viewpoints”, and check it with “Final checks”.

## 2. Information to collect

| Item                               | Information to collect                                                                                                       | Where to get it                                                               |
| ---------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| Boundaries                         | What is out of scope, the criteria for deciding boundaries, and decisions that already have monitoring and a place to record | Scope and charter                                                             |
| Constraints with only a conclusion | Conditions that have a conclusion but no monitoring mechanism, such as the budget limit and public information               | Key premises and constraints in the charter                                   |
| Conditions that must hold          | People, information, environments, and preceding deliverables without which you cannot proceed                               | Interviews with those in charge of planning and execution                     |
| Provisions and decisions received  | What you depend on, what you receive, the record that shows it was received, and open questions waiting for a decision       | Owner of what you depend on, and the `decision` items in the project register |
| Notice of change                   | Who learns of a change first, and its record                                                                                 | Interviews with candidate owners                                              |

## 3. Overall procedure

1. List the candidates, and first remove the boundaries already decided in the scope and charter. If you start classifying without removing them, rewordings of the higher-level documents remain in the rows.
2. Divide the remaining candidates into hypotheses that you yourselves place as holding (assumptions), limits to observe (constraints), and provisions and decisions received from others (dependencies). When unsure, divide by “Who can stop the provision?”
3. Write the assumptions, constraints, and dependencies, pairing each with its basis, impact, checking method, and response.
4. For each type of change, put together what to check first and the next decision maker in the impact assessment and response.
5. Last, write the monitoring and change management and the opening sentence. Once the registered conditions are decided, you can work out the revision triggers backward from them.

## 4. Writing each section

### 4.1. Assumptions

Questions:

- Which conditions, if not met, stop the plan, and which records can be used to check them?
- When a condition fails, whose work stops, and which work?

Tips:

- Ask “Who can stop it?”, and if the answer is anyone but yourselves, move it to the dependencies. Take care: devices, repositories, and work environments are easily put into the assumptions.
- Do not assert a hypothesis that cannot be checked; leave it as provisional, with where to confirm it.

### 4.2. Constraints

Questions:

- Which act, when it occurs, is judged to have crossed the limit?
- To which work and period does the limit apply?

Tips:

- For a constraint of which the charter shows only the conclusion, write the section it is expanded from, and add monitoring and the response to deviation. Do not copy a decision for which the charter already has monitoring and a place to record; replace it with a reference.
- When you feel like writing a product name, ask again about the intention you want to protect (cost, external dependency, or suitability for publication).

### 4.3. Dependencies

Questions:

- What has to be received for the condition to hold? From whom? Who checks it? When, and in which record, is it checked?
- How much of the decision has been made, and what is still undecided?

Tips:

- Ask the owner of what you depend on “Which record lets us say that we received it?” Whether a dependency given only by name holds cannot be judged.
- Take care: documents that you only read as the basis for this document are easily put into the dependencies.

### 4.4. Impact assessment and response

Questions:

- When a change occurs, which range is checked first?
- Who is the owner that takes on the first response, and who is the final decision maker?

Tips:

- When the answer stops at “it is delayed” or “it causes trouble”, ask again which deliverables, work, and decisions it affects.
- If the decision maker is not decided, do not fill the gap with a role; leave where it will be decided.

### 4.5. Monitoring and change management

Questions:

- Which specific events cause this document to be revised?
- When a change is detected, in which record do you keep it, and which plans and work do you update accordingly?

Tips:

- Collecting the triggers of change from each registered row reveals revision triggers you have missed.
- Problems that have already occurred, future uncertainties, plan changes, and decisions are easily mixed in one record, so ask about where to record each of them separately.

## 5. Going deeper

When the content is shallow, look for claims without a counterpart in the following order.

1. Check which outcome to protect or boundary in the scope or charter each row responds to, and remove rows without a counterpart and rewordings of boundaries decided in the higher-level documents.
2. Check whether the response in each row reduces the impact in that row.
3. Check which item ID's change each row of the impact assessment and response comes from.
4. Check whether the triggers of each registered row are included in the triggers in the monitoring and change management.

## 6. Good and bad examples

| Viewpoint              | Good example                                                                                                                                | Bad example                                                        |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| Classification         | Make “People who cooperate in the representative trial can be secured” an assumption, and add the decision to defer if they are not secured | Write “The device used in the shop is available” as an assumption  |
| Dependency             | Make the device what you depend on, and write the operation check before opening and where it is recorded                                   | Write only “There is a device”                                     |
| Removal of duplication | Delegate the boundary of what is out of scope to the scope at the beginning of the section                                                  | Reword what is out of scope and write it in the constraints        |
| Constraint             | Write “Do not place an order while there is no approved budget limit”, and the check before ordering                                        | Write only “Be careful with the budget”                            |
| Partial decision       | Separate the decided part from the undecided part, and write the interim handling of the undecided part                                     | Treat the dependency as holding on the basis of a partial decision |
| Trigger                | Write “Someone tried to add a function that is out of scope to the initial scope”                                                           | Write “Check as needed”                                            |

## 7. Viewpoints

| Viewpoint                    | What to check                                                                                                                 |
| ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Basis                        | Whether each row agrees with the scope and charter, and corresponds to an outcome to protect or a boundary                    |
| Readiness for change         | Whether the owner has a means of learning of a change, and there is a response that passes it on to the next decision maker   |
| Input to downstream work     | Whether those in charge of planning and acceptance can tell apart the conditions to wait for and the undecided open questions |
| Boundary of responsibilities | Whether details of planning, design, or implementation, or the management of risks, are written into this document            |

## 8. Final checks

- Unconfirmed facts, responsible persons, and deadlines are not asserted; where to confirm them or when they will be decided is left.
- No personal information, secrets, or nonpublic organizational information is included.
- From the impact assessment and response and from the monitoring and change management, the item ID of the changed condition can be traced.
