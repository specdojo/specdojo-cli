---
specdojo:
  id: specdojo:docs-editing-guide
  type: guide
  status: ready
---

# ドキュメント編集ガイド

Document Editing Guide

SpecDojo で扱うドキュメントの編集に役立つ、Visual Studio Code（VS Code）や各種ツールの設定や操作方法について説明します。

**対象読者**

- VS Code で SpecDojo の Markdown 文書を作成・編集する利用者（拡張、見出し番号、プレビュー、表の整形、図の章）
- 文書 lint を導入する担当者（「文書 lint を導入する」の章）
- 文書サイトを構築・公開する担当者（「文書サイトを確認する」の章）

**この文書で分かること**

- 文書編集に役立つ VS Code 拡張と SpecDojo 拡張の導入方法・役割
- 見出し番号の付け方、Markdown プレビューの使い方、表の整形方法
- 文書 lint の導入と検証コマンド
- 文書サイトのビルド方法、サイドバーと検索の範囲、プロダクトのリポジトリの文書の取り込みと CI
- Mermaid・D2 の図の作成と、文書の変更の履歴の調べ方

**次に読む文書**

- 文書の配置は [[specdojo:docs-structure-guide|ドキュメント構成ガイド]]、成果物の記述内容は対象の rulebook を参照してください。
- 検査のコマンドと検証する内容は [[specdojo:document-metadata-standard|ドキュメントメタ情報標準]] の `バリデーション` を参照してください。

## 1. VS Code 拡張を準備する

VS Code を使う場合は、次の拡張を用途に応じて導入してください。拡張の利用は推奨であり、
SpecDojo 文書そのものを VS Code 以外のエディタで編集することもできます。

| 拡張                | 拡張 ID                          | 役割                                                       | 扱い                                         |
| ------------------- | -------------------------------- | ---------------------------------------------------------- | -------------------------------------------- |
| remark              | `unifiedjs.vscode-remark`        | Markdown を remark の設定に従って整形します                | `specdojo-cli` の推奨拡張                    |
| markdownlint        | `davidanson.vscode-markdownlint` | Markdown の記法違反を編集中に表示します                    | `specdojo-cli` の推奨拡張                    |
| Markdown All in One | `yzhang.markdown-all-in-one`     | 見出し番号を追加・更新します                               | 「見出しに番号を付与」の手順を使う場合に導入 |
| SpecDojo            | `specdojo.vscode-specdojo`       | 文書 ID のリンク表示・遷移と Markdown 表の整形を提供します | Marketplace 公開までは VSIX から手動で導入   |

`specdojo-cli` リポジトリを VS Code で開くと、`.vscode/extensions.json` に記載された remark と markdownlint の
インストールが提案されます。Markdown All in One は、「見出しに番号を付与」の操作を使う場合に Marketplace
で拡張 ID を検索してインストールしてください。

### 1.1. SpecDojo 拡張を VSIX から導入する

現時点では SpecDojo 拡張を Marketplace で公開していないため、VSIX を作成して VS Code へインストールします。
拡張のソースは `specdojo/specdojo-vscode` リポジトリにあります。ビルドと利用には、Node.js 22.17 以上、VS Code 1.85
以上、`specdojo` CLI 0.14.0 以降が必要です（正本は同リポジトリの `README.md`）。
<https://github.com/specdojo/specdojo-vscode> を clone し、そのルートで次を実行します。

```bash
npm ci
npm run compile
npm test
npm run package
code --install-extension vscode-specdojo-0.1.0.vsix
```

拡張のバージョンが変わった場合は、`npm run package` が出力した VSIX のファイル名を指定してください。
インストール後は、必要に応じて VS Code のウィンドウを再読み込みします。Marketplace 公開後は、
この手順を Marketplace からのインストールへ差し替え、`.vscode/extensions.json` の推奨拡張へ
SpecDojo を追加します。

### 1.2. SpecDojo 拡張でできること

SpecDojo 拡張は、ワークスペースの `.specdojo/doc-index.json` を使って文書 ID を解決します。
リンクが解決されない場合は、リポジトリのルートで `npx specdojo build --only index` を実行して
インデックスを更新してください。

