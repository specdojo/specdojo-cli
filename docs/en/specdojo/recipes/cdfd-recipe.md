---
specdojo:
  id: specdojo:cdfd-recipe
  type: recipe
  status: draft
  rulebook: specdojo:cdfd-rulebook
  sample: specdojo:cdfd-sample
  translated_from:
    locale: ja
    source_hash: 9629d3f8491d3a5c30513efb8811482d37464a332fe7c44814c42dd32ccb02c4
    date: "2026-12-22"
---

# Conceptual Data Flow Diagram (by Process Group) Recipe

This recipe shows how to take over one process group from the CDFD overview and work out the processes within and between areas, the key exceptions, and the delegation outside the group in a form that the people concerned can reproduce.

## 1. How to use this recipe

- This CDFD inherits the purpose of the group in the CDFD overview (Why) by reference, defines the outputs to be produced in the group and its boundaries (What), and decides the processes, exception handling, and delegation (How). Make it traceable by area ID, process ID, exception ID, and data store name (Trace).
- Replace the upstream purpose and the definitions and transitions of statuses with references instead of copying them. Do not reword the names of areas and data stores, for which the CDFD overview is authoritative.
- Prepare “Information to collect” as notes first, and then write in the order of “Overall procedure”.

## 2. Information to collect

| Item                             | Information to collect                                                                                               | Where to get it                                |
| -------------------------------- | -------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------- |
| Target group and areas           | Group name, slug of `cdfd-<group>`, IDs and names of all areas that belong to it                                     | CDFD overview                                  |
| Inputs and outputs of the group  | Main inputs, main outputs, and data stores with their categories, per group                                          | CDFD overview                                  |
| Process candidates               | Processing that differs in business purpose, owner, authoritative source to update, or completion condition          | Interviews with the owners of the areas        |
| Start condition and not starting | What triggers the start, and the path that ends normally when it is not started or when there are 0 targets          | Interviews with the owners of the areas        |
| Processing that changes a status | Processes that change a status, and the document ID of the STSD that covers the status                               | Owners who manage the status, set of documents |
| Key exceptions                   | Branches that change the result or the start of subsequent processes, and the position to resume from                | Quality checkers, past incident records        |
| Boundaries with other groups     | Responsibilities and information to pass to other groups and cross-group use cases, and the conditions for returning | Owners of the other groups                     |
| Owners and order of handovers    | Main owner of each process, external parties, and the order in which handovers occur                                 | Interviews with the owners of the areas        |

## 3. Overall procedure

1. List all areas of the target group, and assign which area receives and which area produces each input and output of the group. This assignment is the clue for cutting out the processes.
2. For each area, trace from the first input to the final output, and split the processes where the business purpose or the completion condition changes.
3. Return candidates that have no business outcome of their own, such as listing, searching, referring to a status, and validation, to the process they support.
4. Extract the data stores that this group reads and writes from the CDFD overview.
5. Identify the handovers between areas, then decide the division units of the diagrams, and draw the conceptual data flow as sequence diagrams. Make the processes the vertical lines, add the owner to the headings, and number the handovers with step numbers. If you draw before the processes are decided, the names in the diagrams and tables drift apart.
6. Organize the main inputs and outputs of each process.
7. Extract the processes that change a status and write the references to STSD.
8. Write the key exceptions and the delegation outside the group. Writing them after the normal flow is decided makes it easier to identify the stopping range and the position to resume from.
9. Write the purpose and scope of application last. Writing them after the boundaries are decided keeps them from merely rephrasing the body.

## 4. Writing each section

### 4.1. Purpose

Questions:

- In which situation of use (such as agreeing on business boundaries, or input to subsequent design) will the flow, handovers, exceptions, and delegation in the group be used?
- Which decisions does the diagram of this group make possible?

Tips:

- If you get stuck at “describe purchasing in detail”, ask “What will be decided by looking at this diagram?” to connect the situation of use with the decision. Do not write the assignment of roles that create, check, or approve the document.
- If you feel like writing the upstream business purpose, replace it with a reference to the CDFD overview.

### 4.2. Scope of application

Questions:

- From which event until which outputs are ready does it cover?
- From what point on are the responsibilities of other groups, the cross-group order, and implementation details excluded?

Tips:

- Asking “Once this output is ready, whose work comes next?” determines the end and what is out of scope at the same time.
- If you feel like writing the division of responsibilities between humans and AI agents, replace it with a reference to the CDFD overview or the project policy.
- Names of project execution phases and temporary names easily slip in. Replace them with the business terms of the target product.

### 4.3. Process areas

Questions:

- Does each process have one business purpose and a completion condition that can be judged yes / no?
- Can the area end normally even when conditional or optional processes are not started?
- How does a required process end when there are 0 targets to process?

Tips:

- When unsure whether to split processing, compare the business purpose, main owner, authoritative source to update, and completion condition side by side. If all are the same, combine them into one.
- If the answer is “as needed”, ask again “What has to happen for it to start?”
- You may feel like writing the inputs and outputs of the area in the section of the area, but put them together in “Main inputs and outputs of individual processes”. Keep the assignment from step 1 in your notes.

### 4.4. Data stores and main inputs and outputs of individual processes

Questions:

- Can the inputs and outputs of each process be explained as handovers with neighboring processes, external parties, and data stores?
- Do the nodes of the same name in the diagram correspond one to one with the rows of the data stores?

Tips:

- If you find that a new name or category is needed, do not create it in this document; first request a revision of the CDFD overview.
- The conceptual name of a main output and the name of the data store it is saved in are easily confused. Ask separately “What was produced?” and “Where is it kept?”

### 4.5. Conceptual data flow

Questions:

