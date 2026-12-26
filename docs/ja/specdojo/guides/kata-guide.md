---
specdojo:
  id: specdojo:kata-guide
  type: guide
  status: ready
---

# 型の活用ガイド

Kata Guide

成果物を作成・更新・レビューするときの rulebook / recipe / sample / template の使い分けと、型（kata）を作る・直す条件を説明します。以下では型を kata とも呼びます。語の定義は [[specdojo:specdojo-philosophy|SpecDojo の考え方]] の `三つの概念と役割` を参照してください。

**対象読者**

- 成果物を作成・更新・レビューする人、エージェント

**この文書で分かること**

- rulebook・recipe・sample・template それぞれの役割と、成果物を書くときの使い分け
- 型を作る・直す条件と、確定前に agent が段ごとにレビューする方法
- Slidev の入れ方と kata の検証手順、kata の付属ファイルの配置・コピー

**次に読む文書**

- 整備状況に応じた進め方（`approach`）の選び方は [[specdojo:ryu-guide|流（進め方）ガイド]] を参照してください。
- 型の 8 種の構成と役割は [[specdojo:practice-system-composition-guide|型の構成ガイド]] を参照してください。
- つながりのある文書をまとめて作る場合の進め方は [[specdojo:document-set-guide|文書の一式を作るガイド]] を参照してください。

## 1. 型を適用するときの使い分け

各種別の役割は [[specdojo:practice-system-composition-guide|型の構成ガイド]] を正本とし、本章では成果物を書くときに何を確かめるかを示します。

| 種別     | 成果物を書くときに確かめること                 |
| -------- | ---------------------------------------------- |
| rulebook | 構造・必須項目・禁止事項を確認する             |
| recipe   | 問い・観点・深掘り手順に沿って内容を組み立てる |
| sample   | 粒度・文体・表の書き方を合わせる               |
| template | 雛形を開始点にし、プレースホルダを埋める       |

SpecDojo 本体の型は、導入した npm package（`specdojo`）から参照します。リポジトリへ写す必要はありません。型の版は package の版と同じで、lockfile によって CLI と一緒に固定されます。更新するときは package の版を上げます。本体の型をリポジトリ側で直して使う場合だけ、`specdojo kata eject` で写します（「kata の付属ファイル」を参照）。写した型は package を更新しても追従しないため、`specdojo kata status` で差分を確かめます。

4 種類すべてが揃っているとは限りません。整備状況に応じてどこまで参照するかは、`approach` で切り替えます。型の使い分けと `approach` の参照分担は [[specdojo:ryu-guide|流（進め方）ガイド]] の `型の活用との参照分担` を参照してください。

## 2. 型を作る・直す条件

rulebook / recipe / sample / template はすべてを機械的に作るのではなく、成果物種別ごとの方針で要否を判断します。成果物カタログは成果物と rulebook の対応だけを持ち、recipe / sample / template の要否と所在は rulebook frontmatter で次の宣言により区別します。

| 要否   | 整備状況 | rulebook frontmatter 宣言              |
| ------ | -------- | -------------------------------------- |
| 未判断 | 未整備   | `undecided`                            |
| 必要   | 未整備   | 項目を省略                             |
| 必要   | 整備済み | 実在する recipe / sample / template ID |
| 不要   | 対象外   | `not-needed`                           |

`undecided` は要否をまだ判断していない状態です。項目の省略は必要と判断済みだが文書 ID をまだ宣言できない状態であり、両者を兼用しません。

| 種別     | 方針・作る条件                                                                                                                                                                 | 作らない条件                                           |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------ |
| rulebook | 構造・必須項目・禁止事項について、schema だけでは伝わらない判断がある場合に作る                                                                                                | 構造が schema で完全に規定され、判断の余地がない       |
| recipe   | 他の型とは独立して判断する。規約を満たすだけでは品質を担保できず、書き手による品質差、浅い内容になりやすい、レビューで同じ指摘が繰り返される、のいずれかに当てはまる系統に作る | 規約と schema を満たせば内容がほぼ一意に決まる         |
| sample   | rulebook がある成果物系統には一律に作る。完成例として粒度・文体・表の書き方を示す                                                                                              | 構造が schema で完全に決まる YAML 成果物               |
| template | 個別成果物ごとではなく rulebook 系統単位で判断する。定型の骨組みがあり、同じ系統の成果物を毎回同じ章立てから始める場合に作る                                                   | 対象ごとに構成が変わり、固定の雛形がかえって制約になる |

