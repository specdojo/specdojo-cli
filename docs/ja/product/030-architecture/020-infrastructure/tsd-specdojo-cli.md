---
specdojo:
  id: tsd-specdojo-cli
  type: architecture
  status: draft
  rulebook: specdojo:tsd-rulebook
  part_of:
    - tsd-index
  based_on:
    - cpd-specdojo-cli
---

# 技術スタック定義（SpecDojo CLI実装）

本書は、SpecDojo CLI（npm パッケージ `specdojo`）の実装と開発ツールチェーンについて、採用技術の用途・版の方針・ライセンス・設定の正本と、開発環境の構築から検査・配信までの確認方法を定義する。開発環境を作るとき、依存を足す・上げるとき、検査の失敗を切り分けるときに読む。読み手は本書を使い、同じ開発環境を再現できているかと、依存の変更が版・ライセンスの方針に合うかを判断する。

## 1. 概要と位置づけ

### 1.1. 目的

CLI は、参加者の手元で仕様と記録のファイルを扱う道具である。[[prj-0001:prj-overview|プロジェクト概要]] の「低コストな実現」（`BV-02`）と「無理のない継続」（`BV-03`）に応えるため、OSS の依存だけで作り、別の担当者が同じ手順で構築・検査できる状態を保つ。

読み終えた時点の到達状態は、`specdojo-cli` の checkout で依存を導入して CLI を build でき、変更に応じた検査を選んで流せ、依存の変更の可否を判断できることである。

### 1.2. 対象範囲と責務境界

次の表は、本書が扱う範囲と、扱わない作業を済ませる文書を示す。

| 区分   | 範囲                               | 主な内容・委ねる先                                                                                |
| ------ | ---------------------------------- | ------------------------------------------------------------------------------------------------- |
| 対象   | CLI の実行時の依存                 | `package.json` の `dependencies`・`optionalDependencies` の用途と制約                             |
| 対象   | 開発ツールチェーン                 | 型検査・build・テスト・lint・整形・Git フック・コミット規約                                       |
| 対象   | CI と npm 配信の技術構成           | workflow の役割、公開の認証方式                                                                   |
| 対象外 | CLI の内部構成                     | エンジンの責務と依存方向は [[cpd-specdojo-cli\|SpecDojo CLI C4コンポーネント図]]                  |
| 対象外 | 公開の手順                         | 版の更新・昇格・承認は `cli:CONTRIBUTING.md` の「npm への公開」                                   |
| 対象外 | 文書サイトの技術                   | VitePress と Mermaid CLI は `tsd-docs-site`（未作成の間は `cli:packages/docs-site/package.json`） |
| 対象外 | agent CLI、利用者の環境の準備      | [[sysd-agent-settings]]、[[specdojo:environment-setup-guide\|環境の準備ガイド]]                   |
| 対象外 | 製品全体の採用技術の一覧と担当責務 | [[tsd-index\|SpecDojo 技術スタック定義]]                                                          |

## 2. 対象環境と前提条件

### 2.1. 実行環境と責務分界

次の表は、本書で使う実行場所の呼び名と、そこで動くプロセスを示す。以降の手順の実行場所はこの呼び名で示す。

| 呼び名       | 役割                            | 実行ホスト / 基盤                                           | 主な実行プロセス                         |
| ------------ | ------------------------------- | ----------------------------------------------------------- | ---------------------------------------- |
| 開発コンテナ | 日常の開発と検査                | `specdojo-specdojo` の Dev Container（Node.js 24、Debian）  | `npm`、`tsc`、`vitest`、lefthook の hook |
| 単独の環境   | `specdojo-cli` だけの開発       | 開発者の PC                                                 | 開発コンテナと同じ                       |
| CI           | push・PR の検査と公開候補の登録 | GitHub Actions                                              | 「CI で流れる検査」の workflow           |
| npm          | パッケージの配布                | npmjs.com                                                   | staged publishing の保留と公開           |
| 利用者の環境 | 配布された CLI の実行           | Node.js 22.17 以上の macOS・Linux・Windows（Git Bash・WSL） | `specdojo` コマンド                      |

