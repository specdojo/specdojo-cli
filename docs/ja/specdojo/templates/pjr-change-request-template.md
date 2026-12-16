---
specdojo:
  id: specdojo:pjr-change-request-template
  type: template
  status: draft
  frontmatter_template:
    specdojo:
      id: _PJR_DOCUMENT_ID_
      type: project
      status: draft
      rulebook: specdojo:pjr-rulebook
      part_of:
        - _PROJECT_ID_:pjr-index
      item_type: change-request
      item_status: open
      priority: medium
---

# _PJR-XXXX_ _CHANGE_REQUEST_TITLE_

## 1. 変更要求

| 項目     | 内容   |
| -------- | ------ |
| 要求内容 | _TODO_ |
| 申請者   | _TODO_ |
| 申請日   | _TODO_ |
| 変更理由 | _TODO_ |

## 2. 入力

<!-- 対話で得た前提・制約・委任範囲を記録する。完了・回答の判定条件とは分ける。 -->

-

## 3. 影響評価

<!-- 小さな変更はこの表だけで済ませる。影響調査を文書に分けたときは結論だけを書く。分ける目安と作り方は、プロジェクト登録簿 作成ルールの「変更要求と影響調査」に従う。 -->

| 観点         | 影響   |
| ------------ | ------ |
| スコープ     | _TODO_ |
| スケジュール | _TODO_ |
| コスト       | _TODO_ |
| 品質         | _TODO_ |
| 運用         | _TODO_ |

## 4. 審査・決定

| 項目     | 内容                              |
| -------- | --------------------------------- |
| 審査結果 | 承認 / 条件付き承認 / 却下 / 保留 |
| 決定者   | _TODO_                            |
| 決定日   | _TODO_                            |
| 実施条件 | _TODO_                            |

## 5. 実施追跡

| 項目     | 内容   |
| -------- | ------ |
| 実施担当 | _TODO_ |
| 実施期限 | _TODO_ |
| 完了条件 | _TODO_ |
| 対応結果 | _TODO_ |

## 6. 関連ドキュメント

<!-- 影響調査を文書に分けたときは、作った影響調査へのリンクをここに書く。 -->

- _TODO_: 根拠・影響先・追跡先を `[[doc-id]]` 形式で記載する。
