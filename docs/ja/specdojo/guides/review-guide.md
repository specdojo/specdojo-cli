---
specdojo:
  id: specdojo:review-guide
  type: guide
  status: ready
---

# レビューガイド

Review Guide

SpecDojo における review（レビュー）の進め方と、grade との分担を説明します。review は、grade が評価した成果物の品質を確定済みの事実として受け取り、このタスクを完了してよいかを判断する作業です。

**対象読者**

- SpecDojo の review plan を実行する担当者・エージェント、品質管理者

**この文書で分かること**

- grade と review の分担、review の入力、review plan・result の構成、verdict の記録、改善指示の扱い、成果物を ready にする条件

**次に読む文書**

- レビュー時の型の使い方は [[specdojo:ryu-guide|流（進め方）ガイド]]、plan・result の共通ライフサイクルは [[specdojo:plan-result-lifecycle-guide|plan/resultライフサイクルガイド]] を参照してください。

最初に review を実行する場合は、`レビューの位置づけ`、`review plan と review result`、`完了と確定` を読めば実施できます。grade が評価する観点の定義は `grade が評価する観点`、改善指示の転記判断は `レビュー結果の記録`、手動で agent へ依頼する場合の文面は `Agent への指示テンプレート` を参照してください。

## 1. レビューの位置づけ

review が何を判定する活動か、何を入力とするか、grade・機械検証とどう分担するかを示します。

### 1.1. レビューの役割

grade と review は判定する対象が異なります。2 つは重複する評価ではなく、別の問いに答えます。

| 経路   | 判定対象     | 出力                             | 問い                     |
| ------ | ------------ | -------------------------------- | ------------------------ |
| grade  | 成果物       | grade（verdict・score）・finding | この文書の品質はどうか   |
| review | タスクの成果 | verdict（完了可否）・改善指示    | この作業を完了してよいか |

品質が低くても今回のタスクの範囲では完了してよい場合があり、品質が十分でもタスクが要求したことを行っていなければ完了できません。review はこの違いを判断します。

- 同じ対象を同じ基準で 2 回評価しません。完全性・整合性・妥当性・検証可能性・追跡可能性といった成果物の品質は、grade が観点ごとに評価します。
- review は、観点ごとの判定を付け直さず、grade が検出済みの finding を改めて指摘しません。評価結果に疑義がある場合は、疑義の内容と再評価が必要な理由を改善指示に記録します。
- タスクの完了条件は、対象プロジェクトの成果物カタログに定義された `done_criteria` を正とします。充足の判定が評価結果にある場合は、それを事実として用います。

### 1.2. レビューの入力

review では次を入力として扱います。確認に用いる文書は review plan に記載されたものに限ります。

| 入力           | 正本ファイル                                         | 役割                                                                           |
| -------------- | ---------------------------------------------------- | ------------------------------------------------------------------------------ |
| 評価結果       | grade result サイドカー                              | grade の verdict・score・観点ごとの level・finding。review plan にも提示される |
| review plan    | `execution/runs/schedule/<task-id>/<run-id>/plan.md` | 対象成果物、評価結果、完了条件、進め方を固定する                               |
| 実行記録       | 先行する edit タスクの result                        | 何を変更し、どの検証を実行したか                                               |
| 対象成果物     | -                                                    | 変更内容を確かめる対象の Markdown / YAML / JSON など                           |
| 成果物カタログ | `dct-*.yaml`                                         | 成果物、依存関係、`done_criteria`（text / roles / viewpoint）を定義する        |
| 関連成果物     | -                                                    | `depends_on` 成果物とプロジェクトコンテキスト                                  |
| 登録簿         | `generated/pjr-index.md`                             | 未解決事項、課題、リスク、変更要求、決定の転記先                               |

### 1.3. grade・機械検証・review の分担

機械で確認できることと成果物の品質は、review の判断の前に確定させます。

| 確認対象               | 主な方法                |
| ---------------------- | ----------------------- |
| YAML / JSON の必須キー | JSON Schema             |
| 型、enum、ID形式       | JSON Schema             |
| Markdown の基本構造    | lint、custom validator  |
| リンク、参照先         | custom validator        |
| IDの一意性             | custom validator        |
| 生成物の同期           | generate command、diff  |
| 成果物の品質           | grade（観点ごとの評価） |
| タスクの完了可否       | review（verdict）       |
| 判断責任               | human approver          |

機械検証で失敗した成果物は、review の前に修正します。

### 1.4. 共通観点とプロジェクト差分

レビュー観点の共通正本は [[specdojo:pm-review-viewpoints|共通レビュー観点一覧]] です。プロジェクトの `viewpoints_path` は共通正本の全量コピーではなく、次の差分だけを保持します。

- `extends: specdojo:pm-review-viewpoints` で共通正本を 1 段だけ継承します。多段継承は行いません。
- `categories`、`coverage_types`、`severity_levels`、`verdict_definitions`、`viewpoints` は `id`、`role_viewpoint_sets` は `role` が同じ項目を全体上書きし、新しいキーを追加します。
- `disabled` は共通項目または追加項目を解決結果から除外します。同じキーの upsert と無効化は同時に宣言できません。
- 解決順序は「共通正本 → プロジェクト upsert → `disabled`」で固定です。