| 機能                   | 操作                                                                                                |
| ---------------------- | --------------------------------------------------------------------------------------------------- |
| 文書リンクの表示・遷移 | Markdown の SpecDojo 文書リンクをクリックして対象文書を開きます。プレビュー内のリンクにも対応します |
| ID で文書を開く        | コマンドパレットで `SpecDojo: Open Document by ID` を実行し、文書 ID を入力します                   |
| Markdown 表の整形      | 表内へカーソルを置き、コマンドパレットで `SpecDojo: Format Markdown Table` を実行します             |
| 対話のプレビュー       | `chat` を吹き出し、`chat tui` を TUI 風に表示します                                                 |

文書リンクは、本文では `[[id]]` または `[[id|表示名]]` と記述します。Markdown 表のセル内では、
列区切りとの衝突を避けるため `[[id\|表示名]]` と記述してください。

別リポジトリにある project の文書も、別名を付けず project 修飾の doc id のまま `[[prj-0002:pjr-xxxx-topic|表示名]]` と記述します。文書サイトは `external_projects` に `source_url` を宣言した project の文書を相手のリポジトリの URL へ解決し、解決できない修飾付きの id は `[[...]]` のまま表示して、id と文書のパスを警告に出します。設定と解決の規則は [[specdojo:specdojo-config-reference|SpecDojo設定リファレンス]] の「リポジトリをまたぐ wikilink」を参照してください。

表整形の詳細と Prettier を併用する場合の注意点は、本ガイドの「Markdown 表フォーマットガイド」の章を参照してください。

## 2. 見出しに番号を付与

### 2.1. コマンドで一括付与（いちばん簡単）

1. コマンドパレットを開く
   - Windows / Linux: `Ctrl + Shift + P`
   - macOS: `Cmd + Shift + P`

2. `section numbers` と入力
3. `Markdown All in One: Add/Update section numbers` を実行

これで例えば、

```md
## セクション1

### 小見出し
```

が、

```md
## 1. セクション1

### 1.1. 小見出し
```

### 2.2. 「#（タイトル）は番号なし、## から番号にしたい」場合

「ドキュメントのタイトル（`#`）は番号を付けず、`##` から 1, 1.1…にしたい」ケースが多いです。
その場合は見出しレベルの対象範囲を設定してから、上の `Add/Update section numbers` を実行します。

`settings.json` に例としてこれを追加：

```json
"markdown.extension.toc.levels": "2..6"
```

これで `##`〜`######` を対象にしやすくなります（タイトル `#` を“番号の起点”にしない運用）。

### 2.3. 注意点（地味にハマりどころ）

- この機能は「表示だけで番号を出す」のではなく、見出しテキスト自体を書き換えます（`## 1. 見出し` のように）。
  → 見出しへのリンク（`[...](#見出し)`）を手で書いていると、番号付与後にズレることがあります。

## 3. Markdown プレビューの使い方

VS Code では、Markdown ファイルを編集しながら、
リアルタイムで表示結果を確認できます。

ドキュメント作成・レビュー時には、必ずプレビューを併用してください。

### 3.1. 基本操作

#### 3.1.1. プレビューを開く

- Windows / Linux: `Ctrl + Shift + V`
- macOS: `Cmd + Shift + V`

現在の Markdown ファイルのプレビューが開きます。

SpecDojo 拡張を導入すると、次の `chat` ブロックが吹き出しで表示されます。利用者は右、相手側は左に配置されます。`chat tui` に変えると、暗い背景と等幅文字を使い、利用者の発言に `>`、相手側に `●` を添えます。

```chat
あなた: 設定を確認してください。

オーケストレーター: `specdojo.config.json` を確認しました。
  プロジェクトの設定が見つかりました。
```

書き方の規則は次のとおりです。

- 発言の間は 1 行空けます。空行がなくても描画できます。
- 続き行は字下げします。改行と字下げは表示でも維持されます。
- 続き行の間の空行（空白・タブだけの行を含む）は読み飛ばし、その後の続き行も直前の発言に含めます。
- 発言の中でインラインコードを使えます。

