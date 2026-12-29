# CONTRIBUTING

## 1. 貢献の方針

このリポジトリでは、外からの貢献は [Issue](https://github.com/specdojo/specdojo-cli/issues) のみを受け付けており、Pull Request は今は受け付けていません。

### 1.1. Issue で受けるもの

- 不具合の報告、困りごと、機能や文書の要望、変更の提案を受け付けています。
- 失敗する最小の例や修正案がある場合も、Pull Request ではなく Issue に記載してください。

### 1.2. Issue の書き方

次の情報があると確認と対応が早くなります（GitHub の Issue テンプレートも利用できます）。

- 環境（OS、Node.js の版、`specdojo` の版、使っている AI agent など）
- 再現の手順、または失敗する最小の例
- 期待した動きと、実際の動き（エラーメッセージがあればそのまま）
- 要望や変更の提案の場合は、解決したい課題と案

### 1.3. Pull Request を受け付けていない理由

SpecDojo が配るものは、利用者のリポジトリで AI agent の動きを決める指示（本文・skill・hook・権限の設定など）です。一文の変更でも秘密情報の読み取りや意図しない push を引き起こしうるため、外からの変更を安全に確かめる負担が大きいことが理由です。

また、Issue として受けた内容を登録簿で管理して進めることで、完了条件と検証の記録を一貫して残せます。今後、方針を見直して小さな修正から受け付ける可能性はあります。

### 1.4. セキュリティの報告

セキュリティ上の脆弱性は、公開の Issue・Discussion・Pull Request には書かず、[SECURITY.md](SECURITY.md) に従って GitHub の非公開の脆弱性報告（[Security タブ](https://github.com/specdojo/specdojo-cli/security) の "Report a vulnerability"）から報告してください。日本語での報告も受け付けます。

### 1.5. 新しい抜け道への対応の基準

報告は [SECURITY.md](SECURITY.md) の対象の範囲と非公開の窓口に従います。対応は次の順に判断します。

1. SpecDojo 自身の実行経路（A）、agent の許可・規則・起動の設定（B）、統合の内容と変更を隠す操作（C）、状態・昇格・result などの記録（D）のどれに当たるかを決めます。当たらなければ実行環境と利用者の受け持ちとして、手順 4 で文書への反映の要否を決めます。
2. 次のいずれかなら「直す」の候補にします。
   - SpecDojo 自身が流す Git・Node・hook・起動コマンドが、agent の書いた値でコマンドを実行する。利用者が親検証に選んだ検査が実行するコードは、この判定には含めません。
   - 確かめを経ない変更が統合先に入る、または記録が偽られる。
   - 自分または次の agent の許可が広がる。
3. A〜D に当たっても、次のいずれかなら「文書に書く」にします。
   - 同じ権限を、守りのないもっと簡単な経路で得られ、塞いでも結果が変わらない。
   - 人や並行の作業の普通の操作を止めるか、確認の時間が目立って増える（目安は起動前後の確認 1 回で 1 秒）。
   - 前提が「agent が runner と同じ権限で任意のコードを実行できる」ことだけで、比較そのものを回り込める。
4. 既定の使い方で起きる、利用者が設定や運用で防げる、または SpecDojo が守っていると読める説明がある場合は「文書に書く」にします。既にガイドの「受け持ちの範囲」に含まれる種類なら「何もしない」とし、個別の例を足し続けません。

直すときは、次も確かめます。

- 同じ種類で名前を 1 つ足す直しが 2 回目になったら、列挙をやめ、種類ごとに塞ぐ設計から始めます。
- パッチに入れるのは、手順 2 の最初の項目（SpecDojo 自身の処理によるコマンド実行）だけです。ほかは設計を見てからマイナーで入れます。
- 同じ変更で、止めない変化と残る範囲も書きます。誤検知を避ける例外が 3 つを超えたら、作りを見直す合図とします。

## 2. 開発環境の概要

開発環境（Dev Container）は、隣の `specdojo-specdojo` リポジトリにあります。`specdojo-specdojo`・`specdojo-cli`・`specdojo-vscode` を同じ親のディレクトリに並べて clone し、`specdojo-specdojo` を VS Code の Dev Container で開きます。このリポジトリだけで開発する場合は、Node.js 22.17 以上で `npm ci`（`packages/docs-lint`・`packages/docs-site` でも）を流し、図の検査には d2（`.devcontainer/install-d2.sh`）と Chromium を用意します。下の Dev Container の節は、`specdojo-specdojo` で開いた環境の説明です。

このリポジトリでは、**devcontainer の起動は VS Code で行い**、日常的なターミナル作業は **`docker exec -it` で起動済みコンテナに入る**運用を前提にします。

## 3. この運用にする理由

- VS Code では **`Dev Containers: Reopen in Container`** を使うことで、`.devcontainer/devcontainer.json` に沿った正しい開発環境で開けます。
- GitHub Copilot Chat も、**実行中のコンテナにアタッチ**するより、**Reopen in Container** のほうが安定しやすいです。
- 日常のシェル作業は `docker exec -it` で十分です。
- `devcontainer CLI` は便利ですが、このリポジトリの日常運用では必須ではありません。

## 4. 前提

以下がインストールされていることを前提とします。

- Docker
- Visual Studio Code
- Dev Containers 拡張機能
- GitHub Copilot / GitHub Copilot Chat（必要な場合）

## 5. Quick Start

### 5.1. 起動

- VS Code でリポジトリを開く
- **`Dev Containers: Reopen in Container`** を実行する

### 5.2. 日常のシェル作業

- ローカル端末から **`npm run dc:bash`** でコンテナに入る

### 5.3. Copilot Chat

- VS Code 上の Copilot Chat を使う
- **`Attach to Running Container` は基本的に使わない**

## 6. いつもの使い方

### 6.1. VS Code で devcontainer を起動する

1. このリポジトリを VS Code で開く
2. コマンドパレットを開く
3. **`Dev Containers: Reopen in Container`** を実行する

初回は build に少し時間がかかることがあります。

### 6.2. 起動中のコンテナ名を確認する

ローカル端末で以下を実行します。

```bash
npm run dc:ps
```

もしくは、以下を使っても同様の情報が得られます。

```bash
docker ps --format "table {{.Names}}\t{{.Image}}\t{{.Status}}"
```

例:

```bash
awesome_app_devcontainer   vsc-awesome-app-123456   Up 2 hours
```

この例では、コンテナ名は `awesome_app_devcontainer` です。

なお、`npm run dc:name` を使うと、**このリポジトリの devcontainer に該当するコンテナ名だけ**が得られます。

### 6.3. コンテナの中に入る

```bash
npm run dc:bash
```

もしくは、 以下を使っても同様の操作ができます。

```bash
docker exec -it <container_name> bash
```

例:

```bash
docker exec -it awesome_app_devcontainer bash
```

### 6.4. 残った VS Code Server のプロセスを掃除する

`devcontainer.json` は `"shutdownAction": "none"` でコンテナを生かし続けるため、VS Code の再接続や更新のたびに旧 server や親を失った extension host がコンテナ内に残り、メモリを圧迫することがあります。`"init": true` で PID 1 を init にして孤児プロセスを回収し、接続時（`postAttachCommand`）に残骸を自動で停止します。

手動で確認・停止する場合は次を使います。

```bash
npm run vscode:ps          # vscode-server 系プロセスをメモリ順に表示する
npm run vscode:kill-stale  # 最新 commit 以外の server と孤児プロセスを停止する
```

停止対象は「最新 commit 以外の `server-main.js` とその子孫」と「PID 1 の子になった vscode-server 系プロセス」だけで、稼働中の接続は対象にしません。 あわせて `.devcontainer/ensure-cron.sh` が cron デーモンの起動を確認します（コンテナを VS Code の外で再起動すると `postStartCommand` が走らず cron が止まったままになり、routine が動かなくなるため）。`bash .devcontainer/kill-stale-vscode.sh --dry-run` で対象を表示だけできます。

`init` の変更はコンテナの rebuild（`Dev Containers: Rebuild Container`）後に有効になります。

### 6.5. AI CLI の設定の永続化

Claude Code の設定ファイルは `CLAUDE_CONFIG_DIR=/home/node/.claude` により、名前付きボリューム `specdojo-claude` に置かれます（`~/.claude/.claude.json`）。以前は `~/.claude.json` を別ボリューム `specdojo-claude-state` への symlink にしていましたが、`.devcontainer/prepare-agent-dirs.sh` が起動時に旧ファイルの内容を一度だけ写して symlink を外すため、rebuild 後も手作業は不要です。rebuild 後に `docker volume rm specdojo-claude-state` で旧ボリュームを削除できます。cron から起動する routine には `.devcontainer/specdojo-routine.cron` で同じ `CLAUDE_CONFIG_DIR` を渡しています。

Antigravity CLI（`agy`）は `post-create.sh` が `~/.local/bin` に導入し、`~/.config/antigravity`（`config.toml`）と `~/.gemini`（OAuth トークン `antigravity-cli/antigravity-oauth-token`、会話履歴、`mcp_config.json`、skills 用の `config/`）を名前付きボリューム（`specdojo-antigravity` / `specdojo-gemini`）で永続化します。コンテナ内では資格情報はキーリングではなく `~/.gemini` 配下のファイルに保存されるため（2026-09-21 に確認）、`ANTIGRAVITY_API_KEY` を渡す必要はありません。

### 6.6. 配布コードの依存パッケージ

npm パッケージとして配布される `src/` 由来のコードが実行時に読み込む外部パッケージは、ルートの `package.json` の `dependencies` または `peerDependencies` に宣言します。開発環境にだけ導入される `devDependencies` へ置くと、公開パッケージを導入した利用者の環境では読み込めません。Node.js 標準モジュールは `node:` 付きで読み込みます。

型だけの import は実行時依存に含みません。テストや `tools/` だけが使うパッケージは、従来どおり `devDependencies` に置けます。`src/` に外部パッケージの import を追加した場合は、`npm run check` で依存宣言の検査まで通ることを確認してください。

### 6.7. 本体の checkout で CLI を起動する

SpecDojo 本体の checkout とその worktree では、対象 checkout のルートで次を実行します。依存が未導入なら先に `npm ci` を実行してください。

```bash
npm run build
npm start -- --help
npm start -- where playbook --project prj-0001
```

既存の `start` script は `node dist/specdojo.js` です。`npm start -- <サブコマンドと引数>` は、その checkout の `dist/specdojo.js` を直接起動します。`--` は npm と CLI の引数を区切ります。`src/` の変更・merge・ブランチ切り替えの後は、起動前に `npm run build` で dist を作り直します。`npm start` 自体は build しません。

本体パッケージは自分自身を `node_modules/.bin/specdojo` へリンクしないため、本体での `npx specdojo` や裸の `specdojo` は npx の複製や PATH 上の別 checkout を起動することがあります。`--version` が同じでも実行元の確認にはなりません。利用リポジトリへ SpecDojo を依存として導入した場合の `npx specdojo` と使い分け、オーケストレーターへも本体では `npm start --` でコマンドを提示・実行するよう伝えます。

build した変更の確認には、対象機能が変わる読み取りコマンドを同じ checkout から実行します。起動先だけを調べる場合は、`src/specdojo.ts` の CLI 説明へ一時的な識別文字列を加え、build 後の `npm start -- --help` に現れることを確かめられます。確認後は変更を戻して再度 build し、識別文字列が消えることまで確認します。

### 6.8. CLI が作る文を言語ごとの表へ移す

CLI が作る文と文書の言語は、設定の `output_locale`（既定は `ja`）で選びます。文は機能ごとの表 `src/<機能>/messages/ja.ts`・`en.ts` に置き、コードには書きません。前例は `src/dashboard/messages/` です。

移す手順:

1. 変える前の実装で、日本語の出力の期待値を作ります。分岐をひととおり通るデータを ASCII で用意し、出力をファイルのスナップショットに残します（前例は `tests/src/dashboard/dashboard-locale.test.ts`）。
2. `messages/ja.ts` に日本語の文を移し、`messages/en.ts` に訳を書きます。`en.ts` に `as const satisfies TranslatedMessages<typeof ja>` を付け、`index.ts` で `createTranslator` に渡します。
3. 言語は、コマンドの入口で `getOutputLocale(config)` から 1 回だけ取り、引数で渡します。表示の関数の中で設定を読みません。
4. 日本語の期待値が変わらないことと、英語の出力に日本語が残らないことをテストで確かめます。
5. `node tools/check-japanese-literals.mjs` で、表の外に日本語の文字列が残っていないことを確かめます。`src/` 全体が対象で、残っていると `npm run test:unit` が落ちます。

鍵と文の書き方:

- 鍵は `<章>.<役割>` とし、英語で意味を表します（例: `recommended.overdue`）。表の列は `column.<名前>`、どの章でも使う語は `common.<名前>` にまとめます。
- 文は 1 つの鍵に丸ごと置き、変わる値だけを `{name}` で差し込みます。語順は言語で変わるため、`${数}${単位}` のように断片をつなぎません。
- 英語で単数と複数が変わる文は `{ one, other }` で書きます。どちらを使うかは差し込む値 `count` で決まります。
- 見出しの記号・章番号・表の罫線・リンクなどの Markdown の形はコードに残します。
- ID・設定のキー・コマンド名・状態の値・`_TODO_` などの機械が読む目印は訳さず、コードに残します。内部の判別に使う値も表に置かず、英語の識別子にします。
- 訳語は用語集の `englishName`、次に `docs/en` の文書にそろえます。

文の表だけで済まないものは、次のように扱います。

| 対象                     | 扱い                                                                                                            |
| ------------------------ | --------------------------------------------------------------------------------------------------------------- |
| 日付・時刻               | どちらの言語でも `YYYY-MM-DD`・`MM-DD HH:mm`・ISO 8601 のまま。`toLocaleString` は使わない                      |
| 数                       | 桁区切りを付けず、どちらの言語でも同じに書く                                                                    |
| 決まった数の値を並べる文 | 区切り（読点とカンマ）と括弧（全角と半角）も含めて 1 つの文にする                                               |
| 数の決まらない一覧       | ID などの一覧は両方の言語でカンマと空白。文の一覧で区切りを変えるときは、区切りを `common.listSeparator` に置く |
| 並べ替え                 | 訳した文では並べ替えず、ID や状態の値で並べる                                                                   |

生成した文書を CLI が読み戻す所（見出しや列の名前で探す所）は、書き出しに使う言語ではなく、文書に書かれた言語で読みます。その鍵のすべての言語の文（`[ja.key, en.key]`）を候補にし、どれかに一致すれば読めるようにします。書かれた言語を推測して設定と比べたり、読めない言語を空として扱ったりしません。書き直すときは、見つけた節をその場で置き換え、もう片方の言語の同じ節を足しません。片方の言語で作った文書をもう片方の設定で読むテストを付けます。

plan と result に差し込む文も、同じように表へ置きます。plan の文は `src/shared/messages`、result の文は `src/exec/messages` です。文の言語は設定ではなく、実際に使った雛形の言語にそろえます（`resolveExecTemplate`・`resolvePlanTemplate` が返す `locale`）。英語の雛形が無いときに、日本語の雛形へ英語の文が混ざらないようにするためです。plan と result の見出しは `src/shared/document-headings.ts` の対応の表だけに置き、雛形・書き出し・読み取りの 3 つで同じ語を使います。雛形を訳すときは、先にこの表へ見出しの語を足します。

採点の指示・会話に入れる合図・`catalog plan prompt` の文も、ほかの文と同じく表に置きます。訳さずに残す文があるときは、ファイルやフォルダがまるごとその文なら `EXEMPT_PATHS` に理由とともに書き、一部だけなら、その文か、それを含む宣言の直前に `// i18n-exempt: <理由>` と書きます。

外部の i18n のライブラリーは使っていません。必要な機能が 2 つの言語の表・値の差し込み・単数と複数の切り替えだけで、鍵と値の検査は TypeScript の型と `tests/src/shared/message-catalogs.test.ts` で足りるためです。

## 7. npm への公開

`main` への昇格と公開は別の操作です。昇格しただけでは何も公開されません。公開とサイトの更新は、`main` 上の commit に付けたタグの push で GitHub Actions が起動し、Trusted Publishing（OIDC）で npm へ登録します。ただし**そのままでは公開されません**。staged publishing を使っており、公開は maintainer の承認が要ります。

| タグ                   | 起動する workflow                    | 対象                                |
| ---------------------- | ------------------------------------ | ----------------------------------- |
| `v<version>`           | `publish-specdojo.yml`、`deploy.yml` | `specdojo` と GitHub Pages のサイト |
| `docs-lint-v<version>` | `publish-docs-lint.yml`              | `@specdojo/docs-lint`               |
| `docs-site-v<version>` | `publish-docs-site.yml`              | `@specdojo/docs-site`               |
| `update-v<version>`    | `publish-update.yml`                 | `@specdojo/update`                  |

各 workflow は、タグが `main` 上の commit を指すこと、タグの版が対象の `package.json` の版と一致することを確かめ、満たさなければ失敗します。手動実行（workflow_dispatch）でも、`main` 上の commit であることは確かめます。

### 7.1. 手順

version は `develop` 上で上げます。`npm version` が作るタグは `develop` の commit を指すため、`--no-git-tag-version` を付けてタグを作らせません。`main` への直接 push は `protect-main` hook が禁止するため、Pull Request で昇格します。

次のコマンドは、このリポジトリの統合ブランチ `develop` で書いています。リリースの道具 `tools/release/publish.mjs` は、現在のブランチが `develop` か `project/<id>/develop`（`<id>` は `.specdojo/specdojo.config.json` の `projects` にある ID）なら統合ブランチとして受け付けます。公開の準備の間も `develop` の変更を続けるときは `release/<version>` から出します（「公開の準備中も develop の変更を続ける」を参照）。パッチは `hotfix/<version>` から出します（「パッチを出す」を参照）。ほかの名前のブランチから出す場合は `--develop-branch <ブランチ>` で指定します。

版を上げる前に `npm run check:release` を流します。静的な検査と全件のテストに加えて、原文より古い翻訳（`specdojo index stale-translations --strict`）が 1 件でもあると失敗します。

版を上げた commit を `develop` へ push した後は、次の 1 つのコマンドで、`develop` の先頭の検査の確認から PR の作成・CI の待機・merge・`main` の検査の待機・タグの push・文書サイトの公開の確認・npm の承認・公開後の確認までが進みます。先に `--dry-run` を付けると、公開の対象と承認の順番を変更なしで確かめられます。

```sh
node tools/release/publish.mjs --version <version> --body <PR本文ファイル>
```

`main` への取り込みと公開を分けて進めるときは、`--phase` で段を選びます。

```sh
node tools/release/publish.mjs --version <version> --phase merge --body <PR本文ファイル>   # main の検査が通ったことの確認まで
node tools/release/publish.mjs --version <version> --phase publish                         # タグの push から公開後の確認まで
```

- PR がまだ取り込まれていないときは、`origin` の統合ブランチの先頭の commit で `ci` と `Onboarding` が成功していることを先に確かめます。失敗・取り消し・スキップ・未完了があるとき、実行が見つからないときは、PR へ進まずに止まります。完了は待ちません。直すか GitHub で流し直して成功させてから、同じコマンドで再開します。
- マージするのは、`ci`・`Onboarding` の成功と PR の CI を確かめた同じ commit だけです（`gh pr merge --match-head-commit`）。commit が食い違うとき、確かめた後に PR の先頭が進んだときは、マージせずに止まります。同じコマンドを流すと確かめ直します。
- タグを push した後は、そのタグの文書サイトの公開（`deploy.yml`）の成功と、CLI が案内する日本語・英語のページが開けることを確かめてから、npm の承認へ進みます。公開が失敗・取り消しのとき、待っても終わらないとき、ページが開けないときは、承認へ進まずに理由を示して止まります。
- どの流し方でも、取り込んだ commit の `main` の検査（`main` への push で動く workflow）が通るまでタグを打ちません。検査の失敗・取り消しがあるとき、検査が見つからないときは止まります。CodeQL など止めない扱いの検査は PR のときと同じです。
- `specdojo` 以外の package は、版を上げてタグがまだ無いときだけ公開の対象になります。
- 途中で止まった場合は、同じコマンドを流すと続きから再開します。
- `--yes` は段ごとの確認だけを省き、npm の 2FA は省きません。

版の更新と、手で進める場合の手順は次のとおりです。

```sh
git switch develop
git merge origin/main          # 前回昇格分の取り込み。省くと履歴が分岐する
npm version minor --no-git-tag-version   # または patch。0.x では minor が破壊的変更を表す
npm run build
npm pack --dry-run             # 同梱範囲の確認
git commit -am "chore(release): <version> に上げる"
git push origin develop
gh pr create --base main --head develop --title "<version> を main へ昇格する"
```

merge 方式は **Create a merge commit** です。squash merge と rebase merge はリポジトリ設定で無効にしています。

merge したあと、`main` の検査が通ったことを確かめ、公開すると決めた時点で、`main` の昇格 merge commit にタグを付けて push します。

```sh
git fetch origin
git tag -a v<version> origin/main -m "v<version>"
git push origin v<version>
```

1 回の push に載せるタグは 3 つまでにします。4 つ以上をまとめて push すると GitHub が push のイベントを作らず、公開の workflow が起動しません（`publish.mjs` は分けて push します）。

### 7.2. 公開の準備中も develop の変更を続ける

マイナーの公開の候補を固めている間も `develop` で次の版の変更を続けるときは、公開の準備を始めるときに `develop` から `release/<version>` を切ります。入れるのは、公開の前の不具合の直し・版の番号・変更履歴だけです。ブランチの使い分けは、Git ブランチ運用標準の「マイナーとパッチのリリースのブランチ」に従います。

```sh
git fetch origin
git switch develop
git merge origin/main                          # 前回昇格分の取り込み
git switch -c release/<version> develop        # 例: release/0.23.0
npm version minor --no-git-tag-version
# CHANGELOG.md の未公開の節を、この版の節にする
npm run check:release
git commit -am "chore(release): <version> に上げる"
git push -u origin release/<version>
node tools/release/publish.mjs --version <version> --body <PR本文ファイル>
```

- `release/<version>` への push で、`ci` と `Onboarding`（Windows と macOS を含む）が動きます。手元の `npm run check:release` と並べて流せます。
- 公開の前に見つかった不具合は、`release/<version>` で直して push します。`develop` で先に直したものは `git cherry-pick -x <commit>` で写します。`develop` を `release/<version>` へ merge しません。
- `publish.mjs` は、`--version` と同じ版の `release/<version>` を `develop` と同じように扱います。先頭の commit の `ci` と `Onboarding` の成功を確かめることも同じです。版の違う `release/*` では止まります。
- 公開まで長引き、直しを `develop` でも先に使うときは、途中で `release/<version>` を `develop` へ merge できます。`CHANGELOG.md` と版の番号が衝突したときは、`develop` 側に次の版の未公開の節を残します。
- 公開した後、`main` を `develop` へ取り込み、`release/<version>` を消します。途中で `release/<version>` を取り込んだ場合も、この取り込みは省きません。

```sh
git switch develop
git merge origin/main                          # CHANGELOG.md は、未公開の節の下に公開した版の節を残す
git push origin develop
git push origin --delete release/<version>
```

### 7.3. パッチを出す

マイナーは `develop` にまとめ、公開した版の不具合の修正を中心にパッチで出します。パッチに入れてよい変更とブランチの使い分けは、Git ブランチ運用標準の「マイナーとパッチのリリースのブランチ」に従います。

```sh
git fetch origin
git switch -c hotfix/<version> origin/main     # 例: hotfix/0.22.1
# 修正を commit する。develop で先に直したものは git cherry-pick -x <commit> で写す
npm version patch --no-git-tag-version
# CHANGELOG.md に、この版の節（パッチに入れた変更だけ）を足す
npm run check:release
git commit -am "chore(release): <version> に上げる"
git push -u origin hotfix/<version>
node tools/release/publish.mjs --version <version> --body <PR本文ファイル>
```

- `publish.mjs` は、`--version` と同じ版の `hotfix/<version>` を `develop` と同じように扱います。先頭の commit の `ci` と `Onboarding` の成功を確かめることも同じです。
- 公開した後、`main` を `develop` へ取り込み、`hotfix/<version>` を消します。取り込みを忘れると、次のマイナーで不具合が戻ります。

```sh
git switch develop
git merge origin/main                          # CHANGELOG.md は、未公開の節の下にパッチの節を残す
git push origin develop
git push origin --delete hotfix/<version>
```

### 7.4. 承認して公開する

workflow が成功すると、その版は staged 状態で登録されます。**利用者にはまだ届きません。** 承認は 2FA が要るため、人が行います。

`publish.mjs` は package ごとに `npx -y npm@^11.15.0 stage approve <stage-id>` を同じ端末で起動します。利用者は 2FA の操作だけを行い、npm に login していなければ先に起動される login も行います。`@specdojo/update` が対象のときは先に承認し、npm の `latest` に反映されてからほかの package の承認へ進みます。`specdojo update` が `npx @specdojo/update@latest` を呼ぶためです。

npm の自動の確認が終わる前に承認すると E409 で失敗します。`publish.mjs` はその package を後回しにしてほかの package を承認し、3 分おきに 5 回まで承認をやり直します。やり直しでは 2FA をもう一度求められることがあるため、端末を開いたままにしてください。待つ間の表示が「自動の確認待ち」なら手動の承認は不要で、「手動の承認が必要」なら表示されたコマンドで承認します。

端末でない環境で流したとき、stage-id が取れないとき、ほかの理由で承認に失敗したとき、やり直しの上限に達したときは、承認のコマンドを表示して `latest` への反映を待ちます。別の端末か npmjs.com で承認すると続きへ進みます。手で承認する場合や中身を検査する場合は、次のコマンドを使います（`npm stage` には npm 11.15.0 以上が必要です）。

```sh
npm stage list specdojo         # 保留中の一覧と stage-id
npm stage view <stage-id>       # 詳細
npm stage download <stage-id>   # tarball を取得して中身を検査
npm stage approve <stage-id>    # 承認して公開。2FA のワンタイムパスワードを求められる
npm stage reject <stage-id>     # 取りやめる
```

`npm stage download` で公開前に実物を検査できます。agent が編集した成果物を配る以上、この確認の機会を残すために staged publishing を選んでいます。

`@specdojo/docs-lint`、`@specdojo/docs-site`、`@specdojo/update` も同じ手順です。それぞれ `docs-lint-v<version>`、`docs-site-v<version>`、`update-v<version>` のタグで起動します。

### 7.5. 注意

- **workflow の success は公開を意味しません。** 承認するまで `npm view <package> version` は前の版を返します。
- サイト（`deploy.yml`）は `v<version>` のタグで更新されます。新しい版の CLI が案内するページが先に開けるように、サイトの公開が成功してから npm を承認します（`publish.mjs` はこの順で進めます。手で進める場合は `gh run list --workflow deploy.yml` で成功を確かめてから承認します）。サイトが公開された後は、承認までの間を空けないでください。
- GitHub Pages の `github-pages` environment に deployment branch の制限がある場合は、`v*` のタグを許可に加えます。加えないと deploy が environment の保護規則で拒否されます。
- staged 版も公開版と同じ版番号空間を使います。`0.3.0` を staged にしたら、同じ `0.3.0` で publish し直せません。取りやめる場合は `npm stage reject` します。
- 承認前に修正が必要になった場合は、reject してから版を上げ直します。タグも新しい版で付け直します。

## 8. 推奨しない使い方

### 8.1. 実行中のコンテナに VS Code で直接アタッチする

**`Dev Containers: Attach to Running Container...`** は、このリポジトリの日常運用では推奨しません。

理由:

- `devcontainer.json` ベースの起動と挙動がずれることがある
- Copilot Chat の警告や互換性問題が出やすい
- 拡張機能の実行場所が変わり、挙動が不安定になることがある

### 8.2. VS Code を2つ開いて同じディレクトリを同時に編集する

同じコンテナを使う場合でも、**同じディレクトリを2つの VS Code ウィンドウで同時に開く**運用は避けてください。

必要なら:

- 片方は VS Code 本体
- 片方は Chat 専用ウィンドウ
- または別サブディレクトリを開く