標準ロールは PO、PM、BA、ARC、DEV、QE、UX、OPS です。独自ロールを使うプロジェクトは、その Role code を [[specdojo:people-and-organization-definition-standard|人と組織の定義標準]] の「独自のロールを足す」の形で `pm-roles.yaml` に定義したうえで、同じ role の `viewpoints` と `role_viewpoint_sets` をプロジェクト差分へ追加します。既存の全量形式は互換入力として読み込めますが、`config scaffold --viewpoints` が新規生成するのは差分形式です。

## 2. grade が評価する観点

観点（viewpoint）は grade が成果物を評価するための定義です。本章は、観点がどの方向から成果物をたどり、何の型を確認するかを示します。

### 2.1. 評価の基本パス

観点の評価は 3 つのパスで行います。

#### 2.1.1. 上位から下位へ

上位成果物の目的、要求、制約が下位成果物に展開されているかを確認します。

主に検出するもの

- 上位要求に対応する要件や仕様がない
- 重要な制約が設計や運用に反映されていない
- 非機能、例外、運用、監査の観点が下位成果物で消えている

#### 2.1.2. 下位から上位へ

下位成果物の記述に、上位根拠のない機能、仕様、設計判断が混ざっていないかを確認します。

主に検出するもの

- 根拠のない仕様追加
- スコープ外の設計判断
- agent の推測による機能追加
- 成果物間で説明されていない制約や例外

#### 2.1.3. 横断観点

成果物の種類にかかわらず、抜けやすい観点を横断して確認します。

主に確認するもの

- ステークホルダー
- 利用シーン
- 業務イベント
- 例外・異常系
- 権限・責務
- 状態遷移
- 入出力・データ
- 外部連携
- 非機能要求
- 運用・保守
- 監査・証跡
- 受入条件
- トレーサビリティ

### 2.2. coverage_types の使い方

`coverage_types` は、観点が「何の型を確認するか」を表す語彙です。

`coverage_types` は観点そのものではなく、評価の探索軸です。たとえば `vp-ba-requirements-completeness` は、`stakeholder`、`exception_case`、`non_functional`、`traceability` など複数の型にまたがって抜け漏れを確認します。観点定義の `coverage_types` は grade の評価で使われ、review result には記録しません。

### 2.3. 要求・要件・仕様の評価

要求、要件、仕様のヌケモレや間違いは、成果物単体だけでは検出しにくいものです。観点は隣接成果物との対応を確認します。各概念（要求 / 要件 / 仕様 / 設計 / 実装）の定義と、Why → What → How のトレース欠落・粒度混在などの典型的な失敗は [[specdojo:needs-to-implementation-philosophy|要求から実装までの考え方]] を正本とし、評価観点の土台にします。

| 対象 | 主な確認                                                                         |
| ---- | -------------------------------------------------------------------------------- |
| 要求 | 業務目的、利用者、業務イベント、制約、成功条件、非機能、運用要求が抜けていないか |
| 要件 | 要求から機能・非機能・権限・データ・受入条件へ展開されているか                   |
| 仕様 | 要件に対する画面、API、状態、業務ルール、例外、データ、検証条件が明確か          |
| 設計 | 仕様を実現する構造、制約、責務、データ、外部依存、運用方法が明確か               |
| 運用 | 公開後の変更、問い合わせ、障害対応、監査、保守の扱いが明確か                     |

### 2.4. grade と共有する評価属性・rubric

viewpoint は継続品質評価 `specdojo grade` の正本で、すべての viewpoint が grade の対象です。review plan も同じ観点定義から完了条件の適用を判定するため、grade 専用の別観点 ID は作りません。各 viewpoint の次の属性が、判定の経路と適用先を決めます。

| 属性             | 決めること                                           | 省略した場合              |
| ---------------- | ---------------------------------------------------- | ------------------------- |
| `evaluation`     | 判定の規準の所在。判定の実行経路を選ぶためにだけ使う | 省略できない              |
| `grade_targets`  | 評価経路の大分類（`kata` / `deliverable`）           | kata と成果物の両方に適用 |
| `document_kinds` | rulebook ID による文書種類の細分類                   | 全種類に適用              |

`grade_targets` と `document_kinds` の両方を指定した場合は、双方を満たす文書だけを対象にします。`document_kinds` の宣言は grade plan と review plan の両方が使います。旧フィールド `continuous` は削除済みで、観点定義に残っていると読み込みがエラーになります。

`evaluation` は「判定に必要な根拠がどこにあるか」ではなく、「何が正しいかを決める規準がどこにあるか」で区分します。観点を追加するときは、`check` の文言に何と比べるかが書かれているかで判定します。

