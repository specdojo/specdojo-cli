---
specdojo:
  id: specdojo:project-move-guide
  type: guide
  status: draft
  based_on:
    - specdojo:specdojo-overview-guide
    - specdojo:specdojo-config-reference
    - specdojo:branch-workflow-guide
    - specdojo:id-and-file-naming-standard
---

# プロジェクト移行ガイド

Project Move Guide

同一リポジトリで管理していた SpecDojo プロジェクト（`prj-xxxx`）を、独立した管理用リポジトリ（別リポジトリ構成）へ安全に切り出して移す手順を説明します。

**対象読者**

- 同一リポジトリで運用していた project を、独立した管理用リポジトリ（別リポジトリ構成）へ切り出したい開発者、リポジトリ管理者、運用者

**この文書で分かること**

- `git subtree split` による履歴の切り出し、Kata の npm パッケージ版固定、設定の移行と元リポジトリからの削除、`external_projects` による相互起票連携、文書サイトからの除外手順、および取り返しのつかない操作の前の確認ポイントと戻し方

**次に読む文書**

- 設定項目の詳細は [[specdojo:specdojo-config-reference|SpecDojo設定リファレンス]] を参照してください。
- ブランチ構成や Git 操作の標準は [[specdojo:branch-workflow-guide|ブランチワークフローガイド]] を参照してください。
- プロジェクトとプロダクトの構成原則は [[specdojo:specdojo-overview-guide|全体概要ガイド]] を参照してください。

## 1. 移行の概要と基本方針

### 1.1. 背景と目的

SpecDojo では、同一リポジトリ内でプロダクトコードと複数のプロジェクト（`prj-xxxx`）を管理する同一リポジトリ構成と、プロジェクト管理文書（登録簿・計画・実行記録）を独立した専用リポジトリに置く別リポジトリ構成を選択できます。

初期段階では手軽な同一リポジトリ構成で開始しても、プロジェクトの成長に伴い「プロダクトの変更履歴と管理作業の記帳 commit を分離したい」「管理リポジトリを独立させて権限や CI 実行環境を切り離したい」という要求が生じます。

本ガイドでは、同一リポジトリ内の `prj-0002`（例: LP 管理）を別リポジトリ（例: `../specdojo-lp-specdojo`）へ移すシナリオを例として、安全に段階的に移行する標準手順を示します。説明中のパスやリポジトリ名は例示であり、実際のリポジトリは変更しません。

### 1.2. 移行の全体フロー

移行は以下の 5 つのステップで進めます。

```mermaid
flowchart TD
  A["事前準備<br/>クリーン状態確認とバックアップ"] --> B["1. 履歴の切り出し<br/>git subtree split で base_path を抽出"]
  B --> C["2. Kataの版固定<br/>新リポジトリで npm package を参照"]
  C --> D["3. 設定の写しと動作点検<br/>specdojo.config.json 等を配置・点検"]
  D --> E["取り返しのつかない操作の確認<br/>元リポジトリから対象を削除"]
  E --> F["4. 外部起票の宣言<br/>external_projects で相互参照を設定"]
  F --> G["5. 文書サイトからの除外<br/>元リポジトリのサイドバー・リンク点検"]
```

### 1.3. ID と commit Refs の継続性

SpecDojo のドキュメント ID、登録簿項目 ID（`PJR-xxxx`）、コミットメッセージ末尾の `Refs: <project-id>:<ID>` は、プロジェクト ID（`prj-0002`）を変更しなければ、別リポジトリへ移した後もそのまま使い続けられます。

移行時はプロジェクト ID を維持します。ただし、`git subtree split` が作るコミットの SHA は元のコミットと異なります。SHA を直接指すリンクの参照先として元リポジトリを残し、元リポジトリの先端 SHA と切り出した先端 SHA を移行記録に残してください。

### 1.4. 安全原則と取り返しのつかない操作の防止

- **共有履歴の書き換え禁止**: 元リポジトリの共有ブランチ（`main` や `develop`）の履歴を改変する操作（`git filter-branch` や強制プッシュを伴う履歴改変）は行いません。`git subtree split` を用いて対象ディレクトリの履歴だけを新ブランチとして抽出します。
- **削除前の確実な点検**: 元リポジトリから `base_path` や設定を削除する操作は元に戻すのに労力を要します。必ず新リポジトリ側での動作確認を完了してから削除を実行します。

