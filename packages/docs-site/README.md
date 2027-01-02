# @specdojo/docs-site

SpecDojo の VitePress 文書サイトと Mermaid・D2 の SVG 生成を提供する任意パッケージです。CLI 本体の
`specdojo` には Chromium を必要とする依存を含めず、文書サイトを構築する環境だけへ明示的に
導入します。

```sh
npm install --save-dev @specdojo/docs-site
npx specdojo-docs-site build .
```

開発サーバは `npx specdojo-docs-site dev .`、Mermaid SVG の生成だけを行う場合は
`npx specdojo-docs-site mermaid .` を使います。分離パッケージが未導入ならこれらのコマンドは
利用できませんが、`specdojo` の `register` / `exec` / `catalog` / `grade` には影響しません。

開発サーバを `--host` で外へ公開する前に、利用リポジトリの `package.json`（最上位）で Vite を差し替え、
`npm install` を実行して `npm ls vite` で確かめます。

```json
"overrides": {
  "vitepress": {
    "vite": "^6.4.6"
  }
}
```

VitePress が使う Vite 5 系には、[認証なしに任意のコードが動く脆弱性](https://github.com/advisories/GHSA-p4f5-76q4-ffq7)の
修正版がありません。この package の中の `overrides` は利用者に効きません。pnpm や Yarn では、それぞれの差し替えの
指定を使います。古い版が残るときは、`node_modules` と `package-lock.json` を作り直します。

`dev` は、外からの接続を受け付ける指定（値の無い `--host`、`localhost`・`127.0.0.0/8`・`::1` 以外の値）で、
VitePress が使う Vite が脆弱な版か版が分からないときは起動しません。自分の端末だけで使うときは、`--host` を
付けずに起動します。危険を承知で起動する指定はありません。

`build` の結果は閲覧対象の workspace（コマンドに渡したディレクトリ）の `.vitepress/dist`、
cache は `.vitepress/cache`、Mermaid SVG と manifest は `.vitepress/mermaid`、
閲覧用ステージングは `.vitepress/kata-staging` へ出力します。package の中（`node_modules/@specdojo/docs-site/`）
へは書き込まないため、`npm ci` や再導入で消えず、package を共有する複数の workspace でも出力が
混ざりません。VitePress は閲覧用ステージングだけを走査し、出力・cache・利用者の設定ファイルを
ページに含めません。`specdojo config init` は生成物だけを除外する次の行を `.gitignore` に
追記します。既存のリポジトリでは再実行するか、手動で追加してください。`.vitepress/` 全体を
除外すると利用者の設定も Git 管理できなくなるため、生成ディレクトリごとに指定します。

```text
/.vitepress/dist/
/.vitepress/cache/
/.vitepress/mermaid/
/.vitepress/d2/
/.vitepress/kata-staging/
```

`build` と `dev` は、ページを走査する前に `specdojo` package が同梱する
`docs/ja/specdojo` 配下（rulebook / standard / recipe / sample / template などの kata と、
kata からリンクされる guide / reference）のうち、利用リポジトリに無いものを
`.vitepress/kata-staging/docs/` へ利用側の `docs/` と重ねて複製し、`/ja/specdojo/...` の URL で配信します。eject 済みの
ファイルは利用リポジトリ側を採用し、package 側では上書きしません。ステージングは起動時に作り直し、
`dev` 中の利用側文書の編集・追加・削除も同期します。
内部の `.gitignore` で Git 管理対象から外れるため、`kata install --all` を実行する必要は
ありません。種類ディレクトリの authority サブディレクトリは core の同梱 kata ではないため、
`specdojo` package からはステージングしません。参照元の package は `SPECDOJO_PACKAGE_ROOT`、未指定なら workspace から辿った
`node_modules/specdojo` です。

`.specdojo/specdojo.config.json` の project が `repos` でプロダクトのリポジトリを宣言している場合は、
宣言したリポジトリの `docs/ja/product/` も `.vitepress/kata-staging/docs/ja/product/<リポジトリ名>/` へ複製し、
`/ja/product/<リポジトリ名>/` で配信します。`.specdojo/specdojo.local.config.json` の差し替えも反映し、
見つからないリポジトリは警告して飛ばします。取り込んだ文書の id はビルド時に frontmatter から読み、
`[[id]]` と `[[<リポジトリ名>:<id>]]` で引けます。private のリポジトリを取り込むと公開のサイトに出ます。
詳細は SpecDojo の設定リファレンスの「文書サイトへの取り込み」を参照してください。

`dev` の間は、利用リポジトリの `docs/` に加え、`repos` と次の `SPECDOJO_DOCS_PRODUCT_REPOS` で取り込んだ
リポジトリの `docs/ja/product/` も監視し、編集・追加・削除（図と、自動で用意する入口のページを含む）を
起動し直さずに反映します。写す対象は起動時と同じで、ドットで始まるファイルと `node_modules`、シンボリックリンクは
写しません。取り込んだリポジトリには書き込みません。

ページの追加・削除と、表示名（H1 など）・文書 ID の変更に伴う、サイドバー・上のメニュー・`[[id]]` のリンクは、
画面をリロードすると最新になります。続く変更はまとめて反映し、画面の接続は切りません。実行の記録が増えただけでは
作り直しません。読めないファイルがあるときは、理由を端末に示して前の内容を保ちます。

`dev` では、表示している文書の ID を Frontmatter から読みます。`.specdojo/doc-index.json` が無いときや古いときも、
表示している文書への `[[id]]`（`[[specdojo:<id>]]` を含む）はページへつながります。`build` は今までどおり索引を使います。

次の変化は、`dev` を起動し直す（端末で `r` を押す）と反映されます。

- `repos` などの設定の変更（設定のファイルが変わると端末で案内します）と、起動時に見つからなかったリポジトリ。
- 画面の検索の対象。増えた文書は、起動し直すまで検索に出ません。

今の作業ツリーの project が設定で `coordinator.manages` を宣言しているとき（統括の project）は、`dev` だけが、
管理する project の文書を `/ja/projects/<manages の値>/` に、それぞれの `repos` の文書を `/ja/product/<リポジトリ名>/` に
取り込み、同じように編集を反映します。同じリポジトリの project は統合ブランチの作業ツリーから読みます。見つからない
project は理由を示して除きます。`dev --without-managed-projects` と `build` には、管理する project の文書・名前・パスを
載せません。詳細は SpecDojo の統括オーケストレーター設計ガイドの「管理する project の文書をまとめて見る」を参照してください。

project を持たないリポジトリ（specdojo-cli など）のサイトでは、次の環境変数で組み立てを足せます。
どれも設定しないときは今までどおりです。

- `SPECDOJO_DOCS_PRODUCT_REPOS`: `repos` を通さずに取り込むプロダクトのリポジトリの JSON。キーはリポジトリ名、
  値は path（workspace のルートからの相対か絶対）か `{"path": ..., "label": ...}`
  （例: `{"specdojo-lp":{"path":"../specdojo-lp","label":"lp"}}`）。取り込み方と、見つからないときに警告して
  飛ばすことは `repos` と同じです。`label` はサイドバーの区画の見出し（「プロダクト: lp」）に使い、無ければリポジトリ名です。
- `SPECDOJO_DOCS_PRODUCT_LABEL`: 利用リポジトリ自身の `docs/ja/product/` の区画の見出しを「プロダクト: `<名前>`」にします。
- `SPECDOJO_DOCS_PROJECT_SITE_URL`: `external_projects` の project の文書への wikilink と、上のメニューの
  「プロジェクト」の入口を、`source_url`（GitHub の表示）ではなく、その project の文書を載せたサイト
  （例: `https://projects.specdojo.org/`）のページへ向けます。サイトに載らない plan・result の実行記録と
  `trash/` の文書、YAML の中の id は `source_url` のままです。

project の文書だけを別のサイトとして公開する場合は、環境変数 `SPECDOJO_DOCS_SCOPE=projects` で組み立てます。
`docs/<locale>/projects/` と入口のページだけを載せ、package の SpecDojo の文書と `repos` のプロダクトの文書は
ステージングしません。そこへの wikilink と Markdown のリンクは次の先へ向けます。どれも設定しないときは従来どおり
すべてを載せます。

- `SPECDOJO_DOCS_PRODUCT_SITE_URL`: SpecDojo の文書と、`site` を宣言したリポジトリの文書を載せたサイトの URL。
  既定は `https://docs.specdojo.org/`。
- `SPECDOJO_DOCS_PRODUCT_LINKS`: リポジトリ名ごとのリンク先の JSON。`"site"` は上のサイトの `/ja/product/...`、
  URL（`https://github.com/<owner>/<repo>/blob/<branch>`）はそのファイル表示へ向けます。宣言しないリポジトリ
  （private のものなど）の文書へはリンクしません。
- `SPECDOJO_DOCS_SOURCE_REPOSITORY_URL`・`SPECDOJO_DOCS_SOURCE_BRANCH`: サイトから外した実行記録（plan・result）の
  正本のリポジトリの URL と既定のブランチ。`SPECDOJO_DOCS_SOURCE_PROJECT_BRANCHES` は project ごとのブランチの JSON
  （例: `{"prj-0002":"project/prj-0002/develop"}`）です。
- `SPECDOJO_DOCS_SPECDOJO_SOURCE_URL`: 上のサイトにページの無い SpecDojo の文書（id の無い YAML）の正本の URL。
  既定は `https://github.com/specdojo/specdojo-cli/blob/main`。

この範囲では、wikilink を次の順でも引きます。どれでも決まらないときは、今までどおり警告します。

- id を持たない SpecDojo の文書（exec のテンプレートなど）は `[[specdojo:<ファイル名>]]` で引きます。
  OpenAPI 形式の YAML は `x-spec-meta` の id を読みます。
- project の文書に無い project 修飾の id（`[[prj-0001:cdfd-overview]]`）は、プロダクトの文書の同じ id へ向けます。
- 同じ id が複数のプロダクトのリポジトリにあるときは、リンクを書いた文書の project が `repos` に宣言した
  リポジトリを選びます。それでも決まらないときは決め打ちせず警告します。`[[<リポジトリ名>:<id>]]` はそのリポジトリを指します。

利用リポジトリに `docs/index.md` が無いときは、サイトのトップ（`/<base>/`）として SpecDojo の文書と
`.specdojo/specdojo.config.json` の project ごとのトップへのリンクを置いたページを、ステージングに用意します。
`docs/` 配下にある project のトップ（`/ja/projects/<project-id>/`）に `index.md` が無いときも、
登録簿の一覧・派生ビュー・管理ログのうち生成済みのものへのリンクを置いたページを用意します。
利用リポジトリに `index.md` があればそちらを使い、上書きしません。`docs/ja/index.md` が無いときは、
上のナビゲーションの「ホーム」がサイトのトップを開きます。

`mermaid` コマンドも `.vitepress/mermaid` に出力します。図の公開 URL は
`/mermaid/<hash>.svg` のままで、`build` は `.vitepress/dist/mermaid` へ SVG だけを含め、
`dev` は同じ URL で配信します。利用者の `public/` は従来どおり配信し、生成処理で変更・削除しません。
旧配置の `public/mermaid/` と `specdojo-kata-staging/` は自動削除しないため、移行時に内容を
確認し、不要な生成物だけを手動で片付けてください。

Mermaid 図の生成に失敗した場合、`dev` は起動時・文書の追加や変更時とも、文書のパス・図の番号・
エラーの要点を警告し、その図を飛ばしてほかの図とページの表示を続けます。図を修正すると、次の
変更検知で再生成します。`build` と `mermaid` はすべての図を処理してから、失敗した図をまとめて
表示し、終了コード 1 で失敗します。構文エラーのある図を含むサイトの公開を防ぐためです。
失敗した図の途中生成 SVG は削除し、manifest には成功した図のハッシュだけを記録します。
一部の図が失敗した文書は成功済みとしてスキップせず、次の生成時に再試行します。
走査中に Markdown が削除された場合は、従来どおり警告して飛ばします。

サイドバーは URL の範囲ごとに分かれ、`/ja/specdojo/` では SpecDojo 文書、
`/ja/projects/<project-id>/` では対象 project の文書だけを表示します。
`execution/runs/<origin>/<item>/<run>/` の `plan.md`・`result.md` と、旧配置の
`execution/exec/plans/`・`execution/exec/results/` はページとしてビルドせず、
`exec-records.md` などからのリンクを GitHub 上の正本へ置き換えます。
event などの実行記録はページとして残しますが、サイドバーには列挙しません。project の dashboard
から `exec-records.md` を経由して参照できます。

ローカル検索には SpecDojo 文書と登録簿一覧 `pjr-index` を含め、登録簿の個票、派生ビュー、管理ログ、
実行記録を含めません。登録項目は `pjr-index` のタイトル・説明・結論から検索し、一覧のリンクから
個票へ移動します。

文書の本文の前には、その文書の grade の要約（判定・点数・指摘の件数・採点の日時・評価者）を出します。
指摘があるときは折りたたみで、開くと指摘の一覧が重い順に出ます。記録は次の順に探し、`document` と `path` の
両方が表示中の文書の元のファイルと一致する最初のものを使います。YAML の表示用ページでは、元の YAML を対象にします。

1. 利用リポジトリの `docs/ja/projects/<project-id>/execution/grade/results/`
2. `external_projects` に宣言した project の `execution/grade/results/` と、その下のリポジトリ名のフォルダー
   （例: `results/cli/`）。`source_url` の無い project も対象です。

指摘の場所は、記録した文を今の本文から探し直し、章の見出しと、Frontmatter を含む今のファイルの行番号で
示します。同じ文が複数あれば記録の行に最も近いものを採り、表の幅の違いは同じ行とみなします。空行・表の
罫線・コードの囲みを指す記録では、文の代わりに章の見出しを出します。見つからない指摘は行番号を出さず、
「採点の後に変わった箇所」と採点時の文を示します。

採点の後に元のファイルが変わった文書には「採点後に変更あり」と示します。記録の `path` は、記録を持つ
リポジトリの主の作業ツリーからの相対として解決するため、製品のリポジトリは採点したときと同じ相対の位置に
置いてください（linked worktree で組み立てるときは主の作業ツリーの位置で比べます）。読めない記録は警告して
飛ばします。宣言した project に記録の置き場があるのに、どの文書の記録も見つからないときは、`build` の終わりに
警告します。記録の置き場を調べるのは起動ごとに 1 回だけのため、`dev` の途中で増えた記録は再起動すると出ます。

Markdown の `d2` コードブロックも `build` / `dev` で SVG に変換します。別途 D2 CLI v0.9.0 を
PATH に配置してください。`specdojo` package 同梱の型に D2 の図があるため、利用リポジトリに図が無くても
要ります。既定の配置は ELK で、ブラウザは不要です。

- CLI が無いとき、`build` と `d2` は失敗します。`dev` は起動し、図の場所に代わりの表示を出して、端末で 1 回
  警告します。代わりの表示は `.vitepress/d2/` に残さず、CLI を入れて起動し直すと図が出ます。
- CLI の版が違うときと構文エラーは、`dev` でも `build` でも失敗します。構文エラーは文書と fence の行番号を
  付けて報告します。
- `specdojo devcontainer scaffold` と `init --devcontainer` が作る Dev Container には、作成時に CLI が入ります。
  既にある `.devcontainer/` には、`npx specdojo update --files-only` で `install-d2.sh` と `post-create.sh` の差分を
  取り込み、コンテナの中で `bash .devcontainer/install-d2.sh` を流します。

`npx specdojo-docs-site d2 .` で SVG だけを生成できます。出力は `.vitepress/d2/`、公開 URL は
サイトの base に続く `/d2/<hash>.svg` です。生成・参照側は CLI の版・配置・コードから求めた
同じハッシュを使います。生成済み SVG は再利用し、参照のなくなったハッシュ名の SVG だけを削除します。
図はコードブロック内で完結させ、外部 import を使いません。ルートの図だけを書き出し、
layers・scenarios・steps の追加ページは対象にしません。開発中は文書の追加・変更・削除に追従します。

本リポジトリの D2 構文検査は `node tools/lint-d2.mjs [<Markdown のパスまたは glob> ...]` です。
引数なしでは `docs/**/*.md` を検査します。CLI の導入元は
[D2 v0.9.0 の公式リリース](https://github.com/d2lang/d2/releases/tag/v0.9.0)です。