### 2.2. 前提条件と必要リソース

- **ランタイム**: Node.js 22.17 以上と npm。下限の正本は `package.json` の `engines`。
- **導入済みの依存**: Git。図の検査には D2（`.devcontainer/install-d2.sh` が版を固定する）と Chromium も要る。
- **権限**: 開発と検査に特別な権限は要らない。公開の承認には、npm の maintainer の権限と 2FA が要る。
- **CPU / メモリ / ストレージ**: 必要量の実測の記録はない。負荷を抑えるため、`npm test` と `npm run test:unit` の並列は既定で 2 に固定している。
- **ネットワーク**: 依存の導入に npm レジストリへの HTTPS 接続が要る。導入後の build と検査は外部へ接続しない。

## 3. 全体構成と接続経路

次の図は、ソースから利用者の環境へ届くまでの経路を示す。

```mermaid
graph LR
  subgraph Dev["開発コンテナ / 単独の環境"]
    Src["src/（TypeScript）"] -->|"tsc"| Dist["dist/（ESM）"]
    Hook["lefthook の hook"] -->|"commit・push 時の検査"| Src
  end

  subgraph CI["CI（GitHub Actions）"]
    Check["ci / Onboarding / audit / CodeQL"]
    Publish["publish-specdojo"]
  end

  subgraph Npm["npm"]
    Staged["保留中の版"]
    Latest["公開済みの版"]
  end

  Src -->|"git push"| Check
  Src -->|"main 上の commit へのタグ v*"| Publish
  Publish -->|"HTTPS / OIDC"| Staged
  Staged -->|"maintainer の承認（2FA）"| Latest
  Latest -->|"npm install / HTTPS"| User["利用者の環境"]
```

- `dist/` は git で管理せず、build した場所ごとに作る。配布物には CI で build した `dist/` が入る。
- lint の実行体は、同じリポジトリの `packages/docs-lint`（`@specdojo/docs-lint`）にある。依存と `package-lock.json` がルートと分かれるため、導入もパッケージごとに行う。

## 4. 採用技術と設定値

### 4.1. 実行時の依存

次の表は、配布物とともに利用者の環境へ入る依存を示す。版は `package.json` の範囲で、解決済みの版は `package-lock.json` を正とする。`npm ci` で反映し、「動作確認一覧」の 1・2 で確かめる。

| 技術                   | 版の範囲              | 用途                                                     | 理由・制約                                                                                                                                                                                |
| ---------------------- | --------------------- | -------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Node.js                | `>=22.17`             | CLI の実行環境                                           | 選定理由は [[prj-0001:pjr-7qx9-main-technology-selection-reasons\|PJR-7QX9]]。下限は、ファイル検索に組み込みの `fs.globSync` を使うため（[[prj-0001:pjr-5ctm-npm-audit-high\|PJR-5CTM]]） |
| Commander.js           | `^15.1.0`             | サブコマンドと引数の解析                                 | Node.js 22.12 以上を要求する。登録は `src/commands/` に置く                                                                                                                               |
| js-yaml                | `^5.4.3`              | YAML の読み書き                                          | 5 系の既定では日付と merge key の読み方が変わる。読み書きは、4 系と同じ規則を保つ `src/shared/yaml.ts` を通す（[[prj-0001:pjr-rcvs-js-yaml-5-migration\|PJR-RCVS]]）                      |
| AJV                    | `^8.20.0`             | JSON Schema（Draft 2020-12）による実行時の検証           | 選定理由は PJR-7QX9。`ajv/dist/2020.js` の入口を使う                                                                                                                                      |
| jsonc-parser           | `^3.3.1`              | コメント付き JSON の部分編集（`devcontainer.json` など） | 利用者の既存の設定とコメントを残して対象項目だけを変える                                                                                                                                  |
| Prettier               | `^3.10.1`             | CLI が生成する Markdown などの整形                       | 整形の道具でもあるが、実行時に読み込むため `dependencies` に置く                                                                                                                          |
| unified / remark-parse | `^11.0.5` / `^11.0.0` | 個票・plan・採点対象の Markdown の構文解析               | 2 つを組にして使う                                                                                                                                                                        |
| node-pty（optional）   | `1.2.0-beta.19`       | `orchestrator attach`（experimental）の端末の中継        | ネイティブのモジュールで、beta 版のため版を固定する。入らない環境でも、ほかの機能は動く（[[prj-0001:pjr-481x-orchestrator-attach\|PJR-481X]]）                                            |

