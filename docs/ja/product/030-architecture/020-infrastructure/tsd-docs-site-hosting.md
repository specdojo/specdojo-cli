---
specdojo:
  id: tsd-docs-site-hosting
  type: architecture
  status: draft
  rulebook: specdojo:tsd-rulebook
  part_of:
    - tsd-index
  based_on:
    - ifd-specdojo
---

# 文書のサイトの公開基盤 技術スタック定義

docs.specdojo.org（製品の文書）と projects.specdojo.org（project の文書）を公開する基盤の構成と、初期の準備（provisioning）の手順を定める。ドメインの登録（onamae.com）、DNS（Cloudflare）、配信（GitHub Pages）をつなぎ、サイトを始めるとき・設定を見直すときに、各所の設定がそろっているかを判断するために使う。

## 1. 位置づけ

2 つのサイトの配置・公開の対象・wikilink の向き先は [[ifd-specdojo|インフラ構成図（SpecDojo実行環境）]] の文書配信ゾーンを正とする。workflow の段・公開のきっかけ・公開した後の確かめ・止まったときの切り分けは [[opr-docs-site-publishing|運用手順: 文書のサイトの公開]] を正とする。本書は、その手前にある基盤（ドメイン・DNS・Pages）の構成と設定値だけを扱う。

対象範囲:

- onamae.com で取得した `specdojo.org` のネームサーバーの向け先
- Cloudflare のゾーンの DNS レコードと、Proxy status などの設定
- 2 つのリポジトリの GitHub Pages の有効化・`github-pages` の environment・独自ドメイン・HTTPS
- 反映の確かめ方（`dig`・`curl -I`）

対象外:

- workflow の中身と組み立ての段（[[opr-docs-site-publishing|運用手順: 文書のサイトの公開]]）
- 閲覧の認証（PJR-PST5 で扱う）
- Cloudflare・onamae.com・GitHub のアカウント、API トークン、認証情報の値

## 2. 対象環境と前提条件

| 呼び名             | 役割                                     | 操作の場所                                   | 担い手             |
| ------------------ | ---------------------------------------- | -------------------------------------------- | ------------------ |
| onamae.com         | `specdojo.org` の登録（registrar）       | お名前.com Navi（ブラウザ）                  | 利用者             |
| Cloudflare         | ネームサーバー・DNS                      | Cloudflare の dashboard（ブラウザ）          | 利用者             |
| GitHub Pages       | 配信。workflow が成果物を配置する        | specdojo organization と各リポジトリの画面   | 利用者             |
| GitHub Actions     | 組み立てと `actions/deploy-pages` の配置 | 各リポジトリの workflow                      | オーケストレーター |
| 作業端末（確かめ） | 反映の確かめ                             | devcontainer の shell（`dig`・`curl`・`gh`） | オーケストレーター |

- 権限: onamae.com の `specdojo.org` の契約者、Cloudflare の `specdojo.org` のゾーンの編集、GitHub の specdojo organization の owner（verified domain・Pages・environment の設定）。
- 2 つのリポジトリ（specdojo-cli・specdojo-specdojo）は public である。GitHub Pages の独自ドメインには、リポジトリが Pages を使える plan であることが要る。
- 選定の理由: 閲覧者は誰でも読める公開サイトで、追加の費用を避けるため、配信は GitHub Pages（public リポジトリ）、DNS は Cloudflare の Free plan とする。可用性の目標値は決めておらず、GitHub Pages の稼働に従う（_UNDECIDED_: 目標値を決めるかは利用者の判断）。

## 3. 全体構成

```mermaid
flowchart LR
  reader["閲覧者のブラウザ"]
  subgraph onamae["onamae.com：登録"]
    reg["specdojo.org の登録・ネームサーバーの向け先"]
  end
  subgraph cf["Cloudflare：DNS"]
    dns["specdojo.org のゾーン（CNAME・TXT）"]
  end
  subgraph gh["GitHub"]
    pages["GitHub Pages（specdojo.github.io）"]
    cliwf["specdojo-cli の deploy.yml"]
    prjwf["specdojo-specdojo の publish-project-docs.yml"]
  end

  reg -->|"ネームサーバーを委ねる"| dns
  reader -->|"名前の解決・HTTPS"| dns
  dns -->|"CNAME specdojo.github.io"| pages
  cliwf -->|"actions/deploy-pages"| pages
  prjwf -->|"actions/deploy-pages"| pages
```

