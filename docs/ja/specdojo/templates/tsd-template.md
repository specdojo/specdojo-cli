---
specdojo:
  id: specdojo:tsd-template
  type: template
  status: draft
  rulebook: specdojo:tsd-rulebook
  frontmatter_template:
    specdojo:
      id: _LOCAL_ID_
      type: architecture
      status: draft
      rulebook: specdojo:tsd-rulebook
      part_of:
        - tsd-index
      based_on: _BASED_ON_
---

# _DELIVERABLE_NAME_

_TODO_: 次の概要を基に、対象の技術・基盤、読む場面、本書を使って判断することを 2〜3 文で記入する: _DELIVERABLE_OVERVIEW_

<!-- 条件付きの章は、該当しなければ削除して番号を詰める。接続設定・日常利用の分冊では、冒頭に扱う場面と前提文書・開始条件を書き、差分だけを定義する。 -->

## 1. 概要と位置づけ

### 1.1. 目的

_TODO_: 目的と、読み終えた時点の到達状態を記入する。

### 1.2. 対象範囲と責務境界

次の表は、本書が扱う範囲と、扱わない作業を済ませる文書を示す。

| 区分   | 範囲           | 主な内容・委ねる先      |
| ------ | -------------- | ----------------------- |
| 対象   | _IN_SCOPE_     | _MAIN_CONTENT_          |
| 対象外 | _OUT_OF_SCOPE_ | _DELEGATED_DESTINATION_ |

### 1.3. 他文書との関係

- _RELATED_DOC_: _RELATIONSHIP_

## 2. 対象環境と前提条件

### 2.1. 実行環境と責務分界

次の表は、本書で使う実行場所の呼び名と、そこで動くプロセスを示す。

| 呼び名       | 役割   | 実行ホスト / 基盤 | 主な実行プロセス |
| ------------ | ------ | ----------------- | ---------------- |
| _PLACE_NAME_ | _ROLE_ | _HOST_            | _PROCESSES_      |

### 2.2. 前提条件と必要リソース

<!-- 特別な前提がない項目は、その旨を書く。根拠のない値は `_ASSUMPTION_` を付ける。 -->

- **OS・実行環境**: _EXECUTION_ENVIRONMENT_
- **導入済みの依存**: _DEPENDENCIES_
- **権限**: _PERMISSIONS_
- **CPU / メモリ / ストレージ**: _RESOURCES_
- **ネットワーク**: _NETWORK_CONDITION_

## 3. 全体構成と接続経路

<!-- 複数のホスト・プロセス・クライアントを使わない場合は、この章を削除する。 -->

_TODO_: 次の図に、配置、役割、通信方向、公開範囲を記入する。

```mermaid
graph LR
  Client["_CLIENT_"] -->|"_PROTOCOL_AND_PORT_"| Server["_SERVER_"]
```

## 4. 採用技術と設定値

### 4.1. 採用設定一覧

次の表は、採用設定と、その反映・確認方法を示す。

| 対象・用途     | 設定項目       | 採用値・版      | 適用範囲           | 理由・制約              | 反映・確認方法           |
| -------------- | -------------- | --------------- | ------------------ | ----------------------- | ------------------------ |
| _TARGET_USAGE_ | _SETTING_NAME_ | _ADOPTED_VALUE_ | _APPLICABLE_SCOPE_ | _REASON_AND_CONSTRAINT_ | _APPLY_AND_CHECK_METHOD_ |

_TODO_: 設定ファイル・環境変数・GUI の設定の反映先と優先順位を記入する。

### 4.2. 採用値の見直し条件と未決事項

- **採用値**: _DECIDED_VALUES_AND_BASIS_
- **見直し条件つきの採用値**: _CONDITIONAL_VALUES_
- **未決事項**: _OPEN_QUESTION_AND_INTERIM_HANDLING_

## 5. 接続設定と秘密情報の扱い

<!-- 外部サービスや別の実行環境へ接続しない場合は、この章を削除する。認証情報や接続先の実値は書かず、値の意味が分かる名前のプレースホルダーに置き換える。 -->

- 接続方式と認証方法: _CONNECTION_AND_AUTHENTICATION_
- 識別子の対応: _IDENTIFIER_MAPPING_
- 秘密情報の取得・保存・参照: _SECRET_HANDLING_

## 6. 導入と変更の手順

<!-- 初期構築も既存環境の変更も扱わない場合は、この章を削除する。順序付き手順に、シェル・実行場所・事前条件を書く。 -->

### 6.1. 初期構築の手順

_TODO_: 実行場所と事前条件を記入する。

1. _STEP_NAME_

   ```bash
   _COMMAND_
   ```

### 6.2. 変更と切り戻しの手順

_TODO_: 追加・部分変更・全体置換の区別、既存設定との統合、切り戻し、削除するデータの範囲を記入する。

## 7. 動作確認と切り分け

### 7.1. 動作確認一覧

次の表は、前提の確認から最終的な利用確認までの項目ごとに、合否の判定と失敗時の確認先を示す。

| 確認対象       | 実行場所・方法     | 期待結果          | 失敗時の確認先   |
| -------------- | ------------------ | ----------------- | ---------------- |
| _CHECK_TARGET_ | _PLACE_AND_METHOD_ | _EXPECTED_RESULT_ | _FAILURE_LOOKUP_ |

次の表は、各確認の実施状況を示す。未実施の項目は成功として扱わない。

| 確認対象       | 確認した環境          | 確認日         | 結果・未確認の条件              |
| -------------- | --------------------- | -------------- | ------------------------------- |
| _CHECK_TARGET_ | _CHECKED_ENVIRONMENT_ | _CHECKED_DATE_ | _RESULT_OR_UNCHECKED_CONDITION_ |

## 8. 継続利用と運用

<!-- 常駐・長時間実行・再接続などを扱わない場合は、この章を削除する。 -->

_TODO_: 起動・停止・再開、設定の永続化、再起動・再構築で保持するものと失うものを記入する。

_TODO_: バックアップ・復旧・撤去を扱う場合は、コマンド、影響範囲、根拠にする運用設計を記入する。

## 9. 制約事項とトラブルシュート

### 9.1. 既知の制約事項

- **_CONSTRAINT_NAME_**: _CONSTRAINT_AND_WORKAROUND_

### 9.2. トラブルシューティングガイド

次の表は、症状ごとに確かめる順序と回避方法を示す。

| 症状      | 主な原因 | 切り分け手順      | 回避・復旧方法    |
| --------- | -------- | ----------------- | ----------------- |
| _SYMPTOM_ | _CAUSE_  | _ISOLATION_STEPS_ | _RECOVERY_METHOD_ |

## 10. 未解決事項と解決経路

<!-- 未解決事項がない場合は、表を削除して「なし」と書く。 -->

次の表は、未決の論点ごとに、当面の扱いと決め方を示す。

| 課題 ID    | 論点            | 影響と当面の扱い              | 判断の基準・期日             | 解決経路          | 担当 Role    |
| ---------- | --------------- | ----------------------------- | ---------------------------- | ----------------- | ------------ |
| `ISSUE-01` | _OPEN_QUESTION_ | _IMPACT_AND_INTERIM_HANDLING_ | _DECISION_CRITERIA_AND_DATE_ | _RESOLUTION_PATH_ | _OWNER_ROLE_ |