| `evaluation`    | 規準の所在                                                                      | `check` の文型の例                                    | grade での実行経路                     |
| --------------- | ------------------------------------------------------------------------------- | ----------------------------------------------------- | -------------------------------------- |
| `deterministic` | 機械可読な規則（schema、lint）                                                  | schema と整合しているか、文書体系と整合しているか     | コードで判定する                       |
| `referential`   | 他の文書、宣言された定義（`done_criteria` など）、または `check` 自身が書く規準 | …と矛盾していないか、`done_criteria` を満たしているか | agent へ渡す。突き合わせ先を指示する   |
| `discretionary` | 判定者が持ち込む。文書に規準がない                                              | 必要な範囲で明示されているか、使える粒度か、分かるか  | agent へ渡す。判定の安定性は保証しない |

「必要十分」「適切な粒度」のような十分性の語を含む観点でも、`check` が判定規準を書き込んでいれば `referential` です。`discretionary` の観点は、`check` に規準を書き込むことで `referential` へ移せます。`evaluation` は実行主体を表しません。旧値 `agent` / `human` は削除済みで、読み込むと新しい値を示すエラーで失敗します。

文書の種類は Frontmatter の `specdojo.rulebook` を正本とします。rulebook 文書は自身の `specdojo.id`、template 文書は `frontmatter_template.specdojo.rulebook` から種類を解決するため、同じ型に属する rulebook / recipe / sample / template / 成果物は同じ rulebook ID で判定されます。`rulebook: none`、未設定、`undecided`、`not-needed` は未分類です。

`document_kinds` の各項目は次のように働きます。

- `include`: 列挙した種類だけへ適用します。`exclude` とは同時に指定できません。
- `exclude`: 列挙した種類を除外します。
- `unclassified`: 未分類文書の扱いです。既定では適用し、`unclassified: exclude` を明示した観点だけ除外します。
- `confirmed_default`: `include` / `exclude` に載せない rulebook を、既定の結果のままにすると判断した記録です。適用判定は変えません。同じ rulebook を `include` / `exclude` と重ねて書くことはできません。

`include` または `exclude` で rulebook ID を列挙した観点は、すべての rulebook の扱いを判断済みにします。`unclassified` だけを宣言した観点は対象外です。rulebook を追加・改名したときの更新と判断漏れの検証は、[[specdojo:rulebook-authoring-standard|Rulebook 記述標準]] の `運用ルール` に従います。

文書の score と verdict は、共通正本の `grade_rubric`（現在の版は `grade-rubric-v3`）から次のように決まります。

- 観点の score は `level × 25` です。level 0-4 は category を跨いで共有します。
- 文書の score は、category ごとの score（観点の level 平均 × 25）を `weights` の重みで加重平均した値です。重みは kata と成果物で別に持ち、文書に適用される観点が 1 つもない category は加重平均から外します。
- 文書の verdict は、blocker があれば `fail`、major があるか score が `pass_score`（75）未満なら `needs-work`、それ以外は `pass` です。75 は level 3（軽微な課題）の score に当たります。
- 観点の category に重みがない rubric は、grade の実行時にエラーで失敗します。

rubric の版が異なる grade result は、score・verdict を比較できません。旧版の結果は、現在品質の根拠や傾向比較に使う前に `grade list --rubric-outdated` で列挙して再評価します。`--changed-only` は rubric の違いを検出しません。

grade は継続監視の最新スナップショット、review result は完成時の合意形成履歴です。Kata の grade は schedule strategy の approach 導出に使われますが、完成時の合意形成や最終承認を代替しません。

#### 2.4.1. 成果物 grade と review result の責務境界

成果物の現在品質と変更後の再評価は `grade run --target deliverable`（対象を選ぶだけなら `grade list --target deliverable`）を正とします。成果物カタログの `done_criteria` も、grade が score とは独立して条件ごとに充足を判定します。

次の結果は、現在品質の根拠に使いません。

- 保存された `content_hash` が、現在の成果物ファイル全体のハッシュと一致しない grade。
- 本文は変わっていなくても、観点が突き合わせる他の文書（成果物カタログやメンバー定義など）が評価後に変わった grade。
- 実行後に成果物が変更された review result。

これらの grade は `grade list --target deliverable --changed-only` で選べます。検出の仕組みと検出しない変更は [[specdojo:command-reference-grade|CLIコマンドリファレンス（grade）]] の「grade」を参照します。

実装を根拠にする文書（成果物カタログで `evidence_refs` を宣言した文書）は、実装の変更でも古くなります。`trace stale` の一覧に出た文書は、直すなら edit と grade で、直さなくてよいなら `trace confirm` で理由を残して記録を更新します。commit の hook と CI の `trace touched` の警告は、「この commit の後に、その文書を照らし直す」合図として読みます。仕組みとコマンドの使い方は、同じリファレンスの「trace」を参照します。

review result は特定時点に誰が何を確認し、どの合意を行ったかを残す不変の履歴です。既存 review result は削除・移行せず、最新状態の判定には利用しません。Schedule の標準フローで確定の前に置く完成版レビュー（phase set `review-pass`。[[specdojo:schedule-design-guide|Schedule設計ガイド]] を参照）のタスクと gate `G-*-review-pass` は、人の合意形成・最終承認のゲートとして維持し、継続品質の再評価は grade が担います。これにより二つの結果を同じ最新状態として同期させる必要をなくします。

文書の責務と分量を扱う次の 2 つの観点は、判定の規準を [[specdojo:pm-review-viewpoints|共通レビュー観点一覧]] の `check` に置き、運用では次のように扱います。

