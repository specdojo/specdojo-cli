---
specdojo:
  id: specdojo:dmd-index-template
  type: template
  status: ready
  rulebook: specdojo:dmd-index-rulebook
  frontmatter_template:
    specdojo:
      id: _PROJECT_ID_:_LOCAL_ID_
      type: data
      status: draft
      rulebook: specdojo:dmd-index-rulebook
---

# _DELIVERABLE_NAME_

## 1. 概要（index）

_TODO_: 次の概要を基に、移行の目的（再現性・品質担保）と範囲を 1〜3 行で記入する: _DELIVERABLE_OVERVIEW_

対象ごとの変換と実行手順は、対象別のデータ移行設計（`dmd-` で始まる文書）に書き、本書には共通の決まりだけを書く。

## 2. 共通方針（抽出/変換/除外/冪等性/ログ）

- 抽出方式: _FULL_OR_DELTA_AND_REASON_
- 変換: _CONVERSION_PRINCIPLE_AND_BASIS_
- 除外: _EXCLUSION_PRINCIPLE_AND_RECORD_
- 冪等性: _IDEMPOTENCY_METHOD_AND_RERUN_CONDITION_
- ログ: _REQUIRED_LOG_ITEMS_

<!-- 増分を選ぶ場合は、抽出方式に増分の基準（項目・キー・基準時刻）も書く。ログの必須項目には `run_id` を含める。 -->

## 3. `run_id` 規約（命名/採番/記録/参照方法）

| 項目     | 決まり                    |
| -------- | ------------------------- |
| 命名     | _RUN_ID_FORMAT_           |
| 採番     | _RUN_ID_NUMBERING_RULE_   |
| 記録先   | _RUN_ID_RECORD_LOCATION_  |
| 参照方法 | _RUN_ID_REFERENCE_METHOD_ |

<!-- 命名は、実行日・対象・回次を特定できる形にする。参照方法には、ログ・投入データ・照合レポートを同じ `run_id` で結び付ける方法を書く。 -->

## 4. 検証の共通方針（種別/基準/証跡/保管）

<!-- 種別ごとに行を足す。合格基準は、差分 0 か、許容差 ε とその理由を書く。 -->

| 種別         | 比べるもの           | 合格基準              |
| ------------ | -------------------- | --------------------- |
| 件数照合     | _COMPARISON_TARGETS_ | _CRITERIA_AND_REASON_ |
| サンプル照合 | _COMPARISON_TARGETS_ | _CRITERIA_AND_REASON_ |
| 重要値照合   | _COMPARISON_TARGETS_ | _CRITERIA_AND_REASON_ |

- 照合の時点と手順: _COMPARISON_TIMING_AND_PROCEDURE_
- 合否の判定: _ASSESSOR_ROLE_AND_FAILURE_HANDLING_
- 証跡: _EVIDENCE_NAMING_AND_LOCATION_
- 保管期間: _EVIDENCE_RETENTION_PERIOD_

<!-- 決まっていない値は `_UNDECIDED_` とし、決める人を書く。 -->

## 5. 対象一覧（スコープ/非対象/担当/対応ドキュメント）

対象と非対象は、`mip-index` の移行対象一覧に合わせる。

<!-- 対象と非対象ごとに行を足す。担当はメンバー定義の Role code で書く。非対象は、方針・担当・対応 DMD を「-」とし、最後の列に理由を書く。 -->

| 区分              | 対象（論理名）          | 旧→新                           | 方針（フル/増分） | 担当         | 対応DMD         | `mip-index` との対応・除外の理由 |
| ----------------- | ----------------------- | ------------------------------- | ----------------- | ------------ | --------------- | -------------------------------- |
| _TARGET_CATEGORY_ | _TARGET_LOGICAL_NAME_   | _OLD_LOCATION_ → _NEW_LOCATION_ | _FULL_OR_DELTA_   | _OWNER_ROLE_ | _DMD_TERM_LINK_ | _PLAN_CORRESPONDENCE_            |
| 非対象            | _EXCLUDED_LOGICAL_NAME_ | _OLD_LOCATION_ → -              | -                 | -            | -               | _EXCLUSION_REASON_               |

## 6. 関連ドキュメント

<!-- 対象別のデータ移行設計ごとに項目を足す。分冊が無い場合は「（本書のみ）」と書く。まだ無い文書は、リンクにせずコード表記にする。 -->

- _DMD_TERM_LINK_: _DOCUMENT_ROLE_
- `mip-index`: _DOCUMENT_ROLE_
- _RELATED_DOC_LINK_: _DOCUMENT_ROLE_
