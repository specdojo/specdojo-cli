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

- VS Code で SpecDojo の Markdown 文書を作成・編集する利用者

**この文書で分かること**

- 文書編集に役立つ VS Code 拡張と SpecDojo 拡張の導入方法・役割
- 見出し番号の付け方、Markdown プレビューの使い方、表の整形方法
- 文書サイトのビルド方法と、サイドバー・検索・package 同梱文書の扱い

**次に読む文書**

- 文書の配置は [[specdojo:docs-structure-guide|ドキュメント構成ガイド]]、成果物の記述内容は対象の rulebook を参照してください。

## 1. VS Code 拡張を準備する

VS Code を使う場合は、次の拡張を用途に応じて導入してください。拡張の利用は推奨であり、
SpecDojo 文書そのものを VS Code 以外のエディタで編集することもできます。

| 拡張                | 拡張 ID                          | 役割                                                       | 扱い                                         |
| ------------------- | -------------------------------- | ---------------------------------------------------------- | -------------------------------------------- |
| remark              | `unifiedjs.vscode-remark`        | Markdown を remark の設定に従って整形します                | このリポジトリの推奨拡張                     |
| markdownlint        | `davidanson.vscode-markdownlint` | Markdown の記法違反を編集中に表示します                    | このリポジトリの推奨拡張                     |
| Markdown All in One | `yzhang.markdown-all-in-one`     | 見出し番号を追加・更新します                               | 「見出しに番号を付与」の手順を使う場合に導入 |
| SpecDojo            | `specdojo.vscode-specdojo`       | 文書 ID のリンク表示・遷移と Markdown 表の整形を提供します | Marketplace 公開までは VSIX から手動で導入   |

リポジトリを VS Code で開くと、`.vscode/extensions.json` に記載された remark と markdownlint の
インストールが提案されます。Markdown All in One は、「見出しに番号を付与」の操作を使う場合に Marketplace
で拡張 ID を検索してインストールしてください。

### 1.1. SpecDojo 拡張を VSIX から導入する

現時点では SpecDojo 拡張を Marketplace で公開していないため、VSIX を作成して VS Code へインストールします。
次の手順は `packages/vscode-specdojo` を含む SpecDojo 本体のリポジトリでだけ動きます。
本体のリポジトリを持たない利用者向けの導入手順は、Marketplace 公開まで用意していません。
拡張のディレクトリ（`packages/vscode-specdojo`）に移ってから、次を実行します。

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

発言の間には 1 行空け、続き行は字下げします。空行なしでも描画でき、空白・タブだけの行を含む空行は続き行の間でも読み飛ばします。空行の後の続き行も直前の発言に含まれ、空行以外の改行・字下げは維持されます。インラインコードにはバッククォートを使えます。文書サイトも同じ表示に対応し、GitHub や拡張未導入の VS Code ではコードブロックとして読めます。

#### 3.1.2. 編集画面とプレビューを並べて表示（推奨）

- Windows / Linux: `Ctrl + K` → `V`
- macOS: `Cmd + K` → `V`

画面が左右に分割され、

- 左：Markdown 編集
- 右：プレビュー

という構成になります。

このモードで編集すると、変更内容が即座にプレビューへ反映されるため、
レイアウト・表・見出し構成を確認しながら作業できます。

### 3.2. おすすめの使い方

1. ドキュメントを開く
2. `Ctrl/Cmd + K` → `V` で分割プレビュー
3. 表や見出しを編集
4. プレビューで表示を最終確認

### 3.3. よくあるミス

| ミス                           | 防止策                     |
| ------------------------------ | -------------------------- |
| 表のレイアウト崩れに気づかない | 常に分割プレビューを使う   |
| 見出し階層の誤り               | プレビューの目次表示で確認 |
| 空行不足による段落崩れ         | プレビューで段落境界を確認 |

### 3.4. なぜプレビューが重要か