文書サイトも同じ表示に対応します。GitHub や拡張未導入の VS Code では、コードブロックとして読めます。

#### 3.1.2. 編集画面とプレビューを並べて表示（推奨）

- Windows / Linux: `Ctrl + K` → `V`
- macOS: `Cmd + K` → `V`

画面が左右に分割され、

- 左：Markdown 編集
- 右：プレビュー

という構成になります。

このモードで編集すると、変更内容が即座にプレビューへ反映されるため、
レイアウト・表・見出し構成を確認しながら作業できます。

### 3.2. よくあるミス

Markdown は書いた内容がそのまま表示結果になるとは限りません。次の点は分割プレビューなどで確認してください。

| ミス                     | 防止策                                   |
| ------------------------ | ---------------------------------------- |
| 表のレイアウト崩れ       | プレビューで表の列を確認                 |
| 箇条書きのネストの誤り   | プレビューで字下げの階層を確認           |
| 見出し階層の誤り         | エクスプローラーのアウトライン表示で確認 |
| 改行・空行不足の段落崩れ | プレビューで改行位置と段落の境界を確認   |

## 4. Markdown 表フォーマットガイド

列幅を合わせる表フォーマッターは、1 行の変更が表全体に及び、Git の差分が大きくなりがちです。SpecDojo VS Code 拡張の
`SpecDojo: Format Markdown Table` コマンドは、列幅を合わせないことで表内の不要な差分を最小化し、表の形式をそろえます。
`_` が `\_` になるような意図しない変換も起こしません。

次のように使い分けてください。

- 列数が少ない表（5 列以下が目安）は、Prettier など列幅を合わせる拡張で整形します。
- 列数が多い表は、本機能を使います。Prettier を使っているリポジトリ（`specdojo-cli` など）では、競合を避けるために表の直前へ `<!-- prettier-ignore -->` のコメントを挿入してください。

### 4.1. この機能で何が起きるか

表をフォーマットすると、以下のルールが適用されます。

- 各セルの前後の空白を取り除き、左右に 1 スペースを置く
- 区切り行は `| --- | --- | --- |` の形にそろえる（`:---`・`---:`・`:---:` の配置指定は残る）
- 列幅の自動調整は行わない
- 前後の空白を除き、セルの内容は変えない（`_` や `*`、`[[id\|表示名]]` の `\|` などもそのまま保持する）

#### 4.1.1. 例

フォーマット前：

```text
|a|bbb|c|
|-|--|----|
|1|  2|3|
```

フォーマット後：

```text
| a | bbb | c |
| --- | --- | --- |
| 1 | 2 | 3 |
```

### 4.2. 使い方

#### 4.2.1. Step 1：カーソルを表の中に置く

Markdown ファイルを開き、
フォーマットしたい表の中にカーソルを置きます。

> このとき、カーソルが置かれている表だけが整形されます。
> ファイル内の他の表は一切変更されません。

#### 4.2.2. Step 2：コマンドを実行

コマンドパレットを開きます。

- Windows / Linux: `Ctrl + Shift + P`
- macOS: `Cmd + Shift + P`

次のコマンドを実行してください。

```text
SpecDojo: Format Markdown Table
```

即座に表が整形されます。

### 4.3. （任意）ショートカットの設定

よく使う場合は、各自でショートカットを設定できます。

1. `Keyboard Shortcuts` を開く

2. 次のコマンドを検索

   ```text
   SpecDojo: Format Markdown Table
   ```

3. 好きなキーを割り当てる

### 4.4. 注意事項

- GitHub Flavored Markdown の表に対応しています
- 表以外の文章には影響しません

## 5. 文書 lint を導入する

`@specdojo/docs-lint` は任意のパッケージです。登録簿や exec など CLI 本体の機能には要りません。SpecDojo の文書向けの検査（frontmatter・文書構成の schema や図の構文など）を使うリポジトリだけ、CLI 本体と合わせて開発依存へ追加します。

