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

2 つのサイトはどちらも公開済みである（projects.specdojo.org は 2026-12-11 に公開した。PJR-56GF）。

## 2. 手順適用範囲・前提

| 項目     | 内容                                                                                                                                                                                       |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 対象     | docs.specdojo.org（specdojo-cli の `.github/workflows/deploy.yml`）と projects.specdojo.org（specdojo-specdojo の `.github/workflows/publish-project-docs.yml`）の組み立てと公開           |
| 対象外   | 閲覧の認証（付けない。「アカウント付与・剥奪手順」）、`@specdojo/docs-site` の npm への公開の手順（specdojo-cli の `.github/workflows/publish-docs-site.yml`）、サイトの見た目と内容の変更 |
| 時間帯   | 定めない。公開は push・定期・手動で動き、利用者の承認を要する変更は利用者の都合に合わせる                                                                                                  |
| 必要権限 | GitHub の specdojo organization の owner（Pages・environment・verified domain の設定）、Cloudflare の `specdojo.org` のゾーンの編集、Actions の手動の実行（write 以上）                    |
| 使用手段 | GitHub の画面、`gh` CLI、`dig`、`curl`、ブラウザ                                                                                                                                           |
| 連絡先   | 利用者（GitHub・DNS の設定と push の承認）、オーケストレーター（workflow の反映・実行・確かめ）                                                                                            |

2 つのサイトの違いは次のとおり。

| 項目           | docs.specdojo.org                                                                                            | projects.specdojo.org                                                         |
| -------------- | ------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------- |
| 組み立てる場所 | specdojo-cli                                                                                                 | specdojo-specdojo                                                             |
| 公開のきっかけ | `v*` のタグの push（stable）、`site/next` への push（`/next/`）、手動                                        | `project/prj-0001/develop` への push、1 日 1 回の定期（03:30 JST）、手動      |
| 載せるもの     | SpecDojo の文書（kata・guide・reference）と製品の文書（specdojo-cli・specdojo-lp）。project の文書は載せない | prj-0001 と prj-0002 の `docs/ja/projects/` だけ                              |
| docs-site      | specdojo-cli の `packages/docs-site`                                                                         | specdojo-specdojo の `package.json` が指す npm の公開版 `@specdojo/docs-site` |
| `concurrency`  | `pages`                                                                                                      | `pages-projects`                                                              |

担い手の略記: 「利用者」は利用者、「オーケストレーター」は prj-0001 の対話型オーケストレーターを指す。workflow の手動の実行・再実行・取り消し・無効化・有効化は、オーケストレーターの設定で禁じている。どの手順でも、オーケストレーターが流すコマンドを示し、利用者が流す。オーケストレーターは、実行の結果を読んで確かめる。

## 3. 日次・週次・月次点検手順

| 頻度 | 手順                                                                                                                       | 実施者             | 完了条件                                                        | 証跡                   |
| ---- | -------------------------------------------------------------------------------------------------------------------------- | ------------------ | --------------------------------------------------------------- | ---------------------- |
| 週次 | `gh run list --repo specdojo/specdojo-specdojo --workflow publish-project-docs.yml --limit 7` で定期の実行の結果を一覧する | オーケストレーター | 直近 7 回に失敗が無い。失敗があれば「障害対応手順」へ移っている | 実行の URL（`run_id`） |

docs.specdojo.org はタグと `site/next` の push のときだけ動くため、定期の点検は設けず、公開のたびに「公開した後の確かめ」を行う。

## 4. 障害対応手順