## 2. 手順1: 履歴の切り出し (`git subtree split`)

対象プロジェクトの `base_path`（例: `docs/ja/projects/prj-0002`）のコミット履歴だけを抽出し、新リポジトリの初期履歴として取り込みます。

### 2.1. 前提

- 元リポジトリの作業ツリーがクリーンであること（`git status --short` が空）。
- 移行対象ブランチ（例: `main`）に、移行対象のすべてのコミットがマージされていること。
- 対象 project の実行中・waiting の登録項目、doing の schedule タスク、exec の worktree・ブランチを確認し、実行や定期起動を止め、未統合の変更を取り込んでいること。`git worktree list` と `git branch --list 'exec/prj-0002-*'` で残存を確認します。プロダクトリポジトリの作業ブランチは既定で `feature/<topic>` のため、後述の `--check` の `exec-worktrees` で確認します。
- 以下のシェル例は Bash で実行し、`../specdojo` が元リポジトリを指す配置であること。新リポジトリのディレクトリと `split-prj-0002` ブランチがまだ存在しないこと。
- 元リポジトリで `npx specdojo project move prj-0002 --check` を実行し、`needs-cleanup` が残っていないこと（`needs-cleanup` があると終了コード 1 になります）。`check-manually` の点検は手で確かめます。点検の内容は [[specdojo:command-reference-setup|CLIコマンドリファレンス（導入と設定）]] の `project move` を参照してください。
- 対象 project で `sync.enabled` が有効な場合、専用ブランチ（`project/prj-0002/sync/register`・`project/prj-0002/sync/exec-events`・routine の日次報告の `project/prj-0002/sync/routine-reports`）が取り込み済みであること。`--check` はこれらのブランチを点検しないため、手で行います。詳細は「専用ブランチの取り込み」を参照してください。

#### 2.1.1. 専用ブランチの取り込み

`git subtree split` が切り出すのは、コマンドを流すときにチェックアウトしているブランチ（例: `main`）の履歴だけです。専用ブランチにだけある記帳（個票・イベント）は切り出されないため、先に取り込みます。routine を使う project では、未公開の報告を先に `routine publish` で公開します。対象ブランチで次を実行し、register、exec-events、routine の報告の順に取り込まれたことを確認します（報告ブランチが無ければ飛ばされます。`deferred` と表示された場合は公開後に再実行します）。

```bash
git status --short
npx specdojo register branch-merge --project prj-0002
git log --oneline -3
```

取り込みの merge の commit は、通常の PR で対象ブランチへ入れてから切り出します。専用ブランチと `sync` の詳細は [[specdojo:register-operation-guide|登録簿運用ガイド]] の「専用ブランチへの同期（v0.10.0）」を参照してください。

### 2.2. 実行するコマンド

#### 2.2.1. 元リポジトリで履歴を切り出す

専用ブランチの取り込みを対象ブランチへ反映したあと、万一に備えてバックアップタグを作り、対象 `base_path` の履歴を新しい一時ブランチ（`split-prj-0002`）へ抽出します。

```bash
git tag backup-prj-0002-before-move
git rev-parse HEAD
git subtree split --prefix=docs/ja/projects/prj-0002 -b split-prj-0002
git rev-parse split-prj-0002
```

#### 2.2.2. 新しい管理用リポジトリを作る

```bash
mkdir ../specdojo-lp-specdojo
cd ../specdojo-lp-specdojo
git init -b main
```

#### 2.2.3. 切り出した履歴を取り込む

```bash
git fetch ../specdojo split-prj-0002
git merge --ff-only FETCH_HEAD
```

#### 2.2.4. 元と同じディレクトリ構造へ再配置する

抽出直後は旧 `base_path` のファイル群がルートに展開されています。ルートに `move-prj-0002` が存在しないことを確認し、一時ディレクトリを経由して移します。追跡ファイル名は NUL 区切りで読み、空白を含む名前とドットで始まる名前も保持します。

