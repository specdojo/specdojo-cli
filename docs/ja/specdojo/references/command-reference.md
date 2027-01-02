---
specdojo:
  id: specdojo:command-reference
  type: reference
  status: draft
  supersedes:
    - command-reference-guide
---

# CLIコマンドリファレンス

CLI Command Reference

`specdojo` CLI の主要コマンドを、用途、代表例、主要オプションに絞って説明します。背景や運用手順は各専門ガイドを参照します。

**対象範囲**

- `specdojo` CLI の主要コマンド（init / config / project / doctor / kata / playbook / catalog / deliverable / schedule / register / exec / job / agent / orchestrator / coordinator / grade / index / watch / build / where / routine / devcontainer / git / guarded-push / push-range / wait-checks / update / notice / test-docs / trace）

**ここで引けるもの**

- コマンドごとの用途と実行例、全体で共通のオプション、コマンド別の主要オプション

**詳細の参照先**

- コマンドごとの説明は、コマンドの群ごとのファイルに分けています。どのコマンドがどのファイルにあるかは「コマンドの一覧」を参照してください。
- CLI 全体の流れは [[specdojo:waza-guide|技の全体ガイド]]、運用上の判断と手順は各コマンド節からリンクした専門ガイドを参照してください。

## 1. 共通オプション

| オプション        | 用途                                               | 主な対象                                   |
| ----------------- | -------------------------------------------------- | ------------------------------------------ |
| `--project <id>`  | 対象 project を明示する                            | project に紐づくコマンド、`orchestrator`   |
| `--dry-run`       | 書き込みや実行を行わず予定内容を表示する           | scaffold / build / run / worktree / kata   |
| `--force`         | 既存ファイルの上書きや通常拒否される操作を明示する | scaffold / schedule build / release / kata |
| `--only <区分>`   | build の対象区分を絞る                             | `build`                                    |
| `--scope <scope>` | watch の対象範囲を絞る                             | `watch`                                    |

project の解決順序と設定は [[specdojo:waza-guide|技の全体ガイド]] を参照します。

### 1.1. 保存先の確認（where）

`specdojo where <種類> --project <id>` で、設定から解決した保存先を表示します。種類は `exec`・`catalog`・`schedule`・`timeline`・`job`・`routine`・`playbook` の7つです。表示内容と project の解決は各種類の従来の処理を使い、定義や生成物は書き換えません。`schedule` は strategy / track のファイル一覧、`routine` は定義ファイル一覧も表示します。`playbook` はオーケストレーターの運用メモのパスを表示し、ファイルがなければ `(does not exist)` を付けて終了コード 0 で終わります。パスは `playbook_path`（`base_path` からの相対。既定は `030-project-management/pm-orchestrator-playbook.md`）で変えられます。ローカル設定がある場合、`exec` はそのパス（`local-config:`）とローカルで上書きした項目（`local-override:`）も表示します。

```bash
specdojo where exec --project prj-0001
specdojo where routine --project prj-0001
specdojo where playbook --project prj-0001
```

### 1.2. 運用メモの雛形（playbook scaffold）

`specdojo playbook scaffold --project <id>` は、`where playbook` が表示するパスへ、運用メモの template（`pm-orchestrator-playbook-template`）から雛形を作ります。`_PROJECT_ID_` と `_PROJECT_NAME_` はプロジェクト ID に置き換え、残りの `_TODO_` は利用者が埋めます。既存のファイルは上書きせず失敗します。`--dry-run` で書かずに内容を表示します。章立ての決まりは [[specdojo:pm-orchestrator-playbook-rulebook|運用メモの rulebook]] を参照します。

### 1.3. 安定度の区分（stable / experimental）

利用するリポジトリが頼る約束ごと（設定・文書の形・記録・CLI・索引・型）を、安定度で 2 つに分けます。

- stable: 互換を壊す変更には、必ず移行の道（移行のお知らせ・移行のコマンド）を付けます。stable にするのは、形を機械で確かめる手段と移行の道の両方が今の実装にあるものだけです。
- experimental: 形がまだ動いているため、次の版で名前・キー・オプション・出力が移行の道なしに変わることがあります。使っても警告は出しません。

