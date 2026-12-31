# SpecDojo

[English](https://github.com/specdojo/specdojo-cli/blob/main/README.md) | 日本語

**記して、形にして、磨き続ける。**

SpecDojo は、継続的仕様工学（Continuous Specification Engineering; CSpE、愛称 Spec道）を実践する道場です。判断と作業を登録簿に記録し、AI と一緒に仕様・設計・コードへつなげ、運用の間も今の状態に保ちます。仕様駆動開発のツールに対しては、その上流で仕様と設計の体系を担います。

「理解の負債」を減らし、シビックテックを続けられるものにすることを目指す、オープンソースの道具でもあります。理解の負債は、なぜ作り、なぜ決めたのかが失われて、後から余計な労力が要る状態です。型（Kata）に沿って、既存のコードや記録から仕様を起こし、根拠と推測を分け、人が確かめられます。[シビックテック入門ガイド](https://docs.specdojo.org/ja/specdojo/guides/civic-tech-starter-guide.html) を参照してください。

## できること

- **登録簿に残す**: 作業・判断・課題・質問・リスクを、1 件ずつ Markdown のファイルに記録します。SpecDojo がなくても Git でそのまま読めます。
- **会話で進める**: 同梱のオーケストレーターにやりたいことを話すと、CLI の操作に置き換えて実行します。状態を変える前に承認を求めます。直接の `git push` はせず、承認を得て `guarded-push` が許す範囲のブランチだけを送ります。
- **AI に隔離して任せる**: agent は別の Git worktree で作業し、人が結果を確かめてから項目を完了にします。
- **型へ広げる**: 100 種類以上の記述規則・手順・サンプル・テンプレートから、必要な分だけを使って成果物を作れます。
- **評定と講評**: npm package に含まれる `grade run` が文書の品質を評価し、`review` がタスクを完了してよいかを判断します。`grade` の区分は experimental で、版によってオプションや出力が変わることがあります。

| 道場の言葉 | SpecDojo の仕組み                                               |
| ---------- | --------------------------------------------------------------- |
| 型（Kata） | 成果物の作り方を定める rulebook・recipe・sample・template       |
| 技（Waza） | 記帳・作成・評定・講評を行う `specdojo` CLI                     |
| 流（Ryu）  | タスクごとに、型をどこまで基準にして進めるかを決める `approach` |

## 使い始める

Node.js 22.17 以上、npm、Git、使う AI agent の CLI を用意します。次は、既存の Web サイトのリポジトリ `landing-page` に、Claude Code で FAQ を加える例です。OS ごとの準備（Windows を含む）、ほかの agent、Dev Container は [環境の準備ガイド](https://docs.specdojo.org/ja/specdojo/guides/environment-setup-guide.html) を参照してください。

1. **導入する。** SpecDojo の記録をプロダクトの Git 履歴に混ぜないよう、`landing-page/` の隣にプロジェクトリポジトリを作ります。

   ```sh
   cd landing-page-workspace   # landing-page/ が入っているディレクトリ
   mkdir landing-page-specdojo
   cd landing-page-specdojo
   git init -b main
   npm init -y
   npm install --save-dev specdojo
   ```

2. **初期設定する。** 言語（`ja` か `en`）を選び、provider に `claude`、ニックネームに任意の名前を答えます。作られた土台を、自分で `main` に commit します。

   ```sh
   npx specdojo init
   git add .
   git commit -m "chore: initialize SpecDojo"
   ```

3. **オーケストレーターを起動する。** ここから先は「project を作って、FAQ を加える todo を起票して」のように話して進められます。オーケストレーターは project を作り、統合ブランチ `project/prj-0001/develop` を `main` から作って切り替えます。`main` には commit しません。以下のコマンドは、同じことを手で行う場合のものです。

   ```sh
   npm run orch:opus
   ```

   ```sh
   git switch -c project/prj-0001/develop main
   npx specdojo init --exec --provider claude --project prj-0001
   git add .
   git commit -m "chore: add project prj-0001"
   ```

4. **起票する。** コマンドが項目の ID を表示します。以下の `PJR-XXXX` をその ID に置き換えます。

   ```sh
   npx specdojo register add --project prj-0001 --type todo \
     --title "よくある質問（FAQ）セクションを追加する" --topic add-faq-section --commit
   ```

5. **プロダクトリポジトリをつなぐ。** `.specdojo/specdojo.config.json` の `projects.prj-0001` に `repos` を加えます。`integration_branch` は、終わった作業を取り込むブランチです（Git flow なら `develop`）。

   ```json
   "repos": [{ "name": "landing-page", "path": "../landing-page", "integration_branch": "main" }]
   ```

6. **完了条件を書いて、AI に実行させる。** `docs/ja/projects/prj-0001/controls/project-register/` にある個票に完了条件を書き、両方の変更を commit してから実行します。

   ```sh
   git add .
   git commit -m "chore: connect landing-page and define completion criteria"
   npx specdojo exec run --project prj-0001 --register PJR-XXXX --worktree
   ```

7. **確かめて close する。** commit と画面を自分で確かめてから、項目を完了にします。個票の「作業内容」の表に、`_TODO_` が残る行か、`done` でなく理由が「メモ」にない行があると close は止まるので、埋めて commit してから完了にします。ほかの章に残る `_TODO_` は警告だけで、close は進みます。気づいたことは次の項目として起票します。

   ```sh
   git -C ../landing-page log -1 --stat --first-parent
   npx specdojo register close --project prj-0001 --id PJR-XXXX \
     --conclusion "FAQ セクションを追加し、手元で表示を確かめた" --commit
   ```

版を上げるときは `npx @specdojo/update --dry-run` で計画を確かめ、`npx @specdojo/update` を実行します。配ったファイルだけを確かめるには `npx specdojo update --files-only` を使います。変更点は [CHANGELOG](https://github.com/specdojo/specdojo-cli/blob/main/CHANGELOG.md) にあります。

## 詳しい文書

詳細は [文書サイト](https://docs.specdojo.org/ja/) を正本とします。[英語版](https://docs.specdojo.org/en/) は段階的に整備しています。

- [specdojo.org](https://specdojo.org/): SpecDojo の考え方と始め方
- [環境の準備ガイド](https://docs.specdojo.org/ja/specdojo/guides/environment-setup-guide.html): macOS・Linux・WSL・Windows・Dev Container の前準備
- [Quick Start ガイド](https://docs.specdojo.org/ja/specdojo/guides/quick-start-guide.html): 導入から schedule・routine まで
- [全体概要ガイド](https://docs.specdojo.org/ja/specdojo/guides/specdojo-overview-guide.html): 全体像と、目的別の次の読み物
- [SpecDojo の考え方](https://docs.specdojo.org/ja/specdojo/philosophy/specdojo-philosophy.html): CSpE と理解の負債の定義
- [オーケストレーター運用ガイド](https://docs.specdojo.org/ja/specdojo/guides/orchestrator-operation-guide.html): agent ごとの起動設定、承認、push
- [CLI コマンドリファレンス](https://docs.specdojo.org/ja/specdojo/references/command-reference.html) と [設定リファレンス](https://docs.specdojo.org/ja/specdojo/references/specdojo-config-reference.html)

## ライセンスとフィードバック

[MIT ライセンス](https://github.com/specdojo/specdojo-cli/blob/main/LICENSE) で公開しています。[Issue](https://github.com/specdojo/specdojo-cli/issues) を歓迎します。SpecDojo が配るものは agent への指示であり、外部からの変更を確かめる負担が大きいため、Pull Request は今は受け付けていません。変更の提案は Issue でお願いします（詳しくは [CONTRIBUTING.md](https://github.com/specdojo/specdojo-cli/blob/main/CONTRIBUTING.md) を参照してください）。
