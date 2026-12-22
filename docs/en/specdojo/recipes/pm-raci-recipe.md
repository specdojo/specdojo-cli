---
specdojo:
  id: specdojo:pm-raci-recipe
  type: recipe
  status: draft
  rulebook: specdojo:pm-raci-rulebook
  sample: specdojo:pm-raci-sample
  translated_from:
    locale: ja
    source_hash: b184a9c45a1c5281ed7575759990c90a1540a703482f3c2c03e3d8a902b35aba
    date: "2026-12-23"
---

# RACI Recipe

This recipe shows how to choose only the deliverables and decisions in which responsibilities are likely to conflict, and organize them down to the owners in the schedule.

## 1. How to use this recipe

- Start from the reason to prevent conflicts of responsibility and stalled decisions (Why), choose the target deliverables and decisions (What), decide the placement of responsibilities and the owners (How), and make them traceable by row name, role code, and `owner` in the schedule (Trace).

## 2. Information to collect

| Item          | Information to collect and where to get it                                            |
| ------------- | ------------------------------------------------------------------------------------- |
| Adopted roles | Role codes to use as columns (organization definition)                                |
| Targets       | Main deliverables and what is published (initial scope)                               |
| Decisions     | Who decides on value, cost, changes, quality exceptions, and publication (ask the PM) |
| Execution     | Explicit `owner` and task type (WBS and schedule)                                     |

## 3. Overall procedure

1. Choose the target deliverables and decisions first. If you start from the catalog, the responsibilities get buried.
2. Keep only the roles you need as columns.
3. Create the tables in the order of deliverables, then decisions and processes. When the approvers are decided first, it is easier to separate the decisions in the process rows.
4. Compare with the schedule. Do this after the tables, because a mismatch makes you correct the tables.
5. Write the revision triggers.

## 4. Writing each section

### 4.1. Application policy

- Questions: In which deliverables and decisions can responsibilities conflict? What is the reason for the range you leave out?
- Tips: Ask the PM “Whose decision was the work waiting for when it stopped?” Do not copy the list of adopted roles; replace it with a reference.

### 4.2. RACI by deliverable

- Questions: Who creates the deliverable, and a human in which role approves its content?
- Tips: If there is more than one owner of the work, ask how they share it on the spot and note it. If you choose later by looking at the schedule, no basis remains.

### 4.3. RACI by decision and process

- Questions: Which decisions have different decision makers? When a decision overlaps the approval in a deliverable row, what does each of them decide?
- Tips: “Operation of the creation flow” is easily read as also including approval of the content, so separate it from decisions on order and progress.

### 4.4. Mapping to the schedule and executing parties

- Questions: Does the WBS have an explicit `owner`? If not, from which `R` do you expand the owner?
- Tips: If the owner cannot be uniquely determined, consult the person in charge of the WBS about splitting the task.

### 4.5. Revision triggers

- Questions: What has to change for the RACI to be revised, and which rows and parts of the schedule follow?
- Tips: Asking about situations in which a decision stalled lets you write specific triggers.

## 5. Going deeper

When the content is shallow, look for claims without a counterpart in the following order.

1. Check which conflict of responsibility or stalled decision each row prevents, and remove rows without a purpose.
2. Check whether the `A` in each row is the actual final decision maker.
3. Check which decision each `C` and `I` contributes to, and remove those that contribute to none.
4. Trace which row each `owner` in the schedule comes from.

## 6. Good and bad examples

| Viewpoint              | Good example                                                                    | Bad example                                                 |
| ---------------------- | ------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| Row name of a decision | Name the decision, as in “Whether to make the initial release”                  | Write only “Project operation”                              |
| Approval task          | Compare an approval that has been made a separate task with the `A` of that row | Align the approval task with the `R` of the creator as well |
| AI Agent               | Note it as support, and place `A` in a human role                               | Put an AI Agent in the approver column                      |

## 7. Viewpoints

| Viewpoint          | What to check                                                                                    |
| ------------------ | ------------------------------------------------------------------------------------------------ |
| Range of decisions | Whether two `A`s hold the same decision, one in a deliverable row and the other in a process row |

## 8. Final checks

- The reason for adopting each row, its `A` and `R`, and the `owner` in the schedule can be traced.
- The assignment of members is not copied.