移行の道の共通の入口は、`specdojo update` の後と `doctor` が示す移行のお知らせ（[[specdojo:command-reference-setup|CLIコマンドリファレンス（導入と設定）]] の「移行のお知らせ（notice）」を参照）です。記録の置き場の移行は、お知らせが案内する `node node_modules/specdojo/dist/migrations/migrate-records.js` で行います。

stable のコマンドが互換を約束する範囲は、コマンドの経路・オプション・位置引数・終了コードです。人が読む表示の文面と並び、`--json` の出力は約束せず、experimental として扱います。ファイルへの出力（記録・索引など）は、次の「約束ごとの一覧」のそれぞれの行の区分に従います。

変更をどの版で出すかは、次のとおり分けます。

- experimental の不具合の直し: パッチで出してよいものとします。
- experimental への機能の追加と、experimental の名前・オプション・出力・設定や文書のキーの変更: パッチで出してよいものとしますが、変更履歴（`CHANGELOG.md`）に書きます。
- stable の不具合の直し: 互換を壊さなければパッチ、壊すならマイナーで出します。
- 上のどれにも当たらない、stable にかかわる変更と新しい機能: マイナーで出します。

#### 1.3.1. 約束ごとの一覧

`schemas/v1/` では互換を保つ項目や値の追加などを行い、既存の値の削除や意味の変更など互換を壊す変更は `v2` に分けます。追加の条件と移行の規則は [[specdojo:schema-versioning-standard|Schema 版管理標準]] に従います。cli のリポジトリの modeline は相対パス、利用者のリポジトリは公開 URL を使います。公開 URL の内容は最新の stable であり、古い CLI を使う project ではエディタの表示と CLI の検査がずれることがあります。エディタの表示は補助で、検査の正本は導入済み CLI の schema による `validate:schema` などです。開発中に追加したキーはリリースまで VS Code に警告が出ることがあります。schema は next に公開せず、npm のリリースと文書サイトの stable の公開を同時に行います。

区分を個別に書いていないキーや項目は、その行の区分に従います。