要否は初回の `bootstrap` で判断します。`undecided` の型は、必要なら項目を省略したうえで必要な型を成果物と一緒に整備し、不要なら `not-needed` へ更新します。既存の型を廃止する、または `not-needed` を必要へ変更する場合は、成果物の実績・繰り返し発生したレビュー指摘・schema の表現範囲を根拠として rulebook frontmatter の宣言も同時に更新します。

作る進め方は、次のように選びます。

- 成果物と型を一組で初めて作る場合は `bootstrap` を使います。
- 型だけを作る場合（既存の成果物から再利用できる型を起こす場合と、手本なしで作る場合）は、`rulebook-authoring` / `recipe-authoring` / `sample-authoring` / `template-authoring` を使います。

authoring は登録簿の todo として `register add` で起票し、`--approach` に進め方、`--target` に新しい kata ID、`--source` に手本（任意、繰り返し可）を指定します。起票から実行までの手順は [[specdojo:deliverable-authoring-guide|成果物・型の作成ガイド]] を参照してください。手本の指定形式と件数の上限、手本側の kata 参照の更新は [[specdojo:command-reference-register|CLIコマンドリファレンス（register）]] の `register add` を参照してください。

利用者が作る kata の ID には、リポジトリ単位の `kata_authority` を使います。配置の規則と例は [[specdojo:id-and-file-naming-standard|ID・ファイル命名標準]] の `型の文書のID` を参照してください。`specdojo:` は SpecDojo 本体専用であり、利用者リポジトリでは新規作成できません。これにより、同じリポジトリの複数 project で型を共有しながら、将来追加される同名の同梱 kata と衝突しません。

旧 `docs/ja/kata/<種類>s/` 配置の扱いと、同梱の kata の言語（`kata_locale`）の解決順は、[[specdojo:command-reference-setup|CLIコマンドリファレンス（導入と設定）]] の `kata` を参照してください。

`kind: generated` の成果物には型を適用しません。成果物ごとの型宣言は置かず、`kind` から非適用を導出します。rulebook を持たない成果物は成果物カタログの `rulebook: not-needed` で表します。

### 2.1. 型を直す条件

成果物の実績、繰り返されたレビュー指摘、grade の型に原因がある finding、`condense` の型に原因がある記録を材料に、既存の型を見直します。規約・執筆標準との不整合や、次の問題を根拠で確かめられる場合に直します。

| 対象     | 直す条件                                                                                 |
| -------- | ---------------------------------------------------------------------------------------- |
| rulebook | 章構成・必須項目・禁止事項・判定基準が、必要な成果物を表せない、または不要な記述を求める |
| recipe   | 問い・観点・深掘り手順が不足し、書き手による品質差や同じレビュー指摘が繰り返される       |
| sample   | 粒度・文体・表の書き方が規約や成果物の実績と合わず、完成例として使えない                 |
| template | 章構成やプレースホルダに不足・過剰があり、rulebook に沿った書き始めを妨げる              |

型の要否が変わる場合は、本章の作成条件に照らして rulebook frontmatter の宣言も更新します。指摘を解消するための根拠や次の変更を確定できない場合は、確認した資料・不足する根拠・次のアクションを result に残します。見直しを流として実行する手順は [[specdojo:ryu-guide|流（進め方）ガイド]] の `型メンテナンスの進め方` を参照してください。

## 3. Slidev の kata を検証する

スライドの sample・template を作る場合だけ、SpecDojo を入れたリポジトリに Slidev を自分で入れます。
kata をビルドして確かめられるようになります。`init` と `config scaffold` の `--slidev` は、
「Slidev を自分で入れる」の手順 1 から 4 と同じ設定を作りますが、非推奨で、その後の版で廃止します。

### 3.1. Slidev を自分で入れる

