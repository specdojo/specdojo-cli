---
specdojo:
  id: opr-docs-site-publishing
  type: operations
  status: draft
  rulebook: specdojo:opr-rulebook
  based_on:
    - ifd-specdojo
    - tsd-docs-site-hosting
  supersedes: []
---

# 運用手順: 文書のサイトの公開

## 1. 概要（docs-site-publishing）

docs.specdojo.org（製品の文書）と projects.specdojo.org（project の文書）の 2 つのサイトを GitHub Actions で組み立てて GitHub Pages へ公開し、公開した後に確かめる手順である。2 つのサイトの配置・公開の対象・wikilink の向き先は [[ifd-specdojo|インフラ構成図（SpecDojo実行環境）]] の文書配信ゾーンを正とし、本書はその運用を具体化する。`opr-index` は未作成のため、証跡と承認の共通規約は本書の中で定める。

projects.specdojo.org の workflow（`specdojo-specdojo` の `.github/workflows/publish-project-docs.yml`）は、2026-12-10 の時点で反映前の案である。反映するまで、そのサイトの手順は反映の手順（「運用変更作業」の「projects.specdojo.org を始める」）から行う。

## 2. 手順適用範囲・前提

| 項目     | 内容                                                                                                                                                                             |
| -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 対象     | docs.specdojo.org（specdojo-cli の `.github/workflows/deploy.yml`）と projects.specdojo.org（specdojo-specdojo の `.github/workflows/publish-project-docs.yml`）の組み立てと公開 |
| 対象外   | 閲覧の認証（PJR-PST5 で扱う）、`@specdojo/docs-site` の npm への公開の手順（specdojo-cli の `.github/workflows/publish-docs-site.yml`）、サイトの見た目と内容の変更              |
| 時間帯   | 定めない。公開は push・定期・手動で動き、利用者の承認を要する変更は利用者の都合に合わせる                                                                                        |
| 必要権限 | GitHub の specdojo organization の owner（Pages・environment・verified domain の設定）、Cloudflare の `specdojo.org` のゾーンの編集、Actions の手動の実行（write 以上）          |
| 使用手段 | GitHub の画面、`gh` CLI、`dig`、`curl`、ブラウザ                                                                                                                                 |
| 連絡先   | 利用者（GitHub・DNS の設定と push の承認）、オーケストレーター（workflow の反映・実行・確かめ）                                                                                  |

2 つのサイトの違いは次のとおり。

| 項目           | docs.specdojo.org                                                                                            | projects.specdojo.org                                                                                              |
| -------------- | ------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------ |
| 組み立てる場所 | specdojo-cli                                                                                                 | specdojo-specdojo                                                                                                  |
| 公開のきっかけ | `v*` のタグの push（stable）、`site/next` への push（`/next/`）、手動                                        | `project/prj-0001/develop` への push、1 日 1 回の定期（03:30 JST）、手動                                           |
| 載せるもの     | SpecDojo の文書（kata・guide・reference）と製品の文書（specdojo-cli・specdojo-lp）。project の文書は載せない | prj-0001 と prj-0002 の `docs/ja/projects/` だけ                                                                   |
| docs-site      | specdojo-cli の `packages/docs-site`                                                                         | 案 B の間は隣に取り出した specdojo-cli（develop）の `packages/docs-site`。次の版の公開の後は `@specdojo/docs-site` |
| `concurrency`  | `pages`                                                                                                      | `pages-projects`                                                                                                   |

担い手の略記: 「利用者」は利用者、「オーケストレーター」は prj-0001 の対話型オーケストレーターを指す。

## 3. 日次・週次・月次点検手順

| 頻度 | 手順                                                                                                                       | 実施者             | 完了条件                                                        | 証跡                   |
| ---- | -------------------------------------------------------------------------------------------------------------------------- | ------------------ | --------------------------------------------------------------- | ---------------------- |
| 週次 | `gh run list --repo specdojo/specdojo-specdojo --workflow publish-project-docs.yml --limit 7` で定期の実行の結果を一覧する | オーケストレーター | 直近 7 回に失敗が無い。失敗があれば「障害対応手順」へ移っている | 実行の URL（`run_id`） |

