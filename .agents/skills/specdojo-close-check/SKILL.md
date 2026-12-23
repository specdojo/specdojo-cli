---
name: specdojo-close-check
description: SpecDojo の登録簿の review の項目を close する前に、完了条件を差分・個票の対応結果・result の実物で 1 項目ずつ確かめる手順。agent の報告の確かめ方、完了条件にない変更、統合の後の動作確認、確かめられない条件の扱い、直す点が出たときの流し直しと別の問題の起票、close の記帳を扱う。 Use before closing a SpecDojo register item in review. Verifies each done criterion against the actual diff, the ticket results, and the result file, and covers checks after integration, criteria that cannot be verified, reruns for corrections, and recording the close.
---

# SpecDojo の項目を close する前に確かめる

この skill は、登録簿の `review` の項目を close する前に、完了条件を満たしたかを実物で確かめる手順である。プロジェクトに固有の確かめ方（統合の後に流す動作確認の項目など）は、`npx specdojo where playbook --project <project-id>` で引く運用メモに従う。

会話と記録の言語は、オーケストレーター本文の「言語の決め方」（設定の `output_locale`、無ければ `ja`。利用者が別の言語で話しかけたら会話だけ合わせる）に従う。

## 確かめること

- 完了条件を 1 項目ずつ、差分（`git show`）と個票の対応結果と result の両方に照らして確かめる。完了条件が求める記録を result だけで未達と判定せず、個票の対応結果にもあるかを確認する。親の検証が通っただけで close しない。
- agent の「直した」「反映済み」という報告は、実物（ファイルの中身、生成物、コマンドの出力）で確かめる。agent は、権限で編集を拒まれたあとでも完了と報告することがある。
- 完了条件にない変更（特に保護された設定や、利用者の環境に関わる設定）が入っていないかを確かめる。
- runner や CLI の動きを変えた項目は、統合の後に実際の `exec run --register` を 1 回流して動作を確かめてから close する。生成物を変えた項目は、空のリポジトリで生成して確かめる。
- result に `requires_human` と書かれた検証は、手元で流せるものは自分で流して確かめる。
- 図（mermaid など）を変えた項目は、描いて（mmdc や文書サイトで）確かめてから close する。
- 採点のある project では、文書を変えた項目は採点し直してから close する。
- 外部の事実（モデルのタグ名・版・価格など）は、result に確かめ方がなければ一次情報で確かめる。

## close しないとき

- 確かめられない条件（ホストでの確認など）が残る場合は close せず `review` のまま残し、利用者に確かめ方を示す。
- 確かめた結果、または利用者の確認で直す点が出たら、同じ目的・同じ対象のファイルの手直しは新しく起票しない。元の todo の完了条件に「n 回目の実行（日付）」として直す点を足し、`review` のまま `exec run --register` で流し直す。人の確定を待つ decision は、確定するまで開けたままにし、各回の指摘と判断を個票に足していく。目的が変わる、対象の型やファイルが変わる、元の項目を close してから時間がたっている、のどれかに当たるときだけ新しく起票する。
- close の前に、作業内容の表の行を `done` にする、または `done` にできない理由をメモに残すときは、`register update --work-row <No> --work-status <状態> --work-memo <メモ>` を使う。表全体を差し替えない。
- 見つけた別の問題は、元の項目を `--from` で記録して起票する。完了条件の範囲を勝手に広げない。

## close する

結論と確かめたことを示して承認を得てから、自分が確かめた記録として `specdojo-orchestrator` を `--by` にして close する。

```bash
npx specdojo register close --project <project-id> --id <PJR-XXXX> \
  --conclusion "<結論>" --by specdojo-orchestrator --reason "<対応経路と確かめたこと>" \
  --commit -m "docs(register <PJR-XXXX>): <subject>"
```

`-m` の本文には「なぜ」と `Refs: <project-id>:<PJR-XXXX>` を書く。