Cloudflare は名前の解決だけを受け持ち（DNS only）、HTTPS の証明書と配信は GitHub Pages が受け持つ。GitHub Pages は、リポジトリの Custom domain に入れた名前で、どのリポジトリのサイトを返すかを決める。

## 4. 採用設定

各所で持つ設定の一覧。本書は公開のリポジトリに置くため、外から確かめられる構成の方針だけを書く。アカウント・契約・支払いなど外から見えない値は書かず、利用者が非公開で管理する（「非公開で管理する値」）。2026-12-11 に公開の DNS と HTTP の応答で確かめた値を載せる。ただし verified domain の TXT と `projects` の CNAME は未確認・未設定で、「未決事項」に挙げる。

| 置き場            | 適用範囲                     | 設定項目                       | 採用値                                                                                                                       | 反映・確認方法                                                                                                                            | 理由・制約                                             |
| ----------------- | ---------------------------- | ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| onamae.com        | `specdojo.org` の名前の解決  | ネームサーバー                 | Cloudflare がゾーンに割り当てた 2 つのネームサーバー（`samara.ns.cloudflare.com`・`bart.ns.cloudflare.com`）                 | `dig +short NS specdojo.org` が Cloudflare の 2 つを返す                                                                                  | Cloudflare の DNS を使うため                           |
| onamae.com        | 登録の継続                   | 契約の更新                     | 本書に書かない（利用者が非公開で管理する）                                                                                   | お名前.com Navi のドメインの一覧で期限と自動更新を見る                                                                                    | 期限切れで名前が失効するため                           |
| Cloudflare        | docs.specdojo.org            | DNS レコード                   | `docs` CNAME `specdojo.github.io`                                                                                            | `dig +short docs.specdojo.org`                                                                                                            | 名前を GitHub Pages へ向ける                           |
| Cloudflare        | projects.specdojo.org        | DNS レコード                   | `projects` CNAME `specdojo.github.io`                                                                                        | `dig +short projects.specdojo.org`                                                                                                        | 名前を GitHub Pages へ向ける                           |
| Cloudflare        | GitHub の verified domain    | DNS レコード                   | `_github-pages-challenge-specdojo` TXT（値は GitHub の画面が示す）                                                           | `dig +short TXT _github-pages-challenge-specdojo.specdojo.org`                                                                            | 他のアカウントによる取得を防ぐ。未設定（「未決事項」） |
| Cloudflare        | 2 つの CNAME                 | Proxy status                   | DNS only（proxy を通さない）                                                                                                 | `dig +short docs.specdojo.org` が `specdojo.github.io.` と GitHub の IP を返し、`curl -I` の `server:` が `GitHub.com` で `cf-ray` が無い | 証明書の発行まで proxy を通せない                      |
| Cloudflare        | ゾーン                       | SSL/TLS の暗号化のモード       | 適用しない（DNS only のため Cloudflare は TLS を終端しない）。proxied に替えるときは Full (strict) とし、Flexible は使わない | SSL/TLS → Overview の表示                                                                                                                 | proxied の Flexible はリダイレクトが循環する           |
| Cloudflare        | ゾーン                       | DNSSEC                         | 使わない（DS レコードを置かない）                                                                                            | `dig +short DS specdojo.org` が空を返す。DNS → Settings の DNSSEC の表示                                                                  | 古い DS が残ると名前を引けなくなる                     |
| GitHub（org）     | 独自ドメインの乗っ取りの防止 | Pages の verified domains      | `specdojo.org`                                                                                                               | organization の Settings → Pages に Verified と出る                                                                                       | 独自ドメインの乗っ取りを防ぐ                           |
| specdojo-cli      | docs.specdojo.org            | Pages の Source・Custom domain | GitHub Actions、`docs.specdojo.org`、Enforce HTTPS を有効                                                                    | Settings → Pages の表示。`gh api repos/specdojo/specdojo-cli/pages`                                                                       | workflow の配置と独自ドメインのため                    |
| specdojo-cli      | 配置してよい ref             | `github-pages` の environment  | タグ `v*` とブランチ `site/next`                                                                                             | Settings → Environments → `github-pages`                                                                                                  | 許可した ref だけ配置させる                            |
| specdojo-specdojo | projects.specdojo.org        | Pages の Source・Custom domain | GitHub Actions、`projects.specdojo.org`、Enforce HTTPS を有効                                                                | Settings → Pages の表示。`gh api repos/specdojo/specdojo-specdojo/pages`                                                                  | workflow の配置と独自ドメインのため                    |
| specdojo-specdojo | 配置してよい ref             | `github-pages` の environment  | ブランチ `project/prj-0001/develop` と、定期の実行が動く既定のブランチ                                                       | Settings → Environments → `github-pages`                                                                                                  | 許可した ref だけ配置させる                            |

