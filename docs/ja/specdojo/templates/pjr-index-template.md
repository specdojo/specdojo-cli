---
specdojo:
  id: specdojo:pjr-index-template
  type: template
  status: ready
  frontmatter_template:
    specdojo:
      id: _PROJECT_ID_:pjr-index
      type: project
      status: ready
      rulebook: specdojo:pjr-rulebook
---

# プロジェクト登録簿

Project Register

> このファイルは各 `pjr-XXXX-<topic>.md`（個票）から生成された一覧ビューです。正本は個票の Frontmatter であり、このファイルを手編集しても次回の `specdojo register build` で失われます。

この文書は、_PROJECT_ID_ プロジェクトのプロジェクト登録簿です。

プロジェクト進行中に発生する epic、TODO、要確認事項、リスク、課題、変更要求、決定事項、備忘、引き継ぎなどの管理対象を一覧化します。

記載ルール、項目定義、type / status / priority の定義は [[specdojo:pjr-rulebook]] に従います。
登録の判断、状態遷移、個票の作成などの使い方は [[specdojo:register-operation-guide]] を参照します。

## 1. 登録項目一覧

<!-- prettier-ignore -->
| ID | ステータス | タイトル | 説明 | 分類 | 優先度 | 担当 | 登録日 | 期限 | 完了日 | 結論 | 個票 | `depends_on` |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |

## 2. 派生ビュー

以下のファイルは、個票から生成される補助一覧です。
正本は各 `pjr-XXXX-<topic>.md` とし、派生ビューは正本の内容に従属します。

### 2.1. 登録簿内の補助一覧

- [[_PROJECT_ID_:pjr-views-by-status|台帳ビュー（状態別）]]
- [[_PROJECT_ID_:pjr-views-by-priority|台帳ビュー（優先度別）]]
- [[_PROJECT_ID_:pjr-views-by-owner|台帳ビュー（担当者別）]]
- [[_PROJECT_ID_:pjr-derived-items|登録項目の派生関係]]
- [[_PROJECT_ID_:pjr-dependent-items|登録項目の実行依存]]
- [[_PROJECT_ID_:pjr-epic-items|epic ごとの子項目]]
- [[_PROJECT_ID_:pjr-handoffs|引き継ぎ（handoff）の一覧]]
- [[_PROJECT_ID_:pjr-inbox|受信箱（よそから来た未仕分けの項目）]]

### 2.2. controls 全体の派生管理ビュー

- [[_PROJECT_ID_:pm-risk-register|リスク登録簿]]
- [[_PROJECT_ID_:pm-issue-log|課題ログ]]
- [[_PROJECT_ID_:pm-change-request-log|変更要求ログ]]
- [[_PROJECT_ID_:pm-decision-log|決定記録]]
