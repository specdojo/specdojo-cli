---
specdojo:
  id: specdojo:cdfd-uc-recipe
  type: recipe
  status: draft
  rulebook: specdojo:cdfd-uc-rulebook
  sample: specdojo:cdfd-uc-sample
  translated_from:
    locale: ja
    source_hash: 663f468c4cd1110711e684b9dbdcd4b3027d2dfc41ca1d6ddf8378cfb5aba84e
    date: "2026-12-23"
---

# Conceptual Data Flow Diagram (by Use Case) Recipe

This recipe shows how to work out, for one use case or stream selected in the CDFD overview, the flow from start to end and the information and goods handed over, in a form that readers can follow from the diagram.

## 1. How to use this recipe

- Inherit the case ID and business purpose of the CDFD overview (Why), decide the start, the end, and the range of participating units (What), and show the flow with the responsibilities of the participating units and the handover lines (How). Make the case ID, area IDs, and data store names the same in the tables and diagrams, so that the flow can be traced to the CDFD overview (Trace).

## 2. Information to collect

| Item                                               | Information to collect                                                                                                                                  | Where to get it                                |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------- |
| Target case                                        | Case ID, business name, business purpose, and the drawing style adopted (cross-group or stream-based)                                                   | “List of detailed CDFDs” of the CDFD overview  |
| Start and end                                      | The original wording of the occurrence that starts it, and the outcome that finally becomes available                                                   | “Process areas” of the CDFD overview           |
| Participating units and order                      | Groups or categories, area IDs, the order in which the normal flow passes through them, and the areas passed through only conditionally                 | CDFD overview, asking the owners of each area  |
| Shared areas                                       | Areas that multiple streams pass through, and the document that draws their inside                                                                      | CDFD overview, detailed documents of the areas |
| Handovers                                          | Names of the information and goods passed between neighboring participating units and data stores                                                       | Asking the owners of each area                 |
| Data stores                                        | Those read or updated in this case, and their names and categories                                                                                      | “Data stores” of the CDFD overview             |
| Returns in exceptions                              | The party to which shortages and discrepancies are returned, the information returned, and the information presented again after the gaps are filled in | Asking the owners of each area, past cases     |
| Authoritative sources of statuses and coordination | The STSD that defines the statuses, the diagram of the instructions of the Orchestrator, and the legend (assignment of emoji)                           | CDFD overview, STSD                            |

## 3. Overall procedure

1. First draw the diagram of the normal flow of the conceptual data flow as a sequence diagram. Because the diagram is the authoritative source for the order, writing from the tables makes the order column and the diagram drift apart. Declare the vertical lines in the order of the start occurrence (leftmost), the participating units (in the order passed through), the data stores, and the end occurrence (rightmost), and write the handovers from the top in the order in which they occur.
2. Move the participating units in the diagram one row at a time to the role tables of the process areas, and copy the order column from the diagram.
3. Move only the data stores that appear in the diagram to the tables of data stores.
4. Collect the returns in exceptions, and draw the diagram of returns.
5. Write the purpose and the scope of application. Once the diagram is decided, you can write the start and end in the same words as in the diagram.
6. If there are unresolved matters, put them together in the last section, and finally write the opening sentence directly below the H1.

## 4. Writing each section

### 4.1. Opening sentence and purpose

Questions:

- Which case ID and business name identify the flow that the document shows?
- Without that business, who has trouble with what?

Tips:

- Copy the case ID and business name in the opening sentence from the CDFD overview, and do not reword them. With an opening sentence that does not identify the case, it becomes unclear which selection was detailed.
- When you feel like writing the work of readers in the purpose, such as “the BA approves it” or “QE uses it for verification”, restate it as the outcome that the business makes possible.

### 4.2. Scope of application

Questions:

- What are the start occurrence, and the outcome that becomes usable at the end?
- Of the internal steps and status transitions, which are left to other documents?

Tips:

- If it conflicts with the selection in the CDFD overview, do not change the range in this document; first correct the CDFD overview.
- Do not copy the common division of responsibilities and the definitions of statuses; replace them with references to the authoritative sources.

### 4.3. Process areas

Questions:

- What does each participating unit take on in this case?
- Which areas are always passed through, and which are passed through only for plan coordination or completion of missing information?

Tips:

- For areas passed through conditionally, making the order column the situation in which they take part, such as “For plan coordination” or “For filling in missing information”, keeps them from mixing with the main path.
- When you feel like drawing the inside of a shared area, write the document that draws the inside in the reference, and keep it to 1 row in this document.
- A common mistake is to write the stages of PDCA in place of the category. Use the names in the CDFD overview for the category.

### 4.4. Data stores

Questions:

- Which are read or updated in this case?
- Which participating unit uses each data store, and for what?