`src/` が実行時に読み込むパッケージは `dependencies` か `peerDependencies` に宣言する。`devDependencies` に置くと、利用者の環境で読み込めない。`npm run check:src-imports` がこの違反を検出する。`node-pty` は、無い場合に備えて動的に読み込む。

### 4.2. 開発ツールチェーン

次の表は、開発と CI だけで使う技術を示す。設定はリポジトリ全体に適用される。版はルートの `package.json` の範囲で、「docs-lint」と付けた行だけは、実行体の版を決める `packages/docs-lint/package.json` の範囲である。

| 技術                              | 版の範囲                                       | 用途                                | 設定の正本                                  | 採用設定・制約                                                                                 | 反映・確認方法                       |
| --------------------------------- | ---------------------------------------------- | ----------------------------------- | ------------------------------------------- | ---------------------------------------------------------------------------------------------- | ------------------------------------ |
| TypeScript                        | `^6.0.3`                                       | 型検査と `dist/` の生成             | `tsconfig.json`、`tsconfig.build.json`      | `strict`、出力は ES2022・NodeNext の ESM。7 系へは上げない（「版の方針」）                     | `npm run typecheck`、`npm run build` |
| tsx                               | `^4.22.4`                                      | build を挟まない TypeScript の実行  | `package.json` の `scripts`                 | 開発専用。配布物の起動には使わない                                                             | `npm run dev -- --help`              |
| Vitest                            | `^5.1.2`                                       | 単体・統合・文書・実 agent のテスト | `vitest*.config.ts`                         | 「テストの構成」に示す                                                                         | `npm test`                           |
| ESLint + typescript-eslint        | lock の 10 系 / `^8.74.0`                      | 規約と依存方向の検査                | `eslint.config.js`                          | `src/shared` から機能への参照など、依存方向の違反をエラーにする。ESLint は peer 依存として入る | `npm run lint:ts`                    |
| Prettier                          | `^3.10.1`                                      | ソースと文書の整形                  | `.prettierrc.yaml`、`.prettierignore`       | 既定に従い、`printWidth` を 100、`proseWrap` を `preserve` とする                              | `npm run format:check`               |
| markdownlint-cli                  | `^0.50.0`（docs-lint）                         | Markdown の記法の検査               | `.markdownlint.yaml`、`.markdownlintignore` | `@specdojo/docs-lint` を経由し、独自の規則を足して流す                                         | `npm run lint:md`                    |
| remark + remark-cli + remark-lint | `^15.0.1` / `^12.0.1` / `^10.0.1`（docs-lint） | frontmatter の schema 検査          | `.remarkrc.yaml`                            | ファイルの場所ごとに `docs/specdojo/schemas/v1/` の schema を当てる                            | `npm run lint:fm`                    |
| lefthook                          | `^2.2.4`                                       | Git フックの管理                    | `lefthook.yml`                              | `npm ci` の `prepare` が導入する。主の作業ツリーだけに導入し、worktree では省く                | commit 時に hook の一覧が出る        |
| commitlint                        | `^21.2.4`                                      | コミットメッセージの検査            | `commitlint.config.cjs`                     | conventional commits に `exec` の種別を加え、見出しは 120 字まで                               | `commit-msg` の hook                 |

### 4.3. 版の方針

