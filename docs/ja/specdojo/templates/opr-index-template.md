---
specdojo:
  id: specdojo:opr-index-template
  type: template
  status: ready
  rulebook: specdojo:opr-index-rulebook
  frontmatter_template:
    specdojo:
      id: _PROJECT_ID_:_LOCAL_ID_
      type: operations
      status: draft
      rulebook: specdojo:opr-index-rulebook
      based_on: _BASED_ON_
      supersedes: []
---

# _SYSTEM_NAME_ 運用手順（全体構成）

<!-- 該当する作業が無い章も残し、「対象外」と理由を書く。手順を分冊（`opr-` で始まる文書）に書いた章は、章の要点と分冊への参照を書く。 -->

## 1. 概要（index）

_TODO_: 対象の運用、この文書を使う役割、目的を 1〜3 行で記入する。

共通の手順と、証跡・優先度・承認の規約は、本書を正本とする。判断基準と目標値は、運用方針（`opd-index`）に従う: _OPD_INDEX_LINK_

本書を使う場面は次のとおりとする。

- _USAGE_SITUATION_

次の表は、未決事項が影響する章と、決まるまでの扱いを示す。

<!-- 未決事項が無い場合は「なし」と書き、表を削除する。 -->

| 未決事項                        | 決まるまでの手順上の扱い | 影響する章               |
| ------------------------------- | ------------------------ | ------------------------ |
| _UNDECIDED_: _UNDECIDED_MATTER_ | _INTERIM_HANDLING_       | _AFFECTED_SECTION_TITLE_ |

## 2. 手順適用範囲・前提

| 項目   | 内容                   |
| ------ | ---------------------- |
| 対象内 | _IN_SCOPE_             |
| 対象外 | _OUT_OF_SCOPE_         |
| 時間帯 | _OPERATION_HOURS_      |
| 権限   | _REQUIRED_PERMISSIONS_ |
| 環境   | _TARGET_ENVIRONMENT_   |
| 連絡先 | _CONTACT_POINT_        |

<!-- 実施者・承認者・連絡先は、どの章でも Role 名または窓口名で書く。個人名・個人の連絡先は書かない。 -->

## 3. 日次/週次/月次点検手順

<!-- 点検ごとに行を足す。行わない頻度は行を削除し、行わないことと理由を表の前に書く。 -->

| 頻度 | 実施者           | 入力条件          | 操作        | 完了条件               | 証跡            |
| ---- | ---------------- | ----------------- | ----------- | ---------------------- | --------------- |
| 日次 | _PERFORMER_ROLE_ | _INPUT_CONDITION_ | _OPERATION_ | _COMPLETION_CONDITION_ | _EVIDENCE_NAME_ |
| 週次 | _PERFORMER_ROLE_ | _INPUT_CONDITION_ | _OPERATION_ | _COMPLETION_CONDITION_ | _EVIDENCE_NAME_ |
| 月次 | _PERFORMER_ROLE_ | _INPUT_CONDITION_ | _OPERATION_ | _COMPLETION_CONDITION_ | _EVIDENCE_NAME_ |

## 4. 障害対応手順（P1/P2…、切り分け、一次対応、復旧）

_TODO_: 障害に気付いた人が連絡の前に記録する項目と、記録先を記入する。

<!-- 優先度の区分は運用方針に合わせて行を足す。「連絡先と期限」には、初動の期限と、応答が無い場合の次の連絡先も書く。切り分けと一次対応は、行う役割も書く。 -->

| 優先度 | 条件                 | 連絡先と期限           | 切り分け         | 一次対応         | 復旧の完了条件                  |
| ------ | -------------------- | ---------------------- | ---------------- | ---------------- | ------------------------------- |
| P1     | _PRIORITY_CONDITION_ | _CONTACT_AND_DEADLINE_ | _ISOLATION_STEP_ | _FIRST_RESPONSE_ | _RECOVERY_COMPLETION_CONDITION_ |
| P2     | _PRIORITY_CONDITION_ | _CONTACT_AND_DEADLINE_ | _ISOLATION_STEP_ | _FIRST_RESPONSE_ | _RECOVERY_COMPLETION_CONDITION_ |