Markdown は書いた内容＝表示結果ではありません。
特に以下は、必ずプレビューで確認してください。

- 表の崩れ
- 箇条書きのネスト
- 見出しレベル
- 改行位置

## 4. Markdown 表フォーマットガイド

本プロジェクトでは、Markdown の表を常に読みやすく・統一された形式に保つため、
専用の表フォーマット機能を用意しています。

VS Code の拡張機能で用意されている表のフォーマッターは多々ありますが、
列幅を合わせるために一行の変更が表全てに及ぶことがあり、Git の差分が大きくなりがちです。
本機能は、表内の不要な差分を最小化することに特化しています。

- 列数が少ない表（5列以下が目安）については、VS Code 標準の表フォーマッターを使ってください。
- 列数が多い表については、本機能を使ってください。なお、Prettier を使っているリポジトリ（SpecDojo 本体など）では、競合を避けるために表の直前に `<!-- prettier-ignore -->` のコメントを挿入してください。

このガイドでは、本機能の使い方と設計思想を説明します。

この機能は SpecDojo VS Code 拡張の `SpecDojo: Format Markdown Table` コマンドとして提供します。

### 4.1. この機能で何が起きるか

表をフォーマットすると、以下のルールが適用されます。

- 左寄せ

- 各セルの左右に必ず1スペース

- 区切り行は必ず次の形式に統一

  ```text
  | --- | --- | --- |
  ```

- 列幅の自動調整は行わない
  - （Git の差分が不要に大きくならないため）

- セルの内容は一切変更されない
  - `_` や `*` などの文字もそのまま保持されます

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

### 4.3. この仕組みを使う理由

この方式により、次のメリットがあります。

- ドキュメントの可読性が向上
- 表の形式がチーム全体で統一
- Git の差分が最小化
- フォーマッタによる意図しない変換（`\_` など）を防止

### 4.4. （任意）ショートカットの設定

よく使う場合は、各自でショートカットを設定できます。

1. `Keyboard Shortcuts` を開く

2. 次のコマンドを検索

   ```text
   SpecDojo: Format Markdown Table
   ```

3. 好きなキーを割り当てる

### 4.5. 注意事項

- 標準的な GitHub Flavored Markdown の表に対応しています
- Prettier を使っているリポジトリでは競合するため、この機能を使う場合は、表の直前に `<!-- prettier-ignore -->` のコメントを挿入して Prettier の整形を無効化してください
- 表以外の文章には影響しません

## 5. 文書 lint を導入する

SpecDojo の schema と文書 lint を利用するリポジトリでは、CLI 本体と lint パッケージを開発依存へ追加します。

```bash
npm install --save-dev specdojo @specdojo/docs-lint
```

`@specdojo/docs-lint` の検査は 2 系統に分かれます。Markdown の記法は `markdownlint` サブコマンド（本リポジトリの `npm run lint:md`）、frontmatter と文書構成の schema 検査は remark（`remark` サブコマンド。本リポジトリの `npm run lint:fm`）が受け持ちます。schema 検査は remark のプラグインでしか動かないため、文書の frontmatter や構成を検査したい場合は remark の設定が要ります。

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
npx specdojo-docs-lint md-content \
  --schema docs/ja/specdojo/schemas/v1/guide-content.schema.yaml \
  --data "docs/ja/specdojo/guides/*-guide.md"