```bash
npm install --save-dev specdojo @specdojo/docs-lint
```

`@specdojo/docs-lint` の検査は 2 系統に分かれます。Markdown の記法は `markdownlint` サブコマンド（`specdojo-cli` の `npm run lint:md`）、frontmatter と文書構成の schema 検査は remark（`remark` サブコマンド。`specdojo-cli` の `npm run lint:fm`）が受け持ちます。schema 検査は remark のプラグインでしか動かないため、文書の frontmatter や構成を検査したい場合は remark の設定が要ります。

`markdownlint` サブコマンドは、文書サイトの組み立てを止めるタグも `MD063` として示します。地の文に `<name>` のような語をそのまま書くと、閉じていない HTML のタグと読まれ、サイト全体の組み立てが失敗します。示された行の語をコードの書式で囲んでください。HTML のタグとして書いた場合は、開始と閉じをそろえます。`config scaffold --lefthook` で作った pre-commit も、`@specdojo/docs-lint` があれば同じ検査を staged の Markdown に流します。

リポジトリルートの `.remarkrc.yaml` では、remark プラグインを公開 export から参照します。次の例は、山括弧プレースホルダ、文書構成 schema、frontmatter schema を検査する構成です。

```yaml
plugins:
  - remark-parse
  - - remark-frontmatter
    - type: yaml
      marker: "-"
  - remark-gfm
  - remark-lint
  - "@specdojo/docs-lint/remark/no-unescaped-angle-placeholder"
  - - "@specdojo/docs-lint/remark/md-content"
    - schemas:
        docs/ja/specdojo/schemas/v1/guide-content.schema.yaml:
          - docs/ja/specdojo/guides/*-guide.md
  - - "@specdojo/docs-lint/remark/frontmatter-ajv2020"
    - strict: true
      schemaRules:
        - glob: docs/ja/specdojo/guides/**/*.md
          schema: docs/specdojo/schemas/v1/guide-frontmatter.schema.yaml
          require_frontmatter: true
```

設定内の `docs/specdojo/` または `docs/ja/specdojo/` 配下の schema がリポジトリ内にない場合、プラグインと CLI は `specdojo` パッケージに同梱された schema を解決します。検証コマンドは次のように実行します。

```bash
npx specdojo-docs-lint markdownlint "**/*.md"
npx specdojo-docs-lint remark "docs/**/*.{md,mdx}" --quiet --frail
npx specdojo-docs-lint yaml-schema --modeline
npx specdojo-docs-lint glossary-references
npx specdojo-docs-lint rulebook-schema-enums
npx specdojo-docs-lint history-links
npx specdojo-docs-lint mermaid
npx specdojo-docs-lint d2
npx specdojo-docs-lint active-content
npx specdojo-docs-lint md-content \
  --schema docs/ja/specdojo/schemas/v1/guide-content.schema.yaml \
  --data "docs/ja/specdojo/guides/*-guide.md"
```

`yaml-schema --modeline` と `history-links` は、対象のファイルが 0 件ならエラー（終了コード 1）です。glob の書き間違いを合格にしないためです。対象がまだ無いリポジトリでは `--allow-empty` を付けます。

`mermaid` と `d2` は図の構文を検査します。`active-content` は、文書サイトで動く書き方を警告します（「描画する文書を信頼できるものに限る」を参照）。どれも、パスや glob を省略すると `docs/**/*.md` が対象です。

## 6. 文書サイトを確認する

VitePress の文書サイトが必要なリポジトリでは、任意パッケージ `@specdojo/docs-site` を導入します。CLI 本体の `specdojo` だけを使う場合、このパッケージは不要です。

ビルドには D2 CLI v0.9.0 が必要です。package 同梱の型に D2 の図があるため、利用リポジトリに D2 の図がなくても、未導入か版が違うとビルドが失敗します。先に「D2 図を書く・検査する」に従って導入してください。開発サーバ（`dev`）は、未導入なら図の代わりに案内を表示して起動します。

```bash
npm install --save-dev @specdojo/docs-site
npx specdojo-docs-site build .
```

