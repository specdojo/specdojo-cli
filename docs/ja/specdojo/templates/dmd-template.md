---
specdojo:
  id: specdojo:dmd-template
  type: template
  status: draft
  rulebook: specdojo:dmd-rulebook
  frontmatter_template:
    specdojo:
      id: _LOCAL_ID_
      type: data
      status: draft
      rulebook: specdojo:dmd-rulebook
      part_of: []
      based_on: _BASED_ON_
      supersedes: []
---

# _DELIVERABLE_NAME_

## 1. 概要（_TERM_）

_TODO_: 対象データの内容と移行範囲を 1〜3 行で記入する。前提（移行方式、移行期間、上位の成功条件）は参照で示す。

## 2. 対象データ詳細（テーブル/期間/抽出条件/概算件数）

_TODO_: 抽出方式の扱いが入口の共通方針とどう対応するかを記入する。

| 対象            | 期間/抽出条件          | 方式（フル/増分） | 増分基準（カラム/キー/基準時刻） | 概算件数          | 備考   |
| --------------- | ---------------------- | ----------------- | -------------------------------- | ----------------- | ------ |
| _SOURCE_OBJECT_ | _PERIOD_AND_CONDITION_ | _FULL_OR_DELTA_   | _DELTA_KEY_                      | _COUNT_AND_BASIS_ | _NOTE_ |

<!-- 件数・増分基準が未確定なら推測値を書かず、_UNDECIDED_ と決める人・時期を書く。手入力の移行で当てはまらない欄は「なし」と理由を書く。 -->

## 3. データマッピング

_TODO_: 1 対多・多対 1 の関係、主キー・参照整合の扱い（維持/再採番/変換テーブル）、投入順序の前提を記入する。

| 旧データ      | 新データ      | 変換/補足            |
| ------------- | ------------- | -------------------- |
| _SOURCE_ITEM_ | _TARGET_ITEM_ | _CONVERSION_OR_NOTE_ |

## 4. 変換ルール

<!-- 規則ごとに、対象項目・規則・根拠（参照表・仕様 ID）を書く。 -->

- _CONVERSION_RULE_

## 5. 除外ルール

| 除外条件              | 理由               | 業務への影響             |
| --------------------- | ------------------ | ------------------------ |
| _EXCLUSION_CONDITION_ | _EXCLUSION_REASON_ | _IMPACT_AND_ALTERNATIVE_ |

_TODO_: 除外した記録の控え方（件数・理由・行の特定）を記入する。

## 6. 移行手順（手動/バッチ/ツール）

| 手順      | 内容           | 入力         | 出力          | 実行単位（ジョブ/コマンド） | 備考   |
| --------- | -------------- | ------------ | ------------- | --------------------------- | ------ |
| _STEP_NO_ | _STEP_CONTENT_ | _STEP_INPUT_ | _STEP_OUTPUT_ | _STEP_UNIT_                 | _NOTE_ |

<!-- 備考に、手順を始める条件と、進めないときの扱いを書く。手入力の手順は、実行単位に「手動」と行う人・時期を書く。 -->

## 7. 性能/所要時間見積

| 手順               | 算出の前提       | 見積       | 行う時点 |
| ------------------ | ---------------- | ---------- | -------- |
| _STEP_NO_AND_NAME_ | _ESTIMATE_BASIS_ | _DURATION_ | _TIMING_ |

_TODO_: 目標時間、ボトルネックの暫定対策を記入する。未確定の値は `_UNDECIDED_` とする。

## 8. ログ/再実行性

| 項目         | 方針                  |
| ------------ | --------------------- |
| 識別キー     | _RUN_ID_POLICY_       |
| ログ保存先   | _LOG_LOCATION_        |
| 冪等性方式   | _IDEMPOTENCY_METHOD_  |
| 再実行可否   | _RERUN_CONDITION_     |
| データ無効化 | _INVALIDATION_METHOD_ |

## 9. 検証方法（件数照合/サンプル照合/重要値）

_TODO_: 合否を決める人と、合格基準の合意の記録先を記入する。検証計画を作らない場合は、照合を行う時点と人、合わないときに戻る手順も記入する。

| 検証種別     | 検証項目     | 方法           | 合格基準（差分0 / 許容差ε） | 証跡                |
| ------------ | ------------ | -------------- | --------------------------- | ------------------- |
| _CHECK_KIND_ | _CHECK_ITEM_ | _CHECK_METHOD_ | _CRITERIA_AND_REASON_       | _EVIDENCE_LOCATION_ |

<!-- 証跡は保管場所の参照に留め、実レコードの値・個人情報・接続情報は載せない。 -->

## 10. 関連ドキュメント

<!-- `dmd-index` や検証計画を作らない場合は、作らないことと理由を書く。 -->

- `dmd-index`: _INDEX_ROLE_
- _RELATED_DOC_: _RELATION_
