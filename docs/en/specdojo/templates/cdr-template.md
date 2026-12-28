---
specdojo:
  id: specdojo:cdr-template
  type: template
  status: draft
  frontmatter_template:
    applyTo: _APPLY_TO_
    specdojo:
      id: _LOCAL_ID_
      type: architecture
      status: draft
      rulebook: specdojo:cdr-rulebook
      based_on: _BASED_ON_
  translated_from:
    locale: ja
    source_hash: 17df1ffd87a9f4801a439e579c5e4b1dfd5b6fcffe52354bcaaa1dd28258dcca
    date: "2026-12-23"
---

# _DELIVERABLE_NAME_

_DELIVERABLE_OVERVIEW_

## 1. Basic policy

- _TODO_

## 2. Modules and imports

- Module system and how to write imports: _TODO_
- Constraints on the direction of dependencies and the mechanism that checks them: _TODO_

## 3. Types

<!-- For a dynamically typed language, replace this with the policy on type hints, or delete the section and write the reason in the opening sentence. -->

- Declaration of types: _TODO_
- Handling of unknown external input: _TODO_
- Limits on type assertions: _TODO_

## 4. Error handling

- When to use exceptions and when to use return values: _TODO_
- Context to include in error messages: _TODO_
- Prohibition of swallowing exceptions: _TODO_

## 5. Naming

- Upper and lower case in identifiers: _TODO_
- Abbreviations and names of booleans: _TODO_

## 6. Testing and verification

| Command   | Target | Execution condition | On failure |
| --------- | ------ | ------------------- | ---------- |
| _COMMAND_ | _TODO_ | _TODO_              | _TODO_     |

## 7. Prohibited content

| Prohibited content | Reason |
| ------------------ | ------ |
| _TODO_             | _TODO_ |

<!-- When sections specific to a framework are needed, add up to one or two sections after this. If they are not needed, do not write them. -->
