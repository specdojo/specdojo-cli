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
---

# 受信箱（よそから来た未仕分けの項目）

> 別の project から起票された open の項目のうち、この project でまだ仕分けていないものの一覧です。正本は個票と event です。起票元は add event の `origin_project` と、`derived_from` が指す別の project の項目から求めます。`register triage` で仕分けを記録すると一覧から外れます。

## 1. 未仕分け

<!-- specdojo:view-slot=inbox -->
