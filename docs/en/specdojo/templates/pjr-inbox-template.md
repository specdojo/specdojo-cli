---
specdojo:
  id: specdojo:pjr-inbox-template
  type: template
  status: draft
  frontmatter_template:
    specdojo:
      id: _PROJECT_ID_:pjr-inbox
      type: project
      status: draft
      rulebook: specdojo:pjr-rulebook
      part_of:
        - _PROJECT_ID_:pjr-index
  translated_from:
    locale: ja
    source_hash: 904d973cbb6b3583491ab1ce3953269c2fa4281aa46f93f7a42b3686707c4f32
    date: "2026-12-22"
---

# Inbox (untriaged items from other projects)

> This list shows the open items filed from another project that this project has not triaged yet. Tickets and events are authoritative. The origin comes from `origin_project` in the add event and from items of another project in `derived_from`. An item leaves this list when you record its triage with `register triage`.

## 1. Untriaged

<!-- specdojo:view-slot=inbox -->
