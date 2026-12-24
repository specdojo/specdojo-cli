---
specdojo:
  id: specdojo:pjr-handoffs-template
  type: template
  status: draft
  frontmatter_template:
    specdojo:
      id: _PROJECT_ID_:pjr-handoffs
      type: project
      status: draft
      rulebook: specdojo:pjr-rulebook
      part_of:
        - _PROJECT_ID_:pjr-index
  translated_from:
    locale: ja
    source_hash: b893b80c971fd4ae56a99eba25373647922e790e41544fdf421ed893b4754087
    date: "2026-12-23"
---

# List of Handoffs

> This is the list of handoffs generated from the tickets with `item_type: handoff`. The ticket frontmatter is the authoritative source. After reading a handoff that is waiting to be received, run `register close` with the party that received it as `--by`.

## 1. Waiting to be received

<!-- specdojo:view-slot=open-handoffs -->

## 2. Already received

<!-- specdojo:view-slot=done-handoffs -->
