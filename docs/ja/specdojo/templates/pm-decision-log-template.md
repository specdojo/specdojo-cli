---
specdojo:
  id: specdojo:pm-decision-log-template
  type: template
  status: ready
  frontmatter_template:
    specdojo:
      id: _PROJECT_ID_:pm-decision-log
      type: project
      status: ready
      part_of:
        - _PROJECT_ID_:pjr-index
      rulebook: specdojo:pjr-rulebook
---

# 決定記録

> 個票（`pjr-XXXX-<topic>.md`）から `register build` で生成した派生ビューです。直接編集せず、個票の Frontmatter・H1・本文を直して再生成します。

<!-- specdojo:view-slot=table -->