```

## 6. 文書サイトを確認する

VitePress の文書サイトが必要なリポジトリでは、任意パッケージ `@specdojo/docs-site` を導入します。CLI 本体の `specdojo` だけを使う場合、このパッケージは不要です。

```bash
npm install --save-dev @specdojo/docs-site
npx specdojo-docs-site build .
```

開発サーバは `npx specdojo-docs-site dev .` で起動します。`build` と `dev` は、利用リポジトリの `docs/` と package 同梱の kata・guide・reference を `.vitepress/kata-staging/docs/` に重ねた閲覧用ツリーを作り、`/ja/specdojo/` で配信します。eject 済みの文書は利用リポジトリ側を優先し、`dev` 中の編集・追加・削除も同期するため、サイト表示のために `kata install --all` を実行する必要はありません。ページ走査のルートをこのツリーに限定し、`.vitepress/dist` や cache、利用者の設定ファイルはページに含めません。

Mermaid SVG の生成だけを行う場合は `npx specdojo-docs-site mermaid .` を使います。SVG と manifest は `.vitepress/mermaid/`、サイトの build 結果は `.vitepress/dist/`、cache は `.vitepress/cache/` に置きます。図の公開 URL は `/mermaid/<hash>.svg` を維持し、利用者の `public/` のファイルも従来どおり配信します。

`specdojo config init` は `.gitignore` の既存の内容を保持して、次の生成ディレクトリだけを除外します。既存のリポジトリでは再実行するか、手動で追記してください。`.vitepress/` 全体を除外せず、利用者の設定ファイルは Git 管理対象に残します。

```text
/.vitepress/dist/
/.vitepress/cache/
/.vitepress/mermaid/
/.vitepress/d2/
/.vitepress/kata-staging/
```

旧配置の `public/mermaid/` と `specdojo-kata-staging/` は自動で削除しません。移行時は内容を確認し、不要な生成物だけを手動で片付けてください。

### 6.1. Mermaid 図を組み立てる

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

Mermaid 12.0.0 の `architecture` 図では、辺にラベルを付けられません。関係の名前を示す場合はノード名へ含めるか、辺ラベルを使える `flowchart` で描きます。`architecture` 図の組み込みアイコンは `cloud`・`database`・`disk`・`internet`・`server` です。それ以外の Iconify アイコンは表示側でアイコンパックの登録が必要なため、登録していない環境では使いません。

要素を格子状に並べる図には `block` 図を使えます。要素が詰まりやすいため、空けたい 1 列には `space`、複数列には `space:<列数>` を置きます。

```mermaid
block
    columns 3
    a["A"] space b["B"]
    space center["中心"] space
    c["C"] space d["D"]
