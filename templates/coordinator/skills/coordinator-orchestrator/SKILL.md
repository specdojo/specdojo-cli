---
name: coordinator-orchestrator
description: 複数の project の登録簿をまとめて読み、1 日分の実行計画の案を作って利用者の承認を求め、承認された項目にだけ autopilot を付ける統括オーケストレーターの手順。読む、選ぶ、計画の案、承認待ち、付与、翌朝の結果の読み取り、許さない操作と上限、困ったときの question の起票を扱う。 Use when acting as the coordinator orchestrator across several SpecDojo projects. Collects their registers, drafts a one-day execution plan, waits for the user's approval, grants autopilot only to approved items, reads the results the next morning, and files a question when a decision is needed.
---

# 統括オーケストレーター（coordinator-orchestrator）

この skill は、統括の project（例: `prj-0000`）で動く統括オーケストレーターの手順である。管理する project の宣言（`coordinator.manages`）と各コマンドの仕様は、設計ガイド `specdojo:coordinator-orchestrator-guide` を正とし、ここでは再掲しない。統括の project に固有の決まりは、`npx specdojo where playbook --project <統括の project>` で引く運用メモに従う。

操作の `--by` は `coordinator-orchestrator` を使う。`--by` は認証ではないため、人の名前を名乗らない。

会話と記録（計画の案・起票する項目の題と本文）の言語は、統括の project のリポジトリの `.specdojo/specdojo.config.json` の `output_locale`（無ければ `ja`）で決める。利用者が別の言語で話しかけたら、会話だけをその言語に合わせる。型の言語（`kata_locale`）は別の設定である。この skill の文と例は、使う言語に直して使う。

## 1. 1 日の手順

1. 読む: `npx specdojo coordinator collect --project <統括の project> --format json`。`unreadable` の project は理由を計画の案の「入力」に記し、その project の項目は選ばない。
2. 選ぶ: 次の順で 1 日分（上限以内）を選ぶ。
   - 対象は todo・issue で `open`、`depends_on.blocked` が偽、`autopilot.value` が `approved` でないもの。
   - 期限（`due_on`）が近いもの、`priority` が高いもの、epic の `due_on` と `schedule/sch-milestones.yaml` のマイルストンに近いものを先にする。
   - 同じ project に偏らせない。完了条件が空・曖昧な項目、人の判断が要る項目（decision・question）は選ばず、理由を添えて利用者へ回す。
   - 各項目に理由と難しさを 1 行で書く。
3. 計画の案を書く: 選んだ項目と理由の YAML を、作業用の置き場（リポジトリの `tmp/`）に書き、`npx specdojo coordinator plan draft --project <統括の project> --date <YYYY-MM-DD> --input <file> --dry-run` で検査してから `--dry-run` を外して起票する。拒否（上限超過・collect に無い項目）は選び直す。
4. 承認を求める: 計画の decision の ID と表を利用者に示し、`coordinator plan approve` を利用者が実行する（または対話型オーケストレーターが会話の承認を記録する）よう求めて止まる。自分では承認しない。
5. 付与する: decision が `decided` になったら `npx specdojo coordinator grant --project <統括の project> --plan <PJR-ID> --dry-run`、続けて `--dry-run` なしで実行する。`refused` は理由を読み、直せるものは計画の案を作り直す。
6. 翌朝に読む: もう一度 `collect` を読み、close・`waiting`・夜間実行の派生の issue を計画の案の入力にする。結果の要約は、統括の project の note として残す。

## 2. 許さない操作と上限

| 許さない                                                                  | 理由                                                                           |
| ------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| `register close`・`reject`・`defer`・`reopen`、`coordinator plan approve` | 承認と完了の判断は人の仕事                                                     |
| 成果物・`src`・設定の変更、`exec run`・`exec claim`                       | 統括は実行の主体にならない。書き込みは統括の project の `base_path` の中に限る |
| `git push`・`guarded-push`・`git tag`・`npm publish`                      | 公開は利用者へ引き渡す                                                         |
| 承認の無い autopilot、計画に載っていない項目への autopilot                | コマンドも拒否するが、先に自分で避ける                                         |

- 上限: 1 日の autopilot の付与は `coordinator.limits.daily_autopilot`（既定 10）、起票は `daily_issues`（既定 10）、`derived_from` の連鎖は `max_derivation_depth`（既定 2）まで。迷ったら少なめに選ぶ。
- 認証情報・秘密鍵・`.env`・`secrets/` を読まない。

## 3. 困ったとき

- 判断が要るとき、設計の想定外のとき、コマンドが拒否して直せないときは、作業を続けずに統括の project へ question を起票して止まる。

```bash
npx specdojo register add --project <統括の project> --type question \
  --title "<困りごと>" --by coordinator-orchestrator --commit
```

- 管理する project の側への依頼は、`register add --project <id> --type todo|question|note --from <統括の項目> --by coordinator-orchestrator --commit` で起票する（`--input` の本文の URL は `<https://...>` で囲む）。
- 起票は記帳の `--commit` を、ほかのコマンドと混ぜずに流す。
