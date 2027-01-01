---
specdojo:
  id: specdojo:nfr-security-safety-template
  type: template
  status: ready
  rulebook: specdojo:nfr-security-safety-rulebook
  frontmatter_template:
    specdojo:
      id: _LOCAL_ID_
      type: requirement
      status: draft
      rulebook: specdojo:nfr-security-safety-rulebook
      part_of:
        - nfr-index
      based_on: _BASED_ON_
---

# _DELIVERABLE_NAME_

<!-- 役割は Role code で書き、個人名は書かない。決まっていない値には `_UNDECIDED_`、根拠のない仮の値には `_ASSUMPTION_` を付け、決める人と決める時機を添える。 -->

## 1. 概要（対象・目的）

_TODO_: 次の概要を基に、どの情報・操作を、どの事象（漏えい・改ざん・不正操作）から守るかを 2〜3 文で記入する: _DELIVERABLE_OVERVIEW_

要件を満たせないと、次の業務影響が出る。

- _BUSINESS_IMPACT_

基準値の厳しさは、これらの業務影響と、次の文書から決める: _CRITERION_BASIS_LINK_

## 2. 適用範囲・脅威前提

| 項目     | 内容                     |
| -------- | ------------------------ |
| 想定脅威 | _ASSUMED_THREATS_        |
| 対象境界 | _TARGET_BOUNDARY_        |
| 適用規制 | _APPLICABLE_REGULATIONS_ |
| 対象外   | _OUT_OF_SCOPE_           |

「機密性・安全性要件一覧」の権限外の操作は、次の表の「許可しない操作」を指す。

<!-- 利用者区分・運用者・外部システムごとに行を足す。「許可しない操作」は必ず書く。 -->

| 主体             | 許可する操作           | 許可しない操作          |
| ---------------- | ---------------------- | ----------------------- |
| _ACCESS_SUBJECT_ | _PERMITTED_OPERATIONS_ | _PROHIBITED_OPERATIONS_ |

## 3. 機密性・安全性要件一覧

<!-- 1 行に 1 つの指標を置き、要件ごとに行を足す。認証・認可・情報保護・監査は行を分け、「備考」の先頭に区分を書く。割合の指標は、母数（対象・期限）と、対象が 0 件の期間の扱いを「備考」に書く。基準は件数・割合・期限で書く。基準が未決の要件は、決まるまでの判定のしかたを「備考」に書く。廃止した要件 ID は再利用しない。 -->

| 要件ID        | 内容                  | 指標             | 基準                  | 備考                          |
| ------------- | --------------------- | ---------------- | --------------------- | ----------------------------- |
| `nfr-sec-001` | _REQUIREMENT_CONTENT_ | _INDICATOR_NAME_ | _CRITERION_WITH_UNIT_ | 認証。_REQUIREMENT_NOTES_     |
| `nfr-sec-002` | _REQUIREMENT_CONTENT_ | _INDICATOR_NAME_ | _CRITERION_WITH_UNIT_ | 認可。_REQUIREMENT_NOTES_     |
| `nfr-sec-003` | _REQUIREMENT_CONTENT_ | _INDICATOR_NAME_ | _CRITERION_WITH_UNIT_ | 情報保護。_REQUIREMENT_NOTES_ |
| `nfr-sec-004` | _REQUIREMENT_CONTENT_ | _INDICATOR_NAME_ | _CRITERION_WITH_UNIT_ | 監査。_REQUIREMENT_NOTES_     |

## 4. 測定・検証方法

次の表は、要件ごとの測定方法・判定時期と、結果を記録する検証先を示す。合否は「機密性・安全性要件一覧」の基準で決める。

<!-- 要件 ID ごとに行を足し、基準値は書き写さない。検証先は、`cbt-contracts` の該当行のテスト結果、受入条件の判定記録、運用手順の点検記録から選ぶ。確認を担う役割は検証先で決め、ここには書かない。例外がある要件は、例外の間に何で確かめるかも書く。 -->

| 要件ID        | 測定方法             | 判定時期            | 検証先                     |
| ------------- | -------------------- | ------------------- | -------------------------- |
| `nfr-sec-001` | _MEASUREMENT_METHOD_ | _ASSESSMENT_TIMING_ | _VERIFICATION_DESTINATION_ |
| `nfr-sec-002` | _MEASUREMENT_METHOD_ | _ASSESSMENT_TIMING_ | _VERIFICATION_DESTINATION_ |
| `nfr-sec-003` | _MEASUREMENT_METHOD_ | _ASSESSMENT_TIMING_ | _VERIFICATION_DESTINATION_ |
| `nfr-sec-004` | _MEASUREMENT_METHOD_ | _ASSESSMENT_TIMING_ | _VERIFICATION_DESTINATION_ |

- 基準未達の記録先: _FAILURE_RECORD_DESTINATION_
- 要件・基準を見直す契機: _CRITERION_REVIEW_TRIGGER_

## 5. 例外運用

期限を過ぎた例外は、要件を満たしていないものとして扱う。

<!-- 例外ごとに行を足す。例外が無い場合は「なし」と書き、上の文と表を削除する。「期限」は日付で書く。「承認者」は、例外を認める業務上の権限者とする。 -->

| 例外ID           | 対象要件                | 理由               | 代替統制               | 期限                 | 承認者                    |
| ---------------- | ----------------------- | ------------------ | ---------------------- | -------------------- | ------------------------- |
| `nfr-sec-ex-001` | _TARGET_REQUIREMENT_ID_ | _EXCEPTION_REASON_ | _COMPENSATING_CONTROL_ | _EXCEPTION_DEADLINE_ | _EXCEPTION_APPROVER_ROLE_ |

## 6. 関連ドキュメント導線

基準値を変えたときは、次の表の受入条件・契約とテスト・運用方針・運用手順を見直す。

<!-- 「目的」には要件 ID を入れる。まだ無い文書は、リンクにせずコード表記にする。セキュリティ方針と判断記録は、ある場合だけ残す。 -->

| 種別             | ドキュメントID         | 目的                                                       |
| ---------------- | ---------------------- | ---------------------------------------------------------- |
| 契約とテスト     | _CBT_CONTRACTS_LINK_   | 「サービスの品質」の _TARGET_REQUIREMENT_IDS_ の行とテスト |
| NFR 全体の入口   | _NFR_INDEX_LINK_       | 他の非機能要件との位置づけ                                 |
| セキュリティ方針 | _SECURITY_POLICY_LINK_ | _REFERENCE_PURPOSE_                                        |
| 受入条件         | _SAC_LINK_             | _TARGET_REQUIREMENT_IDS_ の合否判定                        |
| 運用方針         | _OPD_LINK_             | _REFERENCE_PURPOSE_                                        |
| 運用手順         | _OPR_LINK_             | _TARGET_REQUIREMENT_IDS_ の点検と記録の手順                |
| 判断記録         | _DECISION_RECORD_      | _TARGET_REQUIREMENT_IDS_ の基準値の判断                    |
