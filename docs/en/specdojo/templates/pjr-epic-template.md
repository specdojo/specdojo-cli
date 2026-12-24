---
specdojo:
  id: specdojo:pjr-epic-template
  type: template
  status: draft
  frontmatter_template:
    specdojo:
      id: _PJR_DOCUMENT_ID_
      type: project
      status: draft
      rulebook: specdojo:pjr-rulebook
      part_of:
        - _PROJECT_ID_:pjr-index
      item_type: epic
      track: track-id
      item_status: open
      priority: medium
  translated_from:
    locale: ja
    source_hash: bc8420739f8290003c528cf6512745084efd1c29a6f4193f6eae1a48503fa5ed
    date: "2026-12-23"
---

# _PJR-XXXX_ _EPIC_TITLE_

## 1. Overview

_TODO_: Describe the purpose to achieve in the track and the reason for starting.

## 2. Scope (track and domains)

_TODO_: Describe the scope that `track` in the frontmatter covers, the target domains, and the boundary of what is out of scope.

## 3. Done criteria

- _TODO_: Describe criteria with which a person can judge completion by checking the child items and the schedule.

## 4. Child items

File child todos with `register add --type todo --from <epic-id>`. Check the current list and statuses in the view by epic that `register build` generates.

## 5. Results

_TODO_: Describe the basis on which completion was judged and the remaining issues. If not complete, write `-`.

## 6. Related documents

- _TODO_: Write the basis, the affected documents, and where follow-up is tracked by document ID.