| 優先度           | 初動目標            | 切り分け                                                                                                                                                                    | 一次対応                                                                                                                        | 復旧                                                                               | エスカレーション                                                           |
| ---------------- | ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| P1（掲載の事故） | 気づいてから 1 時間 | 公開してはいけないもの（private のリポジトリの文書、plan と result の実行記録、秘密情報）が出ている                                                                         | 公開を止める（下の「公開を止める」）。止めたことを利用者へ伝える                                                                | 原因を直した変更を統合ブランチへ入れ、手動で組み立てて「公開した後の確かめ」を行う | 公開を止めるかと、再開の判断は利用者が行う                                 |
| P1（開けない）   | 気づいてから 1 時間 | サイトが全く開けない。直近の実行の結果、リポジトリの Settings → Pages の設定、[[tsd-docs-site-hosting\|公開基盤の技術スタック定義]] の「動作確認」の DNS と証明書の順に見る | 公開は止めない。実行が失敗していれば「止まったときの切り分け」、設定か DNS が原因なら同じ文書の「制約とトラブルシュート」に従う | 原因を直し、要れば手動で組み立てて「公開した後の確かめ」を行う                     | 設定と DNS の変更は利用者が行う。GitHub か Cloudflare の障害なら復旧を待つ |
| P2               | 気づいてから 1 日   | 組み立ての失敗（前の版が残る）、未解決の wikilink の増加、サイドバーの欠け                                                                                                  | 下の「止まったときの切り分け」で止まった段を特定し、前の版のまま待つ                                                            | 直した後に手動で組み立てる。すぐに直せない場合は「戻し方」に従う                   | 公開の設定・workflow の変更が要るときは、案を書いて利用者の承認を得る      |

公開を止める（利用者）。Unpublish だけでは、次の push・定期の実行や待っている実行が再び配備するため、先に workflow を止める。docs.specdojo.org は stable と `/next/` が 1 つのサイトなので、両方が止まる。`<リポジトリ>` と `<workflow>` は、`specdojo/specdojo-cli` と `deploy.yml`、または `specdojo/specdojo-specdojo` と `publish-project-docs.yml` とする。

1. 新しい起動を止める。

   ```sh
   gh workflow disable <workflow> --repo <リポジトリ>
   ```

2. 実行中と待ちの実行を一覧し、すべて取り消す（無効にしても、始まっている実行は止まらない）。一覧が空になるまで繰り返す。無効にした workflow の実行を出すには `--all` が要る。

   ```sh
   gh run list --all --workflow <workflow> --repo <リポジトリ> --json databaseId,status --jq '.[] | select(.status != "completed")'
   gh run cancel <run_id> --repo <リポジトリ>
   ```

3. リポジトリの Settings → Pages で「Unpublish site」を押す。
4. サイトの先頭と問題のページが 404 になり、2 の一覧が空のままであることを確かめる。キャッシュで前の内容が返る間は、404 になるまで確かめ直す。

再開は、原因を直して利用者が認めた後に行う。`gh workflow enable <workflow> --repo <リポジトリ>` で有効に戻し、「公開のきっかけ」の手動の実行で配備して「公開した後の確かめ」を行う。Pages の Source は GitHub Actions のまま残す。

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

| 段階     | 手順                                                                                                                | 完了条件                                              | 証跡                        |
| -------- | ------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------- | --------------------------- |
| 確認     | GitHub の Actions の失敗の通知（メール）か、閲覧者からの知らせを受けて、実行のログを開く                            | 止まった段と、公開されている版が分かる                | 実行の URL（`run_id`）      |
| 暫定対応 | 公開してはいけないものが出ているか、サイトが全く開けなければ P1、どちらでもなければ P2 として「障害対応手順」に従う | 優先度を決め、利用者へ伝える要否が決まる              | 登録簿の項目（`ticket_id`） |
| 恒久対応 | 原因を直す項目を登録簿に起こし、直した後に手動で組み立てる                                                          | 次の組み立てが通り、「公開した後の確かめ」が通る      | 項目と実行の URL            |
| 誤検知   | GitHub 側の一時的な失敗（runner の取得・成果物の upload の失敗）は、再実行が通ればクローズする                      | 再実行が通る。同じ失敗が週に 2 回以上なら項目を起こす | 実行の URL                  |