- **範囲と固定**: `package.json` は caret の範囲で書き、`package-lock.json` で版を固定する。導入は lock をそのまま再現する `npm ci` で行う。
- **更新のきっかけ**: Dependabot が週 1 回 PR を作る。対象はルート・`packages/docs-lint`・`packages/docs-site` と GitHub Actions である。minor・patch と major は分けて扱い、major は 1 件ずつ評価する（[[prj-0001:pjr-r8q3-dependabot-major-evaluation|PJR-R8Q3]]）。
- **TypeScript は 6 系に留める**: 7.0 に安定した API がなく、typescript-eslint が対応していないため。typescript-eslint の対応範囲に 7 系が入ったら再開する（[[prj-0001:pjr-q3f0-dev-dependencies-major-update|PJR-Q3F0]]）。
- **`@types/node` は 25 系に留める**: 26 系へ上げると、`engines` と CI の Node.js に無い API の誤用が型検査を通るため（PJR-R8Q3）。
- **`overrides` の範囲**: 間接の依存（`fast-uri`、`minimatch` など）の版を上げる指定は、このリポジトリで `npm ci` したときだけ効く。npm は導入先のルート以外の `overrides` を読まないため、利用者の環境の脆弱性対応は `dependencies` の範囲で行う。

### 4.4. ライセンスの方針

- **CLI 自身**: MIT（[[prj-0001:pjr-0120-item|PJR-0120]]）。`LICENSE` を配布物に含める。
- **配布に伴う依存**: 2027-01-01 の `package-lock.json` では MIT・BSD-3-Clause（`fast-uri`）・PSF-2.0（js-yaml の依存の `argparse`）だけである。
- **開発だけの依存**: 上記のほかに Apache-2.0・ISC・MPL-2.0 などを含む。`cloc` は GPL-2.0 で、`devDependencies` のため配布物には入らないが、`package.json` の `scripts` と `tools/` に使用箇所がない（`ISSUE-02`）。
- **追加時の確認**: 依存を足すときは、`package-lock.json` の該当する行の `license` と `dev` を見て、配布に伴うライセンスの種類が増えないかを確かめる。許容するライセンスの一覧と自動の検査はない（`ISSUE-02`）。

### 4.5. 採用値の根拠と見直し条件

- **決定の記録がある採用**: TypeScript・Node.js・AJV・GitHub（PJR-7QX9）、版の留め置き（PJR-R8Q3・PJR-Q3F0）。
- **見直し条件つきの採用**: `node-pty` の固定。1.2.0-beta.19 は Windows・macOS・Linux の x64・arm64 向けの組み立て済みのバイナリを同梱し、build 用の道具なしで入る（[[prj-0001:pjr-v01a-attach-node-pty-hint|PJR-V01A]]）。同じ環境向けのバイナリを持つ安定版が出るか、`orchestrator attach` の experimental を外すときに見直す。
- **選定理由の記録がない採用**: Commander.js、js-yaml、Vitest、ESLint、markdownlint-cli、remark、Prettier、lefthook、commitlint。選定理由を後から残すのは主な技術だけと決まっている（PJR-7QX9 の「背景」）ため、本書は今の採用の事実と用途だけを示す。

## 5. 配信の接続設定と秘密情報の扱い

- **接続方式**: CI の `publish-specdojo.yml` が、Trusted Publishing（OIDC、`id-token: write`）で npm へ登録する。長期の npm トークンは CI に置かない。
- **識別子の対応**: タグ `v<version>` と `package.json` の `version` が一致し、commit が `main` 上にあることを workflow が確かめる。一致しなければ失敗する。
- **公開の承認**: `npm stage publish` は公開候補の登録までを行う。公開には、maintainer が 2FA で承認する。`npm stage` は npm 11.15.0 以上を要し、workflow が導入する。
- **秘密情報**: npm の認証情報と 2FA のコードは、リポジトリ・設定例・ログに書かない。

## 6. 導入と変更の手順

### 6.1. 開発環境の構築

開発コンテナは、作成時に依存の導入・build・`npm link` まで済ませる。起動方法は `cli:CONTRIBUTING.md` の「開発環境の概要」に従う。

