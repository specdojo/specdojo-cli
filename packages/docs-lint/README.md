# @specdojo/docs-lint

SpecDojo 文書向けの remark プラグインと検証 CLI を提供します。

```bash
npm install --save-dev specdojo @specdojo/docs-lint
```

remark プラグインは次の公開 export から参照できます。

- `@specdojo/docs-lint/remark/md-content`
- `@specdojo/docs-lint/remark/no-unescaped-angle-placeholder`
- `@specdojo/docs-lint/remark/frontmatter-ajv2020`

`remark/md-content` は content schema の対象にかかわらず、本文の段落先頭に残った `_CONTEXT_:` を検出します。Frontmatter の `specdojo.status` が `ready` なら error、それ以外（状態の指定なしを含む）は情報です。コードブロックやインラインコードによる記法の説明は対象外です。

検証コマンドは `specdojo-docs-lint` から実行します。

```bash
npx specdojo-docs-lint yaml-schema --modeline
npx specdojo-docs-lint rulebook-schema-enums
npx specdojo-docs-lint history-links
npx specdojo-docs-lint md-content --schema <schema.yaml> --data <glob>
```

`yaml-schema --modeline` と `history-links` は、対象のファイルが 0 件なら終了コード 1 です。0 件で正しいときは `--allow-empty` を付けます。このときの文は、`.specdojo/specdojo.config.json` の `output_locale`（既定は `ja`）の言語で出します。

文書の検査は次のサブコマンドでも実行できます。

```bash
npx specdojo-docs-lint changed md
npx specdojo-docs-lint changed fm
npx specdojo-docs-lint mermaid [<Markdown path or glob> ...]
npx specdojo-docs-lint d2 [<Markdown path or glob> ...]
npx specdojo-docs-lint translation-structure [--glossary <path or glob>] [--strict] [<Markdown path or glob> ...]
npx specdojo-docs-lint active-content [<Markdown path or glob> ...]
```

- `changed <md|fm>` は、作業ツリーの `HEAD` からの追加・変更・名前の変更と未追跡の Markdown だけに markdownlint（`md`）または frontmatter の検査（`fm`）を流します。`md` は、続けて `docs/` の下のファイルに `active-content` も流します（終了コードは markdownlint のもの）。対象がなければ 0 で終わり、`md` と `fm` 以外は終了コード 2 です。
- `mermaid` は `mermaid` パッケージの `parse` で Mermaid の構文だけを検査します。ブラウザは使いません。対象を省略すると `docs/**/*.md` です。構文エラーと未検査があれば終了コード 1 です。
- `d2` は `d2` コマンド（`d2-version` が示す版）の `validate` で D2 の構文を検査します。`d2` が無い、または版が違うと終了コード 1 です。対象の省略は `mermaid` と同じです。
- `translation-structure` は、`docs/<locale>/` の翻訳を原文（既定は `docs/ja/` の同じパス）と比べます。見出し・ID・リンク先・コードブロック・表・翻訳元の版の食い違いは error（終了コード 1）、用語集の訳語が見当たらない語は warning です。`--strict` は warning でも終了コード 1 にします。対象を省略すると `docs/en/**/*.md`、`--glossary` を省略すると `docs/ja/product/**/gl-*.yaml` と `docs/ja/specdojo/samples/gl-sample.yaml` を使います。オプションの誤りは終了コード 2 です。
- `active-content` は、文書サイトが文字として見せずに動かす書き方を、ファイル・行・理由の警告で示します。対象は、`script` の要素、イベントの属性（`onclick`、Vue の `@click`・`v-on:`、`{onclick=...}` を含む）、`javascript:` のリンク、Vue の式（`{{ }}`）です。コード・コメント・`v-pre` の中は見ません。警告があっても終了コードは 0 で、対象のファイルがなければ 1、オプションの誤りは 2 です。対象の省略は `mermaid` と同じです。字下げのコードブロックの中の `{{ }}`、`:href` などの Vue の属性の式、`<!--@include: -->` で取り込む先は見ません。

`markdownlint` と `changed md` は、markdownlint の規則に次の独自の規則を加えます。

- `MD061`（`no-chinese-glyphs`）: 中国語の簡体字の字体。
- `MD062`（`no-trailing-attribute-braces`）: 文書サイトが属性と読む `{...}`。
- `MD063`（`no-unbalanced-html-tags`）: 文書サイトの組み立てを止める HTML のタグ。地の文の `<name>` のように閉じていないタグや、開始のない閉じタグを、VitePress と同じ読み方で探します。タグでない語は、コードの書式で囲みます。コード・コメント・自動リンク・正しく閉じた HTML は通します。`{{ }}` の中身と属性の誤りは調べません。

`docs/specdojo/` または `docs/ja/specdojo/` 配下の schema が作業ディレクトリにない場合は、同時に導入した `specdojo` パッケージ内の schema を解決します。