- `vp-arc-single-responsibility`: 複数主題の案内自体を責務とする index、catalog、overview は `document_kinds.exclude` で対象外にし、判定文へ例外を混在させません。grade はファイル作成や ID 採番を行わず、人が finding の境界候補を確認して分割の採否と PJR 起票を判断します。起票後は新規ファイル、成果物カタログ、参照元、対応する sample・recipe・template の変更を通常の edit task として扱います。
- `vp-arc-conciseness`: Markdown の文書では、機械で測った大きさの指標が `grade_rubric.size_limits` の上限を超えると「大きさの指標:」で始まる finding が付きます。長さだけでは減点せず、削れる箇所が minor 以上の finding で示されなければ note に下がります。上限はプロジェクトの観点定義の `grade_rubric` で変えられます。指標の内訳は [[specdojo:command-reference-grade|CLIコマンドリファレンス（grade）]] の「grade」を参照します。

## 3. review plan と review result

SpecDojo の review は、review plan を作ってから実施し、review result を残します。

review plan は `specdojo exec plan` または `specdojo exec run` が必要時に生成します。review result は `specdojo exec claim` 時に scaffold され（`specdojo exec run` が claim を兼ねる場合も含む）、`specdojo exec run` または人の作業によって Frontmatter + Markdown 形式で更新します。

```text
edit タスク（成果物を作る・直す）
  ↓
grade（成果物を評価する。評価結果が最新なら再実行しない）
  ↓
exec plan / exec run → review plan（execution/runs/schedule/<task-id>/<run-id>/plan.md。評価結果を提示する）
  ↓
human / agent review（タスクの完了可否を判断する）
  ↓
review result（execution/runs/schedule/<task-id>/<run-id>/result.md）
  ↓
完了 / 再評価 / 再計画
```

review plan は「このタスクの完了可否を何に基づいて判断するか」を固定します。review result は「どの評価結果と実行記録を照合し、どの verdict を選んだか」を記録します。

| 成果物        | 役割                                                                                      |
| ------------- | ----------------------------------------------------------------------------------------- |
| review plan   | 対象成果物、評価結果（grade の verdict・finding）、完了条件、進め方、完了手順を定義する   |
| review result | 評価結果の確認、判断根拠、未充足事項・改善指示、approach に応じた確認、verdict を記録する |

### 3.1. edit plan の完了の狙い

通常の成果物編集を行う edit plan は、観点別の自己レビューを行いません。代わりに、`done_criteria` を「完了の狙い」として素の箇条書き（観点・coverage なし）で提示し、編集者は rulebook / recipe / sample / template と「進め方」に沿って記述する中で、その狙いを満たすことを目指します。

- 品質の担保は rulebook（必須項目・禁止事項）・recipe（書き方・レビュー観点・仕上げチェック）・sample・template が担います。
- `done_criteria` の一次判定は、後続の grade が行います。
- maintenance 系 approach は対象と判定基準が異なるため、完了の狙いの提示は行いません。

edit plan で観点別の自己レビューを行わないのは、各観点を満たそうとして成果物へ過剰な記述を挿入する副作用を避けるためです。review task では成果物を修正せず、第三者的な立場で判断します。

### 3.2. review 前段の grade

`specdojo exec run` は、`mode: review` のタスクの plan を生成する前に、runner 自身が評価対象へ grade を実行します。executor（review を行う agent）には grade を実行させません。評価の独立性を保つためです。

この自動 grade は同じ npm package の `grade run` を使います。開発用スクリプトの配置は不要です。選択した review agent の実体名と起動設定を引き継ぎ、対象 1 件の plan 生成・評価・サイドカー反映を実行します。成果物の grade には project の `catalog_path` が必要です。単独の実行や部品ごとの手順は [[specdojo:command-reference-grade|CLIコマンドリファレンス（grade）]] を参照してください。

評価対象と `--target` は次のように決まります。

- 評価対象は成果物です。`approach` が `rulebook-maintenance` / `recipe-maintenance` / `sample-maintenance` / `template-maintenance` の場合は、見直した型そのものが評価対象になります（`--target kata`）。
- 評価対象が型の文書（`docs/ja/specdojo/` の `rulebooks` / `recipes` / `samples` / `templates` 配下）か、成果物が `domain: kata` の成果物カタログ（`dct-kata` など）にある場合は、`approach` にかかわらず `--target kata` で評価します。review plan の「grade の対象種別」も同じ値になります。評価結果サイドカーは 1 文書に 1 つのため、同じ文書を `deliverable` と `kata` で評価すると後の評価が上書きし、鮮度の確認が常に最新でないと出るためです。

実行と失敗時の扱いは次のとおりです。

