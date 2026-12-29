---
specdojo:
  id: specdojo:otp-index-template
  type: template
  status: draft
  rulebook: specdojo:otp-index-rulebook
  frontmatter_template:
    specdojo:
      id: _PROJECT_ID_:_LOCAL_ID_
      type: operations
      status: draft
      rulebook: specdojo:otp-index-rulebook
      based_on: _BASED_ON_
      supersedes: []
---

# 運用切替計画: 概要（_SYSTEM_NAME_）

<!-- 対象ごとの詳細は分冊（`otp-` で始まる文書）に置き、本書には共通の方針だけを書く。仮置きの値には _ASSUMPTION_、未合意の値には _UNDECIDED_ を付ける。 -->

## 1. 概要（index）

_TODO_: 運用安定化の目的と、適用する業務・システム・期間を 1〜3 行で記入する。

対象別の詳細は、分冊（`otp-<term>`）に置く: _OTP_TERM_LINK_

<!-- 分冊が無い場合は、上の行を「対象別の詳細も本書に書く」に替える。 -->

## 2. 監視/アラート

<!-- 監視対象ごとに行を足す。閾値は数値で、「初動ルール」は行う役割と期限も書く。 -->

| 監視対象            | 指標/閾値                 | 通知先                     | 初動ルール            | 備考               |
| ------------------- | ------------------------- | -------------------------- | --------------------- | ------------------ |
| _MONITORING_TARGET_ | _INDICATOR_AND_THRESHOLD_ | _NOTIFICATION_DESTINATION_ | _INITIAL_ACTION_RULE_ | _MONITORING_NOTES_ |

## 3. バックアップ/リストア

- 頻度: _BACKUP_FREQUENCY_
- 保管先: _BACKUP_STORAGE_LOCATION_
- 保持期間: _BACKUP_RETENTION_PERIOD_
- リストア責任者: _RESTORE_OWNER_ROLE_
- リストアの検証: _RESTORE_VERIFICATION_METHOD_

<!-- 「リストア責任者」には、リストアを決める役割と行う役割を書く。「リストアの検証」には、時期と合格の条件を書く。個人名・個人の連絡先は、どの章にも書かない。 -->

## 4. 権限/アカウント移行

| 役割        | 旧               | 新               | 差分                    |
| ----------- | ---------------- | ---------------- | ----------------------- |
| _ROLE_NAME_ | _OLD_PERMISSION_ | _NEW_PERMISSION_ | _PERMISSION_DIFFERENCE_ |

- 移行タイミング: _PERMISSION_MIGRATION_TIMING_
- 検証方法: _PERMISSION_VERIFICATION_METHOD_

<!-- 「検証方法」には、合格の条件と、合格しない場合の扱いも書く。 -->

## 5. 運用手順の変更点

<!-- 変わる手順ごとに行を足す。詳しい手順は「参照」の文書に置く。 -->

| 手順             | 旧              | 新              | 変更理由        | 影響            | 参照                  |
| ---------------- | --------------- | --------------- | --------------- | --------------- | --------------------- |
| _PROCEDURE_NAME_ | _OLD_PROCEDURE_ | _NEW_PROCEDURE_ | _CHANGE_REASON_ | _CHANGE_IMPACT_ | _PROCEDURE_REFERENCE_ |

## 6. 問合せ窓口/一次対応

- 受付時間とチャネル: _RECEPTION_HOURS_AND_CHANNEL_
- 一次対応: _FIRST_RESPONSE_OWNER_AND_RANGE_
- 優先度分類: 次の表のとおりとする。

<!-- 優先度の区分ごとに行を足す。「エスカレーション条件」には、期限を数値で書く。 -->

| 優先度 | 分類の基準           | 例                | エスカレーション条件   | エスカレーション先        |
| ------ | -------------------- | ----------------- | ---------------------- | ------------------------- |
| P1     | _PRIORITY_CRITERION_ | _INQUIRY_EXAMPLE_ | _ESCALATION_CONDITION_ | _ESCALATION_CONTACT_ROLE_ |
| P2     | _PRIORITY_CRITERION_ | _INQUIRY_EXAMPLE_ | _ESCALATION_CONDITION_ | _ESCALATION_CONTACT_ROLE_ |
| P3     | _PRIORITY_CRITERION_ | _INQUIRY_EXAMPLE_ | _ESCALATION_CONDITION_ | _ESCALATION_CONTACT_ROLE_ |

_TODO_: この分類を使う期間と、クローズ後に切り替える優先度の定義（`opd-index` など）を記入する。

## 7. 障害対応フロー

_TODO_: 指揮をとる役割と、その役割が決めることを記入する。

| 段階 | 行うこと        | 担う役割           | 次へ進む条件        |
| ---- | --------------- | ------------------ | ------------------- |
| 判断 | _STAGE_ACTIONS_ | _STAGE_OWNER_ROLE_ | _PROCEED_CONDITION_ |
| 連絡 | _STAGE_ACTIONS_ | _STAGE_OWNER_ROLE_ | _PROCEED_CONDITION_ |
| 復旧 | _STAGE_ACTIONS_ | _STAGE_OWNER_ROLE_ | _PROCEED_CONDITION_ |
| 報告 | _STAGE_ACTIONS_ | _STAGE_OWNER_ROLE_ | _PROCEED_CONDITION_ |

## 8. 初期増員体制（期間・当番・応答目標）

<!-- 体制が変わる期間ごとに行を足す。「判断者」には、その期間の終了と延長を決める役割を書く。応答目標は内部の目安とし、外部との約束を指す SLA と区別する。 -->

| 期間               | 体制（当番/時間帯）         | 応答目標          | 判断者                    | 備考             |
| ------------------ | --------------------------- | ----------------- | ------------------------- | ---------------- |
| _HYPERCARE_PERIOD_ | _DUTY_ROSTER_AND_TIME_SLOT_ | _RESPONSE_TARGET_ | _PERIOD_END_DECIDER_ROLE_ | _STAFFING_NOTES_ |

## 9. 旧システムの停止/参照方針

- 停止時期: _OLD_SYSTEM_STOP_TIMING_
- 参照可否と期間: _OLD_SYSTEM_REFERENCE_POLICY_
- アーカイブ方針: _ARCHIVE_POLICY_

## 10. 移行完了後のクローズ条件

次の条件をすべて満たしたら、運用切替を終えてよいものとする。

<!-- 条件ごとに行を足す。日数・件数などの数値と、確かめる記録を書く。 -->

- _MEASURABLE_CLOSING_CONDITION_

クローズの判定:

- クローズ判断者: _CLOSING_DECIDER_ROLE_
- 判定の時期: _CLOSING_DECISION_TIMING_
- 条件を満たさない場合の扱い: _CLOSING_FAILURE_HANDLING_
- 最終報告物: _FINAL_REPORT_

## 11. 関連ドキュメント

<!-- 分冊ごとに行を足す。分冊が無い場合は、分冊の行を「（本書のみ）」に替える。使わない文書の行は削除する。まだ無い文書は、リンクにせずコード表記にする。 -->

- 分冊（`otp-<term>`）: _OTP_TERM_LINK_
- 移行計画（`mip-index`）: _MIP_INDEX_LINK_
- カットオーバー計画（`cop-index`）: _COP_INDEX_LINK_
- 運用方針（`opd-index`）: _OPD_INDEX_LINK_
- 運用手順（`opr-index`）: _OPR_INDEX_LINK_