開発サーバは `npx specdojo-docs-site dev .` で起動します。`build` と `dev` の表示内容は次のとおりです。

- 利用リポジトリの `docs/` と、package 同梱の kata・guide・reference を重ねて表示します。`kata install --all` を実行する必要はありません。
- eject 済みの文書は、利用リポジトリ側を優先します。
- 同梱の文書は `/ja/specdojo/` で配信します。
- `dev` 中の `docs/` の編集・追加・削除は反映されます。

生成物は `.vitepress/` の下に出力します。`specdojo config init` は生成ディレクトリだけを `.gitignore` に追加します。出力先、`.gitignore` の内容、旧配置の片付けなど package 固有の設定は `@specdojo/docs-site` の README（`packages/docs-site/README.md`）を参照してください。

### 6.1. サイドバーと検索の範囲

サイト上の情報量を抑えるため、ナビゲーションと検索には次の範囲を使います。

- `/ja/specdojo/` では SpecDojo 文書、`/ja/projects/<project-id>/` では対象 project の文書をサイドバーに表示します。
- 実行記録の `plan.md`・`result.md`（旧配置の `execution/exec/plans/`・`execution/exec/results/` を含む）はページにせず、リンクを GitHub 上の正本へ置き換えます。
- event などのほかの実行記録は、`build` ではページにしますが、サイドバーには列挙しません。project の dashboard から `exec-records.md` を経由して辿ります。`dev` では既定で除外し、`--with-exec-records` を付けると含めます。
- ローカル検索は登録簿一覧 `pjr-index` を入口にし、個票、状態別などの派生ビュー、管理ログ、実行記録を検索インデックスから除外します。個票本文を探す場合は `pjr-index` から対象個票へ移動します。

### 6.2. プロダクトのリポジトリの文書を取り込む

project の `repos` でプロダクトのリポジトリを宣言している場合、`build` と `dev` は宣言したリポジトリの `docs/ja/product/` を閲覧用ツリーの `docs/ja/product/<リポジトリ名>/` へ複製し、`/ja/product/<リポジトリ名>/` で配信します。宣言の読み方、パスと文書 ID の解決、リポジトリが見つからないときの扱いは [[specdojo:specdojo-config-reference|SpecDojo設定リファレンス]] の「文書サイトへの取り込み」を参照してください。

- project のリポジトリ自身の `docs/ja/product/` は従来どおり `/ja/product/` に置き、取り込んだ文書とは URL を分けます。サイドバーもリポジトリごとの節（`/ja/product/<リポジトリ名>/`）に分かれます。
- `dev` 中の編集・追加・削除は、自分のリポジトリもプロダクト側も、起動し直さずに反映されます。ページの追加・削除と、表示名・文書 ID の変更に伴うサイドバーと `[[id]]` のリンクは、画面をリロードすると最新になります。設定を変えたときと、増えた文書を画面の検索に出したいときは、開発サーバを起動し直します（端末で `r` を押します）。

公開のサイトを CI でビルドする場合は、project のリポジトリと、`repos[].path` が指す位置にプロダクトのリポジトリを checkout します。次の例は、共有の設定が `"repos": [{ "name": "app1", "path": "../app1" }]` を宣言している場合です。

```yaml
jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v5
        with:
          path: project
      # repos[].path（../app1）が指す位置へ checkout する。
      - uses: actions/checkout@v5
        with:
          repository: example-org/app1
          path: app1
          # private のリポジトリは、読み取り権限を持つトークンを secrets に置いて渡す。
          token: ${{ secrets.APP1_READ_TOKEN }}
      - uses: actions/setup-node@v5
        with:
          node-version: 24
      - run: npm ci
        working-directory: project
      # 同梱の型の D2 図を変換するため、D2 CLI v0.9.0 を PATH に置く。
      - run: |
          archive=d2-v0.9.0-linux-amd64.tar.gz
          curl -fsSLO "https://github.com/d2lang/d2/releases/download/v0.9.0/$archive"
          echo "5669ddc46b99e942cc96078f4a4e36d5e62103348f4c05179ede27802fdd87a9  $archive" | sha256sum -c -
          tar -xzf "$archive"
          echo "$PWD/d2-v0.9.0/bin" >> "$GITHUB_PATH"
        working-directory: ${{ runner.temp }}
      - run: npx specdojo-docs-site build .
        working-directory: project
      - uses: actions/upload-pages-artifact@v4
        with:
          path: project/.vitepress/dist
```