## 6. バックアップ確認・リストア手順

サイトの正本は各リポジトリの git の履歴と workflow であり、サイトの成果物はバックアップしない。リストアは「戻し方」に従い、組み立てる ref の中身を直して組み立て直す。演習は設けない。docs.specdojo.org の stable の組み立てでタグからの組み立て直しを毎回行っており、それを演習に代える。

## 7. バッチ再実行・失敗時対応

- 検知: 「アラート対応手順」の確認と同じ。
- 再実行: 原因を除いた後に、「公開のきっかけ」の手動の実行を行う（オーケストレーターがコマンドを示し、利用者が流す）。組み立ては毎回すべてを作り直すため、組み立てる ref が動いていなければ何度流しても結果は同じで、重複の害は無い。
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
- 手動（オーケストレーターがコマンドを示し、利用者が流す）: `--ref` に、`github-pages` の environment が配置を許す ref（[[tsd-docs-site-hosting|公開基盤の技術スタック定義]] の「採用設定」）を必ず付ける。省くと既定のブランチで動く。

  ```sh
  # docs.specdojo.org: site/next か v* のタグ
  gh workflow run deploy.yml --repo specdojo/specdojo-cli --ref site/next
  gh workflow run deploy.yml --repo specdojo/specdojo-cli --ref v0.19.1
  # projects.specdojo.org
  gh workflow run publish-project-docs.yml --repo specdojo/specdojo-specdojo --ref project/prj-0001/develop
  ```

`--ref` が決めるのは、動かす workflow の版と、配置の許可の判定である。組み立てる文書の ref は workflow が次のように選ぶため、`--ref` に古いタグを渡しても、その版の文書には戻らない。

| 対象                  | 組み立てる ref                                                         |
| --------------------- | ---------------------------------------------------------------------- |
| stable                | `main` に入っている `v*` のタグのうち、版の番号が最大のもの            |
| `/next/`              | `site/next` の先端（ブランチが無ければ `/next/` を組み立てない）       |
| projects.specdojo.org | `project/prj-0001/develop` の先端と、`project/prj-0002/develop` の先端 |

### 8.2. workflow の段の要点

段の中身の正本は各 workflow のファイルである。projects.specdojo.org の段は次の順に並ぶ。

1. 隣のリポジトリの取り出し: specdojo-cli・specdojo-vscode（develop）、specdojo-lp（既定のブランチ）、`project/prj-0002/develop` を本体の checkout の隣（`$GITHUB_WORKSPACE/..`）へ取り出す。CLI は linked worktree でも本体の checkout から `../<name>` を解決するため、隣に置く（PJR-G24N）。private の specdojo-assets は取り出さない。
2. prj-0002 の重ね: `docs/ja/projects/prj-0002/` を写し、`.specdojo/specdojo.config.json` の複製の中だけで `external_projects` の prj-0002 を外して `projects` に足す。commit しない。
3. 生成物の作成: `npm ci --ignore-scripts` の後に `specdojo register build --project prj-0002` と `specdojo build` を流し、git の管理外の登録簿の一覧・yaml-pages・dashboard・doc index を作る。
4. 組み立て: `NODE_OPTIONS=--max-old-space-size=8192`（PJR-2SRR）と `SPECDOJO_DOCS_SCOPE=projects` で docs-site を流す。リンク先は `SPECDOJO_DOCS_PRODUCT_SITE_URL`・`SPECDOJO_DOCS_PRODUCT_LINKS`・`SPECDOJO_DOCS_SOURCE_*` で与える（意味は docs-site の README）。この範囲ではサイドバーに個票（`controls/project-register/pjr-*.md`）を 1 件ずつ並べず、「プロジェクト登録簿」の下は登録簿の一覧と集計ビューへの入口だけにする（PJR-YYHB）。サイドバーは全ページの HTML に埋め込まれ、個票を並べると個票のページの約 9 割（約 770 KB）を占めて成果物が 200 MB になり、配置が打ち切られたためである。個票のページ自体は組み立てて公開し、一覧・集計ビュー・wikilink・検索から開ける。外す規則は docs-site の `register-item-paths.ts` にあり、docs.specdojo.org と `docs:dev` は変えない。
5. 公開: `.vitepress/dist` を Pages の成果物として upload し、`github-pages` の environment へ deploy する。配置の同期（`syncing_files`）は既定の 10 分で打ち切られることがあった（2026-12-11 に 3 回）ため、`deploy-pages` の `timeout` を 30 分（1800000 ms）に延ばしている。成果物が大きいと再び超えるので、個票のページが 100 KB 未満、成果物が 50 MB 未満であることを目安に、増えたらまずサイドバーと成果物の大きさを疑う。

