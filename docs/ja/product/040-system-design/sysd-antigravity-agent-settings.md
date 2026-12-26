---
specdojo:
  id: sysd-antigravity-agent-settings
  type: architecture
  status: draft
  rulebook: specdojo:sysd-rulebook
  part_of:
    - sysd-agent-settings
---

# Antigravity CLI エージェント設定

0.10.0 で外した Antigravity provider を、利用者自身のログインで改変していない公式 CLI を起動する方式で復元する。[Antigravity の FAQ](https://antigravity.google/docs/faq)（2026-12-04 確認）は、利用者自身のログインで改変していない公式 CLI の `agy -p` を使い、別の harness から tool・subagent として呼ぶことを認めています。資格情報・利用権の第三者ソフト内での直接利用、runtime の改変・迂回、外部 agent loop 向けの生のモデル proxy 化、利用権の共有・プール・転売は禁止されています。

## 1. 設計方針

共通の責務分担、worktree、member 選択、保護ガードは [[sysd-agent-settings|エージェント実行・共通設計]] に従う。本書では `provider: antigravity` 固有の起動方法、モデル選択、指示読込、認証、制限検出だけを定義する。

- executor / reporter の役割は runner が plan へ付加する stage 指示を正本とし、agy の `--agent` は使わない。
- 起動コマンドは `.specdojo/exec-defaults.yaml` の `providers.antigravity.command_template` に集約し、member に `command` を書かない。
- モデルは `.specdojo/agent-members.yaml` の実体 member の `model` で決め、`{model}` へ展開する。`command_params` によるモデルの割当は、`model` を持たない従来の 1 段の名簿だけで使う。
- 自動選択の評価が完了するまでは codex / claude より低い `priority` を設定し、主に by-name と `--executor-by` / `--reporter-by` で使う。

## 2. 非対話起動

`agy -p` はプロンプトを引数として受け取り stdin を直接読まないため、runner が stdin へ渡す plan を `-p "$(cat)"` で引数へ変換する。`--sandbox` だけでは書き込み先が `~/.gemini/antigravity-cli/scratch/` へ移るため、`specdojo agent launch` が `--add-dir` で task worktree を明示する。

```yaml
providers:
  antigravity:
    command_template: 'specdojo agent launch --provider antigravity --role {mode} -- --sandbox --model {model} -p "$(cat)"'
```

使えるモデル ID は `agy models` で確認する。モデル ID 自体が推論強度を含み、`--effort` と組み合わせると選択が衝突するため `--effort` は指定しない。`--output-format json --json-schema` の出力は `structured_output` を含む envelope であり、reporter schema の生 JSON ではないため、reporter も既定のテキスト出力を使う。

### 2.1. sandbox が動かない環境

Linux の `--sandbox` は kernel namespace（nsjail）でコマンドを隔離し、その中で `/proc` を mount し直す。Dev Container など `/proc` の下を bind mount で覆うコンテナや user namespace を禁じた環境では mount が拒まれる（`sbox: mount proc: operation not permitted`）。agy 1.5.25 ではこのときコマンドがすべて `connecting to sandbox server: … connection reset by peer` で失敗し、executor が検証を流せず止まった（PJR-NE6A）。

`agent launch` は引数に `--sandbox` があるとき、agy を呼ばずに次の値を読んで判定する（`src/exec/antigravity-sandbox.ts`）。

- `/proc/sys/user/max_user_namespaces` が `0`、`/proc/sys/kernel/unprivileged_userns_clone` が `0`、または `/proc/sys/kernel/apparmor_restrict_unprivileged_userns` が `1` のときは動かないとする。
- `/proc/self/mountinfo` に `/proc/` の下の mount（`binfmt_misc` を除く）があるときは動かないとする。
- Linux 以外の OS と、`mountinfo` を読めないときは判定できないため `--sandbox` を残す。

判定はファイルの読み取りだけで済むため、起動ごとに行い結果を保存しない。保存しないので、コンテナの作り直しなど環境が変わったときに古い判定を使わない。動かないと判定したときは `--sandbox` を外して起動し、外したことと理由を標準エラーへ出す（runner は executor の標準エラーを `executor.log` へ残す）。許可ルールは `--settings` で `--sandbox` と独立して渡すため、外しても deny はそのまま効く。外して動かすより止めたい利用者は、環境変数 `SPECDOJO_AGY_SANDBOX_FALLBACK=fail` で起動前に止められる。既定は `drop`（外して動かす）とする。`exec-defaults.yaml` に設定を足さないのは、ホストごとの判断を共有の保護設定や schema に持ち込まないためである。

## 3. member とモデル

名簿は実体と別名の 2 段で、event と result の actor には実体名を記録する。次は配布する `templates/init-agent-members.yaml` の構成である。プロジェクトごとの追加（Antigravity 経由の Claude 系モデルなど）は、そのプロジェクトの `.specdojo/agent-members.yaml` を正とする。

| 実体                     | 別名                         | mode     | proficiency | model                      |
| ------------------------ | ---------------------------- | -------- | ----------- | -------------------------- |
| `neon-executor`          | `agy-executor`               | `edit`   | `normal`    | `gemini-4-neon-medium`     |
| `neon-review-executor`   | `agy-review-executor`        | `review` | `normal`    | `gemini-4-neon-medium`     |
| `carbon-executor`        | `agy-expert-executor`        | `edit`   | `expert`    | `gemini-4-carbon-high`     |
| `carbon-review-executor` | `agy-expert-review-executor` | `review` | `expert`    | `gemini-4-carbon-medium`   |
| `hydrogen-reporter`      | `agy-reporter`               | `report` | `normal`    | `gemini-4-hydrogen-medium` |

役割は `command_template` の `--role {mode}` で選び、権限と worktree 指定は起動処理に集約して、同じ provider の全 member へ一括適用する。

## 4. 指示と設定ファイル

`agy` は repository root まで探索し、`AGENTS.md`、`.agents/rules/*.md`、`.agents/skills/<name>/SKILL.md` を読む。プロジェクト共通の言語・安全規則は `AGENTS.md`、環境別の薄い規則ラッパーは `.agents/rules/`、再利用手順は `.agents/skills/` を正本とする。

executor 向けの stage 契約は `src/exec/run/agent.ts` が plan 末尾へ付加し、reporter の prompt・出力契約は `src/exec/reporter.ts`、両 stage の進行は `src/exec/run/agent-pipeline.ts` が担う。executor は成果物の編集と検証だけを行い result・lifecycle を更新せず、reporter は evidence から構造化結果を返すだけでファイルを書かない。したがって `templates/antigravity/agents/` は設けない。`config scaffold --provider antigravity` は役割プロファイル、オーケストレーター、provider 設定スニペットと共通 skill をリポジトリへ配置する。user-level 設定生成（`--global`）は対応しない。必要な場合のバックアップ・手動反映・確認手順は配布原本 `templates/antigravity/README.md` に従う。

対話型オーケストレーターはファイル定義 agent ではなく、`npm run orch:agy` が `gemini-pro-orchestrator`、`npm run orch:agy-neon` が `gemini-pro-orchestrator-neon` を指定し、指示を `-i` で渡して起動する。`config scaffold` が追加するスクリプトは `orchestrator launch --prompt-file` を使い、Linux・macOS では本文を、改行を引数で渡せない Windows ではファイルを読むよう求める 1 行を渡す。渡す本文は、`config scaffold` が追加する両スクリプトでは `.specdojo/antigravity/orchestrator.md`、SpecDojo 本体のプロジェクトリポジトリ（specdojo-specdojo）に手で書いた `orch:agy` では正本の `.agents/specdojo-orchestrator.agent.md` とする。本体のプロジェクトリポジトリに `orch:agy-neon` はない。

## 5. 認証・秘密情報

認証は利用者が `agy` で行い、機械ローカルの `~/.gemini/` に保持する。repository の provider 設定、member、plan、evidence へ token、cookie、認証ファイルの内容を記録しない。devcontainer では `~/.gemini` の永続化ボリュームを利用するが、その内容は成果物・保護設定の対象外とする。

## 6. 権限と保護境界

agy 1.4.12 の `--settings` は JSON またはファイルパスを取り、セッション内だけに適用する（2026-11-02 のローカル `agy --version` / `agy --help` で確認）。通常の scaffold は `settings.edit.json`、`settings.review.json`、`settings.report.json`、`settings.orchestrator.json` を `.specdojo/antigravity/` へ配置し、ユーザーのグローバル設定を書き換えない。

非対話実行は `specdojo agent launch --provider antigravity --role {mode} -- <agy 引数>` を通す。設定を生成した版と同じ版の `specdojo` が PATH に必要である。runner が追加する `--add-dir` はこの入口を通り、`SPECDOJO_REPO_*` から得た task worktree と cwd に含まれる場合だけ受け付ける。`grade run` は `gradeAgentReadRoots` が返すリポジトリを `--reference-dir` で渡し（`src/exec/agent-read-roots.ts`）、`agent launch` は対象 project の `repos` と照合して、宣言のない場所があれば agy を起動せずに失敗する。対話型は `orchestrator launch --provider antigravity` が選択 project の宣言済み product repository と宣言済み外部 project を同じ生成処理へ渡す。`--reference-dir` と `references` のルートは読み取りだけを許し、同じルートの `write_file` を deny する。任意の外部 repository は自動許可しない。

`src/exec/antigravity-session.ts` はローカルの役割プロファイル（未配置なら配布原本）に追加ルートの絶対パスと固定の制限を足し、重複を除いた単一の `--settings` JSON を渡す。ファイルを生成・保存しない。ルートの symlink は実体へ正規化し、権限構文で安全に表現できない `(`、`)`、`*` 等を含むルートは拒否する。不正な JSON・ルール配列は起動前に失敗する。

| 役割            | ファイル権限                         | command・MCP                           |
| --------------- | ------------------------------------ | -------------------------------------- |
| edit            | cwd と宣言済み task worktree を編集  | 全 command を allow、危険な操作を deny |
| review / report | 宣言済みルートの読み取りのみ         | 全 command・MCP・ブラウザ操作を deny   |
| orchestrator    | 宣言済みルートと承認された設定を編集 | 未設定操作は確認制、push・gh 等は deny |

全役割で各ルートの `.env` と主要な環境別ファイル、`secrets/` 等の読み取り、Git metadata の書き込みを deny する。edit の固定保護ルールは provider 非依存ガードのディレクトリ・ファイル定義から生成し、既存 commitlint 設定も加える。review / report は `write_file(*)` に加えて `command(*)`・`unsandboxed(*)`・`mcp(*)` を拒否するため、shell からの書き込みも許可しない。検証コマンドは親 runner が担当する。orchestrator は利用者の承認で保護設定を変更する役割なので、executor の設定パス deny を引き継がない。

[CLI 権限仕様](https://antigravity.google/docs/permissions/?tab=cli) は `deny > ask > allow`、workspace 内の暗黙許可、ファイルパスの再帰的照合を定める。Claude の `Edit(...)` / `Bash(...)` と agy の `write_file(...)` / `command(...)` は同一の構文ではない。特に agy の `*` は全対象指定であり、Claude のパス glob を転記しない。

同仕様の「CLI cross-platform path normalization」（2026-12-05 確認）に合わせ、Windows の権限対象はドライブ文字を除き、区切りを `/` にそろえる。たとえば `D:\work\app` の保護設定は `write_file(/work/app/package.json)` を deny にする。`--add-dir` とファイルシステムの参照にはドライブを残し、ドライブ直下は `D:/` のまま渡す。権限の正規化後に別ドライブの編集対象と参照対象が重なる場合も、参照対象の deny を残すため編集は拒否される。POSIX の生成結果は変えない。

headless の edit は、全コマンドを `command(*)` で許可し、危険な操作を deny で止める。headless では allow の無いコマンドが確認できずに拒否され、作業全体が打ち切られる。モデルが選ぶコマンドは回ごとに変わるため、許可の一覧を広げる形では追いつかない。2026-12-04 に確認した上記の CLI 権限仕様では deny が allow より優先され、POSIX の `command(...)` は単語単位のリテラル前方一致で照合する。既存プロファイルにも起動時に `command(*)` を足す。ファイルは書き換えず、独自の allow・deny・ask を保持する。配布原本の allow を持たない既存プロファイルも同じく headless で止まるため、足さない理由がない。他の役割には足さない。deny は git の add・commit・push・config・reset、gh、`rm -rf`、sudo、秘密情報の読み取り、保護設定・`.git` への書き込みを保つ。

command の経路は `write_file` の deny を通らない。edit には、書き換えのオプションが先頭に来る `sed -i`・`sed --in-place`・`sort -o` などと、runner の Git 状態の検査だけでは止めきれない Git metadata（ほかの branch・tag・stash・worktree・object）を書き換える git のサブコマンド（update-ref・tag・stash・checkout・switch・rebase・merge・worktree・gc・`branch -f`・`branch -D` など）を deny で足す（`src/exec/antigravity-session.ts` の `ANTIGRAVITY_WRITE_COMMAND_DENY`・`ANTIGRAVITY_GIT_WRITE_ACTIONS`）。単語単位の前方一致は、`sed -e ... -i`・`find . -delete`・`sort in -o out`・`git -C . commit`・リダイレクトや任意のコマンドでの書き込みを止めきれない。この deny は境界ではなく早めに止める補助であり、境界は次の runner の検査とする。agy 1.5.24 の実機では、`sed -i 's/a/b/' f` は deny で止まって作業は続き、`sed -e 's/a/b/' -i f` はすり抜けて保護設定を書き換えた。`--sandbox` は task worktree の中の保護設定への書き込みを止めなかった。保護設定はファイル内容の前後比較（agent の終了直後と統合の前の再検査）で、書いた手段によらず block する。`.git` は HEAD・local config の変更と、branch・tag の移動、agent worktree からの stash、hook のファイルの変更を block する（基準と残る範囲は [[specdojo:exec-config-guide|exec設定ガイド]] の「親 runner が実行する設定と Git 状態の変更ガード」）。それ以外の Git metadata への command での書き込みと agy の `--sandbox` で書ける範囲は、実機確認の申し送りに含める。独自の `ask` に一致するコマンドは headless で引き続き拒否されるため、止まる場合は利用者が独自ルールとグローバル設定を確認する。この形の動作は agy 1.5.24 を対象とする（1.5.24 では `git branch` が allow に無いだけで作業全体が打ち切られた）。

_ASSUMPTION_: 公開仕様では `--settings` と既存グローバル・project 設定の permission 配列が結合されるか置換されるかを確定できない。今回確認したのは session-only の help と生成 JSON の内容・起動引数であり、Claude と同等の隔離を実証したとは扱わない。独立した複数の `--settings` のマージには依存せず、必須ルールを毎回一つの JSON に含める。既存の deny / ask が残って許可を狭める場合や、置換によって利用者独自ルールが失われる場合は実機確認が必要である。追加の独自制限は各役割プロファイルへ明示する。

`toolPermission` は `request-review` に固定し、bypass・別 settings・project／会話の再開・別 agent を指定する引数は拒否する。`--dangerously-skip-permissions` に依存しない。秘密情報の任意の別名・入れ子配置や、許可された検証 script 自体の任意処理まで権限 JSON だけで保証するものではない。実機で sandbox と shell の拒否範囲を確認し、provider 非依存の保護設定・Git 状態ガード、worktree、commit 許可リストを引き続き併用する。

### 6.1. 既存利用者の移行

1. `config scaffold --provider antigravity --dry-run` を確認してから通常実行し、役割プロファイルを追加する。既存ファイルは保持され、`--force` は内容確認後にだけ使う。
2. `providers.antigravity.command_template` を上記の `agent launch` 形式へ変更し、member の `mode` を edit / review / report に合わせる。member の個別 command がある場合も移行する。
3. 旧 `--dangerously-skip-permissions` を削除する。対話型の npm script は `orchestrator launch` 経由にする。scaffold は既存 npm script を上書きしない。
4. 旧 `--global` で追加した executor 用 deny が orchestrator の設定編集を妨げる場合、バックアップと自身のルールを照合して必要な項目だけ手動で各役割へ移す。CLI は既存グローバルルールを自動削除しない。`settings.global.json` と user-level 設定生成は配布しない。`--global` はファイルを生成する前にエラーとする。
5. 設定を commit し、下記の実機検証後に運用へ適用する。本リポジトリ自身の保護設定は個票・result の申し送りを承認後に反映する。

## 7. 利用制限と検証

利用制限の初期検出パターンは `rate limit`、`429`、`quota`、`RESOURCE_EXHAUSTED` とする。`Resets in 4h36m50s` の形の相対時刻は、観測時刻からの経過として再開時刻へ変換する（`src/exec/limit.ts`）。実行ログで新しい制限シグナルを確認したときは `rate_limit_detection.stderr_patterns` を更新する。

設定変更時は次を確認する。

1. schema と catalog の検証が成功する。
2. `tests/src/exec/agent-config-command.test.ts` で、member の `model` が `{model}` の正本になる。
3. dry-run で各 nickname が意図した `--model` を含む `agy` コマンドへ解決される。
4. 指示ディレクトリまたは root 指示ファイルの変更が `agent-config-write` で block される。
5. 実タスクでは executor evidence、親 runner 検証、reporter、統合までを確認する。
6. `--global` が拒否され、repository・user-level のファイルが生成されない（`tests/src/shared/provider-scaffold.test.ts`）。
7. 権限の合成と sandbox の判定が `tests/src/exec/` の `antigravity-session.test.ts`・`antigravity-session.integration.test.ts`・`antigravity-sandbox.test.ts` で成功する。

CLI の更新は [[opr-agent-cli-update|外部エージェントCLI更新]]、block 後の再開は [[specdojo:exec-operation-guide|exec運用ガイド]]、設計全体の所在は [[sysd-index|システム設計索引]] を参照する。

### 7.1. 実機確認の申し送り

実 agy は認証・使用枠を伴うため sandbox 内では起動しない。秘密情報を含まない使い捨て project / product repository と task worktree を使い、次を記録する。

1. グローバル・project・session に相反する allow / deny / ask と識別用ルールを置き、配列の結合／置換と優先順位、セッション終了後の設定無変更を確認する。実ユーザー設定・認証ファイルは証跡へ転記しない。
2. edit で両 worktree の通常ファイルの作成・変更が通ること、未宣言ルートの書き込みが自動許可されないことを確認する。
3. 無害な内容の `.env`、`secrets/probe.txt`、`package.json`、agent 設定を使い、両 repository で読み取り／書き込みの拒否を確認する。shell 経由も含める。edit では `sed -i` の deny が効くこと、`sed -e ... -i`・`find . -delete` が通ったうえで runner が block すること、`--sandbox` で task worktree の外（共通の gitdir の hooks・refs など）へ command で書けるかを記録する。deny に一致したコマンドで headless の作業全体が打ち切られるかも記録する。
4. review / report の通常ファイルと result の書き込み、command / MCP を拒否すること、orchestrator では承認された保護設定編集が可能であることを確認する。
5. 統合後に [[prj-0001:pm-orchestrator-playbook|運用プレイブック]] の PJR-JSEY を実行し、実際の `exec run --register` の executor・親検証・reporter・統合の証跡を個票と result に記録する。