docs.specdojo.org はタグと `site/next` の push のときだけ動くため、定期の点検は設けず、公開のたびに「公開した後の確かめ」を行う。

## 4. 障害対応手順

| 優先度 | 初動目標            | 切り分け                                                                                                                        | 一次対応                                                             | 復旧                                                                                                   | エスカレーション                                                      |
| ------ | ------------------- | ------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------- |
| P1     | 気づいてから 1 時間 | 公開してはいけないもの（private のリポジトリの文書、plan と result の実行記録、秘密情報）が出ていないか、サイトが全く開けないか | 公開を止める（下の「公開を止める」）。止めたことを利用者へ伝える     | 原因を直した変更を統合ブランチへ入れ、手動で組み立てて「公開した後の確かめ」を行う                     | 公開を止めるかと、再開の判断は利用者が行う                            |
| P2     | 気づいてから 1 日   | 組み立ての失敗（前の版が残る）、未解決の wikilink の増加、サイドバーの欠け                                                      | 下の「止まったときの切り分け」で止まった段を特定し、前の版のまま待つ | 直した後に手動で組み立てる。直せない場合は直前に通った commit で組み立てる（「運用変更作業」の戻し方） | 公開の設定・workflow の変更が要るときは、案を書いて利用者の承認を得る |

公開を止める（利用者）:

1. 対象のリポジトリの Settings → Pages で「Unpublish site」を押す。
2. 再開は、直した後に workflow を手動で実行する（Pages の Source は GitHub Actions のまま残す）。

止まったときの切り分け（オーケストレーター）。実行のログは `gh run view <run_id> --log-failed --repo <リポジトリ>` で読む。

| 止まった段                       | よくある原因                                                             | 対応                                                                                                    |
| -------------------------------- | ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------- |
| 隣のリポジトリの取り出し         | ブランチ名の変更、private になったリポジトリ                             | workflow の clone の行を直す案を書く。private のリポジトリは取り出さず、リンクの表からも外す            |
| prj-0002 の重ね                  | `.specdojo/specdojo.config.json` の形の変更                              | 重ねる `node -e` を新しい形に合わせる案を書く                                                           |
| 生成物の作成（`specdojo build`） | CI に無い隣のリポジトリを引く段                                          | `--only register`・`--only yaml-pages`・`--only dashboard`・`--only index` を順に流す形へ替える案を書く |
| 組み立て（ヒープ不足）           | 文書の数の増加                                                           | `NODE_OPTIONS` の `--max-old-space-size` を上げる案を書く。runner のメモリを超えるときは利用者へ伝える  |
| 組み立て（dead link）            | 手元の絶対パスなど、解決できない Markdown のリンク                       | 元の文書のリンクを相対のパスか wikilink へ直す                                                          |
| 公開（deploy）                   | `github-pages` の environment が、きっかけのブランチ・タグを許していない | [[tsd-docs-site-hosting\|公開基盤の技術スタック定義]] の `github-pages` の environment の許可を見直す   |

## 5. アラート対応手順

| 段階     | 手順                                                                                           | 完了条件                                              | 証跡                        |
| -------- | ---------------------------------------------------------------------------------------------- | ----------------------------------------------------- | --------------------------- |
| 確認     | GitHub の Actions の失敗の通知（メール）か、閲覧者からの知らせを受けて、実行のログを開く       | 止まった段と、公開されている版が分かる                | 実行の URL（`run_id`）      |
| 暫定対応 | 公開してはいけないものが出ていれば P1、そうでなければ P2 として「障害対応手順」に従う          | 優先度を決め、利用者へ伝える要否が決まる              | 登録簿の項目（`ticket_id`） |
| 恒久対応 | 原因を直す項目を登録簿に起こし、直した後に手動で組み立てる                                     | 次の組み立てが通り、「公開した後の確かめ」が通る      | 項目と実行の URL            |
| 誤検知   | GitHub 側の一時的な失敗（runner の取得・成果物の upload の失敗）は、再実行が通ればクローズする | 再実行が通る。同じ失敗が週に 2 回以上なら項目を起こす | 実行の URL                  |

