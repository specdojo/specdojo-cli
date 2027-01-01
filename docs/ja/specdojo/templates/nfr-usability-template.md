---
specdojo:
  id: specdojo:nfr-usability-template
  type: template
  status: ready
  rulebook: specdojo:nfr-usability-rulebook
  frontmatter_template:
    specdojo:
      id: _LOCAL_ID_
      type: requirement
      status: draft
      rulebook: specdojo:nfr-usability-rulebook
      part_of:
        - nfr-index
      based_on: _BASED_ON_
---

# _DELIVERABLE_NAME_

<!-- 役割は Role code で書き、個人名は書かない。決まっていない値には `_UNDECIDED_`、根拠のない仮の値には `_ASSUMPTION_` を付け、決める人と決める時機を添える。 -->

## 1. 概要（対象・目的）

_TODO_: 次の概要を基に、誰のどの業務の操作で、何（迷い・誤操作・習熟の遅れ）を防ぐかを 2〜3 文で記入する: _DELIVERABLE_OVERVIEW_

要件を満たせないと、次の業務影響が出る。

- _BUSINESS_IMPACT_

基準値の厳しさは、これらの業務影響と、次の文書から決める: _CRITERION_BASIS_LINK_

## 2. 適用範囲・利用者前提

次の表は、対象と対象外の業務・画面を示す。

<!-- 業務ごとに行を足す。対象外の行には、理由も書く。 -->

| 区分   | 業務            | 画面                        |
| ------ | --------------- | --------------------------- |
| 対象   | _BUSINESS_TASK_ | _SCREEN_SPECIFICATION_LINK_ |
| 対象外 | _BUSINESS_TASK_ | _EXCLUSION_REASON_          |

被験者は次の利用者属性で選ぶ。

<!-- 基準が変わる利用者区分ごとに行を足す。「該当する担当」は役割で書く。 -->

| 利用者区分      | 該当する担当 | 業務知識             | システム経験        | 利用頻度          |
| --------------- | ------------ | -------------------- | ------------------- | ----------------- |
| _USER_CATEGORY_ | _USER_ROLE_  | _BUSINESS_KNOWLEDGE_ | _SYSTEM_EXPERIENCE_ | _USAGE_FREQUENCY_ |

- 利用環境（端末・場所・姿勢）: _USAGE_ENVIRONMENT_

## 3. 操作性要件一覧

<!-- 1 行に 1 つの指標を置き、要件ごとに行を足す。率の指標は「分子 ÷ 分母」の式で書き、分母が操作・タスク・利用者のどれかが分かるようにする。基準は数値と単位、または `100%` で書く。「備考」には、対象の利用者区分と操作を書く。基準が未決の要件は、決まるまでの判定のしかたも「備考」に書く。廃止した要件 ID は再利用しない。 -->

| 要件ID        | 内容                  | 指標                    | 基準                  | 備考                          |
| ------------- | --------------------- | ----------------------- | --------------------- | ----------------------------- |
| `nfr-usb-001` | _REQUIREMENT_CONTENT_ | _INDICATOR_AND_FORMULA_ | _CRITERION_WITH_UNIT_ | _TARGET_USERS_AND_OPERATIONS_ |

## 4. 測定・検証方法

次の表は、要件ごとの測定方法・判定タイミング・判定者を示す。合否は「操作性要件一覧」の基準で決める。

<!-- 要件 ID ごとに行を足し、基準値は書き写さない。測定方法は、ユーザビリティテスト・操作ログ集計・レビューから選び、被験者の区分・人数・1 人の試行回数と、何人・何回が満たせば合格かを書く。判定者は人の Role code とし、agent は書かない。 -->

| 要件ID        | 測定方法                          | 判定タイミング      | 判定者          |
| ------------- | --------------------------------- | ------------------- | --------------- |
| `nfr-usb-001` | _MEASUREMENT_METHOD_AND_SUBJECTS_ | _ASSESSMENT_TIMING_ | _ASSESSOR_ROLE_ |

- 基準未達の記録先: _FAILURE_RECORD_DESTINATION_
- 要件・基準を見直す契機: _CRITERION_REVIEW_TRIGGER_

## 5. 関連ドキュメント導線

基準値を変えたときは、次の表の受入条件・契約とテストを見直す。画面の操作やエラー表示を変えたときは、関係する要件を測り直す。

<!-- 「目的」には要件 ID を入れる。まだ無い文書は、リンクにせずコード表記にする。画面仕様は、画面ごとに行を足す。判断記録は、判断がある場合だけ残す。 -->

| 種別           | ドキュメントID       | 目的                                                       |
| -------------- | -------------------- | ---------------------------------------------------------- |
| 契約とテスト   | _CBT_CONTRACTS_LINK_ | 「サービスの品質」の _TARGET_REQUIREMENT_IDS_ の行とテスト |
| NFR 全体の入口 | _NFR_INDEX_LINK_     | 他の非機能要件との位置づけ                                 |
| 受入条件       | _SAC_LINK_           | _TARGET_REQUIREMENT_IDS_ の合否判定                        |
| 画面仕様       | _UIS_LINK_           | 対象画面の操作手順とエラー表示の正本                       |
| 判断記録       | _DECISION_RECORD_    | _TARGET_REQUIREMENT_IDS_ の基準値の判断                    |
