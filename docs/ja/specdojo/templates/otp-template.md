---
specdojo:
  id: specdojo:otp-template
  type: template
  status: ready
  rulebook: specdojo:otp-rulebook
  frontmatter_template:
    specdojo:
      id: _PROJECT_ID_:_LOCAL_ID_
      type: operations
      status: draft
      rulebook: specdojo:otp-rulebook
      based_on: _BASED_ON_
      supersedes: []
---

# _DELIVERABLE_NAME_

<!-- 共通の方針（`otp-index`）に従う項目は、値を写さず「`otp-index` に従う」と書く。上書きする項目だけ、値と理由を書く。担当・窓口は Role code とチャネル名で書き、個人名・個人の連絡先は書かない。 -->

## 1. 概要（_TERM_）

<!-- 見出しの括弧には、文書 ID の `otp-` の後ろの部分を書く。 -->

_TODO_: 次の概要を基に、運用安定化の目的、対象範囲（運用領域・チーム・サービス）、対象外を 1〜3 行で記入する: _DELIVERABLE_OVERVIEW_

ハイパーケア期間・応答目標・優先度分類・クローズ条件の共通方針は `otp-index` に、当日の手順は `cop-index` とその分冊に委ねる。

## 2. 監視/アラート

共通の監視対象は `otp-index` に従う。次の表は、本書で足す監視対象を示す。

<!-- 監視対象ごとに行を足す。閾値は数値で、「初動ルール」は一次応答の期限とエスカレーション条件も書く。 -->

| 監視対象            | 指標/閾値                 | 通知先                     | 初動ルール            | 備考               |
| ------------------- | ------------------------- | -------------------------- | --------------------- | ------------------ |
| _MONITORING_TARGET_ | _INDICATOR_AND_THRESHOLD_ | _NOTIFICATION_DESTINATION_ | _INITIAL_ACTION_RULE_ | _MONITORING_NOTES_ |

## 3. バックアップ/リストア

- 頻度・保管先・保持期間: _BACKUP_POLICY_
- リストアの責任者と判断: _RESTORE_OWNER_AND_DECIDER_ROLES_
- リストアの手順: _RESTORE_PROCEDURE_REFERENCE_
- リストアの完了基準: _RESTORE_COMPLETION_CRITERION_
- RTO/RPO: _RECOVERY_OBJECTIVES_

<!-- 「リストアの完了基準」には、整合性の確認の方法を書く。「RTO/RPO」は任意とし、書かない場合は行を削除する。 -->

## 4. 権限/アカウント移行

| 役割        | 旧               | 新               | 差分                    |
| ----------- | ---------------- | ---------------- | ----------------------- |
| _ROLE_NAME_ | _OLD_PERMISSION_ | _NEW_PERMISSION_ | _PERMISSION_DIFFERENCE_ |

- 移行タイミングと切替当日の扱い: _PERMISSION_MIGRATION_TIMING_
- 検証方法: _PERMISSION_VERIFICATION_METHOD_

<!-- 「検証方法」には、主要な役割で確かめる操作と合格の条件を書く。緊急時の権限付与がある場合は、項目を足す。 -->

## 5. 運用手順の変更点

<!-- 変わる手順ごとに行を足す。詳しい手順は「参照」の文書に置く。 -->

| 手順             | 旧              | 新              | 変更理由        | 影響            | 参照                  |
| ---------------- | --------------- | --------------- | --------------- | --------------- | --------------------- |
| _PROCEDURE_NAME_ | _OLD_PROCEDURE_ | _NEW_PROCEDURE_ | _CHANGE_REASON_ | _CHANGE_IMPACT_ | _PROCEDURE_REFERENCE_ |

## 6. 問合せ窓口/一次対応

- 窓口・受付時間・チャネル: _RECEPTION_CONTACT_POINT_
- 優先度分類: _PRIORITY_DIFFERENCE_
- 一次対応の範囲: _FIRST_RESPONSE_RANGE_
- エスカレーション条件: _ESCALATION_CONDITION_