- 評価対象の `content_hash` が既存の評価結果サイドカーの `content_hash` と一致し、評価の根拠も評価の時点から変わっていない場合は、grade を再実行せず既存の評価結果を使います。どちらの場合も評価は 1 回です。
- 評価の根拠は、サイドカーの `source_hashes` に記録したものです。成果物の依存先、宣言した rulebook、書き方の標準、評価対象に適用される観点とルーブリック、観点が宣言した突き合わせ先を、内容のハッシュで比べます。依存先や型を採点し直しただけでは、変わったとみなしません。記録のない根拠は鮮度を確かめられないため、変わったとみなします。ただし観点の記録がない古い結果は、ルーブリックの版だけを比べます。npm package に同梱した rulebook の変化は対象にしません。
- grade は `grade run --path <対象文書>` で評価対象 1 件に絞って実行します。評価対象を解決できない場合と `--dry-run` の場合は実行しません。
- grade が失敗した場合は、別の run ID で合計 3 回まで試します。それでも失敗した場合も review は止めず、実行の結果と評価結果の鮮度を review plan に示し、review が verdict（`grade-stale` / `grade-unavailable` など）として記録します。ただし runner はそのタスクを done にせず blocked にし、失敗の理由と次の操作を block の理由と result の `block_reason` に残します。
- 評価不能（grade が再試行の後も失敗した場合と、verdict が `grade-unavailable` の場合）の block の理由には、停止の範囲を `scope=`、補完の担当を `owner=` で足します。止めるのはその review タスクの完了と、それに依存するタスクです。担当は schedule のタスクの `owner` で、無いときは `owner=undetermined` と理由を書きます。block の理由は自由記述のままなので、この 2 つが無い以前の記録もそのまま読めます。
- review の段では、executor が `grade list` の `--changed-only`・`--dependency-changed`・`--rulebook-changed`・`--standard-changed` による鮮度の確認を失敗として記録しても、runner はそれだけでは block にしません。鮮度は review の verdict で判断します。ほかの検証の失敗は block します。
- schedule の review を再開するとき（reporter や executor からの再開）も、runner は review の agent より前に grade を確かめます。worktree の評価結果サイドカーが root の最新と違う場合は、exec branch へ取り込む commit を作ります。plan の評価結果の節は前回の実行の時点のままなので、再開の時点の評価結果を agent への指示に足します。取り込みがあった reporter からの再開では、古い grade で判定した executor の結果を使い回さず、executor から流し直します。
- 自動 grade は `--if-busy wait` で同一 project の実行終了を待ち、`--isolate-pipeline-state` で再試行状態を run 内へ分離します。同じ秒に複数の型を評価しても run ID が衝突しないよう、対象パスの識別子を含めます。

Schedule の intent が `improve-kata` / `bootstrap-kata-set` の場合は、review の `approach` にかかわらず、代表成果物に加えて rulebook と宣言済みの sample・recipe・template も順に grade します。

- 複数の sample はすべて対象です。sample が `not-needed` なら除外します。
- 代表成果物が宣言済みの型と同じ文書の場合は、1 回だけ評価します。
- 型すべての最新 grade が `pass` であることを追加完了条件とします。満たさない場合は次の表の verdict とし、`complete-with-findings` による迂回はできません。runner も result の完了判定をこの条件で制限します。

| 型の grade の状態                                                               | verdict             |
| ------------------------------------------------------------------------------- | ------------------- |
| `needs-work` / `fail`                                                           | `incomplete`        |
| 未評価・古い結果・参照未解決（未宣言、`undecided`、`bootstrap_scope` の未解決） | `grade-stale`       |
| 読取不能                                                                        | `grade-unavailable` |

### 3.3. 完了の記録の前の対象の照合

schedule の review と、その場で実行する review plan（`exec run --task` / `--plan`）では、runner が review の開始時に対象の内容のハッシュを取り、完了を記録する前にもう一度比べます。review の担当の申告には頼りません。

- 対象は、grade の評価対象、タスクが複数の成果物を対象に持つ場合はそのすべて、型の整備の schedule では rulebook と宣言済みの sample・recipe・template です。
- 統合先の作業ツリーと、隔離実行では task worktree の両方を比べます。プロダクトのリポジトリの文書（`<repo>:<path>`）も同じです。未 commit の編集も変化に数えます。
- 対象のファイルだけを比べるため、review が書く result と実行の記録では止まりません。対象がディレクトリの場合は、Git が無視するファイルと `execution_path` の下を除きます。

runner は次の順に調べ、止まる理由が見つかったら後は調べません。理由が重なっても、残るのは最初の理由だけです。

1. review の保留。grade の失敗、`grade-stale` / `grade-unavailable` / `changed-during-review` の verdict、後ろに人の確定のタスクがない `incomplete`、読めない verdict が当たります。後の 2 つで止まるのは schedule のタスクだけです。
2. 対象の変更。
3. result の未記入と、frontmatter の改変。

1 で止まった review では、対象も変わっていても、verdict を `changed-during-review` に書き換えません。

型の整備の schedule では、1 の前に、型の grade の状態に合わせて `complete` と `complete-with-findings` の verdict を書き換えます。review を実行した作業ツリーの型が review 中に変わると、grade も古くなるため、verdict は `grade-stale` になり、その理由が残ります。隔離実行で統合先の型だけが変わったときは、task worktree の grade は最新のままなので、2 に当たります。

