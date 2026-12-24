---
name: specdojo-exec-recover
description: SpecDojo の exec run が waiting や失敗で止まったとき、または別の agent が claim したまま止まったときに、原因を読み分けて再開する手順。rate limit、親の検証の失敗、負荷による時間切れ、統合での衝突、保護された設定への変更、commit の hook の失敗、統合済みの run、残った claim を扱う。 Use when a SpecDojo exec run has stopped in waiting or failed, or when a claim is left behind by another agent. Identifies the cause (rate limit, failed validation, timeout, merge conflict, protected settings, commit hook) and resumes the run.
---

# SpecDojo の run が止まったときに再開する

この skill は、`exec run` が `waiting` や失敗で止まったとき、または別の agent が claim したまま止まったときに、原因を読み分けて再開する手順である。プロジェクトに固有の事情（agent の癖、夜間の job など）は、`npx specdojo where playbook --project <project-id>` で引く運用メモに従う。

会話と記録の言語は、オーケストレーター本文の「言語の決め方」（設定の `output_locale`、無ければ `ja`。利用者が別の言語で話しかけたら会話だけ合わせる）に従う。

## 原因を読む

1. 個票の `block_reason` と、result の申し送りを読む。
2. 実行のログで、止まった段（executor・親の検証・reporter・統合・commit）を確かめる。
3. 下の表で原因に当たる行を選ぶ。どれにも当たらなければ推測で再開せず、読んだ内容を利用者に示して相談する。

再開は状態を変える操作のため、原因と再開の仕方を示して承認を得てから流す。

## 原因ごとの再開の仕方

| 止まった理由                                                                            | 対処                                                                                                                                                                                                                                                         |
| --------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| agent の rate limit・つながらない                                                       | `--fallback-executor-by` / `--fallback-reporter-by` で代わりの agent を指定して再開する。解除の時刻が分かれば待つ                                                                                                                                            |
| 親の検証の失敗（型・lint・テストの本当の失敗）                                          | `--resume --resume-from executor` で executor からやり直す。失敗した検証の結果が引き継がれる                                                                                                                                                                 |
| 親の検証の失敗（完了条件どおりに外した章などを見ている古いテスト）                      | テストの直しを `--resume-note` で指示し、`--resume --resume-from executor` で executor から再開する                                                                                                                                                          |
| `grade run` で agent の出力の形が崩れて読み取れない（`$analysis` の marker の誤りなど） | その文書だけを単独で採点し直す。in-place で流す場合は `--isolate-pipeline-state` を付ける                                                                                                                                                                    |
| 負荷による時間切れ                                                                      | 負荷を下げてから `--resume` で親の検証を流し直す                                                                                                                                                                                                             |
| 統合での衝突（同じファイルの同じ行など）                                                | 両方の行を残す形に exec ブランチ側をそろえてから `--resume` する。記帳のファイルの衝突は runner に任せ、手で解かない                                                                                                                                         |
| 保護された設定への変更                                                                  | worktree でその変更だけを戻して `--resume` するか、`exec handoff apply` で利用者の承認のもと当てる                                                                                                                                                           |
| commit の hook の失敗                                                                   | 失敗した段（markdownlint など）の出力を読み、記録のファイルを規約に合わせてから commit する                                                                                                                                                                  |
| 既に統合済みで再開できない                                                              | 新しい run として `--force-restart` で流す                                                                                                                                                                                                                   |
| 別の agent が claim したまま停止                                                        | `exec release --by specdojo-orchestrator --force` を使う。CLI が runner の停止を確認できない場合や実行中の場合は拒否理由を示し、人の `--force` に引き継ぐ。`--by` に人の名前を代用しない。`--reset-worktree` と `--all-blocked` は利用者の承認を得てから使う |

## 再開のときの注意

- 再開の前に追加の指示を入れるときは、plan を直さず `exec run --register <PJR-XXXX> --resume --resume-from executor --resume-note <text>` を使う。worktree の plan を直すと、統合の前に範囲外の変更として止まる。
- executor が個票の完了条件を壊した（完了条件の中に対応の記録を差し込んだなど）ときは、worktree で完了条件を統合先の版に戻し、記録を対応結果へ移してから `--resume` する。
- reporter の result の書式の違反が直らずに `waiting` になったときは、worktree の result の該当行だけを直し、統合だけを流し直す。成果物は変えない。
- schedule のタスクの再開は `exec resume --task <task-id>` を使う。`exec run --register` の `--resume` とは別のコマンドである。

## してはいけないこと

- worktree の plan を直して指示を足す。
- 記帳のファイル（個票・イベント）の衝突を手で解く。
- `exec release` の `--by` に人の名前を代用する。
- 承認なしに再開する、または `--reset-worktree`・`--all-blocked` を使う。