- Can you follow the handovers between areas in the forward direction from the starting event to the completion of the group?
- Can the completion of this group be explained even if the nodes of other groups are hidden?
- Can you read from the diagram who hands over what? Can you also read the order?

Tips:

- Make processes, external parties, delegation target groups, and data stores the vertical lines, and add the process ID and main owner to the process headings. Arrange the sources of input at the left end, then the processes in the order in which they first appear in the steps, then the data stores, and at the right end the parties that only receive output.
- Do not make a starting event a vertical line; make it the name of a dotted line with ⚡ from the party that caused the event to the process it starts. Make the lines of information and goods that went into the event lines to the process it starts. For a start with no identifiable party that caused it, such as the arrival of a date, do not invent a party; use the way of writing in the adopted sequence diagram notation rules.
- At the beginning of each handover label, add a step number starting from 1 for each diagram, and draw handovers one by one without combining them. Also count reads and updates of stores and the dotted lines of starting events. When paths branch on a condition, number continuously up to the branch, give each path continuing numbers after the branch, and write the ranges of the numbers in the note directly after the diagram. After a merge, and for a path that ends with 0 items, match the examples in “Handover arrows” in the D2 Sequence Diagram Notation Rulebook.
- Write returns with `->` from the giving side to the receiving side as well, and do not use lines for layout control, groups, or spans.
- If you start placing a legend in the diagram, move it to the legend diagram in the CDFD overview and keep only a reference in the note directly after the diagram.
- If you feel like drawing changes of status, keep only the process and the start condition, and leave the status names and transitions to STSD.
- Notes that explain the diagram tend to get long. Write only the omitted inputs and outputs and the nodes shared with other diagrams.

### 4.6. References to status transitions, key exceptions, and delegation outside the group

Questions:

- Which does the exception change: whether an outcome is accepted, the finalization of the authoritative source, the start of subsequent processes, or a human decision?
- Can the owner at the delegation target start the next action with only the information handed over?

Tips:

- Rather than increasing the number of exceptions, decide on one reason why the process cannot end normally and one position to resume from.
- A common mistake is to write handovers between areas in the same group as delegation. Limit delegation to what is passed to other groups and cross-group use cases.
- When there is no authoritative source for the status yet, ask “Is there any process that cannot start or cannot end until the status categories are decided?” If there is, place it in the unresolved matters.
- Even when the STSD or the delegation target does not exist yet, show a stable document ID in backticks. Do not write the content of the status or the processing of other groups in its place.

## 5. Going deeper

When the content is shallow, look for claims without a counterpart in the following order.

1. Trace backward from the final outputs of the group, and remove the processes that do not lead to any output.
2. Stop the conditional and optional processes one at a time; if a required output goes missing, revise the requirement level or the start condition.
3. For each key exception, trace the authoritative sources finalized before detection and the subsequent processes to stop, and check that a single position to resume from is determined.
4. Search the body for nouns that represent a status and conditions for transitions, and turn the places where the CDFD defines them back into references to STSD.

## 6. Good and bad examples

| Viewpoint          | Good example                                                                                                                                       | Bad example                                                                                    |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| Group boundary     | Cover purchase planning and receiving inspection of the purchasing group in one document                                                           | Split off purchase planning alone into one CDFD                                                |
| Start condition    | Goods were delivered by the supplier, and the corresponding order record was identified                                                            | Inspect as needed                                                                              |
| Data store         | Use “purchase record” with the same name and category as in the CDFD overview                                                                      | Rename it to “order DB” only in the diagram                                                    |
| Diagram structure  | Make the processes the vertical lines, add the owner to the headings, and add step numbers to the handover labels, as in “1. Delivery information” | Line them up without owners, and leave the order unshown with unnumbered lines                 |
| Status transitions | Show inspection as a process that changes the status, and refer to STSD for the definitions and transitions of the product status                  | Copy the transition table “not received → under inspection → available for sale” into the CDFD |
| Key exceptions     | When the order record cannot be identified, do not finalize the receiving record; resume from receiving after matching                             | If there is an error, respond appropriately                                                    |
| Delegation         | Delegate the replenishment decision to `cdfd-inventory` and the cross-group order to `cdfd-uc-replenishment`                                       | Draw the steps of the replenishment decision of the inventory group in the purchasing CDFD     |

## 7. Viewpoints

| Viewpoint                      | What to check                                                                                                                      |
| ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------- |
| Business value                 | Whether it can be explained which of the upstream purpose and the situation of use each output in the group supports               |
| Boundary of requirement levels | Whether the normal handling when conditional and optional processes are not started can be judged                                  |
| Input to design                | Whether the start conditions, inputs and outputs, and delegation targets of each process can be used as input to subsequent design |
| Exceptions                     | Whether the range to stop and the position to resume from can be judged for each exception                                         |

## 8. Final checks

- In the frontmatter, `id` is `cdfd-<group>`, `type` is `flow`, and `based_on` lists only the documents used as the direct basis, such as the CDFD overview.
- The purpose shows the situation of use and the decision, and does not contain role assignments. The division of responsibilities in the scope of application is shown by reference to the CDFD overview or the project policy.
- Each process leads to one of the final outputs of the group.
- The area can end normally even when conditional and optional processes are not started, and even when required processes have 0 targets.
- Every process is a vertical line with its main owner in the heading. Starting events go to the processes they start as dotted lines with ⚡. The handovers are numbered from 1 in each diagram without gaps, and diagrams with branching paths have the ranges of the numbers in the note.
- The definitions and transitions of statuses are not written in the CDFD, and the STSD can be reached from the processes that change a status.
- The internal processing of other groups is not drawn, and the delegation target can start the next action with the information handed over.
- No personal names, confidential information, or non-public organizational information is included.