2 に当たると完了を記録せず、result の verdict を `changed-during-review` に書き換えてタスクを blocked にします。変わった文書・場所と次の操作は、block の理由と result の `block_reason` に残ります。exec branch には変更前の内容が残るため、`exec resume` では続けられません。`exec release` で着手を解放し、review を最初から実行してください。review が task worktree の対象を書き換えていた場合、その変更は統合されず、次の実行の前に退避されます。

### 3.4. review plan の生成

review plan は `specdojo exec plan` または `specdojo exec run` によって機械生成します（`mode: review` のタスクが対象）。`exec refresh` は Ready などの実行状態を更新しますが、plan は生成しません。`exec plan` は grade を実行せず、その時点の評価結果を提示します。

主な入力

- 成果物カタログの `local_id`、`path`、`depends_on`、`done_criteria`
- 評価対象の評価結果サイドカー（grade result）
- 共通正本と `pm-review-viewpoints.yaml` の差分を解決した `viewpoints`（完了条件の適用判定に使う）
- 対応する rulebook
- `sch-strategy-<track>.yaml` が宣言する `mode: review` フェーズ

review plan の `評価結果` 章には、評価結果を確定済みの事実として次を提示します。

- runner の grade 実行の結果（実行した / 評価結果が最新のため省略した / 失敗した / 実行していない）
- 鮮度（評価対象の `content_hash` と評価の根拠が、評価の時点と同じか）。内容が違う場合は、提示する評価結果が変更前の内容に対するものであることを明示する。根拠が違う場合は、変わった根拠を `source_hashes` のキー（例: `dependency:<local_id>`、`rulebook`）で示す
- grade の `verdict`、`score`、`graded_at`、finding 件数
- grade が判定した全観点の level と score。観点の区分（`evaluation`）で提示を絞らない
- finding（ID、severity、観点、行、内容）

### 3.5. review plan の配置

review plan は `<execution_path>/runs/schedule/<task-id>/<run-id>/plan.md` に生成します（register の post-review では `runs/register/<項目 ID>/<run ID>/plan.md`）。`<execution_path>` はプロジェクトの実行ディレクトリ（例: `execution`）を指します。

例

```text
execution/runs/schedule/T-LAUNCH-prj-overview-030/<run-id>/plan.md
```

### 3.6. review plan の構成

review plan は Frontmatter と本文セクションで構成します。`on_critical_path` はクリティカルパス上のときだけ `true` を出力し、それ以外では項目を省きます。

```yaml
specdojo:
  id: <project-id>:xrp-<run-id>
  type: exec-plan
  rulebook: none
  task_id: <task-id>
  name: <フェーズ名>
  mode: review
  status: ready
  project_id: <project_id>
  owner: <Role code>
  on_critical_path: true
  approach: <approach>
  targets:
    - <doc-id>
```

`<run-id>` が指す値は、使う場所で異なります。規則の正本は [[specdojo:plan-result-lifecycle-guide|plan/resultライフサイクルガイド]] の「run ID」です。

- 文書 ID（`xrp-<run-id>` / `xrr-<run-id>`）では、項目 ID を含む run ID `<項目 ID>-<UTC>-<識別子>` を小文字にしたものです。review result の id も review plan と同じ run ID から作ります。
- パス（`runs/schedule/<task-id>/<run-id>/`）では、run ID から先頭の項目 ID を除いた `<UTC>-<識別子>` です。

| セクション             | 内容                                                                                       |
| ---------------------- | ------------------------------------------------------------------------------------------ |
| このフェーズで行うこと | フェーズ説明。このタスクが何を求めたか                                                     |
| 対象成果物             | 対象パス、`depends_on`、rulebook、対応する review result のパス                            |
| 評価結果               | 評価対象、`--target`、評価結果サイドカー、runner の grade 実行結果、鮮度、評価値と finding |
| 完了条件               | `done_criteria` を完了条件として照合する表                                                 |
| 進め方                 | `approach` に応じた確認と、参照してよい文書の範囲                                          |
| 完了手順               | 鮮度確認、verdict の選択、review result への記入手順                                       |
| 異常終了の条件         | review 自体を完了できない場合の扱い                                                        |

判断の手順と verdict の定義は、plan に注入される共通規約の `review の判断手順` を正本とします。plan が手元にない場合は、SpecDojo のパッケージにある `docs/ja/specdojo/exec-templates/xrp-common-conventions-template.md` で読めます。

### 3.7. review execution

人または agent は review plan に従って review します。`<execution_path>/runs/schedule/<task-id>/<run-id>/result.md`（register の post-review では `runs/register/<項目 ID>/<run ID>/result.md`）は `specdojo exec claim` の時点で scaffold される（手動 claim でも `exec run` 経由の claim でも同様）ため、agent または人はそこに結果を記入します。

schedule のタスクを agent に review させる場合、`exec run --task <task-id>` なら、plan の生成の前に「review 前段の grade」の自動 grade が動きます。生成済みの review plan を渡す `exec run --plan` では plan を生成しないため、自動 grade は動きません。`--plan` を使う場合は、次の順に実行して評価結果を先に最新にします。

1. `grade run` で評価対象を評価します。型の文書では `--target kata` にします。
2. `exec plan` で、最新の評価結果を提示した review plan を生成します。
3. `exec run --plan` に executor と reporter を指定し、2 段で review を実行します。

