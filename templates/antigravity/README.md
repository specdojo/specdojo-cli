# Antigravity CLI provider 設定

`npx specdojo config scaffold --provider antigravity` の配布原本です。README はコピーされません。user-level 設定生成（`--global`）は対応しません。

| 原本                                                                                                  | 配置先                   |
| ----------------------------------------------------------------------------------------------------- | ------------------------ |
| `settings.edit.json` / `settings.review.json` / `settings.report.json` / `settings.orchestrator.json` | `.specdojo/antigravity/` |
| `orchestrator.md` / `exec-defaults-snippet.yaml` / `agent-members-snippet.yaml`                       | `.specdojo/antigravity/` |

設定はリポジトリ内だけに生成します。agy 1.4.12 以上と、設定を生成した版と同じ版の `specdojo` が PATH に必要です。認証は利用者自身が公式 CLI で行います。

[Antigravity の FAQ](https://antigravity.google/docs/faq)（2026-12-04 確認）は、利用者自身のログインで改変していない公式 CLI の `agy -p` を使い、別の harness から tool・subagent として呼ぶことを認めています。資格情報・利用権の第三者ソフト内での直接利用、runtime の改変・迂回、外部 agent loop 向けの生のモデル proxy 化、利用権の共有・プール・転売は禁止されています。

```sh
npx specdojo config scaffold --provider antigravity --dry-run
npx specdojo config scaffold --provider antigravity
```

provider / member のスニペットを設定へマージし、生成ファイルを commit します。command template は次の入口を使います。

```yaml
command_template: 'specdojo agent launch --provider antigravity --role {mode} -- --sandbox --model {model} -p "$(cat)"'
```

`mode` は edit / review / report です。起動処理が役割プロファイルと runner の宣言済み task worktree の絶対パスを単一の `--settings` JSON にまとめて渡し、保存しません。edit は通常成果物を編集し、秘密情報・保護設定を拒否します。review / report は全ファイルの書き込みと command / MCP を拒否します。プロファイルと起動処理がともに `command(*)` を拒否し、deny が allow より優先するため、allow に残る `command(git status)` も効かず、`specdojo git --` を含むコマンドを一切実行できません。差分・履歴の確認には runner が渡す資料とファイルの読み取りを使い、検証は親 runner に委ねます。

headless の edit は全コマンドを `command(*)` で許可し、git の add・commit・push・config・reset と branch・tag・stash などの Git metadata を書き換えるサブコマンド、`sed -i`・`sort -o` などの書き換え、gh、`rm -rf`、sudo などを deny で止めます。前方一致の deny は書き換えのオプションが先頭に来る書き方だけを止めるため、保護設定と Git 状態は runner の検出で止めます。[CLI 権限仕様](https://antigravity.google/docs/permissions/?tab=cli)（2026-12-04 確認）は `deny > ask > allow` と POSIX の単語単位の前方一致を定めます。scaffold 済みの既存プロファイルにも起動時に `command(*)` を足し、ファイルや独自の deny／ask は変更しません。独自の `ask` に一致するコマンドは headless では拒否されるため、利用者が制限を確認して調整してください。この形は agy 1.5.24 で確かめる対象です。

対話型は生成された `npm run orch:agy`（または `npm run orch:agy-neon`）か次の入口を使います。

```sh
specdojo orchestrator launch --provider antigravity --prompt-file .specdojo/antigravity/orchestrator.md -- --model gemini-pro-orchestrator
```

この入口は orchestrator プロファイルと選択 project の宣言済み repository を使い、cwd も `--add-dir` に加えます。保護設定の編集は利用者の承認に従い、秘密情報・Git metadata・push の制限は維持します。直接 `agy` を起動すると、この権限生成処理は適用されません。

既存利用者は command template と個別 command を上記へ移行し、`--dangerously-skip-permissions` を削除してください。既存 npm script（旧 `orch:flash`・`orch:argon` など）は scaffold が上書き・削除しないため、再実行で追加された `orch:agy`・`orch:agy-neon` へ切り替え、起動を確認してから旧 script を手動削除します。

`--settings` と既存グローバル・project 設定の配列マージは実機で未検証です。Claude と同等の隔離を確認したとは扱いません。仕様・移行・無害なファイルでの実機検証手順は [[sysd-antigravity-agent-settings|Antigravity CLI エージェント設定]] を参照してください。実機の許可／拒否と、統合後の PJR-JSEY の証跡を記録してから運用へ適用します。

モデル ID は `agy models` で確認し、推論強度を含むため `--effort` と併用しません。認証は利用者が別途行い、設定や成果物に資格情報を書きません。

## user-level 設定が必要な場合

1. 利用者自身が端末で `~/.gemini/antigravity-cli/settings.json` をバックアップします。認証ファイルは操作・転記しません。
2. `.specdojo/antigravity/settings.<role>.json` の必要な permission rule だけを、既存キーと独自ルールを保ちながら手動で user-level 設定へ反映します。executor 用 deny を全セッションへ追加すると orchestrator の設定編集も制限するため、役割ごとの session 設定を優先します。
3. 旧 `--global` で加えたルールも、内容を照合して必要なものだけ役割プロファイルへ移します。SpecDojo は user-level 設定を作成・変更・削除しません。
4. 秘密情報のない環境で設定の優先順位と各役割の許可・拒否を確認します。ユーザー設定や資格情報の内容を evidence に残しません。

## Git の読み取りで維持する規則

- 素の `git diff`・`git log`・`git show`・`git grep` を allow に足さない。edit で差分・履歴を読むときは `specdojo git -- <command>` を使う。review / report のコマンドの全面拒否は維持する。