単独の環境では、`specdojo-cli` のルートで bash から次を実行する。`npm ci` は `node_modules/` を消して作り直すため、手で加えた変更は残らない。

1. **依存の導入**: ルートの導入時に、Git フックも入る。

   ```bash
   npm ci
   npm ci --prefix packages/docs-lint
   npm ci --prefix packages/docs-site
   ```

2. **build**: `dist/` を消して作り直す。

   ```bash
   npm run build
   ```

3. **起動**: checkout の `dist/` を直接起動する。`npx specdojo` は別の版を起動することがあるため使わない。

   ```bash
   npm start -- --help
   ```

`src/` を変えた後や merge の後は、手順 2 からやり直す。

### 6.2. 依存の変更と切り戻し

`package.json`・`package-lock.json`・`lefthook.yml`・workflow は、agent が書けない保護された設定である。agent は変更案を申し送り、オーケストレーターが利用者の承認を得て反映する。

1. 実行時に読み込むなら `dependencies`、開発だけなら `devDependencies` を選ぶ。「版の方針」「ライセンスの方針」に合うかを確かめる。
2. `npm install <package>@<range>`（開発だけなら `-D` を付ける）で、`package.json` と `package-lock.json` を同時に変える。`packages/docs-lint` も同じ依存を持つ場合は、そちらも同じ範囲にする。
3. `npm run check:fast` で、静的検査と、単体・統合テストの全件を確かめる。含まれない検査は、変えた依存に応じて足す。
   - 実行時の依存、TypeScript、`@types/node`: `npm run build` と `npm start -- --version`
   - Prettier: `npm run format:check`
4. 採用技術の追加・廃止と版の範囲の変更は、[[tsd-index]] と本書へ同じ変更で反映する。

確認に失敗したら、`package.json` と `package-lock.json` を変更前の commit の内容へ戻し、`npm ci` で導入し直す。公開した後に見つかった不具合は、同じ版では公開し直せないため、パッチの版で直す（[[specdojo:git-branching-standard|Git ブランチ運用標準]] の「マイナーとパッチのリリースのブランチ」）。

## 7. テストと動作確認

### 7.1. テストの構成

次の表は、Vitest の設定ごとの対象と使い分けを示す。

| コマンド                   | 対象                                            | 時間の上限 | 使う場面                                                                     |
| -------------------------- | ----------------------------------------------- | ---------- | ---------------------------------------------------------------------------- |
| `npm run test:unit`        | `tests/**/*.test.ts`（統合・実 agent を除く）   | 15 秒      | 日常の変更                                                                   |
| `npm run test:integration` | `tests/**/*.integration.test.ts`。実 Git を使う | 90 秒      | Git・worktree・hook に触れる変更                                             |
| `npm run test:docs`        | 型の文書と schema を読むテスト                  | 30 秒      | `docs/ja/specdojo/`・`docs/en/specdojo/`・`docs/specdojo/` の変更            |
| `npm test`                 | 単体と統合の全件                                | 各設定     | 取り込みの前。並列は `VITEST_MAX_WORKERS` で変える                           |
| `npm run test:agent`       | `tests/**/*.agent.test.ts`。claude を起動する   | 30 分      | 任意。利用枠を使い、結果が毎回同じとは限らないため、ほかのコマンドに含めない |

### 7.2. CI で流れる検査

次の表は、CLI の品質と配信に関わる workflow を示す。中身の正本は `.github/workflows/` である。