- 公開は workflow の `actions/deploy-pages` で行うため、リポジトリに `CNAME` のファイルは置かない。独自ドメインは Pages の画面の Custom domain を正とする。
- verified domain は organization に 1 つ置けば、その下の `docs`・`projects` の両方を、ほかの GitHub のアカウントに独自ドメインとして取られなくする。

## 5. 初期の準備

上から順に行う。既に済んでいる段（docs.specdojo.org の公開まで）は、確かめだけを行って次へ進む。

### 5.1. onamae.com のネームサーバーを Cloudflare へ向ける（利用者）

1. Cloudflare の dashboard で「Add a domain」から `specdojo.org` を足し、Free などの plan を選ぶ。Cloudflare が既存のレコードを読み込むので、要らないものを消す。
2. Cloudflare が示す 2 つのネームサーバーの名前を控える。
3. onamae.com で DNSSEC を使っている場合は、先に外す（ネームサーバーを替えた後に古い DS レコードが残ると名前を引けなくなる）。
4. お名前.com Navi の「ネームサーバーの設定」で `specdojo.org` を選び、「その他のネームサーバーを使う」に 2 つの名前を入れて保存する。
5. Cloudflare の画面でゾーンが Active になるのを待つ（反映は数時間〜最大 48 時間。48 時間を過ぎても Active にならなければネームサーバーの設定を見直す）。

### 5.2. GitHub の verified domain を足す（利用者）

1. specdojo organization の Settings → Pages → 「Add a domain」に `specdojo.org` を入れる。
2. 示された TXT レコード（名前 `_github-pages-challenge-specdojo`）を Cloudflare の DNS に足す。TXT に proxy は無い。
3. GitHub の画面で「Verify」を押し、Verified になるのを確かめる。

### 5.3. サイトごとの CNAME を足す（利用者）

Cloudflare の DNS → Records で、サイトごとに 1 行を足す。

| Type  | Name       | Target               | Proxy status |
| ----- | ---------- | -------------------- | ------------ |
| CNAME | `docs`     | `specdojo.github.io` | DNS only     |
| CNAME | `projects` | `specdojo.github.io` | DNS only     |

Proxy status は DNS only にする。将来 proxied に替える場合も、GitHub の証明書が発行されるまでは DNS only にしておく（理由は「制約とトラブルシュート」）。

### 5.4. GitHub Pages を有効にする（利用者）

リポジトリごとに行う。docs.specdojo.org は specdojo-cli、projects.specdojo.org は specdojo-specdojo。

1. Settings → Pages → Build and deployment の Source を「GitHub Actions」にする。
2. Settings → Environments → `github-pages` → Deployment branches and tags を「Selected branches and tags」にし、「採用設定」の配置してよい ref を足す。
3. オーケストレーターが workflow を手動で 1 回流し、配置が通るのを待つ（projects.specdojo.org の workflow の反映は [[opr-docs-site-publishing|運用手順: 文書のサイトの公開]] の「projects.specdojo.org を始める」）。
4. Settings → Pages の Custom domain にサイトの名前を入れて Save する。DNS check successful と出るのを待つ。
5. 証明書が発行された後に「Enforce HTTPS」を有効にする。

## 6. 動作確認

確かめはオーケストレーターが devcontainer の shell で行う。確認日は 2026-12-11。

```sh
dig +short NS specdojo.org
dig +short docs.specdojo.org
dig +short projects.specdojo.org
dig +short TXT _github-pages-challenge-specdojo.specdojo.org
curl -sI http://projects.specdojo.org/ | head -n 5
curl -sI https://projects.specdojo.org/ | head -n 5
gh api repos/specdojo/specdojo-specdojo/pages --jq '{cname, https_enforced, status: .https_certificate.state}'
```

| 確認対象        | 期待結果                                                                                  | 失敗時の確認先                                         |
| --------------- | ----------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| ネームサーバー  | Cloudflare の 2 つの名前が返る                                                            | onamae.com のネームサーバーの設定、ゾーンの Active     |
| サイトの名前    | DNS only なら `specdojo.github.io.` と GitHub の IP、proxied なら Cloudflare の IP が返る | Cloudflare の CNAME の行                               |
| verified domain | GitHub の画面の値と同じ TXT が返る                                                        | Cloudflare の TXT の行                                 |
| HTTP            | `301` で `https://` へ向く                                                                | Enforce HTTPS、Cloudflare の Always Use HTTPS          |
| HTTPS           | `200`。DNS only なら `server: GitHub.com`、proxied なら `server: cloudflare`              | Pages の Custom domain、証明書の発行、SSL/TLS のモード |
| Pages の設定    | `cname` がサイトの名前、`https_enforced` が `true`、証明書の `state` が `approved`        | 「初期の準備」の GitHub Pages の段                     |

