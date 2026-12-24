---
specdojo:
  id: specdojo:pjr-handoff-template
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
      item_type: handoff
      item_status: open
      priority: medium
  translated_from:
    locale: ja
    source_hash: e0a14adb5c804a591d9114e3de69974063995915232a9815b7669fefa8662a8c
    date: "2026-12-23"
---

# _PJR-XXXX_ _HANDOFF_TITLE_

## 1. From and to

_TODO_: Describe from which session and which LLM the work is handed off, and to whom.

## 2. Valid approval scope

_TODO_: Describe the scope of approval that the recipient follows, such as the conditions under which items may be closed overnight and the agents not to use. Move what applies for a long time to the playbook or to the inputs of a ticket. If there is none, write `-`.

## 3. In progress

_TODO_: Describe the queues and runs that are running and the items in review or waiting, built from the register and `exec status`. If there are none, write `-`.

## 4. Awaiting decisions

_TODO_: Write only references to the `question` items and other items that are waiting for a reply from the user. File the wait itself separately as a `question`. If there are none, write `-`.

## 5. Cautions

_TODO_: Describe what you noticed in the conversation. Move what becomes a rule to the playbook. If there is none, write `-`.

## 6. Related documents

- _TODO_: Write the basis, the affected documents, and where follow-up is tracked in the form `[[doc-id]]`.