private のリポジトリを宣言すると、その `docs/ja/product/` の内容も公開のサイトに出ます。公開してよい文書だけを置いているか確かめ、公開しない場合は公開用のビルドでそのリポジトリを checkout しないでください（警告を出して飛ばします）。

### 6.3. 描画する文書を信頼できるものに限る

文書サイトは、描画する文書をすべて信頼するものとして扱います。Markdown の中の HTML・`script`・Vue の式は止めず、サイトを組み立てる環境と、サイトを見る人のブラウザで動きます。レビューしていない文書からサイトを組み立てないでください。`repos` で取り込むリポジトリの文書と、agent が書いた文書も同じです。

書き間違いや見落としは、`@specdojo/docs-lint` の `active-content` で commit の前に見つけます。

```bash
npx specdojo-docs-lint active-content
npx specdojo-docs-lint changed md
```

`active-content` は `docs/` の全体か、指定したパスを見ます。`changed md` は、変えた Markdown の markdownlint に続けて、`docs/` の下のファイルに同じ検査を流します。見つけるのは次の 4 つです。

- `script` の要素
- `onclick`・`@click` などのイベントの属性
- `javascript:` のリンク
- コードの外の Vue の式（`{{ }}`）

結果はファイル・行・理由を示す警告で、終了コードは失敗になりません。文字として見せる語はコードの書式で囲み、動かすつもりのないものは消します。意図して書いたものは、レビューで確かめたうえで残せます。

- この検査は書き間違いを見つけるためのもので、悪意のある文書を防ぐものではありません。警告が 0 件でも、レビューの代わりにはなりません。
- 字下げで書いたコードブロックの中の `{{ }}` は、警告しませんがサイトでは計算されます。`{{ }}` を含むコードは、バッククォートで囲むコードブロックに書きます。
- サイトの組み立てでは、この検査は流れません。`repos` で取り込む文書は、そのリポジトリで検査を流さないと警告が出ません。取り込むリポジトリごとに `@specdojo/docs-lint` を導入し、commit の前か CI で流してください。

## 7. 図を作る

Mermaid と D2 の図は、文書サイトで SVG に変換して表示します。Mermaid の SVG の生成だけを行う場合は `npx specdojo-docs-site mermaid .` を使います。

### 7.1. 図の道具を選ぶ

図の目的と複雑さで道具を選びます。agent もこの基準に従って作成・修正してください。

| 道具    | 選ぶ目安                                                                         | 正本                                 |
| ------- | -------------------------------------------------------------------------------- | ------------------------------------ |
| Mermaid | 単純な図、状態遷移図、シーケンス図など。ノードと辺がそれぞれおおむね 20 程度まで | Markdown の `mermaid` コードブロック |
| D2      | ノード・辺が多い構成図、入れ子が多い図、Mermaid で配置が読みづらくなる図         | Markdown の `d2` コードブロック      |
| draw.io | さらに複雑で、人が配置を決めたい図や発表用の図                                   | 圧縮しない `.drawio`                 |

20 は切り替えの目安です。図を読む目的が分かれる場合は、道具の変更とともに図の分割も検討します。draw.io の自動書き出しは別途整備するため、現時点では表示用の SVG を手動で用意してください。

### 7.2. Mermaid 図を組み立てる

docs-site の Mermaid 12 は、既定のレイアウトに ELK を使います。ELK は複雑な図でも要素を層に分け、辺を直角に配線するため、通常は図ごとのレイアウト指定を加えません。既存の図が `config` で `dagre` を指定している場合は、その図の意図を優先します。`elk.stress` など ELK の別方式は要素が重なることがあるため使いません。

