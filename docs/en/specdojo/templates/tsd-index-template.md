---
specdojo:
  id: specdojo:tsd-index-template
  type: template
  status: draft
  rulebook: specdojo:tsd-index-rulebook
  frontmatter_template:
    specdojo:
      id: _LOCAL_ID_
      type: architecture
      status: draft
      rulebook: specdojo:tsd-index-rulebook
      based_on: _BASED_ON_
  translated_from:
    locale: ja
    source_hash: 3f7645af51b600e2f41194f9ade6f811dfe12b735e6a7529f59d4d00815c1afc
    date: "2026-12-29"
---

# _SYSTEM_NAME_ Technology Stack Index (TSD Index)

_TODO_: Based on the following overview, write the target system, the environments, and the purpose of use and scope of the index in 1 to 3 sentences: _DELIVERABLE_OVERVIEW_

## 1. Technology stack index

The following table shows the responsibility, authoritative source of the version, and scope of application of each adopted technology.

<!-- Add a row for each adopted technology. Do not list candidates that have not been adopted. Delete the "Version and authoritative source" column if no technology has a fixed version or a dependency definition. Delete the "Scope of application" column if no technology differs by environment or is optional. -->

| Category   | Adopted technology | Responsibility   | Version and authoritative source | Scope of application | Details and notes |
| ---------- | ------------------ | ---------------- | -------------------------------- | -------------------- | ----------------- |
| _CATEGORY_ | _TECHNOLOGY_       | _RESPONSIBILITY_ | _VERSION_AND_AUTHORITY_          | _APPLICABLE_SCOPE_   | _NOTES_           |

<!-- If there is an area whose adoption has not been decided, write it in the next line. Delete it otherwise. -->

- _UNDECIDED_: _UNDECIDED_TECHNOLOGY_AREA_

## 2. Notes and navigation links to details

<!-- Delete this section if there are no detailed TSDs or authoritative sources of settings. -->

### 2.1. Conditions common to the whole

- _COMMON_CONDITION_

### 2.2. Roles and conditions of application of references

The following table shows, for each document that the details are delegated to, what it defines and when to refer to it.

<!-- Write a document that does not exist yet in code notation rather than as a link, and write the authoritative source until it is created. -->

| Reference       | What it defines   | When to refer to it  |
| --------------- | ----------------- | -------------------- |
| _REFERENCE_DOC_ | _DEFINED_CONTENT_ | _REFERENCE_OCCASION_ |

_TODO_: Write the triggers for revisiting the index and the role that revisits it.