_TODO_: 復旧後に原因・影響・再発防止を記録する役割と、報告先を記入する。

## 5. アラート対応手順（確認→暫定対応→恒久対応）

<!-- 「アラート」には、通知の条件も書く。確認・暫定対応・恒久対応は、行う役割も書く。 -->

| アラート              | 確認         | 暫定対応           | 恒久対応             | 誤検知としての終了条件             |
| --------------------- | ------------ | ------------------ | -------------------- | ---------------------------------- |
| _ALERT_AND_CONDITION_ | _CHECK_STEP_ | _INTERIM_RESPONSE_ | _PERMANENT_RESPONSE_ | _FALSE_POSITIVE_CLOSING_CONDITION_ |

_TODO_: 確認の結果と、誤検知で終えた場合の原因を残す証跡を記入する。

## 6. バックアップ確認・リストア手順（演習含む）

<!-- 演習の頻度は「入力条件」に書く。 -->

| 作業             | 実施者           | 入力条件          | 操作        | 完了条件               | 証跡            |
| ---------------- | ---------------- | ----------------- | ----------- | ---------------------- | --------------- |
| バックアップ確認 | _PERFORMER_ROLE_ | _INPUT_CONDITION_ | _OPERATION_ | _COMPLETION_CONDITION_ | _EVIDENCE_NAME_ |
| 復元             | _PERFORMER_ROLE_ | _INPUT_CONDITION_ | _OPERATION_ | _COMPLETION_CONDITION_ | _EVIDENCE_NAME_ |
| 復元演習         | _PERFORMER_ROLE_ | _INPUT_CONDITION_ | _OPERATION_ | _COMPLETION_CONDITION_ | _EVIDENCE_NAME_ |

_TODO_: 復旧目標（RTO・RPO）を達成したと判定する方法を記入する。

## 7. バッチ再実行・失敗時対応

_TODO_: 対象のバッチを記入する。

<!-- 条件がバッチごとに違う場合は、バッチごとに表を分ける。「再実行の操作」には、実施者と証跡も書く。 -->

| 項目         | 手順                     |
| ------------ | ------------------------ |
| 再実行の条件 | _RERUN_CONDITION_        |
| 再実行の操作 | _RERUN_OPERATION_        |
| 上限回数     | _MAXIMUM_RUNS_           |
| 冪等性       | _IDEMPOTENCY_            |
| 上限到達時   | _MAXIMUM_REACHED_ACTION_ |

## 8. 運用変更作業（設定変更・デプロイ・ロールバック）

<!-- 「承認」の実施者には承認者を、「ロールバック」の入力条件には切戻しの条件を書く。 -->

| 段階         | 実施者           | 入力条件          | 操作        | 完了条件               | 証跡            |
| ------------ | ---------------- | ----------------- | ----------- | ---------------------- | --------------- |
| 事前確認     | _PERFORMER_ROLE_ | _INPUT_CONDITION_ | _OPERATION_ | _COMPLETION_CONDITION_ | _EVIDENCE_NAME_ |
| 承認         | _PERFORMER_ROLE_ | _INPUT_CONDITION_ | _OPERATION_ | _COMPLETION_CONDITION_ | _EVIDENCE_NAME_ |
| 適用         | _PERFORMER_ROLE_ | _INPUT_CONDITION_ | _OPERATION_ | _COMPLETION_CONDITION_ | _EVIDENCE_NAME_ |
| 適用後の確認 | _PERFORMER_ROLE_ | _INPUT_CONDITION_ | _OPERATION_ | _COMPLETION_CONDITION_ | _EVIDENCE_NAME_ |
| ロールバック | _PERFORMER_ROLE_ | _INPUT_CONDITION_ | _OPERATION_ | _COMPLETION_CONDITION_ | _EVIDENCE_NAME_ |