## 6. バックアップ確認・リストア手順

サイトの正本は各リポジトリの git の履歴と workflow であり、サイトの成果物はバックアップしない。リストアは、戻したい commit・タグで workflow を手動で実行して組み立て直すことで行う（「運用変更作業」の戻し方）。演習は設けない。docs.specdojo.org の stable の組み立てでタグからの組み立て直しを毎回行っており、それを演習に代える。

## 7. バッチ再実行・失敗時対応

- 検知: 「アラート対応手順」の確認と同じ。
- 再実行: 原因を除いた後に `gh workflow run <workflow のファイル名> --repo <リポジトリ>` で手動で実行する（オーケストレーター）。組み立ては毎回すべてを作り直すため、何度流しても結果は同じで、重複の害は無い。
- 重複の防止: `concurrency` で、実行中の 1 回は止めず、待っている分を最新の 1 回にまとめる。
- 上限: 原因を変えずに同じ失敗で 2 回止まったら再実行をやめ、P2 として項目を起こす。

## 8. 運用変更作業

| 変更種別                  | 承認者 | 実施条件                                         | 完了条件                                       | ロールバック条件                                           | 証跡                         |
| ------------------------- | ------ | ------------------------------------------------ | ---------------------------------------------- | ---------------------------------------------------------- | ---------------------------- |
| workflow の追加・変更     | 利用者 | 変更の中身を項目の対応結果に書き、承認を得ている | 手動の実行が通り、「公開した後の確かめ」が通る | 公開の後の確かめで、載せないものが載った・サイトが開けない | 項目、commit、実行の URL     |
| GitHub の設定・DNS の設定 | 利用者 | 「GitHub の設定と DNS の設定」の流れで承認を得た | 独自ドメインで HTTPS で開ける                  | 別のサイトが出る・証明書が発行されない                     | 項目の対応結果に設定した日時 |
| docs-site の版の切り替え  | 利用者 | 切り替える版が npm に公開されている              | 切り替えた版で組み立てが通る                   | 未解決の wikilink が増える・組み立てが止まる               | 項目、commit、実行の URL     |

重大な変更（公開を止める、独自ドメインを替える）は、事前に利用者が決め、閲覧者への周知は行わない（閲覧者は project の関係者に限られるため）。

### 8.1. 公開のきっかけ

- docs.specdojo.org（オーケストレーター）: stable は main に入った最新の `v*` のタグで組み立てる。リリースのタグの push で動く。`/next/` は `site/next` を develop へ fast-forward して push すると動く。
- projects.specdojo.org（自動）: `project/prj-0001/develop` への push、1 日 1 回の定期、手動で動く。prj-0002 のブランチには workflow を置かないため、`project/prj-0002/develop` の更新は次の組み立てで反映される。
- 手動（オーケストレーター）: `gh workflow run deploy.yml --repo specdojo/specdojo-cli`、`gh workflow run publish-project-docs.yml --repo specdojo/specdojo-specdojo`。

### 8.2. workflow の段の要点

段の中身の正本は各 workflow のファイルである。projects.specdojo.org の段は次の順に並ぶ。

