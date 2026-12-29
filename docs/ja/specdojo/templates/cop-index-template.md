---
specdojo:
  id: specdojo:cop-index-template
  type: template
  status: draft
  rulebook: specdojo:cop-index-rulebook
  frontmatter_template:
    specdojo:
      id: _PROJECT_ID_:_LOCAL_ID_
      type: operations
      status: draft
      rulebook: specdojo:cop-index-rulebook
      based_on: _BASED_ON_
      supersedes: []
---

# カットオーバー計画（全体）: _SYSTEM_NAME_

<!-- 分冊（`cop-` で始まる文書）がある場合は、対象をまたぐ出来事・判定点と共通の条件だけを書き、対象固有の作業は分冊への参照にする。分冊が無い場合は、すべてを本書に書く。 -->

## 1. 概要（index）

_TODO_: 切替の対象と目的、対象外のシステム・業務・作業を 1〜3 行で記入する。

本書と分冊の時刻は、次の基準からの相対時刻で書く。

- T が指す時点: _TIME_REFERENCE_POINT_
- 時刻の書式: _RELATIVE_TIME_FORMAT_

## 2. 当日タイムライン

<!-- 出来事ごとに、時刻順に分単位で行を足す。判定点が無い行は「-」とする。判定点の時刻と条件は、「切替判定ポイント（GO/NO-GO）」の表と合わせる。 -->

| 時刻（相対）    | イベント     | 完了条件               | 判定点              |
| --------------- | ------------ | ---------------------- | ------------------- |
| _RELATIVE_TIME_ | _EVENT_NAME_ | _COMPLETION_CONDITION_ | _DECISION_POINT_ID_ |

## 3. 作業手順チェックリスト

<!-- 実施順に行を足す。判定、登録簿への転記、終了報告も手順にする。 -->

| 手順 | 作業内容           | 実施者           | 証跡            | 備考         |
| ---- | ------------------ | ---------------- | --------------- | ------------ |
| 1    | _WORK_DESCRIPTION_ | _PERFORMER_ROLE_ | _EVIDENCE_NAME_ | _STEP_NOTES_ |

## 4. 担当者/連絡系統

<!-- 役割ごとに行を足す。担当は Role 名、連絡先は窓口（業務用の電話、チャットのチャンネル）で書き、不通時の連絡先は「備考」に書く。個人名・個人の連絡先は書かず、置き場の名称だけを書く。 -->

| 役割               | 担当         | 連絡先          | 備考            |
| ------------------ | ------------ | --------------- | --------------- |
| 切替責任者         | _OWNER_ROLE_ | _CONTACT_POINT_ | _CONTACT_NOTES_ |
| 切替実施           | _OWNER_ROLE_ | _CONTACT_POINT_ | _CONTACT_NOTES_ |
| エスカレーション先 | _OWNER_ROLE_ | _CONTACT_POINT_ | _CONTACT_NOTES_ |
| 問い合わせの窓口   | _OWNER_ROLE_ | _CONTACT_POINT_ | _CONTACT_NOTES_ |

## 5. 実施条件（事前完了条件）

<!-- 条件ごとに行を足す。「未達時の扱い」は、延期・代替手順のどちらかと、その内容を書く。 -->

| 事前完了条件                   | 確認の時期     | 未達時の扱い     | 判断者                |
| ------------------------------ | -------------- | ---------------- | --------------------- |
| _ADVANCE_COMPLETION_CONDITION_ | _CHECK_TIMING_ | _UNMET_HANDLING_ | _DECISION_MAKER_ROLE_ |

## 6. 切替判定ポイント（GO/NO-GO）

<!-- 判定点ごとに行を足す。条件は、判定する時刻と、照合する対象・閾値で書く。「失敗時の扱い」は、ロールバック・延期・代替手順のいずれかと、その内容を書く。 -->

| 判定点 | 条件                 | 判断者                | 失敗時の扱い       |
| ------ | -------------------- | --------------------- | ------------------ |
| GO1    | _DECISION_CONDITION_ | _DECISION_MAKER_ROLE_ | _FAILURE_HANDLING_ |