| 約束ごと                                                                                                                                 | 区分         | 形を確かめる手段                                                                                                                  | 移行の道                                                             | 正本                                                                                      |
| ---------------------------------------------------------------------------------------------------------------------------------------- | ------------ | --------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| 設定 `specdojo.config.json`・`specdojo.local.config.json` の基本キー（トップレベル、project のパスキー・非パスキー。次の行のキーを除く） | stable       | `docs/specdojo/schemas/v1/specdojo-config.schema.yaml`、設定の読み込み時の検証                                                    | お知らせ（例: `register-sync-removal-0-19`）                         | [[specdojo:specdojo-config-reference\|SpecDojo設定リファレンス]]                          |
| 設定の `sync`・`run`・`repos`・`coordinator`・`coordinated_by`・`references`・`agent_members_path`・`kata_locale`・`output_locale`       | experimental | 同上                                                                                                                              | お知らせ（例: `legacy-agent-settings-0-19`）                         | 同上                                                                                      |
| `.specdojo/exec-defaults.yaml`・`agent-members.yaml`                                                                                     | experimental | `exec-defaults.schema.yaml`・`agent-members.schema.yaml`                                                                          | お知らせ（例: `legacy-agent-settings-0-19`）                         | [[specdojo:exec-config-guide\|exec設定ガイド]]                                            |
| 文書の frontmatter の `specdojo.id`・`type`・`status`・`part_of`                                                                         | stable       | `common-frontmatter.schema.yaml`・`deliverable-frontmatter.schema.yaml`（`@specdojo/docs-lint` の frontmatter の検査）            | schema の版の規則とお知らせ                                          | [[specdojo:schema-versioning-standard\|Schema 版管理標準]]                                |
| 文書の種類ごとに足す frontmatter のキー                                                                                                  | experimental | 種類ごとの `*-frontmatter.schema.yaml`                                                                                            | 同上                                                                 | 同上                                                                                      |
| 登録簿の個票の frontmatter                                                                                                               | stable       | `register-item-frontmatter.schema.yaml`、`register build`                                                                         | お知らせ                                                             | [[specdojo:pjr-rulebook\|プロジェクト登録簿 作成ルール]]                                  |
| 登録簿の個票の本文の節の見出し                                                                                                           | experimental | なし                                                                                                                              | なし                                                                 | 同上                                                                                      |
| exec のイベントと登録簿の event（`v: 1`）                                                                                                | stable       | `exec-event.schema.yaml`・`register-events.schema.yaml`、`exec validate --records-only`・`register branch-check`                  | 版を上げる規則、`migrate-records.js` の段、お知らせ                  | [[specdojo:record-event-versioning-guide\|記録のイベントの版と移行ガイド]]                |
| 実行記録の置き場（`execution/runs/<origin>/<item>/<run>/` の plan・result・evidence・`pipeline-state.json`）                             | stable       | `exec validate --records-only`                                                                                                    | `migrate-records.js`、お知らせ `records-migration-0-15`              | [[specdojo:directory-layout-reference\|ディレクトリレイアウトリファレンス]]               |
| 実行記録の中身（evidence・`pipeline-state.json` のキー）                                                                                 | experimental | `exec-evidence.schema.yaml`・`pipeline-state.schema.yaml`                                                                         | 版を上げる規則（古い記録は変換しない）                               | [[specdojo:record-event-versioning-guide\|記録のイベントの版と移行ガイド]]                |
| CLI のコマンドとオプション                                                                                                               | コマンド別   | オプション・位置引数・別名のスナップショットのテスト（`tests/src/shared/command-shape.test.ts`）、区分の表・`--help` の印のテスト | お知らせ、`update`                                                   | 「コマンドの区分」                                                                        |
| `.specdojo/distributed-files.json`（`version: 1`、配布時の `files` と省略可能な `retained`）                                             | experimental | 読み込み時の hash・版・理由の検証、単体テスト                                                                                     | 旧版は追加キーを無視。書き直し時に判断が失われる場合は対応版で再記録 | [[specdojo:command-reference-setup\|導入と設定]] の「配った写しの記録」                   |
| `.specdojo/doc-index.json`                                                                                                               | stable       | `doc-index.schema.yaml`（`build --only index` が書く前に検査する）                                                                | `version` を上げ、`build --only index` で作り直す                    | [[specdojo:docs-structure-guide\|ドキュメント構成ガイド]] の「doc-index.json の約束ごと」 |
| 型（kata）の ID と、`kata eject` が写す相対パス                                                                                          | stable       | `rulebook-frontmatter.schema.yaml` ほか種類ごとの schema、`kata status`                                                           | `kata eject`・`kata status`、お知らせ                                | [[specdojo:kata-guide\|型の活用ガイド]]                                                   |
| 型の本文と章の構成                                                                                                                       | experimental | frontmatter の schema だけ                                                                                                        | `kata status` で同梱との差を示すだけ                                 | 同上                                                                                      |
| schema の置き場 `docs/specdojo/schemas/v1/`                                                                                              | stable       | 利用者の modeline は `https://docs.specdojo.org/schemas/v1/<name>.schema.yaml`、CLI は導入済みの schema で検査                    | `v2` を出す規則（`v1` を 2 つ後の minor まで同梱）とお知らせ         | [[specdojo:schema-versioning-standard\|Schema 版管理標準]]                                |

#### 1.3.2. コマンドの区分

`--help` のコマンド一覧と各コマンドの説明の末尾に `[stable]` か `[experimental]` を付けます。表にサブコマンドの経路がないものは、親のコマンドと同じ区分です。オプションは、属するコマンドと同じ区分とし、異なるものだけを正本（`src/shared/command-stability.ts` の `optionStability`）に書いて、そのオプションの説明にも印を付けます。現在、区分が異なるオプションはありません。

この表は `src/shared/command-stability.ts` の `commandStability` と一致することをテストで確かめます。