```bash
mapfile -d '' -t project_files < <(git ls-tree -z --name-only HEAD)
mkdir move-prj-0002
git mv -- "${project_files[@]}" move-prj-0002/
mkdir -p docs/ja/projects
git mv move-prj-0002 docs/ja/projects/prj-0002
git diff --cached --stat
git commit -m "chore(prj-0002): relocate project root under docs/ja/projects/prj-0002"
```

### 2.3. 確かめ方

- 新リポジトリ側で `git log --oneline` を実行し、`prj-0002` に関連するコミット履歴だけが正しく引き継がれていることを確認します。
- 元リポジトリで `git rev-parse backup-prj-0002-before-move:docs/ja/projects/prj-0002`、新リポジトリで `git rev-parse HEAD:docs/ja/projects/prj-0002` を実行し、ツリーの SHA が一致することを確認します。
- 元リポジトリ側で `git status` および `git log` を確認し、既存のブランチ履歴が一切変更されていないことを確認します。

### 2.4. 戻し方

- 元リポジトリの共有履歴は変わりません。新リポジトリへの追加作業がなければ、移行用に作成したディレクトリを退避してやり直せます。
- 一時ブランチは点検が終わるまで残します。削除する場合は対象名と、他の作業で使われていないことを確認します。

## 3. 手順2: Kata の版の固定 (npm パッケージ参照)

新リポジトリでは Kata（型）の文書群をリポジトリ内に複製せず、npm パッケージ `specdojo` から参照してバージョンを固定します。

### 3.1. 前提

- Node.js（`specdojo` の `engines` が示す版以上）および npm が利用可能な環境であること。版は手順の後の `npx specdojo doctor` で確かめます。
- 新リポジトリで手順 1 の取り込みが完了していること。

### 3.2. 実行するコマンド

#### 3.2.1. 新リポジトリのルートで npm を初期化する

手順 1 の終了位置（新リポジトリのルート）で実行します。

```bash
npm init -y
```

#### 3.2.2. SpecDojo の版を固定する

元リポジトリで利用している版を指定します。`<版>` は元リポジトリの版（例: `npx specdojo --version` の出力）に置き換えます。

```bash
npm install --save-dev --save-exact specdojo@<版>
```

`package.json` の値が `^` や `~` を含まないことを確認し、`package-lock.json` とともに管理します。以後の再現には `npm ci` を使います。`specdojo:` の Kata は npm パッケージから解決されるため、元リポジトリの同梱 Kata をコピーしません。`npx specdojo kata list --kind rulebook` の `SOURCE` が `node_modules` を指すことと、`npx specdojo kata show specdojo:pjr-rulebook` で本文を取得できることを確認します。独自の Kata がある場合は別途移し、既存の authority と ID を維持します。

#### 3.2.3. CLI のスクリプトを追加する

`package.json` の既存キーを保持し、次のスクリプトを追加します。

```json
{
  "scripts": {
    "specdojo": "specdojo"
  }
}
```

### 3.3. 確かめ方

- `npx specdojo --version` を実行し、指定した固定バージョン（`<版>`）が出力されることを確認します。
- `npx specdojo doctor` を実行し、Node.js の版と Git、agent の CLI の前提が満たされていることを確認します。
- `npx specdojo help` で CLI コマンド一覧が正常に表示されることを確認します。

### 3.4. 戻し方

- インストールに関する変更だけを取り消します。既存の `package.json` がある場合はファイル全体を削除せず、移行前の依存定義へ戻して `npm ci` で復元します。

## 4. 手順3: 設定の写しと元からの削除

プロジェクト固有の設定ファイル（`specdojo.config.json`、名簿、`exec-defaults.yaml` 等）を新リポジトリへ配置し、手動点検を行った後、元リポジトリから対象プロジェクトを削除します。

### 4.1. 前提

- 手順 1 および手順 2 が正常に完了していること。
- 新リポジトリで `node_modules` の導入が完了していること。

### 4.2. 取り返しのつかない操作の前の確認

元リポジトリから `docs/ja/projects/prj-0002` や設定を削除する前に、必ず新リポジトリ側で設定の認識と登録簿の読み込みができることを点検します。