1 つの図の辺が 20 本前後を超える場合は、目的ごとに図を分けるか、`subgraph` で関係のまとまりを示します。中心の要素に周囲から矢印を集める図は、`architecture` 図を使うと辺ごとに接続面を指定できます。`T` は上、`B` は下、`L` は左、`R` は右です。

```mermaid
architecture-beta
    service top(cloud)[上]
    service bottom(database)[下]
    service left(internet)[左]
    service right(disk)[右]
    service center(server)[中心]

    top:B --> T:center
    bottom:T --> B:center
    left:R --> L:center
    right:L --> R:center
```

関係の名前を示す場合は、`left:R -[登録]-> L:center` のように辺へラベルを付けます。`architecture` 図の組み込みアイコンは `cloud`・`database`・`disk`・`internet`・`server` です。それ以外の Iconify アイコンは表示側でアイコンパックの登録が必要なため、登録していない環境では使いません。

要素を格子状に並べる図には `block` 図を使えます。要素が詰まりやすいため、空けたい 1 列には `space`、複数列には `space:<列数>` を置きます。

```mermaid
block
    columns 3
    a["A"] space b["B"]
    space center["中心"] space
    c["C"] space d["D"]
```

### 7.3. D2 図を書く・検査する

`d2` のコードブロックは `build` と `dev` で SVG に書き出します。[D2 v0.9.0 の公式リリース](https://github.com/d2lang/d2/releases/tag/v0.9.0)から、使う OS（Linux・macOS・Windows）の D2 CLI を入手して PATH に配置し、`d2 version` が `0.9.0` を示すことを確かめてください。`specdojo` が生成した Dev Container では、コンテナの作成時に導入されます。既存の `.devcontainer/` への足し方は [[specdojo:remote-host-development-guide|常時稼働ホスト運用ガイド]] の「エディタ・tmux・コンテナの既定の設定」を参照してください。`specdojo-specdojo` の Dev Container では、コンテナの再ビルドで導入されます。`specdojo-cli` を clone した Linux では、そのルートで `sh .devcontainer/install-d2.sh "$HOME/.local/bin"` も使えます。

````markdown
```d2
direction: right
client: 利用者
system: システム {
  api: API
  db: データベース {shape: cylinder}
  api -> db: 読み書き
}
client -> system.api: リクエスト
```
````

図を書くときは次の点に注意します。

- 図はコードブロック内で完結させ、外部ファイルの import は使いません。
- 書き出すのはルートの図だけです。layers・scenarios・steps は使いません。
- GitHub の Markdown 表示では図に変換されないため、文書サイトで確認します。

配置の既定、SVG の出力先と公開 URL、SVG だけを生成するコマンドは、`@specdojo/docs-site` の README を参照してください。

構文検査は `npx specdojo-docs-lint d2`、対象を絞る場合は `npx specdojo-docs-lint d2 '<Markdown のパスまたは glob>'` です。開始 fence の行番号とエラーを報告し、不正な図は終了コード 1 になります。D2 を含む文書がある場合、CLI が未導入・版違いでも失敗します。ブラウザは不要です。

`specdojo-cli` では npm の `lint:d2`・`check`、commit hook（`lefthook.yml`）、CI（`.github/workflows/deploy.yml`）で D2 を検査します。`specdojo-specdojo` では親検証（`.specdojo/exec-defaults.yaml` の `lint-d2`）でも検査します。

## 8. 文書の変更の履歴を調べる

登録簿の記帳の commit が多いプロジェクトでは、`git log` だけでは文書の改変が埋もれます。`npx specdojo index history <doc-id>` を使います。

- その文書に関わる commit だけを、名前の変更をたどって新しい順に出します。
- 各行の `Refs:` の項目 ID から、登録簿の個票へたどれます。
- 記帳の commit も見たいときは `--include-register` を付けます。

文書サイトの各ページへの最終更新・履歴の表示は、ビルドごとに文書数だけ git を呼ぶ負荷と、浅い clone では履歴が欠ける問題があるため、現時点では組み込まず、このコマンドで補います。
