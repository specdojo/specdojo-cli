---
specdojo:
  id: specdojo:opd-index-template
  type: template
  status: ready
  rulebook: specdojo:opd-index-rulebook
  frontmatter_template:
    specdojo:
      id: _PROJECT_ID_:_LOCAL_ID_
      type: operations
      status: draft
      rulebook: specdojo:opd-index-rulebook
      based_on: _BASED_ON_
      supersedes: []
---

# _SYSTEM_NAME_ 運用方針・設計（全体構成）

<!-- 該当する運用が無い章も残し、「対象外」と理由を書く。方針を分冊（`opd-` で始まる文書）に書いた章は、章の要点と分冊への参照を書く。 -->

## 1. 概要（index）

_TODO_: 対象の運用、この文書を使う役割、運用の目的を 1〜3 行で記入する。

恒常運用の方針と統制は、本書を正本とする。実行手順と証跡は、運用手順（`opr-index`）に置く: _OPR_INDEX_LINK_

次の表は、運用上の未決事項と、決まるまでの扱いを示す。

<!-- 未決事項が無い場合は「なし」と書き、表を削除する。 -->

| 未決事項                        | 判断者                | 決まるまでの扱い   | 影響する章               |
| ------------------------------- | --------------------- | ------------------ | ------------------------ |
| _UNDECIDED_: _UNDECIDED_MATTER_ | _DECISION_MAKER_ROLE_ | _INTERIM_HANDLING_ | _AFFECTED_SECTION_TITLE_ |

## 2. 運用の範囲・前提

| 項目               | 内容                    |
| ------------------ | ----------------------- |
| 対象のシステム     | _TARGET_SYSTEM_         |
| 対象の機能         | _IN_SCOPE_              |
| 対象外             | _OUT_OF_SCOPE_          |
| 運用時間帯         | _OPERATION_HOURS_       |
| 運用の担当         | _OPERATION_OWNER_ROLE_  |
| 前提とする外部要素 | _EXTERNAL_DEPENDENCIES_ |

_TODO_: 前提とする上位の文書（プロジェクト概要・非機能要件など）と、目標値が変わったときに本書を直す条件を記入する。

<!-- 担当・判断者・承認者・通知先は、どの章でも Role 名または窓口名で書く。個人名・個人の連絡先は書かない。 -->

## 3. SLO・SLA・KPI

<!-- 指標ごとに行を足す。SLO は運用側の内部の目標、SLA は外部と合意した約束、KPI は改善の管理指標とする。該当する指標が無い区分は、「指標」に「対象外」と理由を書く。目標値は数値で書く。 -->

| 区分 | 指標             | 目標値         | 測定期間             | 測定方法             | 証跡            | 判定者          |
| ---- | ---------------- | -------------- | -------------------- | -------------------- | --------------- | --------------- |
| SLO  | _INDICATOR_NAME_ | _TARGET_VALUE_ | _MEASUREMENT_PERIOD_ | _MEASUREMENT_METHOD_ | _EVIDENCE_NAME_ | _ASSESSOR_ROLE_ |
| SLA  | _INDICATOR_NAME_ | _TARGET_VALUE_ | _MEASUREMENT_PERIOD_ | _MEASUREMENT_METHOD_ | _EVIDENCE_NAME_ | _ASSESSOR_ROLE_ |
| KPI  | _INDICATOR_NAME_ | _TARGET_VALUE_ | _MEASUREMENT_PERIOD_ | _MEASUREMENT_METHOD_ | _EVIDENCE_NAME_ | _ASSESSOR_ROLE_ |

_TODO_: 目標を下回ったときに報告する役割と報告先、目標値を変えるときの承認者を記入する。

## 4. 体制・責任分界（RACI・当番・エスカレーション）

次の表は、作業ごとの責任の分担を、実行（R）・説明責任（A）・相談（C）・共有（I）で示す。

<!-- 役割の列はメンバー定義に合わせて足し引きし、作業ごとに行を足す。関わらない役割は「-」とする。 -->

| 作業                   | `PO`   | `OPS`  | `DEV`  | _BUSINESS_ROLE_ | 補足               |
| ---------------------- | ------ | ------ | ------ | --------------- | ------------------ |
| 障害の切り分けと復旧   | _RACI_ | _RACI_ | _RACI_ | _RACI_          | _ASSIGNMENT_NOTES_ |
| 業務の停止・再開の判断 | _RACI_ | _RACI_ | _RACI_ | _RACI_          | _ASSIGNMENT_NOTES_ |
| 変更の適用             | _RACI_ | _RACI_ | _RACI_ | _RACI_          | _ASSIGNMENT_NOTES_ |
| 権限の付与・剥奪       | _RACI_ | _RACI_ | _RACI_ | _RACI_          | _ASSIGNMENT_NOTES_ |

_TODO_: 当番を置く時間帯と当番の役割、当番を置かない時間帯の扱いを記入する。

次の表は、優先度ごとの連絡の条件を示す。

<!-- 優先度の区分ごとに行を足す。 -->

| 優先度 | 条件                 | 連絡先         | 期限               |
| ------ | -------------------- | -------------- | ------------------ |
| P1     | _PRIORITY_CONDITION_ | _CONTACT_ROLE_ | _CONTACT_DEADLINE_ |
| P2     | _PRIORITY_CONDITION_ | _CONTACT_ROLE_ | _CONTACT_DEADLINE_ |

