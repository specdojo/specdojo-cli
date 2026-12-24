---
specdojo:
  id: specdojo:sysd-index-recipe
  type: recipe
  status: draft
  rulebook: specdojo:sysd-index-rulebook
  sample: specdojo:sysd-index-sample
  translated_from:
    locale: ja
    source_hash: 7d3e77f05f59c6003b3518f512030158002ecaeb4d8a5f6b4af0a1cb29e4a150
    date: "2026-12-23"
---

# System Design Index Recipe

This recipe shows how to create an index from which people who make a change can choose the authoritative source to correct first and how to check the change.

## 1. How to use this recipe

- The index responds to the search for authoritative sources and to double updates (Why), defines for each design area the authoritative sources, derived files, what does not apply, and what has not been checked (What), and shows the path from the purpose of a change to what to update and the verification (How). Tie the location, the responsibility for updates, and what has to follow together in the same row (Trace).

## 2. Information to collect

| Item                                 | Information to collect                                                                        | Where to get it                                          |
| ------------------------------------ | --------------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| Purpose of use                       | Who looks for which design information, and in which area they have trouble                   | Developers, people who took over the work                |
| Target boundary                      | The target system, the parts left to external parties, and the configurations used optionally | System overview and structure diagrams                   |
| Candidates for authoritative sources | The file edited first when a value is changed, and its base directory                         | Layout of each repository, developers                    |
| Generation path                      | The inputs of generation, scripts and subcommands, and output destinations                    | Script definitions such as in `package.json`             |
| Check path                           | The checks to run after a change, the target cases, and the observable results                | Test and CI definitions, the person in charge of quality |
| Related specifications               | The documents that hold the basis for decisions, and whether they are current or retired      | List of the document system                              |

## 3. Overall procedure

1. In the overview, write the scope and what is out of scope. Until the range is decided, the areas to put in the list of authoritative sources are not decided.
2. In the list of authoritative sources, sort the candidates into authoritative sources, derived files, business records, and not checked.
3. In generated files, pair the inputs and outputs that can be regenerated from authoritative sources. Writing this after the authoritative sources keeps you from listing a generated file as an authoritative source.
4. In where to start a change, trace representative changes once from what to update to the verification, and correct the places that cannot be traced in the earlier sections.
5. In the links to related documents, list only the documents that readers use for decisions.
6. Put the unchecked and undecided matters you noted along the way together in the reservations.

## 4. Writing each section

### 4.1. Overview

Questions:

- Which investigation or handoff of which users do you help?
- What is out of scope, and which parts are left to external parties?

Tips:

- Dividing the range by function or execution unit (such as the CLI or daily processing) makes what is out of scope visible. The parts left to external parties remain as authoritative sources of integration.
- Do not copy the background of the project; replace it with a reference to a higher-level document.

### 4.2. List of authoritative sources

Questions:

- When you change a value, which file do you edit first?
- For an area where you write “None”, does it not exist in the structure, or have you not investigated it yet?

Tips:

- Asking the developers “When you change this value, what do you open first?” brings out the authoritative source, not a derived file.
- In a structure without a database, the contracts for the storage format and migration are easily missed; in monitoring, the settings that determine the format and notification are.

### 4.3. Generated files

Questions:

- Are the input, the command, and the output actually connected?
- Where do you look after generation to check the update?

Tips:

- It is tempting to guess the command from the output name. Open the script definition and check the command against it.
- Separate files that hold execution results as business records, even if they look like generated files.

### 4.4. Where to start a change

Questions:

- If this change happens, what do you change first, and what follows?
- Which cases do you look at to assess this change?

Tips:

- Asking the person in charge of quality “What is easily broken by this change?” lets you choose cases other than normal ones.
- A common mistake is to mix checks to be done from now on with evidence of what has been executed.

### 4.5. Links to related documents

Questions:

- What does the reader decide with this reference?
- For a document that has not been created, what is referred to for the time being?

Tips:

- Classifying by abbreviation alone easily leads to calling the same document by different names. Divide by the purpose of the reference.
- A common mistake is to confuse documents with the same name, successors, and retired documents.

### 4.6. Reservations

Questions:

- Is it an unknown fact, a pending decision, or an assumption?
- When it is resolved, in which row, setting, or procedure is it reflected?

Tips:

- Separate the fact that the implementation worked from whether it can be used while monitoring is still not in place; they are different open questions.

## 5. Going deeper

When the content is shallow, look for claims without a counterpart in the following order.

1. Check from which authoritative source each row of where to start a change begins, and with which verification it ends. Move rows that lack either to the reservations.
2. For each row that does not apply, check whether an alternative means of saving, integration, or observation remains.
3. Check whether the input of each row of generated files is among the authoritative sources in the list. For a row whose input is not, revisit whether it is an authoritative source or a business record.

## 6. Good and bad examples

| Viewpoint               | Good example                                                                                           | Bad example                                                               |
| ----------------------- | ------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------- |
| Interpretation of paths | Attach the base directory of each to inputs and outputs in multiple repositories                       | List `src/` directories of the same name without a base                   |
| Range of verification   | “Check with a separation test that two executions use different storage locations”                     | “The representative execution succeeded, so separation is also confirmed” |
| Stage of verification   | Write separately that the CI checks succeeded and that the check on an actual device has not been done | Treat operation as confirmed too because CI succeeded                     |

## 7. Viewpoints

| Viewpoint         | What to check                                                                                                                       |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| Location          | Whether a developer who reads it for the first time can choose the authoritative source, not a derived file                         |
| Verification path | Whether the person in charge of quality can choose the command, target case, and expected result as a set                           |
| Delegation        | Whether only navigation links to the authoritative sources are placed, without copying values, messages, or the content of settings |

## 8. Final checks

- Rows that do not apply have an alternative, or a reason why no alternative is needed.
- Areas that have not been checked are not presented as decided information.
- Documents and commands that do not exist are not used as current navigation links.
