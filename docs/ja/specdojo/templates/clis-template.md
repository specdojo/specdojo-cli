---
specdojo:
  id: specdojo:clis-template
  type: template
  status: draft
  rulebook: specdojo:clis-rulebook
  frontmatter_template:
    specdojo:
      id: _PROJECT_ID_:_LOCAL_ID_
      type: ui
      status: draft
      rulebook: specdojo:clis-rulebook
      based_on: _BASED_ON_
---

# _DELIVERABLE_NAME_

<!-- H1 は、コマンド名だけでなく対象の機能領域が分かる名前にする。所属する索引がある場合だけ、Frontmatter に `part_of` を足す。 -->

## 1. 概要

_TODO_: 次の概要を基に、コマンド群で達成する結果と対象範囲、次へ引き継ぐものを 1〜2 文で記入する。内部の処理は書かない: _DELIVERABLE_OVERVIEW_

## 2. 利用目的と対象ユーザー

次の表は、対象者ごとに本 CLI で解決する課題と、本書で確認・合意する内容を示す。

<!-- 対象者ごとに行を足す。自動実行がある場合は、設定・監視する人も行にする。 -->

| 対象者      | 解決する課題・達成する結果 | 確認・合意する内容           |
| ----------- | -------------------------- | ---------------------------- |
| _USER_ROLE_ | _USER_ISSUE_AND_RESULT_    | _REVIEW_AND_AGREEMENT_ITEMS_ |

対象外の操作と引き渡し先: _OUT_OF_SCOPE_OPERATIONS_AND_HANDOVER_

## 3. 操作の流れ

開始条件: _START_CONDITION_

<!-- 手順は操作の数に合わせて増減する。分岐は、選ぶ条件が分かるように書く。 -->

1. _FIRST_OPERATION_NAME_: _FIRST_OPERATION_AND_CHECK_
2. _NEXT_OPERATION_NAME_: _NEXT_OPERATION_AND_BRANCH_CONDITION_
3. _FINAL_OPERATION_NAME_: _COMPLETION_CHECK_RESULT_

中断と再開: _KEPT_RESULTS_AND_RESUMPTION_POINT_

<!-- 同じ試行の再開と、新規のやり直しを区別して書く。 -->

## 4. 操作とコマンド参照

次の表は、操作ごとの対象コマンドと正本リファレンスの対応を示す。

<!-- 構文・引数・既定値は写さず、正本の小節へ案内する。まだ無い文書は、リンクにせずコード表記にする。 -->

| 操作             | 対象コマンド   | 正本リファレンス    |
| ---------------- | -------------- | ------------------- |
| _OPERATION_NAME_ | _COMMAND_NAME_ | _COMMAND_REFERENCE_ |

## 5. 入力と出力の要点

<!-- API への送信と外部コマンドの起動は出力に、応答と実行結果は入力に書く。独立した正本が要らない表示・対話は、正本の参照に「本書」と書く。 -->

### 5.1. 入力情報

次の表は、コマンドごとの入力と、入力がない・壊れている・届かないときの扱いを示す。

<!-- ファイル、標準入力、対話、環境変数、API の応答、外部コマンドの実行結果を確認する。失敗時の扱いは、停止・代替・再入力・警告継続を区別し、エラーの章の事象名でつなげる。 -->

| コマンド       | 種類         | 対象           | 役割         | 正本の参照              | ない／壊れている／届かないときの扱い    |
| -------------- | ------------ | -------------- | ------------ | ----------------------- | --------------------------------------- |
| _COMMAND_NAME_ | _INPUT_TYPE_ | _INPUT_TARGET_ | _INPUT_ROLE_ | _INPUT_SOURCE_OF_TRUTH_ | _INPUT_FAILURE_HANDLING_AND_EVENT_NAME_ |

### 5.2. 出力情報

次の表は、コマンドごとの出力とその役割を示す。

<!-- 標準出力、標準エラー、ファイルの作成・更新、外部への送信・起動を確認する。 -->

| コマンド       | 種類          | 対象            | 役割          | 正本の参照               |
| -------------- | ------------- | --------------- | ------------- | ------------------------ |
| _COMMAND_NAME_ | _OUTPUT_TYPE_ | _OUTPUT_TARGET_ | _OUTPUT_ROLE_ | _OUTPUT_SOURCE_OF_TRUTH_ |

## 6. 終了コードとエラー表示・利用者の次の手

### 6.1. 終了時の判断

終了コードの値の正本: _EXIT_CODE_REFERENCE_

次の表は、終了コードごとの区分と利用者が確認する結果を示す。

| 終了コード  | 区分            | 利用者が確認する結果 |
| ----------- | --------------- | -------------------- |
| _EXIT_CODE_ | _EXIT_CATEGORY_ | _RESULT_TO_CHECK_    |

### 6.2. 代表的な表示と利用者の次の手

次の表は、代表的な事象ごとの表示と、利用者の次の手・回復の確認を示す。

<!-- 正常・警告・異常のそれぞれに行を足し、対象なし・スキップ、入力の失敗、認証の失敗、外部処理の結果不明も扱う。再実行で二重処理や成果の消失が起こり得る場合は、再実行の前に確認する状態を書く。 -->

| 事象・条件      | 終了コード  | 表示要点         | 利用者の次の手・回復の確認       |
| --------------- | ----------- | ---------------- | -------------------------------- |
| _SUCCESS_EVENT_ | _EXIT_CODE_ | _DISPLAY_POINTS_ | _NEXT_ACTION_AND_RECOVERY_CHECK_ |
| _WARNING_EVENT_ | _EXIT_CODE_ | _DISPLAY_POINTS_ | _NEXT_ACTION_AND_RECOVERY_CHECK_ |
| _FAILURE_EVENT_ | _EXIT_CODE_ | _DISPLAY_POINTS_ | _NEXT_ACTION_AND_RECOVERY_CHECK_ |

## 7. メモ / 将来課題

<!-- 未作成の参照先・未確認の動作・未決事項がある場合は、行を足す。どれも無い場合は、章ごと削除する。 -->

次の表は、未決の論点ごとに影響と当面の扱いを示す。

| 論点        | 影響と当面の扱い                         |
| ----------- | ---------------------------------------- |
| _OPEN_ITEM_ | _OPEN_ISSUE_IMPACT_AND_INTERIM_HANDLING_ |