docs.specdojo.org の段（stable と next を別の worktree で組み立てて 1 つにまとめる）は `deploy.yml` の注記を正とする。project の文書は重ねず、specdojo-lp は製品のリポジトリとして `SPECDOJO_DOCS_PRODUCT_REPOS` で取り込む。サイドバーの区画の見出しは `SPECDOJO_DOCS_PRODUCT_LABEL` と同じ変数の `label` で「プロダクト: cli」「プロダクト: lp」にする。上のメニューの「プロジェクト」の入口と project の文書への wikilink は `SPECDOJO_DOCS_PROJECT_SITE_URL` で projects.specdojo.org へ向ける。project の文書の索引を引くため、prj-0001・prj-0002 の統合ブランチは隣へ取り出したままにする（PJR-2TQS）。

### 8.3. projects.specdojo.org を始める

2026-12-11 に終えている。公開を作り直すとき（リポジトリを移すなど）は、次の順に行う。

1. オーケストレーター: `.github/workflows/publish-project-docs.yml` を `project/prj-0001/develop` に置く。定期の組み立ても動かすなら、同じファイルを既定のブランチにも置く（schedule は既定のブランチの workflow で動き、checkout の `ref` で develop を組み立てる）。push は `npx specdojo guarded-push --project prj-0001` で、利用者の承認を得て行う。
2. 利用者: 「GitHub の設定と DNS の設定」の「サイトを足す」の 2 を行う。
3. 利用者: 「公開のきっかけ」の手動の実行を行う。オーケストレーター: 「公開した後の確かめ」を行う。
4. オーケストレーター: docs.specdojo.org の上のメニューの「プロジェクト」の入口が projects.specdojo.org の prj-overview を指すことを確かめる（`deploy.yml` の `SPECDOJO_DOCS_PROJECT_SITE_URL`）。

### 8.4. GitHub の設定と DNS の設定

基盤（onamae.com・Cloudflare・GitHub Pages）の構成、設定値、初期の準備の手順、反映の確かめは [[tsd-docs-site-hosting|文書のサイトの公開基盤 技術スタック定義]] を正とする。本書では、サイトを足す・ドメインを替えるときの変更の流れだけを定める。

サイトを足す:

1. オーケストレーター: 足すサイトの名前・組み立てるリポジトリ・配置してよい ref を項目の対応結果に書き、利用者の承認を得る。
2. 利用者: [[tsd-docs-site-hosting|文書のサイトの公開基盤 技術スタック定義]] の「初期の準備」のうち、Cloudflare の CNAME と GitHub Pages の段を行う（ネームサーバーと verified domain は済んでいれば確かめだけ）。
3. 利用者: workflow を手動で流す。オーケストレーター: 同じ文書の「動作確認」と、本書の「公開した後の確かめ」を行う。結果を項目の対応結果に書く。
4. オーケストレーター: 同じ文書の「採用設定」の表に、足したサイトの行を足す変更を起こす。

ドメインを替える:

1. 利用者: 新しい名前の Cloudflare の CNAME を足し、Pages の Custom domain を新しい名前に替え、証明書が出た後に Enforce HTTPS を有効にする。
2. オーケストレーター: 新しい名前で「動作確認」と「公開した後の確かめ」を行い、文書の中の古い URL（docs-site の `SPECDOJO_DOCS_PRODUCT_SITE_URL`・`SPECDOJO_DOCS_PROJECT_SITE_URL` など）を替える項目を起こす。
3. 利用者: 古い名前の CNAME を消す。転送を残すかは利用者が決める。

### 8.5. docs-site の版の切り替え

projects.specdojo.org は、2026-12-12 から npm の公開版の `@specdojo/docs-site` で組み立てる（PJR-KCVA）。docs-site の変更をこのサイトへ反映するときは、次の順で版を上げる。

1. 利用者: specdojo-cli で `docs-site-v<版>` のタグの push（`publish-docs-site.yml`）を承認し、npm に公開する。
2. オーケストレーター: specdojo-specdojo の `project/prj-0001/develop` で `npm install --save-dev @specdojo/docs-site@^<版>` を流す。
3. オーケストレーター: 利用者の承認を得て push し、その push で動く組み立ての後に「公開した後の確かめ」を行う。

戻すときは、2 の `package.json` と `package-lock.json` の変更を戻して push する。D2 の導入だけは npm の版によらず、隣の specdojo-cli（develop）の `.devcontainer/install-d2.sh` を使う。

### 8.6. 公開した後の確かめ

担い手はオーケストレーター。

1. 未解決の wikilink の件数を実行のログから数え、前の回より増えていないことを確かめる。docs.specdojo.org では `--repo specdojo/specdojo-cli` に替え、段の名前（`Build the stable site`・`Build the next site`）で絞って版ごとに数える。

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

6. 公開してはいけないページが無いことを、配備した成果物の中身で確かめる（入口の 404 だけでは、下のページが無いことは分からない）。成果物は 1 日で消えるため当日に行い、過ぎていたら手動で実行し直して、その実行で確かめる。`<リポジトリ>` は「公開を止める」と同じ。

   ```sh
   mkdir -p tmp/pages/site
   gh run download <run_id> --repo <リポジトリ> --name github-pages --dir tmp/pages
   tar -xf tmp/pages/artifact.tar -C tmp/pages/site
   cd tmp/pages/site
   # a. plan と result の実行記録（両方のサイト）
   find . -name '*.html' | grep -E '/execution/(exec/(plans|results)/|runs/[^/]+/[^/]+/[^/]+/(plan|result)\.html$)'
   # b. 載せない範囲の文書（1 行目は docs.specdojo.org、2 行目は projects.specdojo.org）
   find . -name '*.html' | grep -E '^\./(next/)?ja/projects/prj-'
   find . -name '*.html' | grep -E '^\./ja/(specdojo|product)/'
   # c. 認証情報の代表の形
   grep -rlE 'BEGIN [A-Z ]*PRIVATE KEY|gh[pousr]_[A-Za-z0-9]{36}|github_pat_[A-Za-z0-9_]{20}|npm_[A-Za-z0-9]{36}' .
   # d. リンク先のリポジトリが、認証なしで開けるか
   grep -rhoE 'href="https://github\.com/specdojo/[A-Za-z0-9_-]+' . | cut -d'"' -f2 | sort -u | while read -r url; do
     echo "$(curl -s -o /dev/null -w '%{http_code}' "$url") $url"
   done
   ```

   - a と b は、1 件も出なければ合格とする。
   - c は、出たら中身を読み、説明用の例でなければ不合格とする。代表の形だけの検査なので、ほかの秘密が無いことの証明にはしない。
   - d は、すべて 200 なら合格とする。404 は private か存在しないリポジトリである。あわせて、workflow の `git clone` の行が取り出すリポジトリも、同じ `curl` で 200 になることを確かめる。
   - 不合格なら P1 として「公開を止める」へ進む。終えたら `tmp/pages` を消す。