Tips:

- A common mistake is to copy the whole list of the CDFD overview. Remove those to which no line is drawn in the diagram.
- When you start to write storage destinations or columns, go back to one sentence on the use.

### 4.5. Conceptual data flow

Questions:

- As which information or goods does the outcome of the preceding stage pass to the next stage?
- What do you want readers to take from the title of the diagram and the one-sentence explanation?

Tips:

- When asking the owners about the label of a line, ask “What does the next person need to receive to be able to start?”. The answer comes back as a noun, and you do not have to place an event for a condition.
- Represent a handover that needs approval by the nature of what is passed, as in “Approved replenishment request”.
- When the lines get complicated, do not remove lines; divide the diagram by business stage, and show the connection with shared nodes.
- Only the top-to-bottom arrangement of the arrows shows the order. Do not use step numbers, `<-` for returns, lines for layout control, enclosures (business groupings), groups and spans, or a legend in the diagram. When you feel like showing the order with numbers or enclosures, correct the arrangement or divide the diagram.

### 4.6. Diagram of returns in exceptions

Questions:

- Which shortages and discrepancies are returned to which participating unit?
- What is presented again after the gaps are filled in?

Tips:

- Owners tend to give only the important returns. Collect them by asking for “all cases that were sent back”.
- Leave the returns inside a shared area to the document that draws the inside, and draw only the information returned to the outside.
- Write returns with `->` from the giving side to the receiving side as well.

### 4.7. Unresolved matters (optional)

Questions:

- Of the boundaries, names, responsibilities, and decision makers, which have not been decided?
- Which cases and participating units does the open question affect?

Tips:

- Make them correspond one to one with the `_UNDECIDED_` marks in the body. Reflect settled open questions in the body and delete them.

## 5. Going deeper

When the content is shallow, look for claims without a counterpart in the following order.

1. Trace backward from the outcome at the end, and remove the participating units and lines that do not contribute to the business purpose.
2. Check which node in the diagram each row of the role tables corresponds to, and remove rows that are not in the diagram.
3. For each data store, check that there is a line that reads or writes it.
4. If definitions or transitions of statuses, or internal processing, remain, replace them with references to the authoritative sources.
5. For each return collected, check that there are the participating unit it is returned to and the line of presenting it again.

## 6. Good and bad examples

| Viewpoint                   | Good example                                                                                      | Bad example                                                                    |
| --------------------------- | ------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| Opening sentence            | “This document shows the flow of case `C-02`, ‘From stockout to replenishment’”                   | Write only “This document shows the flow of the replenishment business”        |
| Category                    | Make the category “Procurement”, as in the CDFD overview, and put PDCA in a separate column as Do | Write Do in the category column                                                |
| Shared area                 | Decide on one document that draws the inside, and elsewhere hand over with 1 node                 | Redraw the inside of the same area for each stream                             |
| Information handed over     | Connect inventory directly to purchasing with “Approved replenishment request”                    | Place an event “H-01 It can be accepted” in between                            |
| Event                       | Break the line of “Inventory fell below the replenishment criteria” if necessary                  | Pack multiple occurrences into one node                                        |
| Returns                     | Draw all returns, and if there are many, divide the diagram by where they are returned to         | Keep only the important returns and remove the others                          |
| Form of the diagram         | Make the diagram a sequence diagram, and show the order by the top-to-bottom arrangement          | Show the order with step numbers or lanes, or write returns with `<-`          |
| Responsibility for statuses | Refer to STSD for the status of a product                                                         | Define the transitions from not ordered to available for sale in this document |

## 7. Viewpoints

| Viewpoint                                  | What to check                                                                                                                         |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------- |
| Business value                             | Whether the outcome at the end meets the purpose, and there are no participating units or lines that do not contribute to the purpose |
| Correspondence between tables and diagrams | Whether the order and names in the role tables match the diagram, and conditional areas can be told apart from the main path          |
| Concreteness of handovers                  | Whether the information or goods that the next participating unit receives can be identified from the label of each line              |
| Coverage of returns                        | Whether all the returns collected are drawn together with where they are returned to and the line of presenting them again            |
| Boundary of authoritative sources          | Whether the inside of shared areas, status transitions, and the coordination of the Orchestrator are not copied                       |

## 8. Final checks

- The case ID, area IDs, and data store names are written the same way in the opening sentence, tables, diagrams, and the CDFD overview.
- Even when the diagram is divided, the flow can be followed from start to end by tracing the shared nodes.
- All diagrams are sequence diagrams, and do not use step numbers, `<-`, enclosures, lines for layout control, or a legend in the diagram.
- Whether emoji are used and their assignment are consistent across all diagrams in the document and with the other streams.
