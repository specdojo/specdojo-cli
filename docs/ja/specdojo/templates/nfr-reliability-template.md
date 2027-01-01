---
specdojo:
  id: specdojo:nfr-reliability-template
  type: template
  status: ready
  rulebook: specdojo:nfr-reliability-rulebook
  frontmatter_template:
    specdojo:
      id: _LOCAL_ID_
      type: requirement
      status: draft
      rulebook: specdojo:nfr-reliability-rulebook
      part_of:
        - nfr-index
      based_on: _BASED_ON_
---

# _DELIVERABLE_NAME_

<!-- 役割は Role code で書き、個人名は書かない。決まっていない値には `_UNDECIDED_`、根拠のない仮の値には `_ASSUMPTION_` を付け、決める人と決める時機を添える。 -->

## 1. 概要（対象・目的）

_TODO_: 次の概要を基に、対象業務と、信頼性を定める目的を 1〜3 行で記入する: _DELIVERABLE_OVERVIEW_

要件を満たせないと、次の業務影響が出る。

- _BUSINESS_IMPACT_

基準値の厳しさは、これらの業務影響と、次の文書から決める: _CRITERION_BASIS_LINK_

停止をどこまで許すか、いつまでに復旧するかは `nfr-availability` で、残った記録の欠落・重複は `nfr-integrity` で定め、本書では扱わない。

## 2. 適用範囲・前提条件

要件の対象と除外を、次の表で定める。

<!-- 数え方が変わる条件ごとに行を足す。割合の指標の分子と分母は、この表から決まるようにする。 -->

| 区分               | 条件                                  | 障害率・成功率の集計での扱い        |
| ------------------ | ------------------------------------- | ----------------------------------- |
| 対象処理           | _TARGET_PROCESSING_                   | 分母に含める                        |
| 対象外の処理       | _EXCLUDED_PROCESSING_                 | 含めない。_EXCLUSION_REASON_        |
| 対象時間帯         | _TARGET_HOURS_                        | 含める                              |
| 計画停止中         | _PLANNED_STOP_HOURS_                  | 含めない                            |
| システム停止中     | `nfr-availability` で停止と数える時間 | 含めない。`nfr-availability` で扱う |
| 利用者の操作取消し | _USER_CANCELLATION_CONDITION_         | _COUNTING_RULE_                     |

- 技術前提: _TECHNICAL_PREMISES_

## 3. 信頼性要件一覧

<!-- 1 行に 1 つの指標を置き、要件ごとに行を足す。割合は「分子 ÷ 分母（集計期間）」の式で書き、分母が 0 の期間の扱いを「備考」に書く。基準は数値・単位・比較方向で書く。再試行の回数などの設定値は書かない。基準が未決の要件は、決まるまでの判定のしかたを「備考」に書く。廃止した要件 ID は再利用しない。 -->

| 要件ID        | 内容                  | 指標                    | 基準                  | 備考                |
| ------------- | --------------------- | ----------------------- | --------------------- | ------------------- |
| `nfr-rel-001` | _REQUIREMENT_CONTENT_ | _INDICATOR_AND_FORMULA_ | _CRITERION_WITH_UNIT_ | _REQUIREMENT_NOTES_ |

## 4. 測定・検証方法

次の表は、要件ごとの測定方法・判定時期・判定する役割と、検証先を示す。合否は「信頼性要件一覧」の基準で決める。

<!-- 要件 ID ごとに行を足し、基準値は書き写さない。「方法」は監視・テスト・レビューから選び、少なくとも 1 件はテストにする。判定者は人の Role code とし、agent は書かない。 -->

| 要件ID        | 方法                | 測定のしかた         | 判定時期            | 判定する Role code | 検証先                     |
| ------------- | ------------------- | -------------------- | ------------------- | ------------------ | -------------------------- |
| `nfr-rel-001` | _VERIFICATION_TYPE_ | _MEASUREMENT_METHOD_ | _ASSESSMENT_TIMING_ | _ASSESSOR_ROLE_    | _VERIFICATION_DESTINATION_ |

- 基準未達・重大障害の記録先: _FAILURE_RECORD_DESTINATION_
- 要件・基準を見直す契機: _CRITERION_REVIEW_TRIGGER_

## 5. 関連ドキュメント導線

基準値を変えたときは、次の表の受入条件・契約とテスト・運用方針・運用手順を見直す。

<!-- 「目的」には要件 ID を入れる。まだ無い文書は、リンクにせずコード表記にする。受入条件は設ける場合、判断記録は判断がある場合だけ残す。 -->

| 種別           | ドキュメントID          | 目的                                                       |
| -------------- | ----------------------- | ---------------------------------------------------------- |
| 契約とテスト   | _CBT_CONTRACTS_LINK_    | 「サービスの品質」の _TARGET_REQUIREMENT_IDS_ の行とテスト |
| NFR 全体の入口 | _NFR_INDEX_LINK_        | 他の非機能要件との位置づけ                                 |
| 可用性         | _NFR_AVAILABILITY_LINK_ | 停止許容・RTO/RPO。自動回復で扱えない障害の復旧目標        |
| 完全性         | _NFR_INTEGRITY_LINK_    | 残った記録の欠落・重複                                     |
| 受入条件       | _SAC_LINK_              | _TARGET_REQUIREMENT_IDS_ の合否判定                        |
| 運用方針       | _OPD_LINK_              | _REFERENCE_PURPOSE_                                        |
| 運用手順       | _OPR_LINK_              | _REFERENCE_PURPOSE_                                        |
| 判断記録       | _DECISION_RECORD_       | _TARGET_REQUIREMENT_IDS_ の基準値・除外条件の判断          |
