---
specdojo:
  id: specdojo:ifd-recipe
  type: recipe
  status: draft
  rulebook: specdojo:ifd-mermaid-rulebook
  sample: specdojo:ifd-sample
  translated_from:
    locale: ja
    source_hash: 74db7b107d67ab16c12bbc8a785aaac2ed684bc6cb0656cbff2e937fe592cc90
    date: "2026-12-23"
---

# Infrastructure Diagram Recipe

This recipe shows how to move the higher-level responsibilities onto execution locations and communication boundaries, and create an infrastructure diagram that can be used for designing the boundaries and isolating failures.

## 1. How to use this recipe

- The diagram takes over from the higher-level structure diagram and the project context the intended use to maintain and the information to protect (Why), defines the execution locations, boundaries, and paths (What), and shows with technical premises and verification viewpoints how the boundaries hold (How). Path IDs connect the information, conditions of use, verification targets, and unresolved matters (Trace).
- Prepare “Information to collect” as notes first, then write in the order of “Overall procedure”. Do not start from product names or the number of frames.

## 2. Information to collect

Do not collect secret values; note only the managing party and where to check.

| Item                            | Information to collect                                                                                                                          | Where to get it                                        |
| ------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| Purpose of use                  | Who continues to record or process what, and which failures they want to isolate                                                                | Higher-level structure diagram, project context        |
| Higher-level elements           | Responsibilities of processes, data, and external dependencies                                                                                  | Higher-level structure diagram                         |
| Execution location              | Whether it runs on the host, in a runtime container, on another device, or on an external platform, and whether an alternative placement exists | Ask the administrator of the environment               |
| Authoritative source and copies | What is kept where, and how viewed copies, shared copies, and copies for restoration are separated                                              | Ask the administrator of the environment               |
| Connection conditions           | Who starts it, when an external connection is needed, and what is sent                                                                          | Ask the person in charge of the integration            |
| Basis of the check              | Where the placement and connection conditions were checked, and the assumptions that are not verified                                           | Records of checking the settings, verification records |

## 3. Overall procedure

1. Place the higher-level processes and data provisionally on execution locations. Think separately about being on the same host and having the same managing party.
2. Write “Definitions of placement and boundaries”. Until the placement is decided, the starting and end points of the paths are not decided. Leave unknown placements as assumptions.
3. Assign path IDs in “Communication paths and information boundaries”. Separate local operations from taking information outside.
4. Draw “Infrastructure diagram (Mermaid)” from the decided placement and path IDs. If you draw the diagram first, the tables only restate the diagram.
5. In “Technical premises, constraints, and verification viewpoints”, write the conditions under which the boundaries hold and the impact when a dependency cannot be used.
6. In “Notes / future issues”, collect which paths the assumptions and missing information affect. If there are none, omit the section.
7. Write “Overview” last. If you narrow down the range of decisions after the placement and paths are decided, it does not restate the body.

## 4. Writing each section

### 4.1. Overview

Questions:

- Which of the placement, the connections, and the impact of failures do the people who use this diagram decide on?
- Which of the higher-level responsibilities are not placed this time?

Tips:

- When you feel like copying the background from the higher-level structure diagram, replace it with a reference to that diagram.
- Premises that change the cost or the burden on the people in charge easily slip in as facts that have already been adopted. If they are not decided, make them assumptions.

### 4.2. Infrastructure diagram

Questions:

- What changes when you cross each frame: the execution location, the reachability conditions, or the managing party?
- Can you explain each arrow as one of a request, a reference, or a transfer?

Tips:

- A line that omits a relay easily looks like a direct connection that is not permitted. When you omit one, leave in the body the point at which the reachability conditions change.

### 4.3. Definitions of placement and boundaries

Questions:

- Can the authoritative source, viewed copies, shared destinations, and copies for restoration be distinguished?
- When you switch to the alternative placement, which do you check again: the range kept, the range that can be written, or the reachability?

Tips:

- For two elements in the same frame, ask the administrator whether the administrator, the information kept, and the permitted access are the same. If they differ, use a separate frame or a note.
- Add to the table only the management responsibilities and reachability conditions that are not in the diagram, and do not read out the frames of the diagram.

### 4.4. Communication paths and information boundaries

Questions:

- Which information goes outside, and which paths are needed only for selected functions?
- If the destination changes, do the information taken out and the approval conditions also change?

Tips:

- Asking the person in charge of the integration “Can the purpose of use be met without sending that information?” reveals information that does not need to be taken out.
- Ask for the basis on which the connection method was checked. A common mistake is to infer the authentication method from the product name.

### 4.5. Technical premises, constraints, and verification viewpoints

Questions:

- If you make the external services, communication, and storage locations unusable one at a time, which results of use are affected?
- Can the conditions still to be checked be distinguished from the evidence of what has already been checked?

Tips:

- Ask about reachability, authentication, processing results, and save results separately. A common mistake is to lump them together as “It connected, so it was also saved”.
- Do not write guarantees that cannot be checked; move them back to “Notes / future issues”.

### 4.6. Notes / future issues

Questions:

- For which paths do assumptions and missing information block decisions or verification?
- Are you treating a document that has not been created as an existing specification?

Tips:

- Do not settle for “To be checked later”; write the frames and paths to correct once it is decided.

## 5. Going deeper

When the content is shallow, look for claims without a counterpart in the following order.

1. For each path that goes outside, check which purpose of use it serves, and remove information taken out without a corresponding purpose.
2. For each element in the placement table, check which higher-level element it takes the responsibility of, and remove elements without a counterpart.
3. For each situation in which a dependency is stopped, separate the local result, the acceptance on the other side, and the result that the user can check. Do not infer that an unknown result means it was not executed.

## 6. Good and bad examples

| Viewpoint   | Good example                                                                     | Bad example                                                                  |
| ----------- | -------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| Boundary    | Distinguish a service under separate management even on the same host            | Treat things as the same range of trust because they are on the same network |
| Information | Separate the change history sent when sharing from the context sent at inference | Call every external connection synchronization                               |
| Continuity  | Separate the results lost when a service stops from the records that remain      | Assert that it works without problems even during an external failure        |

## 7. Viewpoints

| Viewpoint              | What to check                                                                                                                            |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Purpose of use         | Whether the results of use that the proposed placement protects, and the conditions of communication, cost, and burden, can be explained |
| Placement boundaries   | Whether the higher-level elements correspond to the execution locations, authoritative sources, and managing parties                     |
| Taking information out | Whether the information sent, the destination, the conditions of use, and the range that humans decide are clear                         |
| Verification inputs    | Whether failures and unknown results, and the information to observe, can be separated for each path                                     |

## 8. Final checks

- The execution location, managing party, and information kept can be traced from the elements of the diagram.
- The purpose of use, information, conditions of use, and verification targets can be traced from the path IDs.
- Isolation or recovery that has not been checked is not guaranteed.