1. 隣のリポジトリの取り出し: specdojo-cli・specdojo-vscode（develop）、specdojo-lp（既定のブランチ）、`project/prj-0002/develop` を本体の checkout の隣（`$GITHUB_WORKSPACE/..`）へ取り出す。CLI は linked worktree でも本体の checkout から `../<name>` を解決するため、隣に置く（PJR-G24N）。private の specdojo-assets は取り出さない。
2. prj-0002 の重ね: `docs/ja/projects/prj-0002/` を写し、`.specdojo/specdojo.config.json` の複製の中だけで `external_projects` の prj-0002 を外して `projects` に足す。commit しない。
3. 生成物の作成: `npm ci --ignore-scripts` の後に `specdojo register build --project prj-0002` と `specdojo build` を流し、git の管理外の登録簿の一覧・yaml-pages・dashboard・doc index を作る。
4. 組み立て: `NODE_OPTIONS=--max-old-space-size=8192`（PJR-2SRR）と `SPECDOJO_DOCS_SCOPE=projects` で docs-site を流す。リンク先は `SPECDOJO_DOCS_PRODUCT_SITE_URL`・`SPECDOJO_DOCS_PRODUCT_LINKS`・`SPECDOJO_DOCS_SOURCE_*` で与える（意味は docs-site の README）。この範囲ではサイドバーに個票（`controls/project-register/pjr-*.md`）を 1 件ずつ並べず、「プロジェクト登録簿」の下は登録簿の一覧と集計ビューへの入口だけにする（PJR-YYHB）。サイドバーは全ページの HTML に埋め込まれ、個票を並べると個票のページの約 9 割（約 770 KB）を占めて成果物が 200 MB になり、配置が打ち切られたためである。個票のページ自体は組み立てて公開し、一覧・集計ビュー・wikilink・検索から開ける。外す規則は docs-site の `register-item-paths.ts` にあり、docs.specdojo.org と `docs:dev` は変えない。
5. 公開: `.vitepress/dist` を Pages の成果物として upload し、`github-pages` の environment へ deploy する。配置の同期（`syncing_files`）は既定の 10 分で打ち切られることがあった（2026-12-11 に 3 回）ため、`deploy-pages` の `timeout` を 30 分（1800000 ms）に延ばしている。成果物が大きいと再び超えるので、個票のページが 100 KB 未満、成果物が 50 MB 未満であることを目安に、増えたらまずサイドバーと成果物の大きさを疑う。

docs.specdojo.org の段（stable と next を別の worktree で組み立てて 1 つにまとめる）は `deploy.yml` の注記を正とする。project の文書は重ねず、specdojo-lp は製品のリポジトリとして `SPECDOJO_DOCS_PRODUCT_REPOS` で取り込む。サイドバーの区画の見出しは `SPECDOJO_DOCS_PRODUCT_LABEL` と同じ変数の `label` で「プロダクト: cli」「プロダクト: lp」にする。上のメニューの「プロジェクト」の入口と project の文書への wikilink は `SPECDOJO_DOCS_PROJECT_SITE_URL` で projects.specdojo.org へ向ける。project の文書の索引を引くため、prj-0001・prj-0002 の統合ブランチは隣へ取り出したままにする（PJR-2TQS）。

### 8.3. projects.specdojo.org を始める

1. オーケストレーター: workflow の案（PJR-56GF の対応結果）を `project/prj-0001/develop` の `.github/workflows/publish-project-docs.yml` へ入れる。定期の組み立ても動かすなら、同じファイルを既定のブランチにも置く（schedule は既定のブランチの workflow で動き、checkout の `ref` で develop を組み立てる）。手元の組み立てで生成物を外すため、`.gitignore` に `/.vitepress/dist/`・`/.vitepress/cache/`・`/.vitepress/mermaid/`・`/.vitepress/d2/`・`/.vitepress/kata-staging/` を足す。push は `npx specdojo guarded-push --project prj-0001` で、利用者の承認を得て行う。
2. 利用者: 「GitHub の設定と DNS の設定」の「サイトを足す」の 2 を行う。
3. オーケストレーター: `gh workflow run publish-project-docs.yml --repo specdojo/specdojo-specdojo` で手動で実行し、「公開した後の確かめ」を行う。
4. オーケストレーター: docs.specdojo.org の上のメニューの「プロジェクト」の入口を projects.specdojo.org の prj-overview へ向け直す（PJR-2TQS。`deploy.yml` の `SPECDOJO_DOCS_PROJECT_SITE_URL`）。

### 8.4. GitHub の設定と DNS の設定

基盤（onamae.com・Cloudflare・GitHub Pages）の構成、設定値、初期の準備の手順、反映の確かめは [[tsd-docs-site-hosting|文書のサイトの公開基盤 技術スタック定義]] を正とする。本書では、サイトを足す・ドメインを替えるときの変更の流れだけを定める。

