---
specdojo:
  id: specdojo:bes-index-template
  type: template
  status: ready
  rulebook: specdojo:bes-index-rulebook
  frontmatter_template:
    specdojo:
      id: _PROJECT_ID_:_LOCAL_ID_
      type: requirement
      status: draft
      rulebook: specdojo:bes-index-rulebook
      based_on: _BASED_ON_
      supersedes: []
---

# _DELIVERABLE_NAME_

_TODO_: 次の概要を基に、一覧の対象範囲（上位の概念データフロー図のどのプロセス領域か）と、一覧に含めない出来事を記入する: _DELIVERABLE_OVERVIEW_

起点イベントの出典は _OVERVIEW_CDFD_LINK_ とし、領域 ID・領域名・起点イベントの文言は同書を正本とする。

_TODO_: 一覧の利用者と使い道を記入する。

受けた後の手順は業務プロセス仕様（BPS）、判定規則は業務ルール（BR）、状態の意味と遷移は状態定義、事実データの構造・値・構文はデータモデルと schema に委ねる。一行で判定できない出来事は、個別の業務イベント仕様（BES）に書く。

## 1. 業務イベント一覧

<!-- 上位文書の起点イベントごとに行を足す。イベント ID は `bes-` に出来事の略称（英小文字・数字・ハイフン）を続ける。イベント名と「何が起きたか」は、成立した事実を過去形で書く。「いつ」は要求・確定・後処理のどの時点かを、「発生条件」は成立の仕方が複数あればその区別も書く。「事実データ」は発生時点で観測できる情報だけを業務上の概念名で書く。廃止したイベントの行は残し、イベント名に「（廃止）」を付け、理由・時期・後継 ID を発生条件に書く。 -->

| イベントID | イベント名   | 起点領域          | 何が起きたか       | いつ              | 誰が／何が      | 発生条件               | 事実データ     |
| ---------- | ------------ | ----------------- | ------------------ | ----------------- | --------------- | ---------------------- | -------------- |
| _EVENT_ID_ | _EVENT_NAME_ | _PROCESS_AREA_ID_ | _ESTABLISHED_FACT_ | _OCCURRENCE_TIME_ | _CAUSING_PARTY_ | _OCCURRENCE_CONDITION_ | _FACTUAL_DATA_ |

## 2. 個別仕様への詳細化

<!-- 個別の業務イベント仕様（BES）が無く、作る予定も無い場合は、章ごと削除する。 -->

次の表は、一覧の業務イベントのうち詳細化するものと、詳細を定める個別仕様の対応を示す。

<!-- 未作成の個別仕様は、ID をコード表記にして「未作成」と書く。範囲には、行の全体か、行の一部の成立の仕方かを書く。理由には、発生境界・時点・起点・発生条件・事実データ・相関のうち、一行で判定できない点を書く。 -->

| イベントID | 個別仕様              | 詳細化する範囲    | 詳細化の理由       |
| ---------- | --------------------- | ----------------- | ------------------ |
| _EVENT_ID_ | _INDIVIDUAL_BES_LINK_ | _DETAILING_RANGE_ | _DETAILING_REASON_ |

## 3. 未決事項と承認条件

<!-- 未決・推定の内容が無い場合は、章ごと削除する。 -->

### 3.1. 未決事項

<!-- 論点ごとに行を足す。判断待ちは `_UNDECIDED_`、仮置きは `_ASSUMPTION_` を先頭に付ける。影響と当面の扱いには、決まったときに直す行も書く。 -->

| 論点                         | 影響と当面の扱い              |
| ---------------------------- | ----------------------------- |
| _UNDECIDED_: _OPEN_QUESTION_ | _IMPACT_AND_INTERIM_HANDLING_ |

### 3.2. 照合の結果と確定入力として扱う条件

次の表は、一覧を下流の文書の確定入力にする前に行った照合の結果と、確定入力としての扱いを示す。

<!-- 照合していない行は、結果に「未実施」と書き、確定入力から除く範囲を扱いに書く。 -->

| 確かめたこと                                   | 結果                | 確定入力としての扱い    |
| ---------------------------------------------- | ------------------- | ----------------------- |
| 上位文書の全領域・起点イベントと有効行の対応   | _COMPARISON_RESULT_ | _FINALIZED_INPUT_RANGE_ |
| 必須列の空欄                                   | _COMPARISON_RESULT_ | _FINALIZED_INPUT_RANGE_ |
| イベント ID の形式と重複                       | _COMPARISON_RESULT_ | _FINALIZED_INPUT_RANGE_ |
| 各行からの発生・不成立の判定                   | _COMPARISON_RESULT_ | _FINALIZED_INPUT_RANGE_ |
| 詳細化の対応と個別の業務イベント仕様からの参照 | _COMPARISON_RESULT_ | _FINALIZED_INPUT_RANGE_ |
| 事実データとデータモデルの照合                 | _COMPARISON_RESULT_ | _FINALIZED_INPUT_RANGE_ |