> [!IMPORTANT]
> 削除の前に、元リポジトリで `npx specdojo project move prj-0002 --check` を再実行し、`needs-cleanup` が無いことを確認し、手順 1 の「専用ブランチの取り込み」を終えていることも確認します。

### 4.3. 実行するコマンド

#### 4.3.1. 設定を配置する

新リポジトリのルートで `.specdojo/` を作成します。

```bash
mkdir -p .specdojo
```

元リポジトリの `.specdojo/specdojo.config.json` の `projects.prj-0002` を、新しい `.specdojo/specdojo.config.json` に写し、`current_project` を `prj-0002` にします。以下は構成例です。実際には元リポジトリの任意キーを含めて保持してください。

```json
{
  "version": 1,
  "current_project": "prj-0002",
  "projects": {
    "prj-0002": {
      "base_path": "docs/ja/projects/prj-0002",
      "catalog_path": "010-deliverables-catalog",
      "schedule_path": "schedule",
      "execution_path": "execution",
      "members_path": "030-project-management/pm-members.yaml",
      "roles_path": "030-project-management/pm-roles.yaml",
      "viewpoints_path": "030-project-management/pm-review-viewpoints.yaml",
      "project_register_path": "controls/project-register",
      "routines_path": "routines",
      "jobs_path": "jobs",
      "project_context": ["prj-overview"],
      "run": {
        "register_date_timezone": "Asia/Tokyo",
        "exec_defaults": ".specdojo/exec-defaults.yaml"
      }
    }
  }
}
```

元リポジトリから、`agent_members_path`（既定 `.specdojo/agent-members.yaml`）、`run.exec_defaults` のファイル、Markdown の検査設定を写します。project 配下の人間の名簿は手順 1 に含まれます。agent の別名と owner の解決を確認し、`repos[].path`・`run.*` のリポジトリルート基準のパス、統合先ブランチ、provider のコマンド、親検証の npm scripts を新しい配置へ合わせます。元リポジトリの設定をそのまま使って存在しない検査やパスを指さないようにしてください。

あわせて、`run.exec_defaults` の `command_template` が参照する provider の設定（agent 定義と permission 設定）を用意します。元リポジトリで手を加えた定義はそのファイルを写し、手を加えていなければ、次のコマンドを provider ごとに実行して作ります（例は claude）。配置先は [[specdojo:exec-config-guide|exec設定ガイド]] の「provider 設定の配布と scaffold」を参照してください。

```bash
npx specdojo config scaffold --provider claude
```

`node_modules/` と生成物を commit に含めないため、配置した設定を使って除外ルールを確認・補完します。

```bash
npx specdojo config init --dry-run
npx specdojo config init
git status --short
git add .specdojo package.json package-lock.json .gitignore
git commit -m "chore(prj-0002): configure specdojo settings and defaults"
```

provider の定義（claude の `.claude/agents/` など `.specdojo/` の外に置くファイル）、検査設定、独自 Kata は、内容を確認して個別に追加し、commit します。

続いて、新リポジトリのリモートを登録し、統合先ブランチを作って送ります。次は統合先ブランチが既定の `project/prj-0002/develop` の例です。詳細は [[specdojo:branch-workflow-guide|ブランチワークフローガイド]] の「project developを準備する」を参照してください。

```bash
git remote add origin <新リポジトリのURL>
git push -u origin main
git switch -c project/prj-0002/develop
git push -u origin project/prj-0002/develop
```

`sync.enabled` を写した project では、新リポジトリのリモートには専用ブランチがまだありません。統合先ブランチを送ったあと、次を実行します。

```bash
npx specdojo register branch-push --project prj-0002 --dry-run
npx specdojo register branch-push --project prj-0002
```

`--dry-run` で作るブランチと push する commit の範囲を確認してから実行します。ブランチは統合先ブランチのリモートの先端から作られるため、手順 1 で取り込んだ記帳が載ります。元リポジトリのリモートに残った旧い専用ブランチは、新旧の二重運用を避けるため、点検が終わるまで書き込まないでください。

#### 4.3.2. 点検後に元から外す

