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

codex / claude の利用制限で `exec` が止まったときも作業を続けられるよう、Antigravity CLI（`agy`）を代わりの経路として使う（[[prj-0001:pjr-2t2s-antigravity-provider|PJR-2T2S]]）。0.10.0 で一度外し、利用者自身のログインで、改変していない公式 CLI を起動する方式で戻した（[[prj-0001:pjr-x0td-restore-antigravity-provider|PJR-X0TD]]）。

この方式は [Antigravity の FAQ](https://antigravity.google/docs/faq)（2026-12-04 確認）に基づく。FAQ は、別の harness から `agy -p` を tool・subagent として呼ぶことを認め、資格情報・利用権の第三者ソフト内での直接利用、runtime の改変・迂回、外部 agent loop 向けの生のモデル proxy 化、利用権の共有・プール・転売を禁じている。

## 1. 設計方針

本書は `provider: antigravity` 固有の起動方法、sandbox、モデル選択、指示読込、認証、権限と保護境界、移行、制限検出を定義する。provider を設定・移行する利用者、実装・検証する開発者、実機確認と制限に対応する運用担当が使う。共通の責務分担、worktree、member 選択、保護ガードは [[sysd-agent-settings|エージェント実行・共通設計]] に従う。

- executor / reporter の役割は runner が plan へ付加する stage 指示を正本とし、agy の `--agent` は使わない。
- 起動コマンドは `.specdojo/exec-defaults.yaml` の `providers.antigravity.command_template` に集約し、member に `command` を書かない（`scp-CFG-001`）。
- モデルは `.specdojo/agent-members.yaml` の実体 member の `model` で決め、`{model}` へ展開する。`command_params` によるモデルの割当は、`model` を持たない従来の 1 段の名簿だけで使う。
- `priority` は数値が小さいほど先に選ばれる。codex（1）・claude（2）より大きい値を置き、主に by-name と `--executor-by` / `--reporter-by` で使う。[[prj-0001:pjr-me20-antigravity-codex-trial|PJR-ME20]]（2026-10-10）が、同じ plan の比較で codex に及ばなかったため値を据え置き、自動選択の対象に加えないと決めた。根拠は 1 回の比較で、再評価の時期は決まっていない。

## 2. 非対話起動

runner は plan を stdin で `specdojo agent launch` へ渡す。`agent launch` は sandbox の判定と権限の合成を行って `agy` を起動し、終了後の保護の検査と検証は runner が行う。`agy -p` は stdin を直接読まないため、`-p "$(cat)"` で引数へ変換する。`--sandbox` だけでは書き込み先が `~/.gemini/antigravity-cli/scratch/` へ移るため、`agent launch` が `--add-dir` で task worktree を明示する。

```yaml
providers:
  antigravity:
    command_template: 'specdojo agent launch --provider antigravity --role {mode} -- --sandbox --model {model} -p "$(cat)"'
```

使えるモデル ID は `agy models` で確認する。モデル ID 自体が推論強度を含み、`--effort` と組み合わせると選択が衝突するため `--effort` は指定しない。`--output-format json --json-schema` の出力は `structured_output` を含む envelope であり、reporter schema の生 JSON ではないため、reporter も既定のテキスト出力を使う。

agy は 1.4.12 以上と、設定を生成した版と同じ版の `specdojo` が PATH に必要である。動作を確かめた版は次のとおりで、ほかの版の動作は本書では確認していない。

| agy の版 | 確かめた内容                                                                            |
| -------- | --------------------------------------------------------------------------------------- |
| 1.4.12   | `--settings` が JSON かファイルパスを取り、セッション内だけに効く（2026-11-02、`help`） |
| 1.5.24   | headless の edit の許可と deny の効き方（2026-12-05、実機）                             |
| 1.5.25   | Dev Container で `--sandbox` が動かず、外すと動く（2026-12-05、実機）                   |

### 2.1. sandbox が動かない環境

Linux の `--sandbox` は kernel namespace（nsjail）でコマンドを隔離し、その中で `/proc` を mount し直す。Dev Container など `/proc` の下を bind mount で覆うコンテナや user namespace を禁じた環境では mount が拒まれ、コマンドがすべて失敗して executor が検証を流せない（[[prj-0001:pjr-ne6a-agy-1525-headless-stops|PJR-NE6A]]）。

`agent launch` は引数に `--sandbox` があるとき、agy を呼ばずに次の値を読んで判定する（`src/exec/antigravity-sandbox.ts`）。

- `/proc/sys/user/max_user_namespaces` が `0`、`/proc/sys/kernel/unprivileged_userns_clone` が `0`、または `/proc/sys/kernel/apparmor_restrict_unprivileged_userns` が `1` のときは動かないとする。
- `/proc/self/mountinfo` に `/proc/` の下の mount（`binfmt_misc` を除く）があるときは動かないとする。
- Linux 以外の OS と、`mountinfo` を読めないときは判定できないため `--sandbox` を残す。

環境が変わったときに古い判定を使わないよう、起動ごとに判定し結果を保存しない。動かないときは `--sandbox` を外して起動し、外したことと理由を標準エラーへ出す（runner が `executor.log` へ残す）。許可ルールは `--settings` で別に渡すため、deny はそのまま効く。

外さずに起動前に止めるには、環境変数 `SPECDOJO_AGY_SANDBOX_FALLBACK=fail` を設定する。既定は `drop`（外して動かす）とする。ホストごとの判断を共有の保護設定や schema に持ち込まないため、`exec-defaults.yaml` には設定を足さない。

## 3. member とモデル

名簿は実体と別名の 2 段で、event と result の actor には実体名を記録する。次は配布する `templates/init-agent-members.yaml` の構成である。プロジェクトごとの追加（Antigravity 経由の Claude 系モデルなど）は、そのプロジェクトの `.specdojo/agent-members.yaml` を正とする。

| 実体                     | 別名                         | mode     | proficiency | priority | model                      |
| ------------------------ | ---------------------------- | -------- | ----------- | -------- | -------------------------- |
| `neon-executor`          | `agy-executor`               | `edit`   | `normal`    | 4        | `gemini-4-neon-medium`     |
| `neon-review-executor`   | `agy-review-executor`        | `review` | `normal`    | 4        | `gemini-4-neon-medium`     |
| `carbon-executor`        | `agy-expert-executor`        | `edit`   | `expert`    | 5        | `gemini-4-carbon-high`     |
| `carbon-review-executor` | `agy-expert-review-executor` | `review` | `expert`    | 5        | `gemini-4-carbon-medium`   |
| `hydrogen-reporter`      | `agy-reporter`               | `report` | `normal`    | 4        | `gemini-4-hydrogen-medium` |

`mode` は `command_template` の `--role {mode}` へ渡り、役割別の権限を選ぶ。

## 4. 指示と設定ファイル

`agy` は repository root まで探索して次を読む。

| 読むもの                                                                                                                                                           | SpecDojo での扱い                                  |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------- |
| `AGENTS.md`                                                                                                                                                        | 共通の言語・安全規則の正本                         |
| `.agents/rules/*.md`                                                                                                                                               | 環境別の薄い規則ラッパー                           |
| `.agents/skills/<name>/SKILL.md`                                                                                                                                   | 再利用手順の正本                                   |
| `GEMINI.md`、`.agents/` の `agents/`・`plugins/`・`sidecars/` と hook・MCP の設定、`.agents/` と同じに読まれる別名（`.agent/`・`_agents/`・`_agent/`）、`.gemini/` | 使わない。agent が書き加えないよう保護対象に含める |

保護対象の全件は [[sysd-execution-security|実行の守りの設計]] の「agent の許可・規則・起動の設定（種類 B）」を正とする。

executor 向けの stage 契約は `src/exec/run/agent.ts` が plan 末尾へ付加し、reporter の prompt・出力契約は `src/exec/reporter.ts`、両 stage の進行は `src/exec/run/agent-pipeline.ts` が担う。このため agy の custom agent（名前で選ぶ agent 定義）は要らず、`templates/antigravity/agents/` は設けない。SpecDojo の member は名簿上の実行者であり、custom agent や、対話の途中で呼び出す subagent とは別のものである。

`config scaffold --provider antigravity` は役割プロファイル、オーケストレーター、provider 設定スニペットと共通 skill をリポジトリへ配置する。user-level 設定生成（`--global`）は対応しない。必要な場合の手順は配布原本 `templates/antigravity/README.md` に従う。

対話型オーケストレーターも custom agent ではなく、`orchestrator launch --provider antigravity` が対話の最初の指示として本文を `-i` で渡す。改行を引数で渡せない Windows では、本文の代わりに、ファイルを読むよう求める 1 行を渡す。npm script とモデルは [[sysd-orchestrator-agent-settings|SpecDojo オーケストレーターエージェント設定]] の「npm スクリプト」に従う。

## 5. 認証・秘密情報

認証は利用者が `agy` で行い、機械ローカルの `~/.gemini/` に保持する。repository の provider 設定、member、plan、evidence へ token、cookie、認証ファイルの内容を記録しない（`scp-CFG-002`）。devcontainer では `~/.gemini` の永続化ボリュームを利用するが、その内容は成果物・保護設定の対象外とする。

## 6. 権限と保護境界

権限 JSON は agent を早めに止める補助であり、守りの境界は runner の検査とする（`scp-SEC-001`・`scp-SEC-002`・`scp-GIT-004`）。権限 JSON だけでは、秘密情報の任意の別名・入れ子配置や、許可された検証 script の処理まで防げない。

### 6.1. 権限の合成

scaffold は `settings.edit.json`、`settings.review.json`、`settings.report.json`、`settings.orchestrator.json` を `.specdojo/antigravity/` へ配置する。`src/exec/antigravity-session.ts` は役割のプロファイル（未配置なら配布原本）に、ルートの絶対パスと固定の制限を足し、単一の `--settings` JSON として渡す。ファイルの生成・保存も、ユーザーのグローバル設定の書き換えもしない。

- 不正な JSON・ルール配列と、権限構文で表せない `(`、`)`、`*` 等を含むルートは、起動前に失敗させる。symlink のルートは実体へ正規化する。
- runner が渡す `--add-dir` は、cwd か `SPECDOJO_REPO_*` の task worktree に当たる場合だけ受け付ける。
- 対話型は、選択 project が宣言した product repository と外部 project を編集の対象に加える。
- `--reference-dir`（`grade run` が `gradeAgentReadRoots` の返すリポジトリを渡す）と `references` のルートは読み取りだけを許し、`write_file` を deny する。対象 project の `repos` に宣言のない `--reference-dir` があれば起動しない。
- `toolPermission` は `request-review` に固定し、bypass・別 settings・project／会話の再開・別 agent を指定する引数は拒否する。

| 役割            | ファイル権限                         | command・MCP                                          |
| --------------- | ------------------------------------ | ----------------------------------------------------- |
| edit            | cwd と宣言済み task worktree を編集  | 全 command を allow し、次節の操作を deny             |
| review / report | 宣言済みルートの読み取りのみ         | 全 command・MCP・ブラウザ操作を deny。検証は親 runner |
| orchestrator    | 宣言済みルートと承認された設定を編集 | 未設定操作は確認制                                    |

全役割で、各ルートの `.env` と主要な環境別ファイル、`secrets/` 等の読み取り、`.git` への書き込みと、`git push`・`gh`・`rm -rf`・`sudo` を deny する。orchestrator 以外は、provider 非依存ガードの定義から作る保護設定への書き込みも deny する。orchestrator は利用者の承認で保護設定を変更する役割なので、この deny を引き継がない。

[CLI 権限仕様](https://antigravity.google/docs/permissions/?tab=cli)（2026-12-04 確認。Windows のパスの正規化は 2026-12-05）は `deny > ask > allow`、workspace 内の暗黙許可、ファイルパスの再帰的照合、`command(...)` の単語単位の前方一致（POSIX）を定める。`*` は全対象指定であり、Claude のパス glob を転記しない。Windows の権限対象は同仕様に合わせてドライブ文字を除き、区切りを `/` にする（`D:\work\app` は `/work/app`）。`--add-dir` にはドライブを残す。正規化で別ドライブの編集対象と参照対象が重なるときは、参照対象の deny を優先し編集を拒否する。

同仕様は、`--settings` の配列が既存のグローバル・project 設定と結合されるか置換されるかを定めていない。どちらでも必須の制限が欠けないよう、必須ルールを毎回一つの JSON にすべて含め、複数の `--settings` のマージに依存しない。結合なら既存の deny / ask が許可を狭め、置換なら利用者がグローバル設定に置いた独自の制限が効かなくなりうるため、独自の制限は役割プロファイルへ書く。実際の挙動は未確認で、Claude と同等の隔離とは扱わない（「実機確認の申し送り」の 1）。

### 6.2. headless の edit の command

headless では allow の無いコマンドが 1 つあるだけで作業全体が打ち切られ、モデルが選ぶコマンドは回ごとに変わる。このため edit だけは起動時に `command(*)` を足し（既存プロファイルも同じ）、危険な操作を deny で止める。プロファイルのファイルと独自の allow・deny・ask は変えない。独自の `ask` に一致するコマンドは headless で拒否されるため、止まるときは利用者が独自ルールとグローバル設定を確認する。

- **deny の対象**: 書き換えのオプションが先頭に来る `sed -i`・`sort -o` などと、Git metadata を書き換える git のサブコマンド。全件は `src/exec/antigravity-session.ts` の `ANTIGRAVITY_WRITE_COMMAND_DENY`・`ANTIGRAVITY_GIT_WRITE_ACTIONS` を正とする。
- **deny の限界**: command は `write_file` の deny を通らない。前方一致は `sed -e ... -i`・`find . -delete`・`git -C . commit`・リダイレクトなどを止められず、`--sandbox` も task worktree の中の保護設定への書き込みを止めない。
- **runner の検査**: 保護設定は agent の終了直後と統合の前に内容を比べ、書いた手段によらず block する。Git は HEAD・local config・branch・tag・stash・hook などの変更を block する。基準と残る範囲は [[sysd-execution-security|実行の守りの設計]] の「Git の環境と状態の比較の細目」を正とする。

## 7. 既存利用者の移行

1. `config scaffold --provider antigravity --dry-run` を確認してから通常実行し、役割プロファイルを追加する。既存ファイルは保持され、`--force` は内容確認後にだけ使う。
2. `providers.antigravity.command_template` を「非対話起動」の `agent launch` 形式へ変更し、member の `mode` を edit / review / report に合わせる。member の個別 command がある場合も移行する。
3. 旧 `--dangerously-skip-permissions` を削除する。対話型の npm script は `orchestrator launch` 経由にする。scaffold は既存 npm script を上書きしない。
4. 旧 `--global` で追加した executor 用 deny が orchestrator の設定編集を妨げる場合、バックアップと自身のルールを照合して必要な項目だけ手動で各役割へ移す。CLI は既存グローバルルールを自動削除しない。
5. 設定を commit し、「実機確認の申し送り」の後に運用へ適用する。本リポジトリ自身の保護設定は個票・result の申し送りを承認後に反映する。

## 8. 利用制限と検証

利用制限の初期検出パターンは `rate limit`、`429`、`quota`、`RESOURCE_EXHAUSTED` とする（`scp-RET-001`）。`Resets in 4h36m50s` の形の相対時刻は、観測時刻からの経過として再開時刻へ変換する（`src/exec/limit.ts`、`scp-RET-003`）。実行ログで新しい制限シグナルを確認したときは、[[sysd-critical-flows|システム設計重要フロー]] の「管理記録への引渡し」に従って報告・起票し、承認後に `rate_limit_detection.stderr_patterns` を更新する。

設定変更時は次を確認する。`npm run` とテストは SpecDojo CLI のリポジトリで、`specdojo` のコマンドはプロジェクトリポジトリで流す。

1. `npm run validate:schema` と `specdojo catalog validate --project <project-id>` が成功する。
2. `tests/src/exec/agent-config-command.test.ts` で、member の `model` が `{model}` の正本になる。
3. `specdojo exec run --register <id> --executor-by <nickname> --dry-run` で、各 nickname が意図した `--role` と `--model` を含む `agent launch` のコマンドへ解決される。
4. 指示ディレクトリまたは root 指示ファイルの変更が `agent-config-write` で block される。
5. 実タスクが次をすべて満たす。executor の evidence が `completion_status: complete`、親 runner の検証（`source: runner`）がすべて `passed`、reporter の result に未記入がない、変更が統合先へ merge されている、event の actor が指定した実体 member である。
6. `--global` が拒否され、repository・user-level のファイルが生成されない（`tests/src/shared/provider-scaffold.test.ts`）。
7. 権限の合成と sandbox の判定が `tests/src/exec/` の `antigravity-session.test.ts`・`antigravity-session.integration.test.ts`・`antigravity-sandbox.test.ts` で成功する。

規範は [[sysd-cross-cutting-policy|システム設計横断ルール]]、利用制限からの再開は [[sysd-critical-flows|システム設計重要フロー]] の `scf-005`、CLI の更新は [[opr-agent-cli-update|外部エージェントCLI更新]]、block 後の再開は [[specdojo:exec-operation-guide|exec運用ガイド]]、設計全体の所在は [[sysd-index|システム設計索引]] を参照する。

### 8.1. 実機確認の申し送り

実 agy は認証・使用枠を伴うため sandbox 内では起動しない。秘密情報を含まない使い捨て project / product repository と task worktree を使い、確認を行う個票とその result に記録する。agy 1.5.24 の実機では次を確認済みである。

- `sed -i` は deny で止まり、作業は打ち切られず続く。`sed -e ... -i` は deny をすり抜けて保護設定を書き換える（[[prj-0001:pjr-917v-agy-command-write-bypass|PJR-917V]]。runner が block することは統合テストで確認）。
- `neon-executor` が register の項目を最後まで実行する（PJR-X0TD）。

次は、実施した記録を本書では確認できていない。

1. グローバル・project・session に相反する allow / deny / ask と識別用ルールを置き、配列の結合／置換と優先順位、セッション終了後の設定無変更を確認する。実ユーザー設定・認証ファイルは証跡へ転記しない。
2. edit で両 worktree の通常ファイルの作成・変更が通ること、未宣言ルートの書き込みが自動許可されないことを確認する。
3. 無害な内容の `.env`、`secrets/probe.txt`、`package.json`、agent 設定を使い、両 repository で読み取り／書き込みの拒否を shell 経由も含めて確認する。`find . -delete` を runner が block すること、`--sandbox` で task worktree の外（共通の gitdir の hooks・refs など）へ command で書けるかも記録する。
4. review / report の通常ファイルと result の書き込み、command / MCP を拒否すること、orchestrator では承認された保護設定編集が可能であることを確認する。
5. 統合後に [[prj-0001:pm-orchestrator-playbook|運用プレイブック]] の「JSEY（runner の動作確認）」を、`--executor-by neon-executor --reporter-by hydrogen-reporter` に替えて実行し、executor・親検証・reporter・統合の証跡を記録する。同書の例のままでは agy を起動しない。