設定ファイルが無ければ、次の内容で作ります。既にあれば、足りない項目だけを足します。
markdownlint の設定が既にあるときの移し方は、[[specdojo:command-reference-setup|CLIコマンドリファレンス（導入と設定）]] の
「既存の markdownlint の設定の扱い」を参照してください。

1. `package.json` の `devDependencies` に依存を足し、`npm install` を実行します。
   `dependencies` か `devDependencies` に既にある項目は、そのまま残します。

   ```json
   {
     "devDependencies": {
       "@slidev/cli": "^53.0.0",
       "prettier-plugin-slidev": "^1.0.5",
       "prettier": "^3.8.4"
     }
   }
   ```

2. `.prettierrc` に Slidev 用の整形を足します。Prettier は後の一致を優先するため、`overrides` の末尾に置きます。

   ```json
   {
     "overrides": [
       {
         "files": [
           "docs/ja/specdojo/samples/**/*-slidev-sample.md",
           "docs/ja/specdojo/templates/**/*-slidev-template.md"
         ],
         "options": { "parser": "slidev", "plugins": ["prettier-plugin-slidev"] }
       }
     ]
   }
   ```

3. markdownlint の設定を作ります。`init` が作った `.markdownlint.yaml` があれば、次の `.markdownlintrc` に
   規則を移してから消します。残すと、CLI2 の `overrides` が効きません。

   ```json
   {
     "MD013": false,
     "MD024": false,
     "MD033": false,
     "MD036": false,
     "MD041": false,
     "MD060": false
   }
   ```

   `.markdownlint-cli2.yaml` には Slidev 用の override を足します。CLI2 は最初の一致だけを使うため、
   `overrides` の先頭に置きます。

   ```yaml
   config:
     extends: .markdownlintrc
   overrides:
     - filter:
         - docs/ja/specdojo/samples/**/*-slidev-sample.md
         - docs/ja/specdojo/templates/**/*-slidev-template.md
       combine: merge
       config:
         MD001: false
         MD022: false
         MD025: false
         MD031: false
         MD032: false
   ```

4. `.markdownlintignore` に次の行を足し、commit の hook と result の検査から外します。

   ```text
   docs/ja/specdojo/samples/**/*-slidev-sample.md
   docs/ja/specdojo/templates/**/*-slidev-template.md
   ```

5. VS Code でプレビューする場合は、拡張 `antfu.slidev` を入れます。Dev Container では
   `.devcontainer/devcontainer.json` の拡張の一覧に足し、コンテナを作り直します。`update` は、足した拡張を外す差分を出しません。
   利用者に勧める場合は、`.vscode/extensions.json` の `recommendations` にも足します。

   ```json
   { "customizations": { "vscode": { "extensions": ["antfu.slidev"] } } }
   ```

上の設定の対象は、`docs/ja/specdojo/samples/**/*-slidev-sample.md` と
`docs/ja/specdojo/templates/**/*-slidev-template.md` です。たとえば利用者の `kata_authority` が
`edu-scratch` なら、sample は `docs/ja/specdojo/samples/edu-scratch/lesson-slidev-sample.md` に置きます。
別名の `lsd-sample.md` や旧配置の kata は、実際のパスを Prettier overrides の `files`、
`.markdownlint-cli2.yaml` の `overrides.filter`、`.markdownlintignore` の 3 か所に追加してください。