```bash
# 1. 評価結果を最新にする
npx specdojo grade run --target deliverable --project <project-id> --path <対象文書> --run-id <grade-run-id>

# 2. review plan を生成する
npx specdojo exec plan --project <project-id> --task <task-id>

# 3. review を 2 段で実行する
npx specdojo exec run --project <project-id> --plan <execution_path>/runs/schedule/<task-id>/<run-id>/plan.md \
  --executor-by <executor-nickname> --reporter-by <reporter-nickname>
```

review で `approach` に応じて何を確かめるかは、plan の `進め方` と [[specdojo:ryu-guide|流（進め方）ガイド]] に従います。判断は、`review plan の構成` に示した共通規約の `review の判断手順` に沿って進めます。agent は最終承認、公開可否判断、説明責任を担いません。

### 3.8. review result の構成

review result は `<execution_path>/runs/schedule/<task-id>/<run-id>/result.md`（register の post-review では `runs/register/<項目 ID>/<run ID>/result.md`）に生成・更新します。

```yaml
specdojo:
  id: <project-id>:xrr-<run-id>
  type: exec-result
  task_id: <task-id>
  mode: review
  status: in_progress | complete | blocked | superseded
  project_id: <project_id>
  plan_ref: runs/schedule/<task-id>/<run-id>/plan.md
  started_at: <ISO8601>
  completed_at: <ISO8601>
  agent: <member nickname>
  targets:
    - <doc-id>
```

| セクション            | 記入する内容                                                                                                                                                  |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 評価結果の確認        | 鮮度確認で実行したコマンドと出力、grade の `verdict` / `score` / finding 件数。評価結果が最新でない、または評価不能の場合は、その事実と理由                   |
| 判断根拠              | 照合した変更内容・plan・実行記録・完了条件（`done_criteria`）・finding と、verdict を選んだ理由。finding が残るのに完了とした場合は、それが完了を妨げない理由 |
| 未充足事項・改善指示  | このタスクの完了に何が足りないか、次に何をすべきか。finding が残るのに完了とした場合の改善指示も書く。grade の finding は書き写さない                         |
| approach に応じた確認 | `approach` に応じて確認した内容                                                                                                                               |
| decision              | `verdict`（タスク完了可否の 6 値。値の一覧は次のとおり）                                                                                                      |

`verdict` は `complete` / `complete-with-findings` / `incomplete` / `grade-stale` / `grade-unavailable` / `changed-during-review` のいずれかです。`pm-review-viewpoints.yaml` の `verdict_definitions` も同じ 6 値を定義します。各値を選ぶ条件は、`review plan の構成` に示した共通規約の表に従います。verdict が `complete` 以外でも、review result を記録できた場合は正常終了します。runner は verdict に応じて再評価または再計画へ進みます。schedule のタスクでは、`grade-stale` / `grade-unavailable` / `changed-during-review` の review を done にせず blocked にします。verdict の行が無いか、値が 6 値のどれでもない review も blocked にし、読めなかった値と次の操作を block の理由に残します。

`incomplete` の review は、同じ成果物の後ろに人の確定のタスクがあるかで扱いが分かれます。人の確定のタスクは、その review に直接または間接に依存し、`execution: human` で `approach` が `finalize` か `bootstrap-finalize` のタスクです。中止または完了済みのものは数えません。

| 後ろの人の確定のタスク | `incomplete` の review の扱い                                                                                                        |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| ある                   | done にします。未充足の扱いは、人が確定のタスクで判断します                                                                          |
| ない                   | done にせず blocked にします。block の理由に、直す点（review result の未充足事項・改善指示）を `fix=`、次の操作を `need=` で残します |

止まった review は、未充足を直してから claim を解放し、review を実行し直します。直す作業がそのタスクに収まらないときは、`specdojo register add` で起票します。runner は登録簿の項目を自動では作りません。`complete` と `complete-with-findings` の扱いは、後ろの確定のタスクの有無で変わりません。

schedule に無い review（`exec run --plan` に渡した plan など）は、後ろに確定のタスクが付かないため、`incomplete` でも blocked にしません。未充足の扱いは、review を流した人が review result を読んで判断します。verdict を読めないときも同じです。schedule を読めないときは、schedule に無いと確かめられないため blocked にします。

### 3.9. grade の結果を review の入力にする規則

判定の語彙は判定対象ごとに分け、同じ対象を判定する語彙だけを一つにします。

| 語彙                                                                             | 判定対象               | 値                                 |
| -------------------------------------------------------------------------------- | ---------------------- | ---------------------------------- |
| grade の文書 `verdict`                                                           | 成果物の品質           | `pass` / `needs-work` / `fail`     |
| grade の観点 level                                                               | 観点ごとの成果物の品質 | 0-4                                |
| review result の `verdict`、`pm-review-viewpoints.yaml` の `verdict_definitions` | タスクの完了可否       | `review result の構成` に示す 6 値 |

grade の語彙は review の語彙へ統一しません。grade の結果は、次の規則で review の入力になります。