_TODO_: 連絡先が期限までに応答しない場合の、次の連絡先を記入する。

## 5. 監視・アラート方針（指標・閾値・通知先・初動）

<!-- 「監視対象」には、見る指標も書く。「初動」には、行うことと、障害として扱う条件・判断者も書く。 -->

| 監視対象               | 閾値                  | 通知先                     | 初動                      |
| ---------------------- | --------------------- | -------------------------- | ------------------------- |
| _TARGET_AND_INDICATOR_ | _THRESHOLD_CONDITION_ | _NOTIFICATION_DESTINATION_ | _INITIAL_RESPONSE_POLICY_ |

## 6. 障害対応方針（優先度・停止判断・周知）

優先度は、「体制・責任分界（RACI・当番・エスカレーション）」の表の条件で決める。

- 停止または代替手段への切替の条件: _STOP_CONDITION_
- 停止・再開の判断者: _STOP_DECISION_MAKER_ROLE_
- 停止中の代替手段と、復旧後の記録の戻し方: _ALTERNATIVE_MEANS_AND_RECOVERY_
- 周知の条件・対象・手段: _ANNOUNCEMENT_POLICY_
- 復旧後の記録と報告先: _POST_INCIDENT_REPORT_POLICY_

## 7. 変更管理（リリース・設定変更・承認・ロールバック）

<!-- 変更の種類ごとに行を足す。承認が要らない変更も行にし、「承認者」に「不要」と理由を書く。 -->

| 変更の種類     | 承認者          | 適用する時間帯       | ロールバックの条件   |
| -------------- | --------------- | -------------------- | -------------------- |
| リリース       | _APPROVER_ROLE_ | _APPLICATION_WINDOW_ | _ROLLBACK_CONDITION_ |
| 設定変更       | _APPROVER_ROLE_ | _APPLICATION_WINDOW_ | _ROLLBACK_CONDITION_ |
| _OTHER_CHANGE_ | _APPROVER_ROLE_ | _APPLICATION_WINDOW_ | _ROLLBACK_CONDITION_ |

_TODO_: ロールバックを判断する役割・行う役割・通知先と、緊急の変更の扱いを記入する。

## 8. バックアップ・リストア方針（RTO/RPO）

<!-- 対象のデータごとに方針が違う場合は、データごとに表を分ける。 -->

| 項目       | 方針                          |
| ---------- | ----------------------------- |
| 対象       | _BACKUP_TARGET_               |
| 取得の頻度 | _BACKUP_FREQUENCY_            |
| RTO        | _RECOVERY_TIME_OBJECTIVE_     |
| RPO        | _RECOVERY_POINT_OBJECTIVE_    |
| 保管期間   | _BACKUP_RETENTION_PERIOD_     |
| 復元の確認 | _RESTORE_VERIFICATION_POLICY_ |
| 確認者     | _VERIFIER_ROLE_               |

<!-- 「復元の確認」には、頻度と、復元できたと判定する条件を書く。 -->

## 9. 権限・アカウント運用（棚卸し・監査ログ）

| 項目               | 方針                      |
| ------------------ | ------------------------- |
| 付与の対象         | _ACCOUNT_HOLDERS_         |
| 付与・剥奪の承認者 | _APPROVER_ROLE_           |
| 剥奪の時期         | _REVOCATION_TIMING_       |
| 棚卸しの頻度       | _ACCOUNT_AUDIT_FREQUENCY_ |
| 監査ログ           | _AUDIT_LOG_AND_RETENTION_ |

<!-- 「監査ログ」には、残す操作と保管期間を書く。 -->

## 10. 定期運用方針（バッチ・点検）

<!-- バッチと点検ごとに行を足す。 -->

| 作業              | 周期         | 失敗時の扱い       | 確認者          |
| ----------------- | ------------ | ------------------ | --------------- |
| _BATCH_NAME_      | _WORK_CYCLE_ | _FAILURE_HANDLING_ | _VERIFIER_ROLE_ |
| _INSPECTION_NAME_ | _WORK_CYCLE_ | _FAILURE_HANDLING_ | _VERIFIER_ROLE_ |

## 11. 問い合わせ運用方針（窓口・分類・応答目標）

_TODO_: 問い合わせの窓口と受付の手段、障害にあたる問い合わせの扱いを記入する。

<!-- 分類ごとに行を足す。外部と合意した目標だけを SLA と呼ぶ。 -->

| 分類               | 例                | 応答の目標        |
| ------------------ | ----------------- | ----------------- |
| _INQUIRY_CATEGORY_ | _INQUIRY_EXAMPLE_ | _RESPONSE_TARGET_ |

## 12. 関連ドキュメント導線（`opr-index` 等）

<!-- 分冊と手順ごとに行を足す。分冊が無い場合は、「方針」の行に「なし」と理由を書く。まだ無い文書は、リンクにせずコード表記にする。 -->

| 種別 | ドキュメントID   | 役割            | 状態             |
| ---- | ---------------- | --------------- | ---------------- |
| 方針 | _OPD_TERM_LINK_  | _DOCUMENT_ROLE_ | _DOCUMENT_STATE_ |
| 手順 | _OPR_INDEX_LINK_ | _DOCUMENT_ROLE_ | _DOCUMENT_STATE_ |