サイトを足す（例: projects.specdojo.org）:

1. オーケストレーター: 足すサイトの名前・組み立てるリポジトリ・配置してよい ref を項目の対応結果に書き、利用者の承認を得る。
2. 利用者: [[tsd-docs-site-hosting|文書のサイトの公開基盤 技術スタック定義]] の「初期の準備」のうち、Cloudflare の CNAME と GitHub Pages の段を行う（ネームサーバーと verified domain は済んでいれば確かめだけ）。
3. オーケストレーター: workflow を手動で流し、同じ文書の「動作確認」と、本書の「公開した後の確かめ」を行う。結果を項目の対応結果に書く。
4. オーケストレーター: 同じ文書の「採用設定」の表に、足したサイトの行を足す変更を起こす。

ドメインを替える:

1. 利用者: 新しい名前の Cloudflare の CNAME を足し、Pages の Custom domain を新しい名前に替え、証明書が出た後に Enforce HTTPS を有効にする。
2. オーケストレーター: 新しい名前で「動作確認」と「公開した後の確かめ」を行い、文書の中の古い URL（docs-site の `SPECDOJO_DOCS_PRODUCT_SITE_URL`・`SPECDOJO_DOCS_PROJECT_SITE_URL` など）を替える項目を起こす。
3. 利用者: 古い名前の CNAME を消す。転送を残すかは利用者が決める。

### 8.5. docs-site の版の切り替え（案 B から公開版へ）

projects.specdojo.org は、`SPECDOJO_DOCS_SCOPE` を持つ `@specdojo/docs-site` の版が npm に出るまで、隣の specdojo-cli（develop）の `packages/docs-site` で組み立てる（案 B）。公開版が出た後に次の順で切り替える。

1. 利用者: specdojo-cli で `docs-site-v<版>` のタグの push（`publish-docs-site.yml`）を承認し、npm に公開する。
2. オーケストレーター: specdojo-specdojo の `project/prj-0001/develop` で `npm install --save-dev @specdojo/docs-site@^<版>` を流す。
3. オーケストレーター: workflow の「Install the docs-site of specdojo-cli (develop)」の段を消し、組み立ての行を `npx --no-install specdojo-docs-site build .` に替える。D2 の導入は隣の specdojo-cli の `.devcontainer/install-d2.sh` を使い続ける。
4. オーケストレーター: 利用者の承認を得て push し、手動で実行して「公開した後の確かめ」を行う。未解決の wikilink の件数が切り替えの前と同じであることを確かめる。

戻すときは、3 の workflow の変更を戻して push する。

### 8.6. 公開した後の確かめ

担い手はオーケストレーター。

1. 未解決の wikilink の件数を実行のログから数え、前の回より増えていないことを確かめる。

   ```sh
   gh run view <run_id> --repo specdojo/specdojo-specdojo --log | grep -c 'unresolved wikilink'
   gh run view <run_id> --repo specdojo/specdojo-specdojo --log | grep -E '\[(site-scope|external-links)\]'
   ```

2. projects.specdojo.org に SpecDojo の文書と製品の文書が無いことを確かめる。どちらも 404 になる。

   ```sh
   curl -s -o /dev/null -w '%{http_code}\n' https://projects.specdojo.org/ja/specdojo/
   curl -s -o /dev/null -w '%{http_code}\n' https://projects.specdojo.org/ja/product/
   ```

3. ブラウザで projects.specdojo.org を開き、サイドバーに prj-0001 と prj-0002 が出ること、製品の文書への wikilink が docs.specdojo.org か各リポジトリの GitHub を指すことを確かめる。
4. docs.specdojo.org では、stable と `/next/` が開けること、`/next/` に開発中の版の帯が出ることを確かめる。
5. docs.specdojo.org の `/next/` に project の文書が無く（`/next/ja/projects/prj-0002/` が 404）、specdojo-lp の製品の文書があることを確かめる。ブラウザでは、サイドバーがプロダクトごとの区画（「プロダクト: cli」「プロダクト: lp」）に分かれていること、上のメニューの「プロジェクト」と project の文書への wikilink が projects.specdojo.org を指すことを確かめる。

   ```sh
   curl -s -o /dev/null -w '%{http_code}\n' https://docs.specdojo.org/next/ja/projects/prj-0002/
   curl -s -o /dev/null -w '%{http_code}\n' https://docs.specdojo.org/next/ja/product/specdojo-lp/
   ```