| コマンド               | 区分         |
| ---------------------- | ------------ |
| `build`                | stable       |
| `catalog validate`     | stable       |
| `config`               | stable       |
| `doctor`               | stable       |
| `exec plan`            | stable       |
| `exec run`             | stable       |
| `exec status`          | stable       |
| `exec validate`        | stable       |
| `init`                 | stable       |
| `kata`                 | stable       |
| `register`             | stable       |
| `update`               | stable       |
| `where`                | stable       |
| `agent`                | experimental |
| `catalog`              | experimental |
| `coordinator`          | experimental |
| `dashboard`            | experimental |
| `deliverable`          | experimental |
| `devcontainer`         | experimental |
| `exec`                 | experimental |
| `git`                  | experimental |
| `grade`                | experimental |
| `guarded-push`         | experimental |
| `index`                | experimental |
| `job`                  | experimental |
| `notice`               | experimental |
| `orchestrator`         | experimental |
| `orchestrator attach`  | experimental |
| `orchestrator message` | experimental |
| `playbook`             | experimental |
| `project`              | experimental |
| `push-range`           | experimental |
| `wait-checks`          | experimental |
| `register changes`     | experimental |
| `register log`         | experimental |
| `register show`        | experimental |
| `routine`              | experimental |
| `schedule`             | experimental |
| `test-docs`            | experimental |
| `trace`                | experimental |
| `watch`                | experimental |
| `yaml-pages`           | experimental |

## 2. コマンドの一覧

コマンドごとの用途・実行例・主要オプションは、コマンドの群ごとのファイルに書いています。サブコマンドは親のコマンドと同じファイルにあります。

| 群                       | コマンド                                                                                                                     | 書いてあるファイル                                                                                                         |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| 共通                     | `where`・`playbook`                                                                                                          | 本書の「共通オプション」                                                                                                   |
| 導入と設定               | `init`・`config`・`project`・`doctor`・`kata`・`update`・`notice`・`devcontainer`                                            | [[specdojo:command-reference-setup\|CLIコマンドリファレンス（導入と設定）]]                                                |
| 成果物と計画             | `catalog`・`deliverable`・`schedule`・`timeline`・`index`・`watch`・`build`・`dashboard`・`yaml-pages`・`trace`・`test-docs` | [[specdojo:command-reference-deliverables\|CLIコマンドリファレンス（成果物と計画）]]                                       |
| register                 | `register`                                                                                                                   | [[specdojo:command-reference-register\|CLIコマンドリファレンス（register）]]                                               |
| 実行する                 | `exec plan`・`exec run`・`exec queue`・`job`・`routine`                                                                      | [[specdojo:command-reference-exec#_1-実行する\|CLIコマンドリファレンス（exec）: 実行する]]                                 |
| 止める・見張る・再開する | `exec stop`・`exec watch`・`exec resume`・`exec release`・`exec handoff`・`exec unblock`                                     | [[specdojo:command-reference-exec#_2-止める・見張る・再開する\|CLIコマンドリファレンス（exec）: 止める・見張る・再開する]] |
| 確かめる                 | `exec validate`・`exec trial`・`exec smoke`                                                                                  | [[specdojo:command-reference-exec#_3-確かめる\|CLIコマンドリファレンス（exec）: 確かめる]]                                 |
| 記録と作業場所の保守     | `exec worktree`・`exec archive`・`exec shorten-run-dirs`・`exec move-events`・`exec records prune`・`exec records audit`     | [[specdojo:command-reference-exec#_4-記録と作業場所の保守\|CLIコマンドリファレンス（exec）: 記録と作業場所の保守]]         |
| 非推奨・内部             | `exec scaffold`・`agent`                                                                                                     | [[specdojo:command-reference-exec#_5-非推奨・内部\|CLIコマンドリファレンス（exec）: 非推奨・内部]]                         |
| grade                    | `grade`                                                                                                                      | [[specdojo:command-reference-grade\|CLIコマンドリファレンス（grade）]]                                                     |
| オーケストレーター       | `orchestrator`・`coordinator`・`git`・`guarded-push`・`push-range`・`wait-checks`                                            | [[specdojo:command-reference-orchestrator\|CLIコマンドリファレンス（オーケストレーター）]]                                 |

## 3. 関連ガイド

| 詳細                | 参照先                                  |
| ------------------- | --------------------------------------- |
| CLI全体像と初期設定 | [[specdojo:waza-guide\|技の全体ガイド]] |
