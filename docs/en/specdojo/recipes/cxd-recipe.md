---
specdojo:
  id: specdojo:cxd-recipe
  type: recipe
  status: draft
  rulebook: specdojo:cxd-rulebook
  sample: specdojo:cxd-sample
  translated_from:
    locale: ja
    source_hash: 9613ad1b18b060adaf08914e30bacf8be1ecf19b39764ca4708d220803aaf56b
    date: "2026-12-23"
---

# C4 Context Diagram Recipe

This recipe shows how to choose the responsibilities of the target system from its purpose of use, and create a diagram and definitions that explain its boundaries with people and external systems.

## 1. How to use this recipe

- The CXD inherits the issues of the users and the outcomes they expect (Why), defines the responsibilities that the target system takes on and those delegated outside the boundary (What), and shows the relationships with people and external systems and how to check when a relationship breaks (How). Map the elements of the diagram to the definition tables by element name and relationship ID, and make the basis and open questions traceable from the boundary decisions (Trace).
- Prepare “Information to collect” as notes first, and then write in the order of “Overall procedure”.

## 2. Information to collect

| Item                     | Information to collect                                                                                                   | Where to get it                                                                                  |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------ |
| Purpose of use           | Whose issue is solved and what the issue is, and which outcomes the target system supports                               | Higher-level overview and documents of needs                                                     |
| Scope                    | What it takes on as one system, and what it delegates to people and other systems                                        | Confirmation with the person responsible for the product                                         |
| Users                    | People who operate it directly, and people involved only in decisions and checks                                         | Interviews on usage situations                                                                   |
| External dependencies    | Information and processing requested from the outside, and whether they are always needed or only for specific functions | Existing integration specifications, places in the implementation that make the calls, designers |
| Undecided open questions | Connection paths and ranges of retained data for which no basis is found, and their impact                               | Notes from the process of confirmation                                                           |

## 3. Overall procedure

1. First, define together the responsibilities of the target system and the parties to which other responsibilities are delegated. Unless this is decided, you cannot choose the people and external systems to place in the diagram.
2. In the overview, write the purpose of use and what is out of scope in this diagram.
3. Choose the direct users and external systems, and write out for each relationship who passes what, and for what purpose.
4. Turn the relationships you wrote out into short labels, and draw the diagram. Making the tables first keeps the names in the diagram and tables from drifting apart.
5. In the technical premises, constraints, and verification viewpoints, first list the conditions under which the boundary holds, and then create what to check when each condition breaks.
6. Last, move the remaining open questions to the notes / future issues.

## 4. Writing each section

### 4.1. Overview

Questions:

- Who gets which results from the system?
- How do you separate people who only have an interest in it from people who operate it directly?

Tips:

- If the purpose stops at “make it convenient”, keep asking until you know who records or checks what.
- Do not copy the purpose and background in the higher-level documents; replace them with references.

### 4.2. C4 context diagram (Mermaid)

Questions:

- Does the direction of each arrow represent use, a request, or sending data?
- When there are no candidate people or external systems, have you overlooked a point of contact in use or operation?

Tips:

- Drawing after writing out the relationships keeps the labels from becoming words without a purpose, such as “integration”.
- Separate relationships whose calls you cannot confirm into open questions before you draw a line. A line makes them look like known relationships.

### 4.3. Definitions of elements and boundaries

#### 4.3.1. Target system and system boundary

Questions:

- Of the results that users expect, which does the target system manage directly?
- For the responsibilities it does not take on, to which of people and other systems are they delegated?

Tips:

- Try whether you can explain the responsibilities even when the implementation module names are hidden. If you cannot, you are writing the internal division.

#### 4.3.2. Person (people and roles)

Questions:

- At which point of contact (operation, running, or administration) does each candidate use the system directly?
- What do they enter at that point of contact, and which result do they check before going on to the next decision?

Tips:

- Do not start from a list of job titles; ask, for each usage situation, who touches the screens or commands.

#### 4.3.3. External Software System (external systems)

Questions:

- Where is the line between the processing requested from the outside and the range in which the target system manages its results?
- When it is not installed, fails, or does not respond, which results are affected?

Tips:

- When you hear “it is kept” or “it is resent”, ask for the integration specification or implementation where that was confirmed. If there is no basis, leave it as an assumption.

#### 4.3.4. Relationship (relationships and interaction contracts)

Questions:

- Which purpose of use does each relationship support?
- By what did you confirm whether it is local execution or external communication?

Tips:

- If you start writing arguments or messages, keep only the purpose and the main points of the information passed, and replace the details with references instead of copying them.

### 4.4. Technical premises, constraints, and verification viewpoints

Questions:

- Of local execution, external communication, and human approval, which conditions make the boundary hold?
- When an external dependency fails, who has to look at what to tell “unknown result” from “confirmed failure”?

Tips:

- A common mistake is to mix verification targets still to be confirmed with guarantees already confirmed in a contract or implementation. Ask for each condition whether it has been confirmed.

### 4.5. Notes / future issues

Questions:

- Which boundary or relationship in the body does the open question affect?
- What information would resolve it?

## 5. Going deeper

When the content is shallow, look for claims without a counterpart in the following order.

1. Choose one relationship, and trace it backward to the result the user wants. For a relationship that does not lead to a purpose, reconsider whether this diagram needs it.
2. For each external system, check which responsibility of the target system it supports, and remove elements without a counterpart.
3. Check which relationship or boundary each row of the verification viewpoints corresponds to.

## 6. Good and bad examples

| Viewpoint                       | Good example                                                                                                                                                                 | Bad example                                           |
| ------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| Purpose in the overview         | “Show the CLI with which the shopkeeper on duty records cash sales, and its boundaries with product and sales management and with printing”                                  | “The big picture of making sales convenient”          |
| Label of a relationship         | “CLI → Printing platform: print request and result retrieval”                                                                                                                | “CLI → Printing platform: integration”                |
| Division of responsibilities    | “The CLI keeps the receipt copy, and the printing platform is responsible for physical printing”                                                                             | “Both manage printing”                                |
| Level of detail of dependencies | Separate the conditions of use of local version control from those of remote sharing, and limit the impact of a communication failure to sharing                             | Assert that all operations stop when the remote fails |
| Verification viewpoint          | “When printing times out, check the checkout result and the receipt copy”                                                                                                    | “It works without problems even during failures”      |
| Open question                   | “The contract for the comparison when the sales response is missing is not yet in place. Resolved by confirming the expected result in the contract for querying acceptance” | “Consider later”                                      |

## 7. Viewpoints

| Viewpoint              | What to check                                                                                             |
| ---------------------- | --------------------------------------------------------------------------------------------------------- |
| Value and users        | Whether it can be explained which result for the issues in the overview each use relationship responds to |
| Boundary and decisions | Whether readers can agree on the range that the target system takes on and the range that people decide   |
| External dependencies  | Whether it is clear who manages the requests and results, and which conditions are undecided              |
| Input to verification  | Whether the information to check in the case of absence, failure, or an unknown result can be identified  |

## 8. Final checks

- There is a confirmed basis for the information that is written as being kept when an external dependency cannot be used.
- Confirmed guarantees and verification targets still to be confirmed are written separately.
- External tools that run on the same device are not placed inside the target system.
