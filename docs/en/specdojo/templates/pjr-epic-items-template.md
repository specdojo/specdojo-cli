---
specdojo:
  id: specdojo:pjr-epic-items-template
  type: template
  status: draft
  frontmatter_template:
    specdojo:
      id: _PROJECT_ID_:pjr-epic-items
      type: project
      status: draft
      rulebook: specdojo:pjr-rulebook
      part_of:
        - _PROJECT_ID_:pjr-index
  translated_from:
    locale: ja
    source_hash: ea548396b56c1346e7fdfebe54ffe1c6e42d81b1ddfc0b65fa1fbc8a4072f911
    date: "2026-12-23"
---

# Child Items by Epic

> This view shows the direct child items generated from `derived_from` in the tickets, and their current statuses. The ticket frontmatter is the authoritative source. An epic is not closed automatically just because its child items are done.

## 1. List by epic

<!-- specdojo:view-slot=epic-items -->
