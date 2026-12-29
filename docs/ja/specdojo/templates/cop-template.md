---
specdojo:
  id: specdojo:cop-template
  type: template
  status: draft
  rulebook: specdojo:cop-rulebook
  frontmatter_template:
    specdojo:
      id: _PROJECT_ID_:_LOCAL_ID_
      type: operations
      status: draft
      rulebook: specdojo:cop-rulebook
      based_on: _BASED_ON_
      supersedes: []
---

# _DELIVERABLE_NAME_

<!-- 共通の内容（`cop-index`）と同じ項目は、値を写さず「`cop-index` に従う」と書く。本書には、対象固有の作業と追加だけを書く。足すものが無い表は削除し、「追加はない」と書く。 -->

## 1. 概要（_TERM_）

<!-- 見出しの括弧には、文書 ID の `cop-` の後ろの部分を書く。 -->

_TODO_: 次の概要を基に、切替の対象と目的、対象外と責務の境界を 1〜3 行で記入する: _DELIVERABLE_OVERVIEW_

<!-- 未決の論点が無い場合は、次の行を削除する。 -->

_UNDECIDED_: _UNDECIDED_MATTER_AND_IMPACT_

## 2. 当日タイムライン

時刻の基準と書式は `cop-index` に従う。

<!-- 作業ごとに、時刻順に分単位で行を足す。`cop-index` の判定点は、作業の間の位置が分かるように、同じ時刻と番号で行を置く。判定点が無い行は「-」とする。 -->

| 時刻（相対）    | イベント     | 完了条件               | 判定点              |
| --------------- | ------------ | ---------------------- | ------------------- |
| _RELATIVE_TIME_ | _EVENT_NAME_ | _COMPLETION_CONDITION_ | _DECISION_POINT_ID_ |

## 3. 作業手順チェックリスト

<!-- 実施順に行を足す。実施者は、メンバー定義の役割で書く。 -->

| 手順 | 作業内容           | 実施者           | 証跡            | 備考         |
| ---- | ------------------ | ---------------- | --------------- | ------------ |
| 1    | _WORK_DESCRIPTION_ | _PERFORMER_ROLE_ | _EVIDENCE_NAME_ | _STEP_NOTES_ |

## 4. 担当者/連絡系統

共通の担当・連絡先とエスカレーション先は `cop-index` に従う。次の表は、本書の作業で足す役割を示す。

<!-- 連絡先は、チャネルまたは当番表で書く。個人名・個人の連絡先は書かない。 -->

| 役割        | 担当         | 連絡先          | 備考            |
| ----------- | ------------ | --------------- | --------------- |
| _ROLE_NAME_ | _OWNER_ROLE_ | _CONTACT_POINT_ | _CONTACT_NOTES_ |

- 判定結果と進捗の報告先: _REPORT_DESTINATION_
- 記録先: 判定結果はプロジェクト登録簿の `decision` の項目へ、当日の課題と未決事項は `issue` の項目へ、判断者・対応者の Role code を付けて記録する。

## 5. 実施条件（事前完了条件）

共通の条件は `cop-index` に従う。次の表は、本書の作業で足す条件を示す。

<!-- 条件ごとに行を足す。他チームの作業や後続の予定への依存も条件にする。「未達時の扱い」は、延期・代替手順のどちらかと、その内容を書く。 -->

| 事前完了条件                   | 確認方法       | 未達時の扱い     | 判断者                |
| ------------------------------ | -------------- | ---------------- | --------------------- |
| _ADVANCE_COMPLETION_CONDITION_ | _CHECK_METHOD_ | _UNMET_HANDLING_ | _DECISION_MAKER_ROLE_ |

## 6. 切替判定ポイント（GO/NO-GO）

<!-- `cop-index` の判定点は、条件を「`cop-index` に従う」とし、本書で確かめる証跡を続けて書く。本書に固有の判定点は、照合する対象・閾値・証跡で条件を書き、「失敗時の扱い」にロールバック・延期・代替手順のいずれかと、その内容を書く。 -->

| 判定点              | 条件                                              | 判断者                | 失敗時の扱い       |
| ------------------- | ------------------------------------------------- | --------------------- | ------------------ |
| GO1                 | `cop-index` に従う。_CHECKED_EVIDENCE_ で確かめる | `cop-index` に従う    | `cop-index` に従う |
| _DECISION_POINT_ID_ | _DECISION_CONDITION_AND_EVIDENCE_                 | _DECISION_MAKER_ROLE_ | _FAILURE_HANDLING_ |

## 7. ロールバック手順

- 発動条件（判定点と事象）: _ROLLBACK_INVOCATION_CONDITION_
- 復旧方針: _RECOVERY_POLICY_

<!-- 復旧方針は、旧系復帰・接続戻し・投入データの無効化など、戻した後の状態が分かるように書く。手順は実施順に行を足す。 -->

| 手順 | 内容                        | 実施者           | 証跡            | 完了条件               |
| ---- | --------------------------- | ---------------- | --------------- | ---------------------- |
| 1    | _ROLLBACK_WORK_DESCRIPTION_ | _PERFORMER_ROLE_ | _EVIDENCE_NAME_ | _COMPLETION_CONDITION_ |

_TODO_: 本書の手順を始める時点と、終えた後に戻る `cop-index` の手順を記入する。

## 8. 障害時判断・エスカレーション

重大度の区分・対応・連絡経路は `cop-index` に従う。次の表は、本書の作業で足す事象を示す。

<!-- 事象ごとに行を足す。判断基準は、SLO の逸脱が分かる時間・件数で書く。 -->

| 重大度           | 判断基準             | 復旧見込みの判断             | 連絡経路       |
| ---------------- | -------------------- | ---------------------------- | -------------- |
| _SEVERITY_LEVEL_ | _SEVERITY_CRITERION_ | _RECOVERY_PROSPECT_DECISION_ | _CONTACT_PATH_ |

## 9. 周知（ユーザ通知/停止告知）

共通の周知は `cop-index` に従う。次の表は、本書で足す周知を示す。

<!-- 通知対象ごとに行を足す。「内容」には、停止時間・影響範囲・問い合わせ先を書く。内部の連絡先や作業手順は書かない。 -->

| 通知対象                | 手段                 | 時期                  | 内容                   | 証跡                |
| ----------------------- | -------------------- | --------------------- | ---------------------- | ------------------- |
| _NOTIFICATION_AUDIENCE_ | _NOTIFICATION_MEANS_ | _NOTIFICATION_TIMING_ | _NOTIFICATION_CONTENT_ | _DELIVERY_EVIDENCE_ |

## 10. 関連ドキュメント

<!-- `cop-index` への導線は必ず残す。ほかは、本書で使う文書の行だけを残す。まだ無い文書は、リンクにせずコード表記にする。 -->

- カットオーバー計画の全体（`cop-index`）: _COP_INDEX_LINK_
- 移行計画（`mip-index`）: _MIP_INDEX_LINK_
- 移行テスト計画（`mtp-index`）: _MTP_INDEX_LINK_
- データ移行設計（`dmd-index`・`dmd-<term>`）: _DMD_LINK_
- 運用切替計画（`otp-index`・`otp-<term>`）: _OTP_LINK_