### 8.7. 戻し方

workflow は毎回、最新の ref を組み立てる（「公開のきっかけ」）。流し直すだけでは前の版に戻らないため、組み立てる ref の中身を直前の正常な版にそろえる。直るまで公開を続けられないときは、先に「公開を止める」を行う。

直前の正常な版は、「公開した後の確かめ」が通った前の実行のログから読む。docs.specdojo.org では次の行に、stable のタグと `/next/` の commit が出る。

```sh
gh run view <run_id> --repo specdojo/specdojo-cli --log | grep -E 'Z (Stable|Next): '
```

stable を戻す:

1. オーケストレーター: 正常なタグと今のタグの差分から原因の commit を特定し、`git revert` で打ち消す修正版を用意する。
2. 利用者: 修正版を `main` へ入れ、次のパッチ版の `v*` のタグを push する。同じタグで npm にも公開されるため、通常のリリースとして確かめる。公開済みのタグは消さず、付け替えない（npm の版と対応しなくなるため）。

`/next/` を戻す（オーケストレーター）:

1. specdojo-cli の `develop` で、原因の commit を `git revert` する。
2. `npx specdojo push-range --project prj-0001 --repo cli --branch site/next` の範囲を示して利用者の承認を得て、同じ引数に `--expect <Tip の SHA>` を足した `npx specdojo guarded-push` で送る。送れるのは fast-forward だけなので、`site/next` を古い commit へ戻す push はしない。

projects.specdojo.org を戻す（オーケストレーター）:

1. 原因の文書がある統合ブランチ（prj-0001 か prj-0002）で原因の commit を `git revert` し、利用者の承認を得て push する。
2. prj-0002 だけを直したときは、push では動かないため手動で実行する。

docs.specdojo.org に取り込む specdojo-lp の文書が原因なら、specdojo-lp の既定のブランチを直してから手動で実行する。

戻ったことの確かめ（オーケストレーター）:

1. docs.specdojo.org では、新しい実行のログの `Stable:` が新しいタグ、`Next:` が送った commit であることを確かめる。
2. 打ち消した範囲が正常な版と同じ内容であることを `git diff <正常な版> <新しい版> -- <対象のパス>` で確かめ、問題のあったページをブラウザで開いて直っていることを確かめる。
3. 「公開した後の確かめ」を行い、実行の URL と、正常な版・新しい版を項目に残す。

### 8.8. schema の公開とリリース

npm の公開と同じリリース作業で、同じタグの文書サイトの stable を公開する。ビルドの `schemas/v1/` に schema 一式（相対 `$ref` の参照先を含む）があることを確認し、公開後に `https://docs.specdojo.org/schemas/v1/pm-members.schema.yaml` が取得できることを確かめる。next には schema を公開しない。公開の操作は利用者が行う。

## 9. アカウント付与・剥奪手順

本書の範囲外。2 つのサイトは誰でも読める公開とし、閲覧の認証は付けない（[[prj-0001:pjr-pst5-docs-site-auth-and-delivery|PJR-PST5]]）ため、閲覧者のアカウントは無い。private の文書や、社外の人・取引先の情報を載せることになったときは、リポジトリの公開範囲も合わせて見直す。GitHub の設定の権限は organization の権限の運用に従う。

## 10. 問い合わせ一次対応手順

| 分類                       | 一次対応                                                                                                 | 引き継ぎ                                 |
| -------------------------- | -------------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| ページが開けない・古い     | サイト全体が開けなければ P1 として扱う。それ以外は、直近の実行の結果と、公開されている commit を確かめる | 失敗していれば「障害対応手順」           |
| リンクが切れている         | 実行のログの未解決の wikilink に、その id があるかを確かめる                                             | 元の文書の参照を直す項目を起こす（開発） |
| 載せてはいけないものがある | P1 として扱う                                                                                            | 利用者へ伝える                           |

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
