---
specdojo:
  id: specdojo:cdfd-overview-recipe
  type: recipe
  status: draft
  rulebook: specdojo:cdfd-overview-rulebook
  sample: specdojo:cdfd-overview-sample
  translated_from:
    locale: ja
    source_hash: 1aea4f15cc771711dbc29254b16a16adc59ce4df0b8b0fbe4393d4dad46b23b5
    date: "2026-12-23"
---

# Conceptual Data Flow Diagram (Overview) Recipe

This recipe shows how to draw the big picture of a business or an operation as the relationship between sets of process areas and the data that they read and write.

## 1. How to use this recipe

- The CDFD overview inherits the upstream business purpose as the reason for dividing the areas (Why), defines how to divide areas, groups or categories, and data stores (What), and shows the handovers with lines between representative nodes and stores (How). Make the area table, store list, diagrams, and list of detailed CDFDs traceable by area ID and by the names of groups, categories, and stores (Trace).
- Prepare “Information to collect” as notes first, and then write in the order of “Overall procedure”.
- When you finish writing, read the document again with “Viewpoints”, and check it with “Final checks”.

## 2. Information to collect

| Item                                    | Information to collect                                                                                                                   | Where to get it                                                                  |
| --------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| Scope                                   | Start point, end point, target business operations, organization and system boundaries, matters left to other deliverables               | Confirmation with the person responsible for the business, higher-level overview |
| Business outcomes and starting points   | Business outcomes from the start to the use of the results, and the event by which each start can be judged                              | Interviews with the owners of the business, business records                     |
| Owners                                  | The role that mainly owns each area, who is accountable when several roles own it, and the human final decision maker                    | Role definitions (such as the list of Role codes)                                |
| Authoritative sources of data           | Ledgers, documents, and settings that each area refers to and updates, the triggers for updating them, and their physical locations      | Existing ledgers and storage locations, implementation                           |
| Handovers and external parties          | Information and goods that move between areas and stores, and the parties outside the scope that give input or receive output            | Interviews with the owners of the business                                       |
| Structure style and cross-cutting flows | Whether to use the process-group style or the stream-based style, and the business that spans multiple groups or the flow of each stream | Confirmation with the person responsible for the business                        |

## 3. Overall procedure

1. Using the table in “Position in the documentation and term definitions” of the rulebook, estimate which CDFDs to create besides the overview. Then write the scope of application, and decide the start point, the end point, and what is out of scope. If the scope is not decided, the candidate areas keep increasing.
2. Choose the structure style. The unit of the subsequent sections changes depending on whether the representative nodes are process groups or categories.
3. Cut out an area for each business outcome, return auxiliary operations to the areas they support, and then combine the areas into groups or categories.
4. Collect the stores to refer to and update from the area table, and create the store list. Decide here the names to place in the diagrams.
5. Connect the representative nodes and stores with lines, and draw the diagrams. After drawing the lines, decide whether to enclose groups that have many handovers between them as a business grouping.
6. In the list of detailed CDFDs, decide where each group or each stream is detailed.
7. Write the introductory text of each section (the number of areas and groups, the meaning of the store categories, the adopted style). Writing it after the tables and diagrams are ready keeps the numbers and names from drifting apart.
8. Last, write the opening sentence directly under the H1 and the purpose. Writing them after the division into areas is decided keeps them from merely rephrasing the body.
9. For open questions that you cannot decide, leave `_UNDECIDED_` and place them in the unresolved matters together with their impact.

## 4. Writing each section

### 4.1. Opening sentence and purpose

Questions:

- Which business or operation does this document cover?
- As the big picture, which sets of areas and which relationships of data does it show?

Tips:

- Make the opening sentence only define the target in one sentence; if you feel like listing effects and indicators, replace them with a reference to the higher-level overview.
- If you start writing approval or handoff work, or the roles of the readers, in the purpose, remove it.

### 4.2. Scope of application

Questions:

- From which event until which outcome or decision does it cover?
- Where do you leave auxiliary operations, such as listing, searching, and validation, and the steps inside an area?

Tips:

- For the division of responsibilities, refer to the corresponding policy document if there is one; otherwise write the principle in one sentence.
- Owners tend to name migration before going live and initial setup as business too. Ask “Will you repeat it after going live?”, and if it happens only once, move it to out of scope.
- Phase names from the plan of a specific project easily slip in. Replace them with words that readers without prior knowledge understand.

### 4.3. Process areas

Questions:

- Does each area have a starting event and a business outcome that can be distinguished from the others?
- Can the business purpose of the group or category be read from the heading and the table?

Tips:

- When unsure whether to split, compare three points: the starting point, the final output, and the authoritative source to update. If all three are the same, make them one area.
- The starting event of an area that defines something is easily written as a trigger for running it, such as “The time has come”. Write it as “The requirements became clear” for an area that defines something.
- Take the owners from the role definitions; if you feel like writing “everyone”, ask which role is accountable.
- Count the table to write the number of areas and groups in the introductory text. When there are missing numbers, the last number and the number of areas differ.

### 4.4. Data stores

Questions:

- Is it clear from the name what each store is the authoritative source for?
- Is it updated by an approved change, or each time a business activity takes place?

Tips:

- A generated file that is produced from a definition tends to fall into a different category from its generation source, because its update trigger differs. Write the generation source in the main content.
- For the storage location, write the determined value when there is an implementation, write the candidates and `_UNDECIDED_` during design, and remove the whole column at the conceptual stage. Do not write paths by guessing.
- When multiple stores share one storage location, note how far this store extends and what it is shared with.
- In the introductory text, write one sentence each for the meaning of the categories, the abbreviations of paths, and what is not covered (such as the repository infrastructure and the settings of the development environment).

### 4.5. Conceptual data flow (overview)

Questions:

- Can you tell from the labels of the lines what passes? Can you tell from where to where it passes?
- Who is outside the scope?

Tips:

- Declaring the adopted style and the relationships to show in the introductory text before you draw keeps the way you divide the diagrams steady.
- Participants within the scope, such as the shop representative, are easily drawn as external parties. Make participants the owners of areas; when you omit from a diagram the input received directly from participants, write in one sentence directly after the diagram that you omitted it.
- When there are too many nodes, divide by store category or flow of use in the process-group style, and by type of data in the stream-based style. Do not mix the instructions of the coordinator (Orchestrator) into the data diagrams; put them in a separate diagram.
- If you start writing drawing conventions in the explanation of a diagram, move them to the legend.
- If most of the lines close within a set of groups and enclosing the set reduces the long lines that cross sets, enclose that set as a business grouping (two or more groups, and the stores and physical storage that they mainly read and write), and write the name of the grouping and what it contains in the introductory text. Put one group in only one grouping. Place reference information that most groups use, groups that do not belong to any grouping, and external parties outside the enclosures. Do not draw lines for layout control that cross groupings.
- Write update lines as `process -> store`. Use `a <- b` only for lines that return to a node above (a request to an upstream group, a handover to an external party above, or a read from a store in a grouping below).

### 4.6. List of detailed CDFDs

Questions:

- Which detailed CDFD covers the inside of each area?
- Where is the business that spans multiple groups, or the flow of each stream, detailed?

Tips:

- Leave business that closes within a single group to the detailed CDFD of the group, and add cross-group CDFDs by use case only when they become necessary.
- If you feel like writing the creation status, such as “not created”, track it in the register, and write only the ID in the body.

### 4.7. Legend (common to this product) (optional)

Questions:

- Which notation do you adopt? Do you decide colors and emoji?
- Which lines and shapes are used only in some kinds of diagrams?
- Can each diagram refer to the legend without restating it?

Tips:

- When unsure whether to place the section, decide by whether a declaration of the notation or a color scheme is needed, not by the number of detailed CDFDs.
- In the legend diagram, in addition to nodes and lines, place a sample of the enclosure (a node with the same class as the enclosures in the diagrams, with the display label “Business grouping”) and, of the line types in “Rules for colors and lines” of the D2 Notation Rulebook (information, lines reading from data stores, goods, revision, starting events), those that the diagrams of this product use. Also write the assignment of colors to each process group, and what shows the order (the top-to-bottom arrangement of the sequence diagrams for CDFDs by process group and by use case, and also the step numbers for CDFDs by process group). If you start placing samples of the enclosure inside each diagram, move them to the legend diagram.

### 4.8. Unresolved matters (conditional)

Questions:

- Of the boundaries, names, responsibilities, decision makers, and storage locations, which can you not decide?
- Once it is decided, which areas, stores, diagrams, or detailed documents change?

Tips:

- Picking up open questions from the `_UNDECIDED_` marks in the body keeps the correspondence with the table complete. Reflect decided open questions in the body, and remove them from the table.

## 5. Going deeper

When the content is shallow, look for claims without a counterpart in the following order.

