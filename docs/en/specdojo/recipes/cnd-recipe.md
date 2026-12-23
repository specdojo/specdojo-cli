---
specdojo:
  id: specdojo:cnd-recipe
  type: recipe
  status: draft
  rulebook: specdojo:cnd-rulebook
  sample: specdojo:cnd-sample
  translated_from:
    locale: ja
    source_hash: fce538099044acca55bd8d7b814dee717a8918ea667ffb2803b8e64158d1c7d7
    date: "2026-12-23"
---

# C4 Container Diagram Recipe

This recipe shows how to choose the execution units, stores, and integration paths from the results that users need.

## 1. How to use this recipe

- The container diagram inherits the purpose of use and the delegation to the outside from the higher-level context diagram (Why), defines the execution units, stores, and relationships that carry them out (What), and covers the premises of placement through to the results observed in integration (How). Make the diagram, definitions, verification viewpoints, and assumptions traceable by element name and relationship ID (Trace).

## 2. Information to collect

| Item                              | Information to collect                                                                                                    | Where to get it                                                     |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| Purpose of use and boundary       | Who achieves what, the responsibilities included in the scope, and the processing left to the outside                     | Higher-level context diagram                                        |
| Candidate execution units         | Applications that are started and deployed separately, and the reasons for separating them                                | Confirmation with developers, procedures for starting and deploying |
| Records and generated files       | The authoritative source, the party that updates it, and the parties that read it and when                                | Confirmation with developers, structure of the repository           |
| External dependencies             | Whether they are always needed or only for specific operations, and separate tools on the same device                     | Higher-level context diagram, confirmation with developers          |
| Premises of placement             | The distinction between local and remote and between build time and viewing time, and placement proposals without a basis | Confirmation with the person in charge of operations                |
| Authoritative sources for details | Documents that cover interaction contracts, data structures, internal structure, and infrastructure                       | List of documents                                                   |

## 3. Overall procedure

1. In the overview, first write the target to break down and the purpose of the division. Without a purpose, there is no way to decide where to stop dividing.
2. In the definitions of elements and boundaries, give each candidate execution unit a reason for being started and deployed separately. If the reason is only a function name, return it to the original application.
3. Divide the stores into authoritative sources and generated files, and write the parties that update them and the parties that read them.
4. Trace from the operation of the user to saving, requests to the outside, and checking the results, and write the relationships; for each purpose of use and external dependency in the higher-level diagram, decide the container in charge or the reason for not drawing it.
5. Draw the C4 container diagram after the definitions and relationships are decided. If you start from the diagram, lines without a basis tend to remain.
6. In the technical premises, constraints, and verification viewpoints, first decide the normal result for each path, and then write the statuses to distinguish when something cannot be read, an external party has stopped, or a response is missing.
7. Move placements and paths without a sufficient basis to the notes / future issues.

## 4. Writing each section

### 4.1. Overview

Questions:

- Which system of the higher-level diagram does the diagram break down? In which usage situation is it used? What does it help decide about placement and connections?
- When you include a derived delivery path, such as a site, how does the scope differ from the higher-level diagram?

Tips:

- Do not copy the explanations of the purpose and users in the higher-level diagram; replace them with a reference to the higher-level diagram.
- When you limit the purpose to what you want to decide, it becomes the criterion for where to stop dividing.

### 4.2. C4 container diagram (Mermaid)

Questions:

- From a line, can the reader explain the direction of the request or reference, and when that line holds?
- Can a path be traced from each purpose of use and external dependency in the higher-level diagram?

Tips:

- When you shorten a label, conditions such as “at build time” and “only when printing” are easily lost.
- Do not fill in a connection whose method is unknown with a line; move it to the notes / future issues.

### 4.3. Definitions of elements and boundaries

Questions:

- To whose result, and to which result, does the responsibility of each container lead?
- Is each store an authoritative source or a generated file? Who updates it directly?

Tips:

- A common mistake is to combine external tools on the same device into the same application. Ask who manages them and what is affected when they stop, and separate them.
- Ask separately about the location where files are saved, the version control mechanism, and the sharing service, and if multiple parties update them, ask the developers whether there is exclusive control.

### 4.4. Technical premises, constraints, and verification viewpoints

Questions:

- When a path works normally, which saved content, generated files, and returned results can be compared against the input?
- When a connection is stopped, which results are lost and which records remain?

Tips:

- Collect the write destinations, external execution environments, and viewing destinations by asking the person who designs the placement “What causes trouble if it is undecided?”.
- A common mistake is to write the success of execution and the approval by a person as the same result. Decide separately what is observed for each.

### 4.5. Notes / future issues

Questions:

- Which technology names, connection methods, and deployment destinations are unconfirmed, and what about the placement or integration checks cannot be decided because of that?
- What has to be confirmed before the assumption can be updated, and what is the interim handling until then?

Tips:

- Ask for the resolution condition in a form that says what has to be confirmed to resolve it, such as “Confirm that the hosting destination satisfies the range of publication”.

## 5. Going deeper

When the content is shallow, look for claims without a counterpart in the following order.

1. Trace backward from one result of use, and remove candidate containers that have no corresponding result.
2. Reread each relationship by “when”, “who starts it”, and “what is passed”, and look for paths left out from the higher-level diagram.
3. Trace from the update of the authoritative source to viewing and sharing, and check the records against which the normal result is compared and the boundary at which the impact of a failure stops. Move expected results that cannot be traced back to a basis to the notes / future issues.

## 6. Good and bad examples

| Viewpoint               | Good example                                                                                                          | Bad example                                                                               |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| Purpose of the division | “Show the deployment units for sales input, recording, and printing”                                                  | “All the structure necessary for the business”                                            |
| Reason for the division | The screen runs in the browser, and the processing service runs on the server                                         | Make registration, search, and deletion a container each                                  |
| Stores                  | The authoritative source of the documents is a set of files, and the HTML for viewing is a generated file             | Call everything a “DB”, and do not distinguish the source of updates from what is derived |
| Label of a relationship | “Refer to documents to publish (at build time)”                                                                       | “Data integration”                                                                        |
| External dependencies   | Send a request to the printing platform only when printing                                                            | Assert that all references also stop when the printing platform stops                     |
| Verification viewpoint  | Check separately that the receipt copy matches the paper, and that the record of the sale remains when printing fails | “Do integration tests”                                                                    |
| Undetermined placement  | Assume a local build, and leave the confirmation of the hosting destination as the resolution condition               | Draw a candidate host as if it were an existing structure                                 |

## 7. Viewpoints

| Viewpoint                                            | What to check                                                                                                                |
| ---------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Value and scope                                      | Whether the results that users obtain stay within the boundary of the higher-level diagram even after the division           |
| Input to placement                                   | Whether the execution units, the units that keep data, the necessary connections, and the assumptions can be read separately |
| Input to integration                                 | Whether what is observed on the main paths and on external failures can be traced by relationship ID                         |
| Division of responsibilities with detailed documents | Whether syntax, data structures, and physical placement are not written, and where to update them is clear                   |

## 8. Final checks

- Each container leads to at least one result of use.
- The authoritative sources, the input at build time, and the generated files for viewing are distinguished, and the time when each relationship holds does not disagree between the diagram and the definitions.
- Assumptions and decided matters are separated, and each assumption has interim handling and a resolution condition.