| workflow               | きっかけ                                                                        | 確かめること                                                                                       |
| ---------------------- | ------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `ci.yml`               | `develop`・`main`・`release/*`・`hotfix/*` への push、`develop`・`main` への PR | Ubuntu・Node.js 24 で、build・型検査・ESLint・単体・統合・文書のテスト・schema                     |
| `onboarding.yml`       | `develop`・`release/*`・`hotfix/*` などへの push、手動                          | Node.js 22 の macOS・Dev Container・Windows で、tarball の導入と初期化。Windows は単体テストも流す |
| `security-audit.yml`   | PR、公開の前、手動                                                              | 配布に伴う依存の `npm audit`。high 以上で止め、開発だけの依存は報告に留める                        |
| `codeql.yml`           | PR、`main` への push、週 1 回                                                   | コードの脆弱性の解析                                                                               |
| `publish-specdojo.yml` | タグ `v*`、手動                                                                 | audit、`main` 上の commit、版の一致、同梱範囲。通れば公開候補を登録する                            |

`ci.yml` は、Markdown・frontmatter・図・履歴のリンクの検査を流さない。Markdown と図は commit の hook が変更分を、frontmatter を含む全件は手元の `npm run check:fast` と、版を上げる前の `npm run check:release` が確かめる。

### 7.3. 動作確認一覧

次の表は、前提から配布物までの確認を順に示す。上の行が通らない場合は、下の行へ進まない。実行場所は、断りがなければ開発コンテナか単独の環境の `specdojo-cli` のルートである。

| 確認対象            | 方法                                   | 期待結果                                                                                          | 失敗時の確認先                                              |
| ------------------- | -------------------------------------- | ------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| 1. ランタイム       | `node --version`                       | 22.17 以上                                                                                        | Node.js の導入元、`PATH`                                    |
| 2. 依存の版         | `npm ls --omit=dev --depth=0`          | 終了コード 0 で、実行時の依存の版が `package-lock.json` と一致する。`node-pty` だけは無くてもよい | `npm ci` の結果、`package.json` と `package-lock.json` の差 |
| 3. build            | `npm run build`                        | 終了コード 0 で `dist/specdojo.js` ができる                                                       | `node_modules/` の有無、`tsconfig.build.json`               |
| 4. 起動             | `npm start -- --version`               | `package.json` の `version` と同じ値                                                              | 3 の結果                                                    |
| 5. 依存の宣言       | `npm run check:src-imports`            | 終了コード 0                                                                                      | 表示されたファイルの import と `dependencies`               |
| 6. 静的検査とテスト | `npm run check:fast`                   | 静的検査の `failed` が 0 で、`npm test` が `ok`                                                   | 失敗した検査の名前。個別の `npm run <名前>` で流し直す      |
| 7. 配布物           | `npm pack --dry-run`                   | `dist`・`docs`・`templates`・`LICENSE` が含まれる                                                 | `package.json` の `files`                                   |
| 8. 公開             | 承認の後に `npm view specdojo version` | 公開した版                                                                                        | `npm stage list specdojo` の保留の有無                      |

次の表は、各確認の実施状況を示す。未実施の項目は成功として扱わず、示した担当が確かめて本表に記録する。

| 確認対象                 | 確認した環境                    | 確認日     | 結果、または未実施の項目の担当と時点                                    |
| ------------------------ | ------------------------------- | ---------- | ----------------------------------------------------------------------- |
| 1・3・5                  | 開発コンテナ（Node.js 24.15.0） | 2027-01-01 | 成功。`package.json` の版は 0.23.3                                      |
| 2・4・6・7               | -                               | -          | 未実施。`DEV` が、本書の承認を求める前に開発コンテナで確かめる          |
| 8                        | -                               | -          | 未実施。公開を承認する maintainer が、次の公開の直後に確かめる          |
| 「開発環境の構築」の全体 | -                               | -          | 未実施。`DEV` が、本書の承認を求める前に単独の環境の新しい clone で通す |

## 8. 制約事項とトラブルシュート

### 8.1. 既知の制約事項

- **下限の版の検査**: CI は Node.js 24 と 22 系の最新で流れ、22.17 そのものでは確かめていない（`ISSUE-03`）。
- **`packages/*` の audit**: `packages/docs-lint` と `packages/docs-site` の結果は報告だけで、止める関門はルートの `specdojo` に限る（[[prj-0001:pjr-p318-security-automation|PJR-P318]]）。
- **hook の適用範囲**: lefthook の導入前や、hook を省いた commit では検査が流れない。取り込みの前に `npm run check:fast` で補う。

