---
specdojo:
  id: specdojo:nfr-integrity-template
  type: template
  status: ready
  rulebook: specdojo:nfr-integrity-rulebook
  frontmatter_template:
    specdojo:
      id: _LOCAL_ID_
      type: requirement
      status: draft
      rulebook: specdojo:nfr-integrity-rulebook
      part_of:
        - nfr-index
      based_on: _BASED_ON_
---

# _DELIVERABLE_NAME_

<!-- 役割は Role code で書き、個人名は書かない。決まっていない値には `_UNDECIDED_`、根拠のない仮の値には `_ASSUMPTION_` を付け、決める人と決める時機を添える。 -->

## 1. 概要（対象・目的）

_TODO_: 次の概要を基に、正確性を担保する業務データと目的を 1〜3 行で記入する: _DELIVERABLE_OVERVIEW_

- 重要記録を選んだ基準: _IMPORTANT_RECORD_SELECTION_CRITERION_

要件を満たせないと、次の業務影響が出る。

<!-- 重要記録ごとに行を足す。どの行にも、対応する要件を 1 つ以上置く。 -->

| 対象                    | 完全性が損なわれたときの業務影響 | 対応する要件             |
| ----------------------- | -------------------------------- | ------------------------ |
| _IMPORTANT_RECORD_NAME_ | _BUSINESS_IMPACT_                | _TARGET_REQUIREMENT_IDS_ |

## 2. 適用範囲・前提条件

- 対象データ: _TARGET_DATA_
- 除外条件: _EXCLUSION_CONDITIONS_
- 監査証跡に残す項目: _AUDIT_TRAIL_ITEMS_
- 監査証跡の保持期間と根拠: _RETENTION_PERIOD_AND_BASIS_

認証・認可とアクセスの監査は `nfr-security-safety` に定め、本書は記録の変更が漏れなく履歴に残ることと、履歴を経ない変更を検知できることを定める。

次の表は、一致を保つデータの組（整合性境界）を示す。

<!-- データの組ごとに行を足す。何と何が、どの単位（商品ごと、顧客ごとなど）で一致するかを書く。 -->

| 整合性境界                    | 一致させる内容     |
| ----------------------------- | ------------------ |
| _DATA_NAME_A_ ↔ _DATA_NAME_B_ | _CONSISTENCY_RULE_ |

## 3. 完全性要件一覧

<!-- 1 行に 1 つの指標を置き、要件ごとに行を足す。整合性・監査証跡・改ざんの検知の 3 行は必ず残す。割合は分子と分母を「備考」に定義し、分母が 0 の期間の扱いも書く。基準は数値・単位・集計期間で書き、署名の方式などの実装手段は書かない。基準が未決の要件は、決まるまでの判定のしかたを「備考」に書く。廃止した要件 ID は再利用しない。 -->

| 要件ID        | 内容                  | 指標               | 基準                    | 備考                |
| ------------- | --------------------- | ------------------ | ----------------------- | ------------------- |
| `nfr-int-001` | _REQUIREMENT_CONTENT_ | 整合性違反件数     | _CRITERION_WITH_PERIOD_ | _REQUIREMENT_NOTES_ |
| `nfr-int-002` | _REQUIREMENT_CONTENT_ | 監査証跡欠落率     | _CRITERION_WITH_PERIOD_ | _REQUIREMENT_NOTES_ |
| `nfr-int-003` | _REQUIREMENT_CONTENT_ | 改ざん検知漏れ件数 | _CRITERION_WITH_PERIOD_ | _REQUIREMENT_NOTES_ |

## 4. 測定・検証方法

_TODO_: 整合性チェックで照合する記録と、照合する範囲（当日分か、過去の全件か）を記入する。

次の表は、要件ごとの測定手段・判定のタイミングと、満たせば合格とする条件を示す。基準値は「完全性要件一覧」に従う。

<!-- 要件 ID ごとに行を足す。測定手段は、整合性チェック・監査レビュー・試験から選ぶ。改ざんの検知は、少なくとも 1 件を試験で判定し、`cbt-contracts` の行を示す。判定者は人の Role code とし、職種名や agent は書かない。 -->

| 要件ID        | 測定手段             | 判定のタイミング    | 合否条件         | 判定する Role code |
| ------------- | -------------------- | ------------------- | ---------------- | ------------------ |
| `nfr-int-001` | _MEASUREMENT_METHOD_ | _ASSESSMENT_TIMING_ | _PASS_CONDITION_ | _ASSESSOR_ROLE_    |
| `nfr-int-002` | _MEASUREMENT_METHOD_ | _ASSESSMENT_TIMING_ | _PASS_CONDITION_ | _ASSESSOR_ROLE_    |
| `nfr-int-003` | _MEASUREMENT_METHOD_ | _ASSESSMENT_TIMING_ | _PASS_CONDITION_ | _ASSESSOR_ROLE_    |

- 基準未達・改ざんの疑いの記録先: _FAILURE_RECORD_DESTINATION_
- 要件・基準を見直す契機: _CRITERION_REVIEW_TRIGGER_

## 5. 関連ドキュメント導線

基準値を変えたときは、次の表の契約とテスト・受入条件・運用方針・運用手順を見直す。

<!-- 「確かめる内容」には要件 ID を入れる。まだ無い文書は、リンクにせずコード表記にする。受入条件は設ける場合、判断記録は判断がある場合だけ残す。 -->

| 文書                                       | 確かめる内容                                               | 必須・任意 |
| ------------------------------------------ | ---------------------------------------------------------- | ---------- |
| 契約とテスト: _CBT_CONTRACTS_LINK_         | 「サービスの品質」の _TARGET_REQUIREMENT_IDS_ の行とテスト | 必須       |
| NFR 全体の入口: _NFR_INDEX_LINK_           | 他の非機能要件との位置づけ                                 | 必須       |
| 機密性・安全性: _NFR_SECURITY_SAFETY_LINK_ | 記録を操作できる人の制限と、アクセスの監査                 | 必須       |
| 受入条件: _SAC_LINK_                       | _TARGET_REQUIREMENT_IDS_ の合否判定                        | 必須       |
| 運用方針・運用手順: _OPD_AND_OPR_LINKS_    | 整合性チェックの実行と、監査証跡の保管                     | 必須       |
| 判断記録: _DECISION_RECORD_                | _TARGET_REQUIREMENT_IDS_ の基準値・除外条件の判断          | 任意       |
