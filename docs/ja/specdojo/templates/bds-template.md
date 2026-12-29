---
specdojo:
  id: specdojo:bds-template
  type: template
  status: draft
  rulebook: specdojo:bds-rulebook
  frontmatter_template:
    specdojo:
      id: _PROJECT_ID_:_LOCAL_ID_
      type: ui
      status: draft
      rulebook: specdojo:bds-rulebook
      based_on: _BASED_ON_
---

# _DELIVERABLE_NAME_

<!-- 帳票名は「対象 + 観点 + 粒度」で識別できる名前にする。所属する索引がある場合だけ、Frontmatter に `part_of` を足す。 -->

## 1. 概要

_TODO_: 次の概要を基に、帳票が示す対象・期間・観点と、読み手が何を判断できるかを 1〜3 文で記入する: _DELIVERABLE_OVERVIEW_

## 2. 読み手と利用目的

次の表は、読み手ごとに帳票を使う目的と、帳票から判断することを示す。

<!-- 読み手ごとに行を足す。 -->

| 読み手        | 利用目的         | 帳票から判断すること |
| ------------- | ---------------- | -------------------- |
| _READER_ROLE_ | _PURPOSE_OF_USE_ | _READER_JUDGMENT_    |

対象外の用途: _OUT_OF_SCOPE_USE_AND_HANDOVER_

<!-- 対象外の用途には、引き渡し先も書く。無い場合は「なし」と書く。 -->

## 3. 出力の時期と契機

<!-- 契機の設定値は、定義ファイルや設計書を参照し、写さない。 -->

- 契機: _OUTPUT_TRIGGER_
- 対象期間: _PERIOD_START_AND_END_（時刻の基準: _TIME_ZONE_）
- 取りこぼし: _MISSED_OUTPUT_HANDLING_
- 再出力: _REOUTPUT_HANDLING_
- 手動出力: _MANUAL_OUTPUT_POLICY_

## 4. 出力形式と提供方法

<!-- CSV など機械で読む形式を出す場合は、文字コード・見出し行・区切り文字も書く。 -->

- 形式: _OUTPUT_FORMAT_
- 単位と提供方法: _OUTPUT_UNIT_AND_DELIVERY_
- 閲覧範囲: _AUDIENCE_RANGE_
- 保存期間: _RETENTION_PERIOD_
- 本文構成: _BODY_STRUCTURE_SOURCE_

<!-- 本文構成には、出力物自体の構成を定める rulebook を書く。無い場合は、本書の「表示項目」を正とすると書く。 -->

## 5. 対象範囲と元にする記録

_TODO_: 対象と対象外を、期間・対象の組織・状態・除外条件で記入する。取消や差し戻しを含めるかと、作成者が参照できない記録の扱いも記入する。

次の表は、帳票の元にする記録ごとに、用途・正本と、記録が欠けるときの扱いを示す。

<!-- 記録ごとに行を足す。まだ無い文書は、リンクにせずコード表記にする。 -->

| 記録          | 用途         | 正本                     | 欠けるときの扱い          |
| ------------- | ------------ | ------------------------ | ------------------------- |
| _RECORD_NAME_ | _RECORD_USE_ | _RECORD_SOURCE_OF_TRUTH_ | _MISSING_RECORD_HANDLING_ |

## 6. 表示項目

次の表は、帳票に載せる項目ごとに、意味と、元にする記録から値を確かめる方法を示す。

<!-- 判断に要る項目だけを行にする。区分は「見出し」「明細」「集計」「注記」など。区分が要らない帳票では、列ごと削除する。 -->

| No  | 区分            | 項目名      | 意味・定義                | 元にする記録  | 記録からの確かめ方    |
| --- | --------------- | ----------- | ------------------------- | ------------- | --------------------- |
| 1   | _ITEM_CATEGORY_ | _ITEM_NAME_ | _ITEM_MEANING_AND_FORMAT_ | _RECORD_NAME_ | _VERIFICATION_METHOD_ |

_TODO_: 明細がある場合は、並び順を記入する。

## 7. 集計・算出ルール

<!-- 算出がない帳票は、箇条書きを削除して「該当なし」と理由を書く。割合を出す場合は、分母と分子を書く。 -->

- 期間への割り当て: _PERIOD_ASSIGNMENT_RULE_
- 集計単位: _AGGREGATION_UNIT_
- _CALCULATED_ITEM_NAME_: _CALCULATION_FORMULA_
- 重複の扱い: _DUPLICATE_HANDLING_
- 端数の扱い: _FRACTION_HANDLING_

## 8. 例外と注意事項

次の表は、通常と異なる状況での帳票の扱いと、その後に誰が何をするかを示す。

<!-- 起こらない状況の行は削除し、ほかに起こる状況（締めの前後の違いなど）の行を足す。帳票の扱いには、作るかどうかと、何を表示するかを書く。 -->

| 状況               | 帳票の扱い                | 次の手                     |
| ------------------ | ------------------------- | -------------------------- |
| 対象が 0 件        | _OUTPUT_AND_DISPLAY_RULE_ | _RESPONSE_ROLE_AND_ACTION_ |
| 記録の欠落・不整合 | _OUTPUT_AND_DISPLAY_RULE_ | _RESPONSE_ROLE_AND_ACTION_ |
| 停止中に過ぎた回   | _OUTPUT_AND_DISPLAY_RULE_ | _RESPONSE_ROLE_AND_ACTION_ |
| 同じ期間の再出力   | _OUTPUT_AND_DISPLAY_RULE_ | _RESPONSE_ROLE_AND_ACTION_ |
| 出力の失敗         | _OUTPUT_AND_DISPLAY_RULE_ | _RESPONSE_ROLE_AND_ACTION_ |

## 9. メモ / 将来課題

<!-- 未作成の参照先・未確認の動作・未決事項がある場合は、行を足す。どれも無い場合は、章ごと削除する。 -->

| 項目        | 未整備事項と影響                         |
| ----------- | ---------------------------------------- |
| _OPEN_ITEM_ | _OPEN_ISSUE_IMPACT_AND_INTERIM_HANDLING_ |