### 8.2. トラブルシューティングガイド

次の表は、症状ごとに確かめる順序と回避方法を示す。

| 症状                                                 | 主な原因                                                      | 切り分け手順                                           | 回避・復旧方法                                                                         |
| ---------------------------------------------------- | ------------------------------------------------------------- | ------------------------------------------------------ | -------------------------------------------------------------------------------------- |
| `src/` の変更が CLI の動きに出ない                   | `dist/` が古い、または別の版が起動した                        | `npm start -- --help` と、使ったコマンドの表示を比べる | `npm run build` の後に `npm start --` で起動する                                       |
| 利用者の環境だけで `Cannot find package` が出る      | 実行時の依存を `devDependencies` に置いた                     | `npm run check:src-imports`                            | `dependencies` へ移し、パッチで公開する                                                |
| lint が依存を見つけられずに失敗する                  | `packages/docs-lint` の依存が未導入                           | `packages/docs-lint/node_modules/` の有無を見る        | `npm ci --prefix packages/docs-lint`                                                   |
| `orchestrator attach` が、変化を通知しないと表示する | `node-pty` のネイティブのモジュールを読めない                 | `specdojo doctor` の `node-pty` の行を見る             | build 用の道具を入れて `npm rebuild node-pty`。通知なしの起動でも作業は続けられる      |
| 統合テストが時間切れになる                           | 並行の作業で CPU が混み、Git の起動待ちが積み重なった（仮説） | 失敗したテストだけを単独で流す                         | 並行の作業を減らして流し直す。上限を延ばす前に Git の起動回数を見る                    |
| `security-audit` が PR を止める                      | 配布に伴う依存に high 以上の脆弱性がある                      | 表示された GHSA の ID と修正版の有無を見る             | 修正版へ上げる。無ければ、利用者の承認を得て期限付きの例外を `AUDIT_EXCEPTIONS` に足す |

## 9. 未解決事項と解決経路

次の表は、未決の論点ごとに、当面の扱いと決め方を示す。`PM` は、本書の承認を求めるときまでに各課題を登録簿へ起票し、「判断の時期」から期日を決める。

| 課題 ID    | 論点                                                 | 影響と当面の扱い                                                                                 | 判断の基準                                                                                             | 判断の時期                                           | 解決経路                                                                                               | 担当 Role |
| ---------- | ---------------------------------------------------- | ------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------ | ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------ | --------- |
| `ISSUE-02` | 許容するライセンスの一覧と、GPL-2.0 の `cloc` の要否 | 追加のたびに個別の判断になる。当面は「追加時の確認」に従い、`cloc` は配布物に入らない状態を保つ  | 配布に伴うライセンスが MIT での配布と両立するか。`cloc` に使用者がいるか                               | 次に実行時の依存を足す前                             | `ARC` が一覧の案を作り `PO` が決める。`cloc` は `DEV` が使用者を確かめ、いなければ外す案を出す         | PO / ARC  |
| `ISSUE-03` | Node.js の下限 22.17 を CI で確かめるか              | 22.17 に無い API を使っても気づけない。当面は `@types/node` の留め置きと 22 系の最新の検査で補う | CI の所要時間の増分が、`QE` が試行の前に決める上限以内なら加える。超えるなら加えず、当面の扱いを続ける | 次に `engines` の下限か CI の Node.js の版を変える前 | `QE` が上限を決め、`DEV` が 22.17.0 で単体テストを試行して増分を測る。失敗したテストは採否と分けて直す | DEV / QE  |

## 10. 参照情報

- 依存と版: `cli:package.json`、`cli:package-lock.json`、`cli:.github/dependabot.yml`（2027-01-01 に確認）
- `overrides` と `optionalDependencies` の扱い: <https://docs.npmjs.com/cli/v11/configuring-npm/package-json>（2027-01-01 に確認）
- 開発と公開の手順: `cli:CONTRIBUTING.md`