本章の「確かめ方」の新リポジトリ側の点検がすべて通ってから実施します。

元リポジトリ（`specdojo`）で:

- `.specdojo/specdojo.config.json` の `projects` から `prj-0002` の定義を削除します（もし `current_project` が `prj-0002` を指していれば残る project ID へ変更します）。
- 名簿や exec-defaults のうち、移行した project 専用で他に参照がない項目・ファイルを外します。他の project と共有する定義は残します。定期起動の設定も新リポジトリへ切り替えます。
- 元リポジトリの Git から `docs/ja/projects/prj-0002` を削除してコミットします。

```bash
cd ../specdojo
git rm -r docs/ja/projects/prj-0002
git add .specdojo
git diff --cached --stat
git commit -m "chore(prj-0002): remove project files moved to separate repository"
```

### 4.4. 確かめ方

- 新リポジトリで `npx specdojo doctor` と `npx specdojo project list` を実行し、`prj-0002` の配置が正しく認識されることを確認します。
- `sync` を有効にした project では、`npx specdojo register branch-push --project prj-0002 --dry-run` が失敗せず、専用ブランチの状態を示すことを確認します。
- `npx specdojo register history --project prj-0002 --limit 10` で既存 event を読めることを確認します。登録簿の個票・event の件数と ID、実行記録を元リポジトリのコピーと照合します。
- `npx specdojo build --only register --project prj-0002` と `npx specdojo build --only dashboard --project prj-0002` を実行し、一覧とダッシュボードが生成されることを確認します。これらは生成物を書き込む検証です。
- 新リポジトリで `open` の項目を 1 件指定して `npx specdojo exec run --project prj-0002 --register <PJR-ID> --dry-run`（schedule のタスクでは `--register <PJR-ID>` の代わりに `--task <task-id>`）を実行し、executor・reporter と起動コマンドが解決できることを確認します。agent は起動しないため、表示されたコマンドが参照する定義・設定ファイル（claude では `--agent` の定義と `--settings` のファイル）が新リポジトリにあることも確かめます。
- 元から外した後、元リポジトリで `npx specdojo project list` と `git status` を確認し、残る project が認識され、削除対象が意図どおりであることを確認します。

### 4.5. 戻し方

- 両側の起動を止め、元リポジトリの削除と設定変更を含むコミットを特定して `git revert <削除コミットのSHA>` で打ち消します。新しい起票や実行がある場合は先に差分を保全・照合し、二重運用を避けます。

## 5. 手順4: 相互起票のための `external_projects` 宣言

リポジトリを分離した後も、元リポジトリから新リポジトリへ、また新リポジトリから元リポジトリへ相互に起票できるよう、双方の `specdojo.config.json` に `external_projects` を宣言します。

### 5.1. 前提

- 双方のリポジトリの相対パスが決まっていること（例: 同一階層の `../specdojo-lp-specdojo` と `../specdojo`）。
- 相手のリポジトリに SpecDojo 0.4.2 以上が導入されていること。相手の project で `sync` を有効にして起票する場合は v0.10.0 以上が必要です（[[specdojo:register-operation-guide|登録簿運用ガイド]] の「専用ブランチへの同期（v0.10.0）」）。

### 5.2. 実行するコマンド

#### 5.2.1. 元から新しい管理先を宣言する

元リポジトリの `.specdojo/specdojo.config.json` のトップレベルへ次のキーを追加します。以下の JSON は既存の `projects` を保持して追加する部分だけを示します。

`source_url` は、相手の文書への wikilink を文書サイトで相手のリポジトリの URL へ置き換えるための基点です。相手の既定のブランチのファイル表示の URL を書きます（[[specdojo:specdojo-config-reference|SpecDojo設定リファレンス]] の「リポジトリをまたぐ wikilink」）。

```json
{
  "external_projects": {
    "specdojo-lp": {
      "path": "../specdojo-lp-specdojo",
      "project_id": "prj-0002",
      "source_url": "https://github.com/specdojo/specdojo-lp-specdojo/blob/main"
    }
  }
}
```

#### 5.2.2. 新しい管理先から元を宣言する

