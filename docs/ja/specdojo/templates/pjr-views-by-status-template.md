---
specdojo:
  id: specdojo:pjr-views-by-status-template
  type: template
  status: draft
  frontmatter_template:
    specdojo:
      id: _PROJECT_ID_:pjr-views-by-status
      type: project
      status: ready
      rulebook: specdojo:pjr-rulebook
      part_of:
        - _PROJECT_ID_:pjr-index
---

# 台帳ビュー（状態別）

> 個票（`pjr-XXXX-<topic>.md`）から `register build` で生成した派生ビューです。直接編集せず、個票の Frontmatter・H1・本文を直して再生成します。

## 1. 状態別

<!-- specdojo:view-slot=by-status -->