<!-- 「優先度分類」には、`otp-index` との差分だけを書く。差分が無い場合は「`otp-index` に従い、差分はない」と書く。 -->

## 7. 障害対応フロー

_TODO_: 判断・連絡・復旧・報告の流れと、重大障害時の指揮系統を記入する。共通の流れのままなら「`otp-index` に従う」と書く。

次の表は、エスカレーションするかどうかを決める基準を示す。

<!-- 基準ごとに行を足す。条件は、時間・件数・範囲で書く。 -->

| 判断基準   | 条件                   | エスカレーション先        | 決めること         |
| ---------- | ---------------------- | ------------------------- | ------------------ |
| 重大度     | _ESCALATION_THRESHOLD_ | _ESCALATION_CONTACT_ROLE_ | _MATTER_TO_DECIDE_ |
| 影響範囲   | _ESCALATION_THRESHOLD_ | _ESCALATION_CONTACT_ROLE_ | _MATTER_TO_DECIDE_ |
| 復旧見込み | _ESCALATION_THRESHOLD_ | _ESCALATION_CONTACT_ROLE_ | _MATTER_TO_DECIDE_ |

## 8. 初期増員体制（期間・当番・応答目標）

<!-- 体制が変わる期間ごとに行を足す。当番と、終了を決める「判断者」は必ず書く。期間と応答目標を上書きする場合は、「備考」に理由を書く。 -->

| 期間               | 体制（当番/時間帯）         | 応答目標          | 判断者                    | 備考                                |
| ------------------ | --------------------------- | ----------------- | ------------------------- | ----------------------------------- |
| _HYPERCARE_PERIOD_ | _DUTY_ROSTER_AND_TIME_SLOT_ | _RESPONSE_TARGET_ | _PERIOD_END_DECIDER_ROLE_ | _STAFFING_NOTES_OR_OVERRIDE_REASON_ |

## 9. 旧システムの停止/参照方針

- 停止時期: _OLD_SYSTEM_STOP_TIMING_
- 参照の可否と期間: _OLD_SYSTEM_REFERENCE_POLICY_
- データ保持・アーカイブ: _DATA_RETENTION_AND_ARCHIVE_POLICY_
- 停止後の問合せ先: _POST_STOP_CONTACT_POINT_

<!-- 「停止後の問合せ先」には、どこで何を見られるかも書く。 -->

## 10. 移行完了後のクローズ条件

共通のクローズ条件は `otp-index` に従う。次の表は、本書で測る条件と、本書で足す条件を示す。

<!-- 条件ごとに行を足す。`otp-index` の条件を本書の記録で測る場合は、「判定値」に「`otp-index` に従う」と書く。 -->

| 完了条件            | 判定値             | 測定方法                        |
| ------------------- | ------------------ | ------------------------------- |
| _CLOSING_CONDITION_ | _ASSESSMENT_VALUE_ | _MEASUREMENT_METHOD_AND_RECORD_ |

- クローズ判断者: _CLOSING_DECIDER_ROLE_
- 最終報告物: _FINAL_REPORT_

<!-- 「最終報告物」には、振り返り・運用引継ぎ・残課題のうち、本書から渡すものを書く。 -->

## 11. 関連ドキュメント

<!-- `otp-index` への導線は必ず残す。ほかは、本書で使う文書の行だけを残す。まだ無い文書は、リンクにせずコード表記にする。 -->

- 運用切替計画の共通方針（`otp-index`）: _OTP_INDEX_LINK_
- 移行計画（`mip-index`）: _MIP_INDEX_LINK_
- カットオーバー計画（`cop-index`・`cop-<term>`）: _COP_LINK_
- データ移行設計（`dmd-index`・`dmd-<term>`）: _DMD_LINK_
- 運用手順（`opr-index`・`opr-<term>`）: _OPR_LINK_