## 9. アカウント付与・剥奪手順

<!-- 付与するアカウントは権限の種類で書く。緊急の停止や緊急の権限がある場合は、通常の順に進めない場合として表の後に書く。 -->

| 段階     | 実施者           | 入力条件          | 操作        | 完了条件               | 証跡            |
| -------- | ---------------- | ----------------- | ----------- | ---------------------- | --------------- |
| 申請     | _PERFORMER_ROLE_ | _INPUT_CONDITION_ | _OPERATION_ | _COMPLETION_CONDITION_ | _EVIDENCE_NAME_ |
| 承認     | _PERFORMER_ROLE_ | _INPUT_CONDITION_ | _OPERATION_ | _COMPLETION_CONDITION_ | _EVIDENCE_NAME_ |
| 付与     | _PERFORMER_ROLE_ | _INPUT_CONDITION_ | _OPERATION_ | _COMPLETION_CONDITION_ | _EVIDENCE_NAME_ |
| 剥奪     | _PERFORMER_ROLE_ | _INPUT_CONDITION_ | _OPERATION_ | _COMPLETION_CONDITION_ | _EVIDENCE_NAME_ |
| 権限検証 | _PERFORMER_ROLE_ | _INPUT_CONDITION_ | _OPERATION_ | _COMPLETION_CONDITION_ | _EVIDENCE_NAME_ |
| 棚卸し   | _PERFORMER_ROLE_ | _INPUT_CONDITION_ | _OPERATION_ | _COMPLETION_CONDITION_ | _EVIDENCE_NAME_ |

## 10. 問い合わせ一次対応手順（テンプレ・ナレッジ）

_TODO_: 問い合わせの窓口と受付の手段、回答した内容を残す証跡を記入する。

| 分類               | 回答例           | 参照する知識          | 応答の目標        | 引継ぎ条件と引継ぎ先                |
| ------------------ | ---------------- | --------------------- | ----------------- | ----------------------------------- |
| _INQUIRY_CATEGORY_ | _EXAMPLE_ANSWER_ | _KNOWLEDGE_REFERENCE_ | _RESPONSE_TARGET_ | _HANDOFF_CONDITION_AND_DESTINATION_ |

## 11. 証跡（ログ、チケット、チェックリスト、実施記録）

<!-- 各章の証跡をすべて行にする。識別子は、チケットの `ticket_id`、実行ログの `run_id` のように、後から照合できるものを書く。 -->

| 証跡種別        | 保存先             | 保管期間           | 参照権限             | 最低限残す識別子       |
| --------------- | ------------------ | ------------------ | -------------------- | ---------------------- |
| _EVIDENCE_NAME_ | _STORAGE_LOCATION_ | _RETENTION_PERIOD_ | _VIEWER_PERMISSIONS_ | _EVIDENCE_IDENTIFIERS_ |

_TODO_: 手順を検証環境で実行または模擬して確かめる時機と、結果を残す証跡を記入する。

## 12. 関連ドキュメント導線（`opd-index` 参照）

<!-- 方針と分冊ごとに行を足す。分冊が無い場合は、「分冊」の行に「なし」と理由を書く。まだ無い文書は、リンクにせずコード表記にする。 -->

| 種別 | ドキュメントID   | 読む場面            | 状態             |
| ---- | ---------------- | ------------------- | ---------------- |
| 方針 | _OPD_INDEX_LINK_ | _READING_SITUATION_ | _DOCUMENT_STATE_ |
| 分冊 | _OPR_TERM_LINK_  | _READING_SITUATION_ | _DOCUMENT_STATE_ |

_TODO_: 運用方針または本書の共通規約が変わったときに、本書と分冊を見直す役割と時機を記入する。