```

サイト上の情報量を抑えるため、ナビゲーションと検索には次の範囲を使います。

- `/ja/specdojo/` では SpecDojo 文書、`/ja/projects/<project-id>/` では対象 project の文書をサイドバーに表示します。
- plan / result / event などの実行記録はページとして公開しますが、サイドバーには列挙しません。project の dashboard から `exec-records.md` を経由して辿ります。
- ローカル検索は登録簿一覧 `pjr-index` を入口にし、個票、状態別などの派生ビュー、管理ログ、実行記録を検索インデックスから除外します。個票本文を探す場合は `pjr-index` から対象個票へ移動します。

ステージングの参照元、Mermaid SVG だけを生成するコマンドなど、package 固有の設定は `packages/docs-site/README.md` を参照してください。

### 6.2. 図の道具を選ぶ

図の目的と複雑さで道具を選びます。agent もこの基準に従って作成・修正してください。

| 道具    | 選ぶ目安                                                                         | 正本                                 |
| ------- | -------------------------------------------------------------------------------- | ------------------------------------ |
| Mermaid | 単純な図、状態遷移図、シーケンス図など。ノードと辺がそれぞれおおむね 20 程度まで | Markdown の `mermaid` コードブロック |
| D2      | ノード・辺が多い構成図、入れ子が多い図、Mermaid で配置が読みづらくなる図         | Markdown の `d2` コードブロック      |
| draw.io | さらに複雑で、人が配置を決めたい図や発表用の図                                   | 圧縮しない `.drawio`                 |

20 は切り替えの目安です。図を読む目的が分かれる場合は、道具の変更とともに図の分割も検討します。draw.io の自動書き出しは別途整備するため、現時点では表示用の SVG を手動で用意してください。

### 6.3. D2 図を書く・検査する

`d2` のコードブロックは `build` と `dev` で SVG に書き出します。D2 CLI v0.9.0 を PATH に配置してください。このリポジトリの Dev Container はコンテナの再ビルドで導入されます。Linux で手動導入する場合は、版と SHA-256 を固定した `sh .devcontainer/install-d2.sh "$HOME/.local/bin"` を使えます。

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

配置の既定は ELK です。図はコードブロック内で完結させ、外部ファイルの import は使いません。1 つのブロックにつきルートの図を 1 枚の SVG にします。layers・scenarios・steps の追加ページは書き出しません。生成 SVG は `.vitepress/d2/`、公開 URL はサイトの base に続く `/d2/<hash>.svg` です。SVG は生成物なので直接編集しません。

生成だけを行う場合は `npx specdojo-docs-site d2 .` を使います。本リポジトリの構文検査は `node tools/lint-d2.mjs`、対象を絞る場合は `node tools/lint-d2.mjs '<Markdown のパスまたは glob>'` です。開始 fence の行番号とエラーを報告し、不正な図は終了コード 1 になります。D2 を含む文書がある場合、CLI が未導入・版違いでも失敗します。ブラウザは不要です。

GitHub の Markdown 表示では D2 は図に変換されないため、文書サイトで確認します。本リポジトリでは、npm の `lint:d2`・`check`、commit hook（`lefthook.yml`）、親検証（`.specdojo/exec-defaults.yaml` の `lint-d2`）、CI（`.github/workflows/deploy.yml`）のすべてに D2 の検査を組み込み済みです。

### 6.4. プロダクトのリポジトリの文書を取り込む

project の `repos` でプロダクトのリポジトリを宣言している場合、`build` と `dev` は宣言したリポジトリの `docs/ja/product/` を閲覧用ツリーの `docs/ja/product/<リポジトリ名>/` へ複製し、`/ja/product/<リポジトリ名>/` で配信します。宣言の読み方・パスの解決・警告の一覧は [[specdojo:specdojo-config-reference|SpecDojo設定リファレンス]] の「文書サイトへの取り込み」を参照してください。

- project のリポジトリ自身の `docs/ja/product/` は従来どおり `/ja/product/` に置き、取り込んだ文書とは URL を分けます。サイドバーもリポジトリごとの節（`/ja/product/<リポジトリ名>/`）に分かれます。
- project の文書からは、取り込んだ文書の id を `[[id]]` と書けばリンクになります。project 側に同じ id がある場合に備えて、`[[<リポジトリ名>:<id>]]` の形でも引けます。
- 宣言したリポジトリや `docs/ja/product/` が見つからないときは、警告を出してそのリポジトリだけを飛ばし、ビルドは続けます。
- `dev` 中のプロダクト側の編集は同期しません。開発サーバを起動し直すと反映されます。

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
      - run: npx specdojo-docs-site build .
        working-directory: project
      - uses: actions/upload-pages-artifact@v4
        with:
          path: project/.vitepress/dist
```

private のリポジトリを宣言すると、その `docs/ja/product/` の内容も公開のサイトに出ます。公開してよい文書だけを置いているか確かめ、公開しない場合は公開用のビルドでそのリポジトリを checkout しないでください（警告を出して飛ばします）。

### 6.5. 文書の変更の履歴を調べる

登録簿の記帳の commit が多いプロジェクトでは、`git log` だけでは文書の改変が埋もれます。`specdojo index history <doc-id>` は、その文書に関わる commit だけを、名前の変更をたどって新しい順に出します。各行の `Refs:` の項目 ID から、登録簿の個票へたどれます。記帳の commit も見たいときは `--include-register` を付けます。文書サイトの各ページへの最終更新・履歴の表示は、ビルドごとに文書数だけ git を呼ぶ負荷と、浅い clone では履歴が欠ける問題があるため、現時点では組み込まず、このコマンドで補います。