判定結果とロールバックの発動は、判断者がプロジェクト登録簿の `decision` の項目へ、当日の障害と積み残しは `issue` の項目へ転記する。転記の期限は、切替の終了報告（_END_REPORT_TIME_）までとする。

<!-- 本書には、判定結果を書き足さない。 -->

## 7. ロールバック手順

- 発動条件: _ROLLBACK_INVOCATION_CONDITION_
- 復旧方針: _RECOVERY_POLICY_

<!-- 発動条件は、判定点の「失敗時の扱い」と「障害時判断・エスカレーション」の表に合わせる。復旧方針は、旧系復帰・接続戻しなど、戻した後の状態が分かるように書く。 -->

<!-- 実施順に行を足す。最後の行は、旧系で業務を再開できたことを確かめる手順にする。 -->

| 手順 | 作業内容                    | 実施者           | 証跡            | 完了条件               |
| ---- | --------------------------- | ---------------- | --------------- | ---------------------- |
| 1    | _ROLLBACK_WORK_DESCRIPTION_ | _PERFORMER_ROLE_ | _EVIDENCE_NAME_ | _COMPLETION_CONDITION_ |
| 2    | _BUSINESS_RESUMPTION_CHECK_ | _PERFORMER_ROLE_ | _EVIDENCE_NAME_ | _COMPLETION_CONDITION_ |

## 8. 障害時判断・エスカレーション

_TODO_: 切替日の SLO（停止の範囲と時間の目標）を記入する。

<!-- 重大度ごとに行を足す。判断基準は、SLO の逸脱と復旧見込みの時間で書く。「対応」は、続行・延期・ロールバックのどれを選ぶかを書く。 -->

| 重大度 | 判断基準（SLO 逸脱・復旧見込み） | 対応                | 判断者                |
| ------ | -------------------------------- | ------------------- | --------------------- |
| 高     | _SEVERITY_CRITERION_             | _RESPONSE_DECISION_ | _DECISION_MAKER_ROLE_ |
| 中     | _SEVERITY_CRITERION_             | _RESPONSE_DECISION_ | _DECISION_MAKER_ROLE_ |
| 低     | _SEVERITY_CRITERION_             | _RESPONSE_DECISION_ | _DECISION_MAKER_ROLE_ |

連絡経路は次のとおりとする。

<!-- 役割の名前は、「担当者/連絡系統」の表に合わせる。 -->

1. 気付いた人の連絡先と、伝える内容: _FIRST_CONTACT_STEP_
2. 切り分けの担当と、次へ相談する条件: _ISOLATION_AND_CONSULTATION_STEP_
3. 対応を決める役割と、連絡の手段が使えない場合の代わり: _RESPONSE_DECISION_STEP_

## 9. 周知（ユーザ通知/停止告知）

<!-- 通知対象ごとに行を足す。内部の連絡先や作業手順は書かない。 -->

| 通知対象                | 手段                 | 時期                  | 停止時間・影響範囲    | 問い合わせ先      | 配信の証跡          |
| ----------------------- | -------------------- | --------------------- | --------------------- | ----------------- | ------------------- |
| _NOTIFICATION_AUDIENCE_ | _NOTIFICATION_MEANS_ | _NOTIFICATION_TIMING_ | _DOWNTIME_AND_IMPACT_ | _INQUIRY_CONTACT_ | _DELIVERY_EVIDENCE_ |

計画を変えたときの再周知: _RENEWED_ANNOUNCEMENT_POLICY_

## 10. 関連ドキュメント

<!-- 分冊が無い場合は、分冊の値を「（本書のみ）」とする。使わない文書の行は削除する。まだ無い文書は、リンクにせずコード表記にする。 -->

分冊（`cop-<term>`）: _COP_TERM_LINK_

本書の判定点・時刻・手順を変えたときは、次の成果物を見直す。

- 移行計画（`mip-index`）: _MIP_INDEX_LINK_
- データ移行設計（`dmd-index`・`dmd-<term>`）: _DMD_LINK_
- 移行テスト計画（`mtp-index`・`mtp-<term>`）: _MTP_LINK_
- 運用切替計画（`otp-index`・`otp-<term>`）: _OTP_LINK_