1. Trace backward from the business purpose of each area, and remove or combine the areas that have no user decision or business issue to respond to.
2. Follow the output lines of the diagrams in order, and check whether another group, category, or external party uses them, or whether they remain in a store. Remove the lines that have no destination.
3. Line up the groups that update the same store, and check whether the responsibilities for updating overlap.
4. Find the rows of the store list that do not appear on any line of the diagrams, and decide whether a handover is missing or the store is unnecessary.
5. Check whether the purpose and the handovers can be explained even when command names, screen names, and file names are hidden, and return the rows that cannot be explained to the conceptual level of detail.
6. Check that removing auxiliary operations has not removed the input of necessary validation, and keep that input as input of the area that the operation supports.

## 6. Good and bad examples

| Viewpoint                 | Good example                                                                                                                                                         | Bad example                                                                               |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| Business purpose          | Record cash sales and hand over the goods to the customer                                                                                                            | Run the sales registration screen                                                         |
| Starting event            | For a routine definition, “A matter to check or run regularly became clear”                                                                                          | For a routine definition, “The specified time has come” (a trigger for running it)        |
| Level of detail of groups | Combine over-the-counter sales and credit sales into the “Sales” group, and leave the steps for discounts and cancellations to the detailed CDFD                     | Line up discounts, cancellations, and re-entry as separate nodes in the overview          |
| Handovers                 | Receive the purchase request and payment, the selling price, and the credit limit, and leave the sales record and the record of the credit sale                      | The input is a form, and the output is JSON                                               |
| Data stores               | Separate the “sales record”, the authoritative source for sales transactions, from the “daily closing record”, which is generated from it                            | `sales-table`. Or combine the sales record and the closing record into one                |
| Auxiliary operations      | Treat the product search as a check of the input for sales                                                                                                           | Make the product search an independent process area                                       |
| Elements of the diagram   | Make the customer and the supplier external parties, and place the shop representative inside as the owner of each area                                              | Draw the shop representative as an external party                                         |
| Business enclosures       | Enclose the three groups of purchasing, sales, and inventory as the “Flow of goods”, and show the name of the grouping and what it contains in the introductory text | Make a group itself a container, and expand the areas inside it                           |
| Number of nodes           | With 6 representative nodes and 15 data stores, 21 in total, divide by type of data, and if there is a coordinator, put the instructions in a separate diagram       | Line up 21 nodes in one diagram                                                           |
| Where it is detailed      | Assign the sales group to `cdfd-sales`, and the flow from credit sales to settlement to `cdfd-uc-credit-sales`                                                       | Create a detailed CDFD for each area, and repeat the cross-group business in each diagram |

## 7. Viewpoints

| Viewpoint               | What to check                                                                                                                                                                  |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Business value          | Whether it can be explained which issue, decision, or business outcome of the intended audience the purpose of each area responds to                                           |
| Boundaries of the scope | Whether the person responsible for the business can judge the boundaries between areas, auxiliary operations, the inside of areas, final human decisions, and external parties |
| Input to detailing      | Whether the writer of a detailed CDFD can take over the handovers, the stores, and the documents that detail each group or category                                            |
| Consistency of terms    | Whether the names of areas, groups, categories, and stores match across the area tables, the store list, the diagrams, and the list of detailed CDFDs                          |
| Level of detail         | Whether the inputs and outputs, steps, statuses, exceptions, and implementation details of individual areas are written in too much detail                                     |

## 8. Final checks

- The frontmatter has `id`, `type` (`flow`), and `rulebook`, and `based_on` lists only the preceding deliverables used as the direct basis for the purpose and scope.
- The opening sentence directly under the H1 defines the target business operations in one sentence, the purpose states the sets of areas and the relationship of the data to show in one or two sentences, and the scope of application identifies the scope, what is out of scope, and where it is detailed.
- The numbers, categories, and style in the introductory text of each section match the actual tables and diagrams.
- Each area belongs to one group or category, and leads to one of the documents in the list of detailed CDFDs or to the reason for not creating one.
- Each row of the store list appears in one of the diagrams with the same name.
- Participants within the scope are not made external parties, and diagrams that omit input from participants have a note.
- When business groupings are enclosed, each group is in only one grouping, and the names of the groupings and what they contain in the introductory text match the diagrams.
- When there is a legend, all enclosures and line types that the diagrams of this product use are in the legend diagram and table, and no legend is placed in the individual diagrams.
- Open questions that cannot be decided remain as `_UNDECIDED_`, and are not written as decided.