公開の内容の確かめ（`ja/specdojo`・`ja/product` が無いこと、サイドバー、未解決の wikilink）は [[opr-docs-site-publishing|運用手順: 文書のサイトの公開]] の「公開した後の確かめ」で行う。

## 7. 制約とトラブルシュート

次は GitHub と Cloudflare の一般的な振る舞いで、この基盤では未確認である。

| 症状                                                           | 原因の見込み                                                                          | 対応                                                                                     |
| -------------------------------------------------------------- | ------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| Pages の Custom domain で DNS check が通らない・証明書が出ない | proxied のため、名前が GitHub の IP でなく Cloudflare の IP を返す                    | CNAME を一時 DNS only にし、証明書の発行と Enforce HTTPS の後に proxied へ戻すかを決める |
| `ERR_TOO_MANY_REDIRECTS`                                       | proxied で SSL/TLS のモードが Flexible のまま、GitHub の Enforce HTTPS が http へ戻す | SSL/TLS のモードを Full (strict) にする                                                  |
| 別のサイトや 404 が出る                                        | Custom domain を入れたリポジトリの取り違え、または Custom domain が空                 | 各リポジトリの Settings → Pages の Custom domain を見直す                                |
| 名前が引けない                                                 | ネームサーバーの切り替え中、古い DNSSEC の DS レコード                                | `dig +trace specdojo.org` で委ねの先を見る。onamae.com の DNSSEC の設定を見る            |
| 配置（deploy）が拒まれる                                       | `github-pages` の environment がきっかけの ref を許していない                         | 「初期の準備」の GitHub Pages の段の 2                                                   |

## 8. 変更と撤去

- サイトを足す・ドメインを替える流れ（承認と順序）は [[opr-docs-site-publishing|運用手順: 文書のサイトの公開]] の「運用変更作業」を正とする。基盤の側では、Cloudflare の CNAME・Pages の Custom domain・`github-pages` の environment をそろえて変える。
- サイトを止める: リポジトリの Settings → Pages で「Unpublish site」を押す。Custom domain と CNAME は残す。
- サイトを撤去する: Custom domain を空にした後に、Cloudflare の CNAME を消す。`specdojo.github.io` を指す CNAME だけを残すと、ほかのアカウントがその名前を取りうるため、verified domain は外さない。
- ネームサーバーを Cloudflare から戻すときは、先に Cloudflare のゾーンのレコードを移す先へ写し、onamae.com のネームサーバーの設定を替える。

## 9. 非公開で管理する値

本書は公開のリポジトリに置くため、次の値は書かない。正本は各サービスの管理画面とし、利用者が管理する。認証情報・API トークンの値はどこの文書にも書かない。

- Cloudflare: アカウント、ゾーンの plan と ID、管理者の連絡先。
- onamae.com: 契約者の情報、契約の期限と自動更新、支払いの方法。
- GitHub: organization の owner と Pages の設定を変えられるアカウント。

## 10. 未決事項

2026-12-11 時点。解消するまで、本書は `draft` のままとする。

| 事項                                                          | 影響                                             | 担当 | 次の作業                                                                                      |
| ------------------------------------------------------------- | ------------------------------------------------ | ---- | --------------------------------------------------------------------------------------------- |
| verified domain の TXT が公開の DNS に無く、Verified か未確認 | 独自ドメインを他のアカウントに取られうる         | PM   | organization の Settings → Pages で確かめ、無ければ「GitHub の verified domain を足す」で足す |
| `projects.specdojo.org` の CNAME が無い                       | projects.specdojo.org を公開できない（PJR-56GF） | PM   | PJR-56GF の公開に合わせ「サイトごとの CNAME を足す」で足す                                    |

## 11. 参照

- [[ifd-specdojo|インフラ構成図（SpecDojo実行環境）]]
- [[opr-docs-site-publishing|運用手順: 文書のサイトの公開]]
- <https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site>
- <https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site/verifying-your-custom-domain-for-github-pages>
- <https://developers.cloudflare.com/dns/zone-setups/full-setup/setup/>
- <https://developers.cloudflare.com/ssl/origin-configuration/ssl-modes/>