- `grade_rubric` の `review_verdict` は、観点の level が review の判断に与える起点です。level 4 は `complete`、level 3 は `complete-with-findings`、level 0-2 は `incomplete` を起点とします。
- review は、このタスクの範囲と完了条件に関わる観点の level から最も制限の強い起点を選び、変更内容・plan・実行記録・完了条件と照合して verdict を確定します。
- 起点と異なる verdict を選ぶ場合は、理由を判断根拠に記録します。たとえば level 2 の finding がこのタスクの範囲外で完了を妨げない場合は `complete-with-findings` を選び、その理由を記録します。起点が `complete` でも、plan または完了条件に未充足事項があれば `incomplete` とします。
- `grade-stale` / `grade-unavailable` / `changed-during-review` は grade の level からは決まらないため、写像に含めません。鮮度の確認と評価不能の判定で決めます。

旧来の語彙は読み込み時に移行先の値を示すエラーで失敗します。`verdict_definitions` と `review_verdict` の旧値は `pass` → `complete`、`conditional_pass` → `complete-with-findings`、`changes_requested` → `incomplete`、`blocked` → `grade-stale` / `grade-unavailable` / `changed-during-review` のいずれかへ移ります。review result の旧 `decision.recommendation` は `verdict` へ置き換わり、`approve` は `complete` または `complete-with-findings`、`revise` と `reject` は `incomplete` へ移ります。

## 4. レビュー結果の記録

review result に何をどう残し、未充足事項をどう分類し、どこへ引き継ぐかを扱います。

### 4.1. レビュー結果の残し方

review result はタスク単位で記録します。review result は必ず review plan に対応させ、Frontmatter の `plan_ref` で参照します。

各セクションに書く内容は `review result の構成` の表に従います。PO 判断が必要な事項は、判断根拠に明記し PJR へ接続します。

### 4.2. 未充足事項の分類

未充足事項や改善指示を書くときは、次の種別で性質を示します。

| 種別             | 内容                                             |
| ---------------- | ------------------------------------------------ |
| missing          | 必要な要求、要件、仕様、章、キー、参照がない     |
| inconsistency    | 成果物間で矛盾している                           |
| unsupported      | 上位根拠のない記述がある                         |
| ambiguous        | 判断、実装、検証に必要な具体性が不足している     |
| unverifiable     | 完了を判断できない                               |
| risk             | 後続作業、公開、運用で問題になる可能性がある     |
| policy_violation | 禁止事項、承認責任、agent 委任境界に違反している |

### 4.3. PJR への転記

すべての未充足事項を PJR に転記しません。review result には詳細を残し、プロジェクト管理対象だけを PJR に転記します。

PJR に転記する条件

- PO 判断が必要です。
- 後続成果物、Schedule、公開判断に影響します。
- スコープ、責任分担、成果物追加に影響します。
- 重大な矛盾によりレビュー継続ができません。
- 将来リスクとして監視する必要があります。

## 5. Agent への指示テンプレート

### 5.1. 単体レビュー

```text
review plan に従って、このタスクを完了してよいかを判断してください。
成果物を再評価せず、plan の「評価結果」に示された grade の結果を事実として受け取ってください。
最初に評価結果の鮮度を確認し、変更内容・plan・実行記録・完了条件を照合して、verdict（complete / complete-with-findings / incomplete / grade-stale / grade-unavailable / changed-during-review）を review result に記録してください。
```

### 5.2. 再計画後の再レビュー

`単体レビュー` の文面に続けて、次を渡します。

```text
前回の review result の未充足事項・改善指示が、今回の変更と最新の評価結果で解消しているかを確認してください。
解消した事項、未解消の事項、新たに生じた未充足事項を根拠付きで記録してください。
```

### 5.3. 評価結果に疑義がある場合

`単体レビュー` の文面に続けて、次を渡します。

```text
評価結果の内容に疑義がある場合は、疑義の内容、対象の finding または観点、再評価が必要な理由を未充足事項・改善指示に記録してください。
```

## 6. 完了と確定

review を完了と見なす条件と、成果物を `ready` へ昇格させる条件を扱います。

### 6.1. 完了条件

review を完了とするには、次を満たします。

- `review result の構成` の表に示したすべてのセクションが、その内容で記入されています。
- verdict が 6 値のいずれかで記録されています。
- PO 判断が必要な事項は PJR または decision に接続されています。
- agent が最終承認者になっていません。

### 6.2. 成果物 ready 化条件

成果物を完成版または `ready` 候補にするには、次をすべて満たすことが必要です。

- 対象成果物の review タスクが `complete` または `complete-with-findings` で完了しています。
- `blocker` と `major` の未解決指摘が 0 件です。
- `complete-with-findings` で完了した review に残る finding が、PO により許容または対応済みと判断されています。
- 関連する PJR がある場合、対応方針、担当 Role code、期限が記録されています。
- Markdown の検査（`npx specdojo-docs-lint markdownlint "docs/**/*.md"`）、必要な YAML schema 検証、生成物再作成など、対象成果物に必要な機械検証が完了しています。
- 最終承認、公開可否判断、説明責任を人間の `PO` が担っています。