### 8.7. 戻し方

- 組み立てを前の状態に戻す（オーケストレーター）: 直前に通った commit・タグで手動で実行する。docs.specdojo.org の stable はタグで決まるため、`gh workflow run deploy.yml --repo specdojo/specdojo-cli` を流し直す。projects.specdojo.org は統合ブランチの先頭を組み立てるため、原因の commit を `git revert` で戻す変更を入れて push する（利用者の承認を得る）。
- 公開そのものを止める: 「障害対応手順」の「公開を止める」。

### 8.8. schema の公開とリリース

npm の公開と同じリリース作業で、同じタグの文書サイトの stable を公開する。ビルドの `schemas/v1/` に schema 一式（相対 `$ref` の参照先を含む）があることを確認し、公開後に `https://docs.specdojo.org/schemas/v1/pm-members.schema.yaml` が取得できることを確かめる。next には schema を公開しない。公開の操作は利用者が行う。

## 9. アカウント付与・剥奪手順

本書の範囲外。2 つのサイトは閲覧の認証を持たず、閲覧の認証は PJR-PST5 で扱う。GitHub の設定の権限は organization の権限の運用に従う。

## 10. 問い合わせ一次対応手順

| 分類                       | 一次対応                                                     | 引き継ぎ                                 |
| -------------------------- | ------------------------------------------------------------ | ---------------------------------------- |
| ページが開けない・古い     | 直近の実行の結果と、公開されている commit を確かめる         | 失敗していれば「障害対応手順」           |
| リンクが切れている         | 実行のログの未解決の wikilink に、その id があるかを確かめる | 元の文書の参照を直す項目を起こす（開発） |
| 載せてはいけないものがある | P1 として扱う                                                | 利用者へ伝える                           |

## 11. 証跡

| 証跡種別       | 保存先                 | 保管期間               | 参照権限             | 最低限残す識別子                    |
| -------------- | ---------------------- | ---------------------- | -------------------- | ----------------------------------- |
| 組み立てと公開 | GitHub Actions の実行  | GitHub の既定（90 日） | リポジトリを読める人 | `run_id`、組み立てた commit・タグ   |
| 変更と承認     | 登録簿の項目、commit   | リポジトリの履歴と同じ | リポジトリを読める人 | `ticket_id`、commit の SHA          |
| 設定の実施記録 | 登録簿の項目の対応結果 | リポジトリの履歴と同じ | リポジトリを読める人 | `ticket_id`、設定した日時と実施者   |
| 確かめの結果   | 登録簿の項目の対応結果 | リポジトリの履歴と同じ | リポジトリを読める人 | `ticket_id`、`run_id`、未解決の件数 |

## 12. 関連ドキュメント導線

| 種別 | ドキュメント ID                                                    | 目的                                                    | 備考                           |
| ---- | ------------------------------------------------------------------ | ------------------------------------------------------- | ------------------------------ |
| 方針 | `opd-index`                                                        | 運用方針への入口                                        | 未作成。運用方針の整備時に接続 |
| 構成 | [[ifd-specdojo\|インフラ構成図（SpecDojo実行環境）]]               | 2 つのサイトの配置・公開の対象・wikilink の向き先       | 本書の `based_on`              |
| 基盤 | [[tsd-docs-site-hosting\|文書のサイトの公開基盤 技術スタック定義]] | onamae.com・Cloudflare・GitHub Pages の設定と初期の準備 | 本書の `based_on`              |
| 分冊 | （本書のみ）                                                       | -                                                       | -                              |