新リポジトリの `.specdojo/specdojo.config.json` のトップレベルへ追加します。

```json
{
  "external_projects": {
    "specdojo-core": {
      "path": "../specdojo",
      "project_id": "prj-0001",
      "source_url": "https://github.com/specdojo/specdojo-specdojo/blob/project/prj-0001/develop"
    }
  }
}
```

#### 5.2.3. ほかのリポジトリの宣言を書き換える

移した project を `external_projects` で参照しているほかのリポジトリがあれば、その別名の `path` と `source_url` を新リポジトリへ書き換えます。別名と `project_id` は変えません。

### 5.3. 確かめ方

設定の変更を各リポジトリで確認・commit し、双方の作業ツリーがクリーンで、project の統合先ブランチが存在することを確認します。元リポジトリ側で、書き込みをしない起票確認を行います。外部起票には `--commit` が必須ですが、`--dry-run` を併用すると書き込み・commit を行いません。

```bash
npx specdojo register add --project specdojo-lp --type note --title "外部起票の接続テスト" --topic external-move-check --commit --dry-run
```

新リポジトリ側でも `--project specdojo-core` で同じ確認を行います。出力の project ID と個票の配置先が相手を指し、双方の `git status --short` が変わらないことを確認します。`--dry-run` を外すと相手側で commit されるため、試験チケットの追加・削除を点検手段にしません。相手が SpecDojo 本体の場合は npm 依存の CLI がなくても `dist/specdojo.js` から起動できるため、元リポジトリで `npm run build` を済ませます。

### 5.4. 戻し方

- 双方の `.specdojo/specdojo.config.json` の `external_projects` から追加した別名だけを削除します。

## 6. 手順5: 元のリポジトリの文書サイトから外す

元リポジトリのドキュメントサイト（VitePress）から移行したプロジェクトを除外し、リンク切れやビルド失敗を防ぎます。

### 6.1. 前提

- 元リポジトリから `docs/ja/projects/prj-0002` の削除が完了していること。
- 元リポジトリに文書サイトがあること。無ければ手順 5 は読み飛ばします。以下は SpecDojo 本体の構成（`packages/docs-site`、`npm run docs:build`・`docs:dev`）の例です。構成が違うリポジトリでは、そのサイトの設定ファイルとコマンドに読み替えます（`@specdojo/docs-site` を導入した場合は `npx specdojo-docs-site build .`・`dev .`）。

### 6.2. 実行するコマンドと確認

#### 6.2.1. サイドバーを確認する

元リポジトリの文書サイトは `docs/ja/projects/` 配下からサイドバーを生成するため、ディレクトリ削除で表示対象から外れます。固定メニュー（`sidebar-config.ts` や `config.mts`）、トップページ、生成済みページにも参照があれば取り除きます。

#### 6.2.2. 双方向のリンクを点検する

元リポジトリの文書から `prj-0002` への参照と、移した文書から元リポジトリに残った文書への参照の両方を点検します。`[[prj-0002:...]]` のような project 修飾の doc id の wikilink は書き換えません。手順4で `source_url` を宣言していれば、文書サイトは相手のリポジトリの URL へ置き換えます。点検するのは、`/projects/prj-0002/` のような相対パスのリンクと、文書サイトで解決できずに `[[...]]` のまま表示される wikilink です。後者は、相手のリポジトリを `path` の位置に checkout し、相手の doc id が実在することを確かめます。

```bash
# 元リポジトリで実行（終了コード 1 は一致なし）
rg -n 'prj-0002:|/projects/prj-0002/' docs packages/docs-site
# 新リポジトリで実行（元に prj-0001 が残る例）
rg -n 'prj-0001:|/projects/prj-0001/' docs
```

#### 6.2.3. 文書サイトを検証する

元リポジトリで実行し、リンク切れエラーなく成功することを確認します。

```bash
npm run docs:build
```

### 6.3. 確かめ方

- `npm run docs:dev` でローカルサーバーを起動し、ブラウザでサイドバーから `prj-0002` が除外されていることを確認します。

### 6.4. 戻し方

- サイドバー設定やリンクの変更を取り消し、必要に応じて元ファイルを復元します。
