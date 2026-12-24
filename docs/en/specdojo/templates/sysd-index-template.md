---
specdojo:
  id: specdojo:sysd-index-template
  type: template
  status: draft
  rulebook: specdojo:sysd-index-rulebook
  frontmatter_template:
    specdojo:
      id: _LOCAL_ID_
      type: architecture
      status: draft
      rulebook: specdojo:sysd-index-rulebook
      based_on: []
      supersedes: []
  translated_from:
    locale: ja
    source_hash: 34e097245df5ea6f3b31876fcfd168ce6242c6b1d164b44d3491d1b7841b4493
    date: "2026-12-23"
---

# _SYSTEM_NAME_ System Design Index (SYSD Index)

_TODO_: Describe the people who use this index and the issues that are solved by sharing the location of the authoritative sources (SSOT: Single Source of Truth). Leave the details of values, syntax, and structures to each authoritative source.

## 1. Overview (scope and responsibility for updates)

_TODO_: Describe the target system, the areas included and not included, the meaning of abbreviations, and the base directory of paths. Write the responsibility for updates of each authoritative source in the table of “List of authoritative sources (table)”.

## 2. List of authoritative sources (table)

<!-- In each row, write the name of the authoritative source, its existing location, the responsibility for updates, and the verification method. Keep areas that do not apply as well, and write the reason and the alternative authoritative source, or the reason why no alternative is needed. For what has not been checked, write _TODO_ with the condition for checking it. -->

| Type                                                         | SSOT (authoritative source) | Reference | Responsibility for updates | Verification method and notes |
| ------------------------------------------------------------ | --------------------------- | --------- | -------------------------- | ----------------------------- |
| APIs, external integration, and asynchronous integration     | _TODO_                      | _TODO_    | _TODO_                     | _TODO_                        |
| Data contracts, database schema, and migration               | _TODO_                      | _TODO_    | _TODO_                     | _TODO_                        |
| Module boundaries                                            | _TODO_                      | _TODO_    | _TODO_                     | _TODO_                        |
| Settings, environment variables, and execution configuration | _TODO_                      | _TODO_    | _TODO_                     | _TODO_                        |
| Jobs and scheduled processing                                | _TODO_                      | _TODO_    | _TODO_                     | _TODO_                        |
| Monitoring, logs, and notification                           | _TODO_                      | _TODO_    | _TODO_                     | _TODO_                        |
| Source control and CI/CD                                     | _TODO_                      | _TODO_    | _TODO_                     | _TODO_                        |

## 3. Generated files (generation command / destination / where to view)

Do not edit directly the derived files that are regenerated from the authoritative sources of the design.

_TODO_: Write the generated files, distinguishing them from business records and execution states. If nothing is generated, write the reason and delete the empty table.

| Generated file | Input (SSOT)    | Generation command   | Destination     | Where to view and when to update                   |
| -------------- | --------------- | -------------------- | --------------- | -------------------------------------------------- |
| _OUTPUT_NAME_  | `_SOURCE_PATH_` | `_GENERATE_COMMAND_` | `_OUTPUT_PATH_` | _TODO_: Where to view it and when to regenerate it |

## 4. Where to start a change (typical cases)

_TODO_: Write where the verification is executed, and create a row for each type of change (such as API, database, settings, jobs, and monitoring), for the introduction of an area that does not apply at present, and for moving or retiring an authoritative source. Treat the following as the verification procedure at a change, and distinguish it from evidence of what has been executed.

| Trigger of the change | SSOT to update first                                  | Generated files and related documents that follow                       | Target cases, commands, and expected results of verification                              |
| --------------------- | ----------------------------------------------------- | ----------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| _CHANGE_TRIGGER_      | _TODO_: Name and location of the authoritative source | _TODO_: What to regenerate, which references to update, and who does it | _TODO_: Target files; normal, failure, and boundary cases; commands; and expected results |

## 5. Links to related documents (C4 / NFR / OPD / DEC and others)

_TODO_: Classify by purpose of reference the entry points to structure diagrams, separate design documents, business flows, external integration, non-functional requirements, operation, tests, and decision records. Use a wikilink for a document that exists, and code notation for a document that has not been created.

| Category        | Document | Role and purpose of reference | Status and notes                                                                                       |
| --------------- | -------- | ----------------------------- | ------------------------------------------------------------------------------------------------------ |
| _DOCUMENT_KIND_ | _TODO_   | _TODO_                        | _TODO_: State of preparation. If it has not been created, the alternative reference and follow-up work |

## 6. Unresolved matters, impact of changes, and pre-publication check

### 6.1. Unresolved matters and impact on follow-up work

<!-- Write unknowns with _TODO_:, pending decisions with _UNDECIDED_:, and assumptions made for the time being with _ASSUMPTION_:. If nothing applies, write “None” and delete the empty table. -->

| Item and target  | Current state and range of impact                            | Resolution condition and next action                                                            |
| ---------------- | ------------------------------------------------------------ | ----------------------------------------------------------------------------------------------- |
| _DECISION_TOPIC_ | _TODO_: Current state, range of impact, and interim handling | _TODO_: Decision timing, resolution condition, next action, and what to update after resolution |

### 6.2. Conditions to check before publication and promotion

- _TODO_: The locations of the authoritative sources and the generation and verification paths match existing files and commands.
- _TODO_: The operation settings and the expected results of the target cases do not disagree with the table in where to start a change.
- _TODO_: The scope and the reasons why areas do not apply are decided, and the unresolved matters are resolved or have been carried over to register tickets.
