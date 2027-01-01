---
specdojo:
  id: specdojo:nfr-maintainability-template
  type: template
  status: ready
  rulebook: specdojo:nfr-maintainability-rulebook
  frontmatter_template:
    specdojo:
      id: _LOCAL_ID_
      type: requirement
      status: draft
      rulebook: specdojo:nfr-maintainability-rulebook
      part_of:
        - nfr-index
      based_on: _BASED_ON_
---

# _DELIVERABLE_NAME_

<!-- 役割は Role code で書き、個人名は書かない。決まっていない値には `_UNDECIDED_`、根拠のない仮の値には `_ASSUMPTION_` を付け、決める人と決める時機を添える。 -->

## 1. 概要（対象・目的）

_TODO_: 次の概要を基に、効率を担保する変更・障害対応と、応えるプロジェクトの目的を 1〜3 行で記入する: _DELIVERABLE_OVERVIEW_

要件を満たせないと、次の業務影響が出る。

- _BUSINESS_IMPACT_

基準値の厳しさは、これらの業務影響と、次の文書から決める: _CRITERION_BASIS_LINK_

## 2. 適用範囲・前提条件

| 項目                 | 内容                                                                                    |
| -------------------- | --------------------------------------------------------------------------------------- |
| 対象システム         | _TARGET_SYSTEM_                                                                         |
| 対象の保守作業       | _TARGET_MAINTENANCE_WORK_                                                               |
| 対象時間帯           | _TARGET_HOURS_                                                                          |
| 保守作業を担う役割   | _MAINTENANCE_ROLES_                                                                     |
| 測定の前提となる記録 | _MEASUREMENT_RECORDS_                                                                   |
| 対象外               | 停止許容と RTO/RPO（`nfr-availability`）、処理時間（`nfr-performance`）、_OUT_OF_SCOPE_ |

<!-- 「保守作業を担う役割」は、切り分け・修正・切り戻しごとに書く。「測定の前提となる記録」には、検知・切り分け完了・再開・変更の要求と反映の時刻を、どの記録に残すかを書く。 -->

## 3. 保守性要件一覧

<!-- 1 行に 1 つの指標を置き、要件ごとに行を足す。切り分け・切り戻し・軽微変更の反映の 3 行は必ず残し、基準を未決にしない。基準には、閾値・集計方法（最大・平均・パーセンタイル）・集計期間を併記する。ほかの未決の要件は、決まるまでの判定のしかたを「備考」に書く。廃止した要件 ID は再利用しない。 -->

| 要件ID        | 内容                  | 指標             | 基準                         | 備考                |
| ------------- | --------------------- | ---------------- | ---------------------------- | ------------------- |
| `nfr-mnt-001` | _REQUIREMENT_CONTENT_ | 一次切り分け時間 | _CRITERION_WITH_AGGREGATION_ | _REQUIREMENT_NOTES_ |
| `nfr-mnt-002` | _REQUIREMENT_CONTENT_ | ロールバック時間 | _CRITERION_WITH_AGGREGATION_ | _REQUIREMENT_NOTES_ |
| `nfr-mnt-003` | _REQUIREMENT_CONTENT_ | 変更リードタイム | _CRITERION_WITH_AGGREGATION_ | _REQUIREMENT_NOTES_ |

## 4. 測定・検証方法

次の表は、要件ごとの測定方法・判定タイミング・判定者を示す。合否は「保守性要件一覧」の基準で決める。

<!-- 要件 ID ごとに行を足し、基準値は書き写さない。測定方法には、起点と終点に使う記録と時刻を書く。判定者は人の Role code とし、職名や agent は書かない。 -->

| 要件ID        | 測定方法             | 判定タイミング      | 判定者          |
| ------------- | -------------------- | ------------------- | --------------- |
| `nfr-mnt-001` | _MEASUREMENT_METHOD_ | _ASSESSMENT_TIMING_ | _ASSESSOR_ROLE_ |
| `nfr-mnt-002` | _MEASUREMENT_METHOD_ | _ASSESSMENT_TIMING_ | _ASSESSOR_ROLE_ |
| `nfr-mnt-003` | _MEASUREMENT_METHOD_ | _ASSESSMENT_TIMING_ | _ASSESSOR_ROLE_ |

- 基準未達の記録先: _FAILURE_RECORD_DESTINATION_
- 要件・基準を見直す契機: _CRITERION_REVIEW_TRIGGER_

閾値や測定方法を変えたときは、判断を登録簿の `decision` の項目に残し、「関連ドキュメント導線」の文書を同じ時期に直す。

## 5. 関連ドキュメント導線

次の表は、本書の閾値を参照する文書と、閾値の前提を持つ文書を示す。

<!-- 「目的」には要件 ID を入れる。まだ無い文書は、リンクにせずコード表記にする。 -->

| 種別           | ドキュメント ID         | 目的                                                                   |
| -------------- | ----------------------- | ---------------------------------------------------------------------- |
| 契約とテスト   | _CBT_CONTRACTS_LINK_    | 「サービスの品質」の _TARGET_REQUIREMENT_IDS_ の行とテスト・訓練・点検 |
| NFR 全体の入口 | _NFR_INDEX_LINK_        | 他の非機能要件との位置づけ                                             |
| 可用性         | _NFR_AVAILABILITY_LINK_ | RTO/RPO の正本。切り分けと切り戻しの時間が RTO に収まるか確かめる      |
| 受入条件       | _SAC_LINK_              | _TARGET_REQUIREMENT_IDS_ の合否判定                                    |
| 運用方針       | _OPD_LINK_              | _REFERENCE_PURPOSE_                                                    |
| 運用手順       | _OPR_LINK_              | _REFERENCE_PURPOSE_                                                    |
| 判断記録       | _DECISION_RECORD_       | 閾値・測定方法を決めた・見直した判断                                   |