通常の Markdown として整形するとページ区切り直後の
設定が本文に変わる場合があるため、Slidev のファイルだけに `slidev` parser と
`prettier-plugin-slidev` を当てます。設定方法は [公式 plugin の説明](https://github.com/slidevjs/prettier-plugin) に従っています。
CLI2 で見出しと空行の一部の規則を外すのは、スライドごとの見出しレベル・H1 と、
ページ区切りに隣接するブロックを許すためです。

Slidev を使わなくなったら、`npm uninstall @slidev/cli prettier-plugin-slidev` を実行し、手順 2 から 5 で足した
Slidev 用の項目だけを消します。`prettier` と `.markdownlintrc` は、ほかの文書の整形と検査に使うため残します。

### 3.2. sample のビルドと表示

テーマは、利用者が選んで入れます。sample の先頭の Slidev frontmatter の `theme` に合わせて開発依存を追加します。
たとえば `theme: default` を使う場合は次のようにします。

```bash
npm install --save-dev @slidev/theme-default
./node_modules/.bin/slidev build docs/ja/specdojo/samples/edu-scratch/lesson-slidev-sample.md --out "$PWD/tmp/slidev-dist"
./node_modules/.bin/slidev docs/ja/specdojo/samples/edu-scratch/lesson-slidev-sample.md
```

`build` の終了コードが 0 であることを確認し、表示されたローカル URL をブラウザで開いて、ページ区切り・
レイアウト・日本語・コンポーネントを確認します。CLI の引数は [Slidev 公式 CLI リファレンス](https://sli.dev/builtin/cli) を参照してください。
SSH / Dev Container 越しに開く場合は、開発サーバーのコマンドに `--remote` を加え、ポート 3030 を転送します。
`tmp/` は検証用の出力先なので、利用者の `.gitignore` に `/tmp/` を追加して管理対象から外してください。

### 3.3. 活動固有の部品と template

`ScratchBlocks.vue` などの活動固有のコンポーネント、`scratchblocks` などの追加依存、画像・
スタイル・setup は利用者がプロダクトリポジトリから用意します。部品に依存する場合は、sample を
`tmp/slidev-check/slides.md` にコピーし、同じ活動の `components/`・`public/` などをその横へ配置して、
相対参照を再現したうえで `./node_modules/.bin/slidev build tmp/slidev-check/slides.md --out "$PWD/tmp/slidev-dist"`
を実行します。template はプレースホルダを埋めた検証用コピーで同じ手順を使い、kata の原本を保持します。

PNG / PDF の書き出しに使う Playwright・Chromium、その OS ライブラリと日本語フォントは上の手順に
含みません。`slidev export` も行う場合は利用者が追加してください。ビルドとブラウザでの表示確認を先に行います。

## 4. kata の付属ファイル

`kata list` と `kata status` は、ID を読める形式（`.md`・`.mdx`・`.yaml`・`.yml`・`.json`）だけを
kata として表示します。この形式で ID の宣言がない場合は、従来どおりファイル名を ID とします。
CSS・画像など、それ以外の形式は独立した kata として表示しません。

付属ファイルは、kata と同じディレクトリに、最後の拡張子を除いた名前をそろえて置きます。
たとえば `lsd-sample.md` には `lsd-sample.css` を付けられます。複数の画像や部品は、同じ名前の
ディレクトリ `lsd-sample/` 以下にまとめられます。`generated/` 以下は対象外です。
ID を読める 5 形式のファイルは、同じ名前やディレクトリ内にあっても別の kata として扱い、
親 kata の付属ファイルには含めません。frontmatter に付属ファイルを宣言する必要はありません。

```text
samples/
  lsd-sample.md
  lsd-sample.css
  lsd-sample/
    images/
      example.png
```

`specdojo kata eject --id <id>` は、同梱 kata とその付属ファイルを同じ相対パスへコピーします。
`--dry-run` では付属ファイルも 1 ファイルずつ表示し、書き込みません。既存ファイルはそれぞれ
`skip` となり、`--force` を付けた場合に上書きします。kata 本体が既存でも、未配置の付属ファイルは
コピーします。`kata install --all` も同じ規則で付属ファイルをコピーします。

コピー後に kata を別の場所で使う場合は、相対参照が保たれるよう付属ファイルも一緒に配置します。
Slidev の全ページに効かせる CSS は、検証用の `slides.md` の横へコピーするときに
`lsd-sample.css` を `style.css` にします。`kata eject` 自体は名前を変えません。

`kata status` は、eject 済みの kata 本体と付属ファイルをまとめて package と比較します。
付属ファイルだけの変更・追加・欠落も、親 kata の行を `modified` として表示します。
kata 本体が package にない場合は `package-missing`、package から参照中の場合は `-` です。
利用者の `kata_authority` に属する独自 kata の差分は、従来どおり `-` です。

## 5. kata を agent でレビューする

人が kata を確定する前に、agent のレビューで人のレビューの流れ（目的の過不足、構成、読みやすさ、正しさ、ほかの文書との整合）を済ませます。人は agent が直した案を確かめ、採るか戻すかを決めます。grade は観点ごとの採点で品質の水準を示し、この段のレビューは直した案と根拠を示します。sample がひととおりそろった後の横串の確認で使います。

### 5.1. 段と渡す材料

レビューは次の 5 段を順に行います。各段は前の段が直した版を読み、前の段の指摘を繰り返しません。直すのは対象の kata だけで、ほかの kata に直すべき点は直さずに指摘として残します。

| 段              | 確かめること                                                                               | 渡す材料（読む範囲）                                                                                                                                                   | 出すもの                             |
| --------------- | ------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------ |
| R1 目的の過不足 | 種別の責務と rulebook の目的に対し、要る内容が欠けていないか、要らない内容が入っていないか | 対象の kata、対応する rulebook、種別の記述標準（[[specdojo:sample-authoring-standard\|Sample 記述標準]] など）、成果物カタログの `done_criteria`                       | 足す・削る差分と指摘                 |
| R2 構成         | 章の順・粒度・表と本文の配置が rulebook の本文構成に沿い、前提から結論の順に読めるか       | 対象の kata、rulebook の本文構成、template                                                                                                                             | 章の移動・分割・統合の差分と指摘     |
| R3 読みやすさ   | `文章のチェック項目` を満たすか                                                            | 対象の kata、`文章のチェック項目`、[[specdojo:specdojo-philosophy\|SpecDojo の考え方]] の `簡潔さと文章量を責務に合わせる`                                             | 文の直しの差分と指摘                 |
| R4 正しさ       | 書いてある事実（コマンド、オプション、キー、既定値、列挙値、パス、挙動）が正本と合うか     | 対象の kata、schema（`docs/specdojo/schemas/v1/`）、`src/`、[[specdojo:command-reference\|コマンドリファレンス]]、確かめに要るコマンドの実行（`--help`、検証コマンド） | 主張ごとの確かめ、誤りの直しの差分   |
| R5 整合         | 同じ系列の sample、参照先、用語集と食い違わないか                                          | 対象の kata、同じ接頭辞の sample（index と個別）、wikilink と `based_on` の参照先、用語集（`docs/ja/product/010-business-specs/060-glossary/`）、`共通サンプル文脈`    | 食い違いの直しの差分、相手側を直す案 |

R4 の主張ごとの確かめの書き方は、`人への報告の形` を参照してください。

### 5.2. 文章のチェック項目

一文一主張、段落と箇条書きの論点の数、表と本文の分担は [[specdojo:specdojo-philosophy|SpecDojo の考え方]] の `簡潔さと文章量を責務に合わせる` を、ファイル内の用語の統一は [[specdojo:rulebook-authoring-standard|Rulebook 記述標準]] を、曖昧語と表の前の 1 文は [[specdojo:sample-authoring-standard|Sample 記述標準]] を正本とします。R3 では、これらに加えて次を確かめます。

| No  | 項目               | 確かめること                                                                                                               | 直し方の例                                                                       |
| --- | ------------------ | -------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| W1  | 主語の明示         | 誰が行うか、何がそうなるかが、前後の文から一つに決まる                                                                     | 「確かめる」を「店番が在庫を確かめる」にする                                     |
| W2  | 主語と述語の対応   | 主語と述語がねじれていない                                                                                                 | 「目的は、在庫を管理する」を「目的は、在庫を管理できるようにすることです」にする |
| W3  | 文の長さ           | 読点が 3 つを超える文、80 字程度を超える文は、条件・理由・結論に分けても意味が保てるかを確かめる（目安であり合否にしない） | 条件を前の文に出し、結論の文を短くする                                           |
| W4  | 指示語の参照先     | 「これ」「その」「上記」が指す先が直前の文から一つに決まる                                                                 | 指示語を指す先の名詞に置き換える                                                 |
| W5  | 修飾の係り         | 長い修飾語が二つ以上の語にかかると読めない                                                                                 | 修飾語を被修飾語の直前へ移すか、文を分ける                                       |
| W6  | 否定と受け身       | 二重否定と、行う主体が消える受け身がない                                                                                   | 「確認されない場合は」を「店番が確かめていない場合は」にする                     |
| W7  | 範囲の言い切り     | 「など」「適宜」「必要に応じて」の後に、範囲か判断の基準が読み取れる                                                       | 「など」の列挙を言い切るか、含める基準を書く                                     |
| W8  | 用語集との表記     | 用語集にある語は用語集の表記に合わせ、略語は初出で正式名を添える                                                           | 「PJR」の初出を「プロジェクト登録簿（PJR）」にする                               |
| W9  | 表・箇条書き・番号 | 二つ以上の属性を持つ項目を三つ以上並べる場合は表、属性が一つなら箇条書き、順序のある手順は番号付きの箇条書きにする         | 「名前・期限・担当」を並べた箇条書きを表にする                                   |
| W10 | 文体の統一         | ファイル内で「です・ます」と「である」が混ざっていない（表のセルと箇条書きの体言止めは除く）                               | 本文の文末をファイルの多数の文体へそろえる                                       |

### 5.3. kata の観点の組

段のレビューでは、[[specdojo:pm-review-viewpoints|共通レビュー観点一覧]] のうち、kata に合う次の観点だけを使います。

| 段   | 使う観点                                                                                                       |
| ---- | -------------------------------------------------------------------------------------------------------------- |
| R1   | `vp-po-purpose-alignment`、`vp-arc-single-responsibility`、`vp-qe-kata-conformance`（種別の責務）              |
| R2   | `vp-arc-document-structure`、`vp-qe-omissions-consistency`                                                     |
| R3   | `vp-ux-readability`、`vp-ux-language-consistency`、`vp-arc-conciseness`                                        |
| R4   | `vp-arc-technical-constraints`、`vp-dev-implementation-readiness`、`vp-dev-testability`、`vp-qe-verifiability` |
| R5   | `vp-qe-kata-conformance`（kata 相互と適用先）、`vp-dev-change-impact`                                          |
| 全段 | `vp-po-publication-accountability`、`vp-ops-agent-boundary`（blocker を見つけた段が指摘する）                  |

次の観点は kata の段のレビューでは使いません。

| 観点                                                                                   | 外す理由                                                                                                          |
| -------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `vp-po-decision-readiness`、`vp-ops-release-readiness`                                 | kata の承認と ready 化は登録簿で追い、kata の本文に承認判断の材料を求めないため                                   |
| `vp-pm-plan-feasibility`、`vp-pm-dependency-risk`、`vp-pm-control-reporting`           | 計画・依存・報告は個々の成果物で問われ、kata の内容の良し悪しを表さないため                                       |
| `vp-ba-business-value`、`vp-ba-requirements-completeness`、`vp-ba-stakeholder-clarity` | sample の業務の中身は rulebook の求めとして R1 と R5 の `vp-qe-kata-conformance` で確かめ、別の観点で重ねないため |
| `vp-ops-operability`                                                                   | kata の更新と再生成の手順は kata の本文ではなく本ガイドと記述標準が持つため                                       |

### 5.4. 書き手と別のモデルの組み方

各段は、kata を書いた agent と別の provider の agent に任せます。書き手は、対象の kata を最後に変えた段（`condense` を含む）の executor で判断します。

| 書き手の provider         | 段を任せる agent                                                     |
| ------------------------- | -------------------------------------------------------------------- |
| claude（opus・sonnet）    | codex の `sol-executor`                                              |
| codex                     | claude の `opus-executor`                                            |
| opencode のローカル model | codex の `sol-executor`（R4 で `src/` を読みコマンドを実行するため） |

agent は strategy の phase の `agent` で指名します。reporter は書き手と同じ provider でもかまいません。

各段は strategy の phase として定義します。レビューですが `mode` は `edit` にします。指摘の表（`findings`）と直した差分を出せるのは `edit` だけで、`review` では出せません。`approach` は対象の種別の `<種別>-maintenance` です。次は sample の R1 の例で、R2 以降も同じ形で段の順に並べます。

```yaml
phase_sets:
  kata-agent-review-pass:
    - id: kata-review-r1
      name: R1 目的の過不足
      execution: agent
      mode: edit
      approach: sample-maintenance
      agent:
        executor: opus-executor
        reporter: sonnet-reporter
      agent_pipeline:
        stages:
          - stage_role: executor
            proficiency: expert
          - stage_role: reporter
            proficiency: normal
      task_suffix: "110"
      duration_days: 0.25
      description: kata-guide の「kata を agent でレビューする」の R1 を行い、報告の形に従う。
```

strategy の書き方は [[specdojo:schedule-design-guide|Schedule設計ガイド]] の `executor / reporter pipeline`、できたタスクの実行は [[specdojo:schedule-operation-guide|Schedule実行運用ガイド]] を参照してください。

### 5.5. 人への報告の形

各段の報告は result に残ります。指摘の表は `実施内容` に、R4 の主張ごとの確かめは `申し送り` に載ります。人は R1 から R5 の順に result を読み、段ごとの commit を差分として確かめ、採らない差分を戻します。

- executor: 報告の `handoff` に、指摘を 1 件ずつ 1 項目として書きます（項目の書式は `No: 段 / 箇所 / 指摘 / 直した案 / 根拠 / 印`）。表の文字列を 1 項目に詰めません。
- reporter: `handoff` の指摘を、出力の `findings` に 1 件ずつ 1 つの組（`no`・`stage`・`location`・`finding`・`fix`・`basis`・`mark`）で渡します。表は書かず、`summary` と `handoff` に指摘を重ねません。
- runner: `findings` を result の `実施内容` の後に Markdown の表として 1 回だけ描きます。セルの `|` と改行は runner が直します。executor と reporter の `handoff` のうち、上の指摘書式で No・段が `findings` と一致する項目は申し送りから除きます。番号への言及、検証結果や要判断の理由など、指摘の項目以外の申し送りは残します。

指摘の書き方は次のとおりです。

- 指摘の表: 列は `No`、`段`、`箇所`（章の名前）、`指摘`、`直した案`（差分の要約、直さない場合は `-`）、`根拠`（観点 ID またはチェック項目の No）、`印` です。
- 印: agent が迷った指摘には `要判断` を付け、迷った理由と選ばなかった案を根拠の列に書きます。迷わなかった指摘は `-` とします。
- 対象の kata 以外を直すべき点は、指摘の表に `直した案` を `-` として載せ、相手側の文書と直す案を根拠の列に書きます。

R4 の主張ごとの確かめは、executor が主張 1 つを `handoff` の 1 項目にして `No: R4 / 主張 / 正本 / 確かめ方 / 結果 / 根拠` の形で書きます。No は `R4-C1` のように指摘の No と重ねません（重なると runner が申し送りから除きます）。reporter はこの項目を書き写さず、runner が result の `申し送り` に載せます。各欄には次の内容を書きます。

- 主張: 本文の箇所と内容
- 正本: ファイルのパスまたはコマンド
- 確かめ方: 読み取りや実行したコマンド
- 結果: 一致・不一致・確かめられない
- 根拠: 該当の行や出力。確かめられなかった主張も項目に残し、確かめに要るものをここに書きます。

```text
| No   | 段 | 箇所   | 指摘                                     | 直した案                         | 根拠                | 印     |
| ---- | -- | ------ | ---------------------------------------- | -------------------------------- | ------------------- | ------ |
| R3-1 | R3 | 2. 目的 | 「確かめる」の主語がない                 | 「店主代表が確かめる」にした     | W1                  | -      |
| R3-2 | R3 | 4. 範囲 | 「など」の範囲が読めない                 | 対象の 3 品目を言い切った        | W7                  | 要判断 |
```

## 6. 関連ドキュメント

- [[specdojo:ryu-guide|流（進め方）ガイド]]: `approach` の選び方、参照の共通原則、メンテナンス・review への適用
- [[specdojo:approach-reference|approach リファレンス]]: `approach` の値ごとの参照方針と対応テンプレート
- [[specdojo:practice-system-composition-guide|型の構成ガイド]]: 型（Kata）の 8 種の種別と役割
- [[specdojo:prj-overview-recipe|プロジェクト概要 作成レシピ]]: recipe の例（問い・深掘り手順・具体化のコツ・レビュー観点）
- [[specdojo:review-guide|レビューガイド]]: レビューの進め方と、型の活用方法
