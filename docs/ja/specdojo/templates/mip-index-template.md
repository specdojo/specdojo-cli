---
specdojo:
  id: specdojo:mip-index-template
  type: template
  status: ready
  rulebook: specdojo:mip-index-rulebook
  frontmatter_template:
    specdojo:
      id: _PROJECT_ID_:mip-index
      type: project
      status: draft
      rulebook: specdojo:mip-index-rulebook
      based_on: _BASED_ON_
      supersedes: []
---

# 移行計画: 概要（_TARGET_NAME_）

## 1. 移行の背景/目的

_TODO_: 移行が必要な理由、対象の範囲、期待する成果を 1〜3 行で記入する。

## 2. 前提・制約

- 対象環境: _TARGET_ENVIRONMENT_
- 停止できる時間帯と停止許容時間: _ALLOWED_DOWNTIME_
- 使えるリソース: _AVAILABLE_RESOURCES_
- 法務・セキュリティ・契約・外部依存の制約: _EXTERNAL_CONSTRAINTS_

<!-- 制約が無い項目は「なし」と理由を書く。未確定の値は _UNDECIDED_ と、決める人・時期を書く。 -->

## 3. 移行方式と期間（方式/フェーズ/タイムライン）

_TODO_: 方式（一斉・並行など）と、選んだ理由を記入する。

| フェーズ     | 期間           | 目的            | 成果物/完了条件         |
| ------------ | -------------- | --------------- | ----------------------- |
| _PHASE_NAME_ | _PHASE_PERIOD_ | _PHASE_PURPOSE_ | _PHASE_DONE_CONDITIONS_ |

## 4. 移行対象一覧（スコープ/非対象）

<!-- 区分ごとに行を足す。該当する対象が無い区分も残し、「なし」と理由を書く。 -->

| 区分   | 対象                | 補足                  |
| ------ | ------------------- | --------------------- |
| 業務   | _BUSINESS_IN_SCOPE_ | _SCOPE_NOTE_          |
| 機能   | _FUNCTION_IN_SCOPE_ | _SCOPE_NOTE_          |
| I/F    | _IF_IN_SCOPE_       | _SCOPE_NOTE_          |
| データ | _DATA_IN_SCOPE_     | _SCOPE_NOTE_          |
| 非対象 | _OUT_OF_SCOPE_      | _REASON_AND_HANDLING_ |

## 5. 成功条件・受入基準

| 項目             | 基準                   | 測定対象（対象データ/期間/業務） | 測定/証跡                  | 判定者  | 失敗時の扱い（ロールバック/延期/代替手順） |
| ---------------- | ---------------------- | -------------------------------- | -------------------------- | ------- | ------------------------------------------ |
| _CRITERION_NAME_ | _MEASURABLE_CRITERION_ | _MEASUREMENT_SCOPE_              | _MEASUREMENT_AND_EVIDENCE_ | _JUDGE_ | _FAILURE_HANDLING_                         |

_TODO_: GO の最低条件を、上の表の項目名で記入する。

## 6. 体制・役割（GO判断含む）

| 役割               | 担当                   | 責務                  | 連絡/判断                            |
| ------------------ | ---------------------- | --------------------- | ------------------------------------ |
| 移行実行           | _EXECUTION_OWNER_      | _EXECUTION_DUTY_      | _EXECUTION_CONTACT_OR_DECISION_      |
| 照合               | _RECONCILIATION_OWNER_ | _RECONCILIATION_DUTY_ | _RECONCILIATION_CONTACT_OR_DECISION_ |
| GO/NO-GO の判断    | _DECISION_OWNER_       | _REFERENCED_CRITERIA_ | _POSTPONEMENT_DECISION_              |
| 移行後支援         | _POST_MIGRATION_OWNER_ | _POST_MIGRATION_DUTY_ | _POST_MIGRATION_CONTACT_OR_DECISION_ |
| エスカレーション先 | _ESCALATION_CONTACT_   | _ESCALATION_DUTY_     | _ESCALATION_CONDITION_               |

## 7. 移行リスクと対策

<!-- 重大リスクは、「検知/判断」に判断する役割と時点を書く。 -->

| リスク             | 影響          | 対策              | 検知/判断                |
| ------------------ | ------------- | ----------------- | ------------------------ |
| _RISK_DESCRIPTION_ | _RISK_IMPACT_ | _RISK_MITIGATION_ | _DETECTION_AND_DECISION_ |

## 8. カットオーバー概要（当日タイムライン/判定点/ロールバック方針）

_TODO_: 基準の時点 T が何を指すかを記入する。

| 時刻（相対）    | イベント     | 完了条件               | 判定点        | 失敗時の扱い       |
| --------------- | ------------ | ---------------------- | ------------- | ------------------ |
| _RELATIVE_TIME_ | _EVENT_NAME_ | _COMPLETION_CONDITION_ | _GO_POINT_ID_ | _FAILURE_HANDLING_ |

_TODO_: ロールバックの発動条件と復旧方針を記入する。

## 9. 移行後ハイパーケア方針

| 項目          | 方針                          |
| ------------- | ----------------------------- |
| 監視期間      | _HYPERCARE_PERIOD_            |
| 体制          | _HYPERCARE_TEAM_              |
| 対応範囲      | _HYPERCARE_SCOPE_             |
| 窓口/応答目標 | _CONTACT_AND_RESPONSE_TARGET_ |
| 旧システム    | _LEGACY_SYSTEM_HANDLING_      |

関連ドキュメント:

<!-- 作らない成果物は、行を消さずに「作らない」と理由、代わりに書いた場所を書く。 -->

- データ移行設計（`dmd-index`・`dmd-<term>`）: _DMD_LINK_OR_REASON_
- 移行テスト計画（`mtp-index`・`mtp-<term>`）: _MTP_LINK_OR_REASON_
- カットオーバー計画（`cop-index`・`cop-<term>`）: _COP_LINK_OR_REASON_
- 運用切替計画（`otp-index`・`otp-<term>`）: _OTP_LINK_OR_REASON_
