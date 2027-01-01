---
specdojo:
  id: specdojo:nfr-availability-template
  type: template
  status: ready
  rulebook: specdojo:nfr-availability-rulebook
  frontmatter_template:
    specdojo:
      id: _LOCAL_ID_
      type: requirement
      status: draft
      rulebook: specdojo:nfr-availability-rulebook
      part_of:
        - nfr-index
      based_on: _BASED_ON_
---

# _DELIVERABLE_NAME_

<!-- 役割は Role code で書き、個人名は書かない。決まっていない値には `_UNDECIDED_`、根拠のない仮の値には `_ASSUMPTION_` を付け、決める人と決める時機を添える。 -->

## 1. 概要（対象・目的）

_TODO_: 次の概要を基に、対象業務と、可用性を定める目的を 1〜3 行で記入する: _DELIVERABLE_OVERVIEW_

要件を満たせないと、次の業務影響が出る。

- _BUSINESS_IMPACT_

基準値の厳しさは、これらの業務影響と、次の文書から決める: _CRITERION_BASIS_LINK_

- 障害時に復旧を判断する役割: _RECOVERY_DECIDER_ROLE_

## 2. 適用範囲・除外条件

停止がどの条件で要件の対象になるかを、次の表で定める。

<!-- 停止の原因ごとに行を足す。外部依存は 1 サービスに 1 行とし、SLA を書く。SLA が基準を下回る場合は「未決事項」にも書く。 -->

| 区分                           | 条件                                 | 稼働率の計算での扱い |
| ------------------------------ | ------------------------------------ | -------------------- |
| 対象時間帯                     | _TARGET_HOURS_                       | 対象時間に含める     |
| 対象外の時間帯                 | _EXCLUDED_HOURS_                     | 対象時間に含めない   |
| 計画停止                       | _PLANNED_STOP_HOURS_                 | _COUNTING_RULE_      |
| _EXTERNAL_SERVICE_NAME_ の停止 | _EXTERNAL_SERVICE_SLA_AND_CONDITION_ | _COUNTING_RULE_      |

## 3. 可用性要件一覧

<!-- 1 行に 1 つの指標を置き、要件ごとに行を足す。稼働率・RTO・RPO は必ず置く。基準は数値・単位・比較方向（以上・以内）で書く。基準が未決の要件は、決まるまでの判定のしかたを併記する。「技術前提」には、支える冗長化・バックアップ・監視と、設計文書か判断記録を書く。廃止した要件 ID は再利用しない。 -->

| 要件ID        | 対象範囲            | 指標                | 基準                  | 根拠・業務影響     | 技術前提             |
| ------------- | ------------------- | ------------------- | --------------------- | ------------------ | -------------------- |
| `nfr-avl-001` | _REQUIREMENT_SCOPE_ | 月間稼働率          | _CRITERION_WITH_UNIT_ | _BASIS_AND_IMPACT_ | _TECHNICAL_PREMISES_ |
| `nfr-avl-002` | _REQUIREMENT_SCOPE_ | 目標復旧時間（RTO） | _CRITERION_WITH_UNIT_ | _BASIS_AND_IMPACT_ | _TECHNICAL_PREMISES_ |
| `nfr-avl-003` | _REQUIREMENT_SCOPE_ | 目標復旧時点（RPO） | _CRITERION_WITH_UNIT_ | _BASIS_AND_IMPACT_ | _TECHNICAL_PREMISES_ |

## 4. 測定・検証方法

次の表は、要件ごとの測定方法と判定時期を示す。合否は「可用性要件一覧」の基準で決める。

<!-- 要件 ID ごとに行を足し、基準値は書き写さない。起点と終点は、使う記録と時刻を具体的に書く。受入前に測れない値は、訓練・試験で何を確かめるかも書く。 -->

| 要件ID        | 算出・測定の方法                                                                  | 測定期間             | 判定時期            | 記録先               |
| ------------- | --------------------------------------------------------------------------------- | -------------------- | ------------------- | -------------------- |
| `nfr-avl-001` | 稼働率 =（対象時間 − 停止時間）÷ 対象時間。停止時間の測り方: _MEASUREMENT_METHOD_ | _MEASUREMENT_PERIOD_ | _ASSESSMENT_TIMING_ | _MEASUREMENT_RECORD_ |
| `nfr-avl-002` | 起点（障害の検知）: _RTO_START_POINT_。終点（業務の再開）: _RTO_END_POINT_        | _MEASUREMENT_PERIOD_ | _ASSESSMENT_TIMING_ | _MEASUREMENT_RECORD_ |
| `nfr-avl-003` | 起点（障害の発生時刻）から遡る範囲の確かめ方: _MEASUREMENT_METHOD_                | _MEASUREMENT_PERIOD_ | _ASSESSMENT_TIMING_ | _MEASUREMENT_RECORD_ |

- 基準未達の記録先: _FAILURE_RECORD_DESTINATION_
- 要件・基準を見直す契機: _CRITERION_REVIEW_TRIGGER_

## 5. 関連ドキュメント導線

基準値を変えたときは、次の表の受入条件・契約とテスト・運用手順を見直す。

<!-- 「目的」には要件 ID を入れる。まだ無い文書は、リンクにせずコード表記にする。判断記録は、判断がある場合だけ残す。 -->

| 種別           | ドキュメントID       | 目的                                                       |
| -------------- | -------------------- | ---------------------------------------------------------- |
| 契約とテスト   | _CBT_CONTRACTS_LINK_ | 「サービスの品質」の _TARGET_REQUIREMENT_IDS_ の行とテスト |
| NFR 全体の入口 | _NFR_INDEX_LINK_     | 他の非機能要件との位置づけ                                 |
| 受入条件       | _SAC_LINK_           | _TARGET_REQUIREMENT_IDS_ の合否判定                        |
| 運用方針       | _OPD_LINK_           | _REFERENCE_PURPOSE_                                        |
| 運用手順       | _OPR_LINK_           | _TARGET_REQUIREMENT_IDS_ の復旧の手順                      |
| 判断記録       | _DECISION_RECORD_    | _TARGET_REQUIREMENT_IDS_ の基準値・技術前提の判断          |

## 6. 未決事項

<!-- 決まっていない基準値・外部 SLA・技術前提ごとに行を足す。無い場合は、この章を削除する。決める人と決める時機は「当面の扱い」の文に含め、列を増やさない。 -->

| 論点                            | 当面の扱い         | 決まったときに直す要件ID |
| ------------------------------- | ------------------ | ------------------------ |
| _UNDECIDED_: _UNDECIDED_MATTER_ | _INTERIM_HANDLING_ | _TARGET_REQUIREMENT_IDS_ |
