---
specdojo:
  id: specdojo:nfr-operations-template
  type: template
  status: ready
  rulebook: specdojo:nfr-operations-rulebook
  frontmatter_template:
    specdojo:
      id: _LOCAL_ID_
      type: requirement
      status: draft
      rulebook: specdojo:nfr-operations-rulebook
      part_of:
        - nfr-index
      based_on: _BASED_ON_
---

# _DELIVERABLE_NAME_

<!-- 役割は Role code で書き、個人名は書かない。決まっていない値には `_UNDECIDED_`、根拠のない仮の値には `_ASSUMPTION_` を付け、決める人と決める時機を添える。 -->

## 1. 概要（対象・目的）

_TODO_: 次の概要を基に、運用要件で守る業務と目的を 1〜3 行で記入する: _DELIVERABLE_OVERVIEW_

要件を満たせないと、次の業務影響が出る。

- _BUSINESS_IMPACT_

基準値の厳しさは、これらの業務影響と、次の文書から決める: _CRITERION_BASIS_LINK_

## 2. 適用範囲・体制前提

| 区分       | 内容                          |
| ---------- | ----------------------------- |
| 対象       | _TARGET_SYSTEM_               |
| 対象外     | _OUT_OF_SCOPE_                |
| 監視時間帯 | _MONITORING_HOURS_            |
| 時間外     | _OUT_OF_HOURS_HANDLING_       |
| 体制       | _ON_CALL_ROLES_AND_HEADCOUNT_ |
| 技術前提   | _TECHNICAL_PREMISES_          |

異常は次の段階で届ける。各段の時間を数える起点: _NOTIFICATION_START_POINT_

<!-- 段階ごとに行を足す。手段は「電話」「チャット」のように種類で書き、製品名は書かない。次の段へ上げる条件は、分数で書く。 -->

| 段階 | 契機                   | 通知先          | 手段                 | 次の段へ上げる条件     |
| ---- | ---------------------- | --------------- | -------------------- | ---------------------- |
| 1    | _NOTIFICATION_TRIGGER_ | _NOTIFIED_ROLE_ | _NOTIFICATION_MEANS_ | _ESCALATION_CONDITION_ |
| 2    | _NOTIFICATION_TRIGGER_ | _NOTIFIED_ROLE_ | _NOTIFICATION_MEANS_ | _ESCALATION_CONDITION_ |

## 3. 運用要件一覧

<!-- 1 行に 1 つの指標を置き、要件ごとに行を足す。4 つの領域をすべて扱い、扱わない領域は行を削除して「適用範囲・体制前提」の「対象外」に理由を書く。基準は数値・単位・比較方向・集計期間で書き、割合は分母が 0 の期間の扱いを「備考」に書く。基準が未決の要件は、決まるまでの判定のしかたを「備考」に書く。監視製品や手順の全文は書かない。廃止した要件 ID は再利用しない。 -->

| 要件ID        | 領域         | 内容                  | 指標             | 基準                    | 備考                |
| ------------- | ------------ | --------------------- | ---------------- | ----------------------- | ------------------- |
| `nfr-ops-001` | 監視         | _REQUIREMENT_CONTENT_ | _INDICATOR_NAME_ | _CRITERION_WITH_PERIOD_ | _REQUIREMENT_NOTES_ |
| `nfr-ops-002` | バックアップ | _REQUIREMENT_CONTENT_ | _INDICATOR_NAME_ | _CRITERION_WITH_PERIOD_ | _REQUIREMENT_NOTES_ |
| `nfr-ops-003` | 手順         | _REQUIREMENT_CONTENT_ | _INDICATOR_NAME_ | _CRITERION_WITH_PERIOD_ | _REQUIREMENT_NOTES_ |
| `nfr-ops-004` | 体制         | _REQUIREMENT_CONTENT_ | _INDICATOR_NAME_ | _CRITERION_WITH_PERIOD_ | _REQUIREMENT_NOTES_ |

## 4. 測定・検証方法

次の表は、要件ごとの測定方法・判定時期・判定者と、未達のときの扱いを示す。合否は「運用要件一覧」の基準で決める。

<!-- 要件 ID ごとに行を足し、基準値は書き写さない。測定方法には、使う記録と、時間の起点・終点を書く。判定者は人の Role code とし、agent は書かない。 -->

| 要件ID        | 測定方法             | 判定時期            | 判定者          | 未達のときの扱い   |
| ------------- | -------------------- | ------------------- | --------------- | ------------------ |
| `nfr-ops-001` | _MEASUREMENT_METHOD_ | _ASSESSMENT_TIMING_ | _ASSESSOR_ROLE_ | _FAILURE_HANDLING_ |
| `nfr-ops-002` | _MEASUREMENT_METHOD_ | _ASSESSMENT_TIMING_ | _ASSESSOR_ROLE_ | _FAILURE_HANDLING_ |
| `nfr-ops-003` | _MEASUREMENT_METHOD_ | _ASSESSMENT_TIMING_ | _ASSESSOR_ROLE_ | _FAILURE_HANDLING_ |
| `nfr-ops-004` | _MEASUREMENT_METHOD_ | _ASSESSMENT_TIMING_ | _ASSESSOR_ROLE_ | _FAILURE_HANDLING_ |

- 基準未達の記録先: _FAILURE_RECORD_DESTINATION_
- 要件・基準を見直す契機: _CRITERION_REVIEW_TRIGGER_

是正するか基準値を見直すかは判定者が決め、基準値を見直す場合は登録簿の `decision` の項目に判断を残す。

## 5. 関連ドキュメント導線

基準値を変えたときは、次の表の受入条件・契約とテスト・運用方針・運用手順を見直す。

<!-- 「目的」には要件 ID を入れる。まだ無い文書は、リンクにせずコード表記にする。運用方針・運用手順は、文書ごとに行を足す。 -->

| 種別           | ドキュメントID       | 目的                                                                   |
| -------------- | -------------------- | ---------------------------------------------------------------------- |
| 契約とテスト   | _CBT_CONTRACTS_LINK_ | 「サービスの品質」の _TARGET_REQUIREMENT_IDS_ の行とテスト・訓練・点検 |
| NFR 全体の入口 | _NFR_INDEX_LINK_     | 他の非機能要件との位置づけ                                             |
| 受入条件       | _SAC_LINK_           | _TARGET_REQUIREMENT_IDS_ の合否判定                                    |
| 運用方針       | _OPD_LINK_           | _TARGET_REQUIREMENT_IDS_ を満たす方式                                  |
| 運用手順       | _OPR_LINK_           | _TARGET_REQUIREMENT_IDS_ の実行手順                                    |
| 判断記録       | _DECISION_RECORD_    | _TARGET_REQUIREMENT_IDS_ の基準値・対象外の判断                        |
